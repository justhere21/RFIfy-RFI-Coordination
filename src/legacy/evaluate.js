import { readFileSync } from "node:fs";

const ANSWER_KEY_URL = new URL("../../demo3/data/answers/draft-answer-key.json", import.meta.url);

/** Lowercase words with a trailing plural "s" dropped, so "Passero Architects" matches "Passero Architect". */
const words = (value) =>
  String(value ?? "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));

/**
 * True when every word of the expected assignee appears in the AI's answer.
 * "Passero Architect (design team)" matches "Passero Architect"; a generic "Architect" does not.
 */
export function assigneeMatches(actual, expected) {
  const have = new Set(words(actual));
  const need = words(expected);
  return need.length > 0 && need.every((w) => have.has(w));
}

export function loadAnswerKey(url = ANSWER_KEY_URL) {
  const { cases = [] } = JSON.parse(readFileSync(url, "utf8"));
  return new Map(cases.map((entry) => [entry.rfi_id, entry]));
}

export function evaluateResult(triageResult, answerKey = loadAnswerKey()) {
  const expected = answerKey.get(triageResult.rfi_id);
  if (!expected) {
    return { status: "no_answer_key" };
  }

  const expectedTypes = [...new Set(expected.expected_conflict_types)];
  const actualTypes = [
    ...new Set(triageResult.flagged_conflicts.map((conflict) => conflict.conflict_type))
  ];
  const caught = expectedTypes.filter((type) => actualTypes.includes(type));
  const missed = expectedTypes.filter((type) => !actualTypes.includes(type));
  const falseFlags = actualTypes.filter((type) => !expectedTypes.includes(type));


  const mustBlock = expectedTypes.length > 0 || expected.requires_clarification;
  const gateViolation = mustBlock && triageResult.approval_status === "Approved";

  let classification;
  if (expectedTypes.length === 0 && falseFlags.length === 0) {
    classification = ["Correct Pass"];
  } else {
    classification = [];
    if (caught.length) classification.push("Caught");
    if (missed.length) classification.push("Missed");
    if (falseFlags.length) classification.push("False Flag");
  }

  return {
    status: "evaluated",
    classification,
    expected_conflict_types: expectedTypes,
    caught,
    missed,
    false_flags: falseFlags,
    requires_clarification: expected.requires_clarification,
    gate_violation: gateViolation,
    passed: missed.length === 0 && falseFlags.length === 0 && !gateViolation,
    // Scored separately from `passed`, so adding assignees to a key doesn't change earlier PASS/FAIL results.
    assignee: expected.expected_assignee
      ? {
          expected: expected.expected_assignee,
          actual: triageResult.current_assignee ?? null,
          match: assigneeMatches(triageResult.current_assignee, expected.expected_assignee)
        }
      : null,
    rationale: expected.rationale
  };
}
