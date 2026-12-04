import { api, esc, sevText, statusBadge, dueText, money, ICON, tip, roleName } from "./ui.js";
import { ctx } from "./app.js";

const CARD_LINK = { open: "#/rfis?tab=all&open=1", overdue: "#/rfis?tab=all&overdue=1", "mine-overdue": "#/rfis?tab=mine&overdue=1", "due-soon": "#/rfis?tab=all&soon=1", mine: "#/rfis?tab=mine", all: "#/rfis?tab=all" };
const CARD_CLASS = { overdue: "hot", "mine-overdue": "hot", "due-soon": "warm", mine: "mine" };

export async function dashboardPage(el) {
  const d = await api("/dashboard");
  const me = ctx.me;
  const today = d.today;
  const cols = me.role === "gc" ? ["Severity", "RFI", "Due", "Next action by", "Impact"] : me.role === "sub" ? ["Severity", "RFI", "Status", "Due"] : ["Severity", "RFI", "Due", "Reviewer"];
  const cell = (r, c) => ({
    Severity: sevText(r.Severity),
    RFI: `<div class="rfi-cell"><a href="#/rfi/${esc(r.RFI_ID)}"><span class="id">${esc(r.RFI_ID)}</span><br>${esc(r.Title)}</a>${r.rejection_requested && me.role === "gc" ? ' <span class="tag warn">Rejection requested</span>' : ""}</div>`,
    Status: statusBadge(r.Status),
    Due: dueText(today, r.Due_Date, r.open),
    "Next action by": esc(r.next_by),
    Impact: r.impact.map((t) => `<span class="tag">${esc(t)}</span>`).join(" ") || '<span class="muted">—</span>',
    Reviewer: esc(r.reviewer || "—")
  }[c]);
  const rows = d.preview.map((r) => `<tr class="click" data-id="${esc(r.RFI_ID)}">${cols.map((c) => `<td>${cell(r, c)}</td>`).join("")}</tr>`).join("");
  const rollup = d.rollup ? `<section class="card"><div class="card-head"><h2>Project delay and cost</h2>${tip("Project delay and cost", "Totals include only delay estimates you've accepted. A day held up by several RFIs counts once. AI estimates waiting for you aren't included until you accept them.")}<a class="right small" href="#/rfis?tab=all&impact=Cost">View RFIs with cost impact</a></div>
    <div class="cards">
      <div class="stat"><span class="n">${d.rollup.delay_days}</span><span class="l">Delay days</span></div>
      <div class="stat"><span class="n">${money(d.rollup.delay_cost)}</span><span class="l">Delay cost</span></div>
      <div class="stat"><span class="n">${money(d.rollup.direct_fix_cost)}</span><span class="l">Direct fix cost</span></div>
      <div class="stat hot"><span class="n">${money(d.rollup.total)}</span><span class="l">Total delay cost</span></div>
    </div>
    ${d.rollup.estimates_waiting ? `<p class="small muted" style="margin:12px 0 0">${d.rollup.estimates_waiting} AI estimate${d.rollup.estimates_waiting === 1 ? "" : "s"} waiting for you. They're not in these totals yet.</p>` : ""}</section>` : "";
  el.innerHTML = `<div class="page">
    <div class="page-head"><div><h1>${esc(d.project.project_name)}</h1><div class="sub">Project ${esc(d.project.project_number)} · You're signed in as ${esc(roleName[me.role])}${me.role !== "gc" ? ` · ${esc(me.company)}` : ""}</div></div>
      ${me.role === "sub" ? '<div class="actions"><a class="btn orange" href="#/new">New RFI</a></div>' : ""}</div>
    ${d.failed?.length ? `<div class="alert red" role="alert">${ICON.warn}<div class="grow"><strong>The AI review didn't finish for ${d.failed.map((x) => `<a href="#/rfi/${esc(x)}">${esc(x)}</a>`).join(", ")}.</strong> Open the RFI to try again. You can still review it yourself.</div></div>` : ""}
    ${d.pending_accounts ? `<div class="alert blue"><div class="grow"><strong>${d.pending_accounts} account request${d.pending_accounts === 1 ? "" : "s"} waiting for you.</strong></div><a class="btn small secondary" href="#/directory">Review</a></div>` : ""}
    ${d.drafts_ready ? `<div class="alert yellow"><div class="grow"><strong>${d.drafts_ready} draft${d.drafts_ready === 1 ? " is" : "s are"} ready to submit.</strong></div><a class="btn small secondary" href="#/rfis?tab=drafts">Open drafts</a></div>` : ""}
    <div class="cards">${d.cards.map((c) => `<a class="stat ${CARD_CLASS[c.filter] ?? ""}" href="${CARD_LINK[c.filter]}"><span class="n">${c.value}</span><span class="l">${esc(c.label)}</span></a>`).join("")}</div>
    <section class="card"><div class="card-head"><h2>My action required</h2>${tip("My action required", me.role === "sub" ? "RFIs waiting on anyone at your company, such as a question from the GC or design." : "RFIs waiting on you or your team to move them forward.")}<a class="right" href="#/rfis?tab=mine">View all (${d.my_action_total})</a></div>
      ${rows ? `<table class="list"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">Nothing is waiting on you right now.</div>'}
    </section>
    ${rollup}
    <details class="sec"><summary><span class="title">Project metrics</span><span class="sum">${d.metrics.map((m) => `${esc(m.label)} ${m.value}`).join(" · ")}</span></summary>
      <div class="sec-body"><div class="cards">${d.metrics.map((m) => `<div class="stat"><span class="n">${m.value}</span><span class="l">${esc(m.label)}</span></div>`).join("")}</div></div></details>
  </div>`;
  el.querySelectorAll("tr.click").forEach((tr) => { tr.onclick = (e) => { if (!e.target.closest("a")) location.hash = `#/rfi/${tr.dataset.id}`; }; });
}
