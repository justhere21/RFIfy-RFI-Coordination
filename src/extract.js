import zlib from "node:zlib";
import { extOf } from "./files.js";

function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This file is damaged or isn't a real Office document.");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const lName = buf.readUInt16LE(local + 26);
    const lExtra = buf.readUInt16LE(local + 28);
    const start = local + 30 + lName + lExtra;
    const raw = buf.subarray(start, start + size);
    files.set(name, () => (method === 8 ? zlib.inflateRawSync(raw) : raw).toString("utf8"));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const xmlText = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function docxText(buf) {
  const files = unzip(buf);
  const doc = files.get("word/document.xml");
  if (!doc) throw new Error("This Word file has no document text.");
  return xmlText(doc()
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<w:t[^>]*>([^<]*)<\/w:t>/g, "\u0001$1\u0002")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u0001\u0002]/g, ""))
    .replace(/\n{3,}/g, "\n\n").trim();
}

function xlsxText(buf) {
  const files = unzip(buf);
  const shared = [];
  const ss = files.get("xl/sharedStrings.xml");
  if (ss) for (const m of ss().matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(xmlText([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((x) => x[1]).join("")));
  const sheets = [...files.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort();
  const out = [];
  for (const name of sheets) {
    for (const row of files.get(name)().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const c of row[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1], inner = c[2] ?? "";
        const v = /<v>([^<]*)<\/v>/.exec(inner)?.[1];
        const t = /t="([^"]+)"/.exec(attrs)?.[1];
        if (t === "s" && v !== undefined) cells.push(shared[Number(v)] ?? "");
        else if (t === "inlineStr") cells.push(xmlText([...inner.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((x) => x[1]).join("")));
        else if (v !== undefined) cells.push(xmlText(v));
      }
      if (cells.some((x) => String(x).trim())) out.push(cells.join("\t"));
    }
  }
  return out.join("\n").trim();
}

function pdfString(s) {
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (m, c) => ({ n: "\n", r: "\r", t: "\t", b: "", f: "", "(": "(", ")": ")", "\\": "\\" }[c] ?? String.fromCharCode(parseInt(c, 8))));
}

function ascii85(data) {
  const src = data.toString("latin1").replace(/\s+/g, "").replace(/^<~/, "").replace(/~>.*$/, "");
  const out = [];
  let group = [];
  for (const ch of src) {
    if (ch === "z" && !group.length) { out.push(0, 0, 0, 0); continue; }
    group.push(ch.charCodeAt(0) - 33);
    if (group.length === 5) {
      let n = 0;
      for (const g of group) n = n * 85 + g;
      out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      group = [];
    }
  }
  if (group.length) {
    const len = group.length;
    while (group.length < 5) group.push(84);
    let n = 0;
    for (const g of group) n = n * 85 + g;
    out.push(...[(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].slice(0, len - 1));
  }
  return Buffer.from(out);
}

function decodeStream(dict, data) {
  const filters = [...(/\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dict)?.[1] ?? "").matchAll(/\/(\w+)/g)].map((m) => m[1]);
  let out = data;
  for (const f of filters) {
    if (f === "ASCII85Decode" || f === "A85") out = ascii85(out);
    else if (f === "FlateDecode" || f === "Fl") out = zlib.inflateSync(out);
    else return null;
  }
  return out.toString("latin1");
}

function pdfText(buf) {
  const src = buf.toString("latin1");
  const chunks = [];
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(src))) {
    if (src.slice(m.index - 3, m.index) === "end") continue;
    const start = m.index + m[0].length;
    const end = src.indexOf("endstream", start);
    if (end < 0) break;
    const dict = src.slice(Math.max(0, src.lastIndexOf("obj", m.index)), m.index);
    let text;
    try { text = decodeStream(dict, buf.subarray(start, end).subarray(0, end - start)); } catch { text = null; }
    re.lastIndex = end;
    if (!text || !/BT[\s\S]*ET/.test(text)) continue;
    for (const block of text.matchAll(/BT([\s\S]*?)ET/g)) {
      let line = "";
      for (const op of block[1].matchAll(/\[((?:\((?:\\.|[^\\)])*\)|[^\]])*)\]\s*TJ|\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|(T\*|Td|TD)/g)) {
        if (op[1] !== undefined) line += [...op[1].matchAll(/\(((?:\\.|[^\\)])*)\)/g)].map((x) => pdfString(x[1])).join("");
        else if (op[2] !== undefined) line += pdfString(op[2]);
        else if (line) { chunks.push(line); line = ""; }
      }
      if (line) chunks.push(line);
    }
  }
  return chunks.join("\n").replace(/[^\S\n]+/g, " ").trim();
}

export const PREFILL_TYPES = ["pdf", "docx", "xlsx"];

export function extractText(name, buf) {
  const ext = extOf(name);
  const text = ext === "docx" ? docxText(buf) : ext === "xlsx" ? xlsxText(buf) : ext === "pdf" ? pdfText(buf) : null;
  if (text === null) throw new Error("Upload a PDF, Word (.docx) or Excel (.xlsx) file.");
  if (!text) throw new Error("We couldn't find any text in this file. If it's a scan, type the answers instead.");
  return text;
}
