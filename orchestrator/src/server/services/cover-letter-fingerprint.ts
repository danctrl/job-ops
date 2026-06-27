/**
 * Cover letter PDF freshness fingerprinting.
 *
 * Mirrors pdf-fingerprint.ts for the resume: a generated cover letter PDF is
 * "current" only while a fingerprint of the inputs that feed the render still
 * matches the one stored when it was last built. Editing the recipient,
 * salutation, body, etc. (or switching renderer/theme/profile identity) changes
 * the fingerprint, so the PDF correctly flips to "stale" until re-rendered.
 */

import { createHash } from "node:crypto";
import { getSetting } from "@server/repositories/settings";
import { settingsRegistry } from "@shared/settings-registry";
import type {
  CoverLetterRenderer,
  CoverLetterTheme,
  Job,
  JobPdfFreshness,
  ResumeProfile,
} from "@shared/types";
import { getProfile } from "./profile";

const COVER_LETTER_FINGERPRINT_VERSION = "v1";

type CoverLetterFingerprintInput = Pick<
  Job,
  "coverLetterDetails" | "employer" | "location"
>;

type CoverLetterFreshnessInput = CoverLetterFingerprintInput &
  Pick<Job, "coverLetterPath" | "coverLetterSource" | "coverLetterFingerprint">;

export interface CoverLetterFingerprintContext {
  version: string;
  renderer: CoverLetterRenderer;
  theme: CoverLetterTheme;
  // Header identity that the render pulls from the profile (name + contact line).
  identity: {
    name: string | null;
    email: string | null;
    phone: string | null;
    url: string | null;
  };
}

/** Build a fingerprint context from already-resolved parts (no IO). */
export function buildCoverLetterFingerprintContext(
  profile: ResumeProfile,
  renderer: CoverLetterRenderer,
  theme: CoverLetterTheme,
): CoverLetterFingerprintContext {
  const basics = profile.basics ?? {};
  return {
    version: COVER_LETTER_FINGERPRINT_VERSION,
    renderer,
    theme,
    identity: {
      name: basics.name?.trim() || null,
      email: basics.email?.trim() || null,
      phone: basics.phone?.trim() || null,
      url: basics.url?.trim() || null,
    },
  };
}

export async function resolveCoverLetterFingerprintContext(): Promise<CoverLetterFingerprintContext> {
  const [rawRenderer, rawTheme, profile] = await Promise.all([
    getSetting("coverLetterRenderer"),
    getSetting("coverLetterTheme"),
    getProfile(),
  ]);

  const renderer =
    settingsRegistry.coverLetterRenderer.parse(rawRenderer ?? undefined) ??
    settingsRegistry.coverLetterRenderer.default();
  const theme =
    settingsRegistry.coverLetterTheme.parse(rawTheme ?? undefined) ??
    settingsRegistry.coverLetterTheme.default();

  return buildCoverLetterFingerprintContext(profile, renderer, theme);
}

export function createCoverLetterFingerprint(
  job: CoverLetterFingerprintInput,
  context: CoverLetterFingerprintContext,
): string {
  const details = job.coverLetterDetails ?? null;
  const payload = {
    version: context.version,
    renderer: context.renderer,
    theme: context.theme,
    identity: context.identity,
    employer: job.employer ?? null,
    location: job.location ?? null,
    details: details
      ? {
          body: details.body ?? null,
          contactPerson: details.contactPerson ?? null,
          companyName: details.companyName ?? null,
          addressLines: details.addressLines ?? null,
          salutation: details.salutation ?? null,
          closing: details.closing ?? null,
        }
      : null,
  };

  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function getCoverLetterFreshness(
  job: CoverLetterFreshnessInput,
  context: CoverLetterFingerprintContext,
): JobPdfFreshness {
  if (!job.coverLetterPath) return "missing";
  if (job.coverLetterSource === "uploaded") return "uploaded";

  const nextFingerprint = createCoverLetterFingerprint(job, context);
  return job.coverLetterFingerprint === nextFingerprint ? "current" : "stale";
}

export function applyCoverLetterFreshness<T extends CoverLetterFreshnessInput>(
  job: T,
  context: CoverLetterFingerprintContext,
): T & { coverLetterFreshness: JobPdfFreshness } {
  return {
    ...job,
    coverLetterFreshness: getCoverLetterFreshness(job, context),
  };
}

export function applyCoverLettersFreshness<T extends CoverLetterFreshnessInput>(
  jobs: T[],
  context: CoverLetterFingerprintContext,
): Array<T & { coverLetterFreshness: JobPdfFreshness }> {
  return jobs.map((job) => applyCoverLetterFreshness(job, context));
}
