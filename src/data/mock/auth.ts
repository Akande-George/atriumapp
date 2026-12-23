import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import type { AuthProvider } from "@/data/contracts";
import { AppError, forbiddenError, notFoundError } from "@/lib/errors";
import { campusOf } from "@/lib/permissions";
import type { Id } from "@/types";
import { demoAccounts, resolveActor, type SessionChoice } from "./identity";
import { activeDuties } from "./schedule-rules";
import type { MockStore } from "./store";

const COOKIE = "atrium_session";
const MAX_AGE_SECONDS = 60 * 60 * 12;

function isAvailable(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_MODE === "true";
}

function assertAvailable(): void {
  if (!isAvailable()) throw new AppError("forbidden", "Demo login is turned off.");
}

function sessionKey(dataFolder: string): Uint8Array {
  const configured = process.env.SESSION_SECRET;
  if (configured && configured.length >= 32) return new TextEncoder().encode(configured);
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set SESSION_SECRET to at least 32 characters.");
  }
  const file = path.join(dataFolder, "session-secret");
  if (!existsSync(file)) {
    mkdirSync(dataFolder, { recursive: true });
    writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return new TextEncoder().encode(readFileSync(file, "utf8"));
}

export function createDemoAuth(store: MockStore, dataFolder: string): AuthProvider {
  async function save(staffId: Id, { campusId, serviceId }: SessionChoice = {}): Promise<void> {
    const token = await new SignJWT({ campusId, serviceId })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(staffId)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${MAX_AGE_SECONDS}s`)
      .sign(sessionKey(dataFolder));
    (await cookies()).set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
    });
  }

  return {
    isAvailable,

    async listDemoAccounts() {
      assertAvailable();
      return store.read((rows) => demoAccounts(rows, store.now()));
    },

    async getActor() {
      if (!isAvailable()) return null;
      const token = (await cookies()).get(COOKIE)?.value;
      if (!token) return null;
      const verified = await jwtVerify(token, sessionKey(dataFolder), { algorithms: ["HS256"] }).catch(() => null);
      const staffId = verified?.payload.sub;
      if (!staffId) return null;
      const { campusId, serviceId, jti } = verified.payload;
      const text = (value: unknown) => (typeof value === "string" ? value : null);
      return store.read((rows) => resolveActor(rows, staffId, store.now(), { campusId: text(campusId), serviceId: text(serviceId), deviceId: jti }));
    },

    async signIn(staffId) {
      assertAvailable();
      const actor = await store.read((rows) => resolveActor(rows, staffId, store.now()));
      if (!actor) throw notFoundError();
      await save(actor.staffId);
      return actor;
    },

    async signOut() {
      (await cookies()).delete(COOKIE);
    },

    async selectCampus(actor, campusId) {
      if (actor.role !== "church_admin") throw forbiddenError();
      if (campusId !== null) {
        const exists = await store.read((rows) => rows.campuses.some((campus) => campus.id === campusId));
        if (!exists) throw notFoundError();
      }
      await save(actor.staffId, { campusId });
    },

    async selectDuty(actor, serviceId) {
      const mine = await store.read((rows) => activeDuties(rows, actor.staffId, campusOf(actor), store.now()));
      if (!mine.some(({ service }) => service.id === serviceId)) throw notFoundError();
      await save(actor.staffId, { serviceId });
    },
  };
}
