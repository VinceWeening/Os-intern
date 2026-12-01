import { describe, expect, it } from "vitest";
import {
  dayLabel,
  daysDescending,
  isMonth,
  monthName,
  monthShort,
  monthWindow,
  shiftMonth,
  recentCashDays,
  reportPeriod,
} from "@/lib/cash/month";

describe("month overview helpers", () => {
  it("moves across year boundaries", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-11")).toBe(true);
  });
  it("shows six equal tabs that always contain the chosen month", () => {
    const recent = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
    expect(monthWindow("2026-11", "2026-11")).toEqual(recent);
    expect(monthWindow("2026-06", "2026-11")).toEqual(recent);
    const old = monthWindow("2025-11", "2026-11");
    expect(old).toHaveLength(6);
    expect(old).toContain("2025-11");
    expect(old.at(-1)).toBe("2026-01");
    expect(monthWindow("2027-01", "2026-11").at(-1)).toBe("2027-01");
  });
  it("lists the started days of a month, newest first", () => {
    const november = daysDescending("2026-11", "2026-11-09");
    expect(november).toHaveLength(9);
    expect(november[0]).toBe("2026-11-09");
    expect(november.at(-1)).toBe("2026-11-01");
    expect(daysDescending("2026-10", "2026-11-09")).toHaveLength(31);
    expect(daysDescending("2026-02", "2026-11-09")).toHaveLength(28);
    expect(daysDescending("2026-12", "2026-11-09")).toEqual([]);
  });
  it("writes months and days in Dutch", () => {
    expect(monthName("2026-11")).toBe("november 2026");
    expect(monthShort("2026-11")).toBe("nov");
    expect(dayLabel("2026-11-09")).toMatch(/^ma 9 nov\.?$/);
  });
});

describe("recent closings and the report rollover", () => {
  it("includes today and three calendar days even across the year boundary", () => {
    expect(recentCashDays("2026-01-02")).toEqual([
      "2026-01-02", "2026-01-01", "2025-12-31", "2025-12-30",
    ]);
  });

  it("keeps December until January 3 and then opens January with a reminder for December", () => {
    expect(reportPeriod("2026-01-03")).toEqual({
      current: "2026-01", month: "2025-12", reminderMonth: null,
    });
    expect(reportPeriod("2026-01-04")).toEqual({
      current: "2026-01", month: "2026-01", reminderMonth: "2025-12",
    });
  });

  it("honours explicit archive navigation without triggering the rollover reminder", () => {
    expect(reportPeriod("2026-01-04", "2025-11")).toEqual({
      current: "2026-01", month: "2025-11", reminderMonth: null,
    });
  });
});
