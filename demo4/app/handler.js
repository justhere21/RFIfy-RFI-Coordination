import fs from "node:fs";
import path from "node:path";
import { HttpError, fileContentType, localToday } from "../../src/pipeline.js";
import { PUBLIC_DIR, EVAL_STATE_DIR } from "../../src/config.js";
import { formatReport } from "../../src/report.js";
import { issueToken, readToken, MIN_PASSWORD } from "../../src/auth.js";

const MAX_JSON_BODY = 4 * 1024 * 1024;
export const MAX_FILE_BODY = 4 * 1024 * 1024; // Vercel functions accept at most 4.5 MB per request
const CONTENT_TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

/* ---------- http helpers ---------- */

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBuffer(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0, tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => { size += chunk.length; if (size > limit) tooLarge = true; else chunks.push(chunk); });
    req.on("end", () => (tooLarge ? reject(new HttpError(413, `Upload is larger than ${Math.round(limit / 1024 / 1024)} MB`)) : resolve(Buffer.concat(chunks))));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const buffer = await readBuffer(req, MAX_JSON_BODY);
  if (!buffer.length) return {};
  try { return JSON.parse(buffer.toString("utf8").replace(/^﻿/, "")); }
  catch { throw new HttpError(400, "Request body is not valid JSON"); }
}

function decode(value) {
  try { return decodeURIComponent(value); } catch { throw new HttpError(400, "Malformed URL"); }
}

function serveStatic(res, pathname) {
  const file = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, { error: "Not found" });
  res.writeHead(200, { "Content-Type": CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream" });
  res.end(fs.readFileSync(file));
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ---------- evaluation page (EVAL_PASSWORD) ---------- */

function evaluationPage(res, app, password) {
  const html = (msg) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Evaluation report</title><link rel="stylesheet" href="/styles.css"></head>
<body class="login-page"><main class="login-card"><h1>Evaluation report</h1><p class="muted">Test mode. Enter the evaluation password.</p>${msg ? `<p class="error-box">${esc(msg)}</p>` : ""}
<form method="post" action="/evaluation" class="stack"><label class="lbl">Password<input class="fld" type="password" name="password" required autocomplete="current-password"></label>
<button class="btn btn-primary" type="submit">Open report</button></form><a href="/" class="small-link">Back to sign in</a></main></body></html>`);
  };
  const expected = process.env.EVAL_PASSWORD;
  if (!expected) return html("The evaluation page is off. Set EVAL_PASSWORD to turn it on.");
  if (password === null) return html("");
  if (password !== expected) return html("That password is wrong.");
  const latest = path.join(EVAL_STATE_DIR, "latest_report.txt");
  const evalRun = fs.existsSync(latest) ? fs.readFileSync(latest, "utf8") : "No evaluation run on this server. Run it on your computer: node src/runEvaluation.js";
  const live = app.listRecords().filter((r) => r.evaluation?.status === "evaluated");
  const liveReport = live.length ? formatReport(live, { title: "Live app RFIs that have an answer key" }) : "No live RFIs have an answer key yet.";
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(`${evalRun}\n\n${"=".repeat(150)}\n\n${liveReport}`);
}

/* ---------- routes ---------- */

const RFI_ROUTE = /^\/api\/rfis\/([^/]+)(?:\/(action|files)(?:\/([^/]+))?)?$/;

export function createHandler({ withApp }) {
  function currentUser(req, app) {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
    const data = readToken(token);
    if (!data) return null;
    const person = app.directory.person(data.id);
    // A reset password (new version) or a removed person ends the session.
    return person && (person.password?.v ?? 0) === data.v && person.password?.hash ? person : null;
  }
  function requireUser(req, app, role = null) {
    const user = currentUser(req, app);
    if (!user) throw new HttpError(401, "Please sign in");
    if (role && user.role !== role) throw new HttpError(403, "That page isn't available to you");
    return user;
  }
  const meView = (app, user) => ({
    id: user.id, name: user.name, role: user.role, company: user.company ?? null, company_label: user.company ?? "GC",
    unread: app.notifications.unread(user.id), queued: app.queuedCount(), background: app.background
  });

  async function route(req, res, app) {
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    const m = pathname.match(RFI_ROUTE);

    // Public: login page data, sign-in, join requests, evaluation
    if (req.method === "GET" && pathname === "/api/public") return send(res, 200, { ...app.publicDirectory(), min_password: MIN_PASSWORD });
    if (req.method === "POST" && pathname === "/api/login") {
      const body = await readJson(req);
      const person = app.directory.person(body.person_id);
      if (!person) throw new HttpError(400, "Choose your name");
      if (typeof body.password !== "string" || !body.password) throw new HttpError(400, "Enter your password");
      if (!app.directory.hasPassword(person.id)) {
        throw new HttpError(403, person.role === "gc" ? "No password is set yet. Set INITIAL_GC_PASSWORD on the server, then sign in with it." : "No password is set for you yet. Ask the GC to set one.");
      }
      if (!app.directory.checkPassword(person.id, body.password)) throw new HttpError(401, "That password is wrong");
      return send(res, 200, { token: issueToken(person), user: meView(app, person) });
    }
    if (req.method === "POST" && pathname === "/api/logout") return send(res, 200, { ok: true });
    if (req.method === "POST" && pathname === "/api/join") return send(res, 201, app.requestToJoin(await readJson(req)));
    if (pathname === "/evaluation") {
      if (req.method === "GET") return evaluationPage(res, app, null);
      if (req.method === "POST") {
        const body = new URLSearchParams((await readBuffer(req, 10_000)).toString("utf8"));
        return evaluationPage(res, app, body.get("password") ?? "");
      }
    }

    if (pathname.startsWith("/api/")) {
      const user = requireUser(req, app);
      if (req.method === "GET" && pathname === "/api/me") return send(res, 200, meView(app, user));
      if (req.method === "POST" && pathname === "/api/me/password") {
        const body = await readJson(req);
        const person = app.changeOwnPassword(user, body.current, body.password);
        return send(res, 200, { token: issueToken(person), user: meView(app, person) });
      }
      if (req.method === "POST" && pathname === "/api/process") {
        // Locally the queue runs in the background; on Vercel each call processes one RFI.
        const idle = app.background || app.queueBusy;
        const remaining = idle ? app.queuedCount() : await app.processNext();
        return send(res, 200, { remaining, busy: Boolean(app.queueBusy) });
      }
      if (req.method === "GET" && pathname === "/api/rfis") return send(res, 200, { today: localToday(), ...app.listView(user) });
      if (req.method === "POST" && pathname === "/api/submissions") return send(res, 202, app.submit(user, await readJson(req)));
      if (req.method === "GET" && pathname === "/api/inbox") return send(res, 200, app.inbox(user));
      if (req.method === "POST" && pathname === "/api/inbox/read") {
        const body = await readJson(req);
        app.notifications.markRead(user.id, Array.isArray(body.ids) ? body.ids : null);
        return send(res, 200, app.inbox(user));
      }
      if (pathname === "/api/directory" && req.method === "GET") return send(res, 200, app.directoryView(requireUser(req, app, "gc")));
      const jr = /^\/api\/directory\/requests\/([^/]+)$/.exec(pathname);
      if (jr && req.method === "POST") {
        const gc = requireUser(req, app, "gc");
        const body = await readJson(req);
        return send(res, 200, app.decideJoin(gc, decode(jr[1]), body.decision));
      }
      const pw = /^\/api\/directory\/people\/([^/]+)\/password$/.exec(pathname);
      if (pw && req.method === "POST") {
        const gc = requireUser(req, app, "gc");
        const body = await readJson(req);
        return send(res, 200, app.setPasswordFor(gc, decode(pw[1]), body.password));
      }
      if (pathname === "/api/failed" && req.method === "GET") { requireUser(req, app, "gc"); return send(res, 200, { failed: app.failedView() }); }

      if (m) {
        const key = decode(m[1]);
        const [, , sub, file] = m;
        if (req.method === "GET" && !sub) return send(res, 200, app.detailView(user, key));
        if (req.method === "POST" && sub === "action" && !file) {
          app.applyAction(user, key, await readJson(req));
          return send(res, 200, app.detailView(user, key));
        }
        if (req.method === "POST" && sub === "files" && !file) {
          const name = decode(req.headers["x-file-name"] ?? "");
          const note = decode(req.headers["x-note"] ?? "");
          await app.attachFile(user, key, name, await readBuffer(req, MAX_FILE_BODY), note);
          return send(res, 200, app.detailView(user, key));
        }
        if (req.method === "GET" && sub === "files" && file) {
          const storedAs = decode(file);
          const bytes = await app.readFile(user, key, storedAs);
          if (!bytes) throw new HttpError(404, "File not found");
          res.writeHead(200, { "Content-Type": fileContentType(storedAs) ?? "application/octet-stream", "Content-Disposition": `inline; filename="${storedAs.replace(/"/g, "")}"`, "Cache-Control": "no-store" });
          return res.end(bytes);
        }
      }
      return send(res, 404, { error: "Not found" });
    }
    if (req.method === "GET") return serveStatic(res, pathname);
    return send(res, 404, { error: "Not found" });
  }

  return async function handle(req, res) {
    const { pathname } = new URL(req.url, "http://localhost");
    try {
      // Only one request at a time works the AI queue (Vercel), and it loads state after taking the lock.
      await withApp((app) => route(req, res, app), { lock: req.method === "POST" && pathname === "/api/process" ? "queue" : null });
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      console.error(`${req.method} ${req.url} failed:`, error);
      if (!res.headersSent) send(res, 500, { error: "Something went wrong on the server. Check the server log for details." });
    }
  };
}
