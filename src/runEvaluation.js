/**
 * runEvaluation.js
 * Runs the AI on an evaluation set and scores it against its answer key.
 * Each run uses its own state folder under data/eval-state/, loaded fresh with
 * the sample daily logs, so evaluation RFIs never reach the live app.
 *
 * Usage (from the root folder):
 *   node src/runEvaluation.js                     both sets
 *   node src/runEvaluation.js test                one set (test | benchmark)
 *   node src/runEvaluation.js test --repeat 5     run 5 times and report how much the AI varies
 *   node src/runEvaluation.js --rescore           re-score the last saved outputs (no AI calls)
 *
 * Reproducibility
 *   - Scoring is deterministic: the same AI outputs and answer key always give
 *     the same metrics. --rescore recomputes them from the saved outputs.
 *   - Every run records a fingerprint: the model, its settings, and a hash of
 *     each input (prompt, answer key, RFIs, logs, directory, scoring code).
 *     Two runs with the same fingerprint differ only because of the AI.
 *   - The AI runs at temperature 0 (GEMINI_TEMPERATURE, GEMINI_SEED to change),
 *     but Gemini does not promise identical output, so --repeat measures it.
 *
 * Needs GEMINI_API_KEY (RFI_FAKE_AI=1 runs the offline stand-in, which only
 * checks the plumbing; its scores mean nothing).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { RfiApp } from "./pipeline.js";
import { Directory } from "./directory.js";
import { EVAL_SETS, EVAL_STATE_DIR, SAMPLE_UPLOADS_DIR, PROMPT_FILE, DIRECTORY_SEED_FILE } from "./config.js";
import { formatReport } from "./report.js";
import { evaluateResult, loadAnswerKeys } from "./evaluate.js";
import { readJson, writeJson, nowIso } from "./store.js";

const LOG_FOLDER = path.join(SAMPLE_UPLOADS_DIR, "1_marcus_collins_gc_daily_logs");
const SCORING_FILES = ["evaluate.js", "report.js", "match.js", "rfiMetrics.js"].map((f) => new URL(`./${f}`, import.meta.url));

const hashFiles = (files) => {
  const h = crypto.createHash("sha256");
  for (const f of files) h.update(fs.readFileSync(f));
  return h.digest("hex").slice(0, 12);
};
const logFiles = () => fs.readdirSync(LOG_FOLDER).filter((f) => f.endsWith(".json")).sort().map((f) => path.join(LOG_FOLDER, f));

/** What a run used. Equal fingerprints mean any difference in results came from the model. */
export function fingerprint(setName, model) {
  const set = EVAL_SETS[setName];
  const fake = process.env.RFI_FAKE_AI === "1";
  return {
    set: setName,
    model: model ?? (fake ? "Offline stand-in (not AI)" : process.env.GEMINI_MODEL || "gemini-flash-latest"),
    settings: fake ? {} : { temperature: Number(process.env.GEMINI_TEMPERATURE ?? 0), seed: process.env.GEMINI_SEED ? Number(process.env.GEMINI_SEED) : null },
    inputs: {
      prompt: hashFiles([PROMPT_FILE]),
      answer_key: hashFiles([set.key]),
      rfis: hashFiles([set.rfis]),
      daily_logs: hashFiles(logFiles()),
      directory: hashFiles([DIRECTORY_SEED_FILE]),
      scoring_code: hashFiles(SCORING_FILES)
    }
  };
}

const fingerprintLines = (fp) => [
  `Model: ${fp.model}${fp.settings.temperature !== undefined ? ` · temperature ${fp.settings.temperature} · seed ${fp.settings.seed ?? "none"}` : ""}`,
  `Inputs: prompt ${fp.inputs.prompt} · answer key ${fp.inputs.answer_key} · RFIs ${fp.inputs.rfis} · logs ${fp.inputs.daily_logs} · directory ${fp.inputs.directory} · scoring ${fp.inputs.scoring_code}`
].join("\n");

async function runOnce(setName, { triage, stateDir }) {
  const set = EVAL_SETS[setName];
  fs.rmSync(stateDir, { recursive: true, force: true });
  const app = new RfiApp({ stateDir, mode: "eval", triage, answerKeyFiles: [{ file: set.key, set: setName }] });
  const gc = app.directory.gcPeople()[0];
  app.submit(gc, { log_files: logFiles().map((f) => ({ name: path.basename(f), text: fs.readFileSync(f, "utf8") })) });
  app.submit(gc, { rfi_files: [{ name: path.basename(set.rfis), text: JSON.stringify({ rfis: readJson(set.rfis).rfis }) }] });
  await app.drain();
  const records = app.listRecords();
  const model = [...new Set(records.map((r) => r.model).filter(Boolean))].join(", ") || null;
  const run = {
    fingerprint: fingerprint(setName, model),
    ran_at: nowIso(),
    results: records.map((r) => ({ key: r.key, status: r.status, model: r.model ?? null, error: r.error ?? null, triage_result: r.triage_result ?? null, evaluation: r.evaluation ?? null }))
  };
  writeJson(path.join(stateDir, "run.json"), run);
  return run;
}

const asRecords = (run) => run.results.map((r) => ({ ...r }));

/** Re-scores saved outputs with the current answer key and scoring code. No AI calls. */
export function rescoreRun(run, { stateDir }) {
  const set = EVAL_SETS[run.fingerprint.set];
  const key = loadAnswerKeys([{ file: set.key, set: run.fingerprint.set }]);
  const current = fingerprint(run.fingerprint.set).inputs;
  const directory = new Directory(path.join(stateDir, "directory.json"), { seedFile: DIRECTORY_SEED_FILE, autoAdd: false });
  return {
    ...run,
    rescored_at: nowIso(),
    // The outputs are the original run's; only the answer key and scoring code are current.
    fingerprint: { ...run.fingerprint, inputs: { ...run.fingerprint.inputs, answer_key: current.answer_key, scoring_code: current.scoring_code } },
    results: run.results.map((r) => ({ ...r, evaluation: r.triage_result ? evaluateResult(r.triage_result, key.get(r.key), { directory }) : r.evaluation }))
  };
}

/** How much repeated runs agree, per RFI and overall. */
export function stabilityReport(runs) {
  const keys = runs[0].results.map((r) => r.key);
  const lines = [`Stability across ${runs.length} runs (same fingerprint: ${new Set(runs.map((r) => JSON.stringify(r.fingerprint))).size === 1 ? "yes" : "NO, inputs changed between runs"})`, "-".repeat(60)];
  let steady = 0;
  for (const key of keys) {
    const outs = runs.map((run) => run.results.find((r) => r.key === key));
    const flags = outs.map((o) => (o?.triage_result?.flagged_conflicts ?? []).map((c) => c.conflict_type).sort().join("+") || "none");
    const assignees = outs.map((o) => o?.triage_result?.current_assignee ?? "—");
    const passes = outs.filter((o) => o?.evaluation?.passed).length;
    const top = (list) => { const c = {}; list.forEach((x) => { c[x] = (c[x] ?? 0) + 1; }); const [v, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return { v, n }; };
    const f = top(flags), a = top(assignees);
    if (f.n === runs.length && a.n === runs.length) steady++;
    lines.push(`${key.padEnd(10)} flags same in ${f.n}/${runs.length} (${f.v}) · assignee same in ${a.n}/${runs.length} (${a.v}) · passed ${passes}/${runs.length}`);
  }
  const perRun = runs.map((run) => run.results.filter((r) => r.evaluation?.passed).length);
  const mean = perRun.reduce((s, n) => s + n, 0) / perRun.length;
  lines.push("", `Passed per run: ${perRun.join(", ")} of ${keys.length} (mean ${mean.toFixed(2)}, range ${Math.min(...perRun)}–${Math.max(...perRun)})`,
    `RFIs with identical flags and assignee in every run: ${steady} of ${keys.length}`);
  return lines.join("\n");
}

export async function runEvaluation(setNames = Object.keys(EVAL_SETS), { triage = null, stateRoot = EVAL_STATE_DIR, repeat = 1, rescore = false } = {}) {
  const sections = [];
  for (const name of setNames) {
    const set = EVAL_SETS[name];
    if (!set) throw new Error(`Unknown evaluation set "${name}". Choose from: ${Object.keys(EVAL_SETS).join(", ")}`);
    const runs = [];
    if (rescore) {
      const dir = path.join(stateRoot, name);
      if (!fs.existsSync(path.join(dir, "run.json"))) throw new Error(`No saved run for "${name}" yet. Run it first.`);
      const rescored = rescoreRun(readJson(path.join(dir, "run.json")), { stateDir: dir });
      writeJson(path.join(dir, "rescored.json"), rescored);
      runs.push(rescored);
    } else {
      for (let i = 1; i <= repeat; i++) {
        const dir = repeat > 1 ? path.join(stateRoot, name, `run-${i}`) : path.join(stateRoot, name);
        runs.push(await runOnce(name, { triage, stateDir: dir }));
      }
      // --rescore reads the set's run.json, so keep the last repeat there too.
      if (repeat > 1) writeJson(path.join(stateRoot, name, "run.json"), runs.at(-1));
    }
    const last = runs.at(-1);
    const title = `RFI Triage – Evaluation: ${set.label}${rescore ? " (re-scored from saved outputs)" : ""}`;
    const report = [formatReport(asRecords(last), { title, ranAt: rescore ? `${last.ran_at} (outputs) · re-scored ${last.rescored_at}` : last.ran_at }), fingerprintLines(last.fingerprint)].join("\n");
    sections.push(repeat > 1 ? `${report}\n\n${stabilityReport(runs)}` : report);
  }
  const combined = sections.join("\n\n");
  fs.mkdirSync(stateRoot, { recursive: true });
  fs.writeFileSync(path.join(stateRoot, "latest_report.txt"), combined);
  return combined;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const repeatAt = args.indexOf("--repeat");
  const repeat = repeatAt >= 0 ? Number(args[repeatAt + 1]) : 1;
  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 20) { console.error("--repeat needs a whole number from 1 to 20"); process.exit(1); }
  const sets = args.filter((a, i) => !a.startsWith("-") && (repeatAt < 0 || i !== repeatAt + 1));
  runEvaluation(sets.length ? sets : undefined, { repeat, rescore: args.includes("--rescore") })
    .then((report) => console.log(report))
    .catch((error) => { console.error(error.message); process.exitCode = 1; });
}
