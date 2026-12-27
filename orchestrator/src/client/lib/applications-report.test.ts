import type { JobListItem } from "@shared/types.js";
import { describe, expect, it } from "vitest";
import {
  buildApplicationsReportHtml,
  reportStage,
} from "./applications-report";

const now = new Date("2026-12-27T12:00:00Z");
const job = (overrides: Partial<JobListItem>) =>
  ({
    source: "linkedin",
    title: "DevOps Engineer",
    employer: "Acme",
    jobUrl: "https://example.com/job",
    applicationLink: null,
    status: "applied",
    outcome: null,
    appliedAt: "2026-12-20T00:00:00Z",
    ...overrides,
  }) as JobListItem;

describe("applications report", () => {
  it("derives the stage from outcome, status and age", () => {
    expect(reportStage(job({}), now)).toBe("Applied");
    expect(reportStage(job({ appliedAt: "2026-10-01T00:00:00Z" }), now)).toBe(
      "No Answer",
    );
    expect(reportStage(job({ outcome: "rejected" }), now)).toBe("Rejected");
    expect(reportStage(job({ status: "in_progress" }), now)).toBe(
      "In Progress",
    );
  });

  it("escapes scraped text and never links non-http URLs", () => {
    const html = buildApplicationsReportHtml(
      [job({ title: "<img onerror=x>", jobUrl: "javascript:alert(1)" })],
      "Alex",
      now,
    );

    expect(html).not.toContain("<img");
    expect(html).not.toContain('href="javascript');
    expect(html).toContain("1 entries in total");
  });
});
