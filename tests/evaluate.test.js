/** Scoring rules for one triage result against an answer key case. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evaluateResult } from "../src/evaluate.js";
import { formatSummary } from "../src/report.js";
import { Directory } from "../src/directory.js";
import { DIRECTORY_SEED_FILE } from "../src/config.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rfi-eval-"));
const directory = new Directory(path.join(tmp, "directory.json"), { seedFile: DIRECTORY_SEED_FILE, autoAdd: false });
const out = (types, extra = {}) => ({ rfi_id: "X", current_assignee: "Passero Architect", approval_status: types.length ? "Conflict Flagged" : "Approved", recommended_action: "", flagged_conflicts: types.map((t) => ({ conflict_type: t, severity: "M", details: "", evidence_refs: [] })), ...extra });
const key = (types, extra = {}) => ({ rfi_id: "X", expected_conflict_types: types, requires_clarification: false, expected_assignee: "Passero Architect", ...extra });

test("caught, missed and false flags", () => {
  const e = evaluateResult(out(["Cost Impact", "Scope Variance"]), key(["Cost Impact", "Schedule Mismatch"]), { directory });
  assert.deepEqual(e.caught, ["Cost Impact"]);
  assert.deepEqual(e.missed, ["Schedule Mismatch"]);
  assert.deepEqual(e.false_flags, ["Scope Variance"]);
  assert.deepEqual(e.classification, ["Caught", "Missed", "False Flag"]);
  assert.equal(e.passed, false);
});

test("a duplicated flag type counts once", () => {
  const e = evaluateResult(out(["Cost Impact", "Cost Impact"]), key(["Cost Impact"]), { directory });
  assert.deepEqual(e.caught, ["Cost Impact"]);
  assert.equal(e.passed, true);
});

test("correct pass and the approval gate", () => {
  assert.deepEqual(evaluateResult(out([]), key([]), { directory }).classification, ["Correct Pass"]);
  const gate = evaluateResult(out(["Cost Impact"], { approval_status: "Approved" }), key(["Cost Impact"]), { directory });
  assert.equal(gate.gate_violation, true);
  assert.equal(gate.passed, false);
});

test("clarification first: held and sent back to the submitter", () => {
  const k = key([], { requires_clarification: true, expected_assignee: "Javen" });
  const good = evaluateResult(out([], { approval_status: "Pending Review", current_assignee: "Javen" }), k, { directory });
  assert.equal(good.clarification.handled, true);
  assert.equal(good.fully_correct, true);
  const approved = evaluateResult(out([], { approval_status: "Approved", current_assignee: "Javen" }), k, { directory });
  assert.equal(approved.gate_violation, true);
  assert.equal(approved.clarification.handled, false);
  const wrongParty = evaluateResult(out([], { approval_status: "Pending Review", current_assignee: "Passero Architect" }), k, { directory });
  assert.equal(wrongParty.passed, true); // flags and gate are right...
  assert.equal(wrongParty.clarification.handled, false); // ...but it went to the wrong party
  assert.equal(wrongParty.fully_correct, false);
});

test("assignee compared by exact directory name, aliases included", () => {
  const e = evaluateResult(out([], { current_assignee: "Christa Construction" }), key([], { expected_assignee: "Christa CMA" }), { directory });
  assert.equal(e.assignee.match, true);
  assert.equal(evaluateResult(out([], { current_assignee: "Architect" }), key([]), { directory }).assignee.match, false);
});

test("evidence: expected reference numbers cited in the flags", () => {
  const o = out(["Labor Discrepancy"]);
  o.flagged_conflicts[0].evidence_refs = ["9adb3676-865f-453a-85db-3fd98e043bfc", "5571db2c-f21f-4d5e-8af5-5f926d099d4b"];
  const e = evaluateResult(o, key(["Labor Discrepancy"], { expected_evidence: ["9adb3676-865f-453a-85db-3fd98e043bfc", "5571db2c-f21f4d5e-8af5-5f926d099d4b", "e724cbe8-615c-4015-a5b8-f2156cd264bb"] }), { directory });
  assert.equal(e.evidence.found.length, 2); // a reference that lost a hyphen still counts
  assert.deepEqual(e.evidence.missing, ["e724cbe8-615c-4015-a5b8-f2156cd264bb"]);
  assert.equal(e.evidence.recall, 2 / 3);
  assert.equal(e.fully_correct, false);
});

test("no answer key and determinism", () => {
  assert.deepEqual(evaluateResult(out([]), undefined), { status: "no_answer_key" });
  const a = evaluateResult(out(["Cost Impact"]), key(["Cost Impact", "Scope Variance"]), { directory });
  const b = evaluateResult(out(["Cost Impact"]), key(["Cost Impact", "Scope Variance"]), { directory });
  assert.deepEqual(a, b);
});

test("summary arithmetic", () => {
  const recs = [
    { evaluation: evaluateResult(out(["Cost Impact"]), key(["Cost Impact"]), { directory }) },
    { evaluation: evaluateResult(out([]), key(["Cost Impact"]), { directory }) },
    { evaluation: evaluateResult(out([], { current_assignee: "Javen", approval_status: "Pending Review" }), key([], { requires_clarification: true, expected_assignee: "Javen" }), { directory }) }
  ];
  const s = formatSummary(recs);
  assert.match(s, /Passed \(flags \+ gate\):\s+2 of 3\s+\(67%\)/);
  assert.match(s, /Assignee matches:\s+3 of 3/);
  assert.match(s, /Clarification handled:\s+1 of 1/);
  assert.match(s, /With missed issues:\s+1/);
});
