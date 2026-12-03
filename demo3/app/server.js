import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addDailyReports, applyAction, getRecord, HttpError, listRecords, loadDailyReportPool, localToday,
  markError, processRfi, queueRfi, recordKey, recordSummary, recordView, ROLES,
  saveSubmittal, submittalContentType, submittalPath
} from "../../src/pipeline.js";
import { formatReport } from "../../src/report.js";
import { splitUpload, unwrapInput } from "../../src/upload.js";

const PUBLIC_DIR = fileURLToPath(new URL("./public/", import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
// Local only by default. Set HOST=0.0.0.0 to allow other machines (there is no login).
const HOST = process.env.HOST ?? "127.0.0.1";
const MAX_JSON_BODY = 5 * 1024 * 1024;
const MAX_FILE_BODY = 25 * 1024 * 1024;
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};


let working = false;
let current = null;

/**
 * Triages queued RFIs one at a time. A failure on one RFI marks that record as
 * an error and moves on, so one bad RFI can't stall or crash the queue.
 */
async function drainQueue() {
  if (working) return;
  working = true;
  const attempted = new Set();
  try {
    let next;
    while ((next = listRecords().find((record) => record.status === "queued"))) {
      const attempt = `${next.key}@${next.queued_at}`;
      if (attempted.has(attempt)) {
        console.error(`Queue stopped: ${next.key} is still queued after an attempt.`);
        break;
      }
      attempted.add(attempt);
      current = next.key;
      try {
        await processRfi(next.input_envelope ?? next.rfi, {
          key: next.key,
          queuedAt: next.queued_at,
          dailyReportPool: loadDailyReportPool()
        });
      } catch (error) {
        console.error(`Triage failed for ${next.key}:`, error);
        try {
          markError(next.key, next.queued_at, error);
        } catch (saveError) {
          console.error(`Could not record the failure for ${next.key}; stopping the queue:`, saveError);
          break;
        }
      }
    }
  } finally {
    current = null;
    working = false;
  }
}
const startQueue = () => drainQueue().catch((error) => console.error("Queue error:", error));


function handleUpload(body) {
  const { rfis, dailyReports } = splitUpload(body);
  const reports = addDailyReports(dailyReports);
  const stamp = Date.now();
  const queued = rfis.map((input, index) => queueRfi(input, recordKey(unwrapInput(input).rfi, `upload-${stamp}-${index + 1}`)).key);
  startQueue();
  return { queued, daily_reports: reports };
}

/* ---------- http ---------- */

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

/** Reads the body up to `limit` bytes. Over the limit it keeps draining so a 413 can be sent. */
function readBuffer(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) tooLarge = true;
      else chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) reject(new HttpError(413, `Upload is larger than ${Math.round(limit / 1024 / 1024)} MB`));
      else resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}

async function readJson(req) {
  const buffer = await readBuffer(req, MAX_JSON_BODY);
  try {
    return JSON.parse(buffer.toString("utf8").replace(/^\uFEFF/, ""));
  } catch {
    throw new HttpError(400, "Request body is not valid JSON");
  }
}

function decode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new HttpError(400, "Malformed URL");
  }
}

function streamFile(res, file, contentType, extraHeaders = {}) {
  res.writeHead(200, { "Content-Type": contentType, ...extraHeaders });
  fs.createReadStream(file)
    .on("error", (error) => {
      console.error(`Could not read ${file}:`, error);
      res.destroy(error);
    })
    .pipe(res);
}

function serveStatic(res, pathname) {
  const file = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, { error: "Not found" });
  }
  streamFile(res, file, CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream");
}

const RFI_ROUTE = /^\/api\/rfis\/([^/]+)(?:\/(action|submittals)(?:\/([^/]+))?)?$/;

async function route(req, res) {
  const { pathname } = new URL(req.url, "http://localhost");
  const match = pathname.match(RFI_ROUTE);

  if (req.method === "GET" && pathname === "/api/roles") {
    return send(res, 200, { roles: ROLES });
  }
  if (req.method === "GET" && pathname === "/api/rfis") {
    return send(res, 200, { working, today: localToday(), rfis: listRecords().map((record) => recordSummary(record, current)) });
  }
  if (req.method === "GET" && pathname === "/evaluation") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end(formatReport(listRecords()));
  }
  if (req.method === "POST" && pathname === "/api/upload") {
    return send(res, 202, handleUpload(await readJson(req)));
  }

  if (match) {
    const key = decode(match[1]);
    const [, , sub, file] = match;

    if (req.method === "GET" && !sub) {
      const record = getRecord(key);
      if (!record) throw new HttpError(404, "RFI not found");
      return send(res, 200, recordView(record, current));
    }
    if (req.method === "POST" && sub === "action" && !file) {
      const record = applyAction(key, await readJson(req));
      if (record.status === "queued") startQueue();
      return send(res, 200, recordView(record, current));
    }
    if (req.method === "POST" && sub === "submittals" && !file) {
      const name = decode(req.headers["x-file-name"] ?? "");
      const role = decode(req.headers["x-role"] ?? "");
      const record = saveSubmittal(key, name, await readBuffer(req, MAX_FILE_BODY), role);
      return send(res, 200, recordView(record, current));
    }
    if (req.method === "GET" && sub === "submittals" && file) {
      const storedAs = decode(file);
      const filePath = submittalPath(key, storedAs);
      if (!filePath) throw new HttpError(404, "Submittal not found");
      return streamFile(res, filePath, submittalContentType(storedAs) ?? "application/octet-stream",
        { "Content-Disposition": `inline; filename="${storedAs.replace(/"/g, "")}"` });
    }
  }

  if (req.method === "GET" && !pathname.startsWith("/api/")) return serveStatic(res, pathname);
  return send(res, 404, { error: "Not found" });
}

http
  .createServer((req, res) => {
    route(req, res).catch((error) => {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      console.error(`${req.method} ${req.url} failed:`, error);
      if (!res.headersSent) send(res, 500, { error: "Something went wrong on the server. Check the server log for details." });
    });
  })
  .listen(PORT, HOST, () => {
    console.log(`RFI Triage & Status Tracker running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
    startQueue();
  });
