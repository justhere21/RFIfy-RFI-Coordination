import crypto from "node:crypto";
import path from "node:path";

const envUrl = process.env.KV_REST_API_URL?.replace(/\/$/, "") ?? "";
const envToken = process.env.KV_REST_API_TOKEN ?? "";

export const redisConfigured = Boolean(envUrl && envToken);

const clone = (value) => value === undefined ? undefined : structuredClone(value);

/**
 * Request-scoped JSON state backed by a single Redis snapshot.
 *
 * store.js exposes synchronous reads and writes to the application, so load()
 * hydrates an in-memory map before a request and flush() persists it after the
 * request. The optional queue lock prevents two serverless workers from
 * processing the AI queue at the same time.
 */
export class RedisState {
  constructor(root, {
    url = envUrl,
    token = envToken,
    fetcher = globalThis.fetch,
    stateKey = process.env.RFIFY_REDIS_STATE_KEY || "rfify:demo4:state:v1"
  } = {}) {
    if (!url || !token) throw new Error("Redis is not configured. Set KV_REST_API_URL and KV_REST_API_TOKEN.");
    if (typeof fetcher !== "function") throw new Error("A fetch implementation is required for Redis REST access.");
    this.root = path.resolve(root);
    this.url = url.replace(/\/$/, "");
    this.token = token;
    this.fetcher = fetcher;
    this.stateKey = stateKey;
    this.files = new Map();
    this.dirty = false;
  }

  relative(file) {
    const absolute = path.resolve(file);
    const relative = path.relative(this.root, absolute);
    if (!relative || relative === ".") return "";
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null;
    return relative.split(path.sep).join("/");
  }

  owns(file) {
    return this.relative(file) !== null;
  }

  has(file) {
    const key = this.relative(file);
    return key !== null && this.files.has(key);
  }

  get(file) {
    const key = this.relative(file);
    return key === null ? undefined : clone(this.files.get(key));
  }

  set(file, value) {
    const key = this.relative(file);
    if (key === null || !key) throw new Error(`State path is outside the configured root: ${file}`);
    this.files.set(key, clone(value));
    this.dirty = true;
  }

  list(directory) {
    const dir = this.relative(directory);
    if (dir === null) return [];
    const prefix = dir ? `${dir}/` : "";
    return [...this.files.keys()]
      .filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/"))
      .map((key) => key.slice(prefix.length))
      .sort();
  }

  async command(parts) {
    const response = await this.fetcher(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(parts)
    });
    let body;
    try { body = await response.json(); }
    catch { throw new Error(`Redis REST returned HTTP ${response.status} without JSON.`); }
    if (!response.ok || body?.error) throw new Error(body?.error || `Redis REST returned HTTP ${response.status}.`);
    return body?.result;
  }

  async load() {
    const raw = await this.command(["GET", this.stateKey]);
    if (raw == null) {
      this.files = new Map();
      this.dirty = false;
      return;
    }
    let snapshot;
    try { snapshot = JSON.parse(raw); }
    catch { throw new Error("Stored RFIfy Redis state is not valid JSON."); }
    if (snapshot?.version !== 1 || snapshot.files == null || typeof snapshot.files !== "object" || Array.isArray(snapshot.files)) {
      throw new Error("Stored RFIfy Redis state has an unsupported format.");
    }
    this.files = new Map(Object.entries(snapshot.files));
    this.dirty = false;
  }

  async flush() {
    if (!this.dirty) return;
    const snapshot = JSON.stringify({ version: 1, files: Object.fromEntries(this.files) });
    await this.command(["SET", this.stateKey, snapshot]);
    this.dirty = false;
  }

  async lock(name, ttlMs) {
    const token = crypto.randomUUID();
    const result = await this.command(["SET", `${this.stateKey}:lock:${name}`, token, "PX", String(ttlMs), "NX"]);
    return result === "OK" ? token : null;
  }

  async unlock(name, token) {
    const script = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
    return this.command(["EVAL", script, "1", `${this.stateKey}:lock:${name}`, token]);
  }
}
