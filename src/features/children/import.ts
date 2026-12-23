import "server-only";
import { data } from "@/data";
import type { NewChildInput } from "@/data/contracts";
import { suggestClass } from "@/lib/class-ages";
import { parseCsv } from "@/lib/csv";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { IMPORT_COLUMNS, type ImportField, type ImportPreview, type ImportRow } from "@/lib/import-columns";
import { campusOf } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import type { Actor } from "@/types";
import { newChildSchema, type NewChildOutput } from "./schemas";

const MAX_ROWS = 500;

export function toNewChild(values: NewChildOutput): NewChildInput {
  const { classId, familyId, parentName, relationship, phone, dataConsent, photoConsent, consentGivenBy, ...rest } = values;
  const { allergies, medicalNotes, specialNeeds, emergencyContactName, emergencyContactPhone, doNotReleaseTo, ...details } = rest;
  if (!dataConsent) throw new AppError("invalid", "A parent must agree before you can save their child's details.");
  return {
    ...details,
    classId: classId || null,
    care: { allergies, medicalNotes, specialNeeds, emergencyContactName, emergencyContactPhone, doNotReleaseTo },
    family: familyId ? { familyId } : { parentName, relationship: relationship || "Parent", phone },
    photoConsent: photoConsent === "" ? null : photoConsent === "yes",
    consentGivenBy: consentGivenBy || parentName,
  };
}

/** Reads 2020-03-31 and 31/03/2020. */
function readDate(value: string): string {
  const dayFirst = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  return dayFirst ? `${dayFirst[3]}-${dayFirst[2].padStart(2, "0")}-${dayFirst[1].padStart(2, "0")}` : value;
}

function readYesNo(value: string): "yes" | "no" | "" {
  const answer = value.toLowerCase();
  if (["yes", "y", "true"].includes(answer)) return "yes";
  return ["no", "n", "false"].includes(answer) ? "no" : "";
}

function readGender(value: string): "male" | "female" | "" {
  const answer = value.toLowerCase();
  if (["male", "m", "boy"].includes(answer)) return "male";
  return ["female", "f", "girl"].includes(answer) ? "female" : "";
}

/** Checks every row. Used for the preview, and again when saving, so the browser's copy is never trusted. */
export async function checkImport(actor: Actor, csv: string): Promise<{ preview: ImportPreview; ready: NewChildInput[] }> {
  const [header, ...lines] = parseCsv(csv);
  if (!header || lines.length === 0) throw new AppError("invalid", "The file has no children in it.");
  if (lines.length > MAX_ROWS) throw new AppError("invalid", `Import up to ${MAX_ROWS} children at a time.`);
  const titles = header.map((title) => title.toLowerCase());
  const missing = IMPORT_COLUMNS.filter((column) => column.required && !titles.includes(column.title.toLowerCase()));
  if (missing.length > 0) {
    throw new AppError("invalid", `The file is missing these columns: ${missing.map((column) => column.title).join(", ")}.`);
  }

  const [campus, classes] = await Promise.all([data.campuses.get(actor, campusOf(actor)), data.classes.list()]);
  const today = todayIn(campus.timezone);
  const seen = new Set<string>();

  const checked = lines.map((cells): { name: string; input: NewChildInput | null; problem: string | null } => {
    const cell = (field: ImportField) => {
      const title = IMPORT_COLUMNS.find((column) => column.field === field)?.title.toLowerCase() ?? "";
      return cells[titles.indexOf(title)] ?? "";
    };
    const name = `${cell("firstName")} ${cell("lastName")}`.trim() || "No name";
    const parsed = newChildSchema.safeParse({
      firstName: cell("firstName"),
      lastName: cell("lastName"),
      otherName: cell("otherName"),
      preferredName: cell("preferredName"),
      gender: readGender(cell("gender")),
      dateOfBirth: readDate(cell("dateOfBirth")),
      homeAddress: cell("homeAddress"),
      school: cell("school"),
      dateJoined: readDate(cell("dateJoined")) || today,
      allergies: cell("allergies"),
      medicalNotes: cell("medicalNotes"),
      classId: "",
      familyId: null,
      parentName: cell("parentName"),
      relationship: cell("relationship"),
      phone: cell("phone"),
      dataConsent: readYesNo(cell("dataConsent")) === "yes",
      photoConsent: readYesNo(cell("photoConsent")),
      consentGivenBy: "",
    });
    const fail = (problem: string) => ({ name, input: null, problem });
    if (!parsed.success) return fail(parsed.error.issues.map((issue) => issue.message).join(" "));
    const { dateOfBirth, dateJoined, phone } = parsed.data;
    if (dateOfBirth > today) return fail("The date of birth is in the future.");
    if (dateJoined > today || dateJoined < dateOfBirth) return fail("Check the date joined.");
    if (!suggestClass(classes, dateOfBirth, today)) return fail("This child is too old for the classes.");
    if (!normalisePhone(phone, campus.phoneCountryCode)) return fail("Enter a valid phone number.");
    const key = `${name.toLowerCase()}|${dateOfBirth}`;
    if (seen.has(key)) return fail("This child is in the file twice.");
    seen.add(key);
    return { name, input: toNewChild(parsed.data), problem: null };
  });

  const inputs = checked.flatMap((row) => row.input ?? []);
  const matches = new Map((await data.children.findDuplicates(actor, inputs)).map((found, index) => [inputs[index], found]));
  const ready: NewChildInput[] = [];
  const rows = checked.map(({ name, input, problem }, index): ImportRow => {
    const line = index + 2;
    const found = input ? (matches.get(input) ?? []) : [];
    const registered = found.find((match) => match.kind === "child" || match.familyId === null);
    if (!input || registered) return { line, name, problem: problem ?? registered?.description ?? null, note: null };
    ready.push(input);
    return { line, name, problem: null, note: found.length > 0 ? "Joins a family that uses the same phone number." : null };
  });
  return { preview: { rows, readyCount: ready.length }, ready };
}
