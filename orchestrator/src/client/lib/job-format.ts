import type { Job } from "@shared/types.js";

const WORKMODE_LABELS: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};

/** Display a seniority level, capitalizing extractor values like "mid"/"entry". */
export function formatLevel(level: string | null | undefined): string | null {
  const trimmed = level?.trim();
  if (!trimmed) return null;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Resolve a job's work mode to a display label, or null when unknown. */
export function formatWorkmode(job: Job): string | null {
  const type =
    job.workFromHomeType === "remote" ||
    job.workFromHomeType === "hybrid" ||
    job.workFromHomeType === "onsite"
      ? job.workFromHomeType
      : job.isRemote === true
        ? "remote"
        : null;
  return type ? WORKMODE_LABELS[type] : null;
}

const CONTRACT_LABELS: Record<string, string> = {
  fulltime: "Full-time",
  parttime: "Part-time",
  internship: "Internship",
  contract: "Contract",
  temporary: "Temporary",
  permanent: "Permanent",
  freelance: "Freelance",
  workingstudent: "Werkstudent",
  werkstudent: "Werkstudent",
};

/**
 * Canonicalize a messy job_type ("Full Time", "fulltime", "Full Time, Part
 * Time") into clean labels ("Full-time", "Full-time / Part-time"), or null.
 */
export function formatContractType(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const part of raw.split(/[,/|]/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase().replace(/[\s._-]/g, "");
    const label =
      CONTRACT_LABELS[key] ??
      trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels.length ? labels.join(" / ") : null;
}
