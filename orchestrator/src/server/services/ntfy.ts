/**
 * Push message to an ntfy topic. Off unless NTFY_URL is set (full topic URL).
 * External payload: counts and a shortened error text only, no job or profile data.
 */

import { logger } from "@infra/logger";
import { getJobOpsAppConfig } from "@server/config/app-mode";

export async function sendNtfy(title: string, message: string): Promise<void> {
  const url = process.env.NTFY_URL?.trim();
  if (!url || getJobOpsAppConfig().appMode === "hosted") return;
  const token = process.env.NTFY_TOKEN?.trim();

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Title: title,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: message.slice(0, 300),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      logger.warn("ntfy message failed", { status: response.status });
    }
  } catch (error) {
    logger.warn("ntfy message failed", { error });
  }
}
