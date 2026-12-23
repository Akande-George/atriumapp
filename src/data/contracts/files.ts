import type { Actor, Id } from "@/types";

/** Where uploaded bytes live. A local folder now, Supabase Storage in phase 11. Never the public folder. */
export interface FileStorage {
  put(id: Id, bytes: Uint8Array): Promise<void>;
  get(id: Id): Promise<Uint8Array>;
  remove(id: Id): Promise<void>;
}

/** Files with a name are downloaded, not shown. */
export type OpenFile = { bytes: Uint8Array; contentType: string; name: string | null };

export interface FileRepository {
  /** Allowed only when this person may see the record that the file belongs to. */
  open(actor: Actor, id: Id): Promise<OpenFile>;
  /** Null removes the photo. A child's photo needs photo consent. */
  setChildPhoto(actor: Actor, childId: Id, bytes: Uint8Array | null): Promise<void>;
  setPickupPhoto(actor: Actor, pickupId: Id, bytes: Uint8Array | null): Promise<void>;
  setAnnouncementImage(actor: Actor, announcementId: Id, bytes: Uint8Array | null): Promise<void>;
  setSeriesCover(actor: Actor, seriesId: Id, bytes: Uint8Array | null): Promise<void>;
  addLessonFile(actor: Actor, lessonId: Id, name: string, bytes: Uint8Array): Promise<void>;
  removeLessonFile(actor: Actor, lessonId: Id, fileId: Id): Promise<void>;
  setWorkerPhoto(actor: Actor, workerId: Id, bytes: Uint8Array | null): Promise<void>;
}
