import { describe, expect, it } from "vitest";
import { isTooOld, suggestClass } from "@/lib/class-ages";
import { parseCsv, toCsv } from "@/lib/csv";
import { imageTypeOf } from "@/lib/image-type";
import { isSameName, nameMatches } from "@/lib/names";
import { formatPhone, normalisePhone, phoneMatches } from "@/lib/phone";

describe("phone numbers", () => {
  it.each(["08030000001", "0803 000 0001", "+2348030000001", "2348030000001", "002348030000001", "+234 0803 000 0001", "8030000001"])(
    "reads %s as the same Nigerian number",
    (typed) => expect(normalisePhone(typed, "+234")).toBe("+2348030000001"),
  );

  it("uses the campus country code", () => {
    expect(normalisePhone("07700 900001", "+44")).toBe("+447700900001");
    expect(normalisePhone("+447700900001", "+234")).toBe("+447700900001");
  });

  it.each(["", "123", "0803", "080300000012", "0803-CALL-ME", "+"])("refuses %j", (typed) =>
    expect(normalisePhone(typed, "+234")).toBeNull(),
  );

  it("shows local numbers the local way", () => {
    expect(formatPhone("+2348030000001", "+234")).toBe("0803 000 0001");
    expect(formatPhone("+447700900001", "+44")).toBe("07700 900001");
    expect(formatPhone("+447700900001", "+234")).toBe("+447700900001");
  });

  it("finds a number however it is typed", () => {
    expect(phoneMatches("+2348030000001", "0803 000")).toBe(true);
    expect(phoneMatches("+2348030000001", "+234803")).toBe(true);
    expect(phoneMatches("+2348030000001", "08")).toBe(false);
    expect(phoneMatches("+2348030000001", "Ada 803")).toBe(false);
  });
});

describe("CSV", () => {
  it("reads quotes, commas, line breaks and blank lines", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz", 2 \n\n,\n')).toEqual([["a", "b"], ['x, "y"\nz', "2"]]);
  });

  it("writes text that comes back the same", () => {
    const rows = [["Name", "Note"], ['Ada "A", Test', "line\nbreak"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it("stops text being run as a spreadsheet formula", () => {
    expect(toCsv([["=1+1", "@x", "+234", -5]])).toBe("\uFEFF'=1+1,'@x,'+234,-5\r\n");
  });
});

describe("class for an age", () => {
  const classes = [
    { name: "0-2", fromAge: 0, upToAge: 2 },
    { name: "2-3", fromAge: 2, upToAge: 3 },
    { name: "3-16", fromAge: 3, upToAge: 16 },
  ];
  it("changes on the birthday itself", () => {
    expect(suggestClass(classes, "2025-03-11", "2027-03-10")?.name).toBe("0-2");
    expect(suggestClass(classes, "2025-03-10", "2027-03-10")?.name).toBe("2-3");
  });
  it("ends on the 16th birthday", () => {
    expect(isTooOld(classes, "2011-03-11", "2027-03-10")).toBe(false);
    expect(isTooOld(classes, "2011-03-10", "2027-03-10")).toBe(true);
    expect(suggestClass(classes, "2011-03-10", "2027-03-10")).toBeUndefined();
  });
});

describe("image type", () => {
  it("reads the bytes, not the name", () => {
    expect(imageTypeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(imageTypeOf(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(imageTypeOf(new Uint8Array())).toBeNull();
  });
});

describe("finding a name", () => {
  it.each(["ade", "Adebayo", "okafor mich", "Michael", "Micheal", "Adebayo Okafr", "ADÉBÁYỌ̀", "Okafor"])("finds it from %j", (typed) =>
    expect(nameMatches("Adébáyọ̀ Michael Okafor", typed)).toBe(true),
  );
  it.each(["", "ad", "a d", "bayo", "Okonkwo", "Adebayo Grace", "xyz"])("does not find it from %j", (typed) =>
    expect(nameMatches("Adébáyọ̀ Michael Okafor", typed)).toBe(false),
  );
  it("knows the same name in another order", () => {
    expect(isSameName("Okafor  Adebayo", "Adébáyọ̀ okafor")).toBe(true);
    expect(isSameName("Okafor Adebayo", "Okafor Adebay")).toBe(false);
  });
});
