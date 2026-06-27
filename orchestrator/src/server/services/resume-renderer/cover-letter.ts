import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "@infra/logger";
import type { CoverLetterRenderer, CoverLetterTheme } from "@shared/types";

const TYPST_TIMEOUT_MS = 60_000;
const TECTONIC_TIMEOUT_MS = 120_000;
const TYPST_OUTPUT_FILENAME = "cover-letter.pdf";
const LATEX_OUTPUT_FILENAME = "cover-letter.pdf";

/**
 * Resolve a directory that ships alongside this module, falling back to a
 * cwd-relative path. Mirrors the resolution used by the resume renderer's
 * latex.ts / typst.ts so it works both bundled and from source.
 */
function resolveRendererPath(...segments: string[]): string {
  try {
    if (import.meta.url.startsWith("file:")) {
      const modulePath = fileURLToPath(import.meta.url);
      const candidate = join(modulePath, "..", ...segments);
      if (existsSync(candidate)) return candidate;
    }
  } catch {
    // Fall through to cwd-based resolution below.
  }

  const cwd = process.cwd();
  const base = cwd.endsWith("/orchestrator")
    ? join(cwd, "src/server/services/resume-renderer")
    : join(cwd, "orchestrator/src/server/services/resume-renderer");
  return join(base, ...segments);
}

function getCoverLetterTypstTemplatePath(theme: CoverLetterTheme): string {
  return resolveRendererPath("cover-letter-themes", theme, "main.typ");
}

function getCoverLetterLatexTemplatePath(): string {
  return resolveRendererPath("cover-letter-templates", "jake-cover-letter.tex");
}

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

function escapeLatex(value: string): string {
  return normalizeText(value)
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([#$%&_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function truncateOutput(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 1200) return trimmed;
  return `${trimmed.slice(0, 1200)}...(truncated ${trimmed.length - 1200} chars)`;
}

async function runCompiler(args: {
  binary: string;
  spawnArgs: string[];
  cwd: string;
  timeoutMs: number;
  label: string;
  jobId: string;
  notFoundMessage: string;
}): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(args.binary, args.spawnArgs, {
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
          `${args.label} timed out after ${args.timeoutMs / 1000}s while rendering cover letter PDF.`,
        ),
      );
    }, args.timeoutMs);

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
        reject(new Error(args.notFoundMessage));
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
          `${args.label} failed with exit code ${code ?? "unknown"}. ${truncateOutput(stderr || stdout)}`,
        ),
      );
    });
  });
}

export interface RenderCoverLetterPdfArgs {
  renderer: CoverLetterRenderer;
  theme: CoverLetterTheme;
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

async function renderWithTemplate(args: {
  template: string;
  outputFilename: string;
  binary: string;
  buildSpawnArgs: (typPath: string, outputPath: string) => string[];
  timeoutMs: number;
  label: string;
  notFoundMessage: string;
  sourceExtension: string;
  outputPath: string;
  jobId: string;
}): Promise<void> {
  const tempDir = await mkdtemp(join(tmpdir(), "job-ops-cover-letter-"));
  const sourcePath = join(tempDir, `cover-letter.${args.sourceExtension}`);
  const compiledPdfPath = join(tempDir, args.outputFilename);

  try {
    await writeFile(sourcePath, args.template, "utf8");
    await runCompiler({
      binary: args.binary,
      spawnArgs: args.buildSpawnArgs(sourcePath, compiledPdfPath),
      cwd: tempDir,
      timeoutMs: args.timeoutMs,
      label: args.label,
      jobId: args.jobId,
      notFoundMessage: args.notFoundMessage,
    });
    await copyFile(compiledPdfPath, args.outputPath);
    logger.info("Rendered cover letter PDF", {
      jobId: args.jobId,
      outputPath: args.outputPath,
      renderer: args.label,
    });
  } catch (error) {
    logger.error("Failed to render cover letter PDF", {
      jobId: args.jobId,
      outputPath: args.outputPath,
      renderer: args.label,
      error,
    });
    throw error;
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(
      (cleanupError) => {
        logger.warn(
          "Failed to cleanup temporary cover letter render directory",
          { jobId: args.jobId, tempDir, error: cleanupError },
        );
      },
    );
  }
}

async function renderCoverLetterTypst(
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

  const rawTemplate = await readFile(
    getCoverLetterTypstTemplatePath(args.theme),
    "utf8",
  );

  const template = rawTemplate
    .replaceAll("__NAME__", escapeTypst(args.name))
    .replace("__CONTACT__", escapeTypst(args.contactLine))
    .replace("__DATE__", escapeTypst(args.date))
    .replace("__RECIPIENT__", recipient || "#none")
    .replace("__SALUTATION__", escapeTypst(args.salutation))
    .replace("__BODY__", body)
    .replace("__CLOSING__", escapeTypst(args.closing));

  await renderWithTemplate({
    template,
    outputFilename: TYPST_OUTPUT_FILENAME,
    binary: process.env.TYPST_BIN?.trim() || "typst",
    buildSpawnArgs: (typPath, outputPath) => ["compile", typPath, outputPath],
    timeoutMs: TYPST_TIMEOUT_MS,
    label: "Typst",
    notFoundMessage:
      "Typst binary not found. Install typst or set TYPST_BIN to the executable path.",
    sourceExtension: "typ",
    outputPath: args.outputPath,
    jobId: args.jobId,
  });
}

async function renderCoverLetterLatex(
  args: RenderCoverLetterPdfArgs,
): Promise<void> {
  const recipient = args.recipientLines
    .filter((line) => line.trim().length > 0)
    .map((line) => escapeLatex(line))
    .join("\\\\\n");

  const body = args.paragraphs
    .filter((paragraph) => paragraph.trim().length > 0)
    .map((paragraph) => escapeLatex(paragraph))
    .join("\n\n");

  const rawTemplate = await readFile(getCoverLetterLatexTemplatePath(), "utf8");

  const template = rawTemplate
    .replaceAll("__NAME__", escapeLatex(args.name))
    .replace("__CONTACT__", escapeLatex(args.contactLine))
    .replace("__DATE__", escapeLatex(args.date))
    .replace("__RECIPIENT__", recipient)
    .replace("__SALUTATION__", escapeLatex(args.salutation))
    .replace("__BODY__", body)
    .replace("__CLOSING__", escapeLatex(args.closing));

  await renderWithTemplate({
    template,
    outputFilename: LATEX_OUTPUT_FILENAME,
    binary: process.env.TECTONIC_BIN?.trim() || "tectonic",
    buildSpawnArgs: (texPath, _outputPath) => [
      "--outdir",
      join(texPath, ".."),
      texPath,
    ],
    timeoutMs: TECTONIC_TIMEOUT_MS,
    label: "Tectonic",
    notFoundMessage:
      "Tectonic binary not found. Install tectonic or set TECTONIC_BIN to the executable path.",
    sourceExtension: "tex",
    outputPath: args.outputPath,
    jobId: args.jobId,
  });
}

export async function renderCoverLetterPdf(
  args: RenderCoverLetterPdfArgs,
): Promise<void> {
  if (args.renderer === "latex") {
    await renderCoverLetterLatex(args);
    return;
  }
  await renderCoverLetterTypst(args);
}
