/**
 * Evaluation metrics are reproducible:
 *  - the same outputs always give the same scores and report
 *  - re-scoring saved outputs gives the scores of the original run
 *  - the fingerprint changes when an input changes
 *  - the stability report counts disagreement between runs correctly
 * Uses stand-in triage functions and a temporary folder; no AI calls.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runEvaluation, fingerprint, stabilityReport } from "../src/runEvaluation.js";
import { readJson } from "../src/store.js";

process.env.RFI_FAKE_AI = "1";
const { fakeTriageRfi } = await import("../src/fakeTriage.js");
const tmpRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), "rfi-repro-"));
const withoutTimes = (report) => report.replace(/Run: .*\n/g, "").replace(/re-scored .*\n/g, "");

test("two runs with identical outputs give identical reports", async () => {
  const a = await runEvaluation(["test"], { triage: fakeTriageRfi, stateRoot: tmpRoot() });
  const b = await runEvaluation(["test"], { triage: fakeTriageRfi, stateRoot: tmpRoot() });
  assert.equal(withoutTimes(a), withoutTimes(b));
});

test("re-scoring saved outputs reproduces the original scores", async () => {
  const root = tmpRoot();
  await runEvaluation(["test", "benchmark"], { triage: fakeTriageRfi, stateRoot: root });
  for (const set of ["test", "benchmark"]) {
    const original = readJson(path.join(root, set, "run.json"));
    await runEvaluation([set], { stateRoot: root, rescore: true });
    const rescored = readJson(path.join(root, set, "rescored.json"));
    assert.deepEqual(rescored.results.map((r) => r.evaluation), original.results.map((r) => r.evaluation), set);
  }
});

test("repeat runs: stability report agrees when outputs are the same", async () => {
  const report = await runEvaluation(["test"], { triage: fakeTriageRfi, stateRoot: tmpRoot(), repeat: 3 });
  assert.match(report, /same fingerprint: yes/);
  assert.match(report, /Passed per run: (\d+), \1, \1 of 8/);
  assert.match(report, /identical flags and assignee in every run: 8 of 8/);
});

test("stability report counts disagreement between runs", () => {
  const run = (flags, assignee) => ({ fingerprint: { a: 1 }, results: [{ key: "RFI-1", triage_result: { flagged_conflicts: flags.map((t) => ({ conflict_type: t })), current_assignee: assignee }, evaluation: { passed: flags.length === 1 } }] });
  const r = stabilityReport([run(["Cost Impact"], "Javen"), run(["Cost Impact"], "Javen"), run([], "Passero Architect")]);
  assert.match(r, /flags same in 2\/3 \(Cost Impact\)/);
  assert.match(r, /assignee same in 2\/3 \(Javen\)/);
  assert.match(r, /Passed per run: 1, 1, 0 of 1 \(mean 0\.67, range 0–1\)/);
  assert.match(r, /every run: 0 of 1/);
});

test("the fingerprint identifies the inputs", () => {
  const a = fingerprint("test"), b = fingerprint("test");
  assert.deepEqual(a, b);
  assert.notEqual(fingerprint("benchmark").inputs.rfis, a.inputs.rfis);
  for (const k of ["prompt", "answer_key", "rfis", "daily_logs", "directory", "scoring_code"]) assert.match(a.inputs[k], /^[0-9a-f]{12}$/);
});
