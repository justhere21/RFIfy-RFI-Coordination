

const root = document.getElementById("root");
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const fmtDate = (s) => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(s)) return s ?? "";
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
};
const fmtTime = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); };
const initials = (name) => String(name ?? "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const svg = (d, size = 16, extra = "") => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICON = {
  logo: svg('<path d="M9 11l2 2 4-4"></path><rect x="4" y="3" width="16" height="18" rx="2"></rect>', 20),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path>', 20),
  menu: svg('<path d="M4 6h16"></path><path d="M4 12h16"></path><path d="M4 18h16"></path>', 18),
  back: svg('<path d="m15 18-6-6 6-6"></path>'),
  upload: svg('<path d="M12 15V3"></path><path d="m7 8 5-5 5 5"></path><path d="M20 21H4"></path>'),
  warn: svg('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>', 14),
  info: svg('<circle cx="12" cy="12" r="9"></circle><path d="M12 8h.01"></path><path d="M11 12h1v5h1"></path>', 14),
  ai: svg('<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"></path>'),
  undo: svg('<path d="M9 14 4 9l5-5"></path><path d="M4 9h11a5 5 0 0 1 0 10h-3"></path>', 14),
  redo: svg('<path d="M21 12a9 9 0 1 1-3-6.7"></path><path d="M21 3v6h-6"></path>', 14),
  file: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><path d="M14 2v6h6"></path>', 16),
  check: svg('<path d="M20 6 9 17l-5-5"></path>', 14),
  lock: svg('<rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>', 14)
};
/** One icon per status, the same for every role and page (see the status key in the design). */
const PILL_ICON = {
  processing: svg('<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>', 14),
  gc_review: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle>', 14),
  clarification: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z"></path><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2-2.4 3.5"></path><path d="M12 17h.01"></path>', 14),
  revision: svg('<path d="M9 14 4 9l5-5"></path><path d="M4 9h11a5 5 0 0 1 0 10h-3"></path>', 14),
  marked_invalid: svg('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>', 14),
  with_reviewer: svg('<path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path>', 14),
  answered: svg('<path d="M20 6 9 17l-5-5"></path>', 14),
  rejected: svg('<circle cx="12" cy="12" r="9"></circle><path d="m15 9-6 6"></path><path d="m9 9 6 6"></path>', 14),
  needs_fixing: svg('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>', 14)
};
const pill = (p) => p ? `<span class="pill p-${esc(p.key)}">${PILL_ICON[p.key] ?? ""}<span>${esc(p.label)}</span></span>` : "";

/* ---------- state ---------- */

const session = {
  get token() { try { return sessionStorage.getItem("rfi-token"); } catch { return null; } },
  set token(v) { try { if (v) sessionStorage.setItem("rfi-token", v); else sessionStorage.removeItem("rfi-token"); } catch { /* storage unavailable */ } }
};
const state = {
  me: null, page: null, arg: null, data: null, version: null, menuOpen: false, notice: null, busy: false,
  tab: "needs", q: "", company: "all", flagsOnly: false,
  drafts: {}, upload: { rfi: [], log: [], result: null }, login: { joinOpen: false, joinSent: false, joinRole: "sub" }, publicDir: null
};
const draft = (key) => (state.drafts[key] ??= { finding: {}, reject: null });

async function api(url, { method = "GET", body, headers = {}, raw = false } = {}) {
  const h = { ...headers };
  if (session.token) h.Authorization = `Bearer ${session.token}`;
  let payload = body;
  if (body !== undefined && !raw) { h["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(url, { method, headers: h, body: payload });
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (res.status === 401 && url !== "/api/login") { session.token = null; state.me = null; render(); throw new Error("Please sign in again"); }
  if (!res.ok) throw new Error(data?.error ?? `${res.status} ${res.statusText}`);
  return data;
}

function notify(message, isError = false) { state.notice = message ? { message, isError } : null; renderNotice(); }
function renderNotice() {
  const el = document.getElementById("notice");
  if (!el) return;
  el.hidden = !state.notice;
  el.className = state.notice?.isError ? "notice error" : "notice";
  el.textContent = state.notice?.message ?? "";
}

/* ---------- routing ---------- */

function parseHash() {
  const [page, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  return { page: page || null, arg: rest.length ? decodeURIComponent(rest.join("/")) : null };
}
const home = () => ({ gc: "#/rfis", sub: "#/my", design: "#/review" })[state.me?.role] ?? "#/";
const homeLabel = () => ({ gc: "All RFIs", sub: `${state.me?.company} RFIs`, design: "My reviews" })[state.me?.role];
const ROLE_LABEL = { gc: "General Contractor", sub: "Subcontractor", design: "Design" };
const ALLOWED = { gc: ["rfis", "rfi", "inbox", "directory", "upload", "failed", "account"], sub: ["my", "rfi", "inbox", "upload", "account"], design: ["review", "rfi", "inbox", "account"] };

async function load() {
  const { page, arg } = parseHash();
  if (!state.me) { state.page = "login"; return render(); }
  if (!page || !ALLOWED[state.me.role].includes(page)) { location.hash = home(); return; }
  if (state.page !== page || state.arg !== arg) { state.data = null; state.menuOpen = false; state.notice = null; }
  state.page = page; state.arg = arg;
  render();
  try {
    state.data = await fetchPage(page, arg);
    state.version = signature(state.data);
  } catch (error) { notify(error.message, true); }
  render();
}

function fetchPage(page, arg) {
  switch (page) {
    case "rfis": case "my": case "review": return api("/api/rfis");
    case "rfi": return api(`/api/rfis/${encodeURIComponent(arg)}`);
    case "inbox": return api("/api/inbox");
    case "directory": return api("/api/directory");
    case "failed": return api("/api/failed");
    default: return Promise.resolve({});
  }
}
const signature = (data) => JSON.stringify(data?.rfis?.map((r) => [r.key, r.version, r.processing]) ?? data?.view?.version ?? data?.version ?? data?.items?.length ?? null);

/**
 * On Vercel nothing runs after a response, so while RFIs are queued the browser
 * asks the server to process them, one per request. Locally the server does it itself.
 */
let pumping = false;
async function pumpQueue() {
  if (pumping || !state.me || state.me.background !== false || !state.me.queued) return;
  pumping = true;
  try {
    for (let i = 0; i < 200 && state.me; i++) {
      const out = await api("/api/process", { method: "POST" });
      state.me.queued = out.remaining;
      if (!out.remaining) break;
      if (out.busy) await new Promise((r) => setTimeout(r, 3000));
    }
  } catch { /* the next poll tries again */ }
  finally { pumping = false; }
}

/** Light polling so statuses change as other people act. Skips re-rendering while you're typing. */
async function poll() {
  if (!state.me || document.hidden) return;
  try {
    const me = await api("/api/me");
    Object.assign(state.me, { queued: me.queued, background: me.background });
    pumpQueue();
    if (me.unread !== state.me.unread) { state.me.unread = me.unread; const b = document.getElementById("bell-n"); if (b) { b.textContent = me.unread; b.hidden = !me.unread; } }
    if (!["rfis", "my", "review", "rfi"].includes(state.page) || state.busy) return;
    if (document.activeElement?.matches?.("input, textarea, select") || hasDraftText()) return;
    const data = await fetchPage(state.page, state.arg);
    const sig = signature(data);
    if (sig !== state.version) { state.data = data; state.version = sig; render(); }
  } catch { /* ignore polling errors */ }
}
const hasDraftText = () => [...document.querySelectorAll("[data-bind]")].some((el) => el.value && el.type !== "select-one" && el.type !== "date");

/* ---------- shared pieces ---------- */

function header() {
  const me = state.me;
  const bell = `<a href="#/inbox" class="icon-btn" aria-label="Inbox${me.unread ? `, ${me.unread} unread` : ""}">${ICON.bell}<span class="badge-n" id="bell-n" ${me.unread ? "" : "hidden"}>${me.unread}</span></a>`;
  const chip = me.role === "gc" ? `<span class="me-chip"><span class="avatar ${me.role !== "gc" ? "sub" : ""}">${esc(initials(me.name))}</span><span><strong style="font-weight:500">${esc(me.name)}</strong> <span class="muted">· ${esc(me.company_label)}</span></span></span>`
    : `<a class="me-chip" href="#/account" title="Change password" style="text-decoration:none;color:inherit"><span class="avatar sub">${esc(initials(me.name))}</span><span><strong style="font-weight:500;color:#fff">${esc(me.name)}</strong> <span class="muted">· ${esc(me.company_label)}</span></span></a>`;
  const gcMenu = state.menuOpen ? `<div class="menu" role="menu">
      <a href="#/upload" role="menuitem"><span class="row">${ICON.upload} Upload RFIs or daily logs</span></a>
      <a href="#/directory" role="menuitem"><span>Team &amp; directory</span></a>
      <a href="#/failed" role="menuitem"><span>Failed AI reviews</span></a>
      <a href="#/account" role="menuitem"><span>Change password</span></a>
      <hr><button type="button" role="menuitem" data-act="signout"><span class="muted">Sign out</span></button></div>` : "";
  const right = me.role === "gc"
    ? `${bell}<button type="button" class="top-btn" data-act="menu" aria-expanded="${state.menuOpen}">${ICON.menu} Menu</button>${chip}${gcMenu}`
    : me.role === "design"
      ? `${bell}${chip}<button type="button" class="top-btn" data-act="signout">Sign out</button>`
      : `${bell}<a href="#/upload" class="top-btn solid">${ICON.upload} Upload documents</a>${chip}<button type="button" class="top-btn" data-act="signout">Sign out</button>`;
  return `<header class="top"><div class="top-in">
    <a class="brand" href="${home()}"><span class="logo">${ICON.logo}</span><span><b>RFI Triage</b><small>Lee-Whedon Memorial Library Expansion</small></span></a>
    <div class="top-actions">${right}</div></div></header>`;
}
const backLink = (href, text) => `<a class="btn-link" href="${href}" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;font-size:14px">${ICON.back} ${esc(text)}</a>`;
const shell = (body, { tabs = "" } = {}) => `${header()}${tabs}<p id="notice" class="notice" role="status" hidden></p>${body}`;

/* ---------- login ---------- */

function renderLogin() {
  const pub = state.publicDir;
  if (!pub) {
    api("/api/public").then((d) => { state.publicDir = d; render(); }).catch((e) => notify(e.message, true));
    return `<main class="login-page"><div class="login-card">Loading…</div></main>`;
  }
  const L = state.login;
  const companies = L.joinRole === "design"
    ? pub.design_companies.map((c) => `<option value="${esc(c.name)}">${esc(c.name)} · ${esc(c.role)}</option>`).join("")
    : pub.companies.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}${c.parent ? ` (under ${esc(c.parent)})` : ""}</option>`).join("");
  return `<main class="login-page">
    <div class="login-card">
      <div class="login-brand"><span class="logo logo-lg">${ICON.logo}</span><h1>RFI Triage &amp; Status Tracker</h1>
        <p class="muted" style="margin:0">${esc(pub.project?.name ?? "")} · Project ${esc(pub.project?.number ?? "")}</p></div>
      <form class="stack" data-form="login" style="gap:14px">
        <label class="lbl">Name and company
          <select class="fld" name="person" required>${pub.people.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.company_label)}</option>`).join("")}</select></label>
        <label class="lbl">Password<input class="fld" type="password" name="password" required autocomplete="current-password"></label>
        <button class="btn btn-primary" type="submit">Sign in</button>
      </form>
      <p id="notice" class="notice" role="status" hidden style="margin:0"></p>
      <hr style="border:0;border-top:1px solid var(--line);margin:0">
      ${L.joinSent ? `<div class="ok-box" role="status">${ICON.check}<span>Request sent. The general contractor will review it; you can sign in once approved.</span></div>` : ""}
      ${!L.joinOpen && !L.joinSent ? `<button type="button" class="btn btn-outline" data-act="join-open">Request to join the team</button>` : ""}
      ${L.joinOpen ? `<form class="join-box" data-form="join">
        <h2 style="font-size:15px">Request to join</h2>
        <label class="lbl">Full name<input class="fld" name="name" required minlength="2" placeholder="First and last name" value="${esc(L.joinName ?? "")}"></label>
        <label class="lbl">Role<select class="fld" name="role" data-act="join-role">${["sub", "gc", "design"].map((r) => `<option value="${r}" ${L.joinRole === r ? "selected" : ""}>${ROLE_LABEL[r]}</option>`).join("")}</select></label>
        ${L.joinRole !== "gc" ? `<label class="lbl">Company<select class="fld" name="company" required>${companies}</select><span class="hint">${L.joinRole === "design" ? "Design firms on this project." : "Companies on this project."} Ask the GC to add yours if it's missing.</span></label>` : ""}
        <label class="lbl">Choose a password<input class="fld" type="password" name="password" required minlength="${pub.min_password ?? 8}" autocomplete="new-password"><span class="hint">At least ${pub.min_password ?? 8} characters. You'll use it once the GC approves you.</span></label>
        <label class="lbl">Confirm password<input class="fld" type="password" name="confirm" required minlength="${pub.min_password ?? 8}" autocomplete="new-password"></label>
        <div class="row"><button class="btn btn-primary" type="submit">Send to GC for approval</button><button class="btn btn-outline" type="button" data-act="join-close">Cancel</button></div>
      </form>` : ""}
    </div>
    <a href="/evaluation" class="login-foot">${ICON.lock} Evaluation report (test mode, password required)</a>
  </main>`;
}

/* ---------- GC: RFI list ---------- */

const GC_TABS = [["all", "All RFIs"], ["needs", "GC review"], ["waiting", "Clarification requested"], ["reviewer", "With design"], ["answered", "Answered"], ["rejected", "Rejected"]];
const TAB_PILL = { needs: ["gc_review", "revision", "marked_invalid"], waiting: ["clarification"], reviewer: ["with_reviewer"], answered: ["answered"], rejected: ["rejected"] };
const inTab = (r, tab) => tab === "all" || TAB_PILL[tab].includes(r.pill.key);

function renderGcList() {
  const d = state.data;
  const tabs = `<div class="tabs-bar"><nav class="tabs" aria-label="RFI status">${GC_TABS.map(([id, label]) =>
    `<button type="button" class="tab" data-act="tab" data-arg="${id}" ${state.tab === id ? 'aria-current="page"' : ""}>${esc(label)} <span class="n">(${d?.tabs?.[id] ?? 0})</span></button>`).join("")}</nav></div>`;
  if (!d) return shell(`<main class="page"><div class="empty">Loading…</div></main>`, { tabs });
  const q = state.q.trim().toLowerCase();
  const companies = [...new Set(d.rfis.map((r) => r.company).filter(Boolean))].sort();
  const rows = d.rfis.filter((r) => inTab(r, state.tab))
    .filter((r) => !q || `${r.rfi_id} ${r.title} ${r.company}`.toLowerCase().includes(q))
    .filter((r) => state.company === "all" || r.company === state.company)
    .filter((r) => !state.flagsOnly || r.open_flags + r.confirmed_flags > 0);
  const flagText = (r) => r.open_flags ? `<span class="flagtxt">${ICON.warn} ${r.open_flags} to resolve</span>` : r.confirmed_flags ? `<span class="flagtxt">${r.confirmed_flags} confirmed</span>` : `<span class="muted">None</span>`;
  const body = `<main class="page">
    ${d.processing ? `<div class="info">${ICON.info}<span>${plural(d.processing, "RFI")} still processing. They appear here when ready.</span></div>` : ""}
    ${d.failed ? `<div class="warn">${ICON.warn}<span>${plural(d.failed, "AI review")} failed. <a href="#/failed">See failed reviews</a></span></div>` : ""}
    <div class="filters">
      <label class="search"><span class="sr">Search RFIs</span><input class="fld" type="search" data-act="q" value="${esc(state.q)}" placeholder="Search RFI number, title or company"></label>
      <label class="filt">Company <select class="fld" data-act="company"><option value="all">All companies</option>${companies.map((c) => `<option ${state.company === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label class="filt" style="min-height:44px"><input type="checkbox" data-act="flags" ${state.flagsOnly ? "checked" : ""} style="width:18px;height:18px"> Only RFIs with AI flags</label>
    </div>
    <div class="table-box"><div class="rfi-grid rfi-head"><div>RFI</div><div>Title</div><div>From</div><div>Owner</div><div>Status</div><div>AI flags</div></div>
      ${rows.map((r) => `<a class="rfi-grid rfi-row" href="#/rfi/${encodeURIComponent(r.key)}">
        <div><div style="font-weight:700">${esc(r.rfi_id ?? r.key)}</div><div class="sub">${r.date_sent ? `Sent ${esc(fmtDate(r.date_sent))}` : ""}</div></div>
        <div style="font-weight:500">${esc(r.title ?? "Untitled")}${r.new_info && !r.reassessing ? `<div class="sub" style="color:var(--primary);font-weight:500">New info · reassess</div>` : ""}${r.reassessing ? `<div class="sub">AI reassessing…</div>` : ""}${r.missing_info && TAB_PILL.needs.includes(r.pill.key) ? `<div class="sub" style="color:var(--red-fg)">${plural(r.missing_info, "missing item")}</div>` : ""}</div>
        <div><div>${esc(r.company ?? "—")}</div><div class="sub">${r.on_behalf ? `Uploaded by ${esc(r.uploaded_by?.name)} on behalf` : `Uploaded by ${esc(r.uploaded_by?.name ?? "—")}`}</div></div>
        <div><div>${esc(r.assignee?.name ?? "— (closed)")}</div><div class="sub">${esc(r.assignee?.role ?? "")}</div></div>
        <div>${pill(r.pill)}</div><div>${flagText(r)}</div></a>`).join("") || `<div class="empty" style="border:0">${d.rfis.length ? "No RFIs match this view and these filters." : "No RFIs yet. They appear here once a subcontractor's upload is processed."}</div>`}
    </div></main>`;
  return shell(body, { tabs });
}

/* ---------- GC: RFI detail ---------- */

const SEV = { H: "High", M: "Medium", L: "Low" };
const FST = { ai: ["tag tag-amber", "AI-flagged · potential conflict"], confirmed: ["tag tag-orange", "Confirmed conflict"], dismissed: ["tag", "Dismissed"] };

function findingsHTML(r, canAct) {
  const v = r.view, dr = draft(r.key);
  if (!v.findings.length) return `<div class="info">${ICON.info}<span>No potential conflicts found.</span></div>`;
  return v.findings.map((f) => {
    const dismissing = dr.finding[f.id];
    return `<article class="finding ${esc(f.state)}">
      <div class="row"><span class="${FST[f.state][0]}">${esc(FST[f.state][1])}</span>${f.new_since_routing ? `<span class="newtag">New since routing</span>` : ""}${f.severity ? `<span class="muted" style="font-size:12px">${esc(SEV[f.severity] ?? f.severity)} severity</span>` : ""}</div>
      <div class="f-type">${esc(f.conflict_type)}</div><div class="f-detail">${esc(f.details)}</div>
      ${f.evidence.length ? `<div class="muted" style="font-size:13px">Evidence: ${f.evidence.map((e) => `<span title="${esc(e.ref)}">${esc(e.label)}</span>`).join("; ")}</div>` : `<div class="muted" style="font-size:13px">Evidence: the RFI itself</div>`}
      ${f.state === "dismissed" && f.reason ? `<div class="reason"><strong style="font-weight:500">Reason:</strong> ${esc(f.reason)}</div>` : ""}
      ${canAct && f.state === "ai" && dismissing === undefined ? `<div class="row"><button type="button" class="btn btn-sm btn-danger" data-act="f-confirm" data-arg="${esc(f.id)}">Confirm conflict</button><button type="button" class="btn btn-sm btn-outline" data-act="f-dismiss" data-arg="${esc(f.id)}">Dismiss with reason</button></div>` : ""}
      ${canAct && dismissing !== undefined ? `<label class="lbl">Reason for dismissing (required)<textarea class="fld" rows="2" data-bind="finding:${esc(f.id)}">${esc(dismissing)}</textarea></label>
        <div class="row"><button type="button" class="btn btn-sm btn-outline" data-act="f-save" data-arg="${esc(f.id)}">Dismiss</button><button type="button" class="btn-link" data-act="f-cancel" data-arg="${esc(f.id)}">Cancel</button></div>` : ""}
      ${canAct && f.state !== "ai" ? `<div><button type="button" class="btn-link" data-act="f-reopen" data-arg="${esc(f.id)}">Undo</button></div>` : ""}
    </article>`;
  }).join("");
}

function newInfoHTML(v) {
  if (!v.new_info.length) return "";
  return `<div class="newinfo">${ICON.warn}<div><strong style="font-weight:500">New information since the last AI review</strong>
    <ul>${v.new_info.map((n) => `<li>${esc(n.text)}${n.at ? ` · ${esc(fmtTime(n.at))}` : ""}</li>`).join("")}</ul>
    <div class="muted" style="font-size:13px;margin-top:4px">Reassess so the AI checks it against the RFI and the logs.${["awaiting_response", "clarification_requested"].includes(v.wf) ? " The RFI stays where it is while you do." : " Routing stays locked until you do."}</div></div></div>`;
}

function returnedHTML(r) {
  const ret = r.review?.returned;
  if (!ret || ret.type === "recalled" || r.review.workflow_status !== "needs_review") return "";
  const invalid = ret.type === "invalid";
  return `<section class="action-banner" style="display:block"><div class="row" style="gap:8px;align-items:center">${ICON.warn}<strong style="font-weight:500">${esc(ret.company)} ${invalid ? "marked this RFI invalid" : "requested a revision"}</strong></div>
    <p style="margin:8px 0 0;white-space:pre-line">${esc(ret.message)}</p>
    <p class="muted" style="margin:6px 0 0;font-size:13px">${esc(ret.by)} · ${esc(fmtTime(ret.at))}. ${invalid ? "Reject it, or fix it and route it again." : "Edit the RFI below, ask " + esc(r.company) + " for more, or route it again."}</p></section>`;
}

function designThreadHTML(r) {
  const v = r.view, thread = r.design_thread ?? [];
  if (!thread.length) return "";
  const dr = draft(r.key), firm = r.review?.routed_to ?? thread[0]?.by?.company;
  return `<section class="card"><h2>Clarification · ${esc(firm)} ↔ ${esc(r.company)}</h2>
    <p class="muted" style="margin:-4px 0 12px;font-size:13px">Design asked the subcontractor directly. You can see the conversation${v.can_reply_design ? " and add to it" : ""}.</p>
    ${threadHTML(thread, state.me)}
    ${v.can_reply_design ? `<label class="lbl" style="margin-top:14px">Add a reply <span class="hint">Goes to ${esc(firm)}. ${esc(r.company)} sees it too.${r.review.workflow_status === "clarification_requested" ? " It puts the RFI back with design." : ""}</span><textarea class="fld" rows="3" data-bind="design_reply">${esc(dr.design_reply ?? "")}</textarea></label>
      <div class="row"><button class="btn btn-outline" data-act="reply-design">Send reply</button></div>` : ""}</section>`;
}

function editRfiHTML(r) {
  if (r.status !== "triaged" || r.review?.workflow_status !== "needs_review") return "";
  const v = r.view, rfi = r.rfi ?? {}, dr = draft(r.key), edits = r.edits ?? [];
  dr.edit ??= Object.fromEntries(Object.keys(v.editable_fields).map((f) => [f, rfi[f] ?? ""]));
  const input = (f, label, rows) => rows
    ? `<label class="lbl">${esc(label)}<textarea class="fld" rows="${rows}" data-bind="edit:${f}">${esc(dr.edit[f])}</textarea></label>`
    : `<label class="lbl">${esc(label)}<input class="fld" data-bind="edit:${f}" value="${esc(dr.edit[f])}"></label>`;
  return `<details class="coll" style="margin-top:16px"><summary><span><span class="t">Edit RFI</span> <span class="s">· title, question, delay days, fix cost${edits.length ? ` · ${plural(edits.length, "earlier change")}` : ""}</span></span></summary>
    <div class="coll-body stack" style="gap:12px">
      ${input("Title", "Title")}${input("Simple_Problem", "Question", 4)}
      <div class="grid2">${input("Schedule_Delay_Days", "Schedule delay (days)")}${input("Direct_Fix_Cost", "Direct fix cost")}</div>
      <div class="row"><button class="btn btn-outline" data-act="edit-save">Save changes</button><span class="gate-hint">Saving adds the change to the history. ${esc(r.company)} sees that the GC edited it. Reassess afterwards.</span></div>
      ${edits.length ? `<table class="edits" style="width:100%;border-collapse:collapse"><thead><tr><th>When</th><th>Who</th><th>Field</th><th>Change</th></tr></thead><tbody>${edits.slice().reverse().map((e) => `<tr><td>${esc(fmtTime(e.at))}</td><td>${esc(e.by)}</td><td>${esc(e.label)}</td><td>${e.field === "Simple_Problem" ? "Rewritten" : `<span class="del">${esc(e.from ?? "—")}</span> → ${esc(e.to === "" ? "—" : e.to)}`}</td></tr>`).join("")}</tbody></table>` : ""}
    </div></details>`;
}

function decisionHTML(r) {
  const v = r.view, rev = r.review ?? {}, rec = r.recommendation ?? {}, dr = draft(r.key), wf = rev.workflow_status;
  if (r.status === "queued") return `<section class="decision"><h2 style="font-size:15px">Your decision <span class="you">You</span></h2><p class="gate-hint">The AI is reassessing this RFI. Decisions unlock when it finishes.</p></section>`;
  if (r.status === "error") return `<section class="decision"><h2 style="font-size:15px">AI review failed</h2><div class="error-box">${ICON.warn}<span>${esc(r.error)}</span></div><div><button class="btn btn-outline" data-act="retry">Retry the review</button></div></section>`;
  if (r.status !== "triaged") return "";
  const recall = `<button type="button" class="btn btn-outline" data-act="recall">${ICON.undo} Ask for it back</button>`;
  if (wf === "needs_review") {
    const reviewers = v.reviewers;
    const invalid = rev.returned?.type === "invalid";
    dr.recipient ??= reviewers.some((o) => o.name === rec.reviewer) ? rec.reviewer : reviewers[0]?.name;
    dr.next_action ??= invalid ? "Reject: design marked it invalid." : rec.action ?? "";
    dr.message ??= !invalid && rec.clarify_first && rec.missing_information?.length ? `Please provide: ${rec.missing_information.join("; ")}.` : "";
    dr.notes ??= "";
    if (invalid) dr.reject ??= "";
    const open = v.open_flags, stale = v.new_info.length;
    const routeLabel = rev.returned ? `Route to ${esc(dr.recipient ?? "design")} again` : `Approve &amp; route to ${esc(dr.recipient ?? "design")}`;
    const lockedRoute = open || stale || !dr.recipient;
    const clarifyBtn = `<button type="button" class="btn ${!invalid && rec.clarify_first ? "btn-primary" : "btn-secondary"}" data-act="clarify" ${dr.message.trim() ? "" : "disabled"}>Request clarification from ${esc(r.company)}</button>`;
    const approveBtn = `<button type="button" class="btn ${invalid ? "btn-outline" : rec.clarify_first ? "btn-secondary" : "btn-primary"}" data-act="approve" ${lockedRoute ? "disabled" : ""} ${invalid ? 'style="margin-left:auto"' : ""}>${routeLabel}</button>`;
    const hint = stale ? "New information came in since the last AI review. Reassess first; routing unlocks once every finding from the new review is confirmed or dismissed."
      : open ? `Routing to design unlocks once all ${plural(open, "AI finding")} ${open === 1 ? "is" : "are"} confirmed or dismissed (see AI review below).`
      : invalid ? "Design marked this invalid, so Reject is the main action. You can still fix it and route it again."
      : "All AI findings reviewed. You can route to design.";
    const rejectBox = `<label class="lbl">Reason for rejecting <span class="hint">Required to reject. ${esc(r.company)} sees this.</span><textarea class="fld" rows="2" data-bind="reject">${esc(dr.reject ?? "")}</textarea></label>`;
    return `<section class="decision" aria-labelledby="dec-h">
      <h2 id="dec-h" style="font-size:15px;display:flex;gap:8px;align-items:center">Your decision <span class="you">You</span></h2>
      ${invalid ? rejectBox : ""}
      <div class="grid2">
        <label class="lbl">Route to design<select class="fld" data-bind="recipient">${reviewers.map((o) => `<option value="${esc(o.name)}" ${o.name === dr.recipient ? "selected" : ""}>${esc(o.name)} · ${esc(o.role)}</option>`).join("")}</select>
          <span class="hint">AI suggests: ${esc(rec.reviewer ?? "—")}</span></label>
        <label class="lbl">Next action<input class="fld" data-bind="next_action" value="${esc(dr.next_action)}"></label>
      </div>
      <label class="lbl">Message <span class="hint">Routing: shown to the design reviewer. Clarification: sent to everyone at ${esc(r.company)}${v.company_members.length ? "" : " (no one from this company is on the team yet)"}.</span>
        <textarea class="fld" rows="3" data-bind="message">${esc(dr.message)}</textarea></label>
      <label class="lbl">Internal notes <span class="hint">Never shown to subcontractors or design.</span><textarea class="fld" rows="2" data-bind="notes">${esc(dr.notes)}</textarea></label>
      ${invalid
        ? `<div class="row"><button type="button" class="btn btn-primary" data-act="reject-confirm" ${(dr.reject ?? "").trim() ? "" : "disabled"}>Reject RFI</button>${clarifyBtn}${approveBtn}</div>`
        : dr.reject != null ? `<div class="preview">${rejectBox}
          <div class="row"><button type="button" class="btn btn-danger" data-act="reject-confirm" ${dr.reject.trim() ? "" : "disabled"}>Reject RFI</button><button type="button" class="btn btn-outline" data-act="reject-cancel">Back</button></div></div>`
        : `<div class="row">${rec.clarify_first ? clarifyBtn + approveBtn : approveBtn + clarifyBtn}<button type="button" class="btn btn-danger" data-act="reject-open" style="margin-left:auto">Reject RFI</button></div>`}
      <p class="gate-hint">${hint}</p>
    </section>`;
  }
  if (wf === "clarification_requested") {
    const cr = rev.clarification_request ?? {};
    if (cr.from === "design") return `<section class="decision"><h2 style="font-size:15px">Your options <span class="you">You</span></h2>
      <div class="info">${ICON.info}<span>${esc(cr.company)} asked ${esc(r.company)} a question (see Clarification above). You can answer it there; the first reply puts the RFI back with design.</span></div>
      <div class="row">${recall}</div></section>`;
    const noMembers = !v.company_members.length;
    return `<section class="decision"><h2 style="font-size:15px">Clarification requested · waiting on ${esc(r.company)}</h2>
      <p style="margin:0">${noMembers ? `No one from ${esc(r.company)} is on the team yet, so the request wasn't delivered. Record their reply here when you get it.` : `${esc(v.company_members.join(", "))} can reply in the app. It comes back to you for review.`}</p>
      ${noMembers ? `<label class="lbl">Their reply<textarea class="fld" rows="3" data-bind="reply">${esc(dr.reply ?? "")}</textarea></label><div><button class="btn btn-primary" data-act="reply-for">Record reply for subcontractor</button></div>` : ""}
    </section>`;
  }
  if (wf === "awaiting_response") {
    if (v.design_members.length) return `<section class="decision"><h2 style="font-size:15px">Your options <span class="you">You</span></h2>
      <div class="info">${ICON.info}<span>${esc(rev.routed_to)} has this RFI (${esc(v.design_members.join(", "))}). If a reassessment raises a new finding you confirm, design sees it on their page. To make changes yourself, ask for it back.</span></div>
      ${rev.approval?.message ? `<p class="gate-hint" style="margin:0">Your routing message: ${esc(rev.approval.message)}</p>` : ""}
      <div class="row">${recall}</div></section>`;
    dr.date ??= new Date().toISOString().slice(0, 10);
    return `<section class="decision"><h2 style="font-size:15px">With design · ${esc(rev.routed_to)}</h2>
      <p style="margin:0">No one from ${esc(rev.routed_to)} is on the team yet. Record their approval here, or ask for it back.</p>
      <label class="lbl">Conditions (optional)<span class="hint">Leave blank for a plain approval.</span><textarea class="fld" rows="3" data-bind="answer">${esc(dr.answer ?? "")}</textarea></label>
      <label class="lbl">Date approved<input class="fld" type="date" data-bind="date" value="${esc(dr.date)}" min="${esc(r.rfi.Date_Sent ?? "")}"></label>
      <div class="row"><button class="btn btn-primary" data-act="respond-for">Record approval</button>${recall}</div></section>`;
  }
  if (wf === "answered") {
    const resp = rev.response ?? {};
    return `<section class="decision"><h2 style="font-size:15px">${resp.label ? `${esc(resp.label)} · ${esc(resp.company ?? "")}` : "Answered"}</h2><p style="margin:0">${resp.company ? `Response from ${esc(resp.by)}` : "Imported as already answered"} on ${esc(fmtDate(r.rfi.Date_Closed))}${r.rfi.Days_To_Answer != null ? ` · ${plural(r.rfi.Days_To_Answer, v.day_unit)} to answer` : ""}.</p>${resp.answer || r.rfi.Simple_Answer ? `<p class="question">${esc(resp.answer || r.rfi.Simple_Answer)}</p>` : ""}</section>`;
  }
  if (wf === "rejected") return `<section class="decision"><h2 style="font-size:15px">Rejected</h2><div class="reason"><strong style="font-weight:500">Reason:</strong> ${esc(rev.reject_reason)}</div></section>`;
  return "";
}

function renderGcDetail() {
  const r = state.data;
  if (!r) return shell(`<main class="page narrow"><div class="empty">Loading…</div></main>`);
  const v = r.view, rfi = r.rfi ?? {}, rec = r.recommendation, rev = r.review ?? {};
  const wf = rev.workflow_status;
  const canAct = r.status === "triaged" && ["needs_review", "awaiting_response", "clarification_requested"].includes(wf) && !state.busy;
  const ev = v.evidence;
  const metrics = r.metrics ?? { warnings: [] };
  const val = (x) => (x || x === 0 ? esc(x) : `<span class="ns">Not supplied</span>`);
  const qa = [
    ...(rev.clarification_request && rev.clarification_request.from !== "design" ? [{ at: rev.clarification_request.at, who: rev.clarification_request.by ?? "GC", text: rev.clarification_request.message, q: true }] : []),
    ...(r.clarifications ?? []).map((c) => ({ at: c.at, who: `${c.by?.name ?? ""}${c.by?.company ? ` (${c.by.company})` : ""}`, text: c.text }))
  ];
  const files = r.files ?? [];
  const body = `<main class="page narrow">
    ${backLink("#/rfis", "All RFIs")}
    <section class="card" aria-labelledby="rfi-h">
      <div class="row spread" style="align-items:flex-start">
        <div><div class="muted" style="font-weight:500;font-size:13px">${esc(rfi.RFI_ID ?? r.key)}</div><h1 id="rfi-h" style="font-size:22px;font-weight:700;margin-top:2px">${esc(rfi.Title ?? "Untitled")}</h1></div>
        <div class="row">${pill(v.pill)}${r.status === "queued" ? `<span class="tag">AI reassessing…</span>` : ""}${r.status === "error" ? `<span class="tag tag-orange">AI review failed</span>` : ""}${v.open_flags ? `<span class="tag tag-amber">${plural(v.open_flags, "AI finding")} to review</span>` : ""}</div>
      </div>
      <dl class="meta">
        <div><dt>From</dt><dd>${esc(r.company ?? rfi.Subcontractor)}</dd><dd>${r.on_behalf ? `Uploaded by ${esc(r.uploaded_by?.name)} on behalf` : `Uploaded by ${esc(r.uploaded_by?.name)}`}</dd></div>
        <div><dt>Sent</dt><dd>${val(fmtDate(rfi.Date_Sent))}</dd>${v.days_open != null ? `<dd>Open ${plural(v.days_open, v.day_unit)}</dd>` : ""}</div>
        <div><dt>Assigned reviewer</dt><dd>${val(rfi.Assigned_Reviewer)}</dd></div>
        <div><dt>Owner</dt><dd>${esc(v.assignee?.name ?? "— (closed)")}</dd><dd>${esc(v.assignee?.role ?? "")}</dd></div>
      </dl>
    </section>
    ${returnedHTML(r)}
    ${r.status === "triaged" ? newInfoHTML({ ...v, wf }) : ""}
    ${rec ? `<section class="ai-card" aria-labelledby="rec-h">
      <div class="row spread"><h2 id="rec-h" style="font-size:15px;display:flex;align-items:center;gap:8px">${ICON.ai} AI recommendation</h2>
        <div class="row"><span class="ai-tag">${r.model === "Offline stand-in (not AI)" ? "Offline stand-in, not AI" : "Advisory only · you decide"}</span>
        ${canAct ? `<button type="button" class="btn btn-sm ${v.new_info.length ? "btn-primary btn-hot" : "btn-outline"}" data-act="reassess">${ICON.redo} Reassess with AI</button>` : ""}</div></div>
      <p style="margin:0;font-size:15px">${esc(rec.action)}</p>
      <dl class="kv" style="grid-template-columns:150px 1fr">
        <dt>Suggested reviewer</dt><dd>${esc(rec.reviewer ?? "—")} <span class="muted" style="font-weight:400">· ${esc(rec.reviewer_role ?? "")}, from the project directory</span></dd>
        <dt>Missing information</dt><dd>${rec.missing_information?.length ? `<ul class="issues" style="margin:0">${rec.missing_information.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : `<span class="muted" style="font-weight:400">None</span>`}</dd>
        <dt>Conflicts and risks</dt><dd>${v.findings.length ? `${plural(v.findings.length, "finding")}${rec.risk ? ` · highest risk: ${esc(rec.risk)}` : ""} <span class="muted" style="font-weight:400">(AI review below)</span>` : `<span class="muted" style="font-weight:400">None found</span>`}</dd>
        <dt>Suggested status</dt><dd>${esc(rec.suggested_status)}</dd>
      </dl>
    </section>` : ""}
    <section class="card" aria-labelledby="q-h">
      <h2 id="q-h">The question</h2>
      <p class="question">${esc(rfi.Simple_Problem)}</p>
      <div class="chips" style="margin-top:12px">
        <span class="chip"><span class="k">Schedule delay</span> <strong style="font-weight:500">${Number.isInteger(rfi.Schedule_Delay_Days) ? plural(rfi.Schedule_Delay_Days, "day") : "—"}</strong></span>
        <span class="chip"><span class="k">Total delay cost</span> <strong style="font-weight:500">${esc(metrics.total_delay_cost ?? "—")}</strong>${metrics.total_delay_cost ? ` <span class="k">calculated</span>` : ""}</span>
        <span class="chip"><span class="k">Linked log days</span> <strong style="font-weight:500">${ev.days.length ? ev.days.map((d) => esc(fmtDate(d.date).replace(/, \d{4}$/, ""))).join(", ") : "None"}</strong></span>
      </div>
      ${qa.length ? `<h3 style="font-size:13px;font-weight:500;margin:16px 0 8px">Clarification</h3><div class="qa">${qa.map((x) => `<div class="${x.q ? "q" : "a"}"><small>${esc(x.who)} · ${esc(fmtTime(x.at))}</small>${esc(x.text)}</div>`).join("")}</div>` : ""}
    </section>
    ${designThreadHTML(r)}
    ${decisionHTML(r)}
    ${editRfiHTML(r)}
    <h2 class="sec-h">More detail</h2>
    <details class="coll" ${v.open_flags && canAct ? "" : ""}><summary><span><span class="t">AI review</span> <span class="s ${v.open_flags ? "hot" : ""}">· ${v.findings.length ? (v.open_flags ? `${v.open_flags} of ${v.findings.length} flags to resolve` : `all ${plural(v.findings.length, "flag")} resolved`) : "no flags"}</span></span></summary>
      <div class="coll-body">${findingsHTML(r, canAct)}</div></details>
    <details class="coll"><summary><span><span class="t">Linked daily logs &amp; work logs</span> <span class="s">· ${ev.entries.length ? `${plural(ev.entries.length, "entry").replace("entrys", "entries")} on ${ev.days.map((d) => fmtDate(d.date).replace(/, \d{4}$/, "")).join(", ")}` : "none matched"}</span></span></summary>
      <div class="coll-body">
        ${ev.uploaded_by_submitter ? `<div class="warn">${ICON.warn}<span>Some of these logs were uploaded by ${esc(r.company)}, the company that sent this RFI.</span></div>` : ""}
        ${ev.entries.length ? `<div class="table-box"><table class="data" style="min-width:640px"><thead><tr><th scope="col">Day</th><th scope="col">Type</th><th scope="col">Company</th><th scope="col">Crew</th><th scope="col">Entry</th></tr></thead><tbody>
          ${ev.entries.map((e) => `<tr><td style="white-space:nowrap">${esc(fmtDate(e.date))}</td><td>${e.type === "note" ? "Note" : "Work log"}</td><td>${esc(e.company ?? "—")}</td>
            <td style="white-space:nowrap">${e.type === "work_log" ? `${esc(e.workers ?? "—")} · ${esc(e.total_hours ?? "—")} h` : "—"}</td>
            <td>${esc(e.description)}<div class="muted" style="font-size:12px;margin-top:2px">${esc(e.reasons.join(", "))} · uploaded by ${esc(e.uploaded_by?.name ?? "—")} · <span class="mono">${esc(e.ref)}</span></div></td></tr>`).join("")}
        </tbody></table></div>` : `<p class="muted" style="margin:0">No log entries match this RFI yet. Entries are matched by Daily_Log_File day, Linked_Log_Refs and mentions of the RFI number.</p>`}
        ${ev.days.map((d) => `<p class="muted" style="margin:0;font-size:13px">${esc(fmtDate(d.date))}: ${plural(d.totals.workers, "worker")}, ${d.totals.hours} h on site${d.temp_low_f != null ? ` · ${d.temp_low_f}–${d.temp_high_f}°F` : ""}${d.weather_delay ? ` · Weather delay: ${esc(d.weather_delay)}` : ""}</p>`).join("")}
      </div></details>
    <details class="coll"><summary><span><span class="t">Schedule &amp; cost</span> <span class="s">· ${Number.isInteger(rfi.Schedule_Delay_Days) ? plural(rfi.Schedule_Delay_Days, "day") : "—"} · ${esc(metrics.total_delay_cost ?? "—")}</span></span></summary>
      <div class="coll-body"><dl class="kv">
        <dt>Schedule delay</dt><dd>${Number.isInteger(rfi.Schedule_Delay_Days) ? plural(rfi.Schedule_Delay_Days, "day") : `<span class="ns">Not supplied</span>`}</dd>
        <dt>Daily overhead</dt><dd>${val(rfi.Daily_Overhead_Cost)}</dd><dt>Direct fix cost</dt><dd>${val(rfi.Direct_Fix_Cost)}</dd>
        <dt>Total delay cost</dt><dd>${metrics.total_delay_cost ? `${esc(metrics.total_delay_cost)} <span class="muted" style="font-weight:400">calculated</span>` : `<span class="ns">Can't calculate: inputs missing</span>`}</dd>
        <dt>Drawing · submittal</dt><dd>${val(rfi.Drawing_Page)} · ${val(rfi.Submittal_File)}</dd></dl>
        ${(metrics.warnings ?? []).map((w) => `<div class="warn">${ICON.warn}<span>${esc(w.field)} ${esc(w.message)}</span></div>`).join("")}</div></details>
    <details class="coll"><summary><span><span class="t">Attachments &amp; added material</span> <span class="s">· ${files.length ? plural(files.length, "file") : "none yet"}</span></span></summary>
      <div class="coll-body">
        ${files.map((f) => `<a class="file-row" href="/api/rfis/${encodeURIComponent(r.key)}/files/${encodeURIComponent(f.stored_as)}" data-act="download" data-arg="${esc(f.stored_as)}">${ICON.file}<span style="flex:1">${esc(f.name)}${f.note ? ` <span class="muted">· ${esc(f.note)}</span>` : ""}</span><span class="muted" style="font-size:12px">${{ material: "Added by GC", response: "From design" }[f.kind] ?? "From subcontractor"} · ${esc(f.by)} · ${esc(fmtTime(f.uploaded_at))}</span></a>`).join("")}
        ${!["answered", "rejected"].includes(rev.workflow_status) && r.status === "triaged" ? `<p class="muted" style="margin:0">Add photos, emails or sketches (PDF, PNG, JPG). Describe what it shows: the AI reads your description when you reassess.</p>
          <div class="grid2"><label class="lbl">File<input class="fld" type="file" data-file="material" accept=".pdf,.png,.jpg,.jpeg"></label><label class="lbl">What it shows<input class="fld" data-bind="material_note" value="${esc(draft(r.key).material_note ?? "")}"></label></div>
          <div><button class="btn btn-secondary" data-act="add-material">Add material</button></div>` : ""}
      </div></details>
    <details class="coll"><summary><span><span class="t">Input checks</span> <span class="s">· ${r.validation?.valid ? "valid" : "failed"}${r.validation?.warnings?.length ? ` · ${plural(r.validation.warnings.length, "warning")}` : ""}</span></span></summary>
      <div class="coll-body">${[...(r.validation?.errors ?? []), ...(r.validation?.warnings ?? [])].length ? `<ul class="issues">${[...(r.validation?.errors ?? []), ...(r.validation?.warnings ?? [])].map((e) => `<li><code>${esc(e.code)}</code> ${esc(e.field)} ${esc(e.message)}</li>`).join("")}</ul>` : `<p class="muted" style="margin:0">No issues.</p>`}</div></details>
    <details class="coll"><summary><span><span class="t">Activity history</span> <span class="s">· ${plural((r.events ?? []).length, "event")}</span></span></summary>
      <div class="coll-body"><ol class="timeline">${(r.events ?? []).map((e) => `<li><span class="dot"></span><div><div class="ev-when">${esc(fmtTime(e.at))} · ${esc(e.actor)}</div><div style="font-weight:500">${esc(e.text)}</div>${e.detail ? `<div class="ev-detail">${esc(e.detail)}</div>` : ""}</div></li>`).join("")}</ol></div></details>
  </main>`;
  return shell(body);
}

/* ---------- subcontractor ---------- */

const STEPS = ["Submitted", "Processing", "GC review", "With design", "Answered"];
function stepper(p) {
  const at = { processing: 1, needs_fixing: 1, gc_review: 2, revision: 2, marked_invalid: 2, clarification: 2, rejected: 2, with_reviewer: 3, answered: 5 }[p.key] ?? 1;
  const warn = ["needs_fixing", "clarification", "rejected", "revision", "marked_invalid"].includes(p.key);
  const label = (i, s) => (i === at && warn ? p.label : s);
  return `<ol class="stepper" aria-label="Progress">${STEPS.map((s, i) => `<li class="${i < at ? "done" : ""} ${i === at ? (warn ? "warn-step" : "now") : ""}"><span class="bar"></span><span>${esc(label(i, s))}</span></li>`).join("")}</ol>`;
}

function renderSubHome() {
  const d = state.data, me = state.me;
  if (!d) return shell(`<main class="page"><div class="empty">Loading…</div></main>`);
  const needReply = d.rfis.filter((r) => r.pill.key === "clarification");
  const needFix = d.rfis.filter((r) => r.pill.key === "needs_fixing");
  const conditions = d.rfis.filter((r) => r.conditions);
  const body = `<main class="page" style="max-width:960px">
    <div class="page-h"><div><h1>${esc(me.company)} RFIs</h1><p class="muted" style="margin:4px 0 0">Everything submitted by ${esc(me.company)}, including your colleagues' RFIs.</p></div></div>
    ${needReply.map((r) => `<a class="action-banner" href="#/rfi/${encodeURIComponent(r.key)}">${ICON.warn}<span><strong style="font-weight:500">A question is waiting on ${esc(r.rfi_id)}.</strong> Reply so it can move forward. <span style="color:var(--link);font-weight:500">Reply now</span></span></a>`).join("")}
    ${conditions.map((r) => `<a class="action-banner" href="#/rfi/${encodeURIComponent(r.key)}">${ICON.warn}<span><strong style="font-weight:500">${esc(r.rfi_id)} was approved with conditions.</strong> Read them before starting the work. <span style="color:var(--link);font-weight:500">Read conditions</span></span></a>`).join("")}
    ${needFix.map((r) => `<a class="action-banner" href="#/rfi/${encodeURIComponent(r.key)}">${ICON.warn}<span><strong style="font-weight:500">${esc(r.rfi_id)} needs fixing.</strong> It failed the upload checks. <span style="color:var(--link);font-weight:500">See what to fix</span></span></a>`).join("")}
    <h2 class="sec-h">RFIs</h2>
    ${d.rfis.length ? d.rfis.slice().sort((a, b) => String(b.version).localeCompare(String(a.version))).map((r) => `<a class="sub-card" href="#/rfi/${encodeURIComponent(r.key)}">
      <div class="row spread" style="align-items:flex-start"><div><div class="muted" style="font-size:13px;font-weight:500">${esc(r.rfi_id ?? r.key)}${r.date_sent ? ` · Sent ${esc(fmtDate(r.date_sent))}` : ""}</div><div style="font-size:16px;font-weight:500">${esc(r.title ?? "Untitled")}</div></div>${pill(r.pill)}</div>
      ${stepper(r.pill)}
      <div class="row" style="gap:16px;font-size:13px"><span><span class="muted">Submitted by</span> <strong style="font-weight:500">${r.uploaded_by?.id === me.id ? "You" : esc(r.uploaded_by?.name)}${r.on_behalf ? " (GC, on your behalf)" : ""}</strong></span>
        <span><span class="muted">Owner</span> <strong style="font-weight:500">${esc(r.assignee ? `${r.assignee.name} · ${r.assignee.role}` : "— (closed)")}</strong></span></div>
    </a>`).join("") : `<div class="empty">No RFIs yet. Use <a href="#/upload">Upload documents</a> to submit some.</div>`}
    <h2 class="sec-h">Daily logs uploaded by ${esc(me.company)}</h2>
    ${d.log_uploads.length ? d.log_uploads.map((u) => `<div class="file-row"><div><div style="font-weight:500">${esc(u.file)}</div><div class="muted" style="font-size:13px">${esc(u.by)} · ${esc(fmtTime(u.at))} · ${u.counts.entries_added} new entries, ${u.counts.entries_unchanged} already uploaded</div></div><span class="pill p-answered">${PILL_ICON.answered}<span>Processed</span></span></div>`).join("") : `<p class="muted" style="margin:0">None. Daily logs are optional.</p>`}
  </main>`;
  return shell(body);
}

function renderSubDetail() {
  const r = state.data, me = state.me;
  if (!r) return shell(`<main class="page narrow"><div class="empty">Loading…</div></main>`);
  const rfi = r.rfi ?? {}, dr = draft(r.key);
  const body = `<main class="page narrow">
    ${backLink("#/my", `${me.company} RFIs`)}
    <section class="card" aria-labelledby="t">
      <div class="row spread" style="align-items:flex-start"><div><div class="muted" style="font-size:13px;font-weight:500">${esc(rfi.RFI_ID ?? r.key)}${rfi.Date_Sent ? ` · Sent ${esc(fmtDate(rfi.Date_Sent))}` : ""}</div><h1 id="t" style="font-size:22px;font-weight:700;margin-top:2px">${esc(rfi.Title ?? "Untitled")}</h1></div>${pill(r.pill)}</div>
      <div style="margin-top:14px">${stepper(r.pill)}</div>
      <dl class="meta"><div><dt>Owner</dt><dd>${esc(r.assignee?.name ?? "— (closed)")}</dd>${r.assignee ? `<dd>${esc(r.assignee.role)}${r.pill.key === "clarification" ? " · you or a colleague can reply" : ""}</dd>` : ""}</div>
        <div><dt>Submitted by</dt><dd>${r.uploaded_by?.id === me.id ? "You" : esc(r.uploaded_by?.name)}${r.on_behalf ? " (GC, on your behalf)" : ""}</dd></div></dl>
    </section>
    ${r.errors.length ? `<section class="card" style="border-color:var(--primary)"><h2>What needs fixing</h2><ul class="issues">${r.errors.map((e) => `<li><code>${esc(e.field)}</code> ${esc(e.message)}</li>`).join("")}</ul><p class="gate-hint" style="margin-top:10px">Fix the file and upload it again with the same RFI number.</p><div><a class="btn btn-primary" href="#/upload">Upload again</a></div></section>` : ""}
    ${r.question ? `<section class="card" style="${r.can_reply ? "background:var(--amber-card);border-color:var(--amber)" : ""}" aria-labelledby="qh">
      <h2 id="qh">${r.question.from === "design" ? `Question from ${esc(r.question.company)}` : "Question from the GC"} <span class="muted" style="font-size:12px;font-weight:400">${esc(r.question.by)} · ${esc(fmtTime(r.question.at))}</span></h2>
      ${r.question.from === "design" ? threadHTML(r.design_thread, me) : `<p class="question" style="background:#fff">${esc(r.question.message)}</p>
      ${r.replies.length ? `<div class="qa" style="margin-top:10px">${r.replies.map((c) => `<div class="a"><small>${esc(c.by?.name)} · ${esc(fmtTime(c.at))}</small>${esc(c.text)}</div>`).join("")}</div>` : ""}`}
      ${r.can_reply ? `<div class="stack" style="gap:12px;margin-top:12px">
        <label class="lbl">Your reply (required)<textarea class="fld" rows="4" data-bind="reply" style="background:#fff">${esc(dr.reply ?? "")}</textarea></label>
        <label class="lbl">Supporting file (optional)<input class="fld" type="file" data-file="reply" accept=".pdf,.png,.jpg,.jpeg" style="background:#fff"><span class="hint">PDF, PNG or JPG, up to 4 MB</span></label>
        <div class="row"><button class="btn btn-primary" data-act="sub-reply">Send reply</button><span class="gate-hint">${r.question.from === "design" ? `Your reply goes straight to ${esc(r.question.company)}. The GC sees it too.` : "Your reply goes to the GC, who reviews it and routes it to design."}</span></div></div>` : ""}
    </section>` : ""}
    ${r.routed_to && !r.response ? `<div class="ok-box">${ICON.info}<span>Approved by the GC and routed to <strong style="font-weight:500">${esc(r.routed_to)}</strong> for a response.</span></div>` : ""}
    ${r.returned && !r.response && !r.reject_reason ? `<div class="info">${ICON.info}<span>${esc(r.returned.company)} ${r.returned.type === "invalid" ? "marked this RFI invalid" : "requested a revision"}. The GC will follow up.</span></div>` : ""}
    ${r.response ? `<section class="card" ${r.response.conditions ? 'style="background:var(--amber-card);border-color:var(--amber)"' : ""}><h2>${esc(r.response.label ?? "Answer")}</h2>${r.response.conditions ? `<p style="margin:0 0 8px;font-weight:500">Follow these conditions when doing the work:</p>` : ""}${r.response.answer ? `<p class="question" style="background:${r.response.conditions ? "#fff" : "var(--blue-bg)"};border-color:var(--blue-bd)">${esc(r.response.answer)}</p>` : `<p class="muted" style="margin:0">No conditions.</p>`}<p class="gate-hint" style="margin-top:8px">${r.response.company ? `From ${esc(r.response.company)} · ` : ""}${esc(fmtDate(r.response.date_closed))}</p></section>` : ""}
    ${r.reject_reason ? `<section class="card"><h2>Rejected</h2><div class="reason"><strong style="font-weight:500">Reason:</strong> ${esc(r.reject_reason)}</div></section>` : ""}
    <section class="card"><h2>What was submitted</h2><p class="question">${esc(rfi.Simple_Problem)}</p>
      <dl class="meta"><div><dt>Direct fix cost</dt><dd>${esc(rfi.Direct_Fix_Cost ?? "—")}</dd></div><div><dt>Schedule delay</dt><dd>${Number.isInteger(rfi.Schedule_Delay_Days) ? plural(rfi.Schedule_Delay_Days, "day") : "—"}</dd></div><div><dt>Total delay cost</dt><dd>${esc(r.total_delay_cost ?? "—")}</dd></div><div><dt>Reviewer</dt><dd>${esc(rfi.Assigned_Reviewer ?? "—")}</dd></div></dl>
      ${r.files.length ? `<div class="stack" style="gap:8px;margin-top:12px">${r.files.map((f) => `<a class="file-row" href="/api/rfis/${encodeURIComponent(r.key)}/files/${encodeURIComponent(f.stored_as)}" data-act="download" data-arg="${esc(f.stored_as)}">${ICON.file}<span style="flex:1">${esc(f.name)}</span><span class="muted" style="font-size:12px">${esc(f.by)} · ${esc(fmtTime(f.uploaded_at))}</span></a>`).join("")}</div>` : ""}
    </section>
    <section class="card"><h2>Updates</h2><ol class="timeline">${r.updates.map((e) => `<li><span class="dot"></span><div><div class="ev-when">${esc(fmtTime(e.at))}</div><div><strong style="font-weight:500">${esc(e.actor === me.name ? "You" : e.actor)}</strong> · ${esc(e.text)}</div>${e.detail ? `<div class="ev-detail">${esc(e.detail)}</div>` : ""}</div></li>`).join("")}</ol></section>
  </main>`;
  return shell(body);
}

/* ---------- design ---------- */

const DESIGN_TABS = [["needs", "Needs review"], ["waiting", "Waiting for a response"], ["closed", "Closed"], ["all", "All"]];

function renderDesignHome() {
  const d = state.data, me = state.me;
  state.dtab ??= "needs";
  const tabs = `<div class="tabs-bar"><nav class="tabs" aria-label="My reviews">${DESIGN_TABS.map(([id, label]) =>
    `<button type="button" class="tab" data-act="dtab" data-arg="${id}" ${state.dtab === id ? 'aria-current="page"' : ""}>${esc(label)} <span class="n">(${d?.tabs?.[id] ?? 0})</span></button>`).join("")}</nav></div>`;
  if (!d) return shell(`<main class="page"><div class="empty">Loading…</div></main>`, { tabs });
  const rows = d.rfis.filter((r) => state.dtab === "all" || r.design_tab.tab === state.dtab);
  const empty = { needs: "Nothing needs your review. You'll get an inbox message when the GC routes an RFI to you.", waiting: "Nothing is waiting on someone else.", closed: "No closed RFIs yet.", all: "No RFIs have been routed to you yet." }[state.dtab];
  const body = `<main class="page" style="max-width:960px">
    <div class="page-h"><div><h1>My reviews · ${esc(me.company)}</h1><p class="muted" style="margin:4px 0 0">Every RFI the GC has routed to ${esc(me.company)}.</p></div></div>
    ${rows.length ? rows.map((r) => `<a class="sub-card" href="#/rfi/${encodeURIComponent(r.key)}">
      <div class="row spread" style="align-items:flex-start"><div><div class="muted" style="font-size:13px;font-weight:500">${esc(r.rfi_id ?? r.key)}${r.date_sent ? ` · Sent ${esc(fmtDate(r.date_sent))}` : ""} · ${esc(r.company)}</div><div style="font-size:16px;font-weight:500">${esc(r.title ?? "Untitled")}</div></div>
        <div class="row">${r.design_tab.tab === "needs" ? `<span class="tag tag-orange">Your response</span>` : `<span class="tag">${esc(r.design_tab.label)}</span>`}${pill(r.pill)}</div></div>
      ${stepper(r.pill)}
      <div class="row" style="gap:16px;font-size:13px"><span><span class="muted">Owner</span> <strong style="font-weight:500">${esc(r.assignee ? `${r.assignee.name} · ${r.assignee.role}` : "— (closed)")}</strong></span></div></a>`).join("")
      : `<div class="empty">${esc(empty)}</div>`}
  </main>`;
  return shell(body, { tabs });
}

const OPTION_TEXT = {
  approve: ["Approve", (c) => `Closes the RFI. Add a message for any changes or conditions; ${c} gets an alert.`],
  request_clarification: ["Request clarification", (c) => `Ask ${c} a question. The GC sees it and can answer too. The RFI stays with you.`],
  request_revision: ["Request revision", () => "Send it back to the GC to change it or get more information."],
  mark_invalid: ["Mark as invalid", () => "Not a valid RFI (not a design question, duplicate, out of scope). Goes back to the GC to reject."]
};

function threadHTML(thread, me) {
  return `<div class="stack thread" style="gap:10px">${thread.map((m) => `<div class="msg ${m.kind === "question" ? "d" : ""}"><small>${esc(m.by?.name === me.name ? "You" : m.by?.name)} · ${esc(m.by?.company ?? "")} · ${esc(fmtTime(m.at))} · ${m.kind === "question" ? "question" : "reply"}</small>${esc(m.text)}</div>`).join("")}</div>`;
}

function designFormHTML(r) {
  const dr = draft(r.key);
  dr.option ??= "approve";
  const o = dr.option, c = r.company;
  const label = { approve: "Message (optional)", request_clarification: `Question for ${c} (required)`, request_revision: "What needs to change (required)", mark_invalid: "Why it's invalid (required)" }[o];
  const hint = { approve: `Leave blank for a plain approval. Anything you write is sent to ${c} as conditions and flagged so they read it before starting.`, request_clarification: `Goes to everyone at ${c}. The GC sees it and can answer too.`, request_revision: `Goes to the GC. ${c} sees that a revision was requested.`, mark_invalid: `Goes to the GC, who makes the final call. ${c} sees the reason only if the GC rejects it.` }[o];
  const button = o === "approve" ? ((dr.message ?? "").trim() ? "Approve with conditions" : "Approve") : { request_clarification: `Send question to ${c}`, request_revision: "Send back to GC", mark_invalid: "Mark invalid & send to GC" }[o];
  return `<section class="decision" aria-labelledby="resp-h"><h2 id="resp-h" style="font-size:15px;display:flex;gap:8px;align-items:center">Your response <span class="you">You</span></h2>
    <fieldset style="border:0;padding:0;margin:0" class="stack"><legend class="sr">Response</legend>
      ${Object.keys(r.design_options).map((k) => `<label class="opt ${o === k ? "sel" : ""}"><input type="radio" name="design_option" value="${k}" data-bind="option" ${o === k ? "checked" : ""}><span><b>${esc(OPTION_TEXT[k][0])}</b><small>${esc(OPTION_TEXT[k][1](c))}</small></span></label>`).join("")}</fieldset>
    <label class="lbl">${esc(label)}<span class="hint">${esc(hint)}</span><textarea class="fld" rows="4" data-bind="message">${esc(dr.message ?? "")}</textarea></label>
    ${o === "approve" || o === "request_clarification" ? `<label class="lbl">Sketch or markup (optional)<input class="fld" type="file" data-file="response" accept=".pdf,.png,.jpg,.jpeg"><span class="hint">PDF, PNG or JPG, up to 4 MB</span></label>` : ""}
    <div class="row"><button class="btn btn-primary" data-act="design-submit" ${o !== "approve" && !(dr.message ?? "").trim() ? "disabled" : ""}>${esc(button)}</button></div>
  </section>`;
}

function renderDesignDetail() {
  const r = state.data, me = state.me;
  if (!r) return shell(`<main class="page narrow"><div class="empty">Loading…</div></main>`);
  const rfi = r.rfi ?? {};
  const files = r.files ?? [];
  const ret = r.returned;
  const body = `<main class="page narrow">
    ${backLink("#/review", "My reviews")}
    <section class="card" aria-labelledby="t">
      <div class="row spread" style="align-items:flex-start"><div><div class="muted" style="font-size:13px;font-weight:500">${esc(rfi.RFI_ID ?? r.key)}${rfi.Date_Sent ? ` · Sent ${esc(fmtDate(rfi.Date_Sent))}` : ""}</div><h1 id="t" style="font-size:22px;font-weight:700;margin-top:2px">${esc(rfi.Title ?? "Untitled")}</h1></div>${pill(r.pill)}</div>
      <div style="margin-top:14px">${stepper(r.pill)}</div>
      <dl class="meta"><div><dt>From</dt><dd>${esc(r.company)}</dd></div><div><dt>Owner</dt><dd>${esc(r.assignee?.name ?? "— (closed)")}</dd>${r.assignee ? `<dd>${esc(r.assignee.role)}</dd>` : ""}</div>
        <div><dt>Drawing</dt><dd>${esc(rfi.Drawing_Page ?? "—")}</dd></div><div><dt>Submittal</dt><dd>${esc(rfi.Submittal_File ?? "—")}</dd></div></dl>
    </section>
    ${r.reassessing ? `<div class="info">${ICON.info}<span>The GC is having the AI reassess this RFI. You can respond again in a moment.</span></div>` : ""}
    ${r.waiting_on_sub ? `<div class="ok-box">${ICON.info}<span>Waiting on ${esc(r.company)} to answer your question. The first reply, from them or the GC, puts it back in <strong style="font-weight:500">Needs review</strong>.</span></div>` : ""}
    ${ret && !r.can_respond && !r.response ? `<div class="info">${ICON.info}<span>You ${ret.type === "invalid" ? "marked this RFI invalid" : "requested a revision"} on ${esc(fmtTime(ret.at))}. It's with the GC.</span></div>` : ""}
    ${r.routing ? `<section class="card"><h2>From the GC <span class="muted" style="font-size:12px;font-weight:400">${esc(r.routing.by)} · ${esc(fmtTime(r.routing.at))}</span></h2>
      ${r.routing.message ? `<p class="question">${esc(r.routing.message)}</p>` : `<p class="muted" style="margin:0">No message.</p>`}</section>` : ""}
    <section class="card"><h2>The question</h2><p class="question">${esc(rfi.Simple_Problem)}</p>
      <div class="chips" style="margin-top:12px"><span class="chip"><span class="k">Schedule delay</span> <strong style="font-weight:500">${Number.isInteger(rfi.Schedule_Delay_Days) ? plural(rfi.Schedule_Delay_Days, "day") : "—"}</strong></span><span class="chip"><span class="k">Direct fix cost</span> <strong style="font-weight:500">${esc(rfi.Direct_Fix_Cost ?? "—")}</strong></span><span class="chip"><span class="k">Total delay cost</span> <strong style="font-weight:500">${esc(r.total_delay_cost ?? "—")}</strong></span></div>
      ${r.design_thread.length ? `<h3 style="font-size:13px;font-weight:500;margin:16px 0 8px">Your clarification</h3>${threadHTML(r.design_thread, me)}` : ""}
      ${r.replies.length ? `<h3 style="font-size:13px;font-weight:500;margin:16px 0 8px">Earlier clarification with the GC</h3><div class="qa">${r.replies.map((c) => `<div class="a"><small>${esc(c.by?.name)} · ${esc(fmtTime(c.at))}</small>${esc(c.text)}</div>`).join("")}</div>` : ""}
    </section>
    ${r.confirmed_conflicts.length ? `<section class="card"><h2>Conflicts confirmed by the GC</h2><div class="stack" style="gap:10px">${r.confirmed_conflicts.map((c) => `<article class="finding confirmed"><div class="f-type">${esc(c.conflict_type)} <span class="muted" style="font-weight:400;font-size:12px">· ${esc(SEV[c.severity] ?? c.severity)} risk</span></div><div class="f-detail">${esc(c.details)}</div></article>`).join("")}</div></section>` : ""}
    ${files.length ? `<section class="card"><h2>Files</h2><div class="stack" style="gap:8px">${files.map((f) => `<a class="file-row" href="/api/rfis/${encodeURIComponent(r.key)}/files/${encodeURIComponent(f.stored_as)}" data-act="download">${ICON.file}<span style="flex:1">${esc(f.name)}</span><span class="muted" style="font-size:12px">${f.kind === "response" ? "Design" : "Subcontractor"} · ${esc(f.by)}</span></a>`).join("")}</div></section>` : ""}
    ${r.can_respond ? designFormHTML(r) : ""}
    ${r.response ? `<section class="card"><h2>${esc(r.response.label)} · ${esc(r.response.company)}</h2>${r.response.answer ? `<p class="question" style="background:var(--blue-bg);border-color:var(--blue-bd)">${esc(r.response.answer)}</p>` : `<p class="muted" style="margin:0">No conditions.</p>`}<p class="gate-hint" style="margin-top:8px">${esc(r.response.by)} · ${esc(fmtDate(r.response.date_closed))}</p></section>` : ""}
    <section class="card"><h2>Updates</h2><ol class="timeline">${r.updates.map((e) => `<li><span class="dot"></span><div><div class="ev-when">${esc(fmtTime(e.at))}</div><div><strong style="font-weight:500">${esc(e.actor === me.name ? "You" : e.actor)}</strong> · ${esc(e.text)}</div>${e.detail ? `<div class="ev-detail">${esc(e.detail)}</div>` : ""}</div></li>`).join("")}</ol></section>
  </main>`;
  return shell(body);
}

/* ---------- account ---------- */

function renderAccount() {
  const me = state.me, a = state.account ??= {};
  const body = `<main class="page narrow">
    ${backLink(home(), homeLabel())}
    <section class="card" style="max-width:520px"><h1 style="font-size:22px">Change password</h1>
      <p class="muted" style="margin:0">${esc(me.name)} · ${esc(me.company_label)}</p>
      <form class="stack" data-form="password" style="gap:14px;margin-top:12px">
        <label class="lbl">Current password<input class="fld" type="password" name="current" required autocomplete="current-password"></label>
        <label class="lbl">New password<input class="fld" type="password" name="password" required minlength="8" autocomplete="new-password"><span class="hint">At least 8 characters.</span></label>
        <label class="lbl">Confirm new password<input class="fld" type="password" name="confirm" required minlength="8" autocomplete="new-password"></label>
        <div><button class="btn btn-primary" type="submit">Change password</button></div>
        ${a.done ? `<div class="ok-box">${ICON.check}<span>Password changed. Other devices are signed out.</span></div>` : ""}
      </form></section>
  </main>`;
  return shell(body);
}

/* ---------- upload (GC and subcontractors) ---------- */

const RESULT_LABEL = { queued: "Sent for processing", updated: "Updated (uploaded again)", duplicate: "Already uploaded, no change", conflict: "Not accepted", replaced: "Replaced by a later copy" };
function renderUpload() {
  const me = state.me, U = state.upload, gc = me.role === "gc";
  const fileList = (kind) => U[kind].map((f, i) => `<div class="file-row"><span class="row">${ICON.file}<span><strong style="font-weight:500">${esc(f.name)}</strong> <span class="muted">· ${Math.max(1, Math.round(f.text.length / 1024))} KB</span></span></span><button type="button" class="btn btn-sm btn-outline" data-act="up-remove" data-arg="${kind}:${i}">Remove</button></div>`).join("");
  const section = (kind, n, title, required, hint, desc) => `<section class="card stack" style="gap:12px" aria-labelledby="up-${kind}">
    <div class="row"><span class="step-n ${required ? "" : "opt"}">${n}</span><h2 id="up-${kind}" style="font-size:16px;margin:0">${title}</h2>${required ? `<span style="font-size:12px;font-weight:500;color:var(--red-fg)">Required</span>` : `<span class="muted" style="font-size:12px">Optional</span>`}</div>
    ${desc ? `<p class="muted" style="margin:0;font-size:13px">${desc}</p>` : ""}
    <label class="drop" data-drop="${kind}">${ICON.upload}<span style="font-weight:500">Choose ${kind === "rfi" ? "RFI" : "daily log"} files or drop them here</span><span class="muted" style="font-size:12.5px">${hint}</span><input class="sr" type="file" multiple accept=".json,.csv,application/json,text/csv" data-file="${kind}"></label>
    ${fileList(kind)}</section>`;
  const res = U.result;
  const resultHTML = res ? `<section class="card stack" role="status" style="gap:12px"><h2 style="margin:0">Upload received</h2>
    ${[...res.log_files.map((f) => ({ ...f, kind: "Daily logs" })), ...res.rfi_files.map((f) => ({ ...f, kind: "RFIs" }))].map((f) => f.ok
      ? `<div class="ok-box">${ICON.check}<span><strong style="font-weight:500">${esc(f.name)}</strong> · ${f.kind === "RFIs" ? plural(f.count, "RFI") : `${f.counts.days_added} new days, ${f.counts.entries_added} new entries, ${f.counts.entries_updated} updated, ${f.counts.entries_unchanged} already uploaded${f.counts.older_versions_ignored ? `, ${f.counts.older_versions_ignored} older versions ignored` : ""}`}${f.ignored?.length ? `<br><span style="font-size:12px">Not used: ${esc(f.ignored.join("; "))}</span>` : ""}</span></div>`
      : `<div class="error-box">${ICON.warn}<span><strong style="font-weight:500">${esc(f.name)}</strong> could not be read:<br>${f.errors.slice(0, 8).map((e) => `${esc(e.field)} ${esc(e.message)}`).join("<br>")}</span></div>`).join("")}
    ${res.items.length ? `<div class="table-box"><table class="data"><thead><tr><th scope="col">RFI</th><th scope="col">Result</th></tr></thead><tbody>${res.items.map((i) => `<tr><td>${["queued", "updated"].includes(i.result) ? `<a href="#/rfi/${encodeURIComponent(i.key)}">${esc(i.rfi_id)}</a>` : esc(i.rfi_id)}</td><td>${esc(RESULT_LABEL[i.result] ?? i.result)}${i.message ? `<div class="muted" style="font-size:12px">${esc(i.message)}</div>` : ""}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <p class="gate-hint">${gc ? "RFIs are filed under the company named in each RFI, marked as uploaded by you on their behalf." : "Each RFI is checked and reviewed. Its status updates on your RFI list, and your inbox tells you if the GC needs anything."}</p>
    <div class="row"><a class="btn btn-primary" href="${home()}">${gc ? "Back to all RFIs" : `Back to ${esc(me.company)} RFIs`}</a><button class="btn btn-outline" data-act="up-again">Upload more</button></div></section>` : "";
  const body = `<main class="page narrow">
    ${backLink(home(), gc ? "All RFIs" : `${me.company} RFIs`)}
    <div><h1 style="font-size:24px;font-weight:700">${gc ? "Upload RFIs or daily logs" : "Upload documents"}</h1>
      <p class="muted" style="margin:4px 0 0">${gc ? "Upload on behalf of any company: each RFI is filed under the company named in it. Daily logs you upload are recorded as GC records." : "Add your RFIs and, if you have them, the daily logs that go with them. Nothing is sent until you press Submit."}</p></div>
    ${res ? resultHTML : `
      ${section("rfi", 1, "RFIs", !gc, "JSON or CSV in the RFI log format. In CSV, quote values with commas, e.g. \"$1,200.00\"", gc ? "Optional when you only upload daily logs." : "")}
      ${section("log", 2, "Daily logs", false, "Raken daily log JSON, or the daily, work-log and notes CSVs", `Each daily log includes its work logs and notes. RFIs are matched to the days and entries they refer to.${gc ? "" : " Logs you upload are recorded with your name and marked as uploaded by a subcontractor."}`)}
      <div class="row"><button class="btn btn-primary" style="min-height:48px;padding:0 22px" data-act="up-submit" ${state.busy || (!gc && !U.rfi.length) || (!U.rfi.length && !U.log.length) ? "disabled" : ""}>${state.busy ? "Submitting…" : "Submit"}</button>
        <span class="muted" style="font-size:13px">${U.rfi.length || U.log.length ? `Ready: ${plural(U.rfi.length, "RFI file")}${U.log.length ? ` and ${plural(U.log.length, "daily log file")}` : ""}` : gc ? "Choose RFI or daily log files" : "Choose at least one RFI file"}</span></div>`}
  </main>`;
  return shell(body);
}

/* ---------- inbox, directory, failed ---------- */

function renderInbox() {
  const d = state.data;
  if (!d) return shell(`<main class="page narrow"><div class="empty">Loading…</div></main>`);
  const body = `<main class="page narrow">
    ${backLink(home(), homeLabel())}
    <div class="page-h"><h1>Inbox</h1><div class="row"><span class="muted">${d.unread} unread</span>${d.unread ? `<button class="btn btn-sm btn-outline" data-act="read-all">Mark all read</button>` : ""}</div></div>
    ${d.items.length ? d.items.map((n) => `<div class="inbox-item ${n.read ? "read" : "unread"}"><span class="udot" aria-hidden="true"></span><div style="flex:1">
      <div class="row" style="gap:8px;margin-bottom:4px"><span class="tag ${n.kind === "action" ? "tag-orange" : ""}">${n.kind === "action" ? "Needs your action" : "Update"}</span><span class="muted" style="font-size:12px">${esc(fmtTime(n.at))}</span></div>
      <div style="font-weight:500">${esc(n.title)}</div>${n.text ? `<div class="muted" style="font-size:13px;white-space:pre-line">${esc(n.text)}</div>` : ""}
      ${n.link ? `<button class="btn-link" data-act="open-note" data-arg="${esc(n.id)}" data-link="${esc(n.link)}">Open</button>` : ""}</div></div>`).join("") : `<div class="empty">Nothing here yet.</div>`}
  </main>`;
  return shell(body);
}

function renderDirectory() {
  const d = state.data;
  if (!d) return shell(`<main class="page"><div class="empty">Loading…</div></main>`);
  const body = `<main class="page" style="max-width:1040px">
    ${backLink("#/rfis", "All RFIs")}
    <div class="page-h"><div><h1>Team &amp; directory</h1><p class="muted" style="margin:4px 0 0;max-width:640px">Built from the RFIs and daily logs uploaded to this project. RFIs are routed, matched to companies and assigned using these lists.</p></div></div>
    ${d.join_requests.map((r) => `<section class="card row spread" style="border-color:var(--amber-bd)"><div><h2 style="font-size:15px;margin:0">Request to join</h2><p style="margin:2px 0 0"><strong style="font-weight:500">${esc(r.name)}</strong> · ${ROLE_LABEL[r.role]}${r.company ? ` · ${esc(r.company)}` : ""} <span class="muted">· ${esc(fmtTime(r.requested_at))}</span></p></div>
      <div class="row"><button class="btn btn-primary" data-act="join-decide" data-arg="${esc(r.id)}" data-decision="approve">Approve</button><button class="btn btn-outline" data-act="join-decide" data-arg="${esc(r.id)}" data-decision="decline">Decline</button></div></section>`).join("")}
    <section class="table-box"><div class="row spread" style="padding:16px 20px;border-bottom:1px solid var(--line)"><h2 style="font-size:17px">People <span class="muted" style="font-weight:400">(${d.people.length})</span></h2><span class="muted" style="font-size:13px">Everyone who can sign in. Subcontractors see their company's RFIs; design sees RFIs routed to its firm.</span></div>
      <table class="data" style="min-width:820px"><thead><tr><th scope="col">Name</th><th scope="col">Company</th><th scope="col">Role</th><th scope="col">RFIs uploaded</th><th scope="col">Password</th></tr></thead><tbody>
      ${d.people.map((p) => `<tr><td><span class="row"><span class="avatar lg ${p.role === "sub" ? "sub" : ""}">${esc(initials(p.name))}</span><strong style="font-weight:500">${esc(p.name)}</strong></span></td><td>${esc(p.company_label)}</td><td>${ROLE_LABEL[p.role] ?? p.role}</td><td>${p.rfis}</td>
        <td>${state.pwFor === p.id ? `<div class="row" style="gap:6px"><input class="fld" type="text" data-pw="${esc(p.id)}" value="${esc(state.pwValue ?? "")}" placeholder="New password" style="width:170px" autocomplete="off"><button class="btn btn-sm btn-primary" data-act="pw-save" data-arg="${esc(p.id)}">Save</button><button class="btn-link" data-act="pw-cancel">Cancel</button></div><div class="muted" style="font-size:12px;margin-top:4px">At least 8 characters. Tell them in person or by phone; it signs them out everywhere.</div>`
          : `<span class="${p.has_password ? "" : "flagtxt"}">${p.has_password ? "Set" : "Not set"}</span> <button class="btn-link" data-act="pw-open" data-arg="${esc(p.id)}">${p.has_password ? "Reset" : "Set password"}</button>`}</td></tr>`).join("")}</tbody></table></section>
    <section class="table-box"><div class="row spread" style="padding:16px 20px;border-bottom:1px solid var(--line)"><h2 style="font-size:17px">Companies <span class="muted" style="font-weight:400">(${d.companies.length})</span></h2><span class="muted" style="font-size:13px">Names in uploads are matched to a company through "Appears in uploads as".</span></div>
      <table class="data" style="min-width:860px"><thead><tr><th scope="col">Company</th><th scope="col">Trade</th><th scope="col">Appears in uploads as</th><th scope="col">Found in</th><th scope="col">People</th></tr></thead><tbody>
      ${d.companies.map((c) => `<tr><td><strong style="font-weight:500">${esc(c.name)}</strong><div class="muted" style="font-size:12px">${c.parent ? `Under ${esc(c.parent)}` : c.kind === "construction_manager" ? "Construction manager" : "Prime contractor"}${c.auto_added ? " · added from an upload" : ""}</div></td><td>${esc(c.trade ?? "—")}</td><td class="mono">${esc([c.name, ...(c.aliases ?? [])].join(", "))}</td><td>${esc(c.found_in.join(", ") || "Not yet")}</td><td>${c.members}</td></tr>`).join("")}</tbody></table></section>
    <section class="table-box"><div class="row spread" style="padding:16px 20px;border-bottom:1px solid var(--line)"><h2 style="font-size:17px">Design reviewers <span class="muted" style="font-weight:400">(${d.reviewers.length})</span></h2><span class="muted" style="font-size:13px">RFIs are routed only to these firms. The AI suggests one from this list.</span></div>
      <table class="data" style="min-width:760px"><thead><tr><th scope="col">Firm</th><th scope="col">Role</th><th scope="col">People</th><th scope="col">Found in</th><th scope="col">Open RFIs with them</th></tr></thead><tbody>
      ${d.reviewers.map((r) => `<tr><td><strong style="font-weight:500">${esc(r.name)}</strong>${r.auto_added ? `<div class="muted" style="font-size:12px">Added from an upload</div>` : ""}</td><td>${esc(r.role)}</td><td>${esc(r.members.join(", ") || "None yet")}</td><td>${esc(r.found_in.join(", ") || "Not yet")}</td><td>${r.open}</td></tr>`).join("")}</tbody></table></section>
    <p class="muted" style="margin:0;font-size:13px">Daily logs on file: ${d.logs.days ? `${plural(d.logs.days, "day")} (${esc(fmtDate(d.logs.first))} – ${esc(fmtDate(d.logs.last))}), ${d.logs.work_logs} work-log lines, ${plural(d.logs.notes, "note")}` : "none yet"}.</p>
  </main>`;
  return shell(body);
}

function renderFailed() {
  const d = state.data;
  if (!d) return shell(`<main class="page narrow"><div class="empty">Loading…</div></main>`);
  const body = `<main class="page narrow">${backLink("#/rfis", "All RFIs")}<h1 style="font-size:24px">Failed AI reviews</h1>
    ${d.failed.length ? d.failed.map((f) => `<section class="card stack" style="gap:8px"><div class="row spread"><strong style="font-weight:500">${esc(f.key)} · ${esc(f.title)}</strong><span class="muted">${esc(f.company)}</span></div><div class="error-box">${ICON.warn}<span>${esc(f.error)}</span></div><div><button class="btn btn-outline" data-act="retry-key" data-arg="${esc(f.key)}">Retry</button></div></section>`).join("") : `<div class="empty">No failed reviews.</div>`}</main>`;
  return shell(body);
}

/* ---------- render ---------- */

function render() {
  if (!state.me) { root.innerHTML = renderLogin(); renderNotice(); return; }
  const views = { rfis: renderGcList, my: renderSubHome, review: renderDesignHome, rfi: { gc: renderGcDetail, sub: renderSubDetail, design: renderDesignDetail }[state.me.role], inbox: renderInbox, directory: renderDirectory, account: renderAccount, upload: renderUpload, failed: renderFailed };
  const open = [...document.querySelectorAll("details.coll")].map((d, i) => d.open);
  root.innerHTML = (views[state.page] ?? (() => shell(`<main class="page"><div class="empty">Loading…</div></main>`)))();
  // Keep sections the user opened open across re-renders of the same page.
  if (state.page === "rfi") document.querySelectorAll("details.coll").forEach((d, i) => { if (open[i]) d.open = true; });
  renderNotice();
}

/* ---------- actions ---------- */

async function act(action, payload = {}) {
  const key = state.arg;
  state.busy = true;
  try {
    state.data = await api(`/api/rfis/${encodeURIComponent(key)}/action`, { method: "POST", body: { action, ...payload } });
    state.version = signature(state.data);
    notify("");
    return true;
  } catch (error) { notify(error.message, true); return false; }
  finally { state.busy = false; render(); }
}

async function uploadFile(key, file, note) {
  return api(`/api/rfis/${encodeURIComponent(key)}/files`, { method: "POST", raw: true, body: file, headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name), "X-Note": encodeURIComponent(note ?? "") } });
}

async function addFiles(kind, fileList) {
  for (const f of fileList) {
    if (!/\.(json|csv)$/i.test(f.name)) { notify(`${f.name}: choose JSON or CSV files`, true); continue; }
    state.upload[kind].push({ name: f.name, text: await f.text() });
  }
  render();
}

/** Two-step confirm without browser dialogs: the first click arms the button, a second click within 4s confirms. */
function confirmStep(name) {
  if (state.armed === name) { state.armed = null; return true; }
  state.armed = name; notify("Click again to confirm.");
  setTimeout(() => { if (state.armed === name) { state.armed = null; notify(""); } }, 4000);
  return false;
}

const ACTIONS = {
  signout: async () => { try { await api("/api/logout", { method: "POST" }); } catch { /* ignore */ } session.token = null; Object.assign(state, { me: null, data: null, menuOpen: false, drafts: {}, upload: { rfi: [], log: [], result: null } }); location.hash = ""; render(); },
  menu: () => { state.menuOpen = !state.menuOpen; render(); },
  tab: (el) => { state.tab = el.dataset.arg; render(); },
  "join-open": () => { state.login.joinOpen = true; render(); },
  "join-close": () => { state.login.joinOpen = false; render(); },
  "f-confirm": (el) => act("confirm_finding", { finding_id: el.dataset.arg }),
  "f-dismiss": (el) => { draft(state.arg).finding[el.dataset.arg] = ""; render(); },
  "f-cancel": (el) => { delete draft(state.arg).finding[el.dataset.arg]; render(); },
  "f-save": async (el) => { const d = draft(state.arg); if (await act("dismiss_finding", { finding_id: el.dataset.arg, reason: d.finding[el.dataset.arg] ?? "" })) { delete d.finding[el.dataset.arg]; render(); } },
  "f-reopen": (el) => act("reopen_finding", { finding_id: el.dataset.arg }),
  reassess: () => act("reassess"),
  retry: () => act("retry"),
  "retry-key": async (el) => { try { await api(`/api/rfis/${encodeURIComponent(el.dataset.arg)}/action`, { method: "POST", body: { action: "retry" } }); state.data = await api("/api/failed"); render(); } catch (e) { notify(e.message, true); } },
  approve: async () => { const d = draft(state.arg); if (await act("approve", { recipient: d.recipient, next_action: d.next_action, message: d.message, notes: d.notes })) { delete state.drafts[state.arg]; render(); } },
  clarify: async () => { const d = draft(state.arg); if (await act("request_clarification", { message: d.message, notes: d.notes })) { delete state.drafts[state.arg]; render(); } },
  "reject-open": () => { draft(state.arg).reject = ""; render(); },
  "reject-cancel": () => { draft(state.arg).reject = null; render(); },
  "reject-confirm": async () => { const d = draft(state.arg); if (await act("reject", { reason: d.reject })) { delete state.drafts[state.arg]; render(); } },
  "respond-for": async () => { const d = draft(state.arg); if (await act("record_response", { message: d.answer ?? "", date_closed: d.date })) { delete state.drafts[state.arg]; render(); } },
  "reply-design": async () => { const d = draft(state.arg); if (await act("reply_to_design", { reply: d.design_reply ?? "" })) { delete d.design_reply; render(); } },
  recall: async () => { if (!confirmStep("recall")) return; if (await act("recall", {})) { delete state.drafts[state.arg]; render(); } },
  "edit-save": async () => {
    const d = draft(state.arg), rfi = state.data?.rfi ?? {};
    const fields = Object.fromEntries(Object.entries(d.edit ?? {}).filter(([k, v]) => String(v) !== String(rfi[k] ?? "")));
    if (!Object.keys(fields).length) return notify("Nothing changed", true);
    if (await act("edit_rfi", { fields })) { delete d.edit; render(); notify("Saved. Reassess with AI so it reviews the changes."); }
  },
  "pw-open": (el) => { state.pwFor = el.dataset.arg; state.pwValue = ""; render(); },
  "pw-cancel": () => { state.pwFor = null; render(); },
  "pw-save": async (el) => {
    try {
      await api(`/api/directory/people/${encodeURIComponent(el.dataset.arg)}/password`, { method: "POST", body: { password: state.pwValue ?? "" } });
      state.pwFor = null; state.data = await api("/api/directory"); render(); notify("Password saved. Tell them the new password directly.");
    } catch (e) { notify(e.message, true); }
  },
  dtab: (el) => { state.dtab = el.dataset.arg; render(); },
  "design-submit": async () => {
    const d = draft(state.arg), key = state.arg, option = d.option ?? "approve";
    const message = String(d.message ?? "").trim();
    if (option !== "approve" && !message) return notify("Write a message", true);
    if (d.responseFile) {
      state.busy = true;
      try { await uploadFile(key, d.responseFile, "Attached with the response"); }
      catch (e) { state.busy = false; return notify(`The file was not uploaded: ${e.message}`, true); }
      state.busy = false;
    }
    if (await act(option, { message })) { delete state.drafts[key]; render(); }
  },
  "reply-for": async () => { const d = draft(state.arg); if (await act("reply_on_behalf", { reply: d.reply ?? "" })) { delete state.drafts[state.arg]; render(); } },
  "sub-reply": async () => {
    const d = draft(state.arg), key = state.arg;
    if (!String(d.reply ?? "").trim()) return notify("Write your reply first", true);
    state.busy = true;
    try { if (d.replyFile) await uploadFile(key, d.replyFile, "Attached with the reply"); }
    catch (e) { state.busy = false; return notify(`The file was not uploaded: ${e.message}`, true); }
    state.busy = false;
    if (await act("reply", { reply: d.reply })) { delete state.drafts[key]; render(); }
  },
  "add-material": async () => {
    const d = draft(state.arg);
    if (!d.materialFile) return notify("Choose a file first", true);
    state.busy = true;
    try { state.data = await uploadFile(state.arg, d.materialFile, d.material_note ?? ""); d.materialFile = null; d.material_note = ""; notify("Material added. Use Reassess with AI to include it."); }
    catch (e) { notify(e.message, true); }
    finally { state.busy = false; render(); }
  },
  "up-remove": (el) => { const [kind, i] = el.dataset.arg.split(":"); state.upload[kind].splice(Number(i), 1); render(); },
  "up-again": () => { state.upload = { rfi: [], log: [], result: null }; render(); },
  "up-submit": async () => {
    state.busy = true; render();
    try {
      state.upload.result = await api("/api/submissions", { method: "POST", body: { rfi_files: state.upload.rfi, log_files: state.upload.log } });
      state.upload.rfi = []; state.upload.log = [];
      notify("");
      if (state.me.background === false) { state.me.queued = (state.me.queued ?? 0) + 1; pumpQueue(); }
    } catch (e) { notify(e.message, true); }
    finally { state.busy = false; render(); }
  },
  "read-all": async () => { try { state.data = await api("/api/inbox/read", { method: "POST", body: {} }); state.me.unread = 0; render(); } catch (e) { notify(e.message, true); } },
  "open-note": async (el) => { try { await api("/api/inbox/read", { method: "POST", body: { ids: [el.dataset.arg] } }); state.me.unread = Math.max(0, state.me.unread - 1); } catch { /* ignore */ } location.hash = el.dataset.link; },
  "join-decide": async (el) => { try { await api(`/api/directory/requests/${encodeURIComponent(el.dataset.arg)}`, { method: "POST", body: { decision: el.dataset.decision } }); state.data = await api("/api/directory"); render(); notify(el.dataset.decision === "approve" ? "Approved. They can now sign in." : "Request declined."); } catch (e) { notify(e.message, true); } },
  download: null
};

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]");
  if (!el || el.disabled || el.matches("select, input")) {
    if (state.me && state.menuOpen && !event.target.closest(".menu, [data-act='menu']")) { state.menuOpen = false; render(); }
    return;
  }
  if (el.dataset.act === "download") {
    // File links need the sign-in token, so fetch and open them as a blob.
    event.preventDefault();
    fetch(el.getAttribute("href"), { headers: { Authorization: `Bearer ${session.token}` } })
      .then((res) => { if (!res.ok) throw new Error("File not found"); return res.blob(); })
      .then((blob) => window.open(URL.createObjectURL(blob), "_blank", "noopener"))
      .catch((e) => notify(e.message, true));
    return;
  }
  const fn = ACTIONS[el.dataset.act];
  if (fn) { event.preventDefault(); fn(el); }
});

document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.dataset.pw) { state.pwValue = el.value; return; }
  if (el.dataset.act === "q") { state.q = el.value; const pos = el.selectionStart; render(); const q = document.querySelector('[data-act="q"]'); q?.focus(); q?.setSelectionRange(pos, pos); return; }
  const bind = el.dataset.bind;
  if (!bind || !state.arg) return;
  const d = draft(state.arg);
  if (bind.startsWith("finding:")) d.finding[bind.slice(8)] = el.value;
  else if (bind.startsWith("edit:")) (d.edit ??= {})[bind.slice(5)] = el.value;
  else if (bind === "option") { d.option = el.value; render(); return; }
  else d[bind] = el.value;
  // Enable or disable buttons without re-rendering what you're typing in.
  const btn = (act) => document.querySelector(`[data-act="${act}"]`);
  if (bind === "message" && btn("clarify")) btn("clarify").disabled = !el.value.trim();
  if (bind === "reject" && btn("reject-confirm")) btn("reject-confirm").disabled = !el.value.trim();
  if (bind === "message" && btn("design-submit")) {
    const o = d.option ?? "approve", b = btn("design-submit");
    if (o === "approve") b.textContent = el.value.trim() ? "Approve with conditions" : "Approve";
    else b.disabled = !el.value.trim();
  }
});

document.addEventListener("change", (event) => {
  const el = event.target;
  if (el.dataset.act === "company") { state.company = el.value; render(); return; }
  if (el.dataset.act === "flags") { state.flagsOnly = el.checked; render(); return; }
  if (el.dataset.act === "join-role") { state.login.joinName = el.form?.elements.name?.value ?? ""; state.login.joinRole = el.value; render(); return; }
  if (el.dataset.bind === "recipient") { draft(state.arg).recipient = el.value; render(); return; }
  if (el.dataset.file === "rfi" || el.dataset.file === "log") { addFiles(el.dataset.file, [...el.files]); el.value = ""; return; }
  if (el.dataset.file === "material") draft(state.arg).materialFile = el.files?.[0] ?? null;
  if (el.dataset.file === "reply") draft(state.arg).replyFile = el.files?.[0] ?? null;
  if (el.dataset.file === "response") draft(state.arg).responseFile = el.files?.[0] ?? null;

});

document.addEventListener("dragover", (event) => { const z = event.target.closest("[data-drop]"); if (z) { event.preventDefault(); z.classList.add("over"); } });
document.addEventListener("dragleave", (event) => { event.target.closest("[data-drop]")?.classList.remove("over"); });
document.addEventListener("drop", (event) => {
  const z = event.target.closest("[data-drop]");
  if (!z) return;
  event.preventDefault();
  addFiles(z.dataset.drop, [...(event.dataTransfer?.files ?? [])]);
});

document.addEventListener("submit", async (event) => {
  const form = event.target;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (form.dataset.form === "login") {
    try {
      const out = await api("/api/login", { method: "POST", body: { person_id: data.person, password: data.password } });
      session.token = out.token;
      state.me = out.user;
      location.hash = home();
      load();
      pumpQueue();
    } catch (e) { notify(e.message, true); }
  }
  if (form.dataset.form === "password") {
    if (data.password !== data.confirm) return notify("The new passwords don't match", true);
    try {
      const out = await api("/api/me/password", { method: "POST", body: { current: data.current, password: data.password } });
      session.token = out.token;
      state.account = { done: true };
      notify("");
      render();
    } catch (e) { notify(e.message, true); }
  }
  if (form.dataset.form === "join") {
    try {
      if (data.password !== data.confirm) return notify("The passwords don't match", true);
      await api("/api/join", { method: "POST", body: { name: data.name, role: state.login.joinRole, company: data.company, password: data.password } });
      state.login = { joinOpen: false, joinSent: true, joinRole: "sub" };
      notify("");
      render();
    } catch (e) { notify(e.message, true); }
  }
});

window.addEventListener("hashchange", load);

/* ---------- start ---------- */

(async () => {
  if (session.token) {
    try { state.me = await api("/api/me"); } catch { session.token = null; }
  }
  await load();
  pumpQueue();
  setInterval(poll, 4000);
})();
