import type { Actor, Id, Role } from "@/types";

export type DemoAccount = {
  staffId: Id;
  campusId: Id | null;
  role: Role;
  /** Who it is, when several people have the role, and where they serve today. */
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
  /** Head admins only. Null means all campuses. */
  selectCampus(actor: Actor, campusId: Id | null): Promise<void>;
}
