/** The columns of the import file. The first row of the file must use these titles, in any order. */
export const IMPORT_COLUMNS = [
  { field: "firstName", title: "First name", required: true },
  { field: "lastName", title: "Last name", required: true },
  { field: "otherName", title: "Other name", required: false },
  { field: "preferredName", title: "Preferred name", required: false },
  { field: "gender", title: "Gender", required: false },
  { field: "dateOfBirth", title: "Date of birth", required: true },
  { field: "parentName", title: "Parent name", required: true },
  { field: "relationship", title: "Relationship", required: false },
  { field: "phone", title: "Parent phone", required: true },
  { field: "homeAddress", title: "Home address", required: false },
  { field: "school", title: "School", required: false },
  { field: "dateJoined", title: "Date joined", required: false },
  { field: "allergies", title: "Allergies", required: false },
  { field: "medicalNotes", title: "Medical notes", required: false },
  { field: "dataConsent", title: "Data consent", required: true },
  { field: "photoConsent", title: "Photo consent", required: false },
] as const;

export type ImportField = (typeof IMPORT_COLUMNS)[number]["field"];
export type ImportRow = { line: number; name: string; problem: string | null; note: string | null };
export type ImportPreview = { rows: ImportRow[]; readyCount: number };
