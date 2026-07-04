import { createJob } from "@shared/testing/factories.js";
import { describe, expect, it } from "vitest";
import { formatContractType, formatWorkmode } from "./job-format";

describe("formatWorkmode", () => {
  it("maps the work-from-home type to a label", () => {
    expect(formatWorkmode(createJob({ workFromHomeType: "remote" }))).toBe(
      "Remote",
    );
    expect(formatWorkmode(createJob({ workFromHomeType: "hybrid" }))).toBe(
      "Hybrid",
    );
    expect(formatWorkmode(createJob({ workFromHomeType: "onsite" }))).toBe(
      "On-site",
    );
  });

  it("falls back to the isRemote flag and returns null when unknown", () => {
    expect(
      formatWorkmode(createJob({ workFromHomeType: null, isRemote: true })),
    ).toBe("Remote");
    expect(
      formatWorkmode(createJob({ workFromHomeType: null, isRemote: false })),
    ).toBeNull();
  });
});

describe("formatContractType", () => {
  it("canonicalizes messy contract strings", () => {
    expect(formatContractType("Full Time")).toBe("Full-time");
    expect(formatContractType("fulltime")).toBe("Full-time");
    expect(formatContractType("Full-Time")).toBe("Full-time");
    expect(formatContractType("internship")).toBe("Internship");
  });

  it("joins multiple types and dedupes", () => {
    expect(formatContractType("Full Time, Part Time")).toBe(
      "Full-time / Part-time",
    );
    expect(formatContractType("full-time, fulltime")).toBe("Full-time");
  });

  it("returns null for empty input", () => {
    expect(formatContractType(null)).toBeNull();
    expect(formatContractType("")).toBeNull();
  });
});
