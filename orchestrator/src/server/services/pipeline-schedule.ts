/**
 * Daily pipeline run per workspace, configured on the Overview page.
 *
 * Polls instead of arming a timer per workspace, so a changed setting needs no
 * restart or refresh hook.
 */

import { logger } from "@infra/logger";
import { runWithRequestContext } from "@infra/request-context";
import { getJobOpsAppConfig } from "@server/config/app-mode";
import { isDemoMode } from "@server/config/demo";
import { db, schema } from "@server/db/index";
import { runPipeline } from "@server/pipeline/index";
import * as pipelineRepo from "@server/repositories/pipeline";
import { getEffectiveSettings } from "./settings";

const POLL_INTERVAL_MS = 5 * 60_000;

/** Due during the chosen UTC hour, unless a run already started in it. */
export function isScheduledRunDue(
  now: Date,
  hour: number,
  lastStartedAt: string | null | undefined,
): boolean {
  if (now.getUTCHours() !== hour) return false;
  const slot = new Date(now);
  slot.setUTCMinutes(0, 0, 0);
  return !lastStartedAt || new Date(lastStartedAt) < slot;
}

export async function runDueSchedules(now = new Date()): Promise<void> {
  if (isDemoMode() || getJobOpsAppConfig().appMode === "hosted") return;

  const tenants = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants);
  for (const { id: tenantId } of tenants) {
    await runWithRequestContext({ tenantId }, async () => {
      const settings = await getEffectiveSettings();
      if (!settings.pipelineScheduleEnabled.value) return;
      const last = await pipelineRepo.getLatestPipelineRun();
      const hour = settings.pipelineScheduleHour.value;
      if (!isScheduledRunDue(now, hour, last?.startedAt)) return;

      logger.info("Starting scheduled pipeline run", { tenantId });
      // Not awaited: a run can take long or pause for the user.
      void runPipeline({
        sources: settings.pipelineScheduleSources.value,
      }).catch((error) => {
        logger.error("Scheduled pipeline run failed", { tenantId, error });
      });
    });
  }
}

export function startPipelineScheduler(): void {
  setInterval(() => {
    void runDueSchedules().catch((error) => {
      logger.error("Pipeline schedule check failed", { error });
    });
  }, POLL_INTERVAL_MS);
}
