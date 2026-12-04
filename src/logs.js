import { parseCsv, CsvError } from "./csv.js";

export class LogFileError extends Error {
  constructor(file, problems) {
    super(`${file}: ${problems.length} problem${problems.length === 1 ? "" : "s"} found`);
    this.file = file;
    this.problems = problems;
  }
}

export const refKey = (ref) => String(ref ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const num = (v) => (v === "" || v === undefined || v === null ? undefined : Number(v));
const yes = (v) => v === true || /^(yes|true|y|1)$/i.test(String(v ?? "").trim());

function toDay(d) {
  const day = { date: d.date };
  if (d.day_of_week) day.day_of_week = String(d.day_of_week);
  for (const f of ["temp_low_f", "temp_high_f", "precip_since_midnight_in", "manpower_workers", "manpower_hours"]) if (num(d[f]) !== undefined && Number.isFinite(num(d[f]))) day[f] = num(d[f]);
  if (d.weather_delay !== undefined && d.weather_delay !== "") day.weather_delay = yes(d.weather_delay);
  if (d.weather_summary) day.weather_summary = String(d.weather_summary);
  return day;
}

function toEntry(raw, kind) {
  return kind === "work_log"
    ? { kind, date: raw.date, reference_number: String(raw.reference_number).trim(), company_or_crew: String(raw.work_log ?? "").trim(), workers: num(raw.workers), hours_each: num(raw.hours_each), total_hours: num(raw.total_hours), text: String(raw.description ?? "").trim(), line_no: num(raw.line_no), updated_at: raw.updated_at || null }
    : { kind, date: raw.date, reference_number: String(raw.reference_number).trim(), text: String(raw.description ?? "").trim(), issue_flag: raw.issue_flag || undefined, updated_at: raw.updated_at || null };
}

function check(raw, kind, where, problems) {
  if (!isDate(raw?.date)) problems.push(`${where}: date must be YYYY-MM-DD`);
  if (kind !== "day" && !String(raw?.reference_number ?? "").trim()) problems.push(`${where}: reference_number is required`);
  if (kind === "work_log" && !String(raw?.work_log ?? "").trim()) problems.push(`${where}: work_log (company or crew) is required`);
  if (kind === "note" && !String(raw?.description ?? "").trim()) problems.push(`${where}: description is required`);
}

export function parseLogFile(name, text) {
  const body = String(text ?? "").replace(/^﻿/, "").trim();
  if (!body) throw new LogFileError(name, ["The file is empty."]);
  const out = { days: [], entries: [] };
  const problems = [];
  if (/\.json$/i.test(name) || body.startsWith("{") || body.startsWith("[")) {
    let data;
    try { data = JSON.parse(body); } catch { throw new LogFileError(name, ["This is not valid JSON."]); }
    const days = Array.isArray(data) ? data : data?.daily_logs;
    if (!Array.isArray(days)) throw new LogFileError(name, ["Expected a daily log file with a daily_logs list."]);
    days.forEach((d, i) => {
      check(d, "day", `Day ${i + 1}`, problems);
      out.days.push(toDay(d ?? {}));
      (d?.work_logs ?? []).forEach((w, j) => { const item = { date: d?.date, ...w }; check(item, "work_log", `Day ${i + 1}, work log ${j + 1}`, problems); out.entries.push(toEntry(item, "work_log")); });
      (d?.notes ?? []).forEach((n, j) => { const item = { date: d?.date, ...n }; check(item, "note", `Day ${i + 1}, note ${j + 1}`, problems); out.entries.push(toEntry(item, "note")); });
    });
  } else {
    let parsed;
    try { parsed = parseCsv(body); } catch (error) {
      if (error instanceof CsvError) throw new LogFileError(name, [error.message]);
      throw error;
    }
    const cols = new Set(parsed.header);
    const kind = cols.has("work_log") ? "work_log" : cols.has("reference_number") && cols.has("description") ? "note" : cols.has("weather_delay") || cols.has("temp_low_f") ? "day" : null;
    if (!kind) throw new LogFileError(name, ["This CSV is not a daily log, work log or notes file."]);
    for (const { line, values } of parsed.records) {
      check(values, kind, `Line ${line}`, problems);
      if (kind === "day") out.days.push(toDay(values));
      else out.entries.push(toEntry(values, kind));
    }
  }
  if (problems.length) throw new LogFileError(name, problems.slice(0, 20));
  return out;
}

export const emptyLogs = () => ({ days: {}, entries: {}, uploads: [] });

export function ingestLogs(store, parsed, { uploadId, fileName, uploadedBy, at }) {
  const counts = { days_added: 0, days_updated: 0, entries_added: 0, entries_updated: 0, entries_unchanged: 0 };
  const touchedDates = new Set();
  for (const day of parsed.days) {
    const existing = store.days[day.date];
    if (!existing) { store.days[day.date] = day; counts.days_added++; touchedDates.add(day.date); continue; }
    const merged = { ...existing, ...day };
    if (JSON.stringify(merged) !== JSON.stringify(existing)) { counts.days_updated++; touchedDates.add(day.date); }
    store.days[day.date] = merged;
  }
  for (const entry of parsed.entries) {
    const key = refKey(entry.reference_number);
    const existing = store.entries[key];
    const next = { ...entry, uploaded_by: uploadedBy };
    if (!existing) { store.entries[key] = next; counts.entries_added++; touchedDates.add(entry.date); }
    else if (JSON.stringify({ ...existing, uploaded_by: 0 }) === JSON.stringify({ ...next, uploaded_by: 0 })) counts.entries_unchanged++;
    else if ((existing.updated_at ?? "") > (entry.updated_at ?? "")) counts.entries_unchanged++;
    else { store.entries[key] = next; counts.entries_updated++; touchedDates.add(entry.date); }
    if (!store.days[entry.date]) { store.days[entry.date] = { date: entry.date }; counts.days_added++; }
  }
  store.uploads.unshift({ id: uploadId, file: fileName, uploaded_by: uploadedBy, at, counts });
  return { counts, touchedDates: [...touchedDates] };
}

export function workEntriesOn(store, date) {
  return Object.values(store.entries).filter((e) => e.date === date && e.kind === "work_log");
}

export function logRange(store) {
  const dates = Object.keys(store.days).sort();
  return { days: dates.length, first: dates[0] ?? null, last: dates.at(-1) ?? null, entries: Object.keys(store.entries).length };
}
