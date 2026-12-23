import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyChoice, NewChildInput } from "@/data/contracts";
import { verifyPin } from "@/lib/pin";
import type { Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
beforeEach(async () => {
  t = await createTestData();
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const person = { fullName: "Sam Example", relationship: "Uncle", phone: "0800 555 0009" };
const guardian = { ...person, whatsapp: null, email: null };
const familyIn = async (campusName: string, index = 0) => {
  const campusId = t.campus(campusName).id;
  return (await t.rows()).families.filter((family) => family.campusId === campusId)[index];
};

describe("families", () => {
  it("are found by parent, child or phone, inside one campus", async () => {
    const desk = t.actor("desk");
    const family = await familyIn("Ilorin");
    const [match] = await t.data.families.search(desk, "0800 000 0001");
    expect(match.id).toBe(family.id);
    expect((await t.data.families.search(desk, match.guardianName)).map((item) => item.id)).toContain(family.id);
    expect((await t.data.families.search(desk, match.childNames[0])).map((item) => item.id)).toContain(family.id);
    expect(await t.data.families.search(desk, "08")).toEqual([]);
    // The same phone is also used in the Lagos demo data.
    expect(await t.data.families.search(desk, "0800 000 0001")).toHaveLength(1);
  });

  it("cannot be opened or changed from another campus", async () => {
    const admin = t.actor("campus_admin");
    const other = await familyIn("Lagos");
    const rows = await t.rows();
    const otherGuardian = rows.guardians.find((item) => item.familyId === other.id)!;
    const otherPickup = rows.authorised_pickups.find((item) => item.familyId === other.id)!;
    await expect(t.data.families.get(admin, other.id)).rejects.toMatchObject(notFound);
    await expect(t.data.families.saveGuardian(admin, other.id, null, guardian)).rejects.toMatchObject(notFound);
    await expect(t.data.families.removeGuardian(admin, otherGuardian.id)).rejects.toMatchObject(notFound);
    await expect(t.data.families.savePickup(admin, other.id, otherPickup.id, person)).rejects.toMatchObject(notFound);
    await expect(t.data.families.removePickup(admin, otherPickup.id)).rejects.toMatchObject(notFound);
    await expect(t.data.families.setPin(admin, other.id, "1111")).rejects.toMatchObject(notFound);
    await expect(t.data.files.setPickupPhoto(admin, otherPickup.id, JPEG)).rejects.toMatchObject(notFound);
    // Naming your own family does not help with someone else's guardian.
    const own = await familyIn("Ilorin");
    await expect(t.data.families.saveGuardian(admin, own.id, otherGuardian.id, guardian)).rejects.toMatchObject(notFound);
  });

  it.each(["teacher", "kiosk"] as Role[])("cannot be searched or opened by a %s", async (role) => {
    const family = await familyIn("Ilorin");
    await expect(t.data.families.search(t.actor(role), "Sample")).rejects.toMatchObject(forbidden);
    await expect(t.data.families.get(t.actor(role), family.id)).rejects.toMatchObject(forbidden);
  });

  it("keep at least one parent", async () => {
    const admin = t.actor("campus_admin");
    const family = await familyIn("Ilorin");
    const [first] = (await t.data.families.get(admin, family.id)).guardians;
    await expect(t.data.families.removeGuardian(admin, first.id)).rejects.toMatchObject({ code: "conflict" });
    await t.data.families.saveGuardian(admin, family.id, null, guardian);
    await t.data.families.removeGuardian(admin, first.id);
    expect((await t.data.families.get(admin, family.id)).guardians).toMatchObject([{ phone: "+2348005550009", isPrimary: true }]);
  });

  it("store the PIN as a hash, and desk staff cannot replace one", async () => {
    const family = await familyIn("Ilorin");
    await expect(t.data.families.setPin(t.actor("desk"), family.id, "4821")).rejects.toMatchObject(forbidden);
    await expect(t.data.families.setPin(t.actor("campus_admin"), family.id, "48a1")).rejects.toMatchObject({ code: "invalid" });
    for (const easy of ["0000", "1234", "8765"]) {
      await expect(t.data.families.setPin(t.actor("campus_admin"), family.id, easy)).rejects.toMatchObject({ code: "invalid" });
    }
    await t.data.families.setPin(t.actor("campus_admin"), family.id, "4821");
    const saved = (await familyIn("Ilorin")).pinHash!;
    expect(saved).not.toContain("4821");
    expect(verifyPin("4821", saved)).toBe(true);
  });
});

describe("moving a family to another campus", () => {
  it("is for church admins only", async () => {
    const family = await familyIn("Ilorin");
    await expect(t.data.families.transfer(t.actor("campus_admin"), family.id, t.campus("Lagos").id)).rejects.toMatchObject(forbidden);
  });

  it("moves the family but leaves past attendance where it happened", async () => {
    const church = t.actor("church_admin", null);
    const family = await familyIn("Ilorin");
    const from = t.campus("Ilorin").id;
    const to = t.campus("Lagos").id;
    const before = await t.rows();
    const childIds = before.children.filter((child) => child.familyId === family.id).map((child) => child.id);
    const attendance = before.child_attendance.filter((item) => childIds.includes(item.childId));

    await expect(t.data.families.transfer(church, family.id, t.campus("Uyo").id)).rejects.toMatchObject({ code: "invalid" });
    await t.data.families.transfer(church, family.id, to);

    const after = await t.rows();
    expect(after.child_attendance.filter((item) => childIds.includes(item.childId))).toEqual(attendance);
    expect(new Set(attendance.map((item) => item.campusId))).toEqual(new Set([from]));
    for (const table of ["children", "guardians", "authorised_pickups"] as const) {
      const moved = after[table].filter((item) => item.familyId === family.id);
      expect(new Set(moved.map((item) => item.campusId))).toEqual(new Set([to]));
    }
    await expect(t.data.children.get(t.actor("campus_admin"), childIds[0])).rejects.toMatchObject(notFound);
    expect((await t.data.children.get(t.actor("campus_admin", "Lagos"), childIds[0])).id).toBe(childIds[0]);
  });
});

describe("photos", () => {
  const childWithPhotoConsent = async (granted: boolean) => {
    const rows = await t.rows();
    const teacher = t.actor("teacher");
    return rows.consents.find(
      (item) =>
        item.kind === "photo" && item.granted === granted && item.campusId === teacher.campusId &&
        teacher.classIds.includes(rows.children.find((child) => child.id === item.childId)!.classId),
    )!.childId;
  };

  it("need photo consent, and go when consent is withdrawn", async () => {
    const admin = t.actor("campus_admin");
    const id = await childWithPhotoConsent(true);
    await t.data.children.recordConsent(admin, id, { kind: "photo", granted: false, givenBy: "Parent" });
    await expect(t.data.files.setChildPhoto(admin, id, JPEG)).rejects.toMatchObject({ code: "invalid" });
    expect(t.storage.size()).toBe(0);
    await t.data.children.recordConsent(admin, id, { kind: "photo", granted: true, givenBy: "Parent" });
    await t.data.files.setChildPhoto(admin, id, JPEG);
    await t.data.files.setChildPhoto(admin, id, JPEG);
    expect(t.storage.size()).toBe(1);
    await t.data.children.recordConsent(admin, id, { kind: "photo", granted: false, givenBy: "Parent" });
    expect(t.storage.size()).toBe(0);
    expect((await t.rows()).stored_files).toHaveLength(0);
  });

  it("must be real images of a sensible size", async () => {
    const admin = t.actor("campus_admin");
    const id = await childWithPhotoConsent(true);
    const script = new TextEncoder().encode("<script>alert(1)</script>");
    await expect(t.data.files.setChildPhoto(admin, id, script)).rejects.toMatchObject({ code: "invalid" });
    const huge = new Uint8Array(1_000_000);
    huge.set(JPEG);
    await expect(t.data.files.setChildPhoto(admin, id, huge)).rejects.toMatchObject({ code: "invalid" });
  });

  it("open only for people who may see that child", async () => {
    const id = await childWithPhotoConsent(true);
    await t.data.files.setChildPhoto(t.actor("campus_admin"), id, JPEG);
    const fileId = (await t.rows()).children.find((child) => child.id === id)!.photoFileId!;
    for (const actor of [t.actor("campus_admin"), t.actor("teacher"), t.actor("desk"), t.actor("church_admin", null)]) {
      expect(await t.data.files.open(actor, fileId)).toEqual({ bytes: JPEG, contentType: "image/jpeg", name: null });
    }
    for (const actor of [t.actor("campus_admin", "Lagos"), t.actor("teacher", "Ilorin", 1), t.actor("kiosk")]) {
      await expect(t.data.files.open(actor, fileId)).rejects.toMatchObject(notFound);
    }
  });
});

describe("families outside a coordinator's blocks", () => {
  const outside = async () => {
    const coordinator = t.actor("coordinator");
    const { children, families, guardians } = await t.rows();
    const family = families.find((item) => {
      const kids = children.filter((child) => child.familyId === item.id);
      return item.campusId === coordinator.campusId && kids.length > 0 && kids.every((child) => !coordinator.classIds.includes(child.classId));
    })!;
    const child = children.find((item) => item.familyId === family.id)!;
    return { coordinator, family, child, guardian: guardians.find((item) => item.familyId === family.id)! };
  };
  const input = (child: { firstName: string; lastName: string; dateOfBirth: string }, family: FamilyChoice): NewChildInput => ({
    firstName: child.firstName,
    lastName: child.lastName,
    dateOfBirth: child.dateOfBirth,
    otherName: null,
    preferredName: null,
    gender: null,
    homeAddress: null,
    school: null,
    dateJoined: TODAY,
    classId: null,
    classReason: null,
    care: { allergies: null, medicalNotes: null, specialNeeds: null, emergencyContactName: null, emergencyContactPhone: null, doNotReleaseTo: null },
    family,
    photoConsent: null,
    consentGivenBy: "Robin Samplechild",
  });

  it("do not appear in search, by name or by phone", async () => {
    const { coordinator, family, guardian } = await outside();
    for (const query of [guardian.fullName, guardian.phone]) {
      expect((await t.data.families.search(coordinator, query)).map((item) => item.id)).not.toContain(family.id);
      expect((await t.data.families.search(t.actor("desk"), query)).map((item) => item.id)).toContain(family.id);
    }
  });

  it("cannot be joined, one at a time or in an import", async () => {
    const { coordinator, family, guardian } = await outside();
    const sibling = { firstName: "Zuri", lastName: "Samplechild", dateOfBirth: "2025-01-10" };
    await expect(t.data.children.create(coordinator, input(sibling, { familyId: family.id }), true)).rejects.toMatchObject(notFound);
    const samePhone = input(sibling, { parentName: "Robin Samplechild", relationship: "Parent", phone: guardian.phone });
    await expect(t.data.children.createMany(coordinator, [samePhone])).rejects.toMatchObject(notFound);
  });

  it("are not named by the duplicate warning", async () => {
    const { coordinator, child, guardian } = await outside();
    const attempt = input(child, { parentName: "Robin Samplechild", relationship: "Parent", phone: guardian.phone });
    const results = [await t.data.children.create(coordinator, attempt, false), await t.data.children.findDuplicates(coordinator, [attempt])];
    const text = JSON.stringify(results);
    expect(text).toContain("another block");
    for (const secret of [child.firstName, guardian.fullName, guardian.familyId]) expect(text).not.toContain(secret);
  });

  it("can still be made in one import, with brothers and sisters in different blocks", async () => {
    const coordinator = t.actor("coordinator");
    const parent = { parentName: "Robin Samplechild", relationship: "Parent", phone: "0800 555 0001" };
    const older = input({ firstName: "Zuri", lastName: "Samplechild", dateOfBirth: "2016-01-10" }, parent);
    const younger = input({ firstName: "Kito", lastName: "Samplechild", dateOfBirth: "2025-01-10" }, parent);
    expect(await t.data.children.createMany(coordinator, [older, younger])).toBe(2);
  });
});
