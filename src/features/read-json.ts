import "server-only";

/** Reads answers sent beside a file. Anything unreadable becomes null, which the schema then refuses. */
export function readJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}
