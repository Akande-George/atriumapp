import type { AnnouncementDetails, AnnouncementInput, AnnouncementRepository, FileStorage } from "@/data/contracts";
import { campusSlug } from "@/lib/campus-link";
import { todayIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, can, campusOf } from "@/lib/permissions";
import type { Actor, Announcement, AnnouncementStatus, Campus, Id, IsoDate } from "@/types";
import { coversClass, isInCampus, todayAt } from "./access";
import { blockOfPost, classIdsOf, openDuties } from "./schedule-rules";
import type { MockStore } from "./store";
import type { Rows } from "./tables";

/** Used for the status only when a church admin is not looking at one campus. */
const CHURCH_TIMEZONE = "Africa/Lagos";

function statusOf({ isDraft, publishOn, expiresOn }: Announcement, today: IsoDate): AnnouncementStatus {
  if (isDraft) return "draft";
  if (expiresOn && expiresOn < today) return "expired";
  return publishOn > today ? "scheduled" : "published";
}

const reachesCampus = (item: Announcement, campusId: Id): boolean =>
  item.campusId === campusId || (item.campusId === null && (item.campusIds.length === 0 || item.campusIds.includes(campusId)));

/** Pinned first, then the newest. */
const inOrder = (a: Announcement, b: Announcement) =>
  Number(b.pinned) - Number(a.pinned) || b.publishOn.localeCompare(a.publishOn) || b.createdAt.localeCompare(a.createdAt);

const live = (rows: Rows, campusId: Id, today: IsoDate): Announcement[] =>
  rows.announcements
    .filter((item) => !item.archived && reachesCampus(item, campusId) && statusOf(item, today) === "published")
    .sort(inOrder);

/** A worker gets the words for a class or its block once they have a duty there, so they can read them before the day. */
function isFor(rows: Rows, actor: Actor, item: Announcement): boolean {
  if (item.audience === "parents") return false;
  if (item.audience === "workers" || actor.role === "church_admin" || actor.role === "campus_admin") return true;
  const posts = openDuties(rows, actor.staffId).flatMap((duty) => duty.posts);
  if (item.audience === "class") return [...actor.classIds, ...classIdsOf(posts)].includes(item.classId as Id);
  return actor.blockIds.includes(item.blockId as Id) || posts.some((post) => blockOfPost(rows, post) === item.blockId);
}

/** The picture follows the words: leaders see what is in their list, everyone else only what is on their dashboard. */
export function canSeeAnnouncement(rows: Rows, actor: Actor, item: Announcement, now: Date): boolean {
  if (item.archived) return false;
  const { campusId } = actor;
  if (can(actor, "announcements.manage")) return campusId === null || reachesCampus(item, campusId);
  return campusId !== null && live(rows, campusId, todayAt(rows, campusId, now)).includes(item) && isFor(rows, actor, item);
}

/** Admins edit everything in their campus. A coordinator edits only their own. Church-wide ones are for church admins. */
function canEdit(actor: Actor, item: Announcement): boolean {
  if (item.archived) return false;
  if (item.campusId === null) return actor.role === "church_admin";
  return isInCampus(actor, item) && (actor.role !== "coordinator" || item.createdBy === actor.staffId);
}

export function findEditableAnnouncement(rows: Rows, actor: Actor, id: Id): Announcement {
  const found = rows.announcements.find((item) => item.id === id);
  if (!found || !canEdit(actor, found)) throw notFoundError();
  return found;
}

function audienceLabel(rows: Rows, { audience, blockId, classId }: Announcement): string {
  if (audience === "parents") return "Parents";
  if (audience === "workers") return "All workers";
  const place = audience === "block" ? rows.blocks.find((item) => item.id === blockId) : rows.classes.find((item) => item.id === classId);
  return `${place?.name ?? "Class"} workers`;
}

function describe(rows: Rows, actor: Actor, item: Announcement, today: IsoDate): AnnouncementDetails {
  const { id, campusId, campusIds, title, message, imageFileId, audience, blockId, classId, publishOn, expiresOn, pinned, isDraft } = item;
  const reached = campusId ? [campusId] : campusIds;
  return {
    id,
    campusId,
    campusIds,
    title,
    message,
    imageFileId,
    audience,
    blockId,
    classId,
    publishOn,
    expiresOn,
    pinned,
    isDraft,
    status: statusOf(item, today),
    audienceLabel: audienceLabel(rows, item),
    campusNames: rows.campuses.filter((campus) => reached.includes(campus.id)).map((campus) => campus.name),
    canEdit: canEdit(actor, item),
  };
}

function assertAudience(rows: Rows, actor: Actor, campusId: Id | null, input: AnnouncementInput): void {
  if (input.audience === "block") {
    const block = rows.blocks.find((item) => item.id === input.blockId && item.campusId === campusId && !item.archived);
    if (!block || (actor.role === "coordinator" && !actor.blockIds.includes(block.id))) throw new AppError("invalid", "Choose a block.");
  }
  if (input.audience === "class") {
    const schoolClass = rows.classes.find((item) => item.id === input.classId);
    if (!schoolClass || !coversClass(actor, schoolClass.id)) throw new AppError("invalid", "Choose a class.");
  }
  if (campusId === null && input.campusIds.some((id) => !rows.campuses.some((campus) => campus.id === id && campus.active))) {
    throw new AppError("invalid", "Choose campuses from the list.");
  }
}

export function createAnnouncementRepository(store: MockStore, storage: FileStorage): AnnouncementRepository {
  const todayFor = (rows: Rows, actor: Actor): IsoDate =>
    actor.campusId ? todayAt(rows, actor.campusId, store.now()) : todayIn(CHURCH_TIMEZONE, store.now());

  function publicCampus(rows: Rows, slug: string): Campus {
    const campus = rows.campuses.find((item) => item.active && campusSlug(item.name) === slug);
    if (!campus) throw notFoundError();
    return campus;
  }
  const forParents = (rows: Rows, campus: Campus) =>
    live(rows, campus.id, todayIn(campus.timezone, store.now())).filter((item) => item.audience === "parents");

  return {
    async list(actor) {
      assertCan(actor, "announcements.manage");
      const { campusId } = actor;
      return store.read((rows) =>
        rows.announcements
          .filter((item) => !item.archived && (campusId === null || reachesCampus(item, campusId)))
          .sort(inOrder)
          .map((item) => describe(rows, actor, item, todayFor(rows, actor))),
      );
    },

    async get(actor, id) {
      assertCan(actor, "announcements.manage");
      return store.read((rows) => describe(rows, actor, findEditableAnnouncement(rows, actor, id), todayFor(rows, actor)));
    },

    async save(actor, id, input) {
      assertCan(actor, "announcements.manage");
      return store.write(actor.staffId, (tx) => {
        const current = id ? findEditableAnnouncement(tx.rows, actor, id) : null;
        // Where it belongs is set once, from the session. The browser cannot change it.
        const campusId = current ? current.campusId : actor.campusId;
        if (campusId === null && actor.role !== "church_admin") campusOf(actor);
        assertAudience(tx.rows, actor, campusId, input);
        const values = {
          ...input,
          campusIds: campusId === null ? input.campusIds : [],
          blockId: input.audience === "block" ? input.blockId : null,
          classId: input.audience === "class" ? input.classId : null,
        };
        if (current) return tx.update("announcements", current.id, values).id;
        return tx.insert("announcements", { ...values, campusId, imageFileId: null, archived: false }).id;
      });
    },

    async archive(actor, id) {
      assertCan(actor, "announcements.manage");
      await store.write(actor.staffId, (tx) => {
        tx.update("announcements", findEditableAnnouncement(tx.rows, actor, id).id, { archived: true });
      });
    },

    async forMe(actor) {
      assertCan(actor, "staffArea.view");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        const read = new Set(rows.announcement_reads.filter((item) => item.staffId === actor.staffId).map((item) => item.announcementId));
        return live(rows, campusId, todayFor(rows, actor))
          .filter((item) => isFor(rows, actor, item))
          .map(({ id, title, message, imageFileId, pinned, publishOn }) => ({
            id,
            title,
            message,
            imageFileId,
            pinned,
            publishOn,
            isRead: read.has(id),
          }));
      });
    },

    async markRead(actor, id) {
      assertCan(actor, "staffArea.view");
      const campusId = campusOf(actor);
      await store.write(actor.staffId, (tx) => {
        const found = live(tx.rows, campusId, todayFor(tx.rows, actor)).find((item) => item.id === id && isFor(tx.rows, actor, item));
        if (!found) throw notFoundError();
        if (tx.rows.announcement_reads.some((item) => item.announcementId === id && item.staffId === actor.staffId)) return;
        tx.insert("announcement_reads", { announcementId: id, staffId: actor.staffId });
      });
    },

    async publicNotices(slug) {
      return store.read((rows) => {
        const campus = publicCampus(rows, slug);
        return {
          campusName: campus.name,
          logoText: campus.logoText,
          notices: forParents(rows, campus).map(({ id, title, message, imageFileId, pinned, publishOn }) => ({
            id,
            title,
            message,
            imageFileId,
            pinned,
            publishOn,
          })),
        };
      });
    },

    async publicImage(slug, fileId) {
      const file = await store.read((rows) => {
        const shown = forParents(rows, publicCampus(rows, slug)).some((item) => item.imageFileId === fileId);
        const found = rows.stored_files.find((item) => item.id === fileId);
        if (!shown || !found) throw notFoundError();
        return found;
      });
      return { bytes: await storage.get(fileId), contentType: file.contentType };
    },
  };
}
