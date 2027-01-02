import type { TableName } from "./tables";

/** Columns whose name in the database is a reserved word, so it differs from ours. */
const RENAMED: Partial<Record<TableName, Record<string, string>>> = {
  classes: { group: "class_group" },
  overall_reports: { from: "from_date", to: "to_date" },
};
/** The database writes these with an offset. We compare them as text, so they must all look the same. */
const TIMES = new Set(["createdAt", "updatedAt", "pinLockedUntil", "closedAt", "signedInAt", "pickupRequestedAt", "signedOutAt", "submittedAt", "endsAt", "detailsFilledAt"]);
/** Used by the store only. */
const HIDDEN = new Set(["change_no", "entry_no"]);

const toSnake = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toCamel = (name: string) => name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function toDatabase(table: TableName, fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([name, value]) => [RENAMED[table]?.[name] ?? toSnake(name), value]));
}

export function fromDatabase(table: TableName, columns: Record<string, unknown>): Record<string, unknown> {
  const ours = Object.fromEntries(Object.entries(RENAMED[table] ?? {}).map(([name, column]) => [column, name]));
  return Object.fromEntries(
    Object.entries(columns)
      .filter(([column]) => !HIDDEN.has(column))
      .map(([column, value]) => {
        const name = ours[column] ?? toCamel(column);
        return [name, TIMES.has(name) && typeof value === "string" ? new Date(value).toISOString() : value];
      }),
  );
}
