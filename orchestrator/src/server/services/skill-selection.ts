/**
 * Deterministic pre-filter that selects which resume skills are relevant to a
 * specific job, checked against the already-extracted job brief.
 *
 * Runs BEFORE the tailoring LLM: the model only sees the surviving skills and
 * polishes their wording/order — it does not select, invent, or drop skills.
 * This is what makes different jobs produce different skill sets, and keeps the
 * rendered count bounded.
 */

import { calculateSimilarity } from "@shared/job-matching";
import type { JobBrief, ResumeProfile } from "@shared/types";
import { normalizeWhitespace } from "@shared/utils/string";

type SkillsSection = NonNullable<
  NonNullable<ResumeProfile["sections"]>["skills"]
>;
export type SkillItem = NonNullable<SkillsSection["items"]>[number];

interface ScoredKeyword {
  kw: string;
  score: number;
}

/** calculateSimilarity is 0–100; a keyword is kept at/above this score. */
export const DEFAULT_SKILL_THRESHOLD = 80;
/** Hard cap on total surviving keywords across all categories (menge backstop). */
export const DEFAULT_MAX_TOTAL_KEYWORDS = 24;

export interface SkillSelectionOptions {
  threshold?: number;
  maxTotal?: number;
}

function normalizeTerm(value: string): string {
  return normalizeWhitespace(value).toLowerCase();
}

/**
 * Flatten the job brief into a deduped set of normalized reference terms the
 * resume skills are matched against.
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

/** Best similarity (0–100) of a candidate term against any brief term. */
function bestScore(candidate: string, briefTerms: string[]): number {
  const normalized = normalizeTerm(candidate);
  if (!normalized) return 0;
  let best = 0;
  for (const term of briefTerms) {
    const score = calculateSimilarity(normalized, term);
    if (score > best) best = score;
    if (best >= 100) break;
  }
  return best;
}

/**
 * Return a new skills-items array containing only keywords/categories relevant
 * to the job brief. Does not mutate the input.
 *
 * Fallback: when the brief carries no usable terms, the items are returned
 * unchanged so the skills section never renders empty.
 */
export function selectRelevantSkills(
  items: readonly SkillItem[] | undefined | null,
  brief: JobBrief | null | undefined,
  options: SkillSelectionOptions = {},
): SkillItem[] {
  const threshold = options.threshold ?? DEFAULT_SKILL_THRESHOLD;
  const maxTotal = options.maxTotal ?? DEFAULT_MAX_TOTAL_KEYWORDS;
  const list = Array.isArray(items) ? [...items] : [];

  const briefTerms = collectBriefTerms(brief);
  if (briefTerms.length === 0) return list;

  // Score every keyword and the category name against the brief.
  const scored = list.map((item) => {
    const rawKeywords: string[] = Array.isArray(item.keywords)
      ? item.keywords.filter(
          (kw: unknown): kw is string =>
            typeof kw === "string" && kw.trim() !== "",
        )
      : [];
    const keywords: ScoredKeyword[] = rawKeywords.map((kw) => ({
      kw,
      score: bestScore(kw, briefTerms),
    }));
    const nameScore = item.name ? bestScore(item.name, briefTerms) : 0;
    return { item, keywords, nameScore };
  });

  // Keep keywords at/above threshold; keep a category if any keyword survives
  // or the category name itself matches (covers single-skill, keyword-less items).
  let kept = scored
    .map((entry) => ({
      item: entry.item,
      keptKw: entry.keywords.filter((k) => k.score >= threshold),
      keepViaName: entry.nameScore >= threshold,
    }))
    .filter((entry) => entry.keptKw.length > 0 || entry.keepViaName);

  // Global cap: keep the highest-scoring keywords overall, then drop emptied
  // categories (name-matched categories survive regardless).
  const totalKept = kept.reduce((sum, entry) => sum + entry.keptKw.length, 0);
  if (totalKept > maxTotal) {
    const ranked = kept
      .flatMap((entry, index) =>
        entry.keptKw.map((k) => ({ index, kw: k.kw, score: k.score })),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, maxTotal);
    const allowed = new Set(ranked.map((r) => `${r.index}::${r.kw}`));
    kept = kept
      .map((entry, index) => ({
        ...entry,
        keptKw: entry.keptKw.filter((k) => allowed.has(`${index}::${k.kw}`)),
      }))
      .filter((entry) => entry.keptKw.length > 0 || entry.keepViaName);
  }

  return kept.map((entry) => ({
    ...entry.item,
    keywords: entry.keptKw.map((k) => k.kw),
  }));
}
