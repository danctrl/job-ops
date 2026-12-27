import { isExtractorSourceId, sourceLabel } from "@shared/extractors";
import type { JobListItem } from "@shared/types.js";

const NO_ANSWER_AFTER_DAYS = 30;

type Stage =
  | "Applied"
  | "No Answer"
  | "Rejected"
  | "In Progress"
  | "Offer"
  | "Withdrawn";

const STAGES: Record<Stage, { css: string; dot: string }> = {
  Applied: { css: "sa", dot: "#059669" },
  "No Answer": { css: "sn2", dot: "#a8a29e" },
  Rejected: { css: "sr", dot: "#ef4444" },
  "In Progress": { css: "si", dot: "#3b82f6" },
  Offer: { css: "si", dot: "#3b82f6" },
  Withdrawn: { css: "sn2", dot: "#a8a29e" },
};

export function reportStage(
  job: Pick<JobListItem, "status" | "outcome" | "appliedAt">,
  now = new Date(),
): Stage {
  if (job.outcome === "rejected") return "Rejected";
  if (job.outcome === "offer_accepted" || job.outcome === "offer_declined")
    return "Offer";
  if (job.outcome === "withdrawn") return "Withdrawn";
  if (job.outcome === "no_response" || job.outcome === "ghosted")
    return "No Answer";
  if (job.status === "in_progress") return "In Progress";
  const age = job.appliedAt
    ? now.getTime() - new Date(job.appliedAt).getTime()
    : 0;
  return age > NO_ANSWER_AFTER_DAYS * 86_400_000 ? "No Answer" : "Applied";
}

// Job data is scraped from third parties and the report runs on our origin.
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "—";

function urlCell(url: string): string {
  if (!/^https?:\/\//i.test(url)) return escapeHtml(url);
  const short = url.replace(/^https?:\/\/(www\.)?/i, "").split(/[/?#]/)[0];
  return `<a href="${escapeHtml(url)}">${escapeHtml(short)}</a>`;
}

const CSS = `
@import url("https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap");
@page {
    size: A4 landscape;
    margin: 10mm 12mm;
}
* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
}
body {
    font-family: "IBM Plex Sans", system-ui, sans-serif;
    font-size: 8pt;
    color: #1a1a1a;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
}
.page {
    max-width: 297mm;
}
header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding-bottom: 4mm;
    border-bottom: 1.5pt solid #1a1a1a;
    margin-bottom: 3mm;
}
header h1 {
    font-size: 13pt;
    font-weight: 600;
    letter-spacing: -0.3px;
}
.meta {
    font-size: 7pt;
    color: #666;
    text-align: right;
    line-height: 1.6;
}
.stats {
    display: flex;
    gap: 6mm;
    margin-bottom: 3mm;
    align-items: center;
}
.stat {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: 7pt;
    color: #555;
}
.dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    display: inline-block;
}
.sn {
    font-weight: 600;
    color: #1a1a1a;
    margin-left: 2px;
}
table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
}
col.c0 {
    width: 4%;
}
col.c1 {
    width: 27%;
}
col.c2 {
    width: 20%;
}
col.c3 {
    width: 11%;
}
col.c4 {
    width: 13%;
}
col.c5 {
    width: 11%;
}
thead tr {
    background: #1a1a1a;
    color: #fff;
}
th {
    padding: 3mm 2.5mm;
    font-size: 6.5pt;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    text-align: left;
    white-space: nowrap;
}
th:first-child {
    text-align: center;
}
tbody tr {
    border-bottom: 0.4pt solid #e0e0e0;
    page-break-inside: avoid;
}
tbody tr:nth-child(even) {
    background: #f7f7f5;
}
td {
  overflow: hidden;
  overflow-wrap: anywhere;
    padding: 2.2mm 2.5mm;
    vertical-align: middle;
    line-height: 1.3;
}
td:first-child {
    text-align: center;
    font-size: 6.5pt;
    color: #bbb;
}
.pos {
    font-weight: 500;
    font-size: 8pt;
    color: #111;
}
.co {
    font-size: 8pt;
    color: #222;
}
.badge {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 3px;
    font-size: 6.5pt;
    font-weight: 500;
    white-space: nowrap;
}
.bl {
    background: #dbeafe;
    color: #1e40af;
}
.br {
    background: #ede9fe;
    color: #5b21b6;
}
.bw {
    background: #d1fae5;
    color: #065f46;
}
.bc {
    background: #fef3c7;
    color: #92400e;
}
.ba {
    background: #fee2e2;
    color: #991b1b;
}
.bx {
    background: #f1f0ee;
    color: #57534e;
}
.stage {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1.5px 6px;
    border-radius: 3px;
    font-size: 6.5pt;
    font-weight: 500;
    white-space: nowrap;
}
.stage::before {
    content: "";
    width: 5px;
    height: 5px;
    border-radius: 50%;
}
.sa {
    background: #d1fae5;
    color: #065f46;
}
.sa::before {
    background: #059669;
}
.sn2 {
    background: #f1f0ee;
    color: #57534e;
}
.sn2::before {
    background: #a8a29e;
}
.sr {
    background: #fee2e2;
    color: #991b1b;
}
.sr::before {
    background: #ef4444;
}
.dt {
    font-size: 7.5pt;
    color: #444;
    white-space: nowrap;
}
.url {
    font-size: 6pt;
    color: #6366f1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.url a {
    color: #6366f1;
    text-decoration: none;
}
footer {
    margin-top: 3mm;
    padding-top: 2mm;
    border-top: 0.4pt solid #ddd;
    display: flex;
    justify-content: space-between;
    font-size: 6pt;
    color: #aaa;
}
@media screen {
    body {
        padding: 20px;
        background: #e5e5e5;
    }
    .page {
        background: #fff;
        padding: 12mm;
        box-shadow: 0 2px 20px rgba(0, 0, 0, 0.12);
        margin: 0 auto;
    }
    .btn {
        display: block;
        margin: 0 auto 16px;
        padding: 9px 22px;
        background: #1a1a1a;
        color: #fff;
        border: none;
        border-radius: 6px;
        font-family: inherit;
        font-size: 13px;
        cursor: pointer;
    }
    .btn:hover {
        background: #333;
    }
}
@media print {
    body,
    html {
        padding: 0;
        background: #fff;
    }
    .btn {
        display: none;
    }
}
.si { background: #dbeafe; color: #1e40af; }
.si::before { background: #3b82f6; }
`;

export function buildApplicationsReportHtml(
  jobs: JobListItem[],
  name: string,
  now = new Date(),
): string {
  const rows = [...jobs].sort((a, b) =>
    (b.appliedAt ?? "").localeCompare(a.appliedAt ?? ""),
  );
  const counts = new Map<Stage, number>();

  const body = rows
    .map((job, index) => {
      const stage = reportStage(job, now);
      counts.set(stage, (counts.get(stage) ?? 0) + 1);
      const badge = job.source === "linkedin" ? "bl" : "bx";
      return `<tr>
<td>${index + 1}</td>
<td class="pos">${escapeHtml(job.title)}</td>
<td class="co">${escapeHtml(job.employer)}</td>
<td><span class="badge ${badge}">${escapeHtml(isExtractorSourceId(job.source) ? sourceLabel(job.source) : job.source)}</span></td>
<td class="dt">${formatDate(job.appliedAt)}</td>
<td><span class="stage ${STAGES[stage].css}">${stage}</span></td>
<td class="url">${urlCell(job.applicationLink || job.jobUrl)}</td>
</tr>`;
    })
    .join("\n");

  const stats = [...counts]
    .map(
      ([stage, count]) =>
        `<span class="stat"><span class="dot" style="background: ${STAGES[stage].dot}"></span>${stage} <span class="sn">${count}</span></span>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Applications – ${escapeHtml(name)}</title>
<style>${CSS}</style>
</head>
<body>
<button class="btn" onclick="window.print()">Print / Save as PDF</button>
<div class="page">
<header>
<div><h1>Applications</h1></div>
<div class="meta">${escapeHtml(name)}<br />Exported ${formatDate(now.toISOString())} &nbsp;·&nbsp; newest first</div>
</header>
<div class="stats">${stats}<span class="stat" style="margin-left: auto; color: #999">${rows.length} entries in total</span></div>
<table>
<colgroup><col class="c0" /><col class="c1" /><col class="c2" /><col class="c3" /><col class="c4" /><col class="c5" /><col class="c6" /></colgroup>
<thead><tr><th>#</th><th>Position</th><th>Company</th><th>Source</th><th>Applied on</th><th>Status</th><th>URL</th></tr></thead>
<tbody>
${body}
</tbody>
</table>
<footer><span>JobOps</span><span>${rows.length} entries · sorted by application date, newest first</span></footer>
</div>
</body>
</html>`;
}
