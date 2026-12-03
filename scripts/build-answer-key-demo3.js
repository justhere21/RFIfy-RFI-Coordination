/**
 * Builds a DRAFT answer key for the demo3 benchmark from the RFI data itself.
 *
 *   node scripts/build-answer-key-demo3.js            (writes the key; refuses to overwrite)
 *   node scripts/build-answer-key-demo3.js --force    (overwrites an existing key)
 *   node scripts/build-answer-key-demo3.js --input <file> --output <file>
 *
 * The key never comes from the AI's own output. It is built from:
 *   - Rules applied to the structured fields (delay days, costs, assigned reviewer)
 *   - Drafted Scope Variance calls (SCOPE_CALLS below), which a person must review
 *
 * Only information the AI is shown is used to decide expected flags: the RFI
 * fields and Simple_Problem. Simple_Answer and Date_Closed are not sent to the
 * AI, so they are not used to decide flags.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? path.resolve(args[i + 1]) : fallback;
};
const INPUT = option("--input", path.join(ROOT, "demo3", "data", "rfi_demo3_benchmark_easy_25.json"));
const OUTPUT = option("--output", path.join(ROOT, "demo3", "data", "answers", "draft-answer-key.json"));
const FORCE = args.includes("--force");

/* ---------- drafted Scope Variance calls (review these) ----------
   Scope Variance: "Built structures, materials, or tasks deviate from the
   planned or contracted scope, or the RFI describes work that falls outside
   the contract documents." Judged on Simple_Problem only. */
const SCOPE_CALLS = [
  {
    match: (rfi) => rfi.RFI_ID === "RFI-001",
    scope: true,
    confidence: "high",
    reason: "Proposes using the equipment's built-in pumps instead of the traps shown on the plans: a substitution that deviates from the drawn design."
  },
  {
    match: (rfi) => rfi.RFI_ID === "RFI-002",
    scope: false,
    confidence: "high",
    reason: "Asks for a missing dimension (wall depth for the spouts). A basic clarification; nothing deviates from the planned scope."
  },
  {
    match: (rfi) => rfi.RFI_ID === "RFI-003",
    scope: false,
    confidence: "medium",
    reason: "Asks whether to remove the existing cooler so the new unit fits in its place. Removing the old unit is implied by installing the replacement there, not a change of scope. Judgment call: flip to true if removal was excluded from the contract."
  },
  {
    match: (rfi) => rfi.RFI_ID === "RFI-004",
    scope: false,
    confidence: "medium",
    requires_clarification: true,
    reason: "The question is garbled (\"andow low can we drop the hallway ceiling?\"), so the next step is clarification from the subcontractor, not a scope call. Judgment call: if the typo is fixed in the benchmark, set requires_clarification to false and decide scope on the corrected text."
  },
  {
    match: (rfi) => rfi.RFI_ID === "RFI-005",
    scope: false,
    confidence: "medium",
    reason: "Gas and cold water lines clash with the main duct: a trade coordination clash (Cost Impact and Schedule Mismatch cover its effects), not a change of scope."
  },
  {
    match: (rfi) => /^Zone \d Wall Framing & Pipe Clearance$/.test(rfi.Title ?? ""),
    scope: false,
    confidence: "medium",
    reason: "Wall studs conflict with pipe openings: a coordination clash between framing and plumbing. The RFI doesn't propose different work; the added steel headers appear only in the answer, which the AI doesn't see. Same call for all 20 zone RFIs."
  }
];

/* ---------- rules on the structured fields ---------- */

const cents = (value) => {
  if (typeof value !== "string") return 0;
  const text = value.trim().replace(/^\$\s*/, "").replace(/,/g, "");
  return /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : 0;
};

function buildCase(rfi) {
  const expected = [];
  const why = [];

  const delay = Number.isInteger(rfi.Schedule_Delay_Days) ? rfi.Schedule_Delay_Days : 0;
  const fix = cents(rfi.Direct_Fix_Cost);

  if (delay > 0) {
    expected.push("Schedule Mismatch");
    why.push(`Schedule Mismatch: Schedule_Delay_Days is ${delay}.`);
  }
  if (delay > 0 || fix > 0) {
    expected.push("Cost Impact");
    why.push(`Cost Impact: ${[delay > 0 && `${delay} delay day(s)`, fix > 0 && `direct fix cost ${rfi.Direct_Fix_Cost}`].filter(Boolean).join(" and ")}.`);
  }

  const call = SCOPE_CALLS.find((c) => c.match(rfi));
  if (call?.scope) expected.push("Scope Variance");
  why.push(call
    ? `Scope Variance ${call.scope ? "expected" : "not expected"} (drafted, ${call.confidence} confidence): ${call.reason}`
    : "Scope Variance: NO DRAFTED CALL. Decide and add one to SCOPE_CALLS.");

  why.push("Labor Discrepancy: not expected; the RFI gives no labor figures and no daily log content is available.");

  // Clarification first means the RFI goes back to the subcontractor; otherwise to the assigned reviewer.
  const requiresClarification = call?.requires_clarification === true;
  why.push(requiresClarification
    ? "requires_clarification: true; the question must be clarified before it can be answered, so the expected assignee is the subcontractor."
    : "requires_clarification: false; the RFI was answered directly without a clarification round.");

  return {
    rfi_id: rfi.RFI_ID,
    expected_conflict_types: expected,
    requires_clarification: requiresClarification,
    expected_assignee: (requiresClarification ? rfi.Subcontractor : rfi.Assigned_Reviewer) ?? null,
    rationale: why.join(" "),
    review_status: call ? "draft" : "needs_decision",
    scope_variance_confidence: call?.confidence ?? null
  };
}

/* ---------- run ---------- */

const rfis = JSON.parse(fs.readFileSync(INPUT, "utf8").replace(/^\uFEFF/, ""));
if (!Array.isArray(rfis)) throw new Error(`${INPUT} must contain an array of RFIs`);

const ids = new Set();
for (const rfi of rfis) {
  if (!rfi?.RFI_ID) throw new Error("Every RFI needs an RFI_ID");
  if (ids.has(rfi.RFI_ID)) throw new Error(`Duplicate RFI_ID ${rfi.RFI_ID}`);
  ids.add(rfi.RFI_ID);
}

if (fs.existsSync(OUTPUT) && !FORCE) {
  console.error(`${path.relative(ROOT, OUTPUT)} already exists. It may contain reviewed decisions.\nRe-run with --force to overwrite it.`);
  process.exit(1);
}

const key = {
  description: "Draft answer key for the demo3 easy benchmark, built from the RFI fields plus drafted Scope Variance calls. Review every entry before relying on evaluation results.",
  source: path.relative(ROOT, INPUT),
  generated_at: new Date().toISOString(),
  rules: {
    "Schedule Mismatch": "Schedule_Delay_Days > 0",
    "Cost Impact": "Schedule_Delay_Days > 0 or Direct_Fix_Cost > 0",
    "Scope Variance": "Only when the RFI itself proposes work that differs from the documents (e.g. a substitution); not for clarifications or coordination clashes. Drafted per case; see each rationale.",
    "Labor Discrepancy": "Never expected (no labor data or daily logs)",
    requires_clarification: "false unless drafted per case (RFI-004)",
    expected_assignee: "Assigned_Reviewer, or the Subcontractor when clarification comes first"
  },
  cases: rfis.map(buildCase)
};

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, JSON.stringify(key, null, 2) + "\n");

const count = (type) => key.cases.filter((c) => c.expected_conflict_types.includes(type)).length;
console.log(`Wrote ${key.cases.length} cases to ${path.relative(ROOT, OUTPUT)}`);
for (const type of ["Schedule Mismatch", "Cost Impact", "Scope Variance", "Labor Discrepancy"]) {
  console.log(`  ${type.padEnd(18)} expected in ${count(type)}`);
}
const undecided = key.cases.filter((c) => c.review_status === "needs_decision").map((c) => c.rfi_id);
if (undecided.length) console.log(`  No Scope Variance call for: ${undecided.join(", ")}`);
console.log("Every case is marked review_status: \"draft\". Review them before trusting PASS/FAIL.");
