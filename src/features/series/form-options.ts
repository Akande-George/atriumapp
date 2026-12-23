import "server-only";
import { data } from "@/data";

export async function seriesClassOptions() {
  return (await data.classes.list()).map(({ id, name }) => ({ value: id, label: name }));
}
