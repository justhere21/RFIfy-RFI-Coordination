import { serialize } from "./lib/demo2-data.js";
import { TEAM_TEXT_ONLY_PROFILE, prepareTeamCases, validateTeamCases } from "./lib/demo2-team-data.js";

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--check")) {
    throw new Error("Usage: npm run prepare-demo2-team -- [--check]");
  }
  let report;
  if (args.length) {
    const checked = validateTeamCases({ inputProfile: TEAM_TEXT_ONLY_PROFILE });
    if (!checked.valid) throw new Error(`Team-case compatibility artifacts are missing or stale; review source changes and rerun preparation:\n${serialize(checked.errors)}`);
    report = checked.report;
  } else report = prepareTeamCases({ inputProfile: TEAM_TEXT_ONLY_PROFILE });
  const { source_records, blocked_records, ready_inputs } = report.summary;
  console.log(`${args.length ? "Verified reproducible" : "Prepared"} ${TEAM_TEXT_ONLY_PROFILE} artifacts for ${source_records} team source records: ${blocked_records} blocked, ${ready_inputs} ready text-only model inputs.`);
  console.log(`Text-only import readiness is ${report.import_ready ? "structurally ready" : "blocked"}; full canonical readiness remains ${report.canonical_import_ready ? "structurally ready" : "blocked"}. No source records were changed, missing metadata invented, annotations finalized, or models called.${args.length ? " No files written." : ""}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
