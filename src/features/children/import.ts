import "server-only";
import { data } from "@/data";
import type { NewChildInput } from "@/data/contracts";
import { readDate, readImportFile } from "@/features/import-file";
import { suggestClass } from "@/lib/class-ages";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { IMPORT_COLUMNS, type ImportPreview, type ImportRow } from "@/lib/import-columns";
import { campusOf } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import type { Actor } from "@/types";
import { newChildSchema, type NewChildOutput } from "./schemas";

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
  const lines = readImportFile(csv, IMPORT_COLUMNS, "children");
  const [campus, classes] = await Promise.all([data.campuses.get(actor, campusOf(actor)), data.classes.list()]);
  const today = todayIn(campus.timezone);
  const seen = new Set<string>();

  const checked = lines.map((cells): { name: string; input: NewChildInput | null; problem: string | null } => {
    const name = `${cells.firstName} ${cells.lastName}`.trim() || "No name";
    const parsed = newChildSchema.safeParse({
      firstName: cells.firstName,
      lastName: cells.lastName,
      otherName: cells.otherName,
      preferredName: cells.preferredName,
      gender: readGender(cells.gender),
      dateOfBirth: readDate(cells.dateOfBirth),
      homeAddress: cells.homeAddress,
      school: cells.school,
      dateJoined: readDate(cells.dateJoined) || today,
      allergies: cells.allergies,
      medicalNotes: cells.medicalNotes,
      classId: "",
      familyId: null,
      parentName: cells.parentName,
      relationship: cells.relationship,
      phone: cells.phone,
      dataConsent: readYesNo(cells.dataConsent) === "yes",
      photoConsent: readYesNo(cells.photoConsent),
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
    const registered = found.find((match) => match.kind === "child");
    if (!input || registered) return { line, name, problem: problem ?? registered?.description ?? null, note: null };
    ready.push(input);
    return { line, name, problem: null, note: found.length > 0 ? "Joins a family that uses the same phone number." : null };
  });
  return { preview: { rows, readyCount: ready.length }, ready };
}
