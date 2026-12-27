/**
 * Saves a draft into the owner's mailbox over IMAP. There is no SMTP here, so
 * JobOps cannot send mail.
 *
 * Off unless IMAP_HOST, IMAP_USER and IMAP_PASSWORD are set.
 */

import { ImapFlow } from "imapflow";
import MailComposer from "nodemailer/lib/mail-composer";

export type MailDraft = {
  subject: string;
  text: string;
  attachments: { filename: string; path: string }[];
};

function mailConfig() {
  const host = process.env.IMAP_HOST?.trim();
  const user = process.env.IMAP_USER?.trim();
  const pass = process.env.IMAP_PASSWORD;
  if (!host || !user || !pass) return null;
  return { host, user, pass, port: Number(process.env.IMAP_PORT) || 993 };
}

export const isMailDraftConfigured = (): boolean => mailConfig() !== null;

/** The recipient stays empty on purpose: the user fills it in before sending. */
export function composeDraft(from: string, draft: MailDraft): Promise<Buffer> {
  return new MailComposer({ from, ...draft }).compile().build();
}

export async function saveMailDraft(draft: MailDraft): Promise<void> {
  const config = mailConfig();
  if (!config) throw new Error("Mail drafts are not set up");

  const message = await composeDraft(config.user, draft);
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: true,
    auth: { user: config.user, pass: config.pass },
    logger: false,
  });
  await client.connect();
  try {
    const folders = await client.list();
    const drafts =
      folders.find((folder) => folder.specialUse === "\\Drafts")?.path ??
      "Drafts";
    await client.append(drafts, message, ["\\Draft"]);
  } finally {
    await client.logout();
  }
}
