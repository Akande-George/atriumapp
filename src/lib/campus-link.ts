/** "Lagos (Maryland)" becomes "lagos-maryland". Campus names are unique, so these are too in normal use. */
export const campusSlug = (name: string): string =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
