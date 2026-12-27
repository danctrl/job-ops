import { createJob } from "@shared/testing/factories.js";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { JobPageRightSidebar } from "./JobPageRightSidebar";

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
  DropdownMenuContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuItem: ({
    children,
    onSelect,
    disabled,
  }: {
    children: ReactNode;
    onSelect?: () => void;
    disabled?: boolean;
  }) => (
    <button type="button" disabled={disabled} onClick={() => onSelect?.()}>
      {children}
    </button>
  ),
  DropdownMenuSeparator: () => <hr />,
}));

const noop = vi.fn();

function renderRightSidebar(overrides: Parameters<typeof createJob>[0] = {}) {
  const job = createJob({
    status: "ready",
    pdfPath: "data/pdfs/resume_job-1.pdf",
    resumeFreshness: "stale",
    ...overrides,
  });

  return render(
    <JobPageRightSidebar
      job={job}
      tasks={[]}
      jobLink={job.jobUrl}
      isDiscovered={job.status === "discovered"}
      isReady={job.status === "ready"}
      isApplied={job.status === "applied"}
      isInProgress={job.status === "in_progress"}
      canLogEvents={false}
      isBusy={false}
      pdfActionsDisabled={false}
      pdfDownloadLabel="Download old PDF"
      onStartTailoring={noop}
      onMarkApplied={noop}
      onMoveToInProgress={noop}
      onOpenLogEvent={noop}
      onEditTailoring={noop}
      onDownloadPdf={noop}
      onSkip={noop}
      onOpenEditDetails={noop}
      onViewJobDescription={noop}
      onCopyJobInfo={noop}
      onRescore={noop}
      onCheckSponsor={noop}
    />,
  );
}

describe("JobPageRightSidebar actions", () => {
  it("includes the orchestrator detail menu actions on the job page", () => {
    renderRightSidebar();

    expect(
      screen.getByRole("button", { name: /edit details/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /view job description/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy job info/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /recalculate match/i }),
    ).toBeInTheDocument();
    // PDF actions now live solely in the Documents panel; the sidebar keeps
    // only Download as a quick shortcut when a resume PDF exists.
    expect(
      screen.getByRole("button", { name: /download old pdf/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /replace pdf/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /update pdf/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /open old pdf/i })).toBeNull();
  });

  it("offers a mail draft only when there is something to send", () => {
    renderRightSidebar();
    expect(
      screen.getByRole("button", { name: /save mail draft/i }),
    ).toBeInTheDocument();
  });

  it("offers no mail draft without documents", () => {
    renderRightSidebar({
      pdfPath: null,
      coverLetterPath: null,
      coverLetterDetails: null,
    });
    expect(
      screen.queryByRole("button", { name: /save mail draft/i }),
    ).toBeNull();
  });

  it("hides the PDF download shortcut when the job has no resume PDF", () => {
    renderRightSidebar({ pdfPath: null, resumeFreshness: "missing" });

    expect(screen.queryByRole("button", { name: /download/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /upload pdf/i })).toBeNull();
  });
});
