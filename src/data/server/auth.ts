import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import type { AuthProvider } from "@/data/contracts";
import { AppError, forbiddenError, notFoundError } from "@/lib/errors";
import type { Actor, Id, StaffProfile } from "@/types";
import type { Mailer } from "./email";
import { resolveActor } from "./identity";
import { addTry, clearTries, clientKey, triesUsed } from "./limits";
import type { DataStore } from "./store";
import { isConfigured, type Logins } from "./supabase";

const COOKIE = "atrium_session";
const SESSION_SECONDS = 60 * 60 * 12;
const LINK_SECONDS = 60 * 60 * 24 * 3;
const OWN_LINK_SECONDS = 60 * 60;
/** For one address, for one device or network, and for all real emails together, so nobody can use us to flood inboxes. */
const LINKS_PER_HOUR = 3;
/** People in one church building can share a network. */
const LINKS_PER_CLIENT = 20;
/** After this many requests, real or not, made-up ones are no longer written down, so nobody can fill the database. */
const FLOOD_PER_HOUR = 1000;
const ALL_LINKS_PER_HOUR = 60;
const PASSWORD_TRIES = 10;
const PASSWORD_MINUTES = 15;

const oldLink = () => new AppError("invalid", "This link no longer works. Ask for a new one.");

/** Made from the secret key unless `SESSION_SECRET` is set, so there is one thing less to set up. A new secret key signs everyone out. */
export function sessionKey(): Uint8Array {
  const own = process.env.SESSION_SECRET;
  if (own && own.length >= 32) return new TextEncoder().encode(own);
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return createHmac("sha256", secret).update("atrium-session").digest();
}
/** A different key, so a password link can never pass as a session. */
const linkKey = () => createHmac("sha256", sessionKey()).update("atrium-password-link").digest();

/** For someone else's account: they open the link and choose a password. It stops working once used, or when the account changes. */
export function signPasswordLink({ id, updatedAt }: Pick<StaffProfile, "id" | "updatedAt">, seconds = LINK_SECONDS): Promise<string> {
  return new SignJWT({ v: updatedAt })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(id)
    .setExpirationTime(`${seconds}s`)
    .sign(linkKey());
}

export function createAuth(store: DataStore, logins: Logins, mailer: Mailer): AuthProvider {
  const staffRow = (id: Id) => store.read((rows) => rows.staff_profiles.find((item) => item.id === id) ?? null);

  /** The session belongs to the account as it is now. Turning it off, or a new role or password, ends it. */
  async function save({ id, updatedAt }: StaffProfile, campusId: Id | null = null): Promise<void> {
    const token = await new SignJWT({ campusId, v: updatedAt })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(id)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${SESSION_SECONDS}s`)
      .sign(sessionKey());
    (await cookies()).set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_SECONDS,
    });
  }

  async function enter(staffId: Id): Promise<Actor | null> {
    const found = await store.read((rows) => ({ actor: resolveActor(rows, staffId), staff: rows.staff_profiles.find((item) => item.id === staffId) }));
    if (!found.actor || !found.staff) return null;
    await save(found.staff);
    return found.actor;
  }

  return {
    isConfigured,

    async getActor() {
      if (!isConfigured()) return null;
      const token = (await cookies()).get(COOKIE)?.value;
      if (!token) return null;
      const verified = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"] }).catch(() => null);
      const staffId = verified?.payload.sub;
      if (!staffId) return null;
      const { campusId, jti, v } = verified.payload;
      return store.read((rows) => {
        if (rows.staff_profiles.find((item) => item.id === staffId)?.updatedAt !== v) return null;
        return resolveActor(rows, staffId, { campusId: typeof campusId === "string" ? campusId : null, deviceId: jti });
      });
    },

    async signIn(email, password) {
      const address = email.trim().toLowerCase();
      const key = `password:${address}`;
      // Counted before the password is checked, so many tries at the same moment cannot slip past.
      const isAllowed = await store.write(null, (tx) => {
        if (triesUsed(tx.rows, key, tx.now) >= PASSWORD_TRIES) return false;
        addTry(tx, key, PASSWORD_MINUTES);
        return true;
      });
      if (!isAllowed) throw new AppError("rate_limited", `Too many tries. Wait ${PASSWORD_MINUTES} minutes and try again.`);
      const userId = await logins.check(address, password);
      const staff = userId && (await store.read((rows) => rows.staff_profiles.find((item) => item.userId === userId) ?? null));
      const actor = staff ? await enter(staff.id) : null;
      // The same words for every reason, so nobody learns which addresses exist.
      if (!actor) throw new AppError("invalid", "That email or password is not right.");
      await store.write(null, (tx) => clearTries(tx, key));
      return actor;
    },

    async setPassword(link, password) {
      const verified = await jwtVerify(link, linkKey(), { algorithms: ["HS256"] }).catch(() => null);
      const { sub, v } = verified?.payload ?? {};
      const staff = sub ? await staffRow(sub) : null;
      if (!staff || staff.updatedAt !== v || staff.status === "inactive") throw oldLink();
      const known = staff.userId ?? (await logins.find(staff.email));
      // Never the login of another account, even if the addresses match.
      if (known && (await store.read((rows) => rows.staff_profiles.some((item) => item.userId === known && item.id !== staff.id)))) throw oldLink();
      const userId = await logins.setPassword(known, staff.email, password);
      await store.write(null, (tx) => {
        if (tx.find("staff_profiles", staff.id).updatedAt !== v) throw oldLink();
        tx.update("staff_profiles", staff.id, { status: "active", userId });
      });
      const actor = await enter(staff.id);
      if (!actor) throw oldLink();
      return actor;
    },

    canEmailLinks: () => isConfigured() && mailer.isConfigured(),

    async requestPasswordLink(email, client, later) {
      const address = email.trim().toLowerCase();
      const answer = await store.write(null, (tx) => {
        const own = `password-link:${address}`;
        const place = `password-link-from:${clientKey(client)}`;
        const requests = "password-link:requests";
        const staff = tx.rows.staff_profiles.find((item) => item.email === address);
        // In a flood, nothing more is written for made-up requests, and real accounts are still served.
        const isFlood = triesUsed(tx.rows, requests, tx.now) >= FLOOD_PER_HOUR;
        if (!isFlood) {
          if (triesUsed(tx.rows, place, tx.now) >= LINKS_PER_CLIENT) return "limited";
          addTry(tx, place, 60);
          addTry(tx, requests, 60);
        }
        // Counted for unknown addresses too, so the limit gives nothing away. In a flood they are not, so it is not shown.
        if (triesUsed(tx.rows, own, tx.now) >= LINKS_PER_HOUR) return isFlood ? null : "limited";
        if (staff || !isFlood) addTry(tx, own, 60);

        // Kiosks have no inbox. The account itself is not changed, so a stranger cannot sign someone out this way.
        if (!staff || staff.status === "inactive" || staff.role === "kiosk") return null;
        // Only real emails count here, so made-up addresses cannot use it up. Reaching it is not shown, because that would tell which addresses exist.
        const all = "password-link:all";
        if (triesUsed(tx.rows, all, tx.now) >= ALL_LINKS_PER_HOUR) return "full";
        addTry(tx, all, 60);
        return { ...staff };
      });
      if (answer === "limited") throw new AppError("rate_limited", "Too many links were asked for. Wait an hour, or ask your campus admin.");
      if (answer === "full") console.error("Password links stopped: the limit for everyone was reached.");
      if (answer === null || answer === "full") return;
      const staff = answer;
      later(async () => {
        try {
          const token = await signPasswordLink(staff, OWN_LINK_SECONDS);
          await mailer.sendPasswordLink({ to: staff.email, name: staff.fullName, from: null, token });
        } catch (error) {
          console.error("Password email failed:", error instanceof Error ? error.message : "unknown error");
        }
      });
    },

    async signOut() {
      (await cookies()).delete(COOKIE);
    },

    async selectCampus(actor, campusId) {
      if (actor.role !== "church_admin") throw forbiddenError();
      const staff = await staffRow(actor.staffId);
      if (!staff) throw notFoundError();
      if (campusId !== null) {
        const exists = await store.read((rows) => rows.campuses.some((campus) => campus.id === campusId));
        if (!exists) throw notFoundError();
      }
      await save(staff, campusId);
    },
  };
}
