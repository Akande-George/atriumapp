import type { SeriesInput, SeriesRepository, SeriesSummary } from "@/data/contracts";
import { addDays, daysBetween } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, can, campusOf } from "@/lib/permissions";
import type { Actor, Id, SchoolClass, Series } from "@/types";
import { isInCampus } from "./access";
import { assertPlanDate, describeLesson, lessonsOf, planOf } from "./lessons";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";

export function seriesClasses(rows: Rows, seriesId: Id): SchoolClass[] {
  const ids = new Set(rows.series_classes.filter((item) => item.seriesId === seriesId).map((item) => item.classId));
  return rows.classes.filter((item) => ids.has(item.id)).sort((a, b) => a.position - b.position);
}

export function canSeeSeries(actor: Actor, series: Series): boolean {
  return (
    !series.archived &&
    can(actor, "lessons.view") &&
    (series.campusId === null || isInCampus(actor, series))
  );
}

/** Shared series belong to head admins. */
export function canEditSeries(actor: Actor, series: Series): boolean {
  if (!can(actor, "series.manage") || !canSeeSeries(actor, series)) return false;
  return series.campusId !== null || can(actor, "series.share");
}

export function findSeries(rows: Rows, actor: Actor, id: Id): Series {
  const series = rows.series.find((item) => item.id === id);
  if (!series || !canSeeSeries(actor, series)) throw notFoundError();
  return series;
}

export function findEditableSeries(rows: Rows, actor: Actor, id: Id): Series {
  const series = findSeries(rows, actor, id);
  if (!canEditSeries(actor, series)) throw new AppError("forbidden", "Only a head admin can change a shared series.");
  return series;
}

function describe(rows: Rows, actor: Actor, series: Series): SeriesSummary {
  const { id, title, season, theme, startDate, endDate, coverFileId, campusId } = series;
  return {
    id,
    title,
    season,
    theme,
    startDate,
    endDate,
    coverFileId,
    classes: seriesClasses(rows, id).map((item) => ({ id: item.id, name: item.name, group: item.group })),
    lessonCount: lessonsOf(rows, actor, series).length,
    isShared: campusId === null,
    canEdit: canEditSeries(actor, series),
  };
}

export function createSeriesRepository(store: MockStore): SeriesRepository {
  function saveClasses(tx: Transaction, seriesId: Id, classIds: Id[]): void {
    const chosen = new Set(classIds);
    if (chosen.size === 0 || classIds.some((id) => !tx.rows.classes.some((item) => item.id === id))) throw new AppError("invalid", "Choose classes from the list.");
    const current = tx.rows.series_classes.filter((item) => item.seriesId === seriesId);
    for (const row of current) {
      if (chosen.has(row.classId)) continue;
      if (tx.rows.lessons.some((item) => item.seriesId === seriesId && item.classId === row.classId && !item.archived)) {
        throw new AppError("conflict", "A lesson is planned for a class you removed. Change that lesson first.");
      }
      tx.remove("series_classes", row.id);
    }
    for (const classId of chosen) {
      if (!current.some((item) => item.classId === classId)) tx.insert("series_classes", { seriesId, classId });
    }
  }
  const withoutClasses = ({ title, season, theme, description, startDate, endDate }: SeriesInput) => ({
    title,
    season,
    theme,
    description,
    startDate,
    endDate,
  });

  return {
    async list(actor) {
      assertCan(actor, "lessons.view");
      return store.read((rows) =>
        rows.series
          .filter((item) => canSeeSeries(actor, item))
          .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.title.localeCompare(b.title))
          .map((item) => describe(rows, actor, item)),
      );
    },

    async get(actor, id) {
      assertCan(actor, "lessons.view");
      return store.read((rows) => {
        const series = findSeries(rows, actor, id);
        return {
          ...describe(rows, actor, series),
          description: series.description,
          canShare: series.campusId !== null && can(actor, "series.share"),
          lessons: lessonsOf(rows, actor, series)
            .map((lesson) => describeLesson(rows, actor, lesson))
            .sort((a, b) => a.date.localeCompare(b.date)),
        };
      });
    },

    async create(actor, input) {
      assertCan(actor, "series.manage");
      const campusId = can(actor, "series.share") ? actor.campusId : campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const series = tx.insert("series", { ...withoutClasses(input), campusId, coverFileId: null, archived: false });
        saveClasses(tx, series.id, input.classIds);
        return series.id;
      });
    },

    async update(actor, id, input) {
      assertCan(actor, "series.manage");
      await store.write(actor.staffId, (tx) => {
        findEditableSeries(tx.rows, actor, id);
        tx.update("series", id, withoutClasses(input));
        saveClasses(tx, id, input.classIds);
      });
    },

    async share(actor, id) {
      assertCan(actor, "series.share");
      await store.write(actor.staffId, (tx) => {
        const series = findSeries(tx.rows, actor, id);
        if (series.campusId === null) return;
        tx.update("series", id, { campusId: null });
        for (const lesson of tx.rows.lessons.filter((item) => item.seriesId === id)) tx.update("lessons", lesson.id, { campusId: null });
      });
    },

    async duplicate(actor, id, { title, startDate }) {
      assertCan(actor, "series.manage");
      const campusId = can(actor, "series.share") ? actor.campusId : campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const original = findSeries(rows, actor, id);
        const days = daysBetween(original.startDate, startDate);
        const { season, theme, description, coverFileId } = original;
        const copy = tx.insert("series", {
          campusId,
          title,
          season,
          theme,
          description,
          coverFileId,
          startDate,
          endDate: assertPlanDate(addDays(original.endDate, days)),
          archived: false,
        });
        const classes = seriesClasses(rows, id);
        for (const item of classes) tx.insert("series_classes", { seriesId: copy.id, classId: item.id });
        for (const lesson of lessonsOf(rows, actor, original)) {
          const { topic, biblePassage, memoryVerse, aim, activity, materials, classId } = lesson;
          const added = tx.insert("lessons", {
            campusId,
            seriesId: copy.id,
            topic,
            biblePassage,
            memoryVerse,
            aim,
            activity,
            materials,
            classId,
            date: assertPlanDate(addDays(planOf(rows, actor, lesson).date, days)),
            archived: false,
          });
          for (const { fileId } of rows.lesson_files.filter((item) => item.lessonId === lesson.id)) {
            tx.insert("lesson_files", { lessonId: added.id, fileId });
          }
        }
        return copy.id;
      });
    },

    async archive(actor, id) {
      assertCan(actor, "series.manage");
      await store.write(actor.staffId, (tx) => void tx.update("series", findEditableSeries(tx.rows, actor, id).id, { archived: true }));
    },
  };
}
