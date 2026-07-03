import { describe, expect, it } from "vitest";
import { normalizeJobTitle } from "./string";

describe("normalizeJobTitle", () => {
  it("strips worded gender tags", () => {
    expect(normalizeJobTitle("Cloud DevOps Engineer (all genders)")).toBe(
      "Cloud DevOps Engineer",
    );
    expect(normalizeJobTitle("Cloud & DevOps Engineer (all gender)")).toBe(
      "Cloud & DevOps Engineer",
    );
    expect(normalizeJobTitle("Support Engineer (human)")).toBe(
      "Support Engineer",
    );
  });

  it("strips slash/pipe gender combos in any order", () => {
    for (const combo of [
      "m/w/d",
      "w/m/d",
      "d/m/w",
      "f/m/d",
      "m/f/d",
      "m/f/x",
      "d/f/m",
      "gn",
    ]) {
      expect(normalizeJobTitle(`DevOps Engineer (${combo})`)).toBe(
        "DevOps Engineer",
      );
    }
  });

  it("strips a trailing star after the tag", () => {
    expect(normalizeJobTitle("Datacenter Network Engineer (m/w/d)*")).toBe(
      "Datacenter Network Engineer",
    );
  });

  it("removes a mid-title tag and keeps the remainder", () => {
    expect(
      normalizeJobTitle("DevOps Engineer (d/m/w) – Betrieb & Entwicklung"),
    ).toBe("DevOps Engineer – Betrieb & Entwicklung");
    expect(normalizeJobTitle("Senior DevOps Engineer (gn) – Lead Role")).toBe(
      "Senior DevOps Engineer – Lead Role",
    );
  });

  it("keeps a leading non-gender parenthetical", () => {
    expect(normalizeJobTitle("(Junior) Cloud-Native Developer (f/m/d)")).toBe(
      "(Junior) Cloud-Native Developer",
    );
  });

  it("preserves non-gender, non-location parentheticals", () => {
    for (const title of [
      "DevOps Engineer (remote, full-time)",
      "Infrastructure Software Engineer (Kubernetes)",
      "Cloud DevOps Engineer (D|XK)",
      "Mid-level / Senior Platform Engineer (SRE)",
    ]) {
      expect(normalizeJobTitle(title)).toBe(title);
    }
  });

  it("moves location fragments out of the title", () => {
    expect(normalizeJobTitle("DevOps Engineer (m/w/d) in Hamburg")).toBe(
      "DevOps Engineer",
    );
    expect(normalizeJobTitle("Senior Backend Engineer in München")).toBe(
      "Senior Backend Engineer",
    );
    expect(normalizeJobTitle("Platform Engineer (Berlin)")).toBe(
      "Platform Engineer",
    );
    expect(
      normalizeJobTitle(
        "Senior Infrastructure DevOps Engineer (100% Remote Germany)",
      ),
    ).toBe("Senior Infrastructure DevOps Engineer");
    expect(normalizeJobTitle("DevOps Engineer - Berlin")).toBe(
      "DevOps Engineer",
    );
    expect(normalizeJobTitle("Cloud Engineer (Munich, Germany)")).toBe(
      "Cloud Engineer",
    );
    expect(normalizeJobTitle("Fullstack Developer remote")).toBe(
      "Fullstack Developer",
    );
  });

  it("keeps 'remote' when part of a longer phrase", () => {
    expect(normalizeJobTitle("Senior Backend Engineer - remote friendly")).toBe(
      "Senior Backend Engineer - remote friendly",
    );
  });

  it("does not mistake a domain phrase for a location", () => {
    expect(normalizeJobTitle("Data Engineer in Finance")).toBe(
      "Data Engineer in Finance",
    );
    expect(normalizeJobTitle("Software Engineer in Fintech")).toBe(
      "Software Engineer in Fintech",
    );
  });

  it("handles multiple parentheticals, stripping only the gender one", () => {
    expect(
      normalizeJobTitle("Mid-level / Senior Platform Engineer (SRE) (m/w/d)"),
    ).toBe("Mid-level / Senior Platform Engineer (SRE)");
  });

  it("does not touch internal slash role lists", () => {
    expect(
      normalizeJobTitle(
        "Site Reliability Engineer - Kubernetes / Cloud / DevOps (m/w/d)",
      ),
    ).toBe("Site Reliability Engineer - Kubernetes / Cloud / DevOps");
    expect(
      normalizeJobTitle(
        "Senior DevOps/Cloud Engineer GCP (all genders) - 100 % Remote",
      ),
    ).toBe("Senior DevOps/Cloud Engineer GCP");
  });

  it("strips a bare trailing combo without parentheses", () => {
    expect(normalizeJobTitle("Data Engineer - m/w/d")).toBe("Data Engineer");
    expect(normalizeJobTitle("Data Engineer m/f/d")).toBe("Data Engineer");
  });

  it("leaves clean titles unchanged", () => {
    expect(normalizeJobTitle("Platform Engineer")).toBe("Platform Engineer");
    expect(normalizeJobTitle("  Senior   SRE  ")).toBe("Senior SRE");
  });

  it("strips newer diversity tokens and slash-joined word combos", () => {
    expect(
      normalizeJobTitle("DevSecOps/DevOps Engineer (all identities)"),
    ).toBe("DevSecOps/DevOps Engineer");
    expect(normalizeJobTitle("Engineer (all genders / all identities)")).toBe(
      "Engineer",
    );
    expect(normalizeJobTitle("Engineer (FLINTA*)")).toBe("Engineer");
    expect(normalizeJobTitle("Ingenieur (mensch)")).toBe("Ingenieur");
  });

  it("canonicalizes seniority abbreviations", () => {
    expect(normalizeJobTitle("(Sr.) DevOps Engineer")).toBe(
      "Senior DevOps Engineer",
    );
    expect(normalizeJobTitle("Jr. Data Engineer")).toBe("Junior Data Engineer");
    expect(normalizeJobTitle("(Sr.) DevOps Engineer (m/w/d)")).toBe(
      "Senior DevOps Engineer",
    );
  });

  it("keeps real specialization and seniority (not noise)", () => {
    for (const title of [
      "DevOps Engineer Mobile",
      "DevOps & Data Architecture Intern",
      "Senior DevOps Engineer, Infrastructure",
      "DevOps Engineer - Microsoft Platform Team",
      "Senior DevOps Engineer",
    ]) {
      expect(normalizeJobTitle(title)).toBe(title);
    }
  });
});
