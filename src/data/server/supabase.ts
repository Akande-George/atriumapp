import "server-only";
import type { FileStorage } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import type { Id } from "@/types";
import { DatabaseError, type Database } from "./store";

const NAMES = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"] as const;
const TIMEOUT_MS = 20_000;

/** False until the three settings are in place. */
export const isConfigured = (): boolean => NAMES.every((name) => Boolean(process.env[name]));

function setting(name: (typeof NAMES)[number]): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

type Key = "SUPABASE_PUBLISHABLE_KEY" | "SUPABASE_SECRET_KEY";
/** Every call to Supabase starts here, on the server. The keys never reach a browser. */
function send(key: Key, path: string, init: RequestInit = {}): Promise<Response> {
  const value = setting(key);
  return fetch(new URL(path, setting("SUPABASE_URL")), {
    ...init,
    headers: { apikey: value, Authorization: `Bearer ${value}`, ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}
const sendJson = (key: Key, path: string, body: unknown, method = "POST") =>
  send(key, path, { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

async function call<Result>(name: string, args: unknown): Promise<Result> {
  const response = await sendJson("SUPABASE_SECRET_KEY", `/rest/v1/rpc/${name}`, args);
  if (response.ok) return (await response.json()) as Result;
  const problem = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
  throw new DatabaseError(problem.code ?? String(response.status), problem.message ?? "The database did not answer.");
}

export const supabaseDatabase: Database = {
  load: ({ staffId, campusId }, known) => call("atrium_load", { staff: staffId, campus: campusId, known }),
  async save({ staffId, campusId }, known, changes) {
    const { saved } = await call<{ saved: boolean }>("atrium_save", { staff: staffId, campus: campusId, known, changes });
    return saved;
  },
};

/** One private bucket. Files are sent out by `/files/[id]` only, after it checks permission. */
export const supabaseStorage: FileStorage = {
  async put(id, bytes) {
    const response = await send("SUPABASE_SECRET_KEY", `/storage/v1/object/files/${encodeURIComponent(id)}`, {
      method: "POST",
      body: new Blob([new Uint8Array(bytes)]),
      headers: { "Content-Type": "application/octet-stream" },
    });
    if (!response.ok) throw new Error(`The file was not saved (${response.status}).`);
  },
  async get(id) {
    const response = await send("SUPABASE_SECRET_KEY", `/storage/v1/object/files/${encodeURIComponent(id)}`);
    if (!response.ok) throw notFoundError();
    return new Uint8Array(await response.arrayBuffer());
  },
  async remove(id) {
    const response = await send("SUPABASE_SECRET_KEY", `/storage/v1/object/files/${encodeURIComponent(id)}`, { method: "DELETE" });
    // The record is already gone, so nobody can open the file. A file left behind is only untidy.
    if (!response.ok && response.status !== 404) console.error("A stored file was not removed:", response.status);
  },
};

/** Email addresses and passwords. Supabase keeps the passwords, and we never store one. */
export type Logins = {
  /** The login's id, or null when the email or password is wrong. */
  check(email: string, password: string): Promise<Id | null>;
  find(email: string): Promise<Id | null>;
  /** Makes the login when there is none yet. */
  setPassword(id: Id | null, email: string, password: string): Promise<Id>;
};

export const supabaseLogins: Logins = {
  async check(email, password) {
    const response = await sendJson("SUPABASE_PUBLISHABLE_KEY", "/auth/v1/token?grant_type=password", { email, password });
    if (response.status === 400) return null;
    if (response.status === 429) throw new AppError("rate_limited", "Too many tries. Wait a few minutes and try again.");
    if (!response.ok) throw new Error(`Sign-in did not answer (${response.status}).`);
    const { access_token, user } = (await response.json()) as { access_token: string; user: { id: Id } };
    // We keep our own session, so this one is closed at once.
    await send("SUPABASE_PUBLISHABLE_KEY", "/auth/v1/logout?scope=local", {
      method: "POST",
      headers: { Authorization: `Bearer ${access_token}` },
    }).catch(() => undefined);
    return user.id;
  },

  find: (email) => call("atrium_login_id", { address: email }),

  async setPassword(id, email, password) {
    const response = id
      ? await sendJson("SUPABASE_SECRET_KEY", `/auth/v1/admin/users/${id}`, { password, email_confirm: true }, "PUT")
      : await sendJson("SUPABASE_SECRET_KEY", "/auth/v1/admin/users", { email, password, email_confirm: true });
    if (response.status === 422) throw new AppError("invalid", "Choose a stronger password.");
    if (!response.ok) throw new Error(`The password was not saved (${response.status}).`);
    return ((await response.json()) as { id: Id }).id;
  },
};
