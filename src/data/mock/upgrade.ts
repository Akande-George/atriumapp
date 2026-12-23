import { emptyRows, TABLE_NAMES, type Rows } from "./tables";

/** Demo data saved before duties existed gave each account a class or the desk. Those accounts are now workers. */
export function upgradeSaved(saved: Partial<Rows>): Rows {
  const rows = emptyRows();
  for (const name of TABLE_NAMES) Object.assign(rows, { [name]: saved[name] ?? [] });
  for (const staff of rows.staff_profiles) if (["teacher", "desk"].includes(staff.role as string)) staff.role = "worker";
  rows.staff_assignments = rows.staff_assignments.filter((item) => item.blockId);
  return rows;
}
