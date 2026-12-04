import { refKey } from "./logs.js";

const dateIn = (v) => (/(\d{4}-\d{2}-\d{2})/.exec(String(v ?? "")) ?? [])[1] ?? null;
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function companyMatches(entry, company, aliases = []) {
  const names = [company, ...aliases].map(norm).filter(Boolean);
  const crew = norm(entry.company_or_crew);
  return names.some((n) => crew === n || crew.startsWith(`${n} `) || crew.endsWith(` ${n}`));
}

export function matchEvidence(rfi, logs, aliases = []) {
  const sent = rfi.Date_Sent || null;
  const found = new Map();
  const inTime = (e) => !sent || e.date <= sent;
  const add = (e) => { if (inTime(e)) found.set(refKey(e.reference_number), e); };
  for (const ref of rfi.Linked_Log_Refs ?? []) {
    const e = logs.entries[refKey(ref)];
    if (e) add(e);
  }
  const day = dateIn(rfi.Daily_Log_File);
  if (day) {
    for (const e of Object.values(logs.entries)) {
      if (e.date === day && (e.kind === "note" || companyMatches(e, rfi.Subcontractor, aliases))) add(e);
    }
  }
  const number = /^RFI-0*(\d+)$/i.exec(String(rfi.RFI_ID ?? ""))?.[1];
  if (number) {
    const pattern = new RegExp(`\\bRFI[’']?s?\\b[^.]*\\b0*${number}\\b`, "i");
    for (const e of Object.values(logs.entries)) if (pattern.test(e.text)) add(e);
  }
  const entries = [...found.values()].sort((a, b) => (a.date === b.date ? (a.line_no ?? 0) - (b.line_no ?? 0) : a.date < b.date ? -1 : 1));
  const dates = [...new Set(entries.map((e) => e.date))];
  const days = dates.map((date) => {
    const d = logs.days[date] ?? { date };
    const work = Object.values(logs.entries).filter((e) => e.date === date && e.kind === "work_log");
    return {
      date,
      weather_delay: Boolean(d.weather_delay),
      weather_summary: d.weather_summary ?? ([d.temp_low_f != null ? `${d.temp_low_f}-${d.temp_high_f}°F` : null, d.precip_since_midnight_in != null ? `${d.precip_since_midnight_in} in precipitation` : null].filter(Boolean).join(", ") || undefined),
      manpower_workers: d.manpower_workers ?? work.reduce((s, e) => s + (e.workers ?? 0), 0),
      manpower_hours: d.manpower_hours ?? work.reduce((s, e) => s + (e.total_hours ?? 0), 0),
      work_log_entries: work.length
    };
  });
  return { entries, days, signature: entries.map((e) => refKey(e.reference_number)).sort().join(",") };
}
