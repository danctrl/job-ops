/**
 * Service for generating a tailored cover letter (text + PDF) for a job.
 */

import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { logger } from "@infra/logger";
import * as jobsRepo from "@server/repositories/jobs";
import { getSetting } from "@server/repositories/settings";
import { settingsRegistry } from "@shared/settings-registry";
import type {
  CoverLetterRenderer,
  CoverLetterTheme,
  ResumeProfile,
} from "@shared/types";
import type { JsonSchemaDefinition } from "./llm/types";
import { createConfiguredLlmService, resolveLlmModel } from "./modelSelection";
import {
  getWritingLanguageLabel,
  resolveWritingOutputLanguage,
} from "./output-language";
import { getTenantCoverLetterPdfPath } from "./pdf-storage";
import { getProfile } from "./profile";
import {
  getEffectivePromptTemplate,
  renderPromptTemplate,
} from "./prompt-templates";
import { renderCoverLetterPdf } from "./resume-renderer/cover-letter";
import { getWritingStyle } from "./writing-style";

export interface CoverLetterResult {
  success: boolean;
  text?: string;
  path?: string;
  error?: string;
}

/** JSON schema wrapping the plain-text cover letter body. */
const COVER_LETTER_SCHEMA: JsonSchemaDefinition = {
  name: "cover_letter",
  schema: {
    type: "object",
    properties: {
      body: {
        type: "string",
        description:
          "The cover letter body text, paragraphs separated by blank lines",
      },
    },
    required: ["body"],
    additionalProperties: false,
  },
};

function sanitizeText(text: string): string {
  return text
    .replace(/\*\*([\s\S]*?)\*\*/g, "$1") // strip markdown bold, keep content
    .replace(/^["']|["']$/g, "")
    .trim();
}

function buildContactLine(profile: ResumeProfile): string {
  const basics = profile.basics ?? {};
  const parts = [basics.email, basics.phone, basics.url].filter(
    (part): part is string => Boolean(part?.trim()),
  );
  return parts.join("  |  ");
}

function buildRecentExperience(profile: ResumeProfile): string {
  const items = profile.sections?.experience?.items ?? [];
  return items
    .slice(0, 2)
    .map((item) => {
      const header = [item.position, item.company].filter(Boolean).join(" at ");
      const summary = item.summary?.trim() ? ` — ${item.summary.trim()}` : "";
      return `- ${header}${summary}`;
    })
    .join("\n");
}

async function resolveCoverLetterRenderer(): Promise<CoverLetterRenderer> {
  const storedValue = await getSetting("coverLetterRenderer");
  return (
    settingsRegistry.coverLetterRenderer.parse(storedValue ?? undefined) ??
    settingsRegistry.coverLetterRenderer.default()
  );
}

async function resolveCoverLetterTheme(): Promise<CoverLetterTheme> {
  const storedValue = await getSetting("coverLetterTheme");
  return (
    settingsRegistry.coverLetterTheme.parse(storedValue ?? undefined) ??
    settingsRegistry.coverLetterTheme.default()
  );
}

/**
 * Generate a cover letter for a job: call the LLM for the body, render a PDF,
 * and persist the path on the job record.
 */
export async function generateCoverLetter(
  jobId: string,
): Promise<CoverLetterResult> {
  const job = await jobsRepo.getJobById(jobId);
  if (!job) {
    return { success: false, error: "Job not found" };
  }

  // Mirror the resume guard: an uploaded cover letter is user-supplied and must
  // not be silently overwritten by a regeneration.
  if (job.coverLetterSource === "uploaded") {
    return {
      success: false,
      error:
        "Uploaded cover letter can't be overwritten. Delete it first to regenerate.",
    };
  }

  const [model, profile, writingStyle] = await Promise.all([
    resolveLlmModel("tailoring"),
    getProfile(),
    getWritingStyle(),
  ]);

  const personName = profile.basics?.name?.trim() || "Applicant";
  const jobDescription = job.jobDescription?.trim() || "";
  const tailoredSummary =
    job.tailoredSummary?.trim() || profile.basics?.summary?.trim() || "";
  const recentExperience = buildRecentExperience(profile);
  const locationSuffix = job.location?.trim()
    ? ` in ${job.location.trim()}`
    : "";

  const resolvedLanguage = resolveWritingOutputLanguage({
    style: writingStyle,
    profile,
    jobDescription,
  });
  const outputLanguage = getWritingLanguageLabel(resolvedLanguage.language);

  const template = await getEffectivePromptTemplate(
    "coverLetterPromptTemplate",
  );
  const prompt = renderPromptTemplate(template, {
    personName,
    jobTitle: job.title,
    employer: job.employer,
    location: locationSuffix,
    jobDescription,
    recentExperience,
    tailoredSummary,
    outputLanguage,
    constraintsBullet: writingStyle.constraints?.trim()
      ? `- Additional constraints: ${writingStyle.constraints.trim()}`
      : "",
    avoidTermsBullet: writingStyle.doNotUse?.trim()
      ? `- Avoid these words or phrases: ${writingStyle.doNotUse.trim()}`
      : "",
  });

  const llm = await createConfiguredLlmService("tailoring");
  const result = await llm.callJson<{ body: string }>({
    model,
    messages: [{ role: "user", content: prompt }],
    jsonSchema: COVER_LETTER_SCHEMA,
    jobId,
  });

  if (!result.success) {
    const context = `provider=${llm.getProvider()} baseUrl=${llm.getBaseUrl()}`;
    const message = result.error.toLowerCase().includes("api key")
      ? `LLM API key not set, cannot generate cover letter. (${context})`
      : `${result.error} (${context})`;
    logger.warn("Cover letter generation failed", { jobId, message });
    return { success: false, error: message };
  }

  const bodyText = sanitizeText(result.data.body || "");
  const paragraphs = bodyText
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return { success: false, error: "Cover letter body was empty" };
  }

  const date = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const outputPath = getTenantCoverLetterPdfPath(jobId);
  await mkdir(dirname(outputPath), { recursive: true });

  const [renderer, theme] = await Promise.all([
    resolveCoverLetterRenderer(),
    resolveCoverLetterTheme(),
  ]);

  try {
    await renderCoverLetterPdf({
      renderer,
      theme,
      name: personName,
      contactLine: buildContactLine(profile),
      date,
      recipientLines: [job.employer, job.location ?? ""],
      salutation: "Dear Hiring Manager,",
      paragraphs,
      closing: "Sincerely,",
      outputPath,
      jobId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return {
      success: false,
      error: `Failed to render cover letter PDF: ${message}`,
    };
  }

  await jobsRepo.setJobCoverLetter({
    id: jobId,
    coverLetterPath: outputPath,
    source: "generated",
  });

  logger.info("Cover letter generated", { jobId, outputPath });
  return { success: true, text: paragraphs.join("\n\n"), path: outputPath };
}
