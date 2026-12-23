import { randomUUID } from "node:crypto";
import type { FileRepository, FileStorage } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { imageTypeOf } from "@/lib/image-type";
import { assertCan, type Permission } from "@/lib/permissions";
import type { Actor, Id, StoredFile } from "@/types";
import { canSeeChild, findChild, findFamily, isInCampus } from "./access";
import { findEditableAnnouncement } from "./announcements";
import { audit } from "./audit";
import { latestConsent } from "./children";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";
import { findWorker } from "./workers";

/** Phones send photos of about 200 KB, because they are made smaller before upload. */
export const MAX_PHOTO_BYTES = 900_000;

const NEEDED: Record<StoredFile["purpose"], Permission> = {
  child_photo: "children.manage",
  pickup_photo: "children.manage",
  worker_photo: "workers.manage",
  announcement_image: "announcements.manage",
};

function canOpen(rows: Rows, actor: Actor, file: StoredFile): boolean {
  if (actor.role === "kiosk") return false;
  // Workers are colleagues, so all staff in the campus may see their photos.
  if (file.purpose === "worker_photo") return isInCampus(actor, file);
  if (file.purpose === "announcement_image") return file.campusId === null || isInCampus(actor, file);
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
        if (!found || !canOpen(rows, actor, found)) throw notFoundError();
        return found;
      });
      return { bytes: await storage.get(id), contentType: file.contentType };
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

    setWorkerPhoto: (actor, workerId, bytes) =>
      replace(actor, "worker_photo", bytes, (tx, photoFileId) => {
        const worker = findWorker(tx.rows, actor, workerId);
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
