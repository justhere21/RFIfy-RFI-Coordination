/** Plain-text evaluation report. */
const SHORT = { "Schedule Mismatch": "SCHED", "Cost Impact": "COST", "Scope Variance": "SCOPE", "Labor Discrepancy": "LABOR" };
const list = (values = []) => (values.length ? values.map((v) => SHORT[v] ?? v).join(", ") : "—");

/** Pads to a column width, cutting long text with "…" so columns stay aligned. */
const cell = (value, width) => {
  const text = String(value ?? "—");
  return (text.length >= width ? text.slice(0, width - 2) + "…" : text).padEnd(width);
};

function statusOf(record) {
  if (record.status === "queued") return "QUEUED";
  if (record.status === "invalid") return "INVALID";
  if (record.status === "error") return "ERROR";
  if (!record.evaluation || record.evaluation.status === "no_answer_key") return "NO KEY";
  return record.evaluation.passed ? "PASS" : "FAIL";
}

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : "—");

export const reportHeader = [
  "RFI".padEnd(12) + "RESULT".padEnd(8) + "AI STATUS".padEnd(18) + "CAUGHT".padEnd(20) + "MISSED".padEnd(16) +
    "FALSE FLAGS".padEnd(16) + "GATE".padEnd(6) + "ASSIGNEE".padEnd(34) + "EVIDENCE".padEnd(10) + "ALL OK",
  "-".repeat(150)
].join("\n");

export function formatRow(record) {
  const e = record.evaluation ?? {};
  const assignee = e.assignee ? (e.assignee.match ? `OK ${e.assignee.actual}` : `MISS: ${e.assignee.actual ?? "none"}`) : "—";
  const evidence = e.evidence ? `${e.evidence.found.length}/${e.evidence.expected.length}` : "—";
  const lines = [
    cell(record.key, 12) + cell(statusOf(record), 8) + cell(record.triage_result?.approval_status, 18) +
      cell(list(e.caught), 20) + cell(list(e.missed), 16) + cell(list(e.false_flags), 16) +
      cell(e.gate_violation ? "YES" : "—", 6) + cell(assignee, 34) + cell(evidence, 10) + (e.status === "evaluated" ? (e.fully_correct ? "YES" : "no") : "—")
  ];
  if (record.status === "invalid") for (const error of record.validation?.errors ?? []) lines.push(`  ↳ ${error.code} ${error.field}: ${error.message}`);
  if (record.error) lines.push(`  ↳ ${record.error}`);
  if (e.clarification && !e.clarification.handled) lines.push("  ↳ needs clarification first, but was not held and sent back to the submitter");
  if (e.evidence?.missing.length) lines.push(`  ↳ evidence not cited: ${e.evidence.missing.join(", ")}`);
  return lines.join("\n");
}

export function formatSummary(records) {
  const count = (p) => records.filter(p).length;
  const evaluated = records.filter((r) => r.evaluation?.status === "evaluated");
  const withEvidence = evaluated.filter((r) => r.evaluation.evidence);
  const evFound = withEvidence.reduce((s, r) => s + r.evaluation.evidence.found.length, 0);
  const evExpected = withEvidence.reduce((s, r) => s + r.evaluation.evidence.expected.length, 0);
  const clar = evaluated.filter((r) => r.evaluation.clarification);
  return [
    "Summary",
    "-------",
    `RFIs:                    ${records.length}`,
    `Evaluated:               ${evaluated.length}`,
    `Passed (flags + gate):   ${count((r) => r.evaluation?.passed)} of ${evaluated.length}  (${pct(count((r) => r.evaluation?.passed), evaluated.length)})`,
    `Fully correct:           ${count((r) => r.evaluation?.fully_correct)} of ${evaluated.length}`,
    `With missed issues:      ${count((r) => r.evaluation?.missed?.length)}`,
    `With false flags:        ${count((r) => r.evaluation?.false_flags?.length)}`,
    `Gate violations:         ${count((r) => r.evaluation?.gate_violation)}`,
    `Assignee matches:        ${count((r) => r.evaluation?.assignee?.match)} of ${count((r) => r.evaluation?.assignee)}`,
    `Clarification handled:   ${clar.filter((r) => r.evaluation.clarification.handled).length} of ${clar.length}`,
    `Evidence cited:          ${evFound} of ${evExpected} expected references (${pct(evFound, evExpected)})`,
    `Invalid input:           ${count((r) => r.status === "invalid")}`,
    `Errors:                  ${count((r) => r.status === "error")}`
  ].join("\n");
}

export function formatReport(records, { title = "RFI Triage – Evaluation vs Answer Key", model = null, ranAt = null } = {}) {
  return [
    title,
    [model && `Model: ${model}`, ranAt && `Run: ${ranAt}`].filter(Boolean).join(" · "),
    "Flags: SCHED = Schedule Mismatch, COST = Cost Impact, SCOPE = Scope Variance, LABOR = Labor Discrepancy",
    "PASS = flags and approval gate correct. ALL OK = also the right assignee, clarification handling and evidence.",
    "",
    reportHeader,
    ...records.map(formatRow),
    "",
    formatSummary(records),
    ""
  ].join("\n");
}
