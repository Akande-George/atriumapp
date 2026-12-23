import type {
  CareNotes,
  ChildDetailsInput,
  ChildListItem,
  ChildRepository,
  ClassMove,
  DuplicateMatch,
  FileStorage,
  NewChildInput,
} from "@/data/contracts";
import { isTooOld, oldEnoughOn, suggestClass } from "@/lib/class-ages";
import { ageOn, formatDate } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, campusOf } from "@/lib/permissions";
import { formatPhone } from "@/lib/phone";
import type { Actor, Child, Consent, ConsentKind, Id, IsoDate, SchoolClass } from "@/types";
import { campusRow, canSeeChild, canSeeFamily, childName, findChild, primaryGuardian, todayAt, toPhone } from "./access";
import { audit } from "./audit";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";

const EMPTY_CARE: CareNotes = {
  allergies: null,
  medicalNotes: null,
  specialNeeds: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
  doNotReleaseTo: null,
};

const plain = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
const classOrder = (rows: Rows): SchoolClass[] => [...rows.classes].sort((a, b) => a.position - b.position);

export function latestConsent(rows: Rows, childId: Id, kind: ConsentKind): Consent | undefined {
  return rows.consents.filter((item) => item.childId === childId && item.kind === kind).at(-1);
}

function careOf(rows: Rows, childId: Id): CareNotes {
  const row = rows.child_care_notes.find((item) => item.childId === childId);
  if (!row) return EMPTY_CARE;
  return Object.fromEntries(Object.keys(EMPTY_CARE).map((key) => [key, row[key as keyof CareNotes]])) as CareNotes;
}

export function describeChild(rows: Rows, child: Child, now: Date): ChildListItem {
  const schoolClass = rows.classes.find((item) => item.id === child.classId) as SchoolClass;
  const placement = rows.campus_class_blocks.find((item) => item.campusId === child.campusId && item.classId === child.classId);
  const guardian = primaryGuardian(rows, child.familyId);
  const care = careOf(rows, child.id);
  const missing = [
    !child.gender && "Gender",
    !child.homeAddress && "Home address",
    !(care.emergencyContactName && care.emergencyContactPhone) && "Emergency contact",
    !latestConsent(rows, child.id, "photo") && "Photo consent answer",
  ].filter((item): item is string => Boolean(item));
  return {
    id: child.id,
    campusId: child.campusId,
    campusName: campusRow(rows, child.campusId).name,
    familyId: child.familyId,
    name: childName(child),
    initials: `${(child.preferredName ?? child.firstName)[0]}${child.lastName[0]}`.toUpperCase(),
    photoFileId: child.photoFileId,
    dateOfBirth: child.dateOfBirth,
    ageYears: ageOn(child.dateOfBirth, todayAt(rows, child.campusId, now)),
    gender: child.gender,
    classId: child.classId,
    className: schoolClass.name,
    classGroup: schoolClass.group,
    blockId: placement?.blockId ?? null,
    blockName: rows.blocks.find((item) => item.id === placement?.blockId)?.name ?? "",
    status: child.status,
    hasCareAlert: Boolean(care.allergies || care.medicalNotes || care.specialNeeds || care.doNotReleaseTo),
    missing,
    guardianName: guardian?.fullName ?? "",
    guardianPhone: guardian?.phone ?? "",
  };
}

/** Children whose birthday has moved them past their class, unless someone chose their class after that birthday. */
function dueMoves(rows: Rows, actor: Actor, now: Date): { child: Child; to: SchoolClass | null }[] {
  const classes = classOrder(rows);
  return rows.children
    .filter((child) => child.status === "active" && canSeeChild(actor, child))
    .flatMap((child): { child: Child; to: SchoolClass | null }[] => {
      const today = todayAt(rows, child.campusId, now);
      if (isTooOld(classes, child.dateOfBirth, today)) return [{ child, to: null }];
      const to = suggestClass(classes, child.dateOfBirth, today);
      const from = classes.find((item) => item.id === child.classId);
      if (!to || !from || to.position <= from.position) return [];
      const chosenOn = rows.child_class_history.filter((item) => item.childId === child.id && !item.toDate).at(-1)?.fromDate;
      const keptOnPurpose = child.classOverrideReason && chosenOn && chosenOn >= oldEnoughOn(to, child.dateOfBirth);
      return keptOnPurpose ? [] : [{ child, to }];
    });
}

function endClass(tx: Transaction, childId: Id, today: IsoDate): void {
  for (const entry of tx.rows.child_class_history.filter((item) => item.childId === childId && !item.toDate)) {
    tx.update("child_class_history", entry.id, { toDate: today });
  }
}

function startClass(tx: Transaction, child: Child, classId: Id, fromDate: IsoDate, reason: string): void {
  tx.insert("child_class_history", { campusId: child.campusId, childId: child.id, classId, fromDate, toDate: null, reason });
}

type FoundMatch = DuplicateMatch & { familyId: Id };

function findMatches(
  rows: Rows,
  campusId: Id,
  input: Pick<NewChildInput, "firstName" | "lastName" | "dateOfBirth" | "family">,
): FoundMatch[] {
  const sameChild = rows.children
    .filter(
      (child) =>
        child.campusId === campusId &&
        child.dateOfBirth === input.dateOfBirth &&
        plain(child.lastName) === plain(input.lastName) &&
        [child.firstName, child.preferredName].some((name) => name && plain(name) === plain(input.firstName)),
    )
    .map((child): FoundMatch => ({
      kind: "child",
      familyId: child.familyId,
      description: `${childName(child)}, born ${formatDate(child.dateOfBirth)}, is already registered.`,
    }));
  if (!("phone" in input.family)) return sameChild;
  const phone = toPhone(rows, campusId, input.family.phone);
  const familyIds = new Set(
    rows.guardians.filter((item) => item.campusId === campusId && item.phone === phone).map((item) => item.familyId),
  );
  const samePhone = [...familyIds]
    .filter((id) => !sameChild.some((match) => match.familyId === id))
    .map((familyId): FoundMatch => ({
      kind: "phone",
      familyId,
      description: `${primaryGuardian(rows, familyId)?.fullName} already uses this phone number.`,
    }));
  return [...sameChild, ...samePhone];
}

/** Hides who a match is when the family is outside this person's blocks. */
function matchesFor(rows: Rows, actor: Actor, matches: FoundMatch[]): DuplicateMatch[] {
  return matches.map((match) => {
    const family = rows.families.find((item) => item.id === match.familyId);
    if (family && canSeeFamily(rows, actor, family)) return match;
    const what = match.kind === "child" ? "This child" : "This phone number";
    return { kind: match.kind, familyId: null, description: `${what} is already registered in another block. Ask the desk or an admin for help.` };
  });
}

function carePhone(rows: Rows, campusId: Id, care: CareNotes): CareNotes {
  const phone = care.emergencyContactPhone;
  return { ...care, emergencyContactPhone: phone ? toPhone(rows, campusId, phone) : null };
}

function assertDates(rows: Rows, campusId: Id, now: Date, details: Pick<ChildDetailsInput, "dateOfBirth" | "dateJoined">): void {
  const today = todayAt(rows, campusId, now);
  if (details.dateOfBirth > today) throw new AppError("invalid", "The date of birth cannot be in the future.");
  if (details.dateJoined > today) throw new AppError("invalid", "The date joined cannot be in the future.");
  if (details.dateJoined < details.dateOfBirth) throw new AppError("invalid", "The date joined cannot be before the date of birth.");
}

/** `newFamilyIds` are families made in the same import, which can be joined whichever block they are in. */
function addChild(tx: Transaction, actor: Actor, campusId: Id, input: NewChildInput, newFamilyIds = new Set<Id>()): Child {
  const { classId, classReason, care, family, photoConsent, consentGivenBy, ...details } = input;
  const { rows } = tx;
  if (!campusRow(rows, campusId).setupComplete) throw new AppError("invalid", "Finish the block setup before adding children.");
  assertDates(rows, campusId, tx.now, details);
  const today = todayAt(rows, campusId, tx.now);
  const suggested = suggestClass(classOrder(rows), details.dateOfBirth, today);
  if (!suggested) throw new AppError("invalid", "This child is too old for the children's church classes.");
  const overridden = classId !== null && classId !== suggested.id;
  if (overridden && !classReason) throw new AppError("invalid", "Give a reason for choosing a different class.");

  let familyId: Id;
  if ("familyId" in family) {
    const found = rows.families.find((item) => item.id === family.familyId && item.campusId === campusId);
    if (!found || !(newFamilyIds.has(found.id) || canSeeFamily(rows, actor, found))) throw notFoundError();
    familyId = found.id;
  } else {
    const phone = toPhone(rows, campusId, family.phone);
    familyId = tx.insert("families", { campusId, name: details.lastName, pinHash: null, pinFailedCount: 0, pinLockedUntil: null }).id;
    tx.insert("guardians", {
      campusId,
      familyId,
      fullName: family.parentName,
      relationship: family.relationship,
      phone,
      whatsapp: phone,
      email: null,
      isPrimary: true,
    });
  }

  const child = tx.insert("children", {
    ...details,
    campusId,
    familyId,
    classId: overridden ? classId : suggested.id,
    classOverrideReason: overridden ? classReason : null,
    photoFileId: null,
    status: "active",
  });
  tx.insert("child_care_notes", { ...carePhone(rows, campusId, care), campusId, childId: child.id });
  startClass(tx, child, child.classId, details.dateJoined, child.classOverrideReason ?? "Joined");
  const consent = { campusId, childId: child.id, givenBy: consentGivenBy, recordedOn: today, recordedByName: actor.name };
  tx.insert("consents", { ...consent, kind: "data", granted: true });
  if (photoConsent !== null) tx.insert("consents", { ...consent, kind: "photo", granted: photoConsent });
  audit(tx, actor, "child.created", { campusId, entityId: child.id, detail: "Child registered" });
  return child;
}

export function createChildRepository(store: MockStore, storage: FileStorage): ChildRepository {
  /** Checks permission and that the child is theirs, then runs and logs the change. */
  function change(actor: Actor, id: Id, detail: string, run: (tx: Transaction, child: Child) => void): Promise<void> {
    assertCan(actor, "children.manage");
    return store.write(actor.staffId, (tx) => {
      const child = findChild(tx.rows, actor, id);
      run(tx, child);
      audit(tx, actor, "child.updated", { campusId: child.campusId, entityId: id, detail });
    });
  }

  return {
    async list(actor) {
      assertCan(actor, "children.view");
      return store.read((rows) =>
        rows.children
          .filter((child) => canSeeChild(actor, child))
          .map((child) => describeChild(rows, child, store.now()))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    },

    async get(actor, id) {
      assertCan(actor, "children.view");
      return store.read((rows) => {
        const child = findChild(rows, actor, id);
        const className = (classId: Id) => rows.classes.find((item) => item.id === classId)?.name ?? "";
        const suggested = suggestClass(rows.classes, child.dateOfBirth, todayAt(rows, child.campusId, store.now()));
        return {
          ...child,
          ...describeChild(rows, child, store.now()),
          suggestedClass: suggested && suggested.id !== child.classId ? { id: suggested.id, name: suggested.name } : null,
          countryCode: campusRow(rows, child.campusId).phoneCountryCode,
          familyName: rows.families.find((item) => item.id === child.familyId)?.name ?? "",
          guardians: rows.guardians
            .filter((item) => item.familyId === child.familyId)
            .map(({ id, fullName, relationship, phone, whatsapp, email }) => ({ id, fullName, relationship, phone, whatsapp, email })),
          pickups: rows.authorised_pickups
            .filter((item) => item.familyId === child.familyId)
            .map(({ id, fullName, relationship, phone, photoFileId }) => ({ id, fullName, relationship, phone, photoFileId })),
          siblings: rows.children
            .filter((item) => item.familyId === child.familyId && item.id !== id && canSeeChild(actor, item))
            .map((item) => ({ id: item.id, name: childName(item), className: className(item.classId) })),
          consents: (["data", "photo"] as const).flatMap((kind) => {
            const latest = latestConsent(rows, id, kind);
            if (!latest) return [];
            const { granted, givenBy, recordedOn, recordedByName } = latest;
            return [{ kind, granted, givenBy, recordedOn, recordedByName }];
          }),
          classHistory: rows.child_class_history
            .filter((item) => item.childId === id)
            .map(({ classId, fromDate, toDate, reason }) => ({ className: className(classId), fromDate, toDate, reason }))
            .reverse(),
        };
      });
    },

    async viewCareNotes(actor, id) {
      assertCan(actor, "children.view");
      return store.write(actor.staffId, (tx) => {
        const child = findChild(tx.rows, actor, id);
        audit(tx, actor, "care_notes.viewed", { campusId: child.campusId, entityId: id, detail: "Care notes opened" });
        const care = careOf(tx.rows, id);
        return actor.role === "desk" ? { ...EMPTY_CARE, doNotReleaseTo: care.doNotReleaseTo } : care;
      });
    },

    async create(actor, input, duplicatesConfirmed) {
      assertCan(actor, "children.register");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const matches = findMatches(tx.rows, campusId, input);
        if (matches.length > 0 && !duplicatesConfirmed) return { saved: false as const, matches: matchesFor(tx.rows, actor, matches) };
        const child = addChild(tx, actor, campusId, input);
        return { saved: true as const, id: child.id, visible: canSeeChild(actor, child) };
      });
    },

    async findDuplicates(actor, inputs) {
      assertCan(actor, "children.manage");
      const campusId = campusOf(actor);
      return store.read((rows) => inputs.map((input) => matchesFor(rows, actor, findMatches(rows, campusId, input))));
    },

    async createMany(actor, inputs) {
      assertCan(actor, "children.manage");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const newFamilyIds = new Set<Id>();
        for (const input of inputs) {
          const matches = findMatches(tx.rows, campusId, input);
          if (matches.some((match) => match.kind === "child")) {
            throw new AppError("conflict", "Some of these children are already registered. Check the file again.");
          }
          const familyId = matches[0]?.familyId;
          const child = addChild(tx, actor, campusId, familyId ? { ...input, family: { familyId } } : input, newFamilyIds);
          if (!familyId) newFamilyIds.add(child.familyId);
        }
        return inputs.length;
      });
    },

    update: async (actor, id, details, care) =>
      change(actor, id, "Details changed", (tx, child) => {
        assertDates(tx.rows, child.campusId, tx.now, details);
        tx.update("children", id, details);
        const notes = tx.rows.child_care_notes.find((item) => item.childId === id);
        const next = carePhone(tx.rows, child.campusId, care);
        if (notes) tx.update("child_care_notes", notes.id, next);
        else tx.insert("child_care_notes", { ...next, campusId: child.campusId, childId: id });
      }),

    setStatus: async (actor, id, status) =>
      change(actor, id, status === "active" ? "Made active" : "Made inactive", (tx, child) => {
        const today = todayAt(tx.rows, child.campusId, tx.now);
        if (status === "active" && !tx.rows.child_class_history.some((item) => item.childId === id && !item.toDate)) {
          startClass(tx, child, child.classId, today, "Came back");
        }
        tx.update("children", id, { status });
      }),

    changeClass: async (actor, id, classId, reason) =>
      change(actor, id, "Class changed", (tx, child) => {
        const to = tx.find("classes", classId);
        if (to.id === child.classId) throw new AppError("invalid", "The child is already in that class.");
        const today = todayAt(tx.rows, child.campusId, tx.now);
        const isSuggested = suggestClass(tx.rows.classes, child.dateOfBirth, today)?.id === to.id;
        endClass(tx, id, today);
        startClass(tx, child, to.id, today, reason);
        tx.update("children", id, { classId: to.id, classOverrideReason: isSuggested ? null : reason });
      }),

    async recordConsent(actor, id, { kind, granted, givenBy }) {
      let photoFileId: Id | null = null;
      await change(actor, id, `${kind === "data" ? "Data" : "Photo"} consent ${granted ? "given" : "refused"}`, (tx, child) => {
        const recordedOn = todayAt(tx.rows, child.campusId, tx.now);
        tx.insert("consents", { campusId: child.campusId, childId: id, kind, granted, givenBy, recordedOn, recordedByName: actor.name });
        if (kind === "photo" && !granted && child.photoFileId) {
          photoFileId = child.photoFileId;
          tx.update("children", id, { photoFileId: null });
          tx.remove("stored_files", photoFileId);
        }
      });
      if (photoFileId) await storage.remove(photoFileId);
    },

    async listMoves(actor) {
      assertCan(actor, "children.manage");
      return store.read((rows) => {
        const moves = dueMoves(rows, actor, store.now()).map(({ child, to }): ClassMove => ({
          childId: child.id,
          name: childName(child),
          ageYears: ageOn(child.dateOfBirth, todayAt(rows, child.campusId, store.now())),
          fromClass: rows.classes.find((item) => item.id === child.classId)?.name ?? "",
          toClass: to?.name ?? null,
        }));
        return { moveUp: moves.filter((move) => move.toClass), graduate: moves.filter((move) => !move.toClass) };
      });
    },

    async confirmMoves(actor, childIds) {
      assertCan(actor, "children.manage");
      return store.write(actor.staffId, (tx) => {
        for (const id of childIds) findChild(tx.rows, actor, id);
        // Anyone who is no longer due, for example after a second tap, is left alone.
        const due = dueMoves(tx.rows, actor, tx.now).filter(({ child }) => childIds.includes(child.id));
        for (const { child, to } of due) {
          const today = todayAt(tx.rows, child.campusId, tx.now);
          endClass(tx, child.id, today);
          if (to) {
            startClass(tx, child, to.id, today, "Moved up by age");
            tx.update("children", child.id, { classId: to.id, classOverrideReason: null });
          } else tx.update("children", child.id, { status: "graduated" });
          audit(tx, actor, "child.updated", { campusId: child.campusId, entityId: child.id, detail: to ? "Moved up" : "Graduated" });
        }
        return due.length;
      });
    },

    async deletePermanently(actor, id, typedName) {
      assertCan(actor, "children.delete");
      const fileIds = await store.write(actor.staffId, (tx) => {
        const child = findChild(tx.rows, actor, id);
        if (plain(typedName) !== plain(childName(child))) throw new AppError("invalid", "The name does not match.");
        const { rows } = tx;
        if (rows.check_ins.some((item) => item.childId === id && !item.signedOutAt)) {
          throw new AppError("conflict", "This child is signed in. Sign them out first.");
        }
        const files = [child.photoFileId];
        for (const table of ["child_attendance", "check_ins", "consents", "child_class_history", "child_care_notes"] as const) {
          for (const row of rows[table].filter((item) => item.childId === id)) tx.remove(table, row.id);
        }
        tx.remove("children", id);
        // The parents' details are only kept while they have a child here.
        if (!rows.children.some((item) => item.familyId === child.familyId)) {
          files.push(...rows.authorised_pickups.filter((item) => item.familyId === child.familyId).map((item) => item.photoFileId));
          for (const table of ["guardians", "authorised_pickups", "pickup_codes"] as const) {
            for (const row of rows[table].filter((item) => item.familyId === child.familyId)) tx.remove(table, row.id);
          }
          tx.remove("families", child.familyId);
        }
        const removed = files.filter((fileId): fileId is Id => fileId !== null);
        for (const fileId of removed) tx.remove("stored_files", fileId);
        audit(tx, actor, "child.deleted", { campusId: child.campusId, entityId: id, detail: "Record permanently deleted" });
        return removed;
      });
      for (const fileId of fileIds) await storage.remove(fileId);
    },

    async exportRows(actor, childIds) {
      assertCan(actor, "data.export");
      return store.write(actor.staffId, (tx) => {
        const wanted = new Set(childIds);
        const children = tx.rows.children.filter((child) => wanted.has(child.id) && canSeeChild(actor, child));
        audit(tx, actor, "data.exported", {
          campusId: actor.campusId,
          entityId: null,
          detail: `Children list, ${children.length} rows`,
        });
        const header = ["Name", "Date of birth", "Age", "Gender", "Campus", "Block", "Class", "Status", "Date joined", "Parent", "Phone", "Home address", "School"];
        const rows = children.map((child) => {
          const item = describeChild(tx.rows, child, tx.now);
          const phone = item.guardianPhone && formatPhone(item.guardianPhone, campusRow(tx.rows, child.campusId).phoneCountryCode);
          return [item.name, item.dateOfBirth, item.ageYears, item.gender, item.campusName, item.blockName, item.className, item.status, child.dateJoined, item.guardianName, phone, child.homeAddress, child.school];
        });
        return [header, ...rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])))];
      });
    },
  };
}
