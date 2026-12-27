import { describe, expect, it } from "vitest";
import { isScheduledRunDue } from "./pipeline-schedule";

const now = new Date("2026-12-27T02:10:00Z");

describe("isScheduledRunDue", () => {
  it("is due only in the chosen hour and only once", () => {
    expect(isScheduledRunDue(now, 2, null)).toBe(true);
    expect(isScheduledRunDue(now, 2, "2026-12-26T02:05:00Z")).toBe(true);
    expect(isScheduledRunDue(now, 2, "2026-12-27T02:05:00Z")).toBe(false);
    expect(isScheduledRunDue(now, 3, null)).toBe(false);
  });
});
