import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT, type JWTPayload } from "jose";
import { cookies } from "next/headers";
import type { FamilyPass, VisitProvider } from "@/data/contracts";
import { campusSlug } from "@/lib/campus-link";
import { assertCan } from "@/lib/permissions";
import type { Actor, Id } from "@/types";
import { sessionKey } from "./auth";
import { resolveActor } from "./identity";
import { clientKey, LINK_DEVICE, PHONE_DEVICE } from "./limits";
import type { DataStore } from "./store";
import { isConfigured } from "./supabase";

/** The kiosk shows a new code every 30 seconds. An old one works a little longer, for a slow phone. */
const TOKEN_SECONDS = 2 * 60;
const VISIT_SECONDS = 20 * 60;
const PASS_SECONDS = 12 * 60 * 60;
/** Keeps the cookie small. */
const MOST_PASSES = 8;
const MAC_BYTES = 16;

const COOKIES = { visit: "atrium_visit", pass: "atrium_pass" } as const;
type Kind = keyof typeof COOKIES;
/** The browser sends these cookies to the parents' page only. */
const COOKIE_PATH = "/scan";

export function createVisits(store: DataStore): VisitProvider {
  /** A different key for each use, so none of these can pass as a staff session or as each other. */
  const keyFor = (use: Kind | "token") => createHmac("sha256", sessionKey()).update(`atrium-scan-${use}`).digest();
  const seconds = () => Math.floor(store.now().getTime() / 1000);
  const mac = (body: Buffer) => createHmac("sha256", keyFor("token")).update(body).digest().subarray(0, MAC_BYTES);

  /** Checked again on every request, so closing a kiosk's account also stops the phones that scanned it. */
  const kioskActor = (staffId: Id, deviceId: string) =>
    store.read((rows) => {
      const actor = resolveActor(rows, staffId, { deviceId: `${PHONE_DEVICE}${deviceId}` });
      return actor?.role === "kiosk" ? actor : null;
    });

  async function save(kind: Kind, staffId: Id, maxAge: number, details: JWTPayload = {}): Promise<void> {
    const value = await new SignJWT(details)
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(staffId)
      .setJti(randomUUID())
      .setExpirationTime(seconds() + maxAge)
      .sign(keyFor(kind));
    (await cookies()).set(COOKIES[kind], value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: COOKIE_PATH,
      maxAge,
    });
  }

  async function read(kind: Kind): Promise<{ actor: Actor; details: JWTPayload } | null> {
    if (!isConfigured()) return null;
    const value = (await cookies()).get(COOKIES[kind])?.value;
    if (!value) return null;
    const verified = await jwtVerify(value, keyFor(kind), { algorithms: ["HS256"], currentDate: store.now() }).catch(() => null);
    if (!verified?.payload.sub || !verified.payload.jti) return null;
    const actor = await kioskActor(verified.payload.sub, verified.payload.jti);
    return actor && { actor, details: verified.payload };
  }

  async function readPasses(): Promise<FamilyPass[]> {
    const passes = (await read("pass"))?.details.passes;
    return Array.isArray(passes) ? (passes as FamilyPass[]) : [];
  }

  return {
    // Kept short, because a QR code with less in it is easier to scan.
    async createToken(actor) {
      assertCan(actor, "kiosk.use");
      const body = Buffer.alloc(20);
      body.write(actor.staffId.replaceAll("-", ""), 0, "hex");
      body.writeUInt32BE(seconds() + TOKEN_SECONDS, 16);
      return Buffer.concat([body, mac(body)]).toString("base64url");
    },

    async start(token) {
      if (!isConfigured()) return false;
      const bytes = Buffer.from(token, "base64url");
      if (bytes.length !== 20 + MAC_BYTES) return false;
      const body = bytes.subarray(0, 20);
      if (!timingSafeEqual(bytes.subarray(20), mac(body)) || body.readUInt32BE(16) < seconds()) return false;
      const staffId = body.toString("hex", 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
      if (!(await kioskActor(staffId, "new"))) return false;
      await save("visit", staffId, VISIT_SECONDS);
      return true;
    },

    async getVisitor() {
      return (await read("visit"))?.actor ?? null;
    },

    async getLinkVisitor(slug, client) {
      if (!isConfigured()) return null;
      return store.read((rows) => {
        const campus = rows.campuses.find((item) => item.active && item.setupComplete && campusSlug(item.name) === slug);
        const kiosk = campus && rows.staff_profiles.find((item) => item.role === "kiosk" && item.status === "active" && item.campusId === campus.id);
        return kiosk ? resolveActor(rows, kiosk.id, { deviceId: `${LINK_DEVICE}${clientKey(client)}` }) : null;
      });
    },

    async savePass(actor, { pickupCodeId, code }) {
      assertCan(actor, "kiosk.use");
      const others = (await readPasses()).filter((item) => item.pickupCodeId !== pickupCodeId);
      await save("pass", actor.staffId, PASS_SECONDS, { passes: [...others, { pickupCodeId, code }].slice(-MOST_PASSES) });
    },

    getPasses: readPasses,

    async forget() {
      const jar = await cookies();
      for (const name of Object.values(COOKIES)) jar.delete({ name, path: COOKIE_PATH });
    },
  };
}
