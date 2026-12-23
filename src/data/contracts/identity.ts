import type { Actor, Id } from "@/types";

export interface AuthProvider {
  /** False until the app has its Supabase settings. */
  isConfigured(): boolean;
  /** Null when signed out, or when the account or its campus has been turned off. */
  getActor(): Promise<Actor | null>;
  signIn(email: string, password: string): Promise<Actor>;
  /** Uses a link from `staff.passwordLink`, and signs the person in. */
  setPassword(link: string, password: string): Promise<Actor>;
  signOut(): Promise<void>;
  /** Head admins only. Null means all campuses. */
  selectCampus(actor: Actor, campusId: Id | null): Promise<void>;
}
