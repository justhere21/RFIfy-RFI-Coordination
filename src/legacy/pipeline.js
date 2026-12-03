import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEAM_TEXT_ONLY_PROFILE, validateRfi, validateDailyReport } from "./validate.js";
import { evaluateResult, loadAnswerKey } from "./evaluate.js";
import { unwrapInput } from "./upload.js";
import { calculateDaysToAnswer, checkRfiMetrics, DAY_COUNT_MODE, DAY_UNIT, MetricInputError } from "./rfiMetrics.js";

/** The demo folder the app reads and writes. */
const DATA_DIR = fileURLToPath(new URL("../../demo3/", import.meta.url));
export const RESULTS_DIR = path.join(DATA_DIR, "results");
export const PREPARED_DIR = path.join(DATA_DIR, "data");
/** Daily logs the AI checks RFIs against. Optional: if missing, RFIs run without log evidence. */
const PREPARED_REPORTS = path.join(PREPARED_DIR, "daily-reports.json");
export const UPLOADS_DIR = path.join(DATA_DIR, "data", "uploads");
export const SUBMITTALS_DIR = path.join(UPLOADS_DIR, "submittals");
const UPLOADED_REPORTS = path.join(UPLOADS_DIR, "daily-reports.json");

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

export const GC = "General Contractor";
export const SUB = "Subcontractor";
export const DESIGN = "Design Team";
export const ROLES = [GC, SUB, DESIGN];

export const WORKFLOW = {
  NEEDS_REVIEW: "needs_review",
  AWAITING: "awaiting_response",
  CLARIFICATION: "clarification_requested",
  ANSWERED: "answered",
  REJECTED: "rejected"
};

/** An error with an HTTP status, so the server can answer 400/404/409 instead of 500. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));

/** Writes to a temp file and renames it into place, so a crash never leaves half a file. */
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, file);
};

export function recordKey(rfi, fallback) {
  const id = rfi?.RFI_ID ?? rfi?.rfi_id;
  return typeof id === "string" && SAFE_ID.test(id) ? id : fallback;
}

const resultPath = (key, resultsDir) => path.join(resultsDir, `${key}_results.json`);

/** Today's date in the server's local time zone, as YYYY-MM-DD. */
export function localToday(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addEvent(record, actor, kind, text, detail = "") {
  record.events ??= [];
  record.events.push({ at: new Date().toISOString(), actor, kind, text, ...(detail ? { detail } : {}) });
}

/* ---------- daily report pool ---------- */

/** Daily reports from a plain array, or from the daily_reports list of a combined file. */
function reportsIn(data) {
  const items = Array.isArray(data) ? data : Array.isArray(data?.daily_reports) ? data.daily_reports : [];
  return items.filter((item) => item && typeof item === "object" && typeof item.report_id === "string");
}

export function loadDailyReportPool(uploadedFile = UPLOADED_REPORTS) {
  const prepared = fs.existsSync(PREPARED_REPORTS) ? reportsIn(readJson(PREPARED_REPORTS)) : [];
  const uploaded = fs.existsSync(uploadedFile) ? reportsIn(readJson(uploadedFile)) : [];
  const pool = new Map();
  for (const report of [...prepared, ...uploaded]) pool.set(report.report_id, report);
  return [...pool.values()];
}

export function addDailyReports(reports, uploadedFile = UPLOADED_REPORTS) {
  const accepted = new Map();
  const rejected = [];
  for (const report of reports) {
    const check = validateDailyReport(report);
    if (check.valid) accepted.set(report.report_id, report);
    else rejected.push({ report_id: report?.report_id ?? null, errors: check.errors });
  }
  if (accepted.size) {
    const existing = fs.existsSync(uploadedFile) ? readJson(uploadedFile) : [];
    writeJson(uploadedFile, [...existing.filter((report) => !accepted.has(report.report_id)), ...accepted.values()]);
  }
  return { accepted: [...accepted.keys()], rejected };
}

/* ---------- records ---------- */

export function saveRecord(record, resultsDir = RESULTS_DIR) {
  record.updated_at = new Date().toISOString();
  writeJson(resultPath(record.key, resultsDir), record);
  return record;
}

export function getRecord(key, resultsDir = RESULTS_DIR) {
  if (typeof key !== "string" || !SAFE_ID.test(key)) return null;
  const file = resultPath(key, resultsDir);
  return fs.existsSync(file) ? readJson(file) : null;
}

/** Skips files that can't be parsed instead of failing the whole list. */
export function listRecords(resultsDir = RESULTS_DIR) {
  if (!fs.existsSync(resultsDir)) return [];
  const records = [];
  for (const name of fs.readdirSync(resultsDir)) {
    if (!name.endsWith("_results.json")) continue;
    try {
      const record = readJson(path.join(resultsDir, name));
      if (record && record.key) records.push(record);
    } catch (error) {
      console.warn(`Skipping unreadable result file ${name}: ${error.message}`);
    }
  }
  return records.sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Queues an RFI for triage. Re-uploading an RFI that already exists keeps its
 * activity history and uploaded submittals, and starts a fresh review.
 */
export function queueRfi(input, key, resultsDir = RESULTS_DIR, submittedBy = null) {
  const { rfi, inputProfile, envelope } = unwrapInput(input);
  const existing = getRecord(key, resultsDir);
  const record = {
    key, status: "queued", rfi, source_label: "Uploaded RFI",
    submitted_by: submittedBy ?? rfi?.Subcontractor ?? existing?.submitted_by ?? null,
    ...(envelope ? { input_envelope: envelope } : {}),
    ...(inputProfile !== undefined ? { input_profile: inputProfile } : {}),
    queued_at: new Date().toISOString(),
    events: existing?.events ?? [],
    submittals: existing?.submittals ?? [],
    clarifications: [],
    review: null
  };
  if (existing) {
    addEvent(record, "Upload", "submitted", "RFI uploaded again; the previous review was replaced",
      existing.review?.decision ? `The previous decision (${existing.review.decision}) is kept in this history.` : "");
  } else {
    addEvent(record, rfi?.Subcontractor || "Upload", "submitted", "RFI submitted");
  }
  return saveRecord(record, resultsDir);
}

/** Marks a queued record as failed, unless it was re-queued in the meantime. */
export function markError(key, queuedAt, error, resultsDir = RESULTS_DIR) {
  const record = getRecord(key, resultsDir);
  if (!record || record.queued_at !== queuedAt) return record;
  record.status = "error";
  record.error = error?.message ?? String(error);
  addEvent(record, "System", "error", "AI review failed", record.error);
  return saveRecord(record, resultsDir);
}

function freshReview(conflicts) {
  return {
    workflow_status: WORKFLOW.NEEDS_REVIEW,
    decision: null,
    routed_to: null,
    reject_reason: null,
    approval: null,
    clarification_request: null,
    response: null,
    findings: conflicts.map((_, index) => ({ id: `F${index + 1}`, state: "ai", reason: "" })),
    recommendation: { status: "ai", previous_status: "ai", edited: null }
  };
}

/**
 * Validates and triages one RFI. Never throws for problems with the RFI or the
 * model: those become an "invalid" or "error" record. With options.queuedAt it
 * will not overwrite a record that was re-uploaded while this run was working.
 */
export async function processRfi(input, options = {}) {
  const resultsDir = options.resultsDir ?? RESULTS_DIR;
  const { rfi, inputProfile, dailyReports: suppliedReports, errors: envelopeErrors } = unwrapInput(input);
  const key = options.key ?? recordKey(rfi, "unknown");
  const existing = getRecord(key, resultsDir) ?? {};
  const base = {
    ...existing,
    key, rfi,
    ...(inputProfile !== undefined ? { input_profile: inputProfile } : {}),
    processed_at: new Date().toISOString(),
    events: existing.events ?? [],
    submittals: existing.submittals ?? [],
    clarifications: existing.clarifications ?? []
  };
  delete base.error;
  delete base.review_source_note;

  const save = (fields) => {
    if (options.queuedAt !== undefined) {
      const latest = getRecord(key, resultsDir);
      if (latest && latest.queued_at !== options.queuedAt) return latest; // superseded by a newer upload
    }
    return saveRecord({ ...base, ...fields }, resultsDir);
  };

  let validation;
  try {
    const reports = suppliedReports !== undefined
      ? (Array.isArray(suppliedReports) ? suppliedReports : [])
      : (inputProfile !== undefined ? [] : options.dailyReportPool ?? loadDailyReportPool());
    validation = validateRfi(rfi, reports, { inputProfile });
    validation.errors.push(...envelopeErrors);
    validation.valid = validation.errors.length === 0;
  } catch (error) {
    addEvent(base, "System", "error", "Validation could not run", error.message);
    return save({ status: "error", error: `Validation could not run: ${error.message}` });
  }

  const { dailyReports, ...validationSummary } = validation;
  const metrics = checkRfiMetrics(rfi);

  if (!validation.valid) {
    addEvent(base, "System", "invalid", "Validation failed; not sent to the AI",
      validationSummary.errors.map((e) => `${e.field} ${e.message}`.trim()).join("\n"));
    return save({ status: "invalid", daily_reports: dailyReports, validation: validationSummary, metrics, triage_result: null, review: null });
  }

  let answerKey = options.answerKey;
  if (!answerKey) {
    try {
      answerKey = inputProfile === TEAM_TEXT_ONLY_PROFILE ? new Map() : loadAnswerKey();
    } catch (error) {
      console.warn(`Answer key unavailable, skipping evaluation: ${error.message}`);
      answerKey = new Map();
    }
  }

  try {
    const triage = options.triage ?? (await import("./triage.js")).triageRfi;
    const { prompt, raw, result, model } = await triage(rfi, dailyReports, { inputProfile, clarifications: base.clarifications });
    const conflicts = result.flagged_conflicts ?? [];
    addEvent(base, "AI advisor", "ai",
      conflicts.length ? `AI review complete: ${conflicts.length} potential conflict${conflicts.length === 1 ? "" : "s"}` : "AI review complete: no conflicts found",
      `Recommendation: ${result.recommended_action}\nSuggested assignee: ${result.current_assignee}`);
    return save({
      status: "triaged",
      daily_reports: dailyReports,
      validation: validationSummary,
      metrics,
      prompt,
      raw_model_output: raw,
      model: model ?? null,
      triage_result: result,
      evaluation: evaluateResult(result, answerKey),
      review: freshReview(conflicts)
    });
  } catch (error) {
    addEvent(base, "System", "error", "AI review failed", error.message);
    return save({
      status: "error",
      daily_reports: dailyReports,
      validation: validationSummary,
      metrics,
      prompt: error.prompt ?? null,
      raw_model_output: error.raw ?? null,
      error: error.message
    });
  }
}

export async function processQueue(rfis, options = {}, onResult = () => {}) {
  const records = [];
  for (const [index, input] of rfis.entries()) {
    const { rfi } = unwrapInput(input);
    const key = recordKey(rfi, `upload-${Date.now()}-${index + 1}`);
    const record = await processRfi(input, { ...options, key });
    records.push(record);
    onResult(record);
  }
  return records;
}

/* ---------- review actions ---------- */

function text(body, field, { required = false, max = 5000, label = field } = {}) {
  let value = body[field];
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new HttpError(400, `${label} must be text`);
  value = value.trim();
  if (required && !value) throw new HttpError(400, `${label} is required`);
  if (value.length > max) throw new HttpError(400, `${label} is longer than ${max} characters`);
  return value;
}

const WORKFLOW_LABEL = {
  [WORKFLOW.NEEDS_REVIEW]: "Needs My Review",
  [WORKFLOW.AWAITING]: "Awaiting Response",
  [WORKFLOW.CLARIFICATION]: "Clarification Requested",
  [WORKFLOW.ANSWERED]: "Answered",
  [WORKFLOW.REJECTED]: "Rejected"
};

function requireWorkflow(record, ...states) {
  if (record.status !== "triaged" || !record.review) {
    throw new HttpError(409, `${record.key} has no finished AI review yet`);
  }
  if (!states.includes(record.review.workflow_status)) {
    throw new HttpError(409, `${record.key} is ${WORKFLOW_LABEL[record.review.workflow_status] ?? record.review.workflow_status}; that action isn't available`);
  }
}

function findingAt(record, id) {
  const index = record.review.findings.findIndex((finding) => finding.id === id);
  if (index < 0) throw new HttpError(404, `No finding ${id} on ${record.key}`);
  return { finding: record.review.findings[index], conflict: record.triage_result.flagged_conflicts[index] ?? {} };
}

const unresolvedCount = (record) => record.review.findings.filter((finding) => finding.state === "ai").length;

const ACTIONS = {
  confirm_finding(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const { finding, conflict } = findingAt(record, body.finding_id);
    Object.assign(finding, { state: "confirmed", reason: "" });
    addEvent(record, role, "finding", `Confirmed conflict: ${conflict.conflict_type ?? finding.id}`);
  },
  dismiss_finding(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const reason = text(body, "reason", { required: true, label: "A reason for dismissing" });
    const { finding, conflict } = findingAt(record, body.finding_id);
    Object.assign(finding, { state: "dismissed", reason });
    addEvent(record, role, "finding", `Dismissed finding: ${conflict.conflict_type ?? finding.id}`, `Reason: ${reason}`);
  },
  reopen_finding(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const { finding, conflict } = findingAt(record, body.finding_id);
    Object.assign(finding, { state: "ai", reason: "" });
    addEvent(record, role, "finding", `Reopened finding: ${conflict.conflict_type ?? finding.id}`);
  },

  edit_recommendation(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const edited = {
      next_action: text(body, "next_action", { required: true, label: "Next action" }),
      recipient: text(body, "recipient", { required: true, label: "Recipient" }),
      message: text(body, "message")
    };
    const rec = record.review.recommendation;
    Object.assign(rec, { status: "edited", previous_status: "edited", edited });
    const ai = record.triage_result;
    addEvent(record, role, "recommendation", "Edited the AI recommendation",
      `Original AI recommendation: ${ai.recommended_action}\nSuggested assignee: ${ai.current_assignee}`);
  },
  dismiss_recommendation(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const rec = record.review.recommendation;
    if (rec.status !== "dismissed") rec.previous_status = rec.status;
    rec.status = "dismissed";
    addEvent(record, role, "recommendation", "Dismissed the AI recommendation", `Recommendation: ${record.triage_result.recommended_action}`);
  },
  restore_recommendation(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const rec = record.review.recommendation;
    rec.status = rec.previous_status === "edited" && rec.edited ? "edited" : "ai";
    addEvent(record, role, "recommendation", "Restored the AI recommendation");
  },

  approve(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const open = unresolvedCount(record);
    if (open) throw new HttpError(409, `Confirm or dismiss ${open} AI finding${open === 1 ? "" : "s"} before approving`);
    const recipient = text(body, "recipient", { required: true, label: "Routing recipient" });
    const approval = { next_action: text(body, "next_action"), message: text(body, "message"), notes: text(body, "notes"), at: new Date().toISOString() };
    Object.assign(record.review, { decision: "approved", workflow_status: WORKFLOW.AWAITING, routed_to: recipient, approval });
    addEvent(record, role, "decision", `Approved & routed to ${recipient}`,
      [approval.message, approval.notes && `Review notes: ${approval.notes}`].filter(Boolean).join("\n"));
  },
  request_clarification(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const message = text(body, "message", { required: true, label: "A clarification message" });
    const notes = text(body, "notes");
    Object.assign(record.review, { workflow_status: WORKFLOW.CLARIFICATION, clarification_request: { message, notes, at: new Date().toISOString() } });
    addEvent(record, role, "decision", `Requested clarification from ${record.rfi?.Subcontractor || "the submitter"}`,
      [message, notes && `Review notes: ${notes}`].filter(Boolean).join("\n"));
  },
  reject(record, body, role) {
    requireWorkflow(record, WORKFLOW.NEEDS_REVIEW);
    const reason = text(body, "reason", { required: true, label: "A reason for rejecting" });
    Object.assign(record.review, { decision: "rejected", workflow_status: WORKFLOW.REJECTED, reject_reason: reason });
    addEvent(record, role, "decision", "Rejected RFI", `Reason: ${reason}`);
  },

  record_response(record, body, role) {
    requireWorkflow(record, WORKFLOW.AWAITING);
    const answer = text(body, "answer", { required: true, label: "A response summary" });
    const dateClosed = text(body, "date_closed", { required: true, label: "Date answered" });
    let days;
    try {
      days = calculateDaysToAnswer({ Date_Sent: record.rfi?.Date_Sent, Date_Closed: dateClosed }, { mode: DAY_COUNT_MODE });
    } catch (error) {
      if (error instanceof MetricInputError) throw new HttpError(400, error.message);
      throw error;
    }
    Object.assign(record.rfi, { Date_Closed: dateClosed, Simple_Answer: answer, Days_To_Answer: days });
    record.metrics = checkRfiMetrics(record.rfi);
    Object.assign(record.review, { workflow_status: WORKFLOW.ANSWERED, response: { answer, date_closed: dateClosed, days_to_answer: days, at: new Date().toISOString() } });
    addEvent(record, role, "response", `Response received from ${record.review.routed_to}`, answer);
    addEvent(record, "System", "system", `Closed. Days to answer: ${days} ${DAY_UNIT}${days === 1 ? "" : "s"}`);
  },
  record_reply(record, body, role, { deferTriage }) {
    requireWorkflow(record, WORKFLOW.CLARIFICATION);
    const reply = text(body, "reply", { required: true, label: "A reply summary" });
    record.clarifications = [...(record.clarifications ?? []), { text: reply, at: new Date().toISOString() }];
    record.review.workflow_status = WORKFLOW.NEEDS_REVIEW;
    if (deferTriage) {
      // A local rehearsal has no second model output. Keep the saved findings for explicit human review.
      record.review = freshReview(record.triage_result?.flagged_conflicts ?? []);
      record.review_source_note = "These AI findings predate the subcontractor’s reply. No new AI review has run.";
    } else {
      record.status = "queued";
      record.queued_at = new Date().toISOString();
    }
    const from = record.rfi?.Subcontractor || "Submitter";
    addEvent(record, `${from} (recorded by ${role})`, "submitted", "Clarification reply received", reply);
    addEvent(record, "System", "system", deferTriage ? record.review_source_note : "AI re-review queued for the updated submission");
  },
  retry_triage(record, body, role) {
    if (record.status !== "error") throw new HttpError(409, `${record.key} has no failed AI review to retry`);
    record.status = "queued";
    record.queued_at = new Date().toISOString();
    addEvent(record, role, "system", "Retried the AI review");
  }
};

const reviewActions = ["confirm_finding", "dismiss_finding", "reopen_finding", "edit_recommendation",
  "dismiss_recommendation", "restore_recommendation", "approve", "request_clarification", "reject"];

export const subcontractorOf = record => record.submitted_by ?? record.rfi?.Subcontractor ?? null;
const designRecipient = name => typeof name === "string" && /\b(design team|designers?|architects?|engineers?)\b/i.test(name);

export function canView(record, actor) {
  if (actor?.role === GC) return true;
  if (actor?.role === SUB) return !!actor.name && actor.name === subcontractorOf(record);
  return actor?.role === DESIGN && designRecipient(record.review?.routed_to) &&
    [WORKFLOW.AWAITING, WORKFLOW.ANSWERED].includes(record.review?.workflow_status);
}

export function availableActions(record, actor) {
  if (!canView(record, actor)) return [];
  const role = actor.role;
  if (record.status === "error" && role === GC) return ["retry_triage"];
  if (record.status !== "triaged") return [];
  switch (record.review?.workflow_status) {
    case WORKFLOW.NEEDS_REVIEW: return role === GC ? reviewActions : [];
    case WORKFLOW.CLARIFICATION:
      return role === SUB || role === GC ? ["record_reply", "upload_submittal"] : [];
    case WORKFLOW.AWAITING:
      return role === DESIGN || (role === GC && !designRecipient(record.review.routed_to))
        ? ["record_response", "upload_submittal"] : [];
    default: return [];
  }
}

function requirePermission(record, actor, action) {
  if (!canView(record, actor)) throw new HttpError(404, "RFI not found");
  if (!availableActions(record, actor).includes(action)) throw new HttpError(403, "This action is unavailable for your role at this stage.");
}

/** Applies one review action for a role and saves the record. */
export function applyAction(key, body = {}, resultsDir = RESULTS_DIR, options = {}) {
  const record = getRecord(key, resultsDir);
  if (!record) throw new HttpError(404, `No RFI found for ${key}`);
  const actor = options.actor ?? { role: body.role };
  if (!ROLES.includes(actor.role)) throw new HttpError(400, "Unknown role");
  const handler = Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null;
  if (!handler) throw new HttpError(400, `Unknown action: ${body.action ?? "(none)"}`);
  requirePermission(record, actor, body.action);
  handler(record, body, actor.role, options);
  return saveRecord(record, resultsDir);
}

/* ---------- submittal uploads ---------- */

const SUBMITTAL_TYPES = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };
export const submittalContentType = (name) => SUBMITTAL_TYPES[path.extname(name).toLowerCase()] ?? null;

function safeFileName(name) {
  const base = path.basename(String(name ?? "")).replace(/[^A-Za-z0-9._ -]/g, "_").replace(/^\.+/, "").slice(0, 120);
  return base || "submittal";
}

export function saveSubmittal(key, fileName, buffer, role, resultsDir = RESULTS_DIR, submittalsDir = SUBMITTALS_DIR, actor = { role }) {
  const record = getRecord(key, resultsDir);
  if (!record) throw new HttpError(404, `No RFI found for ${key}`);
  requirePermission(record, actor, "upload_submittal");
  requireWorkflow(record, WORKFLOW.AWAITING, WORKFLOW.CLARIFICATION);
  const name = safeFileName(fileName);
  if (!submittalContentType(name)) throw new HttpError(415, "Submittals must be PDF, PNG or JPG files");
  if (!buffer?.length) throw new HttpError(400, "The file is empty");

  const storedAs = `${Date.now()}-${name.replace(/ /g, "_")}`;
  const dir = path.join(submittalsDir, key);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, storedAs), buffer);

  record.submittals = [...(record.submittals ?? []), { name, stored_as: storedAs, size: buffer.length, uploaded_at: new Date().toISOString() }];
  addEvent(record, role, "response", `New submittal uploaded: ${name}`);
  return saveRecord(record, resultsDir);
}

/** Absolute path of a stored submittal, or null if it isn't one of this record's files. */
export function submittalPath(key, storedAs, resultsDir = RESULTS_DIR, submittalsDir = SUBMITTALS_DIR) {
  const record = getRecord(key, resultsDir);
  if (!record?.submittals?.some((file) => file.stored_as === storedAs)) return null;
  const file = path.join(submittalsDir, key, storedAs);
  return file.startsWith(path.join(submittalsDir, key) + path.sep) && fs.existsSync(file) ? file : null;
}

/* ---------- views for the API ---------- */

function currentAssignee(record) {
  const rfi = record.rfi ?? {};
  switch (record.review?.workflow_status) {
    case WORKFLOW.AWAITING: return record.review.routed_to;
    case WORKFLOW.CLARIFICATION: return rfi.Subcontractor || "Submitter";
    case WORKFLOW.ANSWERED:
    case WORKFLOW.REJECTED: return null;
    default: return rfi.Assigned_Reviewer || null;
  }
}

function findingsView(record) {
  const conflicts = record.triage_result?.flagged_conflicts ?? [];
  const states = record.review?.findings ?? [];
  return conflicts.map((conflict, index) => ({
    id: states[index]?.id ?? `F${index + 1}`,
    state: states[index]?.state ?? "ai",
    reason: states[index]?.reason ?? "",
    conflict_type: conflict.conflict_type,
    severity: conflict.severity,
    details: conflict.details,
    // Only an explicit citation connects this finding to a source.
    evidence_ref: conflict.evidence_ref ?? null
  }));
}

function recommendationView(record) {
  const result = record.triage_result;
  if (!result) return null;
  const rec = record.review?.recommendation ?? { status: "ai", edited: null };
  const ai = { next_action: result.recommended_action, recipient: result.current_assignee, message: "", suggested_status: result.approval_status };
  return { status: rec.status, ai, effective: rec.status === "edited" && rec.edited ? rec.edited : ai };
}

function daysOpen(record, today) {
  const rfi = record.rfi ?? {};
  const workflow = record.review?.workflow_status;
  if (!rfi.Date_Sent || rfi.Date_Closed || workflow === WORKFLOW.REJECTED) return null;
  try {
    return calculateDaysToAnswer({ Date_Sent: rfi.Date_Sent, Date_Closed: today }, { mode: DAY_COUNT_MODE });
  } catch {
    return null;
  }
}

function gateLabel(record) {
  if (record.status !== "triaged") return { queued: "Awaiting AI review", error: "AI review failed", invalid: "Input needs correction" }[record.status] ?? "Awaiting review";
  switch (record.review?.workflow_status) {
    case WORKFLOW.NEEDS_REVIEW: return "GC approval required";
    case WORKFLOW.CLARIFICATION: return "Subcontractor clarification requested";
    case WORKFLOW.AWAITING: return "GC approved · awaiting response";
    case WORKFLOW.ANSWERED: return "Answered";
    case WORKFLOW.REJECTED: return "GC rejected";
    default: return "Awaiting review";
  }
}

/** Short form of a record for the list. `processing` is the key being triaged now. */
export function recordSummary(record, processingKey = null, actor = { role: GC }) {
  const rfi = record.rfi ?? {};
  const findings = record.review?.findings ?? [];
  return {
    key: record.key,
    rfi_id: rfi.RFI_ID ?? rfi.rfi_id ?? null,
    title: rfi.Title ?? rfi.title ?? null,
    source_label: record.source_label ?? "Saved Demo 3 benchmark",
    subcontractor: subcontractorOf(record),
    assigned_reviewer: rfi.Assigned_Reviewer ?? null,
    date_sent: rfi.Date_Sent ?? null,
    status: record.status,
    processing: record.key === processingKey,
    workflow_status: record.review?.workflow_status ?? null,
    decision: record.review?.decision ?? null,
    current_assignee: currentAssignee(record),
    current_owner: !record.review || record.review.workflow_status === WORKFLOW.NEEDS_REVIEW ? GC : currentAssignee(record),
    approval_gate: gateLabel(record),
    ai_flags: (record.triage_result?.flagged_conflicts ?? []).map(flag => flag.conflict_type).filter(Boolean),
    available_actions: availableActions(record, actor),
    potential_conflicts: findings.filter((finding) => finding.state === "ai").length,
    confirmed_conflicts: findings.filter((finding) => finding.state === "confirmed").length,
    text_only: record.input_profile === TEAM_TEXT_ONLY_PROFILE,
    version: record.updated_at ?? record.processed_at ?? record.queued_at ?? null
  };
}

function stakeholderRecord(record) {
  const visible = structuredClone(record);
  for (const key of ["prompt", "raw_model_output", "evaluation", "input_envelope"]) delete visible[key];
  for (const decision of [visible.review?.approval, visible.review?.clarification_request]) {
    if (decision) delete decision.notes;
  }
  for (const event of visible.events ?? []) {
    // Older saved activity combines a sent message and private notes in a single string.
    if (event.kind === "decision" && event.detail) event.detail = event.detail.split(/(?:^|\n)Review notes:/)[0];
  }
  if (visible.error) visible.error = "The AI review failed. The GC can review the error.";
  if (visible.review?.workflow_status !== WORKFLOW.ANSWERED && visible.rfi) {
    // Saved benchmark inputs include the historical answer before this approval drill has finished.
    for (const key of ["Simple_Answer", "Date_Closed", "Days_To_Answer"]) delete visible.rfi[key];
    if (visible.metrics) visible.metrics.days_to_answer = null;
  }
  return visible;
}

/** The full record plus the derived fields the review screen needs. */
export function recordView(record, processingKey = null, today = localToday(), actor = { role: GC }) {
  const findings = findingsView(record);
  const visible = actor.role === GC ? record : stakeholderRecord(record);
  return {
    ...visible,
    view: {
      ...recordSummary(record, processingKey, actor),
      findings,
      unresolved_findings: findings.filter((finding) => finding.state === "ai").length,
      recommendation: recommendationView(record),
      days_open: daysOpen(visible, today),
      day_unit: DAY_UNIT,
      today
    }
  };
}
