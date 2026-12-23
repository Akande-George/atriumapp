import type {
  CampusRepository,
  ClassRepository,
  SetupRepository,
  StaffRepository,
} from "@/data/contracts";
import { campusSlug } from "@/lib/campus-link";
import { AppError, forbiddenError, notFoundError } from "@/lib/errors";
import { ROLE_LABELS } from "@/lib/labels";
import { assertCan, assertSameCampus, campusOf, outranks } from "@/lib/permissions";
import { STARTING_LAYOUTS } from "@/lib/starting-layouts";
import type { Actor, Block, Id, StaffProfile } from "@/types";
import { audit } from "./audit";
import type { Mailer } from "./email";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The parents' page uses the campus name in its address, so two names must not become the same address. */
function assertFreeAddress(rows: Rows, name: string, id: Id | null): void {
  const slug = campusSlug(name);
  if (!slug) throw new AppError("invalid", "Use letters or numbers in the campus name.");
  if (rows.campuses.some((item) => item.id !== id && campusSlug(item.name) === slug)) {
    throw new AppError("conflict", "Another campus has almost the same name. Choose a clearer one.");
  }
}

export function createCampusRepository(store: DataStore): CampusRepository {
  return {
    async list(actor) {
      assertCan(actor, "staffArea.view");
      return store.read((rows) =>
        rows.campuses.filter((campus) => actor.role === "church_admin" || campus.id === actor.campusId),
      );
    },

    async get(actor, id) {
      return store.read((rows) => {
        const campus = rows.campuses.find((item) => item.id === id);
        if (!campus || (actor.role !== "church_admin" && campus.id !== actor.campusId)) throw notFoundError();
        return campus;
      });
    },

    async create(actor, input) {
      assertCan(actor, "campuses.manage");
      return store.write(actor.staffId, (tx) => {
        assertFreeAddress(tx.rows, input.name, null);
        const campus = tx.insert("campuses", { ...input, active: true, setupComplete: false });
        tx.insert("campus_settings", { campusId: campus.id, followUpAfterAbsences: 3 });
        audit(tx, actor, "campus.updated", { campusId: campus.id, entityId: campus.id, detail: "Campus added" });
        return campus;
      });
    },

    async update(actor, id, input) {
      assertCan(actor, "campuses.manage");
      return store.write(actor.staffId, (tx) => {
        assertFreeAddress(tx.rows, input.name, id);
        const campus = tx.update("campuses", id, input);
        audit(tx, actor, "campus.updated", { campusId: id, entityId: id, detail: "Campus details changed" });
        return campus;
      });
    },

    async setActive(actor, id, active) {
      assertCan(actor, "campuses.manage");
      return store.write(actor.staffId, (tx) => {
        const campus = tx.update("campuses", id, { active });
        const detail = active ? "Campus turned on" : "Campus turned off";
        audit(tx, actor, "campus.updated", { campusId: id, entityId: id, detail });
        return campus;
      });
    },

    async getSettings(actor) {
      assertCan(actor, "staffArea.view");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        const settings = rows.campus_settings.find((item) => item.campusId === campusId);
        if (!settings) throw notFoundError();
        return settings;
      });
    },

    async updateSettings(actor, input) {
      assertCan(actor, "setup.manage");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const settings = tx.rows.campus_settings.find((item) => item.campusId === campusId);
        if (!settings) throw notFoundError();
        audit(tx, actor, "campus.updated", { campusId, entityId: campusId, detail: "Campus settings changed" });
        return tx.update("campus_settings", settings.id, input);
      });
    },
  };
}

function activeBlocks(rows: Rows, campusId: Id): Block[] {
  return rows.blocks
    .filter((block) => block.campusId === campusId && !block.archived)
    .sort((a, b) => a.position - b.position);
}

function findBlock(tx: Transaction, actor: Actor, blockId: Id): Block {
  const block = tx.rows.blocks.find((item) => item.id === blockId && !item.archived);
  assertSameCampus(actor, block);
  return block as Block;
}

function setClassBlock(tx: Transaction, campusId: Id, classId: Id, blockId: Id): void {
  const current = tx.rows.campus_class_blocks.find((item) => item.campusId === campusId && item.classId === classId);
  if (current) tx.update("campus_class_blocks", current.id, { blockId });
  else tx.insert("campus_class_blocks", { campusId, classId, blockId });
}

function assertFreeBlockName(rows: Rows, campusId: Id, name: string, exceptId?: Id): void {
  if (activeBlocks(rows, campusId).some((block) => block.id !== exceptId && sameText(block.name, name))) {
    throw new AppError("conflict", "Another block already has that name.");
  }
}

export function createSetupRepository(store: DataStore): SetupRepository {
  /** Checks permission and campus once, then runs the change. */
  function change<Result>(actor: Actor, run: (tx: Transaction, campusId: Id) => Result): Promise<Result> {
    assertCan(actor, "setup.manage");
    const campusId = campusOf(actor);
    return store.write(actor.staffId, (tx) => run(tx, campusId));
  }

  return {
    async getLayout(actor) {
      assertCan(actor, "staffArea.view");
      const campusId = campusOf(actor);
      return store.read((rows) => ({
        setupComplete: rows.campuses.find((item) => item.id === campusId)?.setupComplete ?? false,
        blocks: activeBlocks(rows, campusId).map(({ id, name }) => ({ id, name })),
        classes: [...rows.classes]
          .sort((a, b) => a.position - b.position)
          .map(({ id, name, group, fromAge, upToAge }) => ({
            id,
            name,
            group,
            fromAge,
            upToAge,
            blockId:
              rows.campus_class_blocks.find((item) => item.campusId === campusId && item.classId === id)?.blockId ??
              null,
          })),
      }));
    },

    applyStartingLayout: async (actor, layout) =>
      change(actor, (tx, campusId) => {
        if (tx.find("campuses", campusId).setupComplete) {
          throw new AppError("conflict", "Setup is already finished. Change the blocks one at a time.");
        }
        const old = activeBlocks(tx.rows, campusId);
        STARTING_LAYOUTS[layout].forEach((template, index) => {
          const block = tx.insert("blocks", { campusId, name: template.name, position: index + 1, archived: false });
          for (const item of tx.rows.classes.filter((row) => template.classPositions.includes(row.position))) {
            setClassBlock(tx, campusId, item.id, block.id);
          }
        });
        for (const block of old) tx.update("blocks", block.id, { archived: true });
      }),

    addBlock: async (actor, name) =>
      change(actor, (tx, campusId) => {
        assertFreeBlockName(tx.rows, campusId, name);
        const last = activeBlocks(tx.rows, campusId).at(-1)?.position ?? 0;
        return tx.insert("blocks", { campusId, name: name.trim(), position: last + 1, archived: false });
      }),

    renameBlock: async (actor, blockId, name) =>
      change(actor, (tx, campusId) => {
        findBlock(tx, actor, blockId);
        assertFreeBlockName(tx.rows, campusId, name, blockId);
        return tx.update("blocks", blockId, { name: name.trim() });
      }),

    removeBlock: async (actor, blockId) =>
      change(actor, (tx, campusId) => {
        findBlock(tx, actor, blockId);
        if (tx.rows.campus_class_blocks.some((item) => item.campusId === campusId && item.blockId === blockId)) {
          throw new AppError("conflict", "Move this block's classes to another block first.");
        }
        tx.update("blocks", blockId, { archived: true });
      }),

    assignClass: async (actor, classId, blockId) =>
      change(actor, (tx, campusId) => {
        findBlock(tx, actor, blockId);
        tx.find("classes", classId);
        setClassBlock(tx, campusId, classId, blockId);
      }),

    finish: async (actor) =>
      change(actor, (tx, campusId) => {
        const blocks = new Set(activeBlocks(tx.rows, campusId).map((block) => block.id));
        const placed = tx.rows.campus_class_blocks.filter(
          (item) => item.campusId === campusId && blocks.has(item.blockId),
        );
        if (blocks.size === 0 || placed.length !== tx.rows.classes.length) {
          throw new AppError("invalid", "Put every class in a block before you finish.");
        }
        tx.update("campuses", campusId, { setupComplete: true });
        audit(tx, actor, "campus.updated", { campusId, entityId: campusId, detail: "Block setup finished" });
      }),
  };
}

export function createClassRepository(store: DataStore): ClassRepository {
  return {
    async list() {
      return store.read((rows) => [...rows.classes].sort((a, b) => a.position - b.position));
    },

    async updateAll(actor, classes) {
      assertCan(actor, "classes.manage");
      await store.write(actor.staffId, (tx) => {
        const current = [...tx.rows.classes].sort((a, b) => a.position - b.position);
        const complete =
          classes.length === current.length && current.every((item, index) => item.id === classes[index].id);
        if (!complete) throw new AppError("invalid", "The class list has changed. Reload the page and try again.");
        const joined = classes.every(
          (item, index) =>
            item.upToAge > item.fromAge && (index === 0 ? item.fromAge === 0 : item.fromAge === classes[index - 1].upToAge),
        );
        if (!joined) {
          throw new AppError("invalid", "Ages must start at 0, with no gaps or overlaps between classes.");
        }
        for (const [index, item] of classes.entries()) {
          if (classes.some((other, otherIndex) => otherIndex !== index && sameText(other.name, item.name))) {
            throw new AppError("conflict", "Two classes cannot share a name.");
          }
        }
        // Clear the names first, so two classes can swap names without clashing halfway.
        for (const item of classes) tx.update("classes", item.id, { name: `changing-${item.id}` });
        for (const { id, name, fromAge, upToAge } of classes) {
          tx.update("classes", id, { name: name.trim(), fromAge, upToAge });
        }
        audit(tx, actor, "classes.updated", { campusId: null, entityId: null, detail: "Class list changed" });
      });
    },
  };
}

export function createStaffRepository(
  store: DataStore,
  signLink: (staff: Pick<StaffProfile, "id" | "updatedAt">) => Promise<string>,
  mailer: Mailer,
): StaffRepository {
  const taken = () => new AppError("conflict", "That email address cannot be invited. Check it and try again.");

  function assertCanEdit(tx: Transaction, actor: Actor, staffId: Id): StaffProfile {
    const staff = tx.rows.staff_profiles.find((item) => item.id === staffId);
    assertSameCampus(actor, staff);
    const found = staff as StaffProfile;
    if (found.id === actor.staffId) throw new AppError("forbidden", "You cannot change your own account.");
    if (!outranks(actor, found.role)) throw forbiddenError();
    return found;
  }

  return {
    async list(actor) {
      assertCan(actor, "staff.manage");
      return store.read((rows) =>
        rows.staff_profiles
          .filter((staff) => actor.campusId === null || staff.campusId === actor.campusId)
          .map(({ id, campusId, fullName, email, role, status }) => {
            return {
              id,
              campusId,
              fullName,
              email,
              role,
              status,
              campusName: rows.campuses.find((campus) => campus.id === campusId)?.name ?? null,
              canEdit: id !== actor.staffId && outranks(actor, role),
            };
          })
          .sort((a, b) => a.fullName.localeCompare(b.fullName)),
      );
    },

    async invite(actor, { fullName, email, role }) {
      assertCan(actor, "staff.manage");
      if (!outranks(actor, role)) throw forbiddenError();
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const address = email.trim().toLowerCase();
        if (tx.rows.staff_profiles.some((item) => item.email === address)) {
          throw taken();
        }
        const staff = tx.insert("staff_profiles", {
          userId: null,
          campusId,
          fullName: fullName.trim(),
          email: address,
          role,
          status: "invited",
        });
        audit(tx, actor, "staff.invited", { campusId, entityId: staff.id, detail: `Invited as ${ROLE_LABELS[role]}` });
        return staff.id;
      }).catch((error: unknown) => {
        // The address is used in another campus, which only the database can see. The words are the same.
        throw error instanceof AppError && error.code === "conflict" ? taken() : error;
      });
    },

    async passwordLink(actor, staffId) {
      assertCan(actor, "staff.manage");
      const staff = await store.write(actor.staffId, (tx) => {
        const found = assertCanEdit(tx, actor, staffId);
        if (found.status === "inactive") throw new AppError("conflict", "Turn the account on first.");
        audit(tx, actor, "staff.updated", { campusId: found.campusId, entityId: staffId, detail: "Password link made" });
        // Links and sessions carry the time of the last change, so this ends all earlier ones.
        return tx.update("staff_profiles", staffId, {});
      });
      const token = await signLink(staff);
      if (staff.role === "kiosk" || !mailer.isConfigured()) return { token, email: "off" };
      try {
        await mailer.sendPasswordLink({ to: staff.email, name: staff.fullName, from: actor.name, token });
        return { token, email: "sent" };
      } catch (error) {
        // The link still works, so it can be sent by hand. Our own message holds a number only, and no address.
        console.error("Password email failed:", error instanceof Error ? error.message : "unknown error");
        return { token, email: "failed" };
      }
    },

    async updateRole(actor, staffId, role) {
      assertCan(actor, "staff.manage");
      if (!outranks(actor, role)) throw forbiddenError();
      await store.write(actor.staffId, (tx) => {
        const staff = assertCanEdit(tx, actor, staffId);
        const detail = `Role changed from ${ROLE_LABELS[staff.role]} to ${ROLE_LABELS[role]}`;
        tx.update("staff_profiles", staffId, { role });
        audit(tx, actor, "staff.updated", { campusId: staff.campusId, entityId: staffId, detail });
      });
    },

    async setStatus(actor, staffId, status) {
      assertCan(actor, "staff.manage");
      await store.write(actor.staffId, (tx) => {
        const staff = assertCanEdit(tx, actor, staffId);
        tx.update("staff_profiles", staffId, { status });
        audit(tx, actor, "staff.updated", {
          campusId: staff.campusId,
          entityId: staffId,
          detail: status === "active" ? "Account turned on" : "Account turned off",
        });
      });
    },
  };
}
