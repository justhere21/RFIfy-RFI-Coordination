import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { processRfi, processQueue, queueRfi, getRecord } from "../src/legacy/pipeline.js";
import { assertValidOutput, TEAM_TEXT_ONLY_PROFILE, validateRfi } from "../src/legacy/validate.js";
import { renderPrompt } from "../src/legacy/triage.js";
import { splitUpload } from "../src/legacy/upload.js";
import { buildDemo2Dataset } from "../scripts/lib/demo2-data.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const inputs = () => readJson("demo2/data/prepared/team-tc/ready-inputs.json");
const syntheticInputs = () => buildDemo2Dataset(JSON.stringify(
  readJson("demo2/data/source/archive/syn2-smoke-cases.json")
), { sourceFile: "demo2/data/source/archive/syn2-smoke-cases.json" })["model-inputs.json"];
function temporaryDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "demo2-text-only-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
const fakeTriage = (calls) => async (rfi, reports, options) => {
  calls.push({ rfi, reports, options });
  const result = {
    rfi_id: rfi.rfi_id,
    current_assignee: "General Contractor",
    approval_status: "Pending Review",
    flagged_conflicts: [],
    recommended_action: "Offline adapter test; a human must review missing context."
  };
  assertValidOutput(result, rfi.rfi_id);
  return { prompt: renderPrompt(rfi, reports, options), raw: JSON.stringify(result), result };
};

test("all ten prepared envelopes reach fake triage through both supported batch shapes without changing source", async (t) => {
  const sourceFile = path.join(root, "demo2/data/synthetic");
  const sourceBefore = fs.readFileSync(sourceFile);
  const before = JSON.stringify(inputs());
  for (const makePayload of [(rows) => rows, (rows) => ({ rfis: rows, daily_reports: [] })]) {
    const calls = [];
    const { rfis, dailyReports } = splitUpload(makePayload(inputs()));
    assert.equal(rfis.length, 10);
    assert.deepEqual(dailyReports, []);
    const records = await processQueue(rfis, {
      triage: fakeTriage(calls), answerKey: new Map(), resultsDir: temporaryDirectory(t)
    });
    assert.equal(calls.length, 10);
    assert.ok(records.every(({ status, input_profile, evaluation }) =>
      status === "triaged" && input_profile === TEAM_TEXT_ONLY_PROFILE && evaluation.status === "no_answer_key"));
    assert.deepEqual(records.map(({ key }) => key), inputs().map(({ rfi }) => rfi.rfi_id));
    for (const call of calls) {
      assert.deepEqual(call.reports, []);
      assert.equal(call.options.inputProfile, TEAM_TEXT_ONLY_PROFILE);
      assert.doesNotMatch(JSON.stringify(call.rfi), /"(?:status|assignee|conflict|expected_conflict_types|rationale)"/);
      assert.equal("date_submitted" in call.rfi, false);
      assert.equal("submitted_by" in call.rfi, false);
    }
  }
  assert.equal(JSON.stringify(inputs()), before);
  assert.deepEqual(fs.readFileSync(sourceFile), sourceBefore);
});

test("the same ten missing-metadata RFIs remain invalid under the standard contract", async (t) => {
  const calls = [];
  const records = await processQueue(inputs().map(({ rfi }) => rfi), {
    dailyReportPool: [], triage: fakeTriage(calls), answerKey: new Map(), resultsDir: temporaryDirectory(t)
  });
  assert.equal(calls.length, 0);
  assert.ok(records.every(({ status, validation }) => status === "invalid" && !validation.valid));
});

test("a single envelope survives upload parsing and queued storage with its profile", async (t) => {
  const input = inputs()[0];
  const resultsDir = temporaryDirectory(t);
  assert.deepEqual(splitUpload(input), { rfis: [input], dailyReports: [] });
  queueRfi(input, input.rfi.rfi_id, resultsDir);
  const queued = getRecord(input.rfi.rfi_id, resultsDir);
  assert.equal(queued.input_profile, TEAM_TEXT_ONLY_PROFILE);
  assert.deepEqual(queued.rfi, input.rfi);
  assert.deepEqual(queued.input_envelope, input);
  const calls = [];
  const record = await processRfi(queued.input_envelope, {
    triage: fakeTriage(calls), answerKey: new Map(), resultsDir
  });
  assert.equal(record.status, "triaged");
  assert.equal(calls[0].options.inputProfile, TEAM_TEXT_ONLY_PROFILE);
});

test("invalid profiles, annotation leakage, supplied invalid dates, and reports are rejected before triage", async (t) => {
  const mutations = [
    (input) => { input.input_profile = "unknown-profile"; },
    (input) => { input.input_profile = null; },
    (input) => { input.expected_status = "Approved"; },
    (input) => { input.rfi.assignee = "Engineer"; },
    (input) => { input.rfi.date_submitted = "2026-02-30"; },
    (input) => { input.rfi.submitted_by = "  "; },
    (input) => { input.rfi.project_id = "  "; },
    (input) => { input.rfi.spec_section = "  "; },
    (input) => { input.daily_reports = [{}]; },
    (input) => { input.daily_reports = null; },
    (input) => { input.rfi.linked_daily_report_ids = ["UNSUPPLIED"]; }
  ];
  const calls = [];
  for (const mutate of mutations) {
    const input = inputs()[0];
    mutate(input);
    const record = await processRfi(input, {
      triage: fakeTriage(calls), answerKey: new Map(), resultsDir: temporaryDirectory(t)
    });
    assert.equal(record.status, "invalid", JSON.stringify(input));
  }
  assert.equal(calls.length, 0);
  const minimal = { rfi_id: "MINIMAL", title: "Test", description: "Text only" };
  assert.equal(validateRfi(minimal, [], { inputProfile: TEAM_TEXT_ONLY_PROFILE }).valid, true);
  assert.equal(validateRfi({ ...minimal, date_submitted: "2026-10-21" }, [], { inputProfile: TEAM_TEXT_ONLY_PROFILE }).valid, true);
});

test("strict envelopes use their supplied reports while raw RFIs resolve their supplied pool", async (t) => {
  const input = syntheticInputs()[0];
  const calls = [];
  const resultsDir = temporaryDirectory(t);
  const envelope = await processRfi(input, {
    dailyReportPool: [], triage: fakeTriage(calls), answerKey: new Map(), resultsDir
  });
  assert.equal(envelope.status, "triaged");
  assert.deepEqual(calls[0].reports, input.daily_reports);
  const raw = await processRfi(input.rfi, {
    dailyReportPool: input.daily_reports, triage: fakeTriage(calls), answerKey: new Map(), resultsDir
  });
  assert.equal(raw.status, "triaged");
  assert.deepEqual(calls[1].reports, input.daily_reports);
  const unlinked = await processRfi({ rfi: input.rfi, daily_reports: [] }, {
    dailyReportPool: input.daily_reports, triage: fakeTriage(calls), answerKey: new Map(), resultsDir
  });
  assert.equal(unlinked.status, "invalid");
  assert.equal(calls.length, 2);
});

test("text-only prompts disclose unavailable metadata and never print undefined or invent dates", () => {
  const input = inputs()[0];
  const prompt = renderPrompt(input.rfi, [], { inputProfile: input.input_profile });
  assert.match(prompt, /Submitted By: Not supplied/);
  assert.match(prompt, /Date Submitted: Not supplied/);
  assert.match(prompt, /Text-only evaluation context/);
  assert.match(prompt, /cannot verify RFI–log conflicts or elapsed time/);
  assert.doesNotMatch(prompt, /undefined|\d{4}-\d{2}-\d{2}/);
  assert.match(renderPrompt({ rfi_id: "MINIMAL", title: "Test", description: "Text only" }, [], {
    inputProfile: TEAM_TEXT_ONLY_PROFILE
  }), /Project: Not supplied/);
});
