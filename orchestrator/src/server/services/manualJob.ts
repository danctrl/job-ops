/**
 * Service for inferring job details from a pasted job description.
 */

import { logger } from "@infra/logger";
import type { ManualJobDraft } from "@shared/types";
import type { JsonSchemaDefinition } from "./llm/types";
import { createConfiguredLlmService, resolveLlmModel } from "./modelSelection";

export interface ManualJobInferenceResult {
  job: ManualJobDraft;
  warning?: string | null;
}

/** Raw response type from the API (all fields are strings) */
interface ManualJobApiResponse {
  title: string;
  employer: string;
  location: string;
  salary: string;
  deadline: string;
  jobUrl: string;
  applicationLink: string;
  jobType: string;
  jobLevel: string;
  jobFunction: string;
  disciplines: string;
  degreeRequired: string;
  starting: string;
  jobDescription: string;
}

/** JSON schema for manual job extraction response */
const MANUAL_JOB_SCHEMA: JsonSchemaDefinition = {
  name: "manual_job_details",
  schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "Job title" },
      employer: { type: "string", description: "Company/employer name" },
      location: { type: "string", description: "Job location" },
      salary: { type: "string", description: "Salary information" },
      deadline: { type: "string", description: "Application deadline" },
      jobUrl: { type: "string", description: "URL of the job listing" },
      applicationLink: {
        type: "string",
        description: "Direct application URL",
      },
      jobType: {
        type: "string",
        description: "Employment type (full-time, part-time, etc.)",
      },
      jobLevel: {
        type: "string",
        description: "Seniority level (entry, mid, senior, etc.)",
      },
      jobFunction: { type: "string", description: "Job function/category" },
      disciplines: {
        type: "string",
        description: "Required disciplines or fields",
      },
      degreeRequired: {
        type: "string",
        description: "Required degree or education",
      },
      starting: { type: "string", description: "Start date information" },
      jobDescription: {
        type: "string",
        description:
          "Clean text job description with responsibilities and requirements",
      },
    },
    required: [
      "title",
      "employer",
      "location",
      "salary",
      "deadline",
      "jobUrl",
      "applicationLink",
      "jobType",
      "jobLevel",
      "jobFunction",
      "disciplines",
      "degreeRequired",
      "starting",
      "jobDescription",
    ],
    additionalProperties: false,
  },
};

// Contract-status / work-mode terms that pollute pasted titles (DE + EN).
// Compound phrases first so they are removed before their constituent parts.
// Deliberately excludes role-defining words (Werkstudent, Praktikum, …) — those
// are often the actual title, not noise.
const TITLE_NOISE_TERMS = [
  "voll- oder teilzeit",
  "voll-/teilzeit",
  "voll oder teilzeit",
  "vollzeit oder teilzeit",
  "vollzeit/teilzeit",
  "in festanstellung",
  "festanstellung",
  "unbefristet",
  "befristet",
  "vollzeit",
  "teilzeit",
  "vor ort",
  "homeoffice",
  "home office",
  "remote",
  "hybrid",
  "on-site",
  "onsite",
  "full-time",
  "full time",
  "part-time",
  "part time",
  "permanent",
  "temporary",
  "internship",
  "working student",
];

// Connective / qualifier words that carry no title meaning on their own.
const TITLE_FILLER_TERMS = new Set([
  "möglich",
  "oder",
  "und",
  "bzw",
  "ggf",
  "optional",
  "wahlweise",
  "sowie",
  "je",
  "nach",
  "bis",
  "zu",
  "auch",
  "gerne",
  "ab",
  "sofort",
  "in",
  "and",
  "or",
  "possible",
]);

// en/em dash, pipe, middot — plus a space-padded hyphen (so "Full-time" and
// "on-site" keep their in-word hyphens while "Engineer - Remote" still splits).
const TITLE_SEPARATORS = /\s+[–—|·-]\s+|[–—|·]/;

// Gender markers in any script: (m/w/d), (w/m/d), (m/f/x), (all genders), (gn), (d).
const GENDER_MARKER =
  /\(\s*(?:[mwfdxi](?:\s*[/·–—-]\s*[mwfdxi])+|all\s+genders?|divers|gn|d)\s*\)/gi;

/** True when a fragment is nothing but contract/work-mode noise + filler. */
function isNoiseFragment(fragment: string): boolean {
  let residue = fragment.toLowerCase();
  if (!residue.trim()) return false;
  for (const term of TITLE_NOISE_TERMS) {
    residue = residue.split(term).join(" ");
  }
  const leftover = residue
    .split(/[^\p{L}]+/u)
    .filter((word) => word && !TITLE_FILLER_TERMS.has(word));
  return leftover.length === 0;
}

/**
 * Strip contract-type, work-mode, and gender noise from a pasted job title so
 * the header shows only the role. Deterministic and language-agnostic (DE + EN)
 * because prompt-only cleaning is unreliable — especially for German postings
 * ("… – in Festanstellung (Voll- oder Teilzeit möglich)").
 */
export function cleanJobTitle(raw: string): string {
  let title = raw.normalize("NFC").replace(GENDER_MARKER, " ");

  // Drop parenthetical/bracket groups that are purely noise (keep e.g. "(Data)").
  title = title.replace(/[([{]([^)\]}]*)[)\]}]/g, (match, inner: string) =>
    isNoiseFragment(inner) ? " " : match,
  );

  // Drop a trailing "<separator> …noise…" tail (e.g. "– in Festanstellung").
  const parts = title.split(TITLE_SEPARATORS);
  if (parts.length > 1 && isNoiseFragment(parts[parts.length - 1])) {
    title = parts.slice(0, -1).join(" ");
  }

  return title
    .replace(/\s{2,}/g, " ")
    .replace(/[\s–—|·:,/-]+$/g, "")
    .replace(/^[\s–—|·:,]+/g, "")
    .trim();
}

export async function inferManualJobDetails(
  jobDescription: string,
): Promise<ManualJobInferenceResult> {
  const model = await resolveLlmModel();
  const prompt = buildInferencePrompt(jobDescription);

  const llm = await createConfiguredLlmService();
  const result = await llm.callJson<ManualJobApiResponse>({
    model,
    messages: [{ role: "user", content: prompt }],
    jsonSchema: MANUAL_JOB_SCHEMA,
  });

  if (!result.success) {
    if (result.error.toLowerCase().includes("api key")) {
      return {
        job: {},
        warning: "LLM API key not set. Fill details manually.",
      };
    }
    logger.warn("Manual job inference failed", { error: result.error });
    return {
      job: {},
      warning: "AI inference failed. Fill details manually.",
    };
  }

  return { job: normalizeDraft(result.data) };
}

function buildInferencePrompt(jd: string): string {
  return `
You are extracting structured data from a job posting.
The input may be raw HTML from a job listing page or plain text - extract the relevant job information either way.
Return JSON only with the keys listed below. Use empty string if unknown.
Do not guess or invent data. Ignore navigation, headers, footers, and other non-job content.

Keys:
- title (pure job title only — exclude gender markers like "(m/w/d)", contract-type or work-mode suffixes like "in Festanstellung" / "Vollzeit" / "Remote", and any req/ID codes)
- employer (company name)
- location (job location)
- salary (salary/compensation info)
- deadline (application deadline)
- jobUrl (the listing URL, if present in the content)
- applicationLink (the apply URL, if present)
- jobType (full-time, part-time, contract, etc.)
- jobLevel (entry, mid, senior, etc.)
- jobFunction (engineering, marketing, etc.)
- disciplines (required fields/disciplines)
- degreeRequired (required education)
- starting (start date)
- jobDescription (clean plain text of the job description including responsibilities and requirements - extract this from the HTML/content)

JOB POSTING CONTENT:
${jd}

OUTPUT FORMAT (JSON ONLY):
{
  "title": "",
  "employer": "",
  "location": "",
  "salary": "",
  "deadline": "",
  "jobUrl": "",
  "applicationLink": "",
  "jobType": "",
  "jobLevel": "",
  "jobFunction": "",
  "disciplines": "",
  "degreeRequired": "",
  "starting": "",
  "jobDescription": ""
}
`.trim();
}

function normalizeDraft(parsed: ManualJobApiResponse): ManualJobDraft {
  const out: ManualJobDraft = {};

  // Map each field, only including non-empty strings
  if (parsed.title?.trim()) {
    const cleaned = cleanJobTitle(parsed.title);
    // Fall back to the trimmed original if cleaning stripped everything.
    out.title = cleaned || parsed.title.trim();
  }
  if (parsed.employer?.trim()) out.employer = parsed.employer.trim();
  if (parsed.location?.trim()) out.location = parsed.location.trim();
  if (parsed.salary?.trim()) out.salary = parsed.salary.trim();
  if (parsed.deadline?.trim()) out.deadline = parsed.deadline.trim();
  if (parsed.jobUrl?.trim()) out.jobUrl = parsed.jobUrl.trim();
  if (parsed.applicationLink?.trim())
    out.applicationLink = parsed.applicationLink.trim();
  if (parsed.jobType?.trim()) out.jobType = parsed.jobType.trim();
  if (parsed.jobLevel?.trim()) out.jobLevel = parsed.jobLevel.trim();
  if (parsed.jobFunction?.trim()) out.jobFunction = parsed.jobFunction.trim();
  if (parsed.disciplines?.trim()) out.disciplines = parsed.disciplines.trim();
  if (parsed.degreeRequired?.trim())
    out.degreeRequired = parsed.degreeRequired.trim();
  if (parsed.starting?.trim()) out.starting = parsed.starting.trim();
  if (parsed.jobDescription?.trim())
    out.jobDescription = parsed.jobDescription.trim();

  return out;
}
