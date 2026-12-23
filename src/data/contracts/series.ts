import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, Id, IsoDate, Lesson, LessonStatus, Series } from "@/types";

type NamedClass = { id: Id; name: string; group: ClassGroup };

export type SeriesInput = Pick<Series, "title" | "season" | "theme" | "description" | "startDate" | "endDate"> & { classIds: Id[] };
export type SeriesSummary = Pick<Series, "id" | "title" | "season" | "theme" | "startDate" | "endDate" | "coverFileId"> & {
  classes: NamedClass[];
  lessonCount: number;
  /** Made by a church admin for every campus. */
  isShared: boolean;
  canEdit: boolean;
};

export type LessonSummary = Pick<Lesson, "id" | "seriesId" | "topic" | "biblePassage"> & {
  seriesTitle: string;
  /** This campus's own date, status and teacher. */
  date: IsoDate;
  status: LessonStatus;
  teacherName: string | null;
  /** Null when every class in the series has this lesson. */
  schoolClass: NamedClass | null;
};
export type SeriesDetails = SeriesSummary & Pick<Series, "description"> & { canShare: boolean; lessons: LessonSummary[] };

export type LessonInput = Pick<
  Lesson,
  "topic" | "biblePassage" | "memoryVerse" | "aim" | "activity" | "materials" | "classId"
> & {
  /** The first plan. Left out when editing, because dates are changed by moving the lesson. */
  date?: IsoDate;
};
export type LessonDetails = LessonSummary &
  Pick<Lesson, "memoryVerse" | "aim" | "activity" | "materials" | "classId"> & {
    files: { id: Id; name: string; size: number }[];
    teacherWorkerId: Id | null;
    isShared: boolean;
    /** May change the words and files. */
    canEdit: boolean;
    /** May change this campus's date, teacher and status. */
    canSchedule: boolean;
  };

export interface SeriesRepository {
  /** Shared series and the campus's own, for the classes this person covers. Newest first. */
  list(actor: Actor): Promise<SeriesSummary[]>;
  get(actor: Actor, id: Id): Promise<SeriesDetails>;
  /** A church admin on "All campuses" makes a shared series. Everyone else makes one for their campus. */
  create(actor: Actor, input: SeriesInput): Promise<Id>;
  update(actor: Actor, id: Id, input: SeriesInput): Promise<void>;
  /** Church admins only. The campus that made it keeps its own dates. */
  share(actor: Actor, id: Id): Promise<void>;
  /** Copies the lessons and files with new dates. Nothing in the copy is marked taught. */
  duplicate(actor: Actor, id: Id, input: { title: string; startDate: IsoDate }): Promise<Id>;
  archive(actor: Actor, id: Id): Promise<void>;
}

export interface LessonRepository {
  /** Lessons planned between two days, both included. */
  list(actor: Actor, from: IsoDate, to: IsoDate): Promise<LessonSummary[]>;
  get(actor: Actor, id: Id): Promise<LessonDetails>;
  create(actor: Actor, seriesId: Id, input: LessonInput & { date: IsoDate }): Promise<Id>;
  update(actor: Actor, id: Id, input: LessonInput): Promise<void>;
  archive(actor: Actor, id: Id): Promise<Id>;
  /** These three change only this campus's plan, also for a shared series. */
  setTeacher(actor: Actor, id: Id, workerId: Id | null): Promise<void>;
  setTaught(actor: Actor, id: Id, taught: boolean): Promise<void>;
  /** Can also move later lessons that are not taught yet by the same number of days. Returns how many moved. */
  move(actor: Actor, id: Id, date: IsoDate, shiftLater: boolean): Promise<number>;
}
