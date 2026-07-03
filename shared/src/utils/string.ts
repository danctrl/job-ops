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
const SLASH_GENDER = new RegExp(
  `^${GENDER_PART}(?:\\s*[/|]\\s*${GENDER_PART})+$`,
  "i",
);
// Standalone worded tokens.
const WORD_GENDER =
  /^(?:all\s+genders?|any\s+genders?|gender[\s-]*neutral|geschlechtsneutral|alle\s+geschlechter|divers|diverse|gn|human)$/i;
// A gender combo trailing the title after an optional separator, for sources
// that omit the parentheses (e.g. "Data Engineer - m/w/d"). Kept strict (>=2
// parts) so internal role lists like "AWS / GCP" or a trailing single letter
// are never touched.
const BARE_TRAILING_GENDER = new RegExp(
  `\\s*[-–—|,/]?\\s*${GENDER_PART}(?:\\s*[/|]\\s*${GENDER_PART}){1,4}\\s*\\*?$`,
  "i",
);

function isGenderTag(inner: string): boolean {
  const cleaned = inner.trim();
  return SLASH_GENDER.test(cleaned) || WORD_GENDER.test(cleaned);
}

/**
 * Remove gender/diversity qualifiers from a job title while preserving every
 * other parenthetical (e.g. "(Senior)", "(Remote)", "(Kubernetes)", "(SRE)").
 *
 * Only bracketed/parenthesized groups whose content matches a known
 * gender/diversity token are stripped — a blanket "remove all parentheses"
 * would delete meaningful qualifiers. A conservative trailing bare combo
 * (after a separator) is also removed for sources that omit the parentheses.
 *
 * "Cloud DevOps Engineer (all genders)"     -> "Cloud DevOps Engineer"
 * "(Junior) Cloud Developer (f/m/d)"        -> "(Junior) Cloud Developer"
 * "DevOps Engineer (m/w/d) in Hamburg"      -> "DevOps Engineer in Hamburg"
 * "Datacenter Network Engineer (m/w/d)*"    -> "Datacenter Network Engineer"
 * "Infrastructure Engineer (Kubernetes)"    -> unchanged
 */
export function normalizeJobTitle(value: string): string {
  const original = normalizeWhitespace(value);
  if (!original) return original;

  let result = original.replace(
    /\s*[([]\s*([^()[\]]*?)\s*[)\]]\s*\*?/g,
    (match, inner: string) => (isGenderTag(inner) ? " " : match),
  );
  result = result.replace(BARE_TRAILING_GENDER, "");
  result = result
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([),.\]])/g, "$1")
    .replace(/^[\s\-–—|,/]+|[\s\-–—|,/]+$/g, "")
    .trim();

  return result || original;
}
