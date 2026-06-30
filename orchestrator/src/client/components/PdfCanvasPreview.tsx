import { Loader2 } from "lucide-react";
import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy,
} from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.mjs",
  import.meta.url,
).toString();

const PAGE_HORIZONTAL_PADDING = 24;

type PdfCanvasPreviewProps = {
  /** Object URL (or URL) of the PDF to render. */
  src: string;
  /** Accessible label for the rendered document. */
  title: string;
  className?: string;
};

/**
 * Renders a PDF to stacked <canvas> pages with pdf.js. Unlike an <iframe> on a
 * PDF blob (which loads the browser's native viewer, where links are clickable),
 * a canvas render has no annotation layer, so hyperlinks stay inactive — matching
 * the Resume Studio preview.
 */
export function PdfCanvasPreview({
  src,
  title,
  className,
}: PdfCanvasPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    let pdf: PDFDocumentProxy | null = null;
    setStatus("loading");

    void (async () => {
      try {
        const data = new Uint8Array(await (await fetch(src)).arrayBuffer());
        if (cancelled) return;
        pdf = await getDocument({ data }).promise;
        if (cancelled) return;
        const container = containerRef.current;
        if (!container) return;
        container.replaceChildren();

        const outputScale = Math.max(1, window.devicePixelRatio || 1);
        const renderWidth = Math.max(
          1,
          (container.clientWidth || 600) - PAGE_HORIZONTAL_PADDING,
        );

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNumber);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const scale = renderWidth / baseViewport.width;
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) continue;

          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className =
            "mx-auto mb-4 block rounded-md border border-border/50 bg-white shadow-sm last:mb-0";
          context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
          container.appendChild(canvas);

          await page.render({ canvas, canvasContext: context, viewport })
            .promise;
        }

        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      void pdf?.destroy();
    };
  }, [src]);

  return (
    <div
      className={`relative overflow-auto rounded-md border border-border/50 bg-background/30 p-3 ${className ?? ""}`}
    >
      <div ref={containerRef} aria-label={title} role="document" />
      {status !== "ready" ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          {status === "error" ? (
            <span className="text-destructive">
              Could not render the preview.
            </span>
          ) : (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Rendering preview
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
