import { api, esc, fmtTime } from "./ui.js";
import { updateBell } from "./app.js";

export async function inboxPage(el) {
  let items = await api("/inbox");
  let tab = "all";
  const draw = () => {
    const shown = items.filter((n) => tab === "all" || (tab === "action" ? n.needs_action : !n.needs_action));
    const unread = items.filter((n) => !n.read).length;
    el.innerHTML = `<div class="page narrow">
      <div class="page-head"><div><h1>Inbox</h1><div class="sub">${unread} unread</div></div><div class="actions"><button class="btn secondary" id="read-all" ${unread ? "" : "disabled"}>Mark all read</button></div></div>
      <section class="card stack">
        <div class="tabs" role="tablist">${[["all", "All"], ["action", "Needs action"], ["updates", "Updates"]].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? "on" : ""}" data-tab="${k}">${l}<span class="count">${items.filter((n) => k === "all" || (k === "action" ? n.needs_action : !n.needs_action)).length}</span></button>`).join("")}</div>
        ${shown.length ? `<div class="files">${shown.map((n) => `<a class="file" style="text-decoration:none;color:inherit;${n.read ? "" : "border-color:#F4C663;background:#FFFBF0"}" href="${n.rfi_id ? `#/rfi/${esc(n.rfi_id)}` : esc(n.link || "#/dashboard")}" data-id="${esc(n.id)}">
          <span style="flex:1">${n.read ? "" : "<strong>"}${esc(n.text)}${n.read ? "" : "</strong>"}<br><span class="muted small">${esc(fmtTime(n.at))}${n.needs_action ? " · Needs your action" : ""}</span></span></a>`).join("")}</div>` : '<div class="empty">Nothing here.</div>'}
      </section></div>`;
    el.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => { tab = b.dataset.tab; draw(); }; });
    el.querySelector("#read-all").onclick = async () => { await api("/inbox/read", { method: "POST", body: {} }); items = items.map((n) => ({ ...n, read: true })); updateBell(0); draw(); };
    el.querySelectorAll("a[data-id]").forEach((a) => { a.addEventListener("click", () => { api("/inbox/read", { method: "POST", body: { id: a.dataset.id } }).catch(() => {}); }); });
  };
  draw();
}
