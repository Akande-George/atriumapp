import type { AccountRole, Actor, Id } from "@/types";

export type DemoAccount = {
  staffId: Id;
  campusId: Id | null;
  role: AccountRole;
  /** A coordinator's blocks, or where a worker serves today. */
  scope: string;
};

/** Phase 11 replaces the demo version with Supabase login. */
export interface AuthProvider {
  /** False when demo login must refuse to run. */
  isAvailable(): boolean;
  listDemoAccounts(): Promise<DemoAccount[]>;
  /** Null when signed out, or when the account or its campus has been turned off. */
  getActor(): Promise<Actor | null>;
  signIn(staffId: Id): Promise<Actor>;
  signOut(): Promise<void>;
  /** Church admins only. Null means all campuses. */
  selectCampus(actor: Actor, campusId: Id | null): Promise<void>;
  /** For a worker with duties at two open services: which one they are using. */
  selectDuty(actor: Actor, serviceId: Id): Promise<void>;
}
