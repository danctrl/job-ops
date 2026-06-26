import { spawn } from "node:child_process";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logger } from "@infra/logger";

const TYPST_TIMEOUT_MS = 60_000;
const OUTPUT_FILENAME = "cover-letter.pdf";

/**
 * Self-contained Typst template for a plain professional cover letter.
 * Intentionally separate from the resume theme system: a cover letter is a
 * different document with no shared section tokens.
 */
const COVER_LETTER_TEMPLATE = `#set page(paper: "a4", margin: (x: 1in, y: 1in))
#set text(font: "Libertinus Serif", size: 11pt, lang: "en")
#set par(leading: 0.62em, justify: true)
#show link: set text(fill: rgb("#0645ad"))

#text(size: 18pt, weight: "bold")[__NAME__] \\
#text(size: 9.5pt, fill: rgb("#555555"))[__CONTACT__]

#v(14pt)
#text(size: 10pt)[__DATE__]

#v(8pt)
__RECIPIENT__

#v(12pt)
__SALUTATION__

#v(6pt)
__BODY__

#v(14pt)
__CLOSING__ \\
__NAME__
`;

function normalizeText(value: string): string {
  return value
    .replace(/‐|‑|‒|–|—/g, "-")
    .replace(/•/g, "-")
    .replace(/\r\n?/g, "\n")
    .trim();
}

function escapeTypst(value: string): string {
  return normalizeText(value).replace(/([\\#*$@_[\]{}<>`])/g, "\\$1");
}

function truncateOutput(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 1200) return trimmed;
  return `${trimmed.slice(0, 1200)}...(truncated ${trimmed.length - 1200} chars)`;
}

async function runTypst(args: {
  cwd: string;
  typPath: string;
  outputPath: string;
  jobId: string;
}): Promise<void> {
  const binary = process.env.TYPST_BIN?.trim() || "typst";

  await new Promise<void>((resolve, reject) => {
    const child = spawn(binary, ["compile", args.typPath, args.outputPath], {
      cwd: args.cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(
        new Error(
          `Typst timed out after ${TYPST_TIMEOUT_MS / 1000}s while rendering cover letter PDF.`,
        ),
      );
    }, TYPST_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        reject(
          new Error(
            "Typst binary not found. Install typst or set TYPST_BIN to the executable path.",
          ),
        );
        return;
      }
      reject(error);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `Typst failed with exit code ${code ?? "unknown"}. ${truncateOutput(stderr || stdout)}`,
        ),
      );
    });
  });
}

export interface RenderCoverLetterPdfArgs {
  name: string;
  contactLine: string;
  date: string;
  recipientLines: string[];
  salutation: string;
  paragraphs: string[];
  closing: string;
  outputPath: string;
  jobId: string;
}

export async function renderCoverLetterPdf(
  args: RenderCoverLetterPdfArgs,
): Promise<void> {
  const recipient = args.recipientLines
    .filter((line) => line.trim().length > 0)
    .map((line) => escapeTypst(line))
    .join(" \\\n");

  const body = args.paragraphs
    .filter((paragraph) => paragraph.trim().length > 0)
    .map((paragraph) => escapeTypst(paragraph))
    .join("\n\n#v(6pt)\n\n");

  const typst = COVER_LETTER_TEMPLATE.replaceAll(
    "__NAME__",
    escapeTypst(args.name),
  )
    .replace("__CONTACT__", escapeTypst(args.contactLine))
    .replace("__DATE__", escapeTypst(args.date))
    .replace("__RECIPIENT__", recipient || "#none")
    .replace("__SALUTATION__", escapeTypst(args.salutation))
    .replace("__BODY__", body)
    .replace("__CLOSING__", escapeTypst(args.closing));

  const tempDir = await mkdtemp(join(tmpdir(), "job-ops-cover-letter-"));
  const typPath = join(tempDir, "cover-letter.typ");
  const compiledPdfPath = join(tempDir, OUTPUT_FILENAME);

  try {
    await writeFile(typPath, typst, "utf8");
    await runTypst({
      cwd: tempDir,
      typPath,
      outputPath: compiledPdfPath,
      jobId: args.jobId,
    });
    await copyFile(compiledPdfPath, args.outputPath);
    logger.info("Rendered cover letter PDF", {
      jobId: args.jobId,
      outputPath: args.outputPath,
    });
  } catch (error) {
    logger.error("Failed to render cover letter PDF", {
      jobId: args.jobId,
      outputPath: args.outputPath,
      error,
    });
    throw error;
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(
      (cleanupError) => {
        logger.warn(
          "Failed to cleanup temporary cover letter render directory",
          {
            jobId: args.jobId,
            tempDir,
            error: cleanupError,
          },
        );
      },
    );
  }
}
