export type StartingLayout = "one" | "two";

/** Starting points only. A campus can rename, add or move blocks afterwards. Classes are matched by position. */
export const STARTING_LAYOUTS: Record<StartingLayout, { name: string; classPositions: number[] }[]> = {
  one: [{ name: "Atrium", classPositions: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }],
  two: [
    { name: "Atrium 1", classPositions: [1, 2, 3, 4, 5] },
    { name: "Atrium 2", classPositions: [6, 7, 8, 9, 10] },
  ],
};
