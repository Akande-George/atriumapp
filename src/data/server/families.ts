import type { FamilyRepository } from "@/data/contracts";
import { EASY_PIN_MESSAGE, isEasyPin } from "@/lib/easy-pin";
import { AppError, forbiddenError, notFoundError } from "@/lib/errors";
import { assertCan, can, campusOf } from "@/lib/permissions";
import { phoneMatches } from "@/lib/phone";
import { hashPin } from "@/lib/pin";
import type { Actor, Family, Id } from "@/types";
import { campusRow, canSeeChild, childName, findFamily, primaryGuardian, toPhone } from "./access";
import { audit } from "./audit";
import { clearTries, dailyFamilyKey, dailyLoginKey } from "./limits";
import type { DataStore, Transaction } from "./store";

const MAX_RESULTS = 20;

/** Saves a PIN and ends any lock left by wrong tries. The caller has checked who is asking. */
export function savePin(tx: Transaction, actor: Actor, family: Family, pin: string, detail: string): void {
  if (!/^\d{4}$/.test(pin)) throw new AppError("invalid", "The PIN must be 4 digits.");
  if (isEasyPin(pin)) throw new AppError("invalid", EASY_PIN_MESSAGE);
  for (const { phone } of [...tx.rows.guardians, ...tx.rows.authorised_pickups].filter((item) => item.familyId === family.id)) {
    clearTries(tx, dailyLoginKey(family.campusId, phone));
  }
  clearTries(tx, dailyFamilyKey(family.id));
  tx.update("families", family.id, { pinHash: hashPin(pin), pinFailedCount: 0, pinLockedUntil: null });
  audit(tx, actor, "family.updated", { campusId: family.campusId, entityId: family.id, detail });
}

export function createFamilyRepository(store: DataStore, removeFile: (id: Id) => Promise<void>): FamilyRepository {
  function change<Result>(actor: Actor, detail: string, run: (tx: Transaction) => { familyId: Id; result: Result }): Promise<Result> {
    assertCan(actor, "children.manage");
    return store.write(actor.staffId, (tx) => {
      const { familyId, result } = run(tx);
      audit(tx, actor, "family.updated", { campusId: tx.find("families", familyId).campusId, entityId: familyId, detail });
      return result;
    });
  }

  return {
    async search(actor, query) {
      assertCan(actor, "families.search");
      const campusId = campusOf(actor);
      const term = query.trim().toLowerCase();
      if (term.length < 3) return [];
      return store.read((rows) =>
        rows.families
          .filter((family) => family.campusId === campusId)
          .filter(
            (family) =>
              rows.guardians.some(
                (item) => item.familyId === family.id && (item.fullName.toLowerCase().includes(term) || phoneMatches(item.phone, term)),
              ) ||
              rows.children.some(
                (child) => child.familyId === family.id && canSeeChild(actor, child) && childName(child).toLowerCase().includes(term),
              ),
          )
          .slice(0, MAX_RESULTS)
          .map((family) => {
            const guardian = primaryGuardian(rows, family.id);
            return {
              id: family.id,
              name: family.name,
              guardianName: guardian?.fullName ?? "",
              guardianPhone: guardian?.phone ?? "",
              childNames: rows.children.filter((child) => child.familyId === family.id && canSeeChild(actor, child)).map(childName),
            };
          }),
      );
    },

    async get(actor, id) {
      assertCan(actor, "families.search");
      return store.read((rows) => {
        const family = findFamily(rows, actor, id);
        return {
          id,
          campusId: family.campusId,
          name: family.name,
          countryCode: campusRow(rows, family.campusId).phoneCountryCode,
          hasPin: family.pinHash !== null,
          guardians: rows.guardians
            .filter((item) => item.familyId === id)
            .map(({ id, fullName, relationship, phone, whatsapp, email, isPrimary }) => ({ id, fullName, relationship, phone, whatsapp, email, isPrimary })),
          pickups: rows.authorised_pickups
            .filter((item) => item.familyId === id)
            .map(({ id, fullName, relationship, phone, photoFileId }) => ({ id, fullName, relationship, phone, photoFileId })),
          children: rows.children
            .filter((child) => child.familyId === id && canSeeChild(actor, child))
            .map((child) => ({
              id: child.id,
              name: childName(child),
              className: rows.classes.find((item) => item.id === child.classId)?.name ?? "",
            })),
        };
      });
    },

    saveGuardian: async (actor, familyId, guardianId, input) =>
      change(actor, guardianId ? "Parent changed" : "Parent added", (tx) => {
        const { campusId } = findFamily(tx.rows, actor, familyId);
        const values = {
          ...input,
          phone: toPhone(tx.rows, campusId, input.phone),
          whatsapp: input.whatsapp ? toPhone(tx.rows, campusId, input.whatsapp) : null,
        };
        if (guardianId) {
          if (tx.find("guardians", guardianId).familyId !== familyId) throw notFoundError();
          tx.update("guardians", guardianId, values);
        } else {
          const isPrimary = !tx.rows.guardians.some((item) => item.familyId === familyId);
          tx.insert("guardians", { ...values, campusId, familyId, isPrimary });
        }
        return { familyId, result: undefined };
      }),

    removeGuardian: async (actor, guardianId) =>
      change(actor, "Parent removed", (tx) => {
        const guardian = tx.find("guardians", guardianId);
        findFamily(tx.rows, actor, guardian.familyId);
        const others = tx.rows.guardians.filter((item) => item.familyId === guardian.familyId && item.id !== guardianId);
        if (others.length === 0) throw new AppError("conflict", "A family needs at least one parent or guardian.");
        if (guardian.isPrimary) tx.update("guardians", others[0].id, { isPrimary: true });
        tx.remove("guardians", guardianId);
        return { familyId: guardian.familyId, result: undefined };
      }),

    savePickup: async (actor, familyId, pickupId, input) =>
      change(actor, pickupId ? "Pickup person changed" : "Pickup person added", (tx) => {
        const { campusId } = findFamily(tx.rows, actor, familyId);
        const values = { ...input, phone: toPhone(tx.rows, campusId, input.phone) };
        if (pickupId) {
          if (tx.find("authorised_pickups", pickupId).familyId !== familyId) throw notFoundError();
          tx.update("authorised_pickups", pickupId, values);
        } else tx.insert("authorised_pickups", { ...values, campusId, familyId, photoFileId: null });
        return { familyId, result: undefined };
      }),

    async removePickup(actor, pickupId) {
      const fileId = await change(actor, "Pickup person removed", (tx) => {
        const pickup = tx.find("authorised_pickups", pickupId);
        findFamily(tx.rows, actor, pickup.familyId);
        tx.remove("authorised_pickups", pickupId);
        if (pickup.photoFileId) tx.remove("stored_files", pickup.photoFileId);
        return { familyId: pickup.familyId, result: pickup.photoFileId };
      });
      if (fileId) await removeFile(fileId);
    },

    async setPin(actor, familyId, pin) {
      assertCan(actor, "children.register");
      await store.write(actor.staffId, (tx) => {
        const family = findFamily(tx.rows, actor, familyId);
        if (family.pinHash && !can(actor, "children.manage")) throw forbiddenError();
        savePin(tx, actor, family, pin, "Family PIN set");
      });
    },

    async transfer(actor, familyId, toCampusId) {
      assertCan(actor, "families.transfer");
      await store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const family = findFamily(rows, actor, familyId);
        const target = rows.campuses.find((item) => item.id === toCampusId);
        if (!target) throw notFoundError();
        if (target.id === family.campusId) throw new AppError("invalid", "The family is already in that campus.");
        if (!target.active || !target.setupComplete) throw new AppError("invalid", "That campus is not ready yet.");
        const childIds = new Set(rows.children.filter((child) => child.familyId === familyId).map((child) => child.id));
        if (rows.check_ins.some((item) => childIds.has(item.childId) && !item.signedOutAt)) {
          throw new AppError("conflict", "A child in this family is signed in. Sign them out first.");
        }
        const fromCampusId = family.campusId;
        const move = { campusId: toCampusId };
        // The database moves the family's other records with it, so the family goes first.
        tx.update("families", familyId, move);
        const files = new Set<Id | null>();
        for (const child of rows.children.filter((item) => childIds.has(item.id))) {
          files.add(child.photoFileId);
          tx.update("children", child.id, move);
        }
        for (const pickup of rows.authorised_pickups.filter((item) => item.familyId === familyId)) {
          files.add(pickup.photoFileId);
          tx.update("authorised_pickups", pickup.id, move);
        }
        for (const row of rows.guardians.filter((item) => item.familyId === familyId)) tx.update("guardians", row.id, move);
        for (const table of ["child_care_notes", "child_class_history", "consents"] as const) {
          for (const row of rows[table].filter((item) => childIds.has(item.childId))) tx.update(table, row.id, move);
        }
        for (const fileId of files) if (fileId) tx.update("stored_files", fileId, move);
        // Both campuses can see in the log that the family moved.
        audit(tx, actor, "family.transferred", { campusId: fromCampusId, entityId: familyId, detail: "Family moved to another campus" });
        audit(tx, actor, "family.transferred", { campusId: toCampusId, entityId: familyId, detail: "Family moved from another campus" });
      });
    },
  };
}
