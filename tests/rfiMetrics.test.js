/**
 * Cost of delay and days-to-answer.
 *   Total_Delay_Cost = Schedule_Delay_Days × Daily_Overhead_Cost + Direct_Fix_Cost
 * Money is calculated in whole cents, so results are exact.
 * Run: node --test test/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateTotalDelayCost, calculateDaysToAnswer, checkRfiMetrics, parseCurrencyToCents, formatCents, MetricInputError
} from "../src/rfiMetrics.js";

const total = (days, overhead, fix) => calculateTotalDelayCost({ Schedule_Delay_Days: days, Daily_Overhead_Cost: overhead, Direct_Fix_Cost: fix });
const throwsOn = (field, fn) => assert.throws(fn, (e) => e instanceof MetricInputError && e.field === field);

test("formula: days × daily overhead + direct fix cost", () => {
  assert.equal(total(3, "$1,200.00", "$0.00"), "$3,600.00");
  assert.equal(total(2, "$2,850.00", "$6,400.00"), "$12,100.00");
  assert.equal(total(1, "$1,200", "$1,250"), "$2,450.00");
  assert.equal(total(0, "$1,200.00", "$3,400.00"), "$3,400.00");
  assert.equal(total(0, "$1,200.00", "$0.00"), "$0.00");
  assert.equal(total(36500, "$1.00", "$0.00"), "$36,500.00");
});

test("whole-cent arithmetic has no floating-point drift", () => {
  assert.equal(total(3, "$0.10", "$0.20"), "$0.50"); // 0.1 × 3 + 0.2 in floats is 0.5000000000000001
  assert.equal(total(7, "$19.99", "$0.07"), "$140.00");
  assert.equal(total(1, "$0.01", "$0.01"), "$0.02");
});

test("currency text formats that are accepted", () => {
  assert.equal(parseCurrencyToCents("$1,234.56", "x"), 123456);
  assert.equal(parseCurrencyToCents("1234.5", "x"), 123450);
  assert.equal(parseCurrencyToCents(" $ 0.99 ", "x"), 99);
  assert.equal(parseCurrencyToCents(".5", "x"), 50);
  assert.equal(parseCurrencyToCents("$1,000,000", "x"), 100000000);
  assert.equal(parseCurrencyToCents(1250.75, "x"), 125075);
  assert.equal(parseCurrencyToCents(0, "x"), 0);
});

test("currency values that are rejected", () => {
  for (const bad of ["-$5", "$-5", "(500)", "1.234", "abc", "", "  ", "$", "5$", "$1,2,00", "$12,00", "1,0000", ",100"]) {
    throwsOn("Daily_Overhead_Cost", () => total(1, bad, "$0"));
  }
  for (const bad of [null, undefined, true, NaN, Infinity, -1, 0.1 + 0.2, {}]) {
    throwsOn("Direct_Fix_Cost", () => total(1, "$1", bad));
  }
});

test("schedule delay days must be a whole number from 0 to 36500", () => {
  assert.equal(total("12", "$100", "$0"), "$1,200.00");
  for (const bad of [-1, 2.5, "2.5", "two", null, undefined, true, 36501, "", "1e3"]) {
    throwsOn("Schedule_Delay_Days", () => total(bad, "$100", "$0"));
  }
});

test("zero delay days do not need a daily overhead", () => {
  assert.equal(calculateTotalDelayCost({ Schedule_Delay_Days: 0, Direct_Fix_Cost: "$3,400.00" }), "$3,400.00");
  assert.equal(calculateTotalDelayCost({ Schedule_Delay_Days: 0, Daily_Overhead_Cost: "", Direct_Fix_Cost: "$5" }), "$5.00");
  throwsOn("Daily_Overhead_Cost", () => calculateTotalDelayCost({ Schedule_Delay_Days: 2, Direct_Fix_Cost: "$5" }));
});

test("results too large to calculate exactly are refused", () => {
  throwsOn("Total_Delay_Cost", () => total(36500, "$900,000,000,000.00", "$0"));
});

test("very large totals are printed exactly", () => {
  assert.equal(formatCents(9007199254740991), "$90,071,992,547,409.91");
  assert.equal(formatCents(1), "$0.01");
  assert.equal(formatCents(100), "$1.00");
});

test("days to answer: calendar days", () => {
  const d = (sent, closed) => calculateDaysToAnswer({ Date_Sent: sent, Date_Closed: closed });
  assert.equal(d("2026-02-19", "2026-02-24"), 5);
  assert.equal(d("2026-02-19", "2026-02-19"), 0);
  assert.equal(d("2028-02-28", "2028-03-01"), 2); // leap year
  assert.equal(d("2026-03-07", "2026-03-09"), 2); // across the daylight-saving change
  assert.equal(d("2025-12-31", "2026-01-01"), 1);
  throwsOn("Date_Closed", () => d("2026-02-24", "2026-02-19"));
  throwsOn("Date_Sent", () => d("2026-02-30", "2026-03-01"));
  throwsOn("Date_Closed", () => d("2026-02-01", "03/01/2026"));
});

test("days to answer: business days", () => {
  const b = (sent, closed, holidays = []) => calculateDaysToAnswer({ Date_Sent: sent, Date_Closed: closed }, { mode: "business", holidays });
  assert.equal(b("2026-02-20", "2026-02-23"), 1); // Fri -> Mon
  assert.equal(b("2026-02-16", "2026-03-02"), 10); // two full weeks
  assert.equal(b("2026-02-21", "2026-02-22"), 0); // Sat -> Sun
  assert.equal(b("2026-02-16", "2026-02-20", ["2026-02-18"]), 3); // weekday holiday
  assert.equal(b("2026-02-16", "2026-02-20", ["2026-02-18", "2026-02-18"]), 3); // listed twice, counted once
  assert.equal(b("2026-02-16", "2026-02-20", ["2026-02-21"]), 4); // weekend holiday ignored
  assert.equal(b("2026-02-16", "2026-02-20", ["2026-02-16"]), 4); // holiday on the sent day isn't counted anyway
  throwsOn("holidays", () => b("2026-02-16", "2026-02-20", "2026-02-18"));
});

test("checkRfiMetrics recalculates and warns, never throws", () => {
  const ok = checkRfiMetrics({ Schedule_Delay_Days: 3, Daily_Overhead_Cost: "$1,200.00", Direct_Fix_Cost: "$0", Total_Delay_Cost: "$3600" });
  assert.equal(ok.total_delay_cost, "$3,600.00");
  assert.deepEqual(ok.warnings, []); // "$3600" and "$3,600.00" are the same amount

  const wrong = checkRfiMetrics({ Schedule_Delay_Days: 3, Daily_Overhead_Cost: "$1,200.00", Direct_Fix_Cost: "$0", Total_Delay_Cost: "$3,000.00" });
  assert.equal(wrong.total_delay_cost, "$3,600.00");
  assert.equal(wrong.warnings[0].code, "total_delay_cost_mismatch");

  const missing = checkRfiMetrics({ Schedule_Delay_Days: 3, Direct_Fix_Cost: "$5" });
  assert.equal(missing.total_delay_cost, null);
  assert.equal(missing.warnings[0].code, "incomplete_cost_inputs");
  assert.equal(missing.warnings[0].field, "Daily_Overhead_Cost");

  const zeroDays = checkRfiMetrics({ Schedule_Delay_Days: 0, Direct_Fix_Cost: "$3,400.00" });
  assert.equal(zeroDays.total_delay_cost, "$3,400.00");
  assert.deepEqual(zeroDays.warnings, []);

  const days = checkRfiMetrics({ Date_Sent: "2025-08-08", Date_Closed: "2025-08-12", Days_To_Answer: 5 });
  assert.equal(days.days_to_answer, 4);
  assert.equal(days.warnings[0].code, "days_to_answer_mismatch");

  for (const junk of [null, "x", [], { Schedule_Delay_Days: "x", Daily_Overhead_Cost: "?", Direct_Fix_Cost: {} }]) {
    assert.doesNotThrow(() => checkRfiMetrics(junk));
  }
});
