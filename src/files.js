import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || Object.entries(process.env).find(([k, v]) => k.endsWith("_READ_WRITE_TOKEN") && String(v).startsWith("vercel_blob_"))?.[1] || null;
const BLOB_STORE_ID = process.env.BLOB_STORE_ID || Object.entries(process.env).find(([k, v]) => k.endsWith("BLOB_STORE_ID") && v)?.[1] || null;
export const usingBlob = Boolean(BLOB_TOKEN || BLOB_STORE_ID);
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

const auth = () => (BLOB_TOKEN && !BLOB_STORE_ID ? { token: BLOB_TOKEN } : {});
let preferred = process.env.BLOB_ACCESS === "public" ? "public" : process.env.BLOB_ACCESS === "private" ? "private" : null;

async function blobPut(key, buffer, contentType) {
  const { put } = await import("@vercel/blob");
  const order = preferred ? [preferred, preferred === "private" ? "public" : "private"] : ["private", "public"];
  let last;
  for (const access of order) {
    try {
      const blob = await put(key, buffer, { access, addRandomSuffix: true, contentType, ...auth() });
      preferred = access;
      return { url: blob.url, pathname: blob.pathname, access };
    } catch (error) {
      last = error;
      if (!/access|private|public/i.test(String(error?.message))) throw error;
    }
  }
  throw last;
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}

export async function putFile(folder, name, buffer) {
  const id = crypto.randomBytes(8).toString("hex");
  const stored = `${id}-${safeName(name)}`;
  if (usingBlob) {
    const blob = await blobPut(`rfify/${folder}/${stored}`, buffer, contentTypeOf(name));
    return { id, name: safeName(name), size: buffer.length, ...blob };
  }
  if (process.env.VERCEL) throw new Error("File storage isn't connected. Connect a Vercel Blob store to this project, then redeploy.");
  const dir = path.join(LOCAL_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, stored), buffer);
  return { id, name: safeName(name), size: buffer.length, path: `${folder}/${stored}` };
}

export async function getFile(meta) {
  if (meta.url && meta.access === "private") {
    const sdk = await import("@vercel/blob");
    if (typeof sdk.get === "function") {
      const res = await sdk.get(meta.pathname || meta.url, { access: "private", ...auth() });
      return res?.stream ? streamToBuffer(res.stream) : null;
    }
    const res = await fetch(meta.url, BLOB_TOKEN ? { headers: { Authorization: `Bearer ${BLOB_TOKEN}` } } : {});
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  if (meta.url) {
    const res = await fetch(meta.url);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  if (!meta.path) return null;
  const file = path.join(LOCAL_DIR, meta.path);
  if (!file.startsWith(LOCAL_DIR + path.sep) || !fs.existsSync(file)) return null;
  return fs.readFileSync(file);
}
