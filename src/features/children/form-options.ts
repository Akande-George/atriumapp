import "server-only";
import { data } from "@/data";
import { todayIn } from "@/lib/dates";
import type { Campus } from "@/types";

/** What the child form needs to know about the campus. */
export async function childFormOptions(campus: Campus) {
  const classes = await data.classes.list();
  return {
    today: todayIn(campus.timezone),
    countryCode: campus.phoneCountryCode,
    classes: classes.map(({ id, name, fromAge, upToAge }) => ({ id, name, fromAge, upToAge })),
  };
}
