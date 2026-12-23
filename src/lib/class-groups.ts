export const CLASS_GROUPS = [
  "sparkling-stars",
  "masterpiece",
  "young-disciples",
  "kings-and-priests",
] as const;

export type ClassGroup = (typeof CLASS_GROUPS)[number];
