
import fs from "node:fs";
import path from "node:path";

export const usingBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export function fileStore(filesDir) {
  if (usingBlob) {
    return {
      async put(key, storedAs, buffer, contentType) {
        const { put } = await import("@vercel/blob");
        const blob = await put(`rfi-files/${key}/${storedAs}`, buffer, { access: "public", addRandomSuffix: true, contentType });
        return { blob_url: blob.url };
      },
      async get(key, meta) {
        if (!meta.blob_url) return null;
        const res = await fetch(meta.blob_url);
        return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
      }
    };
  }
  return {
    async put(key, storedAs, buffer) {
      const dir = path.join(filesDir, key);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, storedAs), buffer);
      return {};
    },
    async get(key, meta) {
      const dir = path.join(filesDir, key);
      const file = path.join(dir, meta.stored_as);
      return file.startsWith(dir + path.sep) && fs.existsSync(file) ? fs.readFileSync(file) : null;
    }
  };
}
