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

// Parenthetical seniority is a German-posting artifact:
// "(Junior) Product Manager", "(Associate) Product Manager". The word carries
// real seniority meaning; only the wrapping parens are noise. Unwrap the word
// (preserving its casing) so it reads as a normal title. Specialization
// parentheticals like "(AI)"/"(Kubernetes)" are never matched — only the
// seniority allowlist is unwrapped.
const PAREN_SENIORITY_RE =
  /\(\s*(junior|senior|associate|lead|principal|staff|trainee|intern|working\s+student|werkstudent(?:in)?|praktikant(?:in)?)\s*\)/gi;

function unwrapParentheticalSeniority(title: string): string {
  return title.replace(PAREN_SENIORITY_RE, "$1");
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
// Curated location tokens that belong in the location field, not the title.
// An allowlist (not "any capitalized word after 'in'") so domain phrases like
// "in Finance" or "in Fintech" are never mistaken for a place.
const TITLE_CITIES = [
  "frankfurt am main",
  "berlin",
  "hamburg",
  "münchen",
  "munich",
  "köln",
  "cologne",
  "frankfurt",
  "stuttgart",
  "düsseldorf",
  "dusseldorf",
  "dortmund",
  "essen",
  "leipzig",
  "dresden",
  "hannover",
  "hanover",
  "nürnberg",
  "nuremberg",
  "bremen",
  "duisburg",
  "bochum",
  "wuppertal",
  "bonn",
  "münster",
  "karlsruhe",
  "mannheim",
  "augsburg",
  "wiesbaden",
  "braunschweig",
  "kiel",
  "aachen",
  "magdeburg",
  "freiburg",
  "mainz",
  "lübeck",
  "erfurt",
  "rostock",
  "kassel",
  "potsdam",
  "heidelberg",
  "darmstadt",
  "regensburg",
  "ingolstadt",
  "ulm",
  "göttingen",
  "wien",
  "vienna",
  "graz",
  "linz",
  "salzburg",
  "innsbruck",
  "zürich",
  "zurich",
  "genf",
  "geneva",
  "basel",
  "bern",
  "amsterdam",
  "london",
  "paris",
  "madrid",
  "barcelona",
  "dublin",
];
const CITY_SET = new Set(TITLE_CITIES);
const WORKPLACE_WORDS = new Set([
  "remote",
  "hybrid",
  "onsite",
  "on-site",
  "on site",
  "vor ort",
  "home office",
  "homeoffice",
]);
// Longest-first so multi-word cities win in the alternation.
const CITY_ALT = TITLE_CITIES.slice()
  .sort((a, b) => b.length - a.length)
  .join("|");
const COUNTRY_TAIL = "(?:\\s*[,/|]\\s*(?:germany|deutschland|europe|eu))?";
// Trailing " in <City>" and trailing separator " - <City>|Remote" fragments.
const IN_CITY_RE = new RegExp(
  `\\s+in\\s+(?:${CITY_ALT})${COUNTRY_TAIL}\\s*$`,
  "i",
);
const SEP_LOCATION_RE = new RegExp(
  `\\s*[-–—|]\\s*(?:\\d+\\s*%\\s*)?(?:${CITY_ALT}|remote|hybrid|on[\\s-]?site|vor\\s+ort)${COUNTRY_TAIL}\\s*$`,
  "i",
);
// A lone trailing workplace word (no separator), e.g. "Developer remote".
// Restricted to workplace words — never bare city names, which are too easily
// ordinary words (e.g. "Essen").
const BARE_WORKPLACE_RE = new RegExp(
  `\\s+(?:remote|hybrid|on[\\s-]?site|vor\\s+ort)${COUNTRY_TAIL}\\s*$`,
  "i",
);

// Contract-type noise (DE + EN). German postings pin this to the title far more
// than English ones ("… – in Festanstellung (Voll- oder Teilzeit möglich)").
// Phrases used both for parenthetical purity checks and trailing-tail removal.
const CONTRACT_PHRASES = [
  "voll- oder teilzeit",
  "voll-/teilzeit",
  "vollzeit oder teilzeit",
  "vollzeit/teilzeit",
  "voll oder teilzeit",
  "in festanstellung",
  "festanstellung",
  "unbefristet",
  "befristet",
  "vollzeit",
  "teilzeit",
  "full-time",
  "full time",
  "part-time",
  "part time",
  "permanent",
  "temporary",
];
// Connective/qualifier words that carry no title meaning next to contract noise.
const CONTRACT_FILLER = new Set([
  "möglich",
  "oder",
  "und",
  "bzw",
  "ggf",
  "optional",
  "wahlweise",
  "gerne",
  "auch",
  "in",
  "je",
  "nach",
  "and",
  "or",
  "possible",
]);
const CONTRACT_ALT =
  "in\\s+festanstellung|festanstellung|voll-?\\s*(?:oder|/)\\s*teilzeit|vollzeit|teilzeit|unbefristet|befristet|full[\\s-]?time|part[\\s-]?time|permanent|temporary";
// Trailing "<separator> …contract…" and a lone trailing contract word.
const SEP_CONTRACT_RE = new RegExp(
  `\\s*[-–—|]\\s*(?:${CONTRACT_ALT})\\s*$`,
  "i",
);
const BARE_CONTRACT_RE = new RegExp(`\\s+(?:${CONTRACT_ALT})\\s*$`, "i");

// True when a parenthetical is purely contract/work-mode noise, e.g.
// "(Vollzeit)", "(Voll- oder Teilzeit möglich)", "(remote, full-time)".
function isContractTag(inner: string): boolean {
  let s = inner.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return false;
  for (const phrase of CONTRACT_PHRASES) s = s.split(phrase).join(" ");
  for (const word of WORKPLACE_WORDS) s = s.split(word).join(" ");
  const leftover = s
    .split(/[^\p{L}]+/u)
    .filter((token) => token && !CONTRACT_FILLER.has(token));
  return leftover.length === 0;
}

// True when a parenthetical's whole content is a place/workplace, e.g.
// "(Berlin)", "(Munich, Germany)", "(Remote)", "(100% Remote Germany)".
// Mixed content like "(remote, full-time)" is not a pure location -> kept.
function isLocationTag(inner: string): boolean {
  let s = inner.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return false;
  s = s.replace(/^\d+\s*%\s*/, "");
  s = s.replace(/[\s,|/]+(?:germany|deutschland|europe|eu)$/, "").trim();
  return CITY_SET.has(s) || WORKPLACE_WORDS.has(s);
}

// Concrete tools/platforms belong in the Tools field (captured by the LLM
// brief from the description), not the title. Titles like
// "Product Owner CRM (HubSpot)" or "Infrastructure Engineer (Kubernetes)"
// pin a single product in parentheses — strip it. Curated allowlist so
// domain/qualifier parentheticals like "(AI)" or "(Healthcare)" survive.
const TOOL_SET = new Set([
  "hubspot",
  "salesforce",
  "sap",
  "jira",
  "confluence",
  "servicenow",
  "zendesk",
  "workday",
  "netsuite",
  "dynamics",
  "dynamics 365",
  "sharepoint",
  "kubernetes",
  "k8s",
  "docker",
  "terraform",
  "ansible",
  "aws",
  "azure",
  "gcp",
  "google cloud",
  "snowflake",
  "databricks",
  "kafka",
  "airflow",
  "tableau",
  "power bi",
  "powerbi",
  "looker",
  "jenkins",
  "gitlab",
  "github",
  "figma",
  "shopify",
  "magento",
  "wordpress",
  "typo3",
  "contentful",
  "marketo",
  "pardot",
  "react",
  "angular",
  "vue",
  "node.js",
  "nodejs",
  "python",
  "java",
  "sql",
]);

// True when a parenthetical is purely one or more known tools, e.g.
// "(HubSpot)", "(Kubernetes)", "(AWS/Azure)". Combos must be all-tools so a
// mixed tag like "(Mobile Apps/AI)" is kept.
function isToolTag(inner: string): boolean {
  const s = inner.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return false;
  const parts = s
    .split(/\s*[/,|&+]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 && parts.every((part) => TOOL_SET.has(part));
}

export function normalizeJobTitle(value: string): string {
  const original = normalizeWhitespace(value);
  if (!original) return original;

  let result = original.replace(
    /\s*[([]\s*([^()[\]]*?)\s*[)\]]\s*\*?/g,
    (match, inner: string) =>
      isGenderTag(inner) ||
      isLocationTag(inner) ||
      isContractTag(inner) ||
      isToolTag(inner)
        ? " "
        : match,
  );
  result = result.replace(BARE_TRAILING_GENDER, "");
  result = result.replace(IN_CITY_RE, "");
  result = result.replace(SEP_LOCATION_RE, "");
  result = result.replace(BARE_WORKPLACE_RE, "");
  result = result.replace(SEP_CONTRACT_RE, "");
  result = result.replace(BARE_CONTRACT_RE, "");
  result = canonicalizeSeniority(result);
  result = unwrapParentheticalSeniority(result);
  result = result
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([),.\]])/g, "$1")
    .replace(/^[\s\-–—|,/]+|[\s\-–—|,/]+$/g, "")
    .trim();

  return result || original;
}

/**
 * Clean an employer name for storage/display. Strips scraping artifacts that
 * leak from source pages while preserving the real name and legal form
 * (GmbH, SE, AG). Applied once at persistence, so search and manual imports
 * share the same cleanup.
 *
 * - startupjobs prefixes every company with German "bei " (= "at"):
 *   "bei HUM Systems GmbH"   -> "HUM Systems GmbH"
 * - careers-page wrappers:
 *   "Careers at Marriott"    -> "Marriott"
 *   "Jobs at Acme"           -> "Acme"
 * - "legal entity // brand" joins (startupjobs), keep the brand — it is the
 *   recognizable name and matches how the same company appears elsewhere:
 *   "DRTJ Organic Cosmetics GmbH // UND GRETEL" -> "UND GRETEL"
 */
export function normalizeEmployer(value: string): string {
  const original = normalizeWhitespace(value);
  if (!original) return original;
  let s = original;
  s = s.replace(/^bei\s+/i, "");
  s = s.replace(/^(?:careers?|jobs)\s+at\s+/i, "");
  const parts = s.split(/\s*\/\/\s*/);
  if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
    s = parts[1];
  }
  return normalizeWhitespace(s) || original;
}
