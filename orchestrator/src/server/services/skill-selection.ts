/**
 * Post-LLM guardrails for the tailored skills section.
 *
 * The tailoring LLM SELECTS and prioritizes skills from the (full, cleaned)
 * master profile. These guardrails run on its output to guarantee correctness
 * deterministically:
 *   - anti-invention: every returned keyword must correspond to a real master
 *     skill (wording variants like "HTML" ~ "HTML5" are allowed);
 *   - dedup across the whole section;
 *   - a hard cap so the section never becomes a dump;
 *   - a floor: if the LLM returned too few (or nothing usable), backfill from
 *     the master so a CV never renders an empty/sparse skills section.
 */

import { calculateSimilarity } from "@shared/job-matching";
import type { JobBrief, ResumeProfile } from "@shared/types";
import { normalizeWhitespace } from "@shared/utils/string";

type SkillsSection = NonNullable<
  NonNullable<ResumeProfile["sections"]>["skills"]
>;
export type SkillItem = NonNullable<SkillsSection["items"]>[number];

/** A tailored skill group as returned by the LLM / rendered into the CV. */
export interface TailoredSkillGroup {
  name: string;
  keywords: string[];
}

/** Upper bound on total keywords across all groups (no dump). */
export const DEFAULT_MAX_TOTAL_KEYWORDS = 22;
/** Lower bound; below this we backfill from the master (never sparse). */
export const DEFAULT_MIN_TOTAL_KEYWORDS = 12;
/** Every master group is represented by at least this many keywords (no group nuked). */
export const DEFAULT_MIN_PER_GROUP = 1;
/** A returned keyword is considered real if it scores at least this vs a master term. */
const VALID_SIMILARITY = 70;

export interface SkillGuardrailOptions {
  maxTotal?: number;
  minTotal?: number;
  minPerGroup?: number;
}

function normalizeTerm(value: string): string {
  return normalizeWhitespace(value).toLowerCase();
}

/**
 * Flatten the job brief into a deduped set of normalized reference terms.
 * Used to hint the prompt (not for dropping).
 */
export function collectBriefTerms(
  brief: JobBrief | null | undefined,
): string[] {
  if (!brief) return [];
  const raw = [
    ...(brief.skills_and_domain_highlights ?? []),
    ...(brief.tools_mentioned ?? []),
    ...(brief.they_want ?? []),
  ];
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of raw) {
    if (typeof term !== "string") continue;
    const normalized = normalizeTerm(term);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    terms.push(normalized);
  }
  return terms;
}

function masterKeywords(items: readonly SkillItem[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (typeof item.name === "string" && item.name.trim()) out.push(item.name);
    const kws = Array.isArray(item.keywords) ? item.keywords : [];
    for (const kw of kws) {
      if (typeof kw === "string" && kw.trim()) out.push(kw);
    }
  }
  return out;
}

/** True if the keyword corresponds to a real master skill (allowing wording variants). */
function isRealSkill(keyword: string, masterTerms: string[]): boolean {
  const candidate = normalizeTerm(keyword);
  if (!candidate) return false;
  for (const term of masterTerms) {
    if (
      calculateSimilarity(candidate, normalizeTerm(term)) >= VALID_SIMILARITY
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Validate, dedup, cap and floor the LLM's selected skills against the master.
 * Returns groups ready to render. Never returns an empty list when the master
 * has skills.
 */
export function enforceSkillGuardrails(
  llmSkills: readonly TailoredSkillGroup[] | undefined | null,
  masterItems: readonly SkillItem[] | undefined | null,
  options: SkillGuardrailOptions = {},
): TailoredSkillGroup[] {
  const maxTotal = options.maxTotal ?? DEFAULT_MAX_TOTAL_KEYWORDS;
  const minTotal = options.minTotal ?? DEFAULT_MIN_TOTAL_KEYWORDS;
  const minPerGroup = options.minPerGroup ?? DEFAULT_MIN_PER_GROUP;
  const master = Array.isArray(masterItems) ? masterItems : [];
  const masterTerms = masterKeywords(master);

  const seen = new Set<string>();
  const groups: TailoredSkillGroup[] = [];
  const groupByName = new Map<string, TailoredSkillGroup>();

  const addKeyword = (groupName: string, keyword: string): boolean => {
    const key = normalizeTerm(keyword);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    let group = groupByName.get(groupName);
    if (!group) {
      group = { name: groupName, keywords: [] };
      groupByName.set(groupName, group);
      groups.push(group);
    }
    group.keywords.push(keyword);
    return true;
  };

  const totalKeywords = () =>
    groups.reduce((sum, group) => sum + group.keywords.length, 0);

  const masterGroupName = (item: SkillItem): string =>
    typeof item.name === "string" && item.name.trim() ? item.name : "Skills";

  // 1. Take the LLM's selection, in order, keeping only real (non-invented) skills.
  for (const group of llmSkills ?? []) {
    if (!group || typeof group.name !== "string") continue;
    const kws = Array.isArray(group.keywords) ? group.keywords : [];
    for (const kw of kws) {
      if (typeof kw !== "string") continue;
      if (isRealSkill(kw, masterTerms)) addKeyword(group.name, kw);
    }
  }

  // 2. Representation: every master group must appear with at least
  //    minPerGroup items — the LLM cannot silently nuke a whole competency
  //    group (e.g. dropping business/marketing on an off-domain role).
  for (const item of master) {
    const name = masterGroupName(item);
    let have = groupByName.get(name)?.keywords.length ?? 0;
    if (have >= minPerGroup) continue;
    const kws = Array.isArray(item.keywords) ? item.keywords : [];
    for (const kw of kws) {
      if (have >= minPerGroup) break;
      if (typeof kw === "string" && addKeyword(name, kw)) have++;
    }
  }

  // 3. Cap: trim lowest-priority keywords (group tails) until within maxTotal,
  //    never taking a group below minPerGroup.
  while (totalKeywords() > maxTotal) {
    const trimable = groups
      .filter((g) => g.keywords.length > minPerGroup)
      .sort((a, b) => b.keywords.length - a.keywords.length)[0];
    if (!trimable) break;
    const removed = trimable.keywords.pop();
    if (removed) seen.delete(normalizeTerm(removed));
  }

  // 4. Floor: if too few survived, backfill from the master in original order.
  if (totalKeywords() < minTotal) {
    for (const item of master) {
      if (totalKeywords() >= minTotal) break;
      const name = masterGroupName(item);
      const kws = Array.isArray(item.keywords) ? item.keywords : [];
      for (const kw of kws) {
        if (totalKeywords() >= minTotal) break;
        if (typeof kw === "string") addKeyword(name, kw);
      }
    }
  }

  return groups.filter((group) => group.keywords.length > 0);
}
