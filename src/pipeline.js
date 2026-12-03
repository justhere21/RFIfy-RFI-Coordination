
import fs from "node:fs";
import path from "node:path";
import { storePaths, DIRECTORY_SEED_FILE, EVAL_SETS } from "./config.js";
import { readJson, writeJson, jsonExists, listJson, ensureDir, nowIso, newId } from "./store.js";
import { fileStore } from "./fileStore.js";
import { Directory, DirectoryError } from "./directory.js";
import { LogStore, parseLogFile, LogFileError } from "./logs.js";
import { matchEvidence } from "./match.js";
import { Notifications } from "./notifications.js";
import { parseRfiFile, RfiFileError, stableHash } from "./upload.js";
import { validateRfi } from "./validate.js";
import { evaluateResult, loadAnswerKeys } from "./evaluate.js";
import { calculateDaysToAnswer, checkRfiMetrics, DAY_COUNT_MODE, DAY_UNIT, MetricInputError } from "./rfiMetrics.js";

/** An error with an HTTP status, so the server can answer 400/403/404/409. */
export class HttpError extends Error {
  constructor(status, message) { super(message); this.name = "HttpError"; this.status = status; }
}

export const WORKFLOW = {
  NEEDS_REVIEW: "needs_review",
  AWAITING: "awaiting_response",
  CLARIFICATION: "clarification_requested",
  ANSWERED: "answered",
  REJECTED: "rejected"
};

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
export const recordKey = (rfi, fallback) => (typeof rfi?.RFI_ID === "string" && SAFE_ID.test(rfi.RFI_ID) ? rfi.RFI_ID : fallback);
const personRef = (p) => ({ id: p.id, name: p.name, company: p.company ?? null, role: p.role });
const FILE_TYPES = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };
export const fileContentType = (name) => FILE_TYPES[path.extname(name).toLowerCase()] ?? null;

/** Today's date in the server's local time zone, as YYYY-MM-DD. */
export function localToday(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function text(body, field, { required = false, max = 5000, label = field } = {}) {
  let value = body?.[field];
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new HttpError(400, `${label} must be text`);
  value = value.trim();
  if (required && !value) throw new HttpError(400, `${label} is required`);
  if (value.length > max) throw new HttpError(400, `${label} is longer than ${max} characters`);
  return value;
}

function addEvent(record, actor, kind, textValue, { detail = "", visible = "all", detailVisible = visible } = {}) {
  record.events ??= [];
  record.events.push({ at: nowIso(), actor, kind, text: textValue, ...(detail ? { detail } : {}), visible, detail_visible: detailVisible });
}

function freshReview(conflicts) {
  return {
    workflow_status: WORKFLOW.NEEDS_REVIEW,
    decision: null, routed_to: null, reject_reason: null, approval: null, clarification_request: null, response: null,
    findings: conflicts.map((_, i) => ({ id: `F${i + 1}`, state: "ai", reason: "" }))
  };
}

/** One set of status names, the same for the GC, subcontractors and design. */
const STATUS_LABEL = { processing: "Processing", needs_fixing: "Needs fixing", gc_review: "GC review", revision: "Revision requested", marked_invalid: "Marked invalid", clarification: "Clarification requested", with_reviewer: "With design", answered: "Answered", rejected: "Rejected" };
/** Design's four options. Approve closes the RFI; clarification keeps it with design; revision and invalid send it back to the GC. */
export const DESIGN_OPTIONS = { approve: "Approve", request_clarification: "Request clarification", request_revision: "Request revision", mark_invalid: "Mark as invalid" };
/** Fields the GC can edit, with their display names. */
export const EDITABLE_FIELDS = { Title: "Title", Simple_Problem: "Question", Schedule_Delay_Days: "Schedule delay", Direct_Fix_Cost: "Direct fix cost" };

/** Something the AI hasn't seen yet. Shown to the GC as "New information since the last AI review". */
function addNewInfo(record, textValue) {
  record.new_info = [...(record.new_info ?? []), { text: textValue, at: nowIso() }];
}

/**
 * Keeps the workflow when the AI reassesses. A finding the GC already reviewed keeps
 * its state when the AI raises it again (same type and evidence); anything else is new
 * and must be reviewed. While design has the RFI, new findings are marked as such.
 */
function carryReview(prior, oldConflicts, conflicts) {
  const sameAs = (a, b) => a.conflict_type === b.conflict_type && [...(a.evidence_refs ?? [])].sort().join() === [...(b.evidence_refs ?? [])].sort().join();
  const routed = Boolean(prior.routed_to);
  const used = new Set();
  const findings = conflicts.map((c, i) => {
    const j = oldConflicts.findIndex((o, k) => !used.has(k) && prior.findings[k] && sameAs(o, c));
    if (j >= 0) { used.add(j); return { ...prior.findings[j], id: `F${i + 1}` }; }
    return { id: `F${i + 1}`, state: "ai", reason: "", ...(routed ? { new_since_routing: true } : {}) };
  });
  return { ...prior, findings };
}
const WORKFLOW_PILL = { needs_review: "gc_review", clarification_requested: "clarification", awaiting_response: "with_reviewer", answered: "answered", rejected: "rejected" };

export class RfiApp {
  /**
   * @param {object} o
   * @param {string} [o.stateDir]   state folder (live app by default)
   * @param {"live"|"eval"} [o.mode] eval mode never adds companies to the directory
   * @param {Function} [o.triage]   triage function (tests, evaluation); otherwise Gemini or the offline stand-in
   */
  constructor({ stateDir, mode = "live", triage = null, answerKeyFiles = null, background = true } = {}) {
    this.paths = storePaths(stateDir);
    this.mode = mode;
    ensureDir(this.paths.resultsDir);
    this.directory = new Directory(this.paths.directoryFile, { seedFile: DIRECTORY_SEED_FILE, autoAdd: mode === "live" });
    if (mode === "live") this.directory.bootstrapGcPassword(process.env.INITIAL_GC_PASSWORD);
    this.files = fileStore(this.paths.filesDir);
    /** false on Vercel: nothing runs after a response, so the browser asks for processing (processNext). */
    this.background = background;
    this.logs = new LogStore(this.paths.logsFile);
    this.notifications = new Notifications(this.paths.notificationsFile);
    this.submissions = readJson(this.paths.submissionsFile, []);
    this.triageFn = triage;
    this.answerKey = loadAnswerKeys(answerKeyFiles ?? Object.entries(EVAL_SETS).map(([set, s]) => ({ file: s.key, set })));
    this.working = false;
    this.current = null;
  }

  /* ---------- records ---------- */

  resultPath(key) { return path.join(this.paths.resultsDir, `${key}.json`); }
  getRecord(key) {
    if (typeof key !== "string" || !SAFE_ID.test(key)) return null;
    const file = this.resultPath(key);
    return jsonExists(file) ? readJson(file) : null;
  }
  saveRecord(record) { record.updated_at = nowIso(); writeJson(this.resultPath(record.key), record); return record; }
  listRecords() {
    const out = [];
    for (const name of listJson(this.paths.resultsDir)) {
      try { const r = readJson(path.join(this.paths.resultsDir, name)); if (r?.key) out.push(r); }
      catch (error) { console.warn(`Skipping unreadable result file ${name}: ${error.message}`); }
    }
    return out.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  }
  saveSubmissions() { writeJson(this.paths.submissionsFile, this.submissions); }

  canSee(user, record) {
    if (!user || !record) return false;
    if (user.role === "gc") return true;
    // Design sees only RFIs that have been routed to its company.
    if (user.role === "design") return (record.routed_history ?? []).includes(user.company);
    if (record.company) return record.company === user.company;
    return record.uploaded_by?.id === user.id;
  }

  async triage(rfi, context) {
    if (!this.triageFn) {
      this.triageFn = process.env.RFI_FAKE_AI === "1"
        ? (await import("./fakeTriage.js")).fakeTriageRfi
        : (await import("./triage.js")).triageRfi;
    }
    return this.triageFn(rfi, context);
  }

  /* ---------- submissions ---------- */

  /**
   * One upload: RFI files (required for subcontractors) and optional daily
   * log files, sent together with Submit. Logs are stored first so the RFIs
   * in the same upload can use them.
   */
  submit(user, { rfi_files = [], log_files = [] } = {}) {
    if (!Array.isArray(rfi_files) || !Array.isArray(log_files)) throw new HttpError(400, "rfi_files and log_files must be lists");
    if (!rfi_files.length && !log_files.length) throw new HttpError(400, "Add at least one file");
    if (user.role === "design") throw new HttpError(403, "Design reviewers don't upload RFIs");
    if (user.role === "sub" && !rfi_files.length) throw new HttpError(400, "Add at least one RFI file");
    for (const f of [...rfi_files, ...log_files]) {
      if (typeof f?.name !== "string" || typeof f?.text !== "string") throw new HttpError(400, "Each file needs a name and its text");
    }
    const submission = { id: newId("SUB"), by: personRef(user), at: nowIso(), rfi_files: [], log_files: [], items: [], status: "processing" };

    let logsChanged = false;
    for (const f of log_files) {
      try {
        const parsed = parseLogFile(f.name, f.text);
        const counts = this.logs.ingest(parsed, { uploadId: `${submission.id}:${f.name}`, fileName: f.name, uploadedBy: personRef(user), directory: this.directory });
        submission.log_files.push({ name: f.name, ok: true, counts, ignored: parsed.ignored });
        if (counts.days_added + counts.entries_added + counts.entries_updated + counts.days_updated > 0) logsChanged = true;
      } catch (error) {
        if (!(error instanceof LogFileError)) throw error;
        submission.log_files.push({ name: f.name, ok: false, errors: error.errors.slice(0, 50) });
      }
    }

    const items = [];
    for (const f of rfi_files) {
      try {
        const rows = parseRfiFile(f.name, f.text);
        rows.forEach((row) => items.push({ ...row, file: f.name }));
        submission.rfi_files.push({ name: f.name, ok: true, count: rows.length });
      } catch (error) {
        if (!(error instanceof RfiFileError)) throw error;
        submission.rfi_files.push({ name: f.name, ok: false, errors: error.errors });
      }
    }
    // The same RFI twice in one upload: the later copy wins.
    const lastIndex = new Map();
    items.forEach((item, i) => { const k = recordKey(item.rfi, null); if (k) lastIndex.set(k, i); });

    items.forEach((item, i) => {
      const rfi = item.rfi && typeof item.rfi === "object" && !Array.isArray(item.rfi) ? { ...item.rfi } : item.rfi;
      const idLabel = rfi?.RFI_ID ?? `(${item.file} ${item.where})`;
      const k = recordKey(rfi, null);
      if (k && lastIndex.get(k) !== i) {
        submission.items.push({ rfi_id: idLabel, key: k, result: "replaced", message: "A later copy in this upload replaced it" });
        return;
      }
      if (rfi && typeof rfi === "object" && user.role === "sub" && (rfi.Subcontractor === undefined || rfi.Subcontractor === "")) rfi.Subcontractor = user.company;
      const key = k ?? newId("upload");
      const existing = this.getRecord(key);
      const company = this.directory.companyName(rfi?.Subcontractor);
      if (existing?.company && company && existing.company !== company) {
        submission.items.push({ rfi_id: idLabel, key, result: "conflict", message: `${key} already exists for ${existing.company}. Use a different RFI number.` });
        return;
      }
      if (user.role === "sub" && existing && !this.canSee(user, existing)) {
        submission.items.push({ rfi_id: idLabel, key, result: "conflict", message: `${key} belongs to another company. Use a different RFI number.` });
        return;
      }
      const hash = stableHash(rfi);
      if (existing && existing.content_hash === hash && !["invalid", "error"].includes(existing.status)) {
        submission.items.push({ rfi_id: idLabel, key, result: "duplicate", message: "Already submitted with the same content. Nothing changed." });
        return;
      }
      this.queueRecord(rfi, key, { user, submissionId: submission.id, hash, existing });
      submission.items.push({ rfi_id: idLabel, key, result: existing ? "updated" : "queued", message: existing ? "Uploaded again. The previous review is kept in its history." : "" });
    });

    if (!submission.items.some((i) => ["queued", "updated"].includes(i.result))) submission.status = "complete";
    this.submissions.push(submission);
    this.saveSubmissions();
    if (logsChanged) this.rematchAll();
    const okLogs = submission.log_files.filter((f) => f.ok);
    if (okLogs.length && user.role === "sub") {
      this.notifications.notify(this.directory.gcPeople().map((p) => p.id), {
        kind: "update", title: `${user.name} (${user.company}) uploaded daily logs`,
        text: `${okLogs.map((f) => f.name).join(", ")}. Marked as uploaded by a subcontractor.`, link: "#/directory"
      });
    }
    if (submission.status === "complete") this.finishSubmission(submission);
    this.kick();
    return submission;
  }

  queueRecord(rfi, key, { user, submissionId, hash, existing }) {
    const company = this.directory.companyName(rfi?.Subcontractor) ?? rfi?.Subcontractor ?? null;
    const record = {
      key, status: "queued", rfi, company: existing?.company ?? null,
      uploaded_by: personRef(user), on_behalf: user.role === "gc", submission_id: submissionId, content_hash: hash,
      queued_at: nowIso(), events: existing?.events ?? [], files: existing?.files ?? [], clarifications: [], review: null, evidence: null
    };
    if (existing) addEvent(record, user.name, "submitted", "Uploaded again; the previous review was replaced", { detail: existing.review?.decision ? `The previous decision (${existing.review.decision}) is kept in this history.` : "" });
    else addEvent(record, user.name, "submitted", user.role === "gc" ? `Uploaded by ${user.name} on behalf of ${company ?? "the submitter"}` : "RFI submitted");
    return this.saveRecord(record);
  }

  /** New logs can change which entries match. Triaged RFIs are flagged so the GC can reassess. */
  rematchAll() {
    for (const record of this.listRecords()) {
      if (record.status !== "triaged" || [WORKFLOW.ANSWERED, WORKFLOW.REJECTED].includes(record.review?.workflow_status)) continue;
      const evidence = matchEvidence(record.rfi, record.company, this.logs, this.directory);
      if (evidence.signature === (record.evidence?.signature ?? "")) continue;
      record.evidence_changed = true;
      addEvent(record, "System", "system", `New daily log evidence matched (${evidence.entries.length} entr${evidence.entries.length === 1 ? "y" : "ies"} now). Use Reassess with AI to include it.`, { visible: "gc" });
      this.saveRecord(record);
    }
  }

  submissionDone(submission) {
    return submission.items.filter((i) => ["queued", "updated"].includes(i.result)).every((i) => {
      const r = this.getRecord(i.key);
      return !r || r.submission_id !== submission.id || r.status !== "queued";
    });
  }

  finishSubmission(submission) {
    submission.status = "complete";
    submission.completed_at = nowIso();
    const records = submission.items.filter((i) => ["queued", "updated"].includes(i.result)).map((i) => this.getRecord(i.key)).filter((r) => r?.submission_id === submission.id);
    const ready = records.filter((r) => r.status === "triaged");
    const invalid = records.filter((r) => r.status === "invalid");
    const companies = [...new Set(ready.map((r) => r.company))].join(", ");
    if (ready.length) {
      this.notifications.notify(this.directory.gcPeople().map((p) => p.id), {
        kind: "action",
        title: `${ready.length} RFI${ready.length === 1 ? "" : "s"} from ${companies} ready for review`,
        text: `${submission.by.role === "gc" ? `Uploaded by ${submission.by.name} on behalf of ${companies}` : `Submitted by ${submission.by.name}`}: ${ready.map((r) => r.key).join(", ")}`,
        rfi_key: ready.length === 1 ? ready[0].key : null, link: ready.length === 1 ? `#/rfi/${ready[0].key}` : "#/rfis"
      });
    }
    if (submission.by.role === "sub" && records.length) {
      this.notifications.notify([submission.by.id], {
        kind: "update", title: "Your upload was processed",
        text: `${ready.length} sent to the GC for review${invalid.length ? `, ${invalid.length} need fixing` : ""}.`, link: "#/my"
      });
    }
    this.saveSubmissions();
  }

  /* ---------- processing ---------- */

  async processRecord(key, queuedAt) {
    const record = this.getRecord(key);
    if (!record || record.status !== "queued" || (queuedAt && record.queued_at !== queuedAt)) return record;
    const superseded = () => { const latest = this.getRecord(key); return latest && latest.queued_at !== record.queued_at; };
    const prior = record.review && record.triage_result && ![WORKFLOW.ANSWERED, WORKFLOW.REJECTED].includes(record.review.workflow_status)
      ? { review: record.review, conflicts: record.triage_result.flagged_conflicts ?? [] } : null;
    const uploader = record.uploaded_by;
    const validation = validateRfi(record.rfi, { directory: this.directory, uploader: uploader?.role === "sub" ? { role: "sub", company: uploader.company } : { role: "gc" } });
    record.company = validation.company ?? record.company;
    record.validation = { valid: validation.valid, errors: validation.errors, warnings: validation.warnings };
    record.metrics = checkRfiMetrics(record.rfi);
    record.processed_at = nowIso();

    if (!validation.valid) {
      record.status = "invalid";
      addEvent(record, "System", "invalid", "Checks failed; not sent for review", { detail: validation.errors.map((e) => `${e.field} ${e.message}`.trim()).join("\n") });
      if (superseded()) return this.getRecord(key);
      this.saveRecord(record);
      this.notifications.notify([uploader.id], { kind: "action", title: `${key} needs fixing`, text: validation.errors.slice(0, 3).map((e) => `${e.field} ${e.message}`).join("; "), rfi_key: key, link: `#/rfi/${key}` });
      return record;
    }

    const evidence = matchEvidence(record.rfi, record.company, this.logs, this.directory);
    record.evidence = { items: evidence.entries.map((e) => ({ ref: e.reference_number, reasons: e.match_reasons })), signature: evidence.signature, warnings: evidence.warnings };
    record.validation.warnings.push(...evidence.warnings);
    record.evidence_changed = false;
    const reviewers = this.directory.designReviewers();
    const logUploaders = [...new Map(evidence.entries.map((e) => [e.uploaded_by?.id, e.uploaded_by])).values()].filter(Boolean);
    const materials = (record.files ?? []).filter((f) => f.kind === "material");

    let out;
    try {
      out = await this.triage(record.rfi, { company: record.company, evidence, reviewers, clarifications: record.clarifications ?? [], materials, logUploaders, designThread: record.design_thread ?? [], designNote: record.review?.returned ?? null, edits: record.edits ?? [] });
    } catch (error) {
      record.status = "error";
      record.error = error.message;
      record.prompt = error.prompt ?? null;
      record.raw_model_output = error.raw ?? null;
      addEvent(record, "System", "error", "AI review failed", { detail: error.message, visible: "gc" });
      if (superseded()) return this.getRecord(key);
      return this.saveRecord(record);
    }
    const { prompt, raw, result, model } = out;
    const name = this.directory.companyName(result.suggested_reviewer) ?? reviewers[0]?.name ?? null;
    const missing = (result.missing_information ?? []).map((m) => String(m).trim()).filter(Boolean);
    const severities = (result.flagged_conflicts ?? []).map((c) => c.severity);
    record.recommendation = {
      reviewer: name,
      reviewer_role: this.directory.roleOf(name),
      missing_information: missing,
      clarify_first: missing.length > 0,
      risk: severities.includes("H") ? "High" : severities.includes("M") ? "Medium" : severities.includes("L") ? "Low" : null,
      action: result.recommended_action,
      suggested_status: result.approval_status
    };
    Object.assign(record, { prompt, raw_model_output: raw, model: model ?? null, triage_result: result, error: undefined });
    delete record.error;
    record.evaluation = evaluateResult(result, this.answerKey.get(record.rfi.RFI_ID), { directory: this.directory });
    record.review = prior ? carryReview(prior.review, prior.conflicts, result.flagged_conflicts ?? []) : freshReview(result.flagged_conflicts ?? []);
    record.new_info = [];
    if (!prior && record.rfi.Date_Closed && record.rfi.Simple_Answer) {
      // An RFI uploaded already answered is imported as Answered; its AI review is kept for reference.
      let days = null;
      try { days = calculateDaysToAnswer(record.rfi, { mode: DAY_COUNT_MODE }); } catch { /* shown as a metric warning */ }
      Object.assign(record.review, { workflow_status: WORKFLOW.ANSWERED, decision: "answered before upload", response: { answer: record.rfi.Simple_Answer, date_closed: record.rfi.Date_Closed, days_to_answer: days, at: nowIso() } });
      record.review.findings.forEach((f) => { f.state = "dismissed"; f.reason = "Imported as already answered"; });
    }
    record.status = "triaged";
    const flags = result.flagged_conflicts ?? [];
    const fresh = record.review.findings.filter((f) => f.state === "ai").length;
    if (prior) addEvent(record, "System", "system", `AI reassessment finished${fresh ? `: ${fresh} finding${fresh === 1 ? "" : "s"} to review` : ""}`, { visible: "gc" });
    else addEvent(record, "System", "system", record.review.workflow_status === WORKFLOW.ANSWERED ? "Imported as already answered" : "Processed and sent to the GC for review");
    addEvent(record, model === "Offline stand-in (not AI)" ? "Offline stand-in" : "AI advisor", "ai",
      flags.length ? `AI review complete: ${flags.length} potential conflict${flags.length === 1 ? "" : "s"}` : "AI review complete: no conflicts found",
      { detail: `Recommendation: ${result.recommended_action}\nSuggested reviewer: ${name}${missing.length ? `\nMissing information: ${missing.join("; ")}` : ""}`, visible: "gc" });
    if (superseded()) return this.getRecord(key);
    return this.saveRecord(record);
  }

  /**
   * Processes queued RFIs one at a time. A failure on one RFI never stalls the
   * rest. Calling it while a run is in progress returns that run.
   */
  drain() {
    if (this.draining) { this.rerun = true; return this.draining; }
    this.draining = (async () => {
      do { this.rerun = false; await this.runQueue(); } while (this.rerun);
    })().finally(() => { this.draining = null; });
    return this.draining;
  }

  async runQueue() {
    this.working = true;
    const attempted = new Set();
    try {
      let next;
      while ((next = this.listRecords().find((r) => r.status === "queued"))) {
        const attempt = `${next.key}@${next.queued_at}`;
        if (attempted.has(attempt)) { console.error(`Queue stopped: ${next.key} is still queued after an attempt.`); break; }
        attempted.add(attempt);
        this.current = next.key;
        try {
          await this.processRecord(next.key, next.queued_at);
        } catch (error) {
          console.error(`Processing failed for ${next.key}:`, error);
          const r = this.getRecord(next.key);
          if (r && r.queued_at === next.queued_at) {
            r.status = "error"; r.error = error.message;
            addEvent(r, "System", "error", "Processing failed", { detail: error.message, visible: "gc" });
            this.saveRecord(r);
          }
        }
        const sub = this.submissions.find((s) => s.id === next.submission_id && s.status === "processing");
        if (sub && this.submissionDone(sub)) this.finishSubmission(sub);
      }
    } finally {
      this.current = null;
      this.working = false;
    }
  }
  kick() { if (this.background) this.drain().catch((error) => console.error("Queue error:", error)); }

  /** RFIs waiting for the AI. */
  queuedCount() { return this.listRecords().filter((r) => r.status === "queued").length; }

  /**
   * Processes the next queued RFI and returns how many are still waiting.
   * Used on Vercel, where the browser calls it while RFIs are queued.
   */
  async processNext() {
    const next = this.listRecords().find((r) => r.status === "queued");
    if (!next) return 0;
    this.current = next.key;
    try { await this.processRecord(next.key, next.queued_at); }
    catch (error) {
      console.error(`Processing failed for ${next.key}:`, error);
      const r = this.getRecord(next.key);
      if (r && r.status === "queued") { r.status = "error"; r.error = error.message; addEvent(r, "System", "error", "Processing failed", { detail: error.message, visible: "gc" }); this.saveRecord(r); }
    } finally { this.current = null; }
    const sub = this.submissions.find((s) => s.id === next.submission_id && s.status === "processing");
    if (sub && this.submissionDone(sub)) this.finishSubmission(sub);
    return this.queuedCount();
  }

  /* ---------- review actions ---------- */

  requireWorkflow(record, ...states) {
    if (record.status === "queued" && record.review) throw new HttpError(409, `The AI is reassessing ${record.key}. Try again in a moment.`);
    if (record.status !== "triaged" || !record.review) throw new HttpError(409, `${record.key} has no finished review yet`);
    if (!states.includes(record.review.workflow_status)) throw new HttpError(409, `${record.key} is ${STATUS_LABEL[WORKFLOW_PILL[record.review.workflow_status]] ?? record.review.workflow_status}; that action isn't available`);
  }

  findingAt(record, id) {
    const index = record.review.findings.findIndex((f) => f.id === id);
    if (index < 0) throw new HttpError(404, `No finding ${id} on ${record.key}`);
    return { finding: record.review.findings[index], conflict: record.triage_result.flagged_conflicts[index] ?? {} };
  }

  membersOf(record) { return this.directory.membersOf(record.company); }

  receiveReply(record, user, reply, onBehalf) {
    record.clarifications = [...(record.clarifications ?? []), { text: reply, at: nowIso(), by: { id: user.id, name: user.name, company: onBehalf ? record.company : user.company } }];
    record.review.workflow_status = WORKFLOW.NEEDS_REVIEW;
    addNewInfo(record, onBehalf ? `${user.name} recorded a reply for ${record.company}` : `${user.name} (${record.company}) answered your question`);
    if (record.review.clarification_request) record.review.clarification_request.answered_at = nowIso();
    addEvent(record, onBehalf ? `${user.name} for ${record.company}` : user.name, "reply", onBehalf ? `Reply recorded for ${record.company}` : "Replied to the question", { detail: reply });
    this.notifications.markRfiRead(this.membersOf(record).map((p) => p.id), record.key);
    if (!onBehalf) {
      this.notifications.notify(this.directory.gcPeople().map((p) => p.id), {
        kind: "action", title: `${user.name} (${record.company}) replied on ${record.key}`, text: reply.slice(0, 200), rfi_key: record.key, link: `#/rfi/${record.key}`
      });
    }
  }

  /** A reply to design's question, from the subcontractor or the GC. The first reply hands the RFI back to design. */
  designReply(record, user, reply) {
    const company = record.review.routed_to;
    const by = { id: user.id, name: user.name, company: user.role === "gc" ? "GC" : user.company, role: user.role };
    record.design_thread = [...(record.design_thread ?? []), { kind: "reply", text: reply, at: nowIso(), by }];
    if (record.review.workflow_status === WORKFLOW.CLARIFICATION) {
      record.review.workflow_status = WORKFLOW.AWAITING;
      record.review.clarification_request.answered_at = nowIso();
    }
    addEvent(record, user.name, "reply", `Replied to ${company}'s question`, { detail: reply });
    addNewInfo(record, `${user.name} (${by.company}) answered ${company}'s question`);
    this.notifications.markRfiRead(this.membersOf(record).map((p) => p.id), record.key);
    const link = { rfi_key: record.key, link: `#/rfi/${record.key}` };
    this.notifications.notify(this.directory.membersOf(company).map((p) => p.id), { kind: "action", title: `${user.name} (${by.company}) replied on ${record.key}`, text: reply.slice(0, 200), ...link });
    if (user.role !== "gc") this.notifications.notify(this.directory.gcPeople().map((p) => p.id), { kind: "update", title: `${record.company} answered ${company}'s question on ${record.key}`, text: reply.slice(0, 200), ...link });
    else this.notifications.notify(this.membersOf(record).map((p) => p.id), { kind: "update", title: `The GC answered ${company}'s question on ${record.key}`, text: reply.slice(0, 200), ...link });
  }

  /** Request revision or mark invalid: back to the GC with design's note. */
  designReturn(record, user, type, message) {
    const company = user.company;
    Object.assign(record.review, { workflow_status: WORKFLOW.NEEDS_REVIEW, decision: null, routed_to: null, clarification_request: null, returned: { type, by: user.name, company, message, at: nowIso() } });
    const what = type === "invalid" ? "marked it invalid" : "requested a revision";
    addEvent(record, user.name, "decision", `${company} ${what}`, { detail: message, detailVisible: "staff" });
    addNewInfo(record, `${company} ${what}`);
    const link = { rfi_key: record.key, link: `#/rfi/${record.key}` };
    this.notifications.notify(this.directory.gcPeople().map((p) => p.id), { kind: "action", title: `${company} ${what} on ${record.key}`, text: message.slice(0, 200), ...link });
    this.notifications.notify(this.membersOf(record).map((p) => p.id), { kind: "update", title: `${record.key}: ${company} ${what}`, text: "The GC will follow up.", ...link });
  }

  gcActions() {
    const notifyCompany = (record, title, textValue, kind = "update") =>
      this.notifications.notify(this.membersOf(record).map((p) => p.id), { kind, title, text: textValue, rfi_key: record.key, link: `#/rfi/${record.key}` });
    const OPEN = [WORKFLOW.NEEDS_REVIEW, WORKFLOW.AWAITING, WORKFLOW.CLARIFICATION];
    return {
      confirm_finding: (record, body, user) => {
        this.requireWorkflow(record, ...OPEN);
        const { finding, conflict } = this.findingAt(record, body.finding_id);
        Object.assign(finding, { state: "confirmed", reason: "" });
        addEvent(record, user.name, "finding", `Confirmed conflict: ${conflict.conflict_type ?? finding.id}`, { visible: "gc" });
        if (record.review.routed_to) this.notifications.notify(this.directory.membersOf(record.review.routed_to).map((p) => p.id), { kind: "update", title: `The GC confirmed a new conflict on ${record.key}`, text: `${conflict.conflict_type}: ${conflict.details ?? ""}`.slice(0, 200), rfi_key: record.key, link: `#/rfi/${record.key}` });
      },
      dismiss_finding: (record, body, user) => {
        this.requireWorkflow(record, ...OPEN);
        const reason = text(body, "reason", { required: true, label: "A reason for dismissing" });
        const { finding, conflict } = this.findingAt(record, body.finding_id);
        Object.assign(finding, { state: "dismissed", reason });
        addEvent(record, user.name, "finding", `Dismissed finding: ${conflict.conflict_type ?? finding.id}`, { detail: `Reason: ${reason}`, visible: "gc" });
      },
      reopen_finding: (record, body, user) => {
        this.requireWorkflow(record, ...OPEN);
        const { finding, conflict } = this.findingAt(record, body.finding_id);
        Object.assign(finding, { state: "ai", reason: "" });
        addEvent(record, user.name, "finding", `Reopened finding: ${conflict.conflict_type ?? finding.id}`, { visible: "gc" });
      },
      approve: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
        const open = record.review.findings.filter((f) => f.state === "ai").length;
        if ((record.new_info ?? []).length) throw new HttpError(409, "New information came in since the last AI review. Reassess with AI before routing.");
        if (open) throw new HttpError(409, `Confirm or dismiss ${open} AI finding${open === 1 ? "" : "s"} before routing`);
        const recipient = text(body, "recipient", { required: true, label: "Route to" });
        const name = this.directory.companyName(recipient);
        const option = this.directory.designReviewers().find((o) => o.name === name);
        if (!option) throw new HttpError(400, `${recipient} is not a design reviewer. Route to the architect or an engineer.`);
        const approval = { next_action: text(body, "next_action"), message: text(body, "message"), notes: text(body, "notes"), at: nowIso(), by: user.name };
        Object.assign(record.review, { decision: "approved", workflow_status: WORKFLOW.AWAITING, routed_to: name, last_routed_to: name, approval, returned: null, clarification_request: null });
        record.review.findings.forEach((f) => delete f.new_since_routing);
        record.routed_history = [...new Set([...(record.routed_history ?? []), name])];
        addEvent(record, user.name, "decision", `Approved and routed to ${name}`, { detail: [approval.message, approval.notes && `Internal notes: ${approval.notes}`].filter(Boolean).join("\n"), detailVisible: "gc" });
        notifyCompany(record, `${record.key} was approved and routed to ${name}`, `${option.role} will respond.`);
        const designers = this.directory.membersOf(name);
        this.notifications.notify(designers.map((p) => p.id), { kind: "action", title: `${record.key} routed to ${name} for a response`, text: approval.message || record.rfi?.Title || "", rfi_key: record.key, link: `#/rfi/${record.key}` });
        if (!designers.length) addEvent(record, "System", "system", `No one from ${name} is on the team yet. Record their response yourself.`, { visible: "gc" });
      },
      request_clarification: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
        const message = text(body, "message", { required: true, label: "A question for the subcontractor" });
        const notes = text(body, "notes");
        Object.assign(record.review, { workflow_status: WORKFLOW.CLARIFICATION, clarification_request: { message, notes, at: nowIso(), by: user.name } });
        addEvent(record, user.name, "question", `Asked ${record.company} a question`, { detail: message });
        if (notes) addEvent(record, user.name, "note", "Internal notes on the question", { detail: notes, visible: "gc" });
        const sent = notifyCompany(record, `Question on ${record.key} from ${user.name}`, message, "action");
        if (!sent) addEvent(record, "System", "system", `No one from ${record.company} is on the team yet, so nobody was notified. Record their reply yourself with "Record reply for subcontractor".`, { visible: "gc" });
      },
      reject: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
        const reason = text(body, "reason", { required: true, label: "A reason for rejecting" });
        Object.assign(record.review, { decision: "rejected", workflow_status: WORKFLOW.REJECTED, reject_reason: reason });
        addEvent(record, user.name, "decision", "Rejected", { detail: `Reason: ${reason}` });
        notifyCompany(record, `${record.key} was rejected`, reason);
      },
      record_response: (record, body, user) => {
        // The GC records design's approval only when that company has no one in the app.
        this.requireWorkflow(record, WORKFLOW.AWAITING);
        if (this.directory.membersOf(record.review.routed_to).length) throw new HttpError(409, `${record.review.routed_to} responds in the app`);
        this.designApprove(record, user, body, true);
      },
      reply_to_design: (record, body, user) => {
        const r = record.review;
        const asked = r?.workflow_status === WORKFLOW.CLARIFICATION && r.clarification_request?.from === "design";
        const ongoing = r?.workflow_status === WORKFLOW.AWAITING && (record.design_thread ?? []).length;
        if (!asked && !ongoing) { this.requireWorkflow(record, "__none__"); }
        this.requireWorkflow(record, WORKFLOW.CLARIFICATION, WORKFLOW.AWAITING);
        this.designReply(record, user, text(body, "reply", { required: true, label: "The reply" }));
      },
      recall: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.AWAITING, WORKFLOW.CLARIFICATION);
        const company = record.review.routed_to;
        if (!company) throw new HttpError(409, `${record.key} isn't with design`);
        const message = text(body, "message");
        Object.assign(record.review, { workflow_status: WORKFLOW.NEEDS_REVIEW, decision: null, routed_to: null, clarification_request: null, returned: { type: "recalled", by: user.name, company: "GC", message, at: nowIso() } });
        addEvent(record, user.name, "decision", `Took it back from ${company}`, { detail: message, detailVisible: "staff" });
        this.notifications.notify(this.directory.membersOf(company).map((p) => p.id), { kind: "update", title: `The GC took ${record.key} back`, text: message || "No response needed from you for now.", rfi_key: record.key, link: `#/rfi/${record.key}` });
      },
      edit_rfi: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
        const fields = body.fields && typeof body.fields === "object" ? body.fields : {};
        const next = { ...record.rfi };
        const changes = [];
        for (const [field, label] of Object.entries(EDITABLE_FIELDS)) {
          if (!Object.hasOwn(fields, field)) continue;
          let value = fields[field];
          if (field === "Schedule_Delay_Days") {
            value = typeof value === "string" ? value.trim() : value;
            if (value === "" || value === null) throw new HttpError(400, "Schedule delay is required (0 if none)");
            value = Number(value);
            if (!Number.isInteger(value) || value < 0) throw new HttpError(400, "Schedule delay must be a whole number of days, 0 or more");
          } else {
            value = String(value ?? "").trim();
            if (!value && field !== "Direct_Fix_Cost") throw new HttpError(400, `${label} can't be empty`);
          }
          if (String(value) === String(next[field] ?? "")) continue;
          changes.push({ field, label, from: next[field] ?? null, to: value });
          next[field] = value;
        }
        if (!changes.length) throw new HttpError(400, "Nothing changed");
        const validation = validateRfi(next, { directory: this.directory, uploader: { role: "gc" } });
        if (!validation.valid) throw new HttpError(400, validation.errors.map((e) => `${e.field} ${e.message}`.trim()).join("; "));
        if (next.Total_Delay_Cost !== undefined) { try { next.Total_Delay_Cost = calculateTotalDelayCost(next); } catch { /* shown as a metric warning */ } }
        record.rfi = next;
        record.metrics = checkRfiMetrics(next);
        const at = nowIso();
        record.edits = [...(record.edits ?? []), ...changes.map((c) => ({ ...c, at, by: user.name }))];
        const labels = changes.map((c) => c.label).join(", ");
        addEvent(record, user.name, "edit", `The GC edited the RFI: ${labels}`, { detail: changes.map((c) => c.field === "Simple_Problem" ? "Question rewritten" : `${c.label}: ${c.from ?? "—"} → ${c.to === "" ? "—" : c.to}`).join("\n") });
        addNewInfo(record, `${user.name} edited ${labels.toLowerCase()}`);
      },
      reply_on_behalf: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.CLARIFICATION);
        if (record.review.clarification_request?.from === "design") throw new HttpError(409, "Use Reply to answer design's question");
        this.receiveReply(record, user, text(body, "reply", { required: true, label: "The reply" }), true);
      },
      reassess: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.NEEDS_REVIEW, WORKFLOW.AWAITING, WORKFLOW.CLARIFICATION);
        record.status = "queued";
        record.queued_at = nowIso();
        record.submission_id = null;
        addEvent(record, user.name, "system", "Asked the AI to reassess", { detail: [record.evidence_changed && "New daily log evidence", ...(record.new_info ?? []).map((n) => n.text)].filter(Boolean).join("\n"), visible: "gc" });
      },
      retry: (record, body, user) => {
        if (record.status !== "error") throw new HttpError(409, `${record.key} has no failed review to retry`);
        record.status = "queued";
        record.queued_at = nowIso();
        addEvent(record, user.name, "system", "Retried the review", { visible: "gc" });
      }
    };
  }

  designActions() {
    const mine = (record, ...states) => {
      this.requireWorkflow(record, ...states);
      if (record.review.routed_to !== undefined && record.review.routed_to !== null && record.review.routed_to !== arguments[0]) { /* checked below */ }
    };
    const check = (record, user, ...states) => {
      this.requireWorkflow(record, ...states);
      if (record.review.routed_to !== user.company) throw new HttpError(403, `${record.key} is routed to ${record.review.routed_to ?? "no one"}`);
    };
    void mine;
    return {
      approve: (record, body, user) => { check(record, user, WORKFLOW.AWAITING); this.designApprove(record, user, body, false); },
      request_clarification: (record, body, user) => {
        check(record, user, WORKFLOW.AWAITING);
        const message = text(body, "message", { required: true, label: `A question for ${record.company}` });
        const at = nowIso();
        Object.assign(record.review, { workflow_status: WORKFLOW.CLARIFICATION, clarification_request: { message, notes: "", at, by: user.name, from: "design", company: user.company } });
        record.design_thread = [...(record.design_thread ?? []), { kind: "question", text: message, at, by: { id: user.id, name: user.name, company: user.company, role: "design" } }];
        addEvent(record, user.name, "question", `${user.company} asked ${record.company} a question`, { detail: message });
        const link = { rfi_key: record.key, link: `#/rfi/${record.key}` };
        const sent = this.notifications.notify(this.membersOf(record).map((p) => p.id), { kind: "action", title: `Question on ${record.key} from ${user.company}`, text: message.slice(0, 200), ...link });
        this.notifications.notify(this.directory.gcPeople().map((p) => p.id), { kind: "update", title: `${user.company} asked ${record.company} a question on ${record.key}`, text: `${message.slice(0, 180)} (you can answer too)`, ...link });
        if (!sent) addEvent(record, "System", "system", `No one from ${record.company} is on the team yet. The GC can answer instead.`, { visible: "staff" });
      },
      request_revision: (record, body, user) => {
        check(record, user, WORKFLOW.AWAITING);
        this.designReturn(record, user, "revision", text(body, "message", { required: true, label: "What needs to change" }));
      },
      mark_invalid: (record, body, user) => {
        check(record, user, WORKFLOW.AWAITING);
        this.designReturn(record, user, "invalid", text(body, "message", { required: true, label: "Why it's invalid" }));
      }
    };
  }

  /** Design approves, with an optional message. A message makes it "Approved with conditions" and alerts the subcontractor. */
  designApprove(record, user, body, onBehalf) {
    const message = text(body, "message");
    const conditions = Boolean(message);
    const label = conditions ? "Approved with conditions" : "Approved";
    const company = record.review.routed_to;
    const actor = onBehalf ? `${user.name} for ${company}` : user.name;
    const dateClosed = onBehalf ? text(body, "date_closed", { required: true, label: "Date answered" }) : localToday();
    let days;
    try { days = calculateDaysToAnswer({ Date_Sent: record.rfi?.Date_Sent, Date_Closed: dateClosed }, { mode: DAY_COUNT_MODE }); }
    catch (error) { if (error instanceof MetricInputError) throw new HttpError(400, error.message); throw error; }
    Object.assign(record.rfi, { Date_Closed: dateClosed, Simple_Answer: conditions ? `${label}: ${message}` : label, Days_To_Answer: days });
    record.metrics = checkRfiMetrics(record.rfi);
    Object.assign(record.review, { workflow_status: WORKFLOW.ANSWERED, decision: "answered", response: { type: "approved", label, answer: message, conditions, company, date_closed: dateClosed, days_to_answer: days, at: nowIso(), by: actor } });
    addEvent(record, actor, "response", `${company}: ${label}`, { detail: message });
    addEvent(record, "System", "system", `Closed. Days to answer: ${days} ${DAY_UNIT}${days === 1 ? "" : "s"}`);
    const link = { rfi_key: record.key, link: `#/rfi/${record.key}` };
    this.notifications.notify(this.membersOf(record).map((p) => p.id), conditions
      ? { kind: "action", title: `${record.key} approved with conditions: read them before starting`, text: message.slice(0, 200), ...link }
      : { kind: "update", title: `${record.key} approved by ${company}`, text: "No conditions.", ...link });
    this.notifications.notify(this.directory.gcPeople().map((p) => p.id), { kind: "update", title: `${record.key}: ${label} (${company})`, text: (message || "No conditions.").slice(0, 200), ...link });
  }

  subActions() {
    return {
      reply: (record, body, user) => {
        this.requireWorkflow(record, WORKFLOW.CLARIFICATION);
        const reply = text(body, "reply", { required: true, label: "Your reply" });
        if (record.review.clarification_request?.from === "design") this.designReply(record, user, reply);
        else this.receiveReply(record, user, reply, false);
      }
    };
  }

  applyAction(user, key, body = {}) {
    const record = this.getRecord(key);
    if (!record || !this.canSee(user, record)) throw new HttpError(404, `No RFI found for ${key}`);
    const actions = user.role === "gc" ? this.gcActions() : user.role === "design" ? this.designActions() : this.subActions();
    const handler = Object.hasOwn(actions, body.action) ? actions[body.action] : null;
    if (!handler) throw new HttpError(user.role === "gc" ? 400 : 403, `${body.action ?? "(none)"} isn't available to you`);
    handler(record, body, user);
    this.saveRecord(record);
    if (record.status === "queued") this.kick();
    return record;
  }

  /* ---------- files on an RFI ---------- */

  async attachFile(user, key, fileName, buffer, note = "") {
    const record = this.getRecord(key);
    if (!record || !this.canSee(user, record)) throw new HttpError(404, `No RFI found for ${key}`);
    const wf = record.review?.workflow_status;
    if (user.role === "gc") {
      if (record.status !== "triaged" || [WORKFLOW.ANSWERED, WORKFLOW.REJECTED].includes(wf)) throw new HttpError(409, "Material can only be added to an open RFI");
    } else if (user.role === "design") {
      if (![WORKFLOW.AWAITING, WORKFLOW.CLARIFICATION].includes(wf) || record.review.routed_to !== user.company) throw new HttpError(409, "You can attach files while the RFI is with you");
    } else if (wf !== WORKFLOW.CLARIFICATION) {
      throw new HttpError(409, "You can attach files when you've been asked for more information");
    }
    const name = (path.basename(String(fileName ?? "")).replace(/[^A-Za-z0-9._ -]/g, "_").replace(/^\.+/, "").slice(0, 120)) || "file";
    if (!fileContentType(name)) throw new HttpError(415, "Files must be PDF, PNG or JPG");
    if (!buffer?.length) throw new HttpError(400, "The file is empty");
    const storedAs = `${Date.now()}-${name.replace(/ /g, "_")}`;
    const where = await this.files.put(key, storedAs, buffer, fileContentType(name));
    // material = GC's internal material; submittal = from the subcontractor; response = design's sketch or markup.
    const kind = { gc: "material", design: "response", sub: "submittal" }[user.role];
    record.files = [...(record.files ?? []), { name, stored_as: storedAs, size: buffer.length, uploaded_at: nowIso(), by: user.name, kind, note: String(note ?? "").slice(0, 500), ...where }];
    addEvent(record, user.name, "file", kind === "material" ? `Added material: ${name}` : `Attached ${name}`, { detail: note, visible: kind === "material" ? "gc" : "all" });
    addNewInfo(record, kind === "material" ? `${user.name} added material: ${name}` : `${user.name} (${user.company}) attached ${name}`);
    return this.saveRecord(record);
  }

  /** The file's bytes, if this user may see it. */
  async readFile(user, key, storedAs) {
    const record = this.getRecord(key);
    if (!record || !this.canSee(user, record)) return null;
    const meta = record.files?.find((f) => f.stored_as === storedAs);
    if (!meta || (user.role !== "gc" && meta.kind === "material")) return null;
    return this.files.get(key, meta);
  }

  /* ---------- views ---------- */

  /** Status, the same for every role. */
  pill(record) {
    if (record.status === "invalid") return { key: "needs_fixing", label: STATUS_LABEL.needs_fixing };
    const wf = record.review?.workflow_status;
    if (!wf || (record.status !== "triaged" && !record.review)) return { key: "processing", label: STATUS_LABEL.processing };
    const k = WORKFLOW_PILL[wf] ?? "processing";
    if (k === "gc_review" && record.review.returned?.type === "invalid") return { key: "marked_invalid", label: STATUS_LABEL.marked_invalid };
    if (k === "gc_review" && record.review.returned?.type === "revision") return { key: "revision", label: STATUS_LABEL.revision };
    return { key: k, label: STATUS_LABEL[k] };
  }

  /** Who owns the RFI right now, the same for every role. */
  assignee(record) {
    if (record.status === "invalid") return { name: record.company ?? record.uploaded_by?.company ?? record.uploaded_by?.name, role: "To fix and re-upload" };
    if (!record.review) return null;
    switch (record.review.workflow_status) {
      case WORKFLOW.NEEDS_REVIEW: return { name: this.directory.gcPeople().map((p) => p.name).join(", ") || "GC", role: "GC" };
      case WORKFLOW.CLARIFICATION: return { name: record.company, role: "Subcontractor" };
      case WORKFLOW.AWAITING: return { name: record.review.routed_to, role: this.directory.roleOf(record.review.routed_to) ?? "Design" };
      default: return null;
    }
  }

  /** Where an RFI sits for a design firm: needs (their turn), waiting (someone else's turn, still theirs), closed. */
  designTab(record, company) {
    const r = record.review ?? {};
    const wf = r.workflow_status;
    const last = r.last_routed_to ?? r.returned?.company ?? (record.routed_history ?? []).at(-1);
    if (wf === WORKFLOW.ANSWERED) return { tab: "closed", label: r.response?.company && r.response.company !== company ? `Answered by ${r.response.company}` : r.response?.label ?? "Answered" };
    if (wf === WORKFLOW.REJECTED) return { tab: "closed", label: "Rejected by the GC" };
    if (r.routed_to && r.routed_to !== company) return { tab: "closed", label: `Now with ${r.routed_to}` };
    if (wf === WORKFLOW.AWAITING && r.routed_to === company) return { tab: "needs", label: "Your response" };
    if (wf === WORKFLOW.CLARIFICATION && r.routed_to === company) return { tab: "waiting", label: `With ${record.company}` };
    if (last === company) return { tab: "waiting", label: "With GC" };
    return { tab: "closed", label: "No longer with you" };
  }

  summary(record, user) {
    const findings = record.review?.findings ?? [];
    return {
      key: record.key, rfi_id: record.rfi?.RFI_ID ?? null, title: record.rfi?.Title ?? null,
      company: record.company ?? record.rfi?.Subcontractor ?? null,
      uploaded_by: record.uploaded_by ? { id: record.uploaded_by.id, name: record.uploaded_by.name } : null,
      on_behalf: Boolean(record.on_behalf), date_sent: record.rfi?.Date_Sent ?? null,
      status: record.status, pill: this.pill(record), assignee: this.assignee(record),
      conditions: Boolean(record.review?.response?.conditions),
      ...(user.role === "gc" ? {
        open_flags: findings.filter((f) => f.state === "ai").length,
        confirmed_flags: findings.filter((f) => f.state === "confirmed").length,
        evidence_changed: Boolean(record.evidence_changed),
        new_info: (record.new_info ?? []).length + (record.evidence_changed ? 1 : 0),
        recommended_reviewer: record.recommendation?.reviewer ?? null,
        missing_info: record.recommendation?.missing_information?.length ?? 0,
        reassessing: record.status === "queued" && Boolean(record.review),
        failed: record.status === "error"
      } : {}),
      ...(user.role === "design" ? { design_tab: this.designTab(record, user.company) } : {}),
      processing: record.key === this.current,
      version: record.updated_at ?? record.queued_at
    };
  }

  listView(user) {
    const records = this.listRecords().filter((r) => this.canSee(user, r));
    if (user.role === "gc") {
      const shown = records.filter((r) => r.status === "triaged" || (r.status === "queued" && r.review));
      const s = shown.map((r) => this.summary(r, user));
      const count = (k) => s.filter((x) => x.pill.key === k).length;
      return {
        rfis: s,
        tabs: { all: s.length, needs: count("gc_review") + count("revision") + count("marked_invalid"), waiting: count("clarification"), reviewer: count("with_reviewer"), answered: count("answered"), rejected: count("rejected") },
        processing: records.filter((r) => r.status === "queued" && !r.review).length,
        failed: records.filter((r) => r.status === "error").length,
        working: this.working
      };
    }
    if (user.role === "design") {
      const s = records.map((r) => this.summary(r, user));
      const count = (t) => s.filter((r) => r.design_tab.tab === t).length;
      return { rfis: s, tabs: { all: s.length, needs: count("needs"), waiting: count("waiting"), closed: count("closed") }, working: this.working };
    }
    const colleagues = new Set(this.directory.membersOf(user.company).map((p) => p.id));
    return {
      rfis: records.map((r) => this.summary(r, user)),
      log_uploads: this.logs.uploads().filter((u) => colleagues.has(u.uploaded_by?.id)).map((u) => ({ file: u.file, at: u.at, by: u.uploaded_by.name, counts: u.counts })).reverse(),
      submissions: this.submissions.filter((s) => colleagues.has(s.by.id)).slice(-10).reverse(),
      working: this.working
    };
  }

  daysOpen(record, today = localToday()) {
    const rfi = record.rfi ?? {};
    if (!rfi.Date_Sent || rfi.Date_Closed || record.review?.workflow_status === WORKFLOW.REJECTED) return null;
    try { return calculateDaysToAnswer({ Date_Sent: rfi.Date_Sent, Date_Closed: today }, { mode: DAY_COUNT_MODE }); } catch { return null; }
  }

  entryView(ref, reasons = []) {
    const e = this.logs.entry(ref);
    if (!e) return null;
    return {
      ref: e.reference_number, date: e.date, type: e.type, company: e.company, work_log: e.work_log ?? null,
      workers: e.workers ?? null, hours_each: e.hours_each ?? null, total_hours: e.total_hours ?? null,
      description: e.description, uploaded_by: e.uploaded_by, reasons
    };
  }

  detailView(user, key) {
    const record = this.getRecord(key);
    if (!record || !this.canSee(user, record)) throw new HttpError(404, "RFI not found");
    const pill = this.pill(record);
    const assignee = this.assignee(record);
    // Visibility: "all", "staff" (GC and design) or "gc".
    const sees = (level = "all") => user.role === "gc" || level === "all" || (level === "staff" && user.role === "design");
    const visibleEvents = (record.events ?? []).filter((e) => sees(e.visible))
      .map((e) => ({ at: e.at, actor: e.actor, kind: e.kind, text: e.text, detail: sees(e.detail_visible ?? e.visible) ? e.detail : undefined }));
    const thread = (record.design_thread ?? []).map((m) => ({ kind: m.kind, text: m.text, at: m.at, by: { name: m.by?.name, company: m.by?.company, role: m.by?.role } }));

    if (user.role === "sub") {
      const pick = ["RFI_ID", "Title", "Subcontractor", "Assigned_Reviewer", "Date_Sent", "Daily_Log_File", "Drawing_Page", "Submittal_File", "Schedule_Delay_Days", "Daily_Overhead_Cost", "Direct_Fix_Cost", "Simple_Problem", "Simple_Answer", "Date_Closed"];
      const rfi = Object.fromEntries(pick.filter((k) => record.rfi?.[k] !== undefined).map((k) => [k, record.rfi[k]]));
      return {
        key, status: record.status, pill, assignee, rfi, company: record.company,
        total_delay_cost: record.metrics?.total_delay_cost ?? null,
        uploaded_by: record.uploaded_by ? { id: record.uploaded_by.id, name: record.uploaded_by.name } : null, on_behalf: record.on_behalf,
        question: record.review?.clarification_request ? { message: record.review.clarification_request.message, at: record.review.clarification_request.at, by: record.review.clarification_request.by, from: record.review.clarification_request.from ?? "gc", company: record.review.clarification_request.company ?? null, answered_at: record.review.clarification_request.answered_at ?? null } : null,
        replies: record.clarifications ?? [],
        design_thread: thread,
        returned: record.review?.returned && record.review.returned.type !== "recalled" ? { type: record.review.returned.type, company: record.review.returned.company } : null,
        can_reply: record.status === "triaged" && record.review?.workflow_status === WORKFLOW.CLARIFICATION,
        routed_to: record.review?.routed_to ?? null,
        reject_reason: record.review?.reject_reason ?? null,
        response: record.review?.response ?? null,
        errors: record.status === "invalid" ? record.validation?.errors ?? [] : [],
        files: (record.files ?? []).filter((f) => f.kind !== "material"),
        updates: visibleEvents,
        version: record.updated_at
      };
    }

    if (user.role === "design") {
      const pick = ["RFI_ID", "Title", "Subcontractor", "Assigned_Reviewer", "Date_Sent", "Drawing_Page", "Submittal_File", "Inspection_File", "Schedule_Delay_Days", "Daily_Overhead_Cost", "Direct_Fix_Cost", "Simple_Problem", "Date_Closed"];
      const rfi = Object.fromEntries(pick.filter((k) => record.rfi?.[k] !== undefined).map((k) => [k, record.rfi[k]]));
      const conflicts = record.triage_result?.flagged_conflicts ?? [];
      const confirmed = (record.review?.findings ?? []).map((f, i) => (f.state === "confirmed" ? conflicts[i] : null)).filter(Boolean)
        .map((c) => ({ conflict_type: c.conflict_type, severity: c.severity, details: c.details }));
      const approval = record.review?.approval;
      return {
        key, status: record.status, pill, assignee, rfi, company: record.company,
        total_delay_cost: record.metrics?.total_delay_cost ?? null,
        routed_to: record.review?.routed_to ?? null,
        routing: approval ? { by: approval.by, at: approval.at, message: approval.message, next_action: approval.next_action } : null,
        confirmed_conflicts: confirmed,
        replies: record.clarifications ?? [],
        design_thread: thread,
        can_respond: record.status === "triaged" && record.review?.workflow_status === WORKFLOW.AWAITING && record.review.routed_to === user.company,
        waiting_on_sub: record.review?.workflow_status === WORKFLOW.CLARIFICATION && record.review.routed_to === user.company,
        reassessing: record.status === "queued",
        returned: record.review?.returned?.company === user.company ? record.review.returned : null,
        response: record.review?.response ?? null,
        design_options: DESIGN_OPTIONS,
        files: (record.files ?? []).filter((f) => f.kind !== "material"),
        updates: visibleEvents,
        version: record.updated_at
      };
    }

    const conflicts = record.triage_result?.flagged_conflicts ?? [];
    const states = record.review?.findings ?? [];
    const evidenceItems = (record.evidence?.items ?? []).map((i) => this.entryView(i.ref, i.reasons)).filter(Boolean);
    const label = (e) => `${e.type === "note" ? "Note" : "Work log"} · ${e.date}${e.company ? ` · ${e.company}` : ""}`;
    const findings = conflicts.map((c, i) => ({
      id: states[i]?.id ?? `F${i + 1}`, state: states[i]?.state ?? "ai", reason: states[i]?.reason ?? "",
      conflict_type: c.conflict_type, severity: c.severity, details: c.details, new_since_routing: Boolean(states[i]?.new_since_routing),
      evidence: (c.evidence_refs ?? []).map((ref) => { const e = this.logs.entry(ref); return { ref, label: e ? label(e) : `${ref} (not in the logs)` }; })
    }));
    const dates = [...new Set(evidenceItems.map((e) => e.date))];
    const uploaders = [...new Map(evidenceItems.map((e) => [e.uploaded_by?.id, e.uploaded_by])).values()].filter(Boolean);
    return {
      ...record,
      prompt: undefined, raw_model_output: record.status === "error" ? record.raw_model_output : undefined,
      view: {
        pill, assignee, company_role: this.directory.roleOf(record.company),
        findings, open_flags: findings.filter((f) => f.state === "ai").length,
        evidence: {
          entries: evidenceItems,
          days: dates.map((d) => ({ date: d, ...(this.logs.day(d) ?? {}), totals: this.logs.dayTotals(d) })),
          uploaders,
          uploaded_by_submitter: uploaders.some((u) => u.role === "sub" && u.company === record.company)
        },
        reviewers: this.directory.designReviewers(),
        design_members: record.review?.routed_to ? this.directory.membersOf(record.review.routed_to).map((p) => p.name) : [],
        new_info: [...(record.evidence_changed ? [{ text: "New daily log evidence matched this RFI", at: null }] : []), ...(record.new_info ?? [])],
        can_reply_design: record.status === "triaged" && ((record.review?.workflow_status === WORKFLOW.CLARIFICATION && record.review.clarification_request?.from === "design") || (record.review?.workflow_status === WORKFLOW.AWAITING && (record.design_thread ?? []).length > 0)),
        editable_fields: EDITABLE_FIELDS,
        company_members: this.directory.membersOf(record.company).map((p) => p.name),
        days_open: this.daysOpen(record), day_unit: DAY_UNIT,
        processing: record.key === this.current,
        version: record.updated_at
      },
      evaluation: undefined
    };
  }

  inbox(user) {
    const items = this.notifications.forPerson(user.id);
    return { items, unread: items.filter((n) => !n.read).length };
  }

  directoryView() {
    const records = this.listRecords();
    const entries = this.logs.allEntries();
    const inRfis = new Set(records.map((r) => r.company));
    const inLogs = new Set(entries.map((e) => e.company));
    const reviewersInRfis = new Set(records.map((r) => this.directory.companyName(r.rfi?.Assigned_Reviewer)));
    // Companies that submit RFIs or do the work; reviewers are listed separately (a reviewer that also submits RFIs appears in both).
    const contractors = this.directory.companies.filter((c) => !c.reviewer_role || inRfis.has(c.name));
    return {
      project: this.directory.data.project,
      people: this.directory.people.map(({ password, ...p }) => ({ ...p, has_password: Boolean(password?.hash), password_set_at: password?.set_at ?? null, company_label: p.company ?? "GC", rfis: records.filter((r) => r.uploaded_by?.id === p.id).length })),
      companies: contractors.map((c) => ({
        ...c,
        found_in: [inRfis.has(c.name) && "RFI uploads", inLogs.has(c.name) && "Daily logs"].filter(Boolean),
        members: this.directory.membersOf(c.name).length
      })),
      reviewers: this.directory.reviewers().map((c) => ({
        name: c.name, role: c.reviewer_role, aliases: c.aliases ?? [], auto_added: Boolean(c.auto_added),
        found_in: [reviewersInRfis.has(c.name) && "RFI uploads (Assigned_Reviewer)", inLogs.has(c.name) && "Daily logs"].filter(Boolean),
        open: records.filter((r) => r.review?.workflow_status === WORKFLOW.AWAITING && r.review.routed_to === c.name).length,
        members: this.directory.membersOf(c.name).map((p) => p.name)
      })),
      join_requests: this.directory.data.join_requests.filter((r) => r.status === "pending").map(({ password, ...r }) => r),
      logs: this.logs.summary()
    };
  }

  /** People and companies for the login page (no sign-in needed). */
  publicDirectory() {
    return {
      project: this.directory.data.project,
      people: this.directory.people.map((p) => ({ id: p.id, name: p.name, role: p.role, company_label: p.company ?? "GC" })),
      companies: this.directory.contractors().map((c) => ({ name: c.name, parent: c.parent })),
      design_companies: this.directory.reviewers().map((c) => ({ name: c.name, role: c.reviewer_role }))
    };
  }

  requestToJoin(body) {
    try {
      const request = this.directory.addJoinRequest({ name: body?.name, company: body?.company, role: body?.role, password: body?.password });
      this.notifications.notify(this.directory.gcPeople().map((p) => p.id), {
        kind: "action", title: `${request.name} asked to join the team`,
        text: `${{ gc: "General Contractor", sub: "Subcontractor", design: "Design" }[request.role]}${request.company ? ` · ${request.company}` : ""}`, link: "#/directory"
      });
      const { password, ...shown } = request;
      return shown;
    } catch (error) {
      if (error instanceof DirectoryError) throw new HttpError(error.status, error.message);
      throw error;
    }
  }

  /** GC sets or resets someone's password. */
  setPasswordFor(user, personId, password) {
    try {
      const person = this.directory.setPassword(personId, password);
      if (person.id !== user.id) this.notifications.notify([person.id], { kind: "update", title: "Your password was reset by the GC", text: `Reset by ${user.name}.` });
      return { id: person.id, name: person.name, has_password: true };
    } catch (error) { if (error instanceof DirectoryError) throw new HttpError(error.status, error.message); throw error; }
  }

  changeOwnPassword(user, current, next) {
    if (!this.directory.checkPassword(user.id, current)) throw new HttpError(400, "Your current password is wrong");
    try { return this.directory.setPassword(user.id, next); }
    catch (error) { if (error instanceof DirectoryError) throw new HttpError(error.status, error.message); throw error; }
  }

  decideJoin(user, id, decision) {
    try { return this.directory.decideJoinRequest(id, decision, user.name); }
    catch (error) { if (error instanceof DirectoryError) throw new HttpError(error.status, error.message); throw error; }
  }

  failedView() {
    return this.listRecords().filter((r) => r.status === "error").map((r) => ({ key: r.key, title: r.rfi?.Title, company: r.company, error: r.error, at: r.processed_at }));
  }
}
