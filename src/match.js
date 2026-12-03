/**
 * match.js
 * Finds the daily log evidence for an RFI. Runs every time an RFI is
 * processed and again whenever new logs arrive, so the order of uploads does
 * not matter.
 *
 * An entry is linked when:
 *   1. the RFI lists its reference number in Linked_Log_Refs, or
 *   2. it is on the RFI's Daily_Log_File day and is a note, or a work log by
 *      the RFI's company or one of that company's subcontractors, or
 *   3. its text names the RFI by number (e.g. "RFI's 27, 28 and 32").
 * Only entries dated on or before Date_Sent count: later entries could not
 * have been known when the RFI was written.
 */
import { refKey } from "./logs.js";

export const logDateOf = (value) => (/(\d{4}-\d{2}-\d{2})/.exec(String(value ?? "")) ?? [])[1] ?? null;

function companyFamily(company, directory) {
  if (!company) return new Set();
  const names = new Set([company]);
  for (const c of directory?.companies ?? []) if (c.parent === company) names.add(c.name);
  return names;
}

export function matchEvidence(rfi, company, logs, directory) {
  const sent = typeof rfi?.Date_Sent === "string" ? rfi.Date_Sent : null;
  const found = new Map();
  const warnings = [];
  const add = (entry, reason) => {
    const key = refKey(entry.reference_number);
    const item = found.get(key) ?? { entry, reasons: [] };
    if (!item.reasons.includes(reason)) item.reasons.push(reason);
    found.set(key, item);
  };
  const inTime = (e) => !sent || e.date <= sent;

  for (const ref of Array.isArray(rfi?.Linked_Log_Refs) ? rfi.Linked_Log_Refs : []) {
    const e = logs.entry(ref);
    if (!e) warnings.push({ code: "link_not_found", field: "Linked_Log_Refs", message: `${ref} is not in the uploaded daily logs yet. It is matched automatically when that log arrives.` });
    else if (!inTime(e)) warnings.push({ code: "link_after_sent", field: "Linked_Log_Refs", message: `${ref} is dated ${e.date}, after the RFI was sent, so it is not used as evidence.` });
    else add(e, "linked by the submitter");
  }

  const day = logDateOf(rfi?.Daily_Log_File);
  if (rfi?.Daily_Log_File && !day) {
    warnings.push({ code: "log_file_not_a_date", field: "Daily_Log_File", message: `"${rfi.Daily_Log_File}" has no YYYY-MM-DD date, so it can't be matched to a log day.` });
  } else if (day && sent && day > sent) {
    warnings.push({ code: "log_day_after_sent", field: "Daily_Log_File", message: `The log day ${day} is after the RFI was sent (${sent}).` });
  } else if (day && !logs.day(day)) {
    warnings.push({ code: "log_day_missing", field: "Daily_Log_File", message: `No daily log for ${day} has been uploaded yet. It is matched automatically when it arrives.` });
  } else if (day) {
    const family = companyFamily(company, directory);
    for (const e of logs.entriesOn(day)) {
      if (e.type === "note" || family.has(e.company)) add(e, "same log day");
    }
  }

  const number = /^RFI-0*(\d+)$/i.exec(String(rfi?.RFI_ID ?? ""))?.[1];
  if (number) {
    const pattern = new RegExp(`\\bRFI[’']?s?\\b[^.]*\\b0*${number}\\b`, "i");
    for (const e of logs.allEntries()) if (inTime(e) && pattern.test(e.description)) add(e, "mentions this RFI");
  }

  const entries = [...found.values()]
    .sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : 0))
    .map(({ entry, reasons }) => ({ ...entry, match_reasons: reasons }));
  const dates = [...new Set(entries.map((e) => e.date))];
  return {
    entries,
    days: dates.map((date) => ({ date, ...(logs.day(date) ?? {}), totals: logs.dayTotals(date) })),
    warnings,
    signature: entries.map((e) => refKey(e.reference_number)).sort().join(",")
  };
}
