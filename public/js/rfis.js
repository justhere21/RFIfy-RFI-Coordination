import { api, esc, sevText, statusBadge, dueText, query, tip } from "./ui.js";
import { ctx } from "./app.js";

const PAGE_SIZE = 15;
const SEV_ORDER = { H: 0, M: 1, L: 2 };

export async function rfisPage(el) {
  const data = await api("/rfis");
  const me = ctx.me;
  const q = query();
  const st = {
    tab: q.tab || "all", search: "", from: "", to: "", severity: q.severity || "", status: "", company: "", impact: q.impact || "",
    overdue: q.overdue === "1", soon: q.soon === "1", open: q.open === "1", page: 1
  };
  const tabs = [["all", "All"], ["mine", "My action required"], ["complete", "Complete"], ...(me.role === "sub" ? [["drafts", "Drafts"]] : [])];
  const inTab = (r, tab) => {
    if (tab === "drafts") return r.Status === "Draft";
    if (r.Status === "Draft") return false;
    if (tab === "mine") return r.my_action;
    if (tab === "complete") return r.Status === "Complete" || r.Status === "Rejected";
    return true;
  };
  const filtered = () => data.rows.filter((r) => inTab(r, st.tab)).filter((r) => {
    const s = st.search.trim().toLowerCase();
    if (s && !`${r.RFI_ID} ${r.Title} ${r.Subcontractor} ${r.next_by}`.toLowerCase().includes(s)) return false;
    if (st.from && (!r.Due_Date || r.Due_Date < st.from)) return false;
    if (st.to && (!r.Due_Date || r.Due_Date > st.to)) return false;
    if (st.severity && r.Severity !== st.severity) return false;
    if (st.status && r.Status !== st.status) return false;
    if (st.company && r.Subcontractor !== st.company) return false;
    if (st.impact && !r.impact.includes(st.impact)) return false;
    if (st.overdue && !r.overdue) return false;
    if (st.soon && !r.due_soon) return false;
    if (st.open && !r.open) return false;
    return true;
  }).sort((a, b) => SEV_ORDER[a.Severity] - SEV_ORDER[b.Severity] || String(a.Due_Date ?? "9999").localeCompare(String(b.Due_Date ?? "9999")) || a.RFI_ID.localeCompare(b.RFI_ID));

  const draftsReady = data.rows.filter((r) => r.ready).length;
  el.innerHTML = `<div class="page">
    <div class="page-head"><div><h1>RFIs</h1><div class="sub">${me.role === "gc" ? "Every submitted RFI on the project" : me.role === "sub" ? `RFIs from ${esc(me.company)}` : `RFIs sent to ${esc(me.company)}`}</div></div>
      ${me.role === "sub" ? '<div class="actions"><a class="btn orange" href="#/new">New RFI</a></div>' : ""}</div>
    ${me.role === "sub" && draftsReady ? `<div class="alert yellow"><div class="grow"><strong>Drafts ready to submit: ${draftsReady}</strong></div><button class="btn small secondary" data-tab="drafts">Open drafts</button></div>` : ""}
    <div class="card stack">
      <div class="tabs" role="tablist" id="tabs"></div>
      <div class="filters">
        <label class="search">Search<input type="search" id="f-search" placeholder="RFI number, title or company"></label>
        <label>Due from<input type="date" id="f-from"></label>
        <label>Due to<input type="date" id="f-to"></label>
        <label>Severity<select id="f-severity"><option value="">Any</option><option value="H">HIGH</option><option value="M">MEDIUM</option><option value="L">LOW</option></select></label>
        <label>Status<select id="f-status"><option value="">Any</option>${["Submitted", "Under Review", "Answered", "Complete", "Rejected"].map((s) => `<option>${s}</option>`).join("")}</select></label>
        ${me.role !== "sub" ? `<label>Company<select id="f-company"><option value="">Any</option>${data.companies.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>` : ""}
        <label><span>Impact ${tip("Impact", "Comes from the AI flags the GC hasn't dismissed and from accepted delay costs.")}</span><select id="f-impact"><option value="">Any</option>${["Labor", "Schedule", "Scope", "Cost"].map((s) => `<option>${s}</option>`).join("")}</select></label>
        <label class="check"><input type="checkbox" id="f-overdue"> Overdue</label>
        <label class="check"><input type="checkbox" id="f-soon"> Due soon ${tip("Due soon", "Due within the next 3 business days and not overdue yet.")}</label>
        <button class="link-btn small" id="f-clear">Clear filters</button>
      </div>
      <div id="table"></div>
    </div></div>`;

  const $ = (s) => el.querySelector(s);
  const set = (id, v) => { const x = $(id); if (x) { if (x.type === "checkbox") x.checked = v; else x.value = v; } };
  set("#f-severity", st.severity); set("#f-impact", st.impact); set("#f-overdue", st.overdue); set("#f-soon", st.soon);

  const draw = () => {
    $("#tabs").innerHTML = tabs.map(([k, l]) => `<button role="tab" aria-selected="${st.tab === k}" class="${st.tab === k ? "on" : ""}" data-tab="${k}">${l}<span class="count">${data.rows.filter((r) => inTab(r, k)).length}</span></button>`).join("");
    const rows = filtered();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    st.page = Math.min(st.page, pages);
    const slice = rows.slice((st.page - 1) * PAGE_SIZE, st.page * PAGE_SIZE);
    const drafts = st.tab === "drafts";
    $("#table").innerHTML = slice.length ? `<table class="list"><thead><tr><th>Severity</th><th>RFI</th><th>Status</th><th>${drafts ? "Ready" : "Due"}</th><th>${drafts ? "Last change" : "Next action by"}</th></tr></thead><tbody>
      ${slice.map((r) => `<tr class="click" data-id="${esc(r.RFI_ID)}" data-draft="${r.Status === "Draft"}">
        <td>${r.Status === "Draft" ? '<span class="muted">—</span>' : sevText(r.Severity)}</td>
        <td><div class="rfi-cell"><a href="${r.Status === "Draft" ? `#/new?id=${esc(r.RFI_ID)}` : `#/rfi/${esc(r.RFI_ID)}`}"><span class="id">${esc(r.RFI_ID)}${me.role !== "sub" ? ` · ${esc(r.Subcontractor)}` : ""}</span><br>${esc(r.Title)}</a>${r.rejection_requested && me.role === "gc" ? ' <span class="tag warn">Rejection requested</span>' : ""}</div></td>
        <td>${statusBadge(r.Status)}</td>
        <td>${drafts ? (r.ready ? '<span class="ok">Ready to submit</span>' : '<span class="muted">Needs a title and problem</span>') : dueText(data.today, r.Due_Date, r.open)}</td>
        <td>${drafts ? esc(new Date(r.updated).toLocaleDateString()) : esc(r.next_by)}</td></tr>`).join("")}
      </tbody></table>
      <div class="pager"><span class="muted small">${(st.page - 1) * PAGE_SIZE + 1}–${Math.min(st.page * PAGE_SIZE, rows.length)} of ${rows.length}</span>
      <button class="btn small secondary" id="prev" ${st.page <= 1 ? "disabled" : ""}>Previous</button><button class="btn small secondary" id="next" ${st.page >= pages ? "disabled" : ""}>Next</button></div>`
      : `<div class="empty">${drafts ? "No drafts." : "No RFIs match these filters."}</div>`;
    el.querySelectorAll("tr.click").forEach((tr) => { tr.onclick = (e) => { if (!e.target.closest("a")) location.hash = tr.dataset.draft === "true" ? `#/new?id=${tr.dataset.id}` : `#/rfi/${tr.dataset.id}`; }; });
    const p = $("#prev"), n = $("#next");
    if (p) p.onclick = () => { st.page--; draw(); };
    if (n) n.onclick = () => { st.page++; draw(); };
  };
  el.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) { st.tab = t.dataset.tab; st.page = 1; draw(); }
  });
  const bind = (id, key, prop = "value") => { const x = $(id); if (x) x.addEventListener(prop === "checked" ? "change" : "input", () => { st[key] = x[prop]; st.page = 1; draw(); }); };
  bind("#f-search", "search"); bind("#f-from", "from"); bind("#f-to", "to"); bind("#f-severity", "severity"); bind("#f-status", "status"); bind("#f-company", "company"); bind("#f-impact", "impact"); bind("#f-overdue", "overdue", "checked"); bind("#f-soon", "soon", "checked");
  $("#f-clear").onclick = () => {
    Object.assign(st, { search: "", from: "", to: "", severity: "", status: "", company: "", impact: "", overdue: false, soon: false, open: false, page: 1 });
    el.querySelectorAll(".filters input, .filters select").forEach((x) => { if (x.type === "checkbox") x.checked = false; else x.value = ""; });
    draw();
  };
  draw();
}
