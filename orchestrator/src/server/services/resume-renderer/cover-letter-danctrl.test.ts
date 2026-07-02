import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDanctrlCoverLetterDocument,
  type RenderCoverLetterPdfArgs,
} from "./cover-letter";

const template = readFileSync(
  join(__dirname, "cover-letter-templates", "danctrl-cover-letter.tex"),
  "utf8",
);

const baseArgs: RenderCoverLetterPdfArgs = {
  renderer: "latex",
  theme: "classic",
  latexTheme: "danctrl",
  name: "Jane Doe",
  contactLine: "",
  personal: {
    phone: "+49 30 0000000",
    email: "jane.doe@example.com",
    website: "https://danctrl.dev",
    socialLinks: [
      { network: "GitHub", username: "danctrl", url: null },
      { network: "LinkedIn", username: "janedoe", url: null },
    ],
    quote: "Be the change.",
  },
  date: "June 18, 2026",
  recipientLines: ["ACME GMBH", "Berlin, Germany"],
  salutation: "Dear Hiring Manager,",
  paragraphs: ["First paragraph.", "Second paragraph with R&D budget."],
  closing: "Sincerely,",
  outputPath: "",
  jobId: "cl-test",
};

describe("danctrl cover letter builder", () => {
  it("builds the Awesome-CV header from structured personal info", () => {
    const tex = buildDanctrlCoverLetterDocument(template, baseArgs);
    expect(tex).toContain("\\name{\\textcolor{awesome}{Jan}e}{Doe}");
    expect(tex).toContain("\\mobile{+49 30 0000000}");
    expect(tex).toContain("\\email{jane.doe@example.com}");
    expect(tex).toContain("\\homepage{danctrl.dev}");
    expect(tex).toContain("\\headersociallinks{");
    expect(tex).toContain("\\href{https://github.com/danctrl}{\\faGithub");
    expect(tex).toContain(
      "\\href{https://www.linkedin.com/in/janedoe}{\\faLinkedin",
    );
    expect(tex).toContain("\\quote{``Be the change.''}");
  });

  it("splits the recipient into name and address", () => {
    const tex = buildDanctrlCoverLetterDocument(template, baseArgs);
    expect(tex).toContain("\\recipient{ACME GMBH}{Berlin, Germany}");
    expect(tex).toContain("\\letterdate{June 18, 2026}");
    expect(tex).toContain("\\letteropening{Dear Hiring Manager,}");
    expect(tex).toContain("\\letterclosing{Sincerely,}");
  });

  it("renders and escapes the body paragraphs", () => {
    const tex = buildDanctrlCoverLetterDocument(template, baseArgs);
    expect(tex).toContain("First paragraph.");
    expect(tex).toContain("Second paragraph with R\\&D budget.");
    // No unsubstituted placeholders remain.
    expect(tex).not.toContain("__PERSONAL_INFO__");
    expect(tex).not.toContain("__BODY__");
    expect(tex).not.toContain("__RECIPIENT_NAME__");
  });

  it("renders a bullet paragraph as an emerald itemize list", () => {
    const tex = buildDanctrlCoverLetterDocument(template, {
      ...baseArgs,
      paragraphs: [
        "Intro paragraph.",
        "- Rootless Podman on RHEL\n- Traefik & Authentik",
      ],
    });
    expect(tex).toContain("\\begin{itemize}");
    expect(tex).toContain(
      "\\renewcommand{\\labelitemi}{\\textcolor{awesome}{\\textbullet}}",
    );
    expect(tex).toContain("\\item Rootless Podman on RHEL");
    expect(tex).toContain("\\item Traefik \\& Authentik");
    // Plain paragraphs stay plain.
    expect(tex).toContain("Intro paragraph.");
  });

  it("omits social commands when the corresponding data is absent", () => {
    const tex = buildDanctrlCoverLetterDocument(template, {
      ...baseArgs,
      personal: { email: "only@example.com" },
    });
    expect(tex).toContain("\\email{only@example.com}");
    expect(tex).not.toContain("\\headersociallinks{");
    expect(tex).not.toContain("\\quote{");
  });
});
