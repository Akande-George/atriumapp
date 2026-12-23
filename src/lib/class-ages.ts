import { ageOn, birthdayInYear } from "@/lib/dates";
import type { IsoDate, SchoolClass } from "@/types";

type AgeRange = Pick<SchoolClass, "fromAge" | "upToAge">;

/** The class for this age. Undefined once the child is too old for every class. */
export function suggestClass<Item extends AgeRange>(classes: Item[], dateOfBirth: IsoDate, today: IsoDate): Item | undefined {
  const age = ageOn(dateOfBirth, today);
  return classes.find((item) => age >= item.fromAge && age < item.upToAge);
}

export function isTooOld(classes: AgeRange[], dateOfBirth: IsoDate, today: IsoDate): boolean {
  return ageOn(dateOfBirth, today) >= Math.max(...classes.map((item) => item.upToAge));
}

/** The birthday on which a child became old enough for this class. */
export function oldEnoughOn(range: AgeRange, dateOfBirth: IsoDate): IsoDate {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  return birthdayInYear(month, day, year + range.fromAge);
}
