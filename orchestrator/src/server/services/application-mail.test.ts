import { describe, expect, it } from "vitest";
import { buildMailText, selectFollowUps } from "./application-mail";
import { composeDraft } from "./mail-draft";

describe("selectFollowUps", () => {
  const now = new Date("2026-12-27T00:00:00Z");
  const job = (id: string, appliedAt: string | null, outcome = null) => ({
    id,
    appliedAt,
    outcome,
  });

  it("keeps old, unanswered applications that were not followed up", () => {
    const result = selectFollowUps(
      [
        job("due", "2026-12-13T00:00:00Z"),
        job("older", "2026-11-01T00:00:00Z"),
        job("recent", "2026-12-20T00:00:00Z"),
        job("done", "2026-11-01T00:00:00Z"),
        job("unknown", null),
      ],
      new Set(["done"]),
      now,
    );
    expect(result.map((item) => item.id)).toEqual(["older", "due"]);
  });
});

describe("mail draft", () => {
  it("puts the letter into the mail only when no letter PDF is attached", () => {
    const args = {
      kind: "application" as const,
      german: true,
      name: "Alex",
      job: {
        title: "Admin",
        appliedAt: null,
        coverLetterDetails: { body: "Mein Brieftext." },
      },
    };
    expect(buildMailText({ ...args, letterAttached: false }).text).toContain(
      "Mein Brieftext.",
    );
    expect(buildMailText({ ...args, letterAttached: true }).text).not.toContain(
      "Mein Brieftext.",
    );
  });

  it("composes a message without a recipient", async () => {
    const raw = (
      await composeDraft("me@example.com", {
        subject: "Hello",
        text: "Body",
        attachments: [],
      })
    ).toString();
    expect(raw).toContain("From: me@example.com");
    expect(raw).not.toMatch(/^To:/m);
  });
});
