import type { Actor, Id } from "@/types";

/** What a parent's phone keeps after signing children in, so it can show the code again and ask for pickup without it. */
export type FamilyPass = { pickupCodeId: Id; code: string };

/**
 * A parent's phone that scanned the code on a kiosk. It may do only what that kiosk may do, and only through the "/scan" page.
 * It is kept apart from staff sign-in, so a scan can never open the rest of the app.
 */
export interface VisitProvider {
  /** The short-lived part of the address inside the QR code. */
  createToken(actor: Actor): Promise<string>;
  /** False when the code is out of date or not ours. */
  start(token: string): Promise<boolean>;
  /** Null when the phone has not scanned a code in the last few minutes. */
  getVisitor(): Promise<Actor | null>;
  /**
   * Someone who opened a campus's public registration link, without scanning. They act as that campus's kiosk, so what they save shows as
   * not checked. Null when there is no such campus, or it has no kiosk account. `client` is their network address.
   */
  getLinkVisitor(slug: string, client: string | null): Promise<Actor | null>;
  /** Added to the ones the phone has, because one phone can sign children in more than once. */
  savePass(actor: Actor, pass: FamilyPass): Promise<void>;
  /** Oldest first. The phone may have been given them at another kiosk, so each is checked when it is used. */
  getPasses(): Promise<FamilyPass[]>;
  forget(): Promise<void>;
}
