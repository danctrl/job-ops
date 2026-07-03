/**
 * Derive a canonical role family from a job title using a curated keyword list.
 *
 * Deterministic (no LLM/token cost) and intentionally conservative: it maps a
 * title to one of a fixed set of families for grouping/filtering, and returns
 * null when nothing matches confidently rather than guessing.
 *
 * Patterns are ordered most-specific first; the first match wins. "Software
 * Engineer" is the broad catch-all and must stay last.
 */
const ROLE_FAMILIES: ReadonlyArray<readonly [string, RegExp]> = [
  ["Site Reliability Engineer", /site reliability|\bsre\b/i],
  ["DevSecOps Engineer", /\bdev[\s-]?sec[\s-]?ops\b/i],
  ["DevOps Engineer", /\bdev[\s-]?ops\b/i],
  ["Platform Engineer", /\bplatform engineer/i],
  ["Cloud Engineer", /\bcloud (?:engineer|architect|operations|native|infra)/i],
  ["Machine Learning Engineer", /machine learning|\bml ?ops\b|\bml engineer/i],
  ["Data Engineer", /\bdata engineer|\bdata platform/i],
  [
    "Security Engineer",
    /security engineer|information security|cyber ?security/i,
  ],
  ["Infrastructure Engineer", /infrastructure/i],
  ["Backend Engineer", /\bback[\s-]?end\b/i],
  ["Frontend Engineer", /\bfront[\s-]?end\b/i],
  ["Full Stack Engineer", /\bfull[\s-]?stack\b/i],
  ["Network Engineer", /\bnetwork engineer/i],
  ["Systems Engineer", /\bsystems? engineer/i],
  ["QA Engineer", /\b(?:qa|quality assurance|test) engineer|\bsdet\b/i],
  ["Solutions Architect", /\bsolutions? architect/i],
  [
    "Software Architect",
    /\b(?:software|application|systems?) architect|\barchitect\b/i,
  ],
  ["Engineering Manager", /engineering manager|head of engineering/i],
  ["Tech Lead", /tech(?:nical)? lead|team lead/i],
  [
    "Software Engineer",
    /software (?:engineer|developer)|web ?developer|webentwickler|entwickler|\bdeveloper\b|\bengineer\b/i,
  ],
];

/** The known canonical families, exposed for LLM prompts / UI hints. */
export const KNOWN_ROLE_FAMILIES: readonly string[] = ROLE_FAMILIES.map(
  ([family]) => family,
);

export function deriveRoleFamily(
  title: string | null | undefined,
): string | null {
  if (!title) return null;
  const normalized = title.trim();
  if (!normalized) return null;
  for (const [family, pattern] of ROLE_FAMILIES) {
    if (pattern.test(normalized)) return family;
  }
  return null;
}
