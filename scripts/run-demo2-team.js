import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { LAB_DATASET_ID, ROOT, serialize, validateDemo2 } from "./lib/demo2-data.js";
import { TEAM_TEXT_ONLY_PROFILE } from "./lib/demo2-team-data.js";
import { validateRfi } from "../src/legacy/validate.js";
import { processRfi } from "../src/legacy/pipeline.js";

const INPUT = path.join(ROOT, "demo2/data/prepared/synthetic/model-inputs.json");
const RESULTS = path.join(ROOT, "demo2/results/lab-selected-tc");
const EXPECTED_IDS = Array.from({ length: 10 }, (_, index) => `TC-${String(index + 1).padStart(2, "0")}`);
const USAGE = "Usage: npm run evaluate:team -- --check | --run <unique-run-name>";

function options(args) {
  if (args.length === 1 && args[0] === "--check") return { check: true };
  if (args.length === 2 && args[0] === "--run" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(args[1])) {
    return { check: false, run: args[1] };
  }
  throw new Error(USAGE);
}

export function checkTeamRunInputs(bytes) {
  const entries = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, ""));
  if (!Array.isArray(entries) || entries.length !== 10) throw new Error("Expected the ten TC-01 through TC-10 inputs.");
  const ids = [];
  const warnings = [];
  for (const [index, entry] of entries.entries()) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
        Object.keys(entry).some((key) => !["input_profile", "rfi", "daily_reports"].includes(key)) ||
        entry.input_profile !== TEAM_TEXT_ONLY_PROFILE || !Array.isArray(entry.daily_reports) || entry.daily_reports.length) {
      throw new Error(`Input ${index + 1} is not a supported text-only TC envelope.`);
    }
    const checked = validateRfi(entry.rfi, entry.daily_reports, { inputProfile: entry.input_profile });
    if (!checked.valid) throw new Error(`Invalid TC input ${index + 1}: ${serialize(checked.errors)}`);
    ids.push(entry.rfi.rfi_id);
    warnings.push(...checked.warnings.map((warning) => ({ rfi_id: entry.rfi.rfi_id, ...warning })));
  }
  if (new Set(ids).size !== 10 || [...ids].sort().join(",") !== EXPECTED_IDS.join(",")) {
    throw new Error("The input must contain each ID TC-01 through TC-10 exactly once.");
  }
  return { entries, warnings };
}

export async function runTeamEvaluation({
  args = process.argv.slice(2), inputFile = INPUT, resultsRoot = RESULTS, triage, logger = console
} = {}) {
  try {
    const config = options(args);
    const selectedDefault = path.resolve(inputFile) === path.resolve(INPUT);
    if (selectedDefault && !validateDemo2().valid) throw new Error("Selected Lab inputs are stale; review the source and run npm run prepare-demo2.");
    const datasetId = selectedDefault ? LAB_DATASET_ID : null;
    const bytes = fs.readFileSync(inputFile);
    const { entries, warnings } = checkTeamRunInputs(bytes);
    if (config.check) {
      const report = { valid: true, dataset_id: datasetId, input_file: path.relative(ROOT, inputFile), input_profile: TEAM_TEXT_ONLY_PROFILE, cases: entries.length, warnings, model_called: false, files_written: false };
      logger.log(serialize(report));
      return { exitCode: 0, report };
    }
    const directory = path.join(resultsRoot, config.run);
    if (fs.existsSync(directory)) throw new Error(`Run '${config.run}' already exists. Use a new run name to preserve both runs.`);
    fs.mkdirSync(resultsRoot, { recursive: true });
    fs.mkdirSync(directory);
    const manifest = {
      run_id: config.run,
      dataset_id: datasetId,
      started_at: new Date().toISOString(),
      input_profile: TEAM_TEXT_ONLY_PROFILE,
      input_file: path.relative(ROOT, inputFile),
      input_sha256: createHash("sha256").update(bytes).digest("hex"),
      rfi_ids: entries.map((entry) => entry.rfi.rfi_id),
      scoring: "Not scored automatically: the separate Lab key preserves team labels, and its mapping to the application output schema is not reviewed. No answer key is loaded by this runner.",
      limitations: "Dates, submitters and daily reports are not supplied. Results do not verify elapsed time, report reconciliation or human approval history.",
      warnings
    };
    fs.writeFileSync(path.join(directory, "run-manifest.json"), serialize(manifest));
    const records = [];
    for (const entry of entries) {
      const record = await processRfi(entry, {
        answerKey: new Map(),
        resultsDir: directory,
        ...(triage ? { triage } : {})
      });
      records.push(record);
      logger.log(`${record.key}: ${record.status}`);
    }
    const summary = {
      run_id: config.run,
      dataset_id: datasetId,
      input_profile: TEAM_TEXT_ONLY_PROFILE,
      cases: records.length,
      triaged: records.filter((record) => record.status === "triaged").length,
      errors: records.filter((record) => record.status !== "triaged").length,
      scored: false,
      results_directory: path.relative(ROOT, directory)
    };
    fs.writeFileSync(path.join(directory, "run-summary.json"), serialize(summary));
    logger.log(serialize(summary));
    return { exitCode: summary.errors ? 1 : 0, report: summary, records };
  } catch (error) {
    logger.error(error.message);
    return { exitCode: 1 };
  }
}

if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = (await runTeamEvaluation()).exitCode;
}
