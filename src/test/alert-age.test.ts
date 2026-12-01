import { describe, expect, it } from "vitest";

import { formatAlertAge, isOverdue, overdueHint } from "@/lib/alertAge";
import { validateExpiryLimits } from "@/lib/expiryLimits";

const expiry = {
  overdue_at: "2026-11-02T12:00:00Z",
  overdue_after_minutes: 60,
  auto_closed_at: null,
  auto_close_reason: null,
  auto_close_after_minutes: null,
  previous_status: null,
};

describe("formatAlertAge", () => {
  it.each([
    [0, "0 min"],
    [45, "45 min"],
    [60, "1 h"],
    [90, "1 h 30 min"],
    [1440, "1 d"],
    [1500, "1 d 1 h"],
  ])("%i min -> %s", (minutes, text) => {
    expect(formatAlertAge(minutes)).toBe(text);
  });
});

describe("overdue state", () => {
  it("is overdue only while flagged and not yet auto-closed", () => {
    expect(isOverdue(null)).toBe(false);
    expect(isOverdue({ ...expiry, overdue_at: null })).toBe(false);
    expect(isOverdue(expiry)).toBe(true);
    expect(isOverdue({ ...expiry, auto_closed_at: "2026-11-03T12:00:00Z" })).toBe(false);
  });

  it("names the limit that was crossed", () => {
    expect(overdueHint(expiry)).toContain("1 h");
  });
});

describe("validateExpiryLimits", () => {
  const ok = {
    escalatedOverdueMinutes: 60,
    escalatedAutoCloseMinutes: 1440,
    stuckOverdueMinutes: 15,
    stuckAutoCloseMinutes: 120,
  };

  it("accepts consistent limits and zeros", () => {
    expect(validateExpiryLimits(ok)).toEqual([]);
    expect(
      validateExpiryLimits({ ...ok, escalatedOverdueMinutes: 0, stuckAutoCloseMinutes: 0 }),
    ).toEqual([]);
  });

  it("rejects an auto-close that is not after the overdue limit or out-of-range values", () => {
    expect(validateExpiryLimits({ ...ok, escalatedAutoCloseMinutes: 60 })).toHaveLength(1);
    expect(validateExpiryLimits({ ...ok, stuckOverdueMinutes: -1 })).toHaveLength(1);
    expect(validateExpiryLimits({ ...ok, stuckOverdueMinutes: Number.NaN })).toHaveLength(1);
    expect(validateExpiryLimits({ ...ok, escalatedOverdueMinutes: 50_000 })).toHaveLength(1);
  });
});
