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
