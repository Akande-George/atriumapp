import type { Actor, Announcement, AnnouncementStatus, Id, IsoDate } from "@/types";

export type AnnouncementInput = Pick<
  Announcement,
  "title" | "message" | "audience" | "blockId" | "classId" | "publishOn" | "expiresOn" | "pinned" | "isDraft" | "campusIds"
>;

export type AnnouncementDetails = AnnouncementInput &
  Pick<Announcement, "id" | "campusId" | "imageFileId"> & {
    status: AnnouncementStatus;
    /** For example "All workers" or "Masterpiece 1 workers". */
    audienceLabel: string;
    /** Names of the campuses it goes to. Empty when it goes to all of them. */
    campusNames: string[];
    canEdit: boolean;
  };

export type StaffNotice = Pick<Announcement, "id" | "title" | "message" | "imageFileId" | "pinned" | "publishOn"> & { isRead: boolean };

/** Public. Nothing here says who wrote it or who it is about. */
export type PublicNotice = Pick<Announcement, "id" | "title" | "message" | "imageFileId" | "pinned" | "publishOn">;
export type PublicNotices = { campusName: string; logoText: string; notices: PublicNotice[] };

export interface AnnouncementRepository {
  /** For managing: every announcement in the campus, plus church-wide ones. Archived ones are left out. */
  list(actor: Actor): Promise<AnnouncementDetails[]>;
  /** Only those this person may edit. */
  get(actor: Actor, id: Id): Promise<AnnouncementDetails>;
  /** A null id makes a new one. A church admin on "All campuses" writes for one, several or all campuses. */
  save(actor: Actor, id: Id | null, input: AnnouncementInput): Promise<Id>;
  archive(actor: Actor, id: Id): Promise<void>;
  /** Published today and meant for this person. */
  forMe(actor: Actor): Promise<StaffNotice[]>;
  markRead(actor: Actor, id: Id): Promise<void>;
  /** Needs no sign-in. Only published announcements for parents. */
  publicNotices(campusSlug: string): Promise<PublicNotices>;
  publicImage(campusSlug: string, fileId: Id): Promise<{ bytes: Uint8Array; contentType: string }>;
}

export type AnnouncementDates = { publishOn: IsoDate; expiresOn: IsoDate | null };
