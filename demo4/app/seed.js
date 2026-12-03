
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { RfiApp } from "../../src/pipeline.js";
import { SAMPLE_UPLOADS_DIR, STATE_DIR } from "../../src/config.js";

const STEPS = [
  { folder: "1_marcus_collins_gc_daily_logs", person: "marcus-collins", kind: "logs" },
  { folder: "2_carrie_wen_javen", person: "carrie-wen", kind: "rfis" },
  { folder: "3_robert_martin_lmc_plumbing", person: "robert-martin", kind: "rfis" },
  { folder: "4_marcus_collins_on_behalf_of_javen", person: "marcus-collins", kind: "rfis" }
];

if (process.argv.includes("--reset")) {
  fs.rmSync(STATE_DIR, { recursive: true, force: true });
  console.log("Cleared", STATE_DIR);
}

const app = new RfiApp();
const SEED_PASSWORD = process.env.SEED_PASSWORD || "rfi-demo-2026";
const given = [];
for (const p of app.directory.people) if (!app.directory.hasPassword(p.id)) { app.directory.setPassword(p.id, SEED_PASSWORD); given.push(p.name); }
if (given.length) console.log(`Password "${SEED_PASSWORD}" set for: ${given.join(", ")}`);
for (const step of STEPS) {
  const dir = path.join(SAMPLE_UPLOADS_DIR, step.folder);
  const files = fs.readdirSync(dir).filter((f) => /\.(json|csv)$/i.test(f)).sort().map((name) => ({ name, text: fs.readFileSync(path.join(dir, name), "utf8") }));
  const person = app.directory.person(step.person);
  const submission = app.submit(person, step.kind === "logs" ? { log_files: files } : { rfi_files: files });
  console.log(`${person.name}: ${files.map((f) => f.name).join(", ")}`);
  for (const f of submission.log_files) console.log(`  log file ${f.name}: ${f.ok ? JSON.stringify(f.counts) : f.errors.map((e) => `${e.field} ${e.message}`).join("; ")}`);
  for (const i of submission.items) console.log(`  ${i.rfi_id}: ${i.result}${i.message ? ` (${i.message})` : ""}`);
  await app.drain();
}
for (const r of app.listRecords()) {
  console.log(`${r.key.padEnd(9)} ${r.status.padEnd(8)} ${(r.company ?? "").padEnd(14)} flags: ${(r.triage_result?.flagged_conflicts ?? []).map((c) => c.conflict_type).join(", ") || "none"} · suggested reviewer: ${r.recommendation?.reviewer ?? "—"}${r.recommendation?.missing_information?.length ? ` · missing: ${r.recommendation.missing_information.join("; ")}` : ""}${r.error ? ` · ERROR ${r.error}` : ""}`);
}
