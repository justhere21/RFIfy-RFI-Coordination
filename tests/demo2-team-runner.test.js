import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import test from "node:test";
import { ROOT } from "../scripts/lib/demo2-data.js";
import { checkTeamRunInputs, runTeamEvaluation } from "../scripts/run-demo2-team.js";

const quiet = { log() {}, error() {} };
const sourceFile = path.join(ROOT, "demo2/data/synthetic");
const inputFile = path.join(ROOT, "demo2/data/prepared/synthetic/model-inputs.json");

test("team runner preflight checks ten inputs offline and writes nothing", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tc-preflight-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let called = false;
  const before = fs.readFileSync(sourceFile);
  const result = await runTeamEvaluation({ args: ["--check"], resultsRoot: directory, logger: quiet, triage: async () => { called = true; } });
  assert.equal(result.exitCode, 0);
  assert.equal(result.report.cases, 10);
  assert.equal(result.report.model_called, false);
  assert.equal(called, false);
  assert.deepEqual(fs.readdirSync(directory), []);
  assert.deepEqual(fs.readFileSync(sourceFile), before);
});

test("two named offline injected runs retain separate outputs and never load a scoring key", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tc-runner-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let calls = 0;
  const received = [];
  const triage = async (rfi) => {
    calls++;
    received.push(rfi);
    return { prompt: "Injected offline test", raw: "{}", result: {
      rfi_id: rfi.rfi_id, current_assignee: "General Contractor", approval_status: "Pending Review",
      flagged_conflicts: [], recommended_action: "Request the missing context for human review."
    } };
  };
  for (const run of ["run-1", "run-2"]) {
    const result = await runTeamEvaluation({ args: ["--run", run], resultsRoot: directory, triage, logger: quiet });
    assert.equal(result.exitCode, 0);
    assert.equal(result.report.triaged, 10);
    assert.equal(result.report.scored, false);
    assert.equal(result.records.every((record) => record.evaluation.status === "no_answer_key"), true);
    assert.equal(fs.readdirSync(path.join(directory, run)).filter((name) => name.endsWith("_results.json")).length, 10);
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, run, "run-manifest.json"), "utf8"));
    assert.equal(manifest.input_file, "demo2/data/prepared/synthetic/model-inputs.json");
    assert.equal(manifest.input_sha256, createHash("sha256").update(fs.readFileSync(inputFile)).digest("hex"));
    assert.deepEqual(received.slice(-10), JSON.parse(fs.readFileSync(inputFile, "utf8")).map(({ rfi }) => rfi));
    assert.equal(received.at(-10).project_id, "P.S. 80 - QUEENS");
    assert.equal(received.at(-1).title, "City zoning height check");
  }
  assert.equal(calls, 20);
  const repeated = await runTeamEvaluation({ args: ["--run", "run-1"], resultsRoot: directory, triage, logger: quiet });
  assert.equal(repeated.exitCode, 1);
  assert.equal(calls, 20);
});

test("team preflight rejects incomplete coverage, unknown profiles, and answer-key fields", () => {
  const original = JSON.parse(fs.readFileSync(inputFile, "utf8"));
  for (const mutate of [
    (rows) => rows.pop(),
    (rows) => { rows[1].rfi.rfi_id = rows[0].rfi.rfi_id; },
    (rows) => { rows[0].input_profile = "unknown"; },
    (rows) => { rows[0].expected_status = "Approved"; },
    (rows) => { rows[0].rfi.conflict = "None"; }
  ]) {
    const rows = structuredClone(original);
    mutate(rows);
    assert.throws(() => checkTeamRunInputs(Buffer.from(JSON.stringify(rows))));
  }
});
