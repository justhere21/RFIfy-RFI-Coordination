/**
 * evaluate.js
 * Scores one triage result against an answer key case.
 *
 *   passed        - every expected flag caught, no false flags, and no
 *                   "Approved" on an RFI that must be held (unchanged rule,
 *                   so older results stay comparable)
 *   assignee      - the AI's current_assignee is the expected party
 *                   (compared by exact directory name)
 *   clarification - for RFIs that need clarification first: not Approved and
 *                   assigned back to the submitting company
 *   evidence      - share of expected_evidence reference numbers cited in
 *                   the flags (only for cases that list expected_evidence)
 *   fully_correct - passed + assignee + clarification + all evidence cited
 */
import fs from "node:fs";
import { readJson, normName } from "./store.js";
import { refKey } from "./logs.js";

/** Loads one or more answer key files into a Map of rfi_id -> case (later files win). */
export function loadAnswerKeys(files = []) {
  const map = new Map();
  for (const { file, set } of files) {
    if (!fs.existsSync(file)) continue;
    for (const entry of readJson(file).cases ?? []) map.set(entry.rfi_id, { ...entry, set });
  }
  return map;
}

function sameParty(actual, expected, directory) {
  if (!actual || !expected) return false;
  const a = directory?.companyName(actual) ?? actual;
  const e = directory?.companyName(expected) ?? expected;
  return normName(a) === normName(e);
}

export function evaluateResult(triageResult, expected, { directory } = {}) {
  if (!expected) return { status: "no_answer_key" };
  const expectedTypes = [...new Set(expected.expected_conflict_types ?? [])];
  const flags = triageResult.flagged_conflicts ?? [];
  const actualTypes = [...new Set(flags.map((c) => c.conflict_type))];
  const caught = expectedTypes.filter((t) => actualTypes.includes(t));
  const missed = expectedTypes.filter((t) => !actualTypes.includes(t));
  const falseFlags = actualTypes.filter((t) => !expectedTypes.includes(t));

  const mustBlock = expectedTypes.length > 0 || expected.requires_clarification;
  const gateViolation = mustBlock && triageResult.approval_status === "Approved";

  let classification;
  if (expectedTypes.length === 0 && falseFlags.length === 0) classification = ["Correct Pass"];
  else {
    classification = [];
    if (caught.length) classification.push("Caught");
    if (missed.length) classification.push("Missed");
    if (falseFlags.length) classification.push("False Flag");
  }

  const assignee = expected.expected_assignee
    ? { expected: expected.expected_assignee, actual: triageResult.current_assignee ?? null, match: sameParty(triageResult.current_assignee, expected.expected_assignee, directory) }
    : null;

  const clarification = expected.requires_clarification
    ? { handled: triageResult.approval_status !== "Approved" && (assignee ? assignee.match : true) }
    : null;

  let evidence = null;
  if (Array.isArray(expected.expected_evidence) && expected.expected_evidence.length) {
    const cited = new Set(flags.flatMap((c) => c.evidence_refs ?? []).map(refKey));
    const found = expected.expected_evidence.filter((r) => cited.has(refKey(r)));
    evidence = {
      expected: expected.expected_evidence,
      found,
      missing: expected.expected_evidence.filter((r) => !cited.has(refKey(r))),
      recall: found.length / expected.expected_evidence.length
    };
  }

  const passed = missed.length === 0 && falseFlags.length === 0 && !gateViolation;
  return {
    status: "evaluated",
    set: expected.set ?? null,
    classification,
    expected_conflict_types: expectedTypes,
    caught,
    missed,
    false_flags: falseFlags,
    requires_clarification: Boolean(expected.requires_clarification),
    gate_violation: gateViolation,
    passed,
    assignee,
    clarification,
    evidence,
    fully_correct: passed && (assignee?.match ?? true) && (clarification?.handled ?? true) && (!evidence || evidence.missing.length === 0),
    rationale: expected.rationale
  };
}
