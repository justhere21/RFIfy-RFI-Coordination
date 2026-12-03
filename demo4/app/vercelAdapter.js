import { Readable } from "node:stream";
import { RfiApp } from "../../src/pipeline.js";
import { STATE_DIR } from "../../src/config.js";
import { runWithState } from "../../src/store.js";
import { RedisState, redisConfigured } from "../../src/redisState.js";
import { createHandler } from "./handler.js";

const QUEUE_LOCK_MS = 290_000; // just under the function's 300-second limit

export async function withVercelApp(fn, { lock = null } = {}) {
  if (!redisConfigured) throw new Error("Redis is not connected. Add Upstash Redis to the Vercel project (Storage tab) so KV_REST_API_URL and KV_REST_API_TOKEN are set.");
  const state = new RedisState(STATE_DIR);
  const lockToken = lock ? await state.lock(lock, QUEUE_LOCK_MS) : null;
  try {
    await state.load();
    return await runWithState(state, async () => {
      const app = new RfiApp({ background: false });
      app.queueBusy = Boolean(lock && !lockToken);
      const result = await fn(app);
      await state.flush();
      return result;
    });
  } finally {
    if (lockToken) await state.unlock(lock, lockToken).catch((error) => console.error("Unlock failed:", error));
  }
}

/** Turns a web Request into the Node-style req/res the handler expects, and returns a web Response. */
export async function toResponse(request, handle) {
  const url = new URL(request.url);
  // vercel.json rewrites /api/* and /evaluation to this function with the original path in __path.
  const original = url.searchParams.get("__path");
  url.searchParams.delete("__path");
  const pathname = original ?? url.pathname;
  const body = ["GET", "HEAD"].includes(request.method) ? Buffer.alloc(0) : Buffer.from(await request.arrayBuffer());
  const req = Readable.from(body.length ? [body] : []);
  req.method = request.method;
  req.url = `${pathname}${url.search}`;
  req.headers = Object.fromEntries([...request.headers].map(([k, v]) => [k.toLowerCase(), v]));

  let status = 200, headers = {}, chunks = [];
  const res = {
    headersSent: false,
    writeHead(s, h = {}) { status = s; headers = { ...headers, ...h }; this.headersSent = true; return this; },
    setHeader(k, v) { headers[k] = v; },
    end(data) { if (data !== undefined) chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(String(data))); this.headersSent = true; },
    destroy() {}
  };
  await handle(req, res);
  return new Response(chunks.length ? Buffer.concat(chunks) : null, { status, headers });
}

export const vercelHandler = createHandler({ withApp: withVercelApp });
