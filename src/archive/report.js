/** Short names so several flags fit in one column. Unknown types are shown as is. */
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

export const reportHeader = [
  "RFI".padEnd(16) + "RESULT".padEnd(10) + "AI STATUS".padEnd(20) +
    "CAUGHT".padEnd(22) + "MISSED".padEnd(22) + "FALSE FLAGS".padEnd(22) + "GATE VIOLATION".padEnd(16) + "ASSIGNEE",
  "-".repeat(150)
].join("\n");

export function formatRow(record) {
  const evaluation = record.evaluation ?? {};
  const lines = [
    cell(record.key, 16) +
      cell(statusOf(record), 10) +
      cell(record.triage_result?.approval_status, 20) +
      cell(list(evaluation.caught), 22) +
      cell(list(evaluation.missed), 22) +
      cell(list(evaluation.false_flags), 22) +
      cell(evaluation.gate_violation ? "YES" : "—", 16) +
      (evaluation.assignee ? (evaluation.assignee.match ? "OK" : `MISS: ${evaluation.assignee.actual ?? "none"}`) : "—")
  ];
  if (record.status === "invalid") {
    for (const error of record.validation?.errors ?? []) {
      lines.push(`  ↳ ${error.code} ${error.field}: ${error.message}`);
    }
  }
  if (record.error) lines.push(`  ↳ ${record.error}`);
  return lines.join("\n");
}

export function formatSummary(records) {
  const count = (predicate) => records.filter(predicate).length;
  return [
    "Summary",
    "-------",
    `RFIs:                ${records.length}`,
    `Triaged:             ${count((r) => r.status === "triaged")}`,
    `Queued:              ${count((r) => r.status === "queued")}`,
    `Passed:              ${count((r) => r.evaluation?.passed)}`,
    `With missed issues:  ${count((r) => r.evaluation?.missed?.length)}`,
    `With false flags:    ${count((r) => r.evaluation?.false_flags?.length)}`,
    `Gate violations:     ${count((r) => r.evaluation?.gate_violation)}`,
    `Assignee matches:    ${count((r) => r.evaluation?.assignee?.match)} of ${count((r) => r.evaluation?.assignee)}`,
    `Invalid input:       ${count((r) => r.status === "invalid")}`,
    `Errors:              ${count((r) => r.status === "error")}`
  ].join("\n");
}

export function formatReport(records) {
  return [
    "RFI Triage – Evaluation vs Answer Key",
    "Flags: SCHED = Schedule Mismatch, COST = Cost Impact, SCOPE = Scope Variance, LABOR = Labor Discrepancy",
    "",
    reportHeader,
    ...records.map(formatRow),
    "",
    formatSummary(records),
    ""
  ].join("\n");
}
