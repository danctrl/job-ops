import { badRequest, forbidden, serviceUnavailable } from "@infra/errors";
import { getUserId } from "@infra/request-context";
import { getJobOpsAppConfig } from "@server/config/app-mode";
import { isDemoMode } from "@server/config/demo";
import { db, schema } from "@server/db/index";
import * as jobsRepo from "@server/repositories/jobs";
import * as usersRepo from "@server/repositories/users";
import {
  getPrivateDataScope,
  privateDataScopeFilter,
} from "@server/tenancy/private-scope";
import type { Job, JobListItem } from "@shared/types";
import { and, eq } from "drizzle-orm";
import { isMailDraftConfigured, saveMailDraft } from "./mail-draft";
import { resolveWritingOutputLanguage } from "./output-language";
import { getPdfPath, pdfExists } from "./pdf";
import { getProfile } from "./profile";
import { getWritingStyle } from "./writing-style";

export const FOLLOW_UP_AFTER_DAYS = 14;

export type MailKind = "application" | "follow_up";

/** Applied, long enough ago, no outcome and not yet followed up. */
export function selectFollowUps<
  T extends Pick<JobListItem, "id" | "appliedAt" | "outcome">,
>(jobs: T[], followedUp: Set<string>, now = new Date()): T[] {
  const cutoff = now.getTime() - FOLLOW_UP_AFTER_DAYS * 86_400_000;
  return jobs
    .filter(
      (job) =>
        !job.outcome &&
        !followedUp.has(job.id) &&
        !!job.appliedAt &&
        new Date(job.appliedAt).getTime() <= cutoff,
    )
    .sort((a, b) => String(a.appliedAt).localeCompare(String(b.appliedAt)));
}

export async function listFollowUps() {
  const rows = await db
    .select({ jobId: schema.tasks.applicationId })
    .from(schema.tasks)
    .where(
      and(
        privateDataScopeFilter(schema.tasks),
        eq(schema.tasks.type, "follow_up"),
      ),
    );
  return selectFollowUps(
    await jobsRepo.getJobListItems(["applied"]),
    new Set(rows.map((row) => row.jobId)),
  );
}

export async function recordFollowUp(jobId: string): Promise<void> {
  const scope = getPrivateDataScope();
  await db.insert(schema.tasks).values({
    id: crypto.randomUUID(),
    tenantId: scope.tenantId,
    userId: scope.userId,
    applicationId: jobId,
    type: "follow_up",
    title: "Followed up",
    dueDate: Math.floor(Date.now() / 1000),
    isCompleted: true,
  });
}

/** The mailbox belongs to the instance owner, not to every workspace. */
async function assertMailboxOwner(): Promise<void> {
  if (isDemoMode() || getJobOpsAppConfig().appMode === "hosted") {
    throw forbidden("Mail drafts are not available here");
  }
  const userId = getUserId();
  const user = userId ? await usersRepo.getUserById(userId) : null;
  if (!user?.isSystemAdmin) {
    throw forbidden("Only the system admin can create mail drafts");
  }
  if (!isMailDraftConfigured()) {
    throw serviceUnavailable("Mail drafts are not set up (IMAP_* settings)");
  }
}

export function buildMailText(args: {
  kind: MailKind;
  german: boolean;
  job: Pick<Job, "title" | "appliedAt" | "coverLetterDetails">;
  name: string;
  letterAttached: boolean;
}): { subject: string; text: string } {
  const { kind, german, job, name, letterAttached } = args;
  const details = job.coverLetterDetails;
  const salutation =
    details?.salutation?.trim() ||
    (german ? "Sehr geehrte Damen und Herren," : "Dear Hiring Manager,");
  const closing =
    details?.closing?.trim() ||
    (german ? "Mit freundlichen Grüßen" : "Kind regards");

  let subject: string;
  let body: string;
  if (kind === "follow_up") {
    const date = job.appliedAt
      ? new Date(job.appliedAt).toLocaleDateString(german ? "de-DE" : "en-GB")
      : "";
    subject = german
      ? `Nachfrage zu meiner Bewerbung als ${job.title}`
      : `Following up on my application for ${job.title}`;
    body = german
      ? `am ${date} habe ich mich bei Ihnen als ${job.title} beworben. Ich bin weiterhin sehr an der Stelle interessiert und würde gern wissen, wie der Stand ist.`
      : `I applied for the ${job.title} position on ${date}. I am still very interested and would like to ask about the status of my application.`;
  } else {
    subject = german
      ? `Bewerbung als ${job.title}`
      : `Application for ${job.title}`;
    body =
      (!letterAttached && details?.body?.trim()) ||
      (german
        ? `anbei erhalten Sie meine Bewerbungsunterlagen für die Stelle als ${job.title}.`
        : `please find attached my application for the ${job.title} position.`);
  }

  return {
    subject,
    text: `${salutation}\n\n${body}\n\n${closing}\n${name}\n`,
  };
}

export async function createApplicationDraft(
  job: Job,
  kind: MailKind,
): Promise<void> {
  await assertMailboxOwner();

  const [profile, style] = await Promise.all([getProfile(), getWritingStyle()]);
  const german =
    resolveWritingOutputLanguage({
      style,
      profile,
      jobDescription: job.jobDescription,
    }).language === "german";
  const name = profile.basics?.name?.trim() ?? "";
  const fileName = name.replace(/[^\p{L}\p{N}]+/gu, "_") || "Application";

  const attachments: { filename: string; path: string }[] = [];
  if (kind === "application") {
    if (job.coverLetterPath) {
      attachments.push({
        filename: `${fileName}_${german ? "Anschreiben" : "Cover_Letter"}.pdf`,
        path: job.coverLetterPath,
      });
    }
    if (await pdfExists(job.id)) {
      attachments.push({
        filename: `${fileName}_${german ? "Lebenslauf" : "CV"}.pdf`,
        path: getPdfPath(job.id),
      });
    }
    if (!attachments.length && !job.coverLetterDetails?.body?.trim()) {
      throw badRequest("Build the PDF or write a cover letter first");
    }
  }

  await saveMailDraft({
    ...buildMailText({
      kind,
      german,
      job,
      name,
      letterAttached: !!job.coverLetterPath,
    }),
    attachments,
  });
  if (kind === "follow_up") await recordFollowUp(job.id);
}
