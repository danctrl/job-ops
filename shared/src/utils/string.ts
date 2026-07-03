export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function stripHtmlTags(value: string): string {
  return normalizeWhitespace(value.replace(/<[^>]*>/g, " "));
}

/**
 * Collapse consecutive duplicate comma-separated components in a location
 * string (case-insensitive) and normalize whitespace. Fixes city-state
 * duplication emitted by sources like LinkedIn, e.g.
 * "Berlin, Berlin, Germany" -> "Berlin, Germany".
 *
 * Only *adjacent* duplicates are collapsed, so distinct components that happen
 * to repeat later are preserved.
 */
export function normalizeLocation(value: string): string {
  const parts = normalizeWhitespace(value)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const deduped: string[] = [];
  for (const part of parts) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev.toLowerCase() !== part.toLowerCase()) {
      deduped.push(part);
    }
  }
  return deduped.join(", ");
}

// Matches an HTML tag (e.g. <p>, </div>, <br/>) or a named/numeric entity.
// Intentionally strict on tags (name must be followed by whitespace or ">") so
// Markdown autolinks like <https://example.com> are not treated as HTML.
const HTML_MARKER =
  /<\/?[a-z][a-z0-9]*(?:\s[^>]*)?>|&(?:nbsp|amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/i;

/**
 * Convert HTML to readable plain text while preserving paragraph and line
 * breaks. When the value contains no HTML markers it is treated as
 * Markdown/plain text and only has its whitespace normalized, so clean inputs
 * pass through untouched.
 */
export function htmlToText(value: string): string {
  const normalizedBreaks = value.replace(/\r\n?/g, "\n");
  if (!HTML_MARKER.test(normalizedBreaks)) {
    return normalizedBreaks
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  return (
    normalizedBreaks
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(
        /<\/\s*(?:p|div|li|h[1-6]|ul|ol|tr|table|section|article)\s*>/gi,
        "\n",
      )
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&apos;/gi, "'")
      // Decode &amp; last so sequences like "&amp;lt;" do not double-decode.
      .replace(/&amp;/gi, "&")
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

// A single gender/diversity token part, e.g. the "m", "w", "d" in "m/w/d".
const GENDER_PART = "(?:m|w|f|d|x|i|g|n|gn|div|divers|diverse)";
// Slash/pipe-separated combos: "m/w/d", "w/m/d", "d/f/m", "m/f/x", "m/w/gn".
// Worded gender/diversity tokens (multi-character), e.g. "all genders",
// "all identities", "FLINTA*", "mensch". These strip as a standalone tag.
const GENDER_WORD =
  "all\\s+genders?|any\\s+genders?|all\\s+identities|any\\s+identit(?:y|ies)|gender[\\s-]*neutral|gender\\s+diverse|geschlechtsneutral|alle\\s+geschlechter|divers|diverse|gn|human|mensch(?:en)?|male|female|non[\\s-]?binary|flinta\\*?|finta\\*?|flint\\*?";
// One part of a slash/pipe combo: a worded token OR a bare gender letter.
const GENDER_COMBO_PART = new RegExp(
  `^(?:${GENDER_WORD}|m|w|f|d|x|i|g|n|div)$`,
  "i",
);
// A standalone tag must be a worded token, never a bare single letter, so
// "(m)"/"(x)" survive while "(gn)"/"(human)"/"(all identities)" are stripped.
const GENDER_STANDALONE = new RegExp(`^(?:${GENDER_WORD})$`, "i");
// A gender combo trailing the title after an optional separator, for sources
// that omit the parentheses (e.g. "Data Engineer - m/w/d"). Kept strict (>=2
// parts) so internal role lists like "AWS / GCP" or a trailing single letter
// are never touched.
const BARE_TRAILING_GENDER = new RegExp(
  `\\s*[-–—|,/]?\\s*${GENDER_PART}(?:\\s*[/|]\\s*${GENDER_PART}){1,4}\\s*\\*?$`,
  "i",
);

function isGenderTag(inner: string): boolean {
  const cleaned = inner.trim().replace(/\*+$/, "").trim();
  if (!cleaned) return false;
  const parts = cleaned
    .split(/\s*[/|]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 1) return GENDER_STANDALONE.test(parts[0]);
  return parts.every((part) => GENDER_COMBO_PART.test(part));
}

// Canonicalize seniority abbreviations: "(Sr.)"/"Sr." -> "Senior", "Jr." ->
// "Junior". Only whole-token forms (parenthesized or with a trailing period)
// so we never touch letters inside a word.
function canonicalizeSeniority(title: string): string {
  return title
    .replace(/\(\s*sr\.?\s*\)/gi, "Senior")
    .replace(/\(\s*jr\.?\s*\)/gi, "Junior")
    .replace(/\bsr\.(?=\s|$)/gi, "Senior")
    .replace(/\bjr\.(?=\s|$)/gi, "Junior");
}

/**
 * Clean a job title: remove gender/diversity qualifiers and canonicalize
 * seniority abbreviations, while preserving every meaningful part
 * (specialization, team, seniority words, role combos).
 *
 * Gender/diversity tags are matched against an allowlist — a blanket "remove
 * all parentheses" would delete real qualifiers like "(Remote)", "(SRE)",
 * "(Senior)". A conservative trailing bare combo (after a separator) is also
 * removed for sources that omit the parentheses.
 *
 * "Cloud DevOps Engineer (all genders)"      -> "Cloud DevOps Engineer"
 * "DevSecOps/DevOps Engineer (all identities)" -> "DevSecOps/DevOps Engineer"
 * "(Sr.) DevOps Engineer"                     -> "Senior DevOps Engineer"
 * "DevOps Engineer (m/w/d) in Hamburg"        -> "DevOps Engineer in Hamburg"
 * "Infrastructure Engineer (Kubernetes)"      -> unchanged
 * "DevOps Engineer Mobile"                    -> unchanged (real specialization)
 */
export function normalizeJobTitle(value: string): string {
  const original = normalizeWhitespace(value);
  if (!original) return original;

  let result = original.replace(
    /\s*[([]\s*([^()[\]]*?)\s*[)\]]\s*\*?/g,
    (match, inner: string) => (isGenderTag(inner) ? " " : match),
  );
  result = result.replace(BARE_TRAILING_GENDER, "");
  result = canonicalizeSeniority(result);
  result = result
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([),.\]])/g, "$1")
    .replace(/^[\s\-–—|,/]+|[\s\-–—|,/]+$/g, "")
    .trim();

  return result || original;
}
