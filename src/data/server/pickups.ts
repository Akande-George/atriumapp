import type { ListedCollector, PickupRepository, ReleaseInput, SignedInChild } from "@/data/contracts";
import { clockIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan } from "@/lib/permissions";
import type { Actor, AuthorisedPickup, CheckIn, Guardian, Id } from "@/types";
import { campusRow, canSeeChild, findChild } from "./access";
import { endCodeIfDone, NOT_LISTED } from "./attendance";
import { audit } from "./audit";
import { describeChild } from "./children";
import { askWithCode, checkCode } from "./kiosk";
import { findService } from "./services";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

/** Parents and the authorised pickup list. Nobody else can be picked as the collector. */
export function collectorsFor(rows: Rows, { familyId, childId }: Pick<CheckIn, "familyId" | "childId">): ListedCollector[] {
  const fromKiosk = (staffId: Id | null) => rows.staff_profiles.some((item) => item.id === staffId && item.role === "kiosk");
  const people = [...rows.guardians, ...rows.authorised_pickups].filter((item) => item.familyId === familyId);
  // A manual release to someone who is not on the list says nothing about the people who are.
  const released = rows.check_ins.filter(
    (item) => item.familyId === familyId && item.signedOutAt !== null && item.collectedByRelationship !== NOT_LISTED,
  );
  // A child added at the kiosk may be in the wrong family, so nobody there is taken as checked until the first pickup.
  const child = rows.children.find((item) => item.id === childId);
  const isNewChild = fromKiosk(child?.createdBy ?? null) && !released.some((item) => item.childId === childId);
  // Releases keep a name, not an id. So the name must be this person's alone, and the release must be later than their record.
  const hasCollected = ({ fullName, createdAt }: Guardian | AuthorisedPickup) =>
    people.filter((item) => item.fullName === fullName).length === 1 &&
    released.some((item) => item.collectedByName === fullName && item.signedOutAt! >= createdAt);
  const pick = (person: Guardian | AuthorisedPickup) => ({
    id: person.id,
    fullName: person.fullName,
    relationship: person.relationship,
    phone: person.phone,
    isUnchecked: isNewChild || (fromKiosk(person.createdBy) && !hasCollected(person)),
  });
  return [
    ...rows.guardians.filter((item) => item.familyId === familyId).map((item) => ({ ...pick(item), photoFileId: null })),
    ...rows.authorised_pickups.filter((item) => item.familyId === familyId).map((item) => ({ ...pick(item), photoFileId: item.photoFileId })),
  ];
}

export function findCheckIn(rows: Rows, actor: Actor, id: Id): CheckIn {
  const checkIn = rows.check_ins.find((item) => item.id === id);
  if (!checkIn) throw notFoundError();
  findService(rows, actor, checkIn.serviceId);
  findChild(rows, actor, checkIn.childId);
  return checkIn;
}

const WARNING_OPENED = "Pickup warning opened";
const warningFor = (rows: Rows, childId: Id) => rows.child_care_notes.find((item) => item.childId === childId)?.doNotReleaseTo ?? null;

/** The screen shows the warning first, but the server checks that this person really opened the current one. */
function assertWarningSeen(rows: Rows, actor: Actor, checkIn: CheckIn): void {
  const note = rows.child_care_notes.find((item) => item.childId === checkIn.childId);
  if (!note?.doNotReleaseTo) return;
  const since = [note.updatedAt, checkIn.signedInAt].sort().at(-1)!;
  const seen = rows.audit_logs.some(
    (item) =>
      item.detail === WARNING_OPENED && item.entityId === checkIn.childId && item.createdBy === actor.staffId && item.createdAt >= since,
  );
  if (!seen) throw new AppError("conflict", "Read the pickup warning for this child first. Close this window and open it again.");
}

/** Who signed the child in and holds the code. Null when there is no code, or it was given to a whole family. */
function signerOf(rows: Rows, { pickupCodeId }: CheckIn): SignedInChild["signedInBy"] {
  const code = rows.pickup_codes.find((item) => item.id === pickupCodeId);
  if (!code?.signedInByName) return null;
  return { codeId: code.id, fullName: code.signedInByName, phone: code.signedInByPhone ?? "", relationship: code.signedInByRelationship ?? NOT_LISTED };
}

function releaseOne(tx: Transaction, actor: Actor, { checkInId, collectorId, identityChecked }: ReleaseInput): void {
  const checkIn = findCheckIn(tx.rows, actor, checkInId);
  const signer = signerOf(tx.rows, checkIn);
  // Only the person who signed the child in may collect. For anyone else, a leader releases by hand.
  if (signer && collectorId !== null) throw new AppError("invalid", "Only the person who signed this child in can collect them. Ask the HOD.");
  const collector = signer ? { ...signer, isUnchecked: true } : collectorsFor(tx.rows, checkIn).find((item) => item.id === collectorId);
  if (!collector) throw new AppError("invalid", "Choose someone from the pickup list.");
  if (checkIn.signedOutAt) {
    // A second tap after a lost reply is fine. A different collector is not.
    if (checkIn.collectedByName === collector.fullName && checkIn.releasedByStaffId === actor.staffId) return;
    throw new AppError("conflict", "A child you chose has already been collected. Close this window and look at the list again.");
  }
  if (checkIn.pickupCodeId && !checkIn.pickupRequestedAt) {
    throw new AppError("conflict", "Enter the pickup code first. If they do not have it, ask the HOD.");
  }
  assertWarningSeen(tx.rows, actor, checkIn);
  if (collector.isUnchecked && !identityChecked) {
    throw new AppError("conflict", "Check who this person is first, then tick that you have checked.");
  }
  tx.update("check_ins", checkInId, {
    signedOutAt: tx.now.toISOString(),
    collectedByName: collector.fullName,
    collectedByRelationship: collector.relationship,
    releasedByStaffId: actor.staffId,
    releasedByName: actor.name,
    releaseMethod: checkIn.pickupCodeId ? "code" : "register",
  });
  endCodeIfDone(tx, checkIn.pickupCodeId);
}

export function createPickupRepository(store: DataStore): PickupRepository {
  return {
    async listSignedIn(actor, serviceId) {
      assertCan(actor, "pickup.confirm");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        const { timezone } = campusRow(rows, service.campusId);
        const clock = (time: string) => clockIn(timezone, new Date(time));
        return rows.check_ins
          .filter((item) => item.serviceId === serviceId && !item.signedOutAt)
          .flatMap((checkIn) => {
            const child = rows.children.find((item) => item.id === checkIn.childId);
            if (!child || !canSeeChild(actor, child)) return [];
            const { name, initials, photoFileId, className, classGroup } = describeChild(rows, child, store.now());
            return [
              {
                checkInId: checkIn.id,
                childId: child.id,
                familyId: checkIn.familyId,
                name,
                initials,
                photoFileId,
                className,
                classGroup,
                signedInAt: clock(checkIn.signedInAt),
                requestedAt: checkIn.pickupRequestedAt && clock(checkIn.pickupRequestedAt),
                needsCode: checkIn.pickupCodeId !== null,
                signedInBy: signerOf(rows, checkIn),
                hasWarning: warningFor(rows, child.id) !== null,
                collectors: collectorsFor(rows, checkIn),
              },
            ];
          })
          .sort((a, b) => Number(b.requestedAt !== null) - Number(a.requestedAt !== null) || a.name.localeCompare(b.name));
      });
    },

    async enterCode(actor, serviceId, code) {
      assertCan(actor, "pickup.confirm");
      // Returned, not thrown, so that the count of wrong tries is saved.
      const problem = await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, serviceId);
        const wrong = "That code is not right for this service. Check it, or ask the HOD.";
        const found = checkCode(tx, actor, service.campusId, code, wrong, (item) => item.serviceId === serviceId);
        if (found instanceof AppError) return { code: found.code, message: found.message };
        return askWithCode(tx, found).length === 0 ? { code: "conflict" as const, message: "Nobody is waiting with this code." } : null;
      });
      if (problem) throw new AppError(problem.code, problem.message);
    },

    async viewWarning(actor, checkInId) {
      assertCan(actor, "pickup.confirm");
      return store.write(actor.staffId, (tx) => {
        const { childId, campusId } = findCheckIn(tx.rows, actor, checkInId);
        audit(tx, actor, "care_notes.viewed", { campusId, entityId: childId, detail: WARNING_OPENED });
        return warningFor(tx.rows, childId);
      });
    },

    async release(actor, checkInId, collectorId, identityChecked = false) {
      assertCan(actor, "pickup.confirm");
      await store.write(actor.staffId, (tx) => releaseOne(tx, actor, { checkInId, collectorId, identityChecked }));
    },

    async releaseMany(actor, items) {
      assertCan(actor, "pickup.confirm");
      await store.write(actor.staffId, (tx) => {
        for (const item of items) releaseOne(tx, actor, item);
      });
    },

    async releaseManually(actor, checkInId, { collectorId, otherName, reason }) {
      assertCan(actor, "release.manual");
      await store.write(actor.staffId, (tx) => {
        const checkIn = findCheckIn(tx.rows, actor, checkInId);
        if (checkIn.signedOutAt) throw new AppError("conflict", "This child has already been collected.");
        const listed = collectorsFor(tx.rows, checkIn).find((item) => item.id === collectorId);
        if ((collectorId && !listed) || (!listed && !otherName.trim())) throw new AppError("invalid", "Say who is collecting.");
        if (!reason.trim()) throw new AppError("invalid", "Give a reason.");
        assertWarningSeen(tx.rows, actor, checkIn);
        tx.update("check_ins", checkInId, {
          signedOutAt: tx.now.toISOString(),
          collectedByName: listed?.fullName ?? otherName.trim(),
          collectedByRelationship: listed?.relationship ?? NOT_LISTED,
          releasedByStaffId: actor.staffId,
          releasedByName: actor.name,
          releaseMethod: "manual",
          releaseReason: reason.trim(),
        });
        endCodeIfDone(tx, checkIn.pickupCodeId);
        audit(tx, actor, "release.manual", {
          campusId: checkIn.campusId,
          entityId: checkInId,
          detail: `${listed ? "Someone on the list" : "Someone not on the list"}. Reason: ${reason.trim()}`,
        });
      });
    },

    async signOutGoneHome(actor, checkInIds, reason) {
      assertCan(actor, "release.manual");
      if (!reason.trim()) throw new AppError("invalid", "Give a reason.");
      await store.write(actor.staffId, (tx) => {
        for (const checkInId of new Set(checkInIds)) {
          const checkIn = findCheckIn(tx.rows, actor, checkInId);
          if (checkIn.signedOutAt) continue;
          assertWarningSeen(tx.rows, actor, checkIn);
          tx.update("check_ins", checkInId, {
            signedOutAt: tx.now.toISOString(),
            collectedByName: "Not recorded",
            // So nobody in the family counts as checked by a worker because of this.
            collectedByRelationship: NOT_LISTED,
            releasedByStaffId: actor.staffId,
            releasedByName: actor.name,
            releaseMethod: "manual",
            releaseReason: reason.trim(),
          });
          endCodeIfDone(tx, checkIn.pickupCodeId);
          audit(tx, actor, "release.manual", {
            campusId: checkIn.campusId,
            entityId: checkInId,
            detail: `Went home, collector not recorded. Reason: ${reason.trim()}`,
          });
        }
      });
    },
  };
}
