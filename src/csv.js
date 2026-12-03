/**
 * csv.js
 * A strict CSV reader (RFC 4180): quoted fields may hold commas, quotes ("")
 * and line breaks. A row with more fields than the header is an error, because
 * it usually means an unquoted value such as $1,200.
 */

export class CsvError extends Error {
  constructor(message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.name = "CsvError";
    this.line = line;
  }
}

function parseRows(text) {
  const rows = [];
  let row = [], field = "", quoted = false, line = 1, rowLine = 1;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else {
        if (c === "\n") line++;
        field += c;
      }
      continue;
    }
    if (c === '"') {
      if (field !== "") throw new CsvError("a quote appears inside an unquoted value", line);
      quoted = true;
    } else if (c === ",") {
      row.push(field); field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push({ cells: row, line: rowLine });
      row = []; line++; rowLine = line;
    } else {
      field += c;
    }
  }
  if (quoted) throw new CsvError("a quoted value is never closed", rowLine);
  if (field !== "" || row.length) { row.push(field); rows.push({ cells: row, line: rowLine }); }
  return rows.filter((r) => r.cells.some((cell) => cell.trim() !== ""));
}

/** Returns { header, records: [{ line, values: {col: text} }] }. */
export function parseCsv(text) {
  const rows = parseRows(String(text ?? ""));
  if (!rows.length) throw new CsvError("the file is empty");
  const header = rows[0].cells.map((h) => h.trim());
  if (header.some((h) => !h)) throw new CsvError("the header row has an empty column name", rows[0].line);
  const records = rows.slice(1).map(({ cells, line }) => {
    if (cells.length > header.length) {
      throw new CsvError(`has ${cells.length} values but the header has ${header.length}. Put values that contain commas in quotes, e.g. "$1,200.00"`, line);
    }
    const values = {};
    header.forEach((h, i) => { values[h] = (cells[i] ?? "").trim(); });
    return { line, values };
  });
  return { header, records };
}
