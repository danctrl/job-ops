import { logger } from "@infra/logger";
import * as jobsRepo from "@server/repositories/jobs";
import { trackCanonicalActivationEvent } from "@server/services/activation-funnel";
import { transitionStage } from "@server/services/applicationTracking";
import { notifyJobCompleteWebhook } from "@server/services/jobs/webhooks";
import type { Job } from "@shared/types";

/** Records the "applied" stage and moves the job. Null when it no longer exists. */
export async function markJobApplied(
  job: Job,
  context: { source: string; requestOrigin: string | null },
): Promise<Job | null> {
  const appliedAtDate = new Date();

  transitionStage(
    job.id,
    "applied",
    Math.floor(appliedAtDate.getTime() / 1000),
    { eventLabel: "Applied", actor: "system" },
    null,
  );

  const updatedJob = await jobsRepo.updateJob(job.id, {
    status: "applied",
    appliedAt: appliedAtDate.toISOString(),
  });
  if (!updatedJob) return null;

  void trackCanonicalActivationEvent(
    "application_marked_applied",
    {
      source: context.source,
      had_pdf: Boolean(updatedJob.pdfPath),
      tracer_links_enabled: Boolean(updatedJob.tracerLinksEnabled),
      sponsor_match_found:
        typeof updatedJob.sponsorMatchScore === "number" &&
        updatedJob.sponsorMatchScore >= 50,
    },
    {
      occurredAt: appliedAtDate,
      requestOrigin: context.requestOrigin,
      urlPath: "/jobs",
    },
  );
  notifyJobCompleteWebhook(updatedJob).catch((error) => {
    logger.warn("Job complete webhook dispatch failed", error);
  });

  return updatedJob;
}
