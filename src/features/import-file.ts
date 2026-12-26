import "server-only";
import { parseCsv } from "@/lib/csv";
import { AppError } from "@/lib/errors";
import type { ImportColumn } from "@/lib/import-columns";

const MAX_ROWS = 500;

/** Reads the rows of an import file. `people` is the word for what it holds, such as "children". */
export function readImportFile<Field extends string>(csv: string, columns: readonly ImportColumn<Field>[], people: string): Record<Field, string>[] {
  const [header, ...lines] = parseCsv(csv);
  if (!header || lines.length === 0) throw new AppError("invalid", `The file has no ${people} in it.`);
  if (lines.length > MAX_ROWS) throw new AppError("invalid", `Import up to ${MAX_ROWS} ${people} at a time.`);
  const titles = header.map((title) => title.toLowerCase());
  const missing = columns.filter((column) => column.required && !titles.includes(column.title.toLowerCase()));
  if (missing.length > 0) {
    throw new AppError("invalid", `The file is missing these columns: ${missing.map((column) => column.title).join(", ")}.`);
  }
  return lines.map(
    (cells) =>
      Object.fromEntries(columns.map(({ field, title }) => [field, cells[titles.indexOf(title.toLowerCase())] ?? ""])) as Record<Field, string>,
  );
}

/** Reads 2020-03-31 and 31/03/2020. */
export function readDate(value: string): string {
  const dayFirst = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  return dayFirst ? `${dayFirst[3]}-${dayFirst[2].padStart(2, "0")}-${dayFirst[1].padStart(2, "0")}` : value;
}
