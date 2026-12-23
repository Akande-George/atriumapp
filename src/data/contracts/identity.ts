import type { Actor, Id } from "@/types";

export interface AuthProvider {
  /** False until the app has its Supabase settings. */
  isConfigured(): boolean;
  /** Null when signed out, or when the account or its campus has been turned off. */
  getActor(): Promise<Actor | null>;
  signIn(email: string, password: string): Promise<Actor>;
  /** Uses a link from `staff.passwordLink`, and signs the person in. */
  setPassword(link: string, password: string): Promise<Actor>;
  /** False until the email settings are in place. */
  canEmailLinks(): boolean;
  /**
   * For someone who forgot their password. It never says whether the address has an account.
   * The email is handed to `later`, to send after the answer, so the time taken does not say it either.
   */
  requestPasswordLink(email: string, later: (task: () => Promise<void>) => void): Promise<void>;
  signOut(): Promise<void>;
  /** Head admins only. Null means all campuses. */
  selectCampus(actor: Actor, campusId: Id | null): Promise<void>;
}
