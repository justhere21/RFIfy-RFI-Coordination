import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import {
  ROOT, SOURCE, OUTPUT, buildDemo2Dataset, prepareDemo2, validateDemo2, serialize
} from "../scripts/lib/demo2-data.js";
import { processQueue } from "../src/legacy/pipeline.js";
import { renderPrompt } from "../src/legacy/triage.js";
import { TEAM_TEXT_ONLY_PROFILE, validateRfi } from "../src/legacy/validate.js";

const expected = [
  ["TC-01", "P.S. 80 - QUEENS", "Window updates", "Design", "Lead Architect", "None"],
  ["TC-02", "PORT RICHMOND SCHOOL", "Playground upgrade", "Scope", "Civil Engineer", "Scope Variance"],
  ["TC-03", "P.S. 56 - STATEN ISLAND", "Security and electrical upgrade", "Design", "Electrical Engineer", "Safety Rule Issue"],
  ["TC-04", "Seattle Permit Log", "Building a new house", "Approved", "Design Coordinator", "None"],
  ["TC-05", "Seattle Permit Log", "Water drainage check", "Corrections Required", "Civil Engineer", "Height Mismatch"],
  ["TC-06", "J.H.S. 50 - BROOKLYN", "Building structural support", "Design", "Structural Engineer", "Structural Mismatch"],
  ["TC-07", "P.S. 96 - BRONX", "Parapet wall repairs", "Design", "General Contractor", "Schedule Delay"],
  ["TC-08", "Seattle Permit Log", "Energy and AC check", "Corrections Required", "Mechanical Engineer", "HVAC Mismatch"],
  ["TC-09", "Seattle Permit Log", "House structure plan check", "Corrections Required", "Structural Engineer", "Structural Mismatch"],
  ["TC-10", "Seattle Permit Log", "City zoning height check", "Corrections Required", "Zoning Specialist", "Height Mismatch"]
];
const source = () => JSON.parse(fs.readFileSync(path.join(ROOT, SOURCE), "utf8"));
const peerSource = () => JSON.parse(fs.readFileSync(path.join(ROOT, "demo2/data/peer_agencies"), "utf8"));
const prepared = () => buildDemo2Dataset();
const temporaryDirectory = (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "selected-lab-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
};

test("active model inputs contain the selected ten cases, with source text preserved and missing evidence left absent", () => {
  const batch = source();
  const peer = peerSource();
  const files = prepared();
  const inputs = files["model-inputs.json"];
  assert.equal(batch.dataset_id, "demo2-lab-selected-tc-v1");
  assert.equal(batch.provenance, "team_provided_case_summaries");
  assert.equal(inputs.length, 10);
  assert.equal(peer.length, 10);
  assert.deepEqual(inputs.map(({ rfi }) => [rfi.rfi_id, rfi.project_id, rfi.title]), expected.map((row) => row.slice(0, 3)));
  assert.deepEqual(files["daily-reports.json"], []);
  assert.equal(files["manifest.json"].counts.model_inputs, 10);
  for (const [index, entry] of inputs.entries()) {
    assert.deepEqual(Object.keys(entry).sort(), ["daily_reports", "input_profile", "rfi"]);
    assert.equal(entry.input_profile, TEAM_TEXT_ONLY_PROFILE);
    assert.deepEqual(entry.rfi, batch.cases[index].rfi);
    assert.equal(peer[index].id, entry.rfi.rfi_id);
    assert.equal(entry.rfi.description, peer[index].description);
    assert.notEqual(entry.rfi.description, entry.rfi.title);
    assert.deepEqual(entry.daily_reports, []);
    assert.deepEqual(entry.rfi.linked_daily_report_ids, []);
    assert.equal(Object.hasOwn(entry.rfi, "submitted_by"), false);
    assert.equal(Object.hasOwn(entry.rfi, "date_submitted"), false);
    assert.equal(validateRfi(entry.rfi, [], { inputProfile: entry.input_profile }).valid, true);
    assert.equal(validateRfi(entry.rfi, []).valid, false);
    assert.equal(entry.rfi.rfi_id.startsWith("SYN2-"), false);
  }
  assert.equal(inputs[3].rfi.rfi_id, "TC-04");
  assert.equal(inputs[4].rfi.rfi_id, "TC-05");
  assert.notEqual(inputs[3].rfi.description, inputs[4].rfi.description);
  assert.doesNotMatch(serialize(inputs), /"(?:expected_[^"]+|status|assignee|conflict|answer_key|correct_answer)"\s*:/);
});

test("all ten expanded descriptions retain their source identity, agency, topic and exact source-byte hash", () => {
  const peerFile = "demo2/data/peer_agencies";
  const peerBytes = fs.readFileSync(path.join(ROOT, peerFile));
  const peer = JSON.parse(peerBytes.toString("utf8"));
  const provenance = JSON.parse(fs.readFileSync(path.join(ROOT, "demo2/data/source/lab-case-provenance.json"), "utf8"));
  assert.equal(provenance.dataset_id, source().dataset_id);
  assert.equal(provenance.description_source.file, peerFile);
  assert.equal(provenance.description_source.commit, "3b393643ee7e5ad1ad8b838c26673e5259a9a2ce");
  assert.equal(provenance.description_source.sha256, createHash("sha256").update(peerBytes).digest("hex"));
  assert.deepEqual(provenance.description_source.excluded_answer_fields, ["assignee", "status", "conflict"]);
  assert.equal(provenance.cases.length, 10);
  for (const [index, entry] of provenance.cases.entries()) {
    const row = peer[index];
    assert.equal(entry.rfi_id, row.id);
    assert.equal(entry.input_title, expected[index][2]);
    assert.equal(entry.input_detail_level, "team_supplied_expanded_description");
    assert.equal(entry.verified_public_record, false);
    assert.deepEqual(entry.additional_description_source, {
      file: peerFile,
      source_pointer: `/${index}`,
      source_id: row.id,
      source_project: row.project,
      source_agency: row.source,
      source_topic: row.topic
    });
  }
});

test("selected Lab answers preserve all supplied labels without silent output-vocabulary mapping", () => {
  const key = JSON.parse(fs.readFileSync(path.join(ROOT, "demo2/data/answers/lab-answer-key.json"), "utf8"));
  assert.equal(key.dataset_id, source().dataset_id);
  assert.equal(key.label_status, "team_supplied_expected_answers");
  assert.deepEqual(key.success_threshold, { correct_items: 8, total_items: 10 });
  assert.equal(key.automatic_scoring, false);
  assert.equal(key.output_label_mapping_status, "not_reviewed");
  assert.deepEqual(key.cases.map((entry) => [
    entry.rfi_id, entry.project, entry.title,
    entry.expected_status, entry.expected_assignee, entry.expected_conflict
  ]), expected);
});

test("selected preparation rejects label leakage, duplicate or incomplete cases, invalid metadata and injected report evidence", () => {
  for (const mutate of [
    (batch) => { batch.answer_key = {}; },
    (batch) => { batch.cases[0].expected_status = "Approved"; },
    (batch) => { batch.cases[0].rfi.expected_assignee = "Engineer"; },
    (batch) => { batch.cases[0].rfi.conflict = "None"; },
    (batch) => { batch.cases[1].rfi.rfi_id = batch.cases[0].rfi.rfi_id; },
    (batch) => { batch.cases.pop(); },
    (batch) => { batch.cases[0].rfi.description = "  "; },
    (batch) => { batch.cases[0].rfi.date_submitted = "2026-02-30"; },
    (batch) => { batch.cases[0].rfi.linked_daily_report_ids = ["UNSUPPLIED"]; },
    (batch) => { batch.cases[0].daily_reports = [{ report_id: "UNSUPPLIED" }]; }
  ]) {
    const batch = source();
    mutate(batch);
    assert.throws(() => buildDemo2Dataset(serialize(batch)));
  }
});

test("selected preparation regenerates exactly and validation detects stale content without repairing it", (t) => {
  const directory = temporaryDirectory(t);
  const before = fs.readFileSync(path.join(ROOT, SOURCE));
  const peerFile = path.join(ROOT, "demo2/data/peer_agencies");
  const peerBefore = fs.readFileSync(peerFile);
  const keyFile = path.join(ROOT, "demo2/data/answers/lab-answer-key.json");
  const keyBefore = fs.readFileSync(keyFile);
  prepareDemo2({ directory });
  assert.equal(validateDemo2({ directory }).valid, true);
  const once = Object.fromEntries(fs.readdirSync(directory).map((name) => [name, fs.readFileSync(path.join(directory, name), "utf8")]));
  prepareDemo2({ directory });
  for (const [name, bytes] of Object.entries(once)) assert.equal(fs.readFileSync(path.join(directory, name), "utf8"), bytes);
  const inputFile = path.join(directory, "model-inputs.json");
  const entries = JSON.parse(fs.readFileSync(inputFile, "utf8"));
  entries[5].rfi.title = "Unreviewed replacement case";
  fs.writeFileSync(inputFile, serialize(entries));
  const changed = fs.readFileSync(inputFile);
  assert.equal(validateDemo2({ directory }).valid, false);
  assert.deepEqual(fs.readFileSync(inputFile), changed);
  assert.deepEqual(fs.readFileSync(path.join(ROOT, SOURCE)), before);
  assert.deepEqual(fs.readFileSync(peerFile), peerBefore);
  assert.deepEqual(fs.readFileSync(keyFile), keyBefore);
});

test("the selected ten inputs reach offline fake triage with their actual case text and no answers", async (t) => {
  const calls = [];
  const inputs = prepared()["model-inputs.json"];
  const peer = peerSource();
  const originalRead = fs.readFileSync;
  t.mock.method(fs, "readFileSync", function (file, ...args) {
    assert.doesNotMatch(String(file), /demo2[\\/]data[\\/]answers[\\/]/, "text-only runtime must not read a scoring key by default");
    return originalRead.call(this, file, ...args);
  });
  const records = await processQueue(inputs, {
    resultsDir: temporaryDirectory(t),
    triage: async (rfi, reports, options) => {
      const prompt = renderPrompt(rfi, reports, options);
      calls.push({ rfi, reports, options, prompt });
      return { prompt, raw: "{}", result: {
        rfi_id: rfi.rfi_id, current_assignee: "General Contractor", approval_status: "Pending Review",
        flagged_conflicts: [], recommended_action: "Request supporting records before making a decision."
      } };
    }
  });
  assert.equal(calls.length, 10);
  assert.deepEqual(calls.map(({ rfi }) => rfi), inputs.map(({ rfi }) => rfi));
  assert.ok(records.every(({ status, evaluation }) => status === "triaged" && evaluation.status === "no_answer_key"));
  for (const [index, call] of calls.entries()) {
    assert.deepEqual(call.reports, []);
    assert.equal(call.options.inputProfile, TEAM_TEXT_ONLY_PROFILE);
    assert.match(call.prompt, /Text-only evaluation context/);
    assert.match(call.prompt, /Submitted By: Not supplied/);
    assert.match(call.prompt, /Date Submitted: Not supplied/);
    assert.equal(call.rfi.description, peer[index].description);
    assert.ok(call.prompt.includes(`Description: ${peer[index].description}`));
    assert.doesNotMatch(call.prompt, /"(?:expected_[^"]+|answer_key|correct_answer|status|assignee|conflict)"\s*:/);
  }
  assert.match(calls[5].prompt, /J\.H\.S\. 50 - BROOKLYN/);
  assert.match(calls[9].prompt, /City zoning height check/);
  assert.doesNotMatch(calls.map(({ prompt }) => prompt).join("\n"), /Brick Glue Color|Roof Steel Beams|expected_status|expected_assignee|expected_conflict/);
  assert.equal(fs.existsSync(path.join(ROOT, OUTPUT, "model-inputs.json")), true);
});
