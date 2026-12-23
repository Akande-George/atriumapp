import { AsyncLocalStorage } from "node:async_hooks";
import type { Actor, Id } from "@/types";

/** Who is asking and where they work. Only that campus's records are loaded, and the database checks it again. */
export type Place = { staffId: Id | null; campusId: Id | null };

const places = new AsyncLocalStorage<Place>();
/** The server itself, for example while someone signs in. */
const SERVER: Place = { staffId: null, campusId: null };

export const currentPlace = (): Place => places.getStore() ?? SERVER;

const isActor = (value: unknown): value is Actor => typeof value === "object" && value !== null && "staffId" in value && "role" in value;

/** Every repository method takes the signed-in person first. This remembers their campus while the method runs. */
export function inPlace<Repository extends object>(repository: Repository): Repository {
  const methods = Object.entries(repository).map(([name, method]: [string, (...args: unknown[]) => unknown]) => [
    name,
    (...args: unknown[]) => {
      const [actor] = args;
      const place = isActor(actor) ? { staffId: actor.staffId, campusId: actor.campusId } : SERVER;
      return places.run(place, () => method.apply(repository, args));
    },
  ]);
  return Object.fromEntries(methods) as Repository;
}
