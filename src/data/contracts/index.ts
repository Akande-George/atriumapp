import type { AuthProvider } from "./identity";
import type { CampusRepository, ClassRepository, SetupRepository, StaffRepository } from "./organisation";

export type * from "./identity";
export type * from "./organisation";

/** Everything the app can ask for. The mock and Supabase versions both provide this. */
export type DataLayer = {
  auth: AuthProvider;
  campuses: CampusRepository;
  setup: SetupRepository;
  classes: ClassRepository;
  staff: StaffRepository;
};
