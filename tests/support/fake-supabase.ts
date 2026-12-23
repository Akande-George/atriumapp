import { createServer, type IncomingMessage } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { DatabaseError } from "@/data/server/store";
import { callAsServer, createPostgres, fill, loginsFor, restore } from "./postgres";
import { buildSeed } from "./seed";

/**
 * Stands in for Supabase, and for Resend, in the browser tests: one for each app server, on the ports after the first.
 * The database is a real Postgres with our own SQL files. Only the web addresses in front of it are imitated.
 */
const PUBLISHABLE = "test-publishable-key";
const SECRET = "test-secret-key";
const RESEND = "test-resend-key";
const [firstPort, count] = process.argv.slice(2).map(Number);

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

function serve(db: PGlite, port: number) {
  const files = new Map<string, Buffer>();
  const logins = loginsFor(db);
  let emails: unknown[] = [];

  async function answer(request: IncomingMessage): Promise<{ status: number; body?: unknown }> {
    const { pathname } = new URL(request.url!, "http://localhost");
    const route = `${request.method} ${pathname}`;
    if (route === "GET /ready") return { status: 200, body: {} };
    if (route === "POST /reset") {
      files.clear();
      emails = [];
      await restore(db);
      return { status: 200, body: {} };
    }

    if (route === "GET /emails") return { status: 200, body: emails };
    if (route === "POST /emails") {
      if (request.headers.authorization !== `Bearer ${RESEND}`) return { status: 401, body: {} };
      emails.push(JSON.parse((await bodyOf(request)).toString()));
      return { status: 200, body: { id: "test" } };
    }

    const isSignIn = pathname === "/auth/v1/token" || pathname === "/auth/v1/logout";
    if (request.headers.apikey !== (isSignIn ? PUBLISHABLE : SECRET)) return { status: 401, body: { message: "Wrong key" } };
    const bytes = await bodyOf(request);
    const file = pathname.match(/^\/storage\/v1\/object\/files\/([\w-]+)$/)?.[1];
    if (file) {
      if (request.method === "POST") return void files.set(file, bytes), { status: 200, body: {} };
      if (request.method === "DELETE") return { status: files.delete(file) ? 200 : 404, body: {} };
      return files.has(file) ? { status: 200, body: files.get(file) } : { status: 404, body: {} };
    }

    const input = bytes.length > 0 ? JSON.parse(bytes.toString()) : {};
    if (pathname.startsWith("/rest/v1/rpc/")) {
      return { status: 200, body: await callAsServer(db, pathname.split("/").at(-1)!, input) };
    }
    if (route === "POST /auth/v1/logout") return { status: 204 };
    if (route === "POST /auth/v1/token") {
      const id = await logins.check(input.email, input.password);
      return id ? { status: 200, body: { access_token: "test-token", user: { id } } } : { status: 400, body: {} };
    }
    if (route === "POST /auth/v1/admin/users") return { status: 200, body: { id: await logins.setPassword(null, input.email, input.password) } };
    const login = pathname.match(/^\/auth\/v1\/admin\/users\/([\w-]+)$/)?.[1];
    if (login && request.method === "PUT") return { status: 200, body: { id: await logins.setPassword(login, "", input.password) } };
    return { status: 404, body: {} };
  }

  createServer((request, response) => {
    answer(request)
      .catch((error: unknown) => {
        if (!(error instanceof DatabaseError)) console.error(error);
        const { code, message } = error as DatabaseError;
        return { status: 400, body: { code, message } };
      })
      .then(({ status, body }) => {
        const isFile = Buffer.isBuffer(body);
        response.writeHead(status, { "Content-Type": isFile ? "application/octet-stream" : "application/json" });
        response.end(isFile ? body : body === undefined ? undefined : JSON.stringify(body));
      });
  }).listen(port);
}

async function main() {
  const first = await createPostgres();
  await fill(first, buildSeed(new Date()));
  const copy = await first.dumpDataDir("none");
  // The first port opens last, because the tests wait for it.
  for (let index = 1; index < count; index++) serve(await PGlite.create({ loadDataDir: copy }), firstPort + index);
  serve(first, firstPort);
}

void main();
