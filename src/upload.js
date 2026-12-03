/**
 * upload.js
 * Reads uploaded RFI files. Accepted:
 *   - JSON: an array of RFIs, { "rfis": [...] } (extra top-level keys ignored), or one RFI
 *   - CSV:  one RFI per row, RFI log columns as headers. Values containing commas must be quoted.
 * Linked_Log_Refs may be a JSON array, or in CSV a list separated by ";" or spaces.
 */
import { parseCsv, CsvError } from "./csv.js";

export class RfiFileError extends Error {
  constructor(file, errors) {
    super(`${file}: could not be read`);
    this.name = "RfiFileError";
    this.file = file;
    this.errors = errors;
  }
}

const INTEGER_FIELDS = new Set(["Schedule_Delay_Days", "Days_To_Answer"]);

function fromCsv(name, text) {
  let parsed;
  try { parsed = parseCsv(text); } catch (error) {
    if (error instanceof CsvError) throw new RfiFileError(name, [{ field: error.line ? `line ${error.line}` : "", message: error.message.replace(/^line \d+: /, "") }]);
    throw error;
  }
  if (!parsed.header.includes("RFI_ID")) throw new RfiFileError(name, [{ field: "header", message: "needs an RFI_ID column" }]);
  return parsed.records.map(({ values, line }) => {
    const rfi = {};
    for (const [k, v] of Object.entries(values)) {
      if (v === "") continue;
      if (INTEGER_FIELDS.has(k) && /^-?\d+$/.test(v)) rfi[k] = Number(v);
      else if (k === "Linked_Log_Refs") rfi[k] = v.split(/[;\s|]+/).filter(Boolean);
      else rfi[k] = v;
    }
    return { rfi, where: `line ${line}` };
  });
}

/** Returns [{ rfi, where }] for every RFI in the file. Throws RfiFileError if the file can't be read. */
export function parseRfiFile(name, text) {
  const trimmed = String(text ?? "").replace(/^﻿/, "").trim();
  if (!trimmed) throw new RfiFileError(name, [{ field: "", message: "the file is empty" }]);
  if (/\.json$/i.test(name) || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let data;
    try { data = JSON.parse(trimmed); } catch { throw new RfiFileError(name, [{ field: "", message: "is not valid JSON" }]); }
    const list = Array.isArray(data) ? data : Array.isArray(data?.rfis) ? data.rfis : data && typeof data === "object" && "RFI_ID" in data ? [data] : null;
    if (!list) throw new RfiFileError(name, [{ field: "", message: 'expected a list of RFIs, an object with an "rfis" list, or one RFI' }]);
    if (!list.length) throw new RfiFileError(name, [{ field: "", message: "contains no RFIs" }]);
    return list.map((rfi, i) => ({ rfi, where: `rfis[${i}]` }));
  }
  const rows = fromCsv(name, trimmed);
  if (!rows.length) throw new RfiFileError(name, [{ field: "", message: "contains no RFIs" }]);
  return rows;
}

/** Same RFI content gives the same string, whatever the key order. */
export function stableHash(value) {
  const norm = (v) => (Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : v);
  const text = JSON.stringify(norm(value));
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, "0") + text.length.toString(16);
}
