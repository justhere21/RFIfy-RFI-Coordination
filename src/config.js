/**
 * config.js
 * Every folder the app reads or writes, in one place. Change APP_DIR if the
 * demo folder moves; everything else follows from it.
 *
 *   <root>/src/                 this code
 *   <root>/prompts/             triage_prompt.txt
 *   <root>/demo4/app/           server.js, seed.js, public/, schemas/, data/
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = fileURLToPath(new URL("../", import.meta.url));
export const APP_DIR = path.join(ROOT_DIR, "demo4", "app");
export const PROMPT_FILE = path.join(ROOT_DIR, "prompts", "triage_prompt.txt");

export const SCHEMAS_DIR = path.join(APP_DIR, "schemas");
export const PUBLIC_DIR = path.join(APP_DIR, "public");
export const DATA_DIR = path.join(APP_DIR, "data");

/** Shipped, read-only inputs. */
export const DIRECTORY_SEED_FILE = path.join(DATA_DIR, "directory.seed.json");
export const SAMPLE_UPLOADS_DIR = path.join(DATA_DIR, "sample_uploads");
export const EVAL_DIR = path.join(DATA_DIR, "eval");
/** Answer keys the evaluator loads, and the RFI files each one scores. */
export const EVAL_SETS = {
  test: { label: "Log-linked test set", rfis: path.join(EVAL_DIR, "rfi_test_set.json"), key: path.join(EVAL_DIR, "rfi_test_answer_key.json") },
  benchmark: { label: "Benchmark (25 RFIs, no linked logs)", rfis: path.join(EVAL_DIR, "rfi_benchmark_25.json"), key: path.join(EVAL_DIR, "draft-answer-key.json") }
};

/** Runtime state for the live app (created on first use). */
export const STATE_DIR = path.join(DATA_DIR, "state");
/** Runtime state for evaluation runs, kept apart so test RFIs never reach a dashboard. */
export const EVAL_STATE_DIR = path.join(DATA_DIR, "eval-state");

export function storePaths(stateDir = STATE_DIR) {
  return {
    stateDir,
    resultsDir: path.join(stateDir, "results"),
    filesDir: path.join(stateDir, "files"),
    logsFile: path.join(stateDir, "daily_logs.json"),
    directoryFile: path.join(stateDir, "directory.json"),
    notificationsFile: path.join(stateDir, "notifications.json"),
    submissionsFile: path.join(stateDir, "submissions.json")
  };
}
