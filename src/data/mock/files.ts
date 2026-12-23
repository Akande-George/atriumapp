import { randomUUID } from "node:crypto";
import type { FileRepository, FileStorage } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { imageTypeOf } from "@/lib/image-type";
import { lessonFileTypeOf, MAX_LESSON_FILE_BYTES } from "@/lib/lesson-file-type";
import { assertCan, type Permission } from "@/lib/permissions";
import type { Actor, Id, StoredFile } from "@/types";
import { canSeeChild, findChild, findFamily, isInCampus } from "./access";
import { canSeeAnnouncement, findEditableAnnouncement } from "./announcements";
import { audit } from "./audit";
import { latestConsent } from "./children";
import { canSeeLesson, findEditableLesson } from "./lessons";
import { canSeeSeries, findEditableSeries } from "./series";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";
import { findManagedWorker } from "./workers";

/** Phones send photos of about 200 KB, because they are made smaller before upload. */
export const MAX_PHOTO_BYTES = 900_000;

const NEEDED: Record<StoredFile["purpose"], Permission> = {
  child_photo: "children.manage",
  pickup_photo: "children.manage",
  worker_photo: "workers.manage",
  announcement_image: "announcements.manage",
  series_cover: "series.manage",
  lesson_file: "series.manage",
};

/** Keeps the end, so the kind of file still shows. */
const tidyName = (name: string): string =>
  name
    .replace(/[\\/\p{Cc}\p{Cf}]/gu, " ")
    .trim()
    .slice(-120);

function canOpen(rows: Rows, actor: Actor, file: StoredFile, now: Date): boolean {
  if (actor.role === "kiosk") return false;
  // Workers are colleagues, so all staff in the campus may see their photos.
  if (file.purpose === "worker_photo") return isInCampus(actor, file);
  if (file.purpose === "announcement_image") {
    return rows.announcements.some((item) => item.imageFileId === file.id && canSeeAnnouncement(rows, actor, item, now));
  }
  if (file.purpose === "series_cover") {
    return rows.series.some((item) => item.coverFileId === file.id && canSeeSeries(rows, actor, item));
  }
  if (file.purpose === "lesson_file") {
    const lessonIds = new Set(rows.lesson_files.filter((item) => item.fileId === file.id).map((item) => item.lessonId));
    return rows.lessons.some((item) => lessonIds.has(item.id) && canSeeLesson(rows, actor, item));
  }
  const familyIds = new Set(
    rows.authorised_pickups.filter((item) => item.photoFileId === file.id).map((item) => item.familyId),
  );
  return rows.children.some(
    (child) => (child.photoFileId === file.id || familyIds.has(child.familyId)) && canSeeChild(actor, child),
  );
}

export function createFileRepository(store: MockStore, storage: FileStorage): FileRepository {
  /** Saves the bytes first, so a record can never point at a file that is not there. */
  async function replace(
    actor: Actor,
    purpose: StoredFile["purpose"],
    bytes: Uint8Array | null,
    apply: (tx: Transaction, fileId: Id | null) => { campusId: Id | null; entityId: Id; oldFileId: Id | null },
  ): Promise<void> {
    assertCan(actor, NEEDED[purpose]);
    const contentType = bytes && imageTypeOf(bytes);
    if (bytes && !contentType) throw new AppError("invalid", "Choose a JPEG, PNG or WebP photo.");
    if (bytes && bytes.length > MAX_PHOTO_BYTES) throw new AppError("invalid", "That photo is too large.");
    const id = bytes ? randomUUID() : null;
    if (id && bytes) await storage.put(id, bytes);
    try {
      const oldFileId = await store.write(actor.staffId, (tx) => {
        if (id && bytes && contentType) {
          tx.insert("stored_files", { id, campusId: null, purpose, contentType, size: bytes.length, name: null });
        }
        const result = apply(tx, id);
        if (id) tx.update("stored_files", id, { campusId: result.campusId });
        if (result.oldFileId) tx.remove("stored_files", result.oldFileId);
        if (purpose === "child_photo" || purpose === "pickup_photo") {
          audit(tx, actor, purpose === "child_photo" ? "child.updated" : "family.updated", {
            campusId: result.campusId,
            entityId: result.entityId,
            detail: id ? "Photo added" : "Photo removed",
          });
        }
        return result.oldFileId;
      });
      if (oldFileId) await storage.remove(oldFileId);
    } catch (error) {
      if (id) await storage.remove(id);
      throw error;
    }
  }

  return {
    async open(actor, id) {
      const file = await store.read((rows) => {
        const found = rows.stored_files.find((item) => item.id === id);
        if (!found || !canOpen(rows, actor, found, store.now())) throw notFoundError();
        return found;
      });
      return { bytes: await storage.get(id), contentType: file.contentType, name: file.name };
    },

    setChildPhoto: (actor, childId, bytes) =>
      replace(actor, "child_photo", bytes, (tx, photoFileId) => {
        const child = findChild(tx.rows, actor, childId);
        if (photoFileId && !latestConsent(tx.rows, childId, "photo")?.granted) {
          throw new AppError("invalid", "Record photo consent before adding a photo.");
        }
        const oldFileId = child.photoFileId;
        tx.update("children", childId, { photoFileId });
        return { campusId: child.campusId, entityId: childId, oldFileId };
      }),

    setAnnouncementImage: (actor, announcementId, bytes) =>
      replace(actor, "announcement_image", bytes, (tx, imageFileId) => {
        const { campusId, imageFileId: oldFileId } = findEditableAnnouncement(tx.rows, actor, announcementId);
        tx.update("announcements", announcementId, { imageFileId });
        return { campusId, entityId: announcementId, oldFileId };
      }),

    setSeriesCover: (actor, seriesId, bytes) =>
      replace(actor, "series_cover", bytes, (tx, coverFileId) => {
        const { campusId, coverFileId: current } = findEditableSeries(tx.rows, actor, seriesId);
        tx.update("series", seriesId, { coverFileId });
        // A duplicated series uses the same picture.
        const stillUsed = tx.rows.series.some((item) => item.coverFileId === current);
        return { campusId, entityId: seriesId, oldFileId: stillUsed ? null : current };
      }),

    async addLessonFile(actor, lessonId, name, bytes) {
      assertCan(actor, "series.manage");
      const contentType = lessonFileTypeOf(name, bytes);
      if (!contentType) throw new AppError("invalid", "Choose a PDF, Word, PowerPoint or picture file.");
      if (bytes.length > MAX_LESSON_FILE_BYTES) throw new AppError("invalid", "That file is too large. The limit is 4 MB.");
      const id = randomUUID();
      await storage.put(id, bytes);
      try {
        await store.write(actor.staffId, (tx) => {
          const { campusId } = findEditableLesson(tx.rows, actor, lessonId);
          tx.insert("stored_files", { id, campusId, purpose: "lesson_file", contentType, size: bytes.length, name: tidyName(name) });
          tx.insert("lesson_files", { lessonId, fileId: id });
        });
      } catch (error) {
        await storage.remove(id);
        throw error;
      }
    },

    async removeLessonFile(actor, lessonId, fileId) {
      assertCan(actor, "series.manage");
      const isUnused = await store.write(actor.staffId, (tx) => {
        findEditableLesson(tx.rows, actor, lessonId);
        const link = tx.rows.lesson_files.find((item) => item.lessonId === lessonId && item.fileId === fileId);
        if (!link) throw notFoundError();
        tx.remove("lesson_files", link.id);
        // A duplicated lesson uses the same file.
        if (tx.rows.lesson_files.some((item) => item.fileId === fileId)) return false;
        tx.remove("stored_files", fileId);
        return true;
      });
      if (isUnused) await storage.remove(fileId);
    },

    setWorkerPhoto: (actor, workerId, bytes) =>
      replace(actor, "worker_photo", bytes, (tx, photoFileId) => {
        const worker = findManagedWorker(tx.rows, actor, workerId);
        const oldFileId = worker.photoFileId;
        tx.update("workers", workerId, { photoFileId });
        return { campusId: worker.campusId, entityId: workerId, oldFileId };
      }),

    setPickupPhoto: (actor, pickupId, bytes) =>
      replace(actor, "pickup_photo", bytes, (tx, photoFileId) => {
        const pickup = tx.find("authorised_pickups", pickupId);
        findFamily(tx.rows, actor, pickup.familyId);
        const oldFileId = pickup.photoFileId;
        tx.update("authorised_pickups", pickupId, { photoFileId });
        return { campusId: pickup.campusId, entityId: pickup.familyId, oldFileId };
      }),
  };
}
