/* RFI Triage & Status Tracker — review screen.
   The AI only advises: nothing is approved, rejected or routed until the user acts. */

const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const NS = "Not supplied";
/** The server says how days are counted (calendar or business). */
const dayUnit = () => state.record?.view?.day_unit ?? "day";

const state = {
  roles: [], role: null,
  tab: "all", q: "", assignee: "all", range: "any", conflictsOnly: false,
  list: [], today: null, working: false,
  selectedKey: null, record: null, shownVersion: null,
  activeRef: null, drafts: {}, polling: null, busy: false
};

/* ---------- small helpers ---------- */

const ICON = {
  warn: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:2px"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg>',
  file: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><path d="M14 2v6h6"></path></svg>',
  lock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>',
  ai: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"></path><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"></path></svg>',
  info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:2px"><circle cx="12" cy="12" r="9"></circle><path d="M12 8h.01"></path><path d="M11 12h1v5h1"></path></svg>',
  pencil: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>'
};

function parseDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
}
const fmtDate = (s) => {
  const d = parseDate(s);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;
};
const fmtTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
};
const calDays = (from, to) => {
  const a = parseDate(from), b = parseDate(to);
  return a && b ? Math.round((b - a) / 86400000) : null;
};

const WF = {
  needs_review: { label: "Needs My Review", cls: "b-needs" },
  awaiting_response: { label: "Awaiting Response", cls: "b-awaiting" },
  clarification_requested: { label: "Clarification Requested", cls: "b-clar" },
  answered: { label: "Answered", cls: "b-answered" },
  rejected: { label: "Rejected", cls: "b-rejected" }
};
const TABS = [["all", "All RFIs"], ["needs", "Needs My Review"], ["awaiting", "Awaiting Response"], ["approved", "Approved"], ["rejected", "Rejected"]];
const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;

/** Processing state first (it's what the user is waiting on), then the workflow status. */
function statusBadges(s) {
  const parts = [];
  if (s.processing) parts.push(badge("b-none", "AI reviewing…"));
  else if (s.status === "queued") parts.push(badge("b-none", "Queued for AI review"));
  else if (s.status === "invalid") parts.push(badge("b-invalid", "Validation failed"));
  else if (s.status === "error") parts.push(badge("b-error", "AI review error"));
  if (s.workflow_status && WF[s.workflow_status]) parts.push(badge(WF[s.workflow_status].cls, WF[s.workflow_status].label));
  return parts.join("");
}
const decisionBadge = (s) =>
  s.decision === "approved" ? badge("b-approved", "Approved") :
  s.decision === "rejected" ? badge("b-rejected", "Rejected") :
  s.workflow_status ? badge("b-none", "No decision yet") : "";

function assigneeLabel(s) {
  if (s.current_assignee) return s.current_assignee;
  if (s.workflow_status === "answered" || s.workflow_status === "rejected") return "None (closed)";
  return "Unassigned";
}

function inTab(s, tab) {
  if (tab === "all") return true;
  if (tab === "needs") return s.workflow_status === "needs_review";
  if (tab === "awaiting") return s.workflow_status === "awaiting_response" || s.workflow_status === "clarification_requested";
  if (tab === "approved") return s.decision === "approved";
  if (tab === "rejected") return s.decision === "rejected";
  return false;
}
function passesFilters(s) {
  const q = state.q.trim().toLowerCase();
  if (q && !`${s.rfi_id ?? s.key} ${s.title ?? ""} ${s.subcontractor ?? ""}`.toLowerCase().includes(q)) return false;
  if (state.assignee !== "all" && assigneeLabel(s) !== state.assignee) return false;
  if (state.range !== "any") {
    const age = calDays(s.date_sent, state.today);
    if (age === null || age < 0 || age > Number(state.range)) return false;
  }
  if (state.conflictsOnly && s.potential_conflicts + s.confirmed_conflicts === 0) return false;
  return true;
}

function notify(message, isError = false) {
  const notice = $("notice");
  notice.textContent = message;
  notice.className = isError ? "notice error" : "notice";
  notice.hidden = !message;
}

async function api(url, options) {
  const res = await fetch(url, options);
  let body = null;
  try {
    body = await res.json();
  } catch {
    // Not JSON (a proxy error page, say): fall through to the status text.
  }
  if (!res.ok) throw new Error(body?.error ?? `${res.status} ${res.statusText}`);
  return body;
}

/* ---------- client-side drafts (kept per RFI and per AI run) ---------- */

function draftFor(record) {
  const id = `${record.key}@${record.processed_at ?? ""}`;
  if (!state.drafts[id]) {
    const rec = record.view.recommendation;
    state.drafts[id] = {
      form: {
        next_action: rec?.effective.next_action ?? "",
        recipient: rec?.ai.recipient ?? "",
        message: rec?.effective.message ?? "",
        notes: ""
      },
      recEditing: false, recDraft: null,
      dismissing: {}, pending: null, rejectReason: "", resp: null
    };
  }
  return state.drafts[id];
}

/* ---------- list ---------- */

function renderTabsAndList() {
  const visible = state.list.filter(passesFilters);
  $("tabs").innerHTML = TABS.map(([id, label]) =>
    `<button type="button" role="tab" class="tab" aria-selected="${state.tab === id}" data-act="tab" data-arg="${id}">${esc(label)} <span class="muted" style="font-weight:500">(${visible.filter((s) => inTab(s, id)).length})</span></button>`).join("");

  const conflicted = state.list.filter((s) => s.potential_conflicts + s.confirmed_conflicts > 0).length;
  const toggle = $("conf-toggle");
  toggle.setAttribute("aria-pressed", String(state.conflictsOnly));
  toggle.innerHTML = `${ICON.warn} Conflict flagged <span class="n">${conflicted}</span>`;

  const assignees = [...new Set(state.list.map(assigneeLabel).filter((a) => a !== "None (closed)"))].sort();
  const select = $("f-assignee");
  const options = `<option value="all">All assignees</option>` + assignees.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join("");
  if (select.dataset.options !== options) {
    select.innerHTML = options;
    select.dataset.options = options;
    if (state.assignee !== "all" && !assignees.includes(state.assignee)) state.assignee = "all";
    select.value = state.assignee;
  }

  const items = visible.filter((s) => inTab(s, state.tab));
  $("list").innerHTML = items.length ? `<ul class="rfi-list">${items.map((s) => {
    const conflict = s.confirmed_conflicts
      ? `<span class="conf-ind confirmed">${ICON.warn}${plural(s.confirmed_conflicts, "confirmed conflict")}</span>`
      : s.potential_conflicts ? `<span class="conf-ind potential">${ICON.warn}${plural(s.potential_conflicts, "potential conflict")}</span>` : "";
    return `<li><button type="button" class="rfi" data-act="pick" data-arg="${esc(s.key)}" aria-current="${s.key === state.selectedKey}">
      <span class="top-line"><span class="id">${esc(s.rfi_id ?? s.key)}</span><span>${esc(fmtDate(s.date_sent) ?? "No date")}</span></span>
      <span class="t">${esc(s.title || "Untitled")}</span>
      <span class="who">${esc(s.subcontractor || "Submitter not supplied")} → ${esc(assigneeLabel(s))}</span>
      <span class="row">${statusBadges(s)}${conflict}</span>
    </button></li>`;
  }).join("")}</ul>`
    : `<div class="empty">${state.list.length ? "No RFIs match this view and these filters." : "No RFIs yet. Use Upload RFIs (JSON) to add some."}</div>`;
}

/* ---------- center column ---------- */

const reportKey = (v) => (typeof v === "string" ? v.trim().replace(/\.[A-Za-z0-9]{1,5}$/, "").toLowerCase() : "");

function centerHTML(record) {
  const r = record.rfi ?? {};
  const v = record.view;
  const val = (x) => (x || x === 0 ? esc(x) : `<span class="ns">${NS}</span>`);
  const metrics = record.metrics ?? { warnings: [] };

  let timing = "";
  if (r.Date_Closed && metrics.days_to_answer != null) timing = `Answered in ${plural(metrics.days_to_answer, dayUnit())}`;
  else if (v.days_open != null) timing = `Open ${plural(v.days_open, dayUnit())}`;

  // references
  const refs = [["Daily log", r.Daily_Log_File], ["Submittal", r.Submittal_File], ["Inspection", r.Inspection_File], ["Drawing", r.Drawing_Page]];
  const chips = refs.map(([kind, key]) => key
    ? `<button type="button" class="chip" data-act="ref" data-arg="${esc(key)}" aria-pressed="${state.activeRef === key}">${ICON.file}<span class="k">${esc(kind)}</span> ${esc(key)}</button>`
    : `<span class="chip missing"><span class="k">${esc(kind)}</span> ${NS}</span>`).join("");

  let panel = "";
  if (state.activeRef) {
    const def = refs.find(([, key]) => key === state.activeRef);
    const kind = def ? def[0] : "Reference";
    const head = `<div class="refpanel-head"><strong>${esc(kind)}: ${esc(state.activeRef)}</strong><button type="button" class="btn-link" data-act="close-ref">Close</button></div>`;
    const log = (record.daily_reports ?? []).find((report) => reportKey(report.report_id) === reportKey(state.activeRef));
    if (log) {
      panel = `<div class="refpanel">${head}
        <dl class="kv"><dt>Report ID</dt><dd>${esc(log.report_id)}</dd><dt>Report date</dt><dd>${esc(fmtDate(log.report_date) ?? log.report_date)}</dd><dt>Reported by</dt><dd>${esc(log.reported_by)}</dd><dt>Location</dt><dd>${esc(log.location)}</dd>${log.labor_count == null ? "" : `<dt>Labor count</dt><dd>${esc(log.labor_count)}</dd>`}<dt>Work description</dt><dd>${esc(log.work_description)}</dd></dl></div>`;
    } else if (kind === "Daily log") {
      panel = `<div class="refpanel">${head}<div class="warn">${ICON.warn}<span>${record.status === "queued" ? "This log is looked up when the AI review runs." : "Not found in the daily report pool, so the AI could not compare the RFI against this log."}</span></div></div>`;
    } else {
      panel = `<div class="refpanel">${head}<div class="info">${ICON.info}<span>Reference only. The app stores this ${esc(kind.toLowerCase())} ID, not the document itself.</span></div></div>`;
    }
  }

  // schedule, cost & timing
  const metricWarn = (code) => metrics.warnings?.find((w) => w.code === code);
  const costWarning = metricWarn("total_delay_cost_mismatch");
  const daysWarning = metricWarn("days_to_answer_mismatch");
  const otherMetricWarnings = (metrics.warnings ?? []).filter((w) => !["total_delay_cost_mismatch", "days_to_answer_mismatch"].includes(w.code));
  const hasCostFields = ["Schedule_Delay_Days", "Daily_Overhead_Cost", "Direct_Fix_Cost", "Total_Delay_Cost"].some((k) => r[k] !== undefined);
  let daysRow;
  if (r.Date_Closed) daysRow = metrics.days_to_answer != null ? plural(metrics.days_to_answer, dayUnit()) : `<span class="ns">Can't calculate</span>`;
  else daysRow = r.Date_Sent ? (v.workflow_status === "rejected" ? "Not answered (rejected)" : "Still open") : `<span class="ns">${NS}</span>`;

  const metricsBlock = hasCostFields || r.Date_Sent ? `
    <dl class="kv">
      <dt>Schedule delay</dt><dd>${Number.isInteger(r.Schedule_Delay_Days) ? plural(r.Schedule_Delay_Days, "day") : `<span class="ns">${NS}</span>`}</dd>
      <dt>Daily overhead</dt><dd>${val(r.Daily_Overhead_Cost)}</dd>
      <dt>Direct fix cost</dt><dd>${val(r.Direct_Fix_Cost)}</dd>
      <dt>Total delay cost</dt><dd>${metrics.total_delay_cost ? `${esc(metrics.total_delay_cost)} <span class="muted" style="font-weight:400;font-size:12px">calculated</span>` : `<span class="ns">Can't calculate: inputs missing</span>`}</dd>
      <dt>Days to answer</dt><dd>${daysRow}</dd>
    </dl>
    <div class="stack" style="gap:8px;margin-top:10px">
      ${costWarning ? `<div class="warn">${ICON.warn}<span>The uploaded Total_Delay_Cost (${esc(r.Total_Delay_Cost)}) doesn't match the calculated ${esc(metrics.total_delay_cost)}. The calculated value is shown.</span></div>` : ""}
      ${!costWarning && metrics.total_delay_cost && r.Total_Delay_Cost ? `<div class="ok">Matches the uploaded total.</div>` : ""}
      ${daysWarning ? `<div class="warn">${ICON.warn}<span>The uploaded Days_To_Answer (${esc(r.Days_To_Answer)}) doesn't match the calculated ${plural(metrics.days_to_answer, dayUnit())}.</span></div>` : ""}
      ${otherMetricWarnings.map((w) => `<div class="warn">${ICON.warn}<span>${esc(w.field)} ${esc(w.message)}</span></div>`).join("")}
    </div>`
    : `<p class="ns" style="margin:0">No schedule, cost or date fields were supplied with this RFI.</p>`;

  // input checks
  const validation = record.validation;
  const issueList = (list) => list.map((e) => `<li><code>${esc(e.code)}</code> ${esc(e.field)} ${esc(e.message)}</li>`).join("");
  const checks = !validation ? `<p class="muted" style="margin:0">Waiting to be validated…</p>` : `
    <p style="margin:0">${validation.valid ? badge("b-approved", "Input valid") : badge("b-invalid", "Validation failed")}</p>
    ${validation.errors.length ? `<ul class="issues">${issueList(validation.errors)}</ul>` : ""}
    ${validation.warnings.length ? `<p class="muted" style="margin:10px 0 0;font-size:13px">Warnings</p><ul class="issues">${issueList(validation.warnings)}</ul>` : ""}`;

  const submittals = (record.submittals ?? []).map((file) =>
    `<a class="chip" href="/api/rfis/${encodeURIComponent(record.key)}/submittals/${encodeURIComponent(file.stored_as)}" target="_blank" rel="noopener">${ICON.file}${esc(file.name)} <span class="k">(uploaded ${esc(fmtTime(file.uploaded_at))})</span></a>`).join("");

  const dotColor = { ai: "#64748B", submitted: "#0F766E", decision: "#1B1F29", finding: "#1B1F29", recommendation: "#1B1F29", response: "#1B1F29", system: "#9CA3AF", error: "#DC2626", invalid: "#DC2626" };
  const events = (record.events ?? []).map((e) => `<li><span class="dot" style="background:${dotColor[e.kind] ?? "#9CA3AF"}"></span><div>
    <div class="ev-when">${esc(fmtTime(e.at))} · ${esc(e.actor)}</div><div style="font-weight:500">${esc(e.text)}</div>${e.detail ? `<div class="ev-detail">${esc(e.detail)}</div>` : ""}</div></li>`).join("");

  return `
  <article class="card">
    <div class="row" style="justify-content:space-between;align-items:flex-start">
      <div><div class="muted" style="font-weight:600;font-size:13px">${esc(r.RFI_ID ?? record.key)}</div><h2 style="font-size:20px;font-weight:700;margin:2px 0 0">${esc(r.Title || "Untitled")}</h2></div>
      <div class="row">${statusBadges(v)}${decisionBadge(v)}</div>
    </div>
    <dl class="meta">
      <div><dt>Subcontractor</dt><dd>${val(r.Subcontractor)}</dd></div>
      <div><dt>Submitted</dt><dd>${val(fmtDate(r.Date_Sent))}${timing ? `<div class="muted" style="font-size:12px;font-weight:400">${esc(timing)}</div>` : ""}</dd></div>
      <div><dt>Assigned reviewer</dt><dd>${val(r.Assigned_Reviewer)}</dd></div>
      <div><dt>Current assignee</dt><dd>${esc(assigneeLabel(v))}</dd></div>
    </dl>
  </article>

  <article class="card">
    <h2>Original question <span class="badge b-none" style="font-weight:500">${ICON.lock} Read-only</span></h2>
    <div class="question">${r.Simple_Problem ? esc(r.Simple_Problem) : `<span class="ns">${NS}</span>`}</div>
    <h3 class="sub-h">Attachments</h3>
    <div class="chips">
      ${r.Submittal_File ? `<button type="button" class="chip" data-act="ref" data-arg="${esc(r.Submittal_File)}" aria-pressed="${state.activeRef === r.Submittal_File}">${ICON.file}${esc(r.Submittal_File)}</button>` : ""}
      ${submittals}
      ${!r.Submittal_File && !submittals ? `<span class="ns">No attachments supplied</span>` : ""}
    </div>
    ${r.Simple_Answer ? `<h3 class="sub-h">Response${r.Date_Closed ? ` · ${esc(fmtDate(r.Date_Closed))}` : ""}</h3><div class="question answer">${esc(r.Simple_Answer)}</div>` : ""}
  </article>

  <article class="card">
    <h2>Supporting context</h2>
    <div class="chips">${chips}</div>
    ${panel}
    <h3 class="sub-h" style="margin-top:18px">Schedule, cost &amp; timing</h3>
    ${metricsBlock}
    <h3 class="sub-h" style="margin-top:18px">Input checks</h3>
    ${checks}
  </article>

  <article class="card">
    <h2>Activity history</h2>
    ${events ? `<ol class="timeline">${events}</ol>` : `<p class="muted" style="margin:0">No activity yet.</p>`}
  </article>`;
}

/* ---------- right column ---------- */

function rightHTML(record) {
  const r = record.rfi ?? {};
  const v = record.view;
  const draft = draftFor(record);
  const triaged = record.status === "triaged";
  const canAct = triaged && v.workflow_status === "needs_review" && !state.busy;

  let nextStep;
  if (record.status === "queued") nextStep = "Wait for the AI review to finish.";
  else if (record.status === "invalid") nextStep = "Fix the validation errors and upload the RFI again.";
  else if (record.status === "error") nextStep = "Retry the AI review.";
  else nextStep = {
    needs_review: v.unresolved_findings ? `Your review: resolve ${plural(v.unresolved_findings, "AI finding")}, then decide.` : "Your review: decide how to route this RFI.",
    awaiting_response: `Waiting on ${v.current_assignee} to respond.`,
    clarification_requested: `Waiting on ${r.Subcontractor || "the submitter"} to reply.`,
    answered: "None. The RFI is answered and closed.",
    rejected: "None. The RFI was rejected."
  }[v.workflow_status] ?? "—";

  const workflowCard = `
  <article class="card">
    <h2>Current workflow state</h2>
    <div class="wf-grid">
      <div><div class="k">Current assignee</div><div style="font-weight:600">${esc(assigneeLabel(v))}</div></div>
      <div><div class="k">Workflow status</div><div class="row" style="margin-top:2px">${statusBadges(v) || badge("b-none", "Not reviewed")}</div></div>
      <div><div class="k">Expected next action</div><div>${esc(nextStep)}</div></div>
    </div>
  </article>`;

  // AI panel
  const notes = [];
  if (record.status === "queued") {
    notes.push(`<div class="info">${ICON.info}<span>${v.processing ? "The AI is reviewing this RFI now." : "Queued. RFIs are reviewed one at a time."}${record.review ? " The findings below are from the previous review." : ""}</span></div>`);
  }
  if (record.status === "invalid") notes.push(`<div class="error-box">${ICON.warn}<span>Validation failed, so this RFI was not sent to the AI. See Input checks.</span></div>`);
  if (record.status === "error") {
    notes.push(`<div class="error-box">${ICON.warn}<span>${esc(record.error ?? "The AI review failed.")}</span></div>
      <div><button type="button" class="btn btn-sm btn-outline" data-act="retry">Retry AI review</button></div>`);
  }
  if (v.text_only) notes.push(`<div class="info">${ICON.info}<span>Text-only input: the AI read only the RFI wording. It could not check daily logs, dates or costs.</span></div>`);

  const SEV = { H: "High", M: "Medium", L: "Low" };
  const ST = { ai: ["b-potential", "AI-flagged · potential conflict"], confirmed: ["b-confirmed", "Confirmed conflict"], dismissed: ["b-dismissed", "Dismissed"] };
  const findings = v.findings.map((f) => {
    const dismissing = draft.dismissing[f.id];
    return `
    <div class="finding ${esc(f.state)}">
      <div class="row"><span class="badge ${ST[f.state]?.[0] ?? "b-none"}">${ICON.warn}${esc(ST[f.state]?.[1] ?? f.state)}</span>${f.severity ? `<span class="muted" style="font-size:12px">${esc(SEV[f.severity] ?? f.severity)} severity</span>` : ""}</div>
      <div class="f-type">${esc(f.conflict_type)}</div>
      <div class="f-detail">${esc(f.details)}</div>
      ${f.evidence_ref ? `<div class="muted" style="font-size:13px">Evidence: <button type="button" class="btn-link" data-act="ref" data-arg="${esc(f.evidence_ref)}">${esc(f.evidence_ref)}</button></div>` : ""}
      ${f.state === "dismissed" && f.reason ? `<div class="reason"><strong style="font-weight:600">Reason:</strong> ${esc(f.reason)}</div>` : ""}
      ${canAct && f.state === "ai" && dismissing === undefined ? `<div class="row"><button type="button" class="btn btn-sm btn-confirm" data-act="f-confirm" data-arg="${esc(f.id)}">Confirm Conflict</button><button type="button" class="btn btn-sm btn-outline" data-act="f-dismiss" data-arg="${esc(f.id)}">Dismiss Finding</button></div>` : ""}
      ${canAct && dismissing !== undefined ? `
        <label class="lbl">Reason for dismissing (required)<textarea class="fld" rows="2" data-bind="dismiss:${esc(f.id)}">${esc(dismissing)}</textarea></label>
        <div class="row"><button type="button" class="btn btn-sm btn-outline" data-act="f-save" data-arg="${esc(f.id)}" data-gate="dismiss:${esc(f.id)}">Dismiss with reason</button><button type="button" class="btn-link" data-act="f-cancel" data-arg="${esc(f.id)}">Cancel</button></div>` : ""}
      ${canAct && f.state !== "ai" ? `<div><button type="button" class="btn-link" data-act="f-reopen" data-arg="${esc(f.id)}">Undo</button></div>` : ""}
    </div>`;
  }).join("");

  const rec = v.recommendation;
  let recHTML = "";
  if (rec) {
    const chip = rec.status === "edited" ? `<span class="badge b-none" style="color:var(--ink)">${ICON.pencil} Edited by you</span>`
      : rec.status === "dismissed" ? badge("b-dismissed", "Dismissed") : `<span class="badge b-ai">Suggested by AI</span>`;
    let body;
    if (canAct && draft.recEditing) {
      const d = draft.recDraft;
      body = `
        <label class="lbl">Proposed next action<input class="fld" data-bind="rec.next_action" value="${esc(d.next_action)}"></label>
        <label class="lbl">Recipient<input class="fld" data-bind="rec.recipient" value="${esc(d.recipient)}"></label>
        <label class="lbl">Draft message<textarea class="fld" rows="4" data-bind="rec.message">${esc(d.message)}</textarea></label>
        <div class="row"><button type="button" class="btn btn-sm btn-primary" data-act="rec-save" data-gate="rec">Save Changes</button><button type="button" class="btn btn-sm btn-outline" data-act="rec-cancel">Cancel</button></div>
        <p class="gate-hint">The original AI recommendation is kept in the activity history. The RFI and its source documents are not changed.</p>`;
    } else if (rec.status === "dismissed") {
      body = `<p class="muted" style="margin:0;text-decoration:line-through">${esc(rec.ai.next_action)}</p>
        <p class="gate-hint">Recommendation dismissed. Nothing was approved, rejected or routed. Use your decision controls.</p>
        ${canAct ? `<div><button type="button" class="btn-link" data-act="rec-restore">Restore recommendation</button></div>` : ""}`;
    } else {
      const e = rec.effective;
      body = `
        <dl class="kv"><dt>Next action</dt><dd>${esc(e.next_action)}</dd><dt>Recipient</dt><dd>${esc(e.recipient)}</dd><dt>Draft message</dt><dd style="font-weight:400">${e.message ? esc(e.message) : '<span class="ns">None</span>'}</dd></dl>
        ${rec.status === "ai" && rec.ai.suggested_status ? `<p class="gate-hint">AI suggested status: ${esc(rec.ai.suggested_status)}. This is advice only.</p>` : ""}
        ${canAct ? `<div class="row"><button type="button" class="btn btn-sm btn-outline" data-act="rec-edit">${ICON.pencil} Edit Recommendation</button><button type="button" class="btn btn-sm btn-outline" data-act="rec-dismiss">Dismiss Recommendation</button></div>
        <div><button type="button" class="btn-link" data-act="rec-apply">Copy into my decision</button></div>` : ""}`;
    }
    recHTML = `<h3 style="font-size:13px;font-weight:600;margin-top:6px">Recommendation</h3><div class="rec"><div>${chip}</div>${body}</div>`;
  }

  const showFindings = record.triage_result || record.status === "triaged";
  const aiPanel = `
  <section class="ai-panel" aria-labelledby="ai-h">
    <div class="ai-head"><h2 id="ai-h">${ICON.ai} AI review</h2><span class="ai-tag">Advisory only · you decide</span></div>
    <div class="stack" style="gap:10px">
      ${notes.join("")}
      ${showFindings ? `<h3 style="font-size:13px;font-weight:600">Findings${v.findings.length ? ` (${v.findings.length})` : ""}</h3>
        ${findings || `<div class="info">${ICON.info}<span>No potential conflicts found.</span></div>`}` : ""}
      ${recHTML}
      ${record.prompt ? `<details><summary>Prompt sent to the model</summary><pre>${esc(record.prompt)}</pre></details>` : ""}
      ${record.status === "error" && record.raw_model_output ? `<details><summary>Raw model output</summary><pre>${esc(record.raw_model_output)}</pre></details>` : ""}
    </div>
  </section>`;

  return workflowCard + aiPanel + actionHTML(record, draft, canAct);
}

function actionHTML(record, draft, canAct) {
  const r = record.rfi ?? {};
  const v = record.view;
  const fm = draft.form;

  if (v.workflow_status === "needs_review") {
    if (!canAct) {
      return `<section class="decision" aria-labelledby="dec-h"><h2 id="dec-h">Your decision <span class="you">You</span></h2>
        <p class="gate-hint">${record.status === "triaged" ? "Saving…" : "Decision controls unlock when the AI review finishes."}</p></section>`;
    }
    let actions;
    if (draft.pending) {
      const to = draft.pending === "clarify" ? (r.Subcontractor || "Submitter") : fm.recipient;
      const title = { approve: "Review before approving & routing", clarify: "Review before requesting clarification", reject: "Reject this RFI" }[draft.pending];
      actions = draft.pending === "reject" ? `
        <div class="preview">
          <h3 style="font-size:14px;font-weight:600">${title}</h3>
          <label class="lbl">Reason for rejecting (required)<textarea class="fld" rows="3" data-bind="rejectReason">${esc(draft.rejectReason)}</textarea></label>
          <div class="row"><button type="button" class="btn btn-danger" data-act="confirm-reject" data-gate="reject">Reject RFI</button><button type="button" class="btn btn-outline" data-act="back">Back</button></div>
        </div>` : `
        <div class="preview">
          <h3 style="font-size:14px;font-weight:600">${title}</h3>
          <dl class="kv"><dt>Action</dt><dd>${draft.pending === "approve" ? "Approve &amp; Route" : "Request Clarification"}</dd><dt>Send to</dt><dd>${esc(to)}</dd><dt>Message</dt><dd style="font-weight:400;white-space:pre-line">${fm.message.trim() ? esc(fm.message) : '<span class="ns">No message</span>'}</dd>${fm.notes.trim() ? `<dt>Review notes</dt><dd style="font-weight:400">${esc(fm.notes)}</dd>` : ""}</dl>
          ${draft.pending === "approve" && v.findings.some((f) => f.state === "confirmed") ? `<div class="warn">${ICON.warn}<span>You are routing this RFI with ${plural(v.findings.filter((f) => f.state === "confirmed").length, "confirmed conflict")}.</span></div>` : ""}
          <p class="gate-hint">${draft.pending === "approve" ? "This records your approval and moves the RFI to Awaiting Response." : "This returns the RFI to the sender and sets the status to Clarification Requested."}</p>
          <div class="row"><button type="button" class="btn btn-primary" data-act="${draft.pending === "approve" ? "confirm-approve" : "confirm-clarify"}">${draft.pending === "approve" ? "Confirm &amp; route" : "Send clarification request"}</button><button type="button" class="btn btn-outline" data-act="back">Back</button></div>
        </div>`;
    } else {
      actions = `
        <div class="stack" style="gap:6px">
          <button type="button" class="btn btn-primary" data-act="start" data-arg="approve" data-gate="approve">Approve &amp; Route</button>
          <p class="gate-hint" id="gate-approve"></p>
          <button type="button" class="btn btn-secondary" data-act="start" data-arg="clarify" data-gate="clarify">Request Clarification</button>
          <p class="gate-hint" id="gate-clarify"></p>
        </div>
        <hr class="divider">
        <div class="stack" style="gap:6px"><span class="gate-hint">Destructive action</span><button type="button" class="btn btn-danger" data-act="start" data-arg="reject">Reject RFI</button></div>`;
    }
    const aiRecipient = v.recommendation?.ai.recipient;
    return `
    <section class="decision" aria-labelledby="dec-h">
      <h2 id="dec-h">Your decision <span class="you">You</span></h2>
      <label class="lbl">Next action<input class="fld" data-bind="form.next_action" value="${esc(fm.next_action)}"></label>
      <label class="lbl">Routing recipient<input class="fld" data-bind="form.recipient" value="${esc(fm.recipient)}">${aiRecipient ? `<span class="hint">AI suggested: ${esc(aiRecipient)}</span>` : ""}</label>
      <label class="lbl">Draft message or clarification request<textarea class="fld" rows="4" data-bind="form.message">${esc(fm.message)}</textarea></label>
      <label class="lbl">Review notes<textarea class="fld" rows="2" data-bind="form.notes" placeholder="Internal notes (not sent)">${esc(fm.notes)}</textarea></label>
      ${actions}
    </section>`;
  }

  if (v.workflow_status === "awaiting_response" || v.workflow_status === "clarification_requested") {
    const clar = v.workflow_status === "clarification_requested";
    const from = clar ? (r.Subcontractor || "the submitter") : v.current_assignee;
    const rs = draft.resp;
    const body = rs ? `
      <label class="lbl">${clar ? "Reply summary" : "Response summary"} (required)<textarea class="fld" rows="3" data-bind="resp.text">${esc(rs.text)}</textarea></label>
      ${clar ? "" : `<label class="lbl">Date answered<input class="fld" type="date" data-bind="resp.date" value="${esc(rs.date)}" min="${esc(r.Date_Sent ?? "")}"></label>`}
      <label class="lbl">${clar ? "Revised submittal" : "New submittal"} (optional)<input class="fld" type="file" data-file="resp" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"><span class="hint">${rs.file ? `Selected: ${esc(rs.file.name)}` : "PDF, PNG or JPG, up to 25 MB"}</span></label>
      <div class="row"><button type="button" class="btn btn-primary" data-act="resp-save" data-gate="resp">${clar ? "Save reply" : "Save response"}</button><button type="button" class="btn btn-outline" data-act="resp-cancel">Cancel</button></div>
      <p class="gate-hint">${clar ? "Saving returns the RFI to Needs My Review and queues an AI re-review." : "Saving closes the RFI and records Days to answer."}</p>`
      : `<p style="margin:0">Waiting on <strong>${esc(from)}</strong>.</p>
         <button type="button" class="btn btn-primary" data-act="resp-open"${state.busy ? " disabled" : ""}>${clar ? "Record subcontractor reply" : "Record response received"}</button>`;
    return `<section class="decision" aria-labelledby="dec-h"><h2 id="dec-h">${clar ? "Subcontractor reply" : "Response"} <span class="you">You</span></h2>${body}</section>`;
  }

  if (v.workflow_status === "answered") {
    const days = record.metrics?.days_to_answer;
    return `<section class="decision" aria-labelledby="dec-h"><h2 id="dec-h">Decision</h2>
      <p style="margin:0">Approved and routed to <strong>${esc(record.review?.routed_to)}</strong>. Answered ${esc(fmtDate(r.Date_Closed) ?? "")}${days != null ? ` in ${plural(days, dayUnit())}` : ""}.</p></section>`;
  }
  if (v.workflow_status === "rejected") {
    return `<section class="decision" aria-labelledby="dec-h"><h2 id="dec-h">Decision</h2>
      <p style="margin:0">${badge("b-rejected", "Rejected")}</p><div class="reason"><strong style="font-weight:600">Reason:</strong> ${esc(record.review?.reject_reason)}</div></section>`;
  }
  return "";
}

/* ---------- enable/disable buttons without re-rendering the inputs ---------- */

function refreshGates() {
  const record = state.record;
  if (!record) return;
  const draft = draftFor(record);
  const set = (selector, disabled, hintId, hint) => {
    const el = document.querySelector(selector);
    if (el) el.disabled = disabled || state.busy;
    if (hintId) {
      const h = $(hintId);
      if (h) { h.textContent = hint; h.hidden = !hint; }
    }
  };
  const open = record.view.unresolved_findings;
  const approveHint = open ? `Confirm or dismiss ${plural(open, "AI finding")} to enable approval.`
    : !draft.form.recipient.trim() ? "Add a routing recipient to enable approval." : "";
  set('[data-gate="approve"]', !!approveHint, "gate-approve", approveHint);
  const clarifyHint = !draft.form.message.trim() ? "Write a message to the subcontractor to request clarification." : "";
  set('[data-gate="clarify"]', !!clarifyHint, "gate-clarify", clarifyHint);
  set('[data-gate="reject"]', !draft.rejectReason.trim());
  if (draft.resp) set('[data-gate="resp"]', !draft.resp.text.trim() || (!!document.querySelector('[data-bind="resp.date"]') && !draft.resp.date));
  if (draft.recDraft) set('[data-gate="rec"]', !draft.recDraft.next_action.trim() || !draft.recDraft.recipient.trim());
  for (const [id, reason] of Object.entries(draft.dismissing)) set(`[data-gate="dismiss:${id}"]`, !reason.trim());
}

/* ---------- render & data loading ---------- */

function renderDetail() {
  const record = state.record;
  if (!record) {
    $("center").innerHTML = `<div class="empty">${state.list.length ? "Select an RFI to review." : "Upload RFIs to get started."}</div>`;
    $("right").innerHTML = "";
    return;
  }
  $("center").innerHTML = centerHTML(record);
  $("right").innerHTML = rightHTML(record);
  refreshGates();
}

async function loadDetail(key) {
  const record = await api(`/api/rfis/${encodeURIComponent(key)}`);
  if (state.selectedKey !== key) return; // the user picked another RFI meanwhile
  state.record = record;
  state.shownVersion = record.view.version;
  renderTabsAndList();
  renderDetail();
}

async function refresh() {
  const { working, today, rfis } = await api("/api/rfis");
  state.working = working;
  state.today = today;
  state.list = rfis;
  if (!state.selectedKey && rfis.length) state.selectedKey = rfis[0].key;
  renderTabsAndList();

  const pending = working || rfis.some((s) => s.status === "queued");
  if (pending && !state.polling) state.polling = setInterval(() => refresh().catch(() => {}), 1500);
  if (!pending && state.polling) { clearInterval(state.polling); state.polling = null; }

  const selected = rfis.find((s) => s.key === state.selectedKey);
  if (!selected) { state.record = null; renderDetail(); return; }
  const shownProcessing = state.record?.view.processing;
  if (selected.version !== state.shownVersion || selected.processing !== shownProcessing) await loadDetail(selected.key);
}

async function act(action, payload = {}) {
  const key = state.selectedKey;
  state.busy = true;
  renderDetail();
  try {
    const record = await api(`/api/rfis/${encodeURIComponent(key)}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, role: state.role, ...payload })
    });
    notify("");
    if (state.selectedKey === key) {
      state.record = record;
      state.shownVersion = record.view.version;
    }
    return record;
  } catch (error) {
    notify(error.message, true);
    return null;
  } finally {
    state.busy = false;
    renderDetail();
    refresh().catch((error) => notify(error.message, true));
  }
}

async function uploadSubmittal(key, file) {
  return api(`/api/rfis/${encodeURIComponent(key)}/submittals`, {
    method: "POST",
    headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name), "X-Role": encodeURIComponent(state.role) },
    body: file
  });
}

/* ---------- actions ---------- */

const draft = () => draftFor(state.record);

const ACTIONS = {
  tab: (arg) => { state.tab = arg; renderTabsAndList(); },
  pick: (arg) => {
    state.selectedKey = arg;
    state.activeRef = null;
    state.shownVersion = null;
    renderTabsAndList();
    loadDetail(arg).catch((error) => notify(error.message, true));
  },
  ref: (arg) => { state.activeRef = arg; renderDetail(); },
  "close-ref": () => { state.activeRef = null; renderDetail(); },
  retry: () => act("retry_triage"),

  "f-confirm": (id) => act("confirm_finding", { finding_id: id }),
  "f-dismiss": (id) => { draft().dismissing[id] = ""; renderDetail(); },
  "f-cancel": (id) => { delete draft().dismissing[id]; renderDetail(); },
  "f-save": async (id) => {
    const d = draft();
    const reason = d.dismissing[id] ?? "";
    if (await act("dismiss_finding", { finding_id: id, reason })) delete d.dismissing[id];
    renderDetail();
  },
  "f-reopen": (id) => act("reopen_finding", { finding_id: id }),

  "rec-edit": () => {
    const d = draft();
    const e = state.record.view.recommendation.effective;
    d.recEditing = true;
    d.recDraft = { next_action: e.next_action ?? "", recipient: e.recipient ?? "", message: e.message ?? "" };
    renderDetail();
  },
  "rec-cancel": () => { Object.assign(draft(), { recEditing: false, recDraft: null }); renderDetail(); },
  "rec-save": async () => {
    const d = draft();
    if (await act("edit_recommendation", d.recDraft)) Object.assign(d, { recEditing: false, recDraft: null });
    renderDetail();
  },
  "rec-dismiss": () => act("dismiss_recommendation"),
  "rec-restore": () => act("restore_recommendation"),
  "rec-apply": () => {
    const e = state.record.view.recommendation.effective;
    Object.assign(draft().form, { next_action: e.next_action ?? "", recipient: e.recipient ?? "", message: e.message ?? "" });
    renderDetail();
  },

  start: (arg) => { draft().pending = arg; renderDetail(); },
  back: () => { draft().pending = null; renderDetail(); },
  "confirm-approve": async () => {
    const d = draft();
    if (await act("approve", { ...d.form })) d.pending = null;
    renderDetail();
  },
  "confirm-clarify": async () => {
    const d = draft();
    if (await act("request_clarification", { message: d.form.message, notes: d.form.notes })) d.pending = null;
    renderDetail();
  },
  "confirm-reject": async () => {
    const d = draft();
    if (await act("reject", { reason: d.rejectReason })) d.pending = null;
    renderDetail();
  },

  "resp-open": () => { draft().resp = { text: "", date: state.today ?? "", file: null }; renderDetail(); },
  "resp-cancel": () => { draft().resp = null; renderDetail(); },
  "resp-save": async () => {
    const key = state.selectedKey;
    const d = draft();
    const rs = d.resp;
    const clar = state.record.view.workflow_status === "clarification_requested";
    state.busy = true;
    refreshGates();
    try {
      if (rs.file) await uploadSubmittal(key, rs.file);
    } catch (error) {
      state.busy = false;
      refreshGates();
      notify(`The submittal was not uploaded: ${error.message}`, true);
      return;
    }
    state.busy = false;
    const ok = clar ? await act("record_reply", { reply: rs.text }) : await act("record_response", { answer: rs.text, date_closed: rs.date });
    if (ok) d.resp = null;
    renderDetail();
  }
};

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) fn(el.dataset.arg);
});

document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.id === "q") { state.q = el.value; renderTabsAndList(); return; }
  const bind = el.dataset.bind;
  if (!bind || !state.record) return;
  const d = draft();
  if (bind.startsWith("dismiss:")) d.dismissing[bind.slice(8)] = el.value;
  else if (bind === "rejectReason") d.rejectReason = el.value;
  else if (bind.startsWith("form.")) d.form[bind.slice(5)] = el.value;
  else if (bind.startsWith("rec.")) d.recDraft[bind.slice(4)] = el.value;
  else if (bind.startsWith("resp.")) d.resp[bind.slice(5)] = el.value;
  refreshGates();
});

document.addEventListener("change", (event) => {
  const el = event.target;
  if (el.id === "f-assignee") { state.assignee = el.value; renderTabsAndList(); }
  else if (el.id === "f-range") { state.range = el.value; renderTabsAndList(); }
  else if (el.dataset.file === "resp" && state.record) {
    draft().resp.file = el.files?.[0] ?? null;
    renderDetail();
  }
});

$("conf-toggle").addEventListener("click", () => { state.conflictsOnly = !state.conflictsOnly; renderTabsAndList(); });

$("upload").addEventListener("change", async (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  const messages = [];
  let failed = false;
  for (const file of files) {
    try {
      const result = await api("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: await file.text() });
      const rejected = result.daily_reports.rejected.length;
      if (rejected) failed = true;
      messages.push(`${file.name}: ${plural(result.queued.length, "RFI")} queued, ${plural(result.daily_reports.accepted.length, "daily report")} added` + (rejected ? `, ${rejected} daily report(s) rejected` : ""));
    } catch (error) {
      failed = true;
      messages.push(`${file.name}: ${error.message}`);
    }
  }
  notify(messages.join(" · "), failed);
  await refresh().catch((error) => notify(error.message, true));
});

/* ---------- start ---------- */

async function loadRoles() {
  let roles = ["General Contractor"];
  try {
    roles = (await api("/api/roles")).roles;
  } catch { /* fall back to the default role */ }
  let saved = null;
  try { saved = localStorage.getItem("rfi-role"); } catch { /* storage unavailable */ }
  state.roles = roles;
  $("landing-role").innerHTML = roles.map((role) => `<option value="${esc(role)}">${esc(role)}</option>`).join("");
  $("landing-role").value = roles.includes(saved) ? saved : roles[0];
}

/* The landing page shows on every visit; the last role used is preselected. */
function showLanding() {
  $("app-shell").hidden = true;
  $("landing").hidden = false;
  $("landing-role").focus();
}

let started = false;
function enterApp(role) {
  state.role = role;
  try { localStorage.setItem("rfi-role", role); } catch { /* storage unavailable */ }
  $("role-label").textContent = role;
  $("landing").hidden = true;
  $("app-shell").hidden = false;
  if (!started) {
    started = true;
    refresh().catch((error) => notify(error.message, true));
  } else {
    renderTabsAndList();
    renderDetail();
  }
}

$("landing-form").addEventListener("submit", (event) => {
  event.preventDefault();
  enterApp($("landing-role").value);
});
$("switch-role").addEventListener("click", showLanding);

loadRoles()
  .then(showLanding)
  .catch((error) => notify(error.message, true));
