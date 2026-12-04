import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || Object.entries(process.env).find(([k, v]) => k.endsWith("_READ_WRITE_TOKEN") && String(v).startsWith("vercel_blob_"))?.[1] || null;
export const usingBlob = Boolean(BLOB_TOKEN);
const LOCAL_DIR = process.env.LOCAL_FILES_DIR || path.join(process.cwd(), ".data", "files");

export const MAX_FILE_BYTES = 4 * 1024 * 1024;

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  json: "application/json",
  csv: "text/csv",
  txt: "text/plain"
};

export const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(String(name)) ?? [])[1]?.toLowerCase() ?? "";
export const contentTypeOf = (name) => TYPES[extOf(name)] ?? "application/octet-stream";
export const safeName = (name) => String(name || "file").replace(/[^\w.\- ]+/g, "_").slice(-120);

export async function putFile(folder, name, buffer) {
  const id = crypto.randomBytes(8).toString("hex");
  const stored = `${id}-${safeName(name)}`;
  if (process.env.VERCEL && !usingBlob) throw new Error("File storage isn't connected. Add Vercel Blob to this Vercel project.");
  if (usingBlob) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`rfify/${folder}/${stored}`, buffer, { access: "public", addRandomSuffix: true, contentType: contentTypeOf(name), token: BLOB_TOKEN });
    return { id, name: safeName(name), size: buffer.length, url: blob.url };
  }
  const dir = path.join(LOCAL_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, stored), buffer);
  return { id, name: safeName(name), size: buffer.length, path: `${folder}/${stored}` };
}

export async function getFile(meta) {
  if (meta.url) {
    const res = await fetch(meta.url);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  if (!meta.path) return null;
  const file = path.join(LOCAL_DIR, meta.path);
  if (!file.startsWith(LOCAL_DIR + path.sep) || !fs.existsSync(file)) return null;
  return fs.readFileSync(file);
}
