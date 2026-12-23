import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, Id, IsoDate } from "@/types";

export type Birthday = {
  kind: "child" | "worker";
  id: Id;
  name: string;
  initials: string;
  photoFileId: Id | null;
  /** The class of a child, or the role of a worker. */
  place: string;
  classGroup: ClassGroup | null;
  /** The day it is kept this year. 29 February is kept on 28 February when there is no 29th. */
  date: IsoDate;
  /** Null when a worker has not given a birth year, or when this person does not manage them. */
  turning: number | null;
  /** Who gets the wishes: a child's parent, or the worker. Null when this person may not see the number. */
  contact: { name: string; phone: string } | null;
};

export interface BirthdayRepository {
  /** Children this person may see and workers in their campus, by date. Both days are included. */
  list(actor: Actor, from: IsoDate, to: IsoDate): Promise<Birthday[]>;
}
