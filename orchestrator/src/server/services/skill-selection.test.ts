import type { JobBrief } from "@shared/types";
import { describe, expect, it } from "vitest";
import {
  collectBriefTerms,
  type SkillItem,
  selectRelevantSkills,
} from "./skill-selection";

function makeBrief(overrides: Partial<JobBrief> = {}): JobBrief {
  return {
    role_summary: "",
    skills_and_domain_highlights: [],
    tools_mentioned: [],
    they_want: [],
    company_offers: [],
    missing_or_unclear: [],
    ...overrides,
  };
}

function makeItem(
  name: string,
  keywords: string[],
  overrides: Partial<SkillItem> = {},
): SkillItem {
  return {
    id: name.toLowerCase().replace(/\s+/g, "-"),
    name,
    description: "",
    level: 3,
    keywords,
    visible: true,
    ...overrides,
  };
}

describe("collectBriefTerms", () => {
  it("merges, normalizes and dedupes the three brief lists", () => {
    const brief = makeBrief({
      skills_and_domain_highlights: ["Kubernetes", "  CI/CD "],
      tools_mentioned: ["kubernetes", "Terraform"],
      they_want: ["CI/CD"],
    });
    expect(collectBriefTerms(brief)).toEqual([
      "kubernetes",
      "ci/cd",
      "terraform",
    ]);
  });

  it("returns [] for null brief", () => {
    expect(collectBriefTerms(null)).toEqual([]);
  });
});

describe("selectRelevantSkills", () => {
  it("keeps keywords present in the brief and drops the rest", () => {
    const items = [
      makeItem("Backend", ["Kubernetes", "Photoshop", "Terraform"]),
    ];
    const brief = makeBrief({
      skills_and_domain_highlights: ["Kubernetes", "Terraform"],
    });
    const result = selectRelevantSkills(items, brief);
    expect(result).toHaveLength(1);
    expect(result[0].keywords).toEqual(["Kubernetes", "Terraform"]);
  });

  it("matches case-insensitively", () => {
    const items = [makeItem("Cloud", ["kubernetes"])];
    const brief = makeBrief({ tools_mentioned: ["Kubernetes"] });
    expect(selectRelevantSkills(items, brief)[0].keywords).toEqual([
      "kubernetes",
    ]);
  });

  it("drops a category once all its keywords are irrelevant", () => {
    const items = [
      makeItem("Design", ["Photoshop", "Figma"]),
      makeItem("Ops", ["Docker"]),
    ];
    const brief = makeBrief({ tools_mentioned: ["Docker"] });
    const result = selectRelevantSkills(items, brief);
    expect(result.map((i) => i.name)).toEqual(["Ops"]);
  });

  it("keeps a keyword-less category when the category name matches", () => {
    const items = [makeItem("Kubernetes", [])];
    const brief = makeBrief({ skills_and_domain_highlights: ["Kubernetes"] });
    const result = selectRelevantSkills(items, brief);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Kubernetes");
    expect(result[0].keywords).toEqual([]);
  });

  it("enforces the global keyword cap by score", () => {
    const items = [
      makeItem("A", ["Docker", "Kubernetes", "Terraform", "Ansible"]),
    ];
    const brief = makeBrief({
      skills_and_domain_highlights: [
        "Docker",
        "Kubernetes",
        "Terraform",
        "Ansible",
      ],
    });
    const result = selectRelevantSkills(items, brief, { maxTotal: 2 });
    const total = result.reduce((n, i) => n + i.keywords.length, 0);
    expect(total).toBe(2);
  });

  it("passes items through unchanged when the brief has no terms", () => {
    const items = [makeItem("Anything", ["Whatever", "Random"])];
    expect(selectRelevantSkills(items, makeBrief())).toEqual(items);
    expect(selectRelevantSkills(items, null)).toEqual(items);
  });

  it("does not mutate the input items", () => {
    const items = [makeItem("Ops", ["Docker", "Photoshop"])];
    const snapshot = JSON.parse(JSON.stringify(items));
    selectRelevantSkills(items, makeBrief({ tools_mentioned: ["Docker"] }));
    expect(items).toEqual(snapshot);
  });
});
