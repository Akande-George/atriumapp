import type { LessonInput, LessonRepository, LessonSummary } from "@/data/contracts";
import { addDays, daysBetween, isRealDate } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, can, campusOf } from "@/lib/permissions";
import type { Actor, CampusLesson, Id, IsoDate, Lesson, Series } from "@/types";
import { coversClass, todayAt } from "./access";
import { canEditSeries, canSeeSeries, findEditableSeries, seriesClasses } from "./series";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";
import { canSeeWorker } from "./workers";

/** Moving many lessons at once must not push one past the dates the app can hold. */
export function assertPlanDate(date: IsoDate): IsoDate {
  if (!isRealDate(date)) throw new AppError("invalid", "That would move a lesson too far away. Choose a nearer date.");
  return date;
}

type Plan = Pick<CampusLesson, "date" | "status" | "teacherWorkerId">;

/** A shared lesson follows the plan of the campus being looked at. */
const planCampus = (actor: Actor, lesson: Lesson): Id | null => lesson.campusId ?? actor.campusId;

/** Until a campus changes something, the date from the lesson is used. */
export function planOf(rows: Rows, actor: Actor, lesson: Lesson): Plan {
  const campusId = planCampus(actor, lesson);
  const saved = rows.campus_lessons.find((item) => item.lessonId === lesson.id && item.campusId === campusId);
  return saved ?? { date: lesson.date, status: "planned", teacherWorkerId: null };
}

export function canSeeLesson(rows: Rows, actor: Actor, lesson: Lesson): boolean {
  const series = rows.series.find((item) => item.id === lesson.seriesId) as Series;
  return !lesson.archived && canSeeSeries(rows, actor, series) && (lesson.classId === null || coversClass(actor, lesson.classId));
}

export const lessonsOf = (rows: Rows, actor: Actor, series: Series): Lesson[] =>
  rows.lessons.filter((item) => item.seriesId === series.id && canSeeLesson(rows, actor, item));

export function findLesson(rows: Rows, actor: Actor, id: Id): Lesson {
  const lesson = rows.lessons.find((item) => item.id === id);
  if (!lesson || !canSeeLesson(rows, actor, lesson)) throw notFoundError();
  return lesson;
}

export function findEditableLesson(rows: Rows, actor: Actor, id: Id): Lesson {
  const lesson = findLesson(rows, actor, id);
  findEditableSeries(rows, actor, lesson.seriesId);
  return lesson;
}

export function describeLesson(rows: Rows, actor: Actor, lesson: Lesson): LessonSummary {
  const { date, status, teacherWorkerId } = planOf(rows, actor, lesson);
  const schoolClass = rows.classes.find((item) => item.id === lesson.classId);
  return {
    id: lesson.id,
    seriesId: lesson.seriesId,
    seriesTitle: rows.series.find((item) => item.id === lesson.seriesId)?.title ?? "",
    topic: lesson.topic,
    biblePassage: lesson.biblePassage,
    date,
    status,
    teacherName: rows.workers.find((item) => item.id === teacherWorkerId)?.fullName ?? null,
    schoolClass: schoolClass ? { id: schoolClass.id, name: schoolClass.name, group: schoolClass.group } : null,
  };
}

export function createLessonRepository(store: MockStore): LessonRepository {
  function savePlan(tx: Transaction, actor: Actor, lesson: Lesson, changes: Partial<Plan>): void {
    const campusId = planCampus(actor, lesson) ?? campusOf(actor);
    const saved = tx.rows.campus_lessons.find((item) => item.lessonId === lesson.id && item.campusId === campusId);
    if (saved) {
      tx.update("campus_lessons", saved.id, changes);
      return;
    }
    const { date, status, teacherWorkerId } = planOf(tx.rows, actor, lesson);
    tx.insert("campus_lessons", { campusId, lessonId: lesson.id, date, status, teacherWorkerId, ...changes });
  }

  function assertClass(rows: Rows, seriesId: Id, input: LessonInput): void {
    if (input.classId && !seriesClasses(rows, seriesId).some((item) => item.id === input.classId)) {
      throw new AppError("invalid", "Choose a class that is in this series.");
    }
  }

  return {
    async list(actor, from, to) {
      assertCan(actor, "lessons.view");
      return store.read((rows) => {
        const position = new Map(rows.classes.map((item) => [item.id, item.position]));
        const order = (item: LessonSummary) => (item.schoolClass ? (position.get(item.schoolClass.id) ?? 0) : 0);
        return rows.lessons
          .filter((item) => canSeeLesson(rows, actor, item))
          .map((item) => describeLesson(rows, actor, item))
          .filter((item) => item.date >= from && item.date <= to)
          .sort((a, b) => a.date.localeCompare(b.date) || order(a) - order(b) || a.topic.localeCompare(b.topic));
      });
    },

    async get(actor, id) {
      assertCan(actor, "lessons.view");
      return store.read((rows) => {
        const lesson = findLesson(rows, actor, id);
        const series = rows.series.find((item) => item.id === lesson.seriesId) as Series;
        const { memoryVerse, aim, activity, materials, classId } = lesson;
        return {
          ...describeLesson(rows, actor, lesson),
          memoryVerse,
          aim,
          activity,
          materials,
          classId,
          files: rows.lesson_files
            .filter((item) => item.lessonId === id)
            .map(({ fileId }) => rows.stored_files.find((item) => item.id === fileId)!)
            .map((file) => ({ id: file.id, name: file.name ?? "File", size: file.size })),
          teacherWorkerId: planOf(rows, actor, lesson).teacherWorkerId,
          isShared: series.campusId === null,
          canEdit: canEditSeries(rows, actor, series),
          canSchedule: can(actor, "series.manage") && planCampus(actor, lesson) !== null,
        };
      });
    },

    async create(actor, seriesId, input) {
      assertCan(actor, "series.manage");
      return store.write(actor.staffId, (tx) => {
        const { campusId } = findEditableSeries(tx.rows, actor, seriesId);
        assertClass(tx.rows, seriesId, input);
        return tx.insert("lessons", { ...input, seriesId, campusId, archived: false }).id;
      });
    },

    async update(actor, id, { topic, biblePassage, memoryVerse, aim, activity, materials, classId }) {
      assertCan(actor, "series.manage");
      await store.write(actor.staffId, (tx) => {
        const lesson = findEditableLesson(tx.rows, actor, id);
        const values = { topic, biblePassage, memoryVerse, aim, activity, materials, classId };
        assertClass(tx.rows, lesson.seriesId, values);
        tx.update("lessons", id, values);
      });
    },

    async archive(actor, id) {
      assertCan(actor, "series.manage");
      return store.write(actor.staffId, (tx) => tx.update("lessons", findEditableLesson(tx.rows, actor, id).id, { archived: true }).seriesId);
    },

    async setTeacher(actor, id, workerId) {
      assertCan(actor, "series.manage");
      await store.write(actor.staffId, (tx) => {
        const lesson = findLesson(tx.rows, actor, id);
        const campusId = planCampus(actor, lesson) ?? campusOf(actor);
        const worker = tx.rows.workers.find((item) => item.id === workerId);
        const canPick = worker && worker.campusId === campusId && worker.status === "active" && canSeeWorker(tx.rows, actor, worker);
        if (workerId && !canPick) throw new AppError("invalid", "Choose a worker from the list.");
        savePlan(tx, actor, lesson, { teacherWorkerId: workerId });
      });
    },

    async setTaught(actor, id, taught) {
      assertCan(actor, "series.manage");
      await store.write(actor.staffId, (tx) => {
        const lesson = findLesson(tx.rows, actor, id);
        const campusId = planCampus(actor, lesson) ?? campusOf(actor);
        if (taught && planOf(tx.rows, actor, lesson).date > todayAt(tx.rows, campusId, tx.now)) {
          throw new AppError("invalid", "This lesson is planned for a later day. Move it first.");
        }
        savePlan(tx, actor, lesson, { status: taught ? "taught" : "planned" });
      });
    },

    async move(actor, id, date, shiftLater) {
      assertCan(actor, "series.manage");
      return store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const lesson = findLesson(rows, actor, id);
        const before = planOf(rows, actor, lesson);
        if (before.status === "taught") throw new AppError("conflict", "This lesson has been taught. Mark it as planned before moving it.");
        const days = daysBetween(before.date, date);
        if (days === 0) throw new AppError("invalid", "Choose a different day.");
        const series = rows.series.find((item) => item.id === lesson.seriesId) as Series;
        // A lesson for one class moves only that class's later lessons.
        const later = shiftLater
          ? lessonsOf(rows, actor, series)
              .filter((item) => item.id !== id && (lesson.classId === null || item.classId === lesson.classId))
              .map((item) => ({ item, plan: planOf(rows, actor, item) }))
              .filter(({ plan }) => plan.date > before.date && plan.status !== "taught")
          : [];
        savePlan(tx, actor, lesson, { date: assertPlanDate(date), status: "moved" });
        for (const { item, plan } of later) savePlan(tx, actor, item, { date: assertPlanDate(addDays(plan.date, days)) });
        return later.length + 1;
      });
    },
  };
}
