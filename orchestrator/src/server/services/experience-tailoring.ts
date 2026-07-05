/**
 * Truthfulness guardrails for per-job experience-bullet tailoring.
 *
 * The LLM may only REPHRASE a candidate's existing bullets to surface the job's
 * terminology — it must not invent claims. These deterministic checks enforce
 * that as far as free text allows:
 *   - the entry must map to a real master experience item (by id);
 *   - the tailored bullet count may not exceed the original;
 *   - every number/metric in the tailored bullets must already exist in the
 *     original bullets — otherwise we fall back to the original bullets for that
 *     entry (never worse, never a fabricated metric).
 */

export interface TailoredExperienceEntry {
  id: string;
  bullets: string[];
}

export interface MasterExperienceItem {
  id?: string;
  summary?: string;
}

/** Split an experience item's stored description/summary into plain-text bullets. */
export function extractExperienceBullets(summary: unknown): string[] {
  if (typeof summary !== "string" || !summary.trim()) return [];
  const listItems = [...summary.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map(
      (m) =>
        m[1]
          ?.replace(/<[^>]*>/g, " ")
          .replace(/\s+/g, " ")
          .trim() ?? "",
    )
    .filter(Boolean);
  if (listItems.length > 0) return listItems;
  return summary
    .replace(/<[^>]*>/g, " ")
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Numeric tokens (with optional decimals / % / k / m suffix) in a text. */
function extractNumbers(text: string): Set<string> {
  const matches = text
    .toLowerCase()
    .match(/\d+(?:[.,]\d+)?\s*(?:%|k|m|bn|b|x|\+)?/g);
  return new Set((matches ?? []).map((n) => n.replace(/\s+/g, "")));
}

/**
 * Validate the LLM's tailored experience against the master. Returns only
 * entries that map to a real item; each keeps its rephrased bullets unless a
 * fabricated number is detected, in which case it falls back to the original.
 */
export function enforceExperienceGuardrails(
  tailored: readonly TailoredExperienceEntry[] | undefined | null,
  masterItems: readonly MasterExperienceItem[] | undefined | null,
): TailoredExperienceEntry[] {
  const master = new Map<
    string,
    { originalBullets: string[]; originalNumbers: Set<string> }
  >();
  for (const item of masterItems ?? []) {
    if (typeof item.id !== "string" || !item.id) continue;
    const originalBullets = extractExperienceBullets(item.summary);
    master.set(item.id, {
      originalBullets,
      originalNumbers: extractNumbers(originalBullets.join(" ")),
    });
  }

  const result: TailoredExperienceEntry[] = [];
  for (const entry of tailored ?? []) {
    if (!entry || typeof entry.id !== "string") continue;
    const ref = master.get(entry.id);
    if (!ref) continue; // unknown id -> cannot verify -> drop

    const bullets = (Array.isArray(entry.bullets) ? entry.bullets : [])
      .filter((b): b is string => typeof b === "string" && b.trim() !== "")
      .map((b) => b.trim());
    if (bullets.length === 0) continue;

    // Never emit more bullets than the original had.
    const capped =
      ref.originalBullets.length > 0
        ? bullets.slice(0, ref.originalBullets.length)
        : bullets;

    // Every number in the tailored bullets must exist in the original.
    const numbers = extractNumbers(capped.join(" "));
    const numbersPreserved = [...numbers].every((n) =>
      ref.originalNumbers.has(n),
    );

    result.push({
      id: entry.id,
      bullets: numbersPreserved ? capped : ref.originalBullets,
    });
  }
  return result;
}
