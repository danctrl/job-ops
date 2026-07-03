import { describe, expect, it } from "vitest";
import { deriveRoleFamily } from "./role-family";

describe("deriveRoleFamily", () => {
  it("maps common titles to their family", () => {
    const cases: Array<[string, string]> = [
      ["Senior DevOps Engineer", "DevOps Engineer"],
      ["DevOps Engineer Mobile", "DevOps Engineer"],
      ["Site Reliability Engineer", "Site Reliability Engineer"],
      ["Platform Engineer (SRE)", "Site Reliability Engineer"],
      ["Cloud Operations Engineer", "Cloud Engineer"],
      ["DevSecOps Engineer", "DevSecOps Engineer"],
      ["Senior Backend Engineer", "Backend Engineer"],
      ["Frontend Software Engineer", "Frontend Engineer"],
      ["Full Stack Web Developer", "Full Stack Engineer"],
      ["Data Engineer", "Data Engineer"],
      ["Software Architect", "Software Architect"],
      ["Java Entwickler", "Software Engineer"],
      ["Backend Developer", "Backend Engineer"],
    ];
    for (const [title, family] of cases) {
      expect(deriveRoleFamily(title)).toBe(family);
    }
  });

  it("prefers the most specific family (SRE over Platform)", () => {
    expect(deriveRoleFamily("Platform Engineer - SRE")).toBe(
      "Site Reliability Engineer",
    );
    expect(deriveRoleFamily("DevSecOps/DevOps Engineer")).toBe(
      "DevSecOps Engineer",
    );
  });

  it("falls back to Software Engineer for generic engineer/developer", () => {
    expect(deriveRoleFamily("Software Developer")).toBe("Software Engineer");
  });

  it("returns null when nothing matches and for empty input", () => {
    expect(deriveRoleFamily("Graphic & Web Design Specialist")).toBeNull();
    expect(deriveRoleFamily("Marketing Manager")).toBeNull();
    expect(deriveRoleFamily("")).toBeNull();
    expect(deriveRoleFamily(null)).toBeNull();
  });
});
