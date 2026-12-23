import { describe, expect, it } from "vitest";
import { addDays, ageOn, birthdayInYear, clockIn, isoWeek, isRealDate, mondayOf, todayIn } from "@/lib/dates";

describe("dates", () => {
  it("counts a birthday from the day itself", () => {
    expect(ageOn("2025-03-10", "2027-03-09")).toBe(1);
    expect(ageOn("2025-03-10", "2027-03-10")).toBe(2);
  });

  it("shows 29 February birthdays on 28 February in a non-leap year", () => {
    expect(birthdayInYear(2, 29, 2027)).toBe("2027-02-28");
    expect(birthdayInYear(2, 29, 2028)).toBe("2028-02-29");
    expect(ageOn("2024-02-29", "2027-02-28")).toBe(3);
    expect(ageOn("2024-02-29", "2028-02-28")).toBe(3);
  });

  it("uses the campus timezone, not the server's", () => {
    const lateEvening = new Date("2027-07-01T23:30:00.000Z");
    expect(todayIn("Africa/Lagos", lateEvening)).toBe("2027-07-02");
    expect(todayIn("Europe/London", lateEvening)).toBe("2027-07-02");
    const winter = new Date("2027-01-01T23:30:00.000Z");
    expect(todayIn("Africa/Lagos", winter)).toBe("2027-01-02");
    expect(todayIn("Europe/London", winter)).toBe("2027-01-01");
    expect(clockIn("Africa/Lagos", winter)).toBe("00:30");
  });

  it("runs weeks from Monday to Sunday and across years", () => {
    expect(mondayOf("2027-03-14")).toBe("2027-03-08");
    expect(mondayOf("2027-03-08")).toBe("2027-03-08");
    expect(isoWeek("2027-01-03")).toEqual({ year: 2026, week: 53 });
    expect(isoWeek("2027-01-04")).toEqual({ year: 2027, week: 1 });
  });

  it("knows real dates from impossible ones", () => {
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2027-02-29")).toBe(false);
    expect(isRealDate("2027-13-01")).toBe(false);
    expect(isRealDate("nonsense")).toBe(false);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
