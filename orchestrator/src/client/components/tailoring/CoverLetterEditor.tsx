import * as api from "@client/api";
import { showErrorToast } from "@client/lib/error-toast";
import { createJobCoverLetterPreviewObjectUrl } from "@client/lib/private-pdf";
import { useObjectUrl } from "@client/lib/useObjectUrl";
import type { CoverLetterDetails, Job } from "@shared/types.js";
import { Check, Loader2, RefreshCcw, Sparkles } from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type CoverLetterEditorProps = {
  job: Job;
  onUpdate?: (job: Job) => void | Promise<void>;
};

type SaveState = "idle" | "saving" | "saved" | "error";

const AUTOSAVE_DELAY_MS = 800;
const PREVIEW_DEBOUNCE_MS = 600;

const inputClass =
  "w-full rounded-md border border-border/60 bg-background/60 px-3 py-2 text-sm outline-none focus:border-ring focus:ring-1 focus:ring-ring disabled:opacity-60";

function detailsFromJob(job: Job): Required<CoverLetterDetails> {
  const d = job.coverLetterDetails ?? {};
  return {
    body: d.body ?? "",
    contactPerson: d.contactPerson ?? "",
    companyName: d.companyName ?? "",
    addressLines: d.addressLines ?? [],
    salutation: d.salutation ?? "",
    closing: d.closing ?? "",
  };
}

export const CoverLetterEditor: React.FC<CoverLetterEditorProps> = ({
  job,
  onUpdate,
}) => {
  const seed = useMemo(() => detailsFromJob(job), [job]);

  const [body, setBody] = useState(seed.body);
  const [contactPerson, setContactPerson] = useState(seed.contactPerson);
  const [companyName, setCompanyName] = useState(seed.companyName);
  const [addressText, setAddressText] = useState(seed.addressLines.join("\n"));
  const [salutation, setSalutation] = useState(seed.salutation);
  const [closing, setClosing] = useState(seed.closing);

  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [isRerendering, setIsRerendering] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const lastJobIdRef = useRef(job.id);
  const savedKeyRef = useRef<string>("");
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const details = useMemo<CoverLetterDetails>(
    () => ({
      body,
      contactPerson,
      companyName,
      addressLines: addressText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      salutation,
      closing,
    }),
    [body, contactPerson, companyName, addressText, salutation, closing],
  );

  const detailsKey = useMemo(() => JSON.stringify(details), [details]);

  // Reseed when switching jobs.
  useEffect(() => {
    if (job.id === lastJobIdRef.current) return;
    lastJobIdRef.current = job.id;
    const next = detailsFromJob(job);
    setBody(next.body);
    setContactPerson(next.contactPerson);
    setCompanyName(next.companyName);
    setAddressText(next.addressLines.join("\n"));
    setSalutation(next.salutation);
    setClosing(next.closing);
    setSaveState("idle");
    savedKeyRef.current = "";
  }, [job]);

  // Establish the baseline saved key once per job so the first render isn't dirty.
  useEffect(() => {
    if (savedKeyRef.current === "") {
      savedKeyRef.current = JSON.stringify(detailsFromJob(job));
    }
  }, [job]);

  // Debounced autosave of the editable details.
  useEffect(() => {
    if (savedKeyRef.current === "" || detailsKey === savedKeyRef.current) {
      return;
    }
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      setSaveState("saving");
      api
        .updateJob(job.id, { coverLetterDetails: details })
        .then((updated) => {
          savedKeyRef.current = detailsKey;
          setSaveState("saved");
          void onUpdate?.(updated);
        })
        .catch((error) => {
          setSaveState("error");
          showErrorToast(error, "Failed to save cover letter details");
        });
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [detailsKey, details, job.id, onUpdate]);

  // Debounced preview key so the iframe only refreshes when typing pauses.
  const [previewKey, setPreviewKey] = useState(detailsKey);
  useEffect(() => {
    const timer = setTimeout(
      () => setPreviewKey(detailsKey),
      PREVIEW_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [detailsKey]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: preview refreshes on the debounced previewKey, not on every body/details keystroke.
  const loadPreview = useCallback(
    () =>
      job.coverLetterPath || body.trim()
        ? createJobCoverLetterPreviewObjectUrl(job.id, details)
        : null,
    [job.id, job.coverLetterPath, previewKey],
  );
  const { objectUrl, error: previewError } = useObjectUrl(loadPreview);

  const handleUpdatePdf = async () => {
    try {
      setIsRerendering(true);
      const updated = await api.rerenderCoverLetter(job.id);
      await onUpdate?.(updated);
      toast.success("Cover letter PDF updated");
    } catch (error) {
      showErrorToast(error, "Failed to update cover letter PDF");
    } finally {
      setIsRerendering(false);
    }
  };

  const handleRegenerate = async () => {
    try {
      setIsRegenerating(true);
      const updated = await api.generateCoverLetter(job.id);
      await onUpdate?.(updated);
      toast.success("Cover letter regenerated");
    } catch (error) {
      showErrorToast(error, "Failed to regenerate cover letter");
    } finally {
      setIsRegenerating(false);
    }
  };

  const isUploaded = job.coverLetterSource === "uploaded";
  const hasContent = Boolean(job.coverLetterPath) || body.trim().length > 0;

  return (
    <section className="rounded-xl border border-border/50 bg-card/75">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 px-4 py-3">
        <div className="flex items-center gap-2 text-base font-semibold">
          Cover letter
          <SaveIndicator state={saveState} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleUpdatePdf()}
            disabled={isUploaded || isRerendering || !hasContent}
          >
            {isRerendering ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
            )}
            Update PDF
          </Button>
          <Button
            size="sm"
            onClick={() => void handleRegenerate()}
            disabled={isUploaded || isRegenerating}
          >
            {isRegenerating ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            )}
            Regenerate
          </Button>
        </div>
      </div>

      {isUploaded ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          This cover letter was uploaded. Delete it in Documents to edit or
          generate one from your content.
        </p>
      ) : (
        <div className="grid gap-4 p-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contact person">
                <input
                  className={inputClass}
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="Hiring manager name"
                />
              </Field>
              <Field label="Company">
                <input
                  className={inputClass}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={job.employer}
                />
              </Field>
            </div>
            <Field label="Address">
              <textarea
                className={`${inputClass} min-h-[60px]`}
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder={"Street\nPostcode City"}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Salutation">
                <input
                  className={inputClass}
                  value={salutation}
                  onChange={(e) => setSalutation(e.target.value)}
                  placeholder="Dear Hiring Manager,"
                />
              </Field>
              <Field label="Closing">
                <input
                  className={inputClass}
                  value={closing}
                  onChange={(e) => setClosing(e.target.value)}
                  placeholder="Sincerely,"
                />
              </Field>
            </div>
            <Field label="Body">
              <textarea
                className={`${inputClass} min-h-[260px] font-mono text-xs leading-5`}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Generate a cover letter, then personalize the text here. Separate paragraphs with a blank line."
              />
            </Field>
          </div>

          <div className="min-h-[420px]">
            {previewError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                {previewError}
              </div>
            ) : objectUrl ? (
              <iframe
                title="Cover letter preview"
                src={objectUrl}
                className="h-[560px] w-full rounded-md border border-border/50 bg-background"
              />
            ) : hasContent ? (
              <div className="flex h-[560px] items-center justify-center rounded-md border border-border/50 bg-background/30 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Rendering preview
              </div>
            ) : (
              <div className="flex h-[560px] items-center justify-center rounded-md border border-dashed border-border/60 bg-background/25 p-6 text-center text-sm text-muted-foreground">
                Generate a cover letter to preview and personalize it.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="space-y-1.5">
    <span className="text-xs font-medium text-muted-foreground">{label}</span>
    {children}
  </div>
);

const SaveIndicator: React.FC<{ state: SaveState }> = ({ state }) => {
  if (state === "saving") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        Saving…
      </span>
    );
  }
  if (state === "saved") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-normal text-emerald-400">
        <Check className="h-3 w-3" />
        Saved
      </span>
    );
  }
  if (state === "error") {
    return (
      <span className="text-xs font-normal text-destructive">Save failed</span>
    );
  }
  return null;
};
