import type { Actor, Id, Role } from "@/types";

export type DemoAccount = {
  staffId: Id;
  campusId: Id | null;
  role: Role;
  /** What the account covers, for example a block or class name. */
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
}
