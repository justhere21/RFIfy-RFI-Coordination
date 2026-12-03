/**
 * logs.js
 * Daily logs in the Raken shape: a daily log is one day (weather, weather
 * delay, manpower), and each day holds work logs (one per company or crew,
 * with workers and hours) and notes. Every work log and note has a
 * reference_number.
 *
 * Accepted uploads (the format the Raken build scripts produce):
 *   - JSON: { project, project_number, daily_logs: [ { date, ..., work_logs: [], notes: [] } ] }
 *   - CSV:  the daily/weather, work-log and notes CSVs (detected by their columns)
 *
 * Duplicates: entries are keyed by reference_number. Uploading the same file
 * twice changes nothing; when an entry appears more than once (an edited
 * note), the version with the latest updated_at wins. Batches can arrive in
 * any order and are merged, never overwritten.
 */
import { readJson, writeJson, nowIso } from "./store.js";
import { parseCsv, CsvError } from "./csv.js";

export class LogFileError extends Error {
  constructor(file, errors) {
    super(`${file}: ${errors.length} problem${errors.length === 1 ? "" : "s"} found`);
    this.name = "LogFileError";
    this.file = file;
    this.errors = errors;
  }
}

/** Reference numbers compared without hyphens or case, so a copied ID that lost a hyphen still matches. */
export const refKey = (ref) => String(ref ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v) => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));
const num = (v) => (v === "" || v === undefined || v === null ? undefined : Number(v));

const DAY_FIELDS = ["day_of_week", "temp_low_f", "temp_high_f", "temp_avg_f", "precip_since_midnight_in", "precip_since_2_days_ago_in",
  "precip_since_3_days_ago_in", "humidity_low_pct", "humidity_avg_pct", "humidity_high_pct", "dew_point_f", "wind_avg_mph",
  "wind_max_mph", "wind_gust_mph", "time_observed", "weather_delay", "manpower_workers", "manpower_hours"];

/* ---------- parsing ---------- */

function checkDay(day, where, errors) {
  if (!isDate(day?.date)) errors.push({ field: `${where}.date`, message: "must be a YYYY-MM-DD date" });
  if (day?.weather_delay !== undefined && !["Yes", "No"].includes(day.weather_delay)) errors.push({ field: `${where}.weather_delay`, message: 'must be "Yes" or "No"' });
}
function checkWork(w, where, errors) {
  if (!isDate(w?.date)) errors.push({ field: `${where}.date`, message: "must be a YYYY-MM-DD date" });
  if (!String(w?.reference_number ?? "").trim()) errors.push({ field: `${where}.reference_number`, message: "is required" });
  if (!String(w?.work_log ?? "").trim()) errors.push({ field: `${where}.work_log`, message: "is required (the company or crew)" });
  for (const f of ["workers", "hours_each", "total_hours"]) {
    if (w?.[f] !== undefined && !Number.isFinite(Number(w[f]))) errors.push({ field: `${where}.${f}`, message: "must be a number" });
  }
}
function checkNote(n, where, errors) {
  if (!isDate(n?.date)) errors.push({ field: `${where}.date`, message: "must be a YYYY-MM-DD date" });
  if (!String(n?.reference_number ?? "").trim()) errors.push({ field: `${where}.reference_number`, message: "is required" });
  if (!String(n?.description ?? "").trim()) errors.push({ field: `${where}.description`, message: "is required" });
}

const toWork = (w) => ({
  type: "work_log", date: w.date, line_no: num(w.line_no), work_log: String(w.work_log).trim(),
  workers: num(w.workers), hours_each: num(w.hours_each), total_hours: num(w.total_hours),
  description: String(w.description ?? "").trim(), reference_number: String(w.reference_number).trim(), updated_at: w.updated_at || null
});
const toNote = (n) => ({
  type: "note", date: n.date, description: String(n.description).trim(), issue_flag: n.issue_flag || null,
  reference_number: String(n.reference_number).trim(), updated_at: n.updated_at || null
});
const toDay = (d) => {
  const day = { date: d.date };
  for (const f of DAY_FIELDS) {
    if (d[f] === undefined || d[f] === "") continue;
    day[f] = ["day_of_week", "time_observed", "weather_delay"].includes(f) ? String(d[f]) : Number(d[f]);
  }
  return day;
};

function parseJson(name, data) {
  const errors = [];
  const days = Array.isArray(data) ? data : data?.daily_logs;
  if (!Array.isArray(days)) throw new LogFileError(name, [{ field: "daily_logs", message: "is missing: expected a Raken daily log file with a daily_logs list" }]);
  const out = { project_number: data?.project_number ?? null, days: [], entries: [], ignored: [] };
  days.forEach((d, i) => {
    checkDay(d, `daily_logs[${i}]`, errors);
    out.days.push(toDay(d ?? {}));
    (d?.work_logs ?? []).forEach((w, j) => {
      const item = { date: d?.date, ...w };
      checkWork(item, `daily_logs[${i}].work_logs[${j}]`, errors);
      if (!errors.length) out.entries.push(toWork(item));
    });
    (d?.notes ?? []).forEach((n, j) => {
      const item = { date: d?.date, ...n };
      checkNote(item, `daily_logs[${i}].notes[${j}]`, errors);
      if (!errors.length) out.entries.push(toNote(item));
    });
  });
  if (data?.coordination_events?.length) out.ignored.push(`${data.coordination_events.length} coordination events (not used: the app matches RFIs itself)`);
  if (data?.rfi_mentions?.length) out.ignored.push(`${data.rfi_mentions.length} RFI mentions (not used: the app finds mentions in the log text)`);
  if (errors.length) throw new LogFileError(name, errors);
  return out;
}

function parseCsvFile(name, text) {
  let parsed;
  try { parsed = parseCsv(text); } catch (error) {
    if (error instanceof CsvError) throw new LogFileError(name, [{ field: error.line ? `line ${error.line}` : "", message: error.message.replace(/^line \d+: /, "") }]);
    throw error;
  }
  const cols = new Set(parsed.header);
  const out = { project_number: null, days: [], entries: [], ignored: [] };
  const errors = [];
  if (cols.has("event_id") || cols.has("mention_id")) {
    out.ignored.push(`${parsed.records.length} rows of ${cols.has("event_id") ? "coordination events" : "RFI mentions"} (not used)`);
    return out;
  }
  const kind = cols.has("work_log") ? "work" : cols.has("issue_flag") || (cols.has("description") && cols.has("reference_number")) ? "note" : cols.has("temp_low_f") || cols.has("weather_delay") ? "day" : null;
  if (!kind) throw new LogFileError(name, [{ field: "header", message: "is not a daily log, work log or notes CSV" }]);
  for (const { line, values } of parsed.records) {
    const where = `line ${line}`;
    if (kind === "day") { checkDay(values, where, errors); out.days.push(toDay(values)); }
    if (kind === "work") { checkWork(values, where, errors); if (!errors.length) out.entries.push(toWork(values)); }
    if (kind === "note") { checkNote(values, where, errors); if (!errors.length) out.entries.push(toNote(values)); }
  }
  if (errors.length) throw new LogFileError(name, errors);
  return out;
}

/** Parses one uploaded log file. Throws LogFileError listing every problem. */
export function parseLogFile(name, text) {
  const trimmed = String(text ?? "").replace(/^﻿/, "").trim();
  if (!trimmed) throw new LogFileError(name, [{ field: "", message: "the file is empty" }]);
  if (/\.json$/i.test(name) || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let data;
    try { data = JSON.parse(trimmed); } catch { throw new LogFileError(name, [{ field: "", message: "is not valid JSON" }]); }
    return parseJson(name, data);
  }
  return parseCsvFile(name, trimmed);
}

/* ---------- the store ---------- */

const later = (a, b) => (a ?? "") > (b ?? "");
const sameContent = (a, b) => JSON.stringify({ ...a, company: 0, uploaded_by: 0, upload_id: 0, versions: 0 }) === JSON.stringify({ ...b, company: 0, uploaded_by: 0, upload_id: 0, versions: 0 });

export class LogStore {
  constructor(file) {
    this.file = file;
    this.data = readJson(file, { days: {}, entries: {}, uploads: [] });
  }

  save() { writeJson(this.file, this.data); }

  /**
   * Adds a parsed file. The directory turns each work_log name into its exact
   * company name (adding unknown ones). Returns counts for the upload summary.
   */
  ingest(parsed, { uploadId, fileName, uploadedBy, directory }) {
    const counts = { days_added: 0, days_updated: 0, entries_added: 0, entries_updated: 0, entries_unchanged: 0, older_versions_ignored: 0 };
    for (const day of parsed.days) {
      const existing = this.data.days[day.date];
      if (!existing) { this.data.days[day.date] = { ...day, upload_ids: [uploadId] }; counts.days_added++; continue; }
      const merged = { ...existing, ...day, upload_ids: [...new Set([...(existing.upload_ids ?? []), uploadId])] };
      if (JSON.stringify({ ...merged, upload_ids: 0 }) !== JSON.stringify({ ...existing, upload_ids: 0 })) counts.days_updated++;
      this.data.days[day.date] = merged;
    }
    for (const raw of parsed.entries) {
      const key = refKey(raw.reference_number);
      const company = raw.type === "work_log" ? (directory?.ensureCompany(raw.work_log)?.name ?? raw.work_log) : null;
      const entry = { ...raw, company, uploaded_by: uploadedBy, upload_id: uploadId };
      const existing = this.data.entries[key];
      if (!existing) { this.data.entries[key] = { ...entry, versions: 1 }; counts.entries_added++; continue; }
      if (sameContent(existing, entry)) { counts.entries_unchanged++; continue; }
      if (later(existing.updated_at, entry.updated_at)) { counts.older_versions_ignored++; continue; }
      this.data.entries[key] = { ...entry, versions: (existing.versions ?? 1) + 1 };
      counts.entries_updated++;
    }
    // Days mentioned only by entries still get a day record.
    for (const e of parsed.entries) {
      if (!this.data.days[e.date]) { this.data.days[e.date] = { date: e.date, upload_ids: [uploadId] }; counts.days_added++; }
    }
    this.data.uploads.push({ id: uploadId, file: fileName, uploaded_by: uploadedBy, at: nowIso(), counts, project_number: parsed.project_number ?? null });
    this.save();
    return counts;
  }

  entry(ref) { return this.data.entries[refKey(ref)] ?? null; }
  day(date) { return this.data.days[date] ?? null; }
  entriesOn(date) { return Object.values(this.data.entries).filter((e) => e.date === date).sort(byDayOrder); }
  allEntries() { return Object.values(this.data.entries).sort(byDayOrder); }
  uploads() { return this.data.uploads; }

  /** Day totals from the stored work logs (the printed totals are only checked against these). */
  dayTotals(date) {
    const work = this.entriesOn(date).filter((e) => e.type === "work_log");
    return { workers: work.reduce((s, e) => s + (e.workers ?? 0), 0), hours: work.reduce((s, e) => s + (e.total_hours ?? 0), 0) };
  }

  summary() {
    const dates = Object.keys(this.data.days).sort();
    const entries = Object.values(this.data.entries);
    return {
      days: dates.length, first: dates[0] ?? null, last: dates.at(-1) ?? null,
      work_logs: entries.filter((e) => e.type === "work_log").length,
      notes: entries.filter((e) => e.type === "note").length,
      uploads: this.data.uploads.length
    };
  }
}

function byDayOrder(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.type !== b.type) return a.type === "work_log" ? -1 : 1;
  return (a.line_no ?? 0) - (b.line_no ?? 0) || String(a.updated_at).localeCompare(String(b.updated_at));
}
