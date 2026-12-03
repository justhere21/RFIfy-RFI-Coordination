/**
 * Every RFI the app ships with, checked against the cost-of-delay formula,
 * plus agreement between the upload schema and the calculator on money text.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../src/csv.js";
import { checkRfiMetrics, parseCurrencyToCents } from "../src/rfiMetrics.js";
import { rfiSchema } from "../src/validate.js";
import { EVAL_SETS, SAMPLE_UPLOADS_DIR } from "../src/config.js";

function allRfis() {
  const out = [];
  for (const [set, s] of Object.entries(EVAL_SETS)) for (const r of JSON.parse(fs.readFileSync(s.rfis, "utf8")).rfis) out.push({ source: set, rfi: r });
  for (const folder of fs.readdirSync(SAMPLE_UPLOADS_DIR)) {
    for (const f of fs.readdirSync(path.join(SAMPLE_UPLOADS_DIR, folder))) {
      const file = path.join(SAMPLE_UPLOADS_DIR, folder, f);
      if (f.endsWith(".csv")) for (const { values } of parseCsv(fs.readFileSync(file, "utf8")).records) out.push({ source: f, rfi: { ...values, Schedule_Delay_Days: Number(values.Schedule_Delay_Days) } });
      else if (f.endsWith(".json") && !f.startsWith("raken")) for (const r of JSON.parse(fs.readFileSync(file, "utf8")).rfis) out.push({ source: f, rfi: r });
    }
  }
  return out;
}

test("every shipped RFI's Total_Delay_Cost equals days × overhead + fix", () => {
  const rfis = allRfis();
  assert.ok(rfis.length >= 41, `expected all 41 RFIs, found ${rfis.length}`);
  for (const { source, rfi } of rfis) {
    const days = rfi.Schedule_Delay_Days;
    const expected = days * parseCurrencyToCents(rfi.Daily_Overhead_Cost, "o") + parseCurrencyToCents(rfi.Direct_Fix_Cost, "f");
    const m = checkRfiMetrics(rfi);
    assert.equal(parseCurrencyToCents(m.total_delay_cost, "t"), expected, `${source} ${rfi.RFI_ID}`);
    assert.equal(parseCurrencyToCents(rfi.Total_Delay_Cost, "t"), expected, `${source} ${rfi.RFI_ID}: uploaded total is wrong`);
    assert.ok(!m.warnings.some((w) => w.code === "total_delay_cost_mismatch"), `${source} ${rfi.RFI_ID}`);
  }
});

test("benchmark Days_To_Answer: the 13 known wrong values are caught", () => {
  const bench = JSON.parse(fs.readFileSync(EVAL_SETS.benchmark.rfis, "utf8")).rfis;
  const flagged = bench.filter((r) => checkRfiMetrics(r).warnings.some((w) => w.code === "days_to_answer_mismatch")).map((r) => r.RFI_ID);
  assert.deepEqual(flagged, ["RFI-007", "RFI-008", "RFI-010", "RFI-011", "RFI-013", "RFI-014", "RFI-016", "RFI-017", "RFI-019", "RFI-020", "RFI-022", "RFI-023", "RFI-025"]);
});

test("the upload schema and the calculator agree on money text", () => {
  const pattern = new RegExp(rfiSchema.properties.Daily_Overhead_Cost.pattern);
  const samples = ["$1,200.00", "$1,200", "1200", "$0", "$0.5", "1,234,567.89", "$12,00", "$1,2,00", "1,0000", "$1.234", "-$5", "$ 5", "abc", ".5"];
  for (const v of samples) {
    let parses = true;
    try { parseCurrencyToCents(v, "x"); } catch { parses = false; }
    // The calculator also accepts a space after $ and a leading-dot amount; the schema is stricter for uploads.
    if (pattern.test(v)) assert.ok(parses, `schema accepts ${v} but the calculator refuses it`);
    else if (!["$ 5", ".5"].includes(v)) assert.ok(!parses, `calculator accepts ${v} but the schema refuses it`);
  }
});
