import { emptyRows, TABLE_NAMES, type Rows } from "./tables";

/** Roles that older demo data may hold, and what they are now. */
const RENAMED: Record<string, "hod" | "worker"> = { coordinator: "hod", teacher: "worker", desk: "worker" };

/** Opens demo data saved by an older version. Tables that no longer exist are left behind. */
export function upgradeSaved(saved: Partial<Rows>): Rows {
  const rows = emptyRows();
  for (const name of TABLE_NAMES) Object.assign(rows, { [name]: saved[name] ?? [] });
  for (const staff of rows.staff_profiles) {
    staff.role = RENAMED[staff.role] ?? staff.role;
    staff.fullName = staff.fullName.replace(/ Coordinator (\d)$/, " HOD $1").replace(/^Church Admin$/, "Head Admin");
  }
  return rows;
}
