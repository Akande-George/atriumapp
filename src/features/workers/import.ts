import "server-only";
import { data } from "@/data";
import type { WorkerInput } from "@/data/contracts";
import { readDate, readImportFile } from "@/features/import-file";
import { MONTH_NAMES, todayIn } from "@/lib/dates";
import { WORKER_IMPORT_COLUMNS, type ImportPreview, type ImportRow } from "@/lib/import-columns";
import { campusOf } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import type { Actor } from "@/types";
import { workerSchema } from "./schemas";

/** Reads 31/03, 31 March, 31-Mar (as Excel writes it) and full dates. The year is optional. Null when it cannot be read. */
export function readBirthday(value: string): { birthDay: string; birthMonth: string; birthYear: string } | null {
  if (value === "") return { birthDay: "", birthMonth: "", birthYear: "" };
  const full = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (full) return { birthDay: full[3], birthMonth: full[2], birthYear: full[1] };
  const dayFirst = /^(\d{1,2})[\s/.-]+(\d{1,2}|[a-z]{3,9})(?:[\s/.,-]+(\d{4}))?$/i.exec(value);
  if (!dayFirst) return null;
  const [, birthDay, month, birthYear = ""] = dayFirst;
  if (/^\d/.test(month)) return { birthDay, birthMonth: month, birthYear };
  const index = MONTH_NAMES.findIndex((name) => name.toLowerCase().startsWith(month.toLowerCase()));
  return index < 0 ? null : { birthDay, birthMonth: String(index + 1), birthYear };
}

/** Checks every row. Used for the preview, and again when saving, so the browser's copy is never trusted. */
export async function checkWorkerImport(actor: Actor, csv: string): Promise<{ preview: ImportPreview; ready: WorkerInput[] }> {
  const lines = readImportFile(csv, WORKER_IMPORT_COLUMNS, "workers");
  const [campus, saved] = await Promise.all([data.campuses.get(actor, campusOf(actor)), data.workers.list(actor)]);
  const today = todayIn(campus.timezone);
  const keyOf = (name: string, phone: string) => `${name.toLowerCase().replace(/\s+/g, " ")}|${phone}`;
  const known = new Set(saved.map((worker) => keyOf(worker.fullName, worker.phone)));
  const phones = new Set(saved.map((worker) => worker.phone));
  const seen = new Set<string>();
  const ready: WorkerInput[] = [];

  const rows = lines.map((cells, index): ImportRow => {
    const { birthday, dateJoined, ...rest } = cells;
    const row = { line: index + 2, name: cells.fullName || "No name", note: null };
    const fail = (problem: string): ImportRow => ({ ...row, problem });
    const born = readBirthday(birthday);
    if (!born) return fail("Write the birthday as 31/03 or 31/03/1990.");
    const parsed = workerSchema.safeParse({ ...rest, ...born, dateJoined: readDate(dateJoined) || today });
    if (!parsed.success) return fail(parsed.error.issues.map((issue) => issue.message).join(" "));
    if (parsed.data.dateJoined > today) return fail("The date joined cannot be in the future.");
    const phone = normalisePhone(parsed.data.phone, campus.phoneCountryCode);
    if (!phone) return fail("Enter a valid phone number.");
    const key = keyOf(parsed.data.fullName, phone);
    if (known.has(key)) return fail("This worker is already in this campus.");
    if (seen.has(key)) return fail("This worker is in the file twice.");
    seen.add(key);
    ready.push(parsed.data);
    const isShared = phones.has(phone);
    phones.add(phone);
    return { ...row, problem: null, note: isShared ? "Another worker has the same phone number." : null };
  });
  return { preview: { rows, readyCount: ready.length }, ready };
}
