export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export async function api(path, { method = "GET", body, form } = {}) {
  const opts = { method, headers: {} };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers["Content-Type"] = "application/json"; }
  const res = await fetch(`/api${path}`, opts);
  const type = res.headers.get("content-type") ?? "";
  const data = type.includes("json") ? await res.json().catch(() => ({})) : await res.text();
  if (!type.includes("json") && !res.ok) throw new Error(`The server didn't respond correctly (${res.status}). Check the deployment logs in Vercel.`);
  if (res.status === 401 && !path.startsWith("/login")) {
    if (!location.hash.startsWith("#/signin")) location.hash = "#/signin";
    throw new Error(data?.error ?? "Please sign in.");
  }
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong.");
  return data;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(d, withYear = false) {
  if (!d) return "—";
  const [y, m, day] = String(d).slice(0, 10).split("-").map(Number);
  return `${MONTHS[m - 1]} ${day}${withYear ? `, ${y}` : ""}`;
}
export function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}
export const money = (n) => (n === null || n === undefined || n === "" ? "—" : `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const SEV = { H: "HIGH", M: "MEDIUM", L: "LOW" };
export const sevText = (s) => `<span class="sev">${SEV[s] ?? "—"}</span>`;
export const statusBadge = (s) => `<span class="badge st-${esc(String(s).replace(/\s+/g, "-"))}">${esc(s)}</span>`;
export const triBadge = (s) => `<span class="tri tri-${esc(String(s).replace(/\s+/g, "-"))}">${esc(s)}</span>`;
export const tip = (label, text) => `<span class="tip"><button type="button" class="tip-btn" aria-label="Help: ${esc(label)}">?</button><span class="pop" role="tooltip">${esc(text)}</span></span>`;
export const roleName = { gc: "General Contractor", sub: "Subcontractor", design: "Design" };
export const roleShort = { gc: "GC", sub: "Subcontractor", design: "Design" };

export function daysFrom(today, d) {
  if (!d || !today) return null;
  return Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5);
}
export function dueText(today, due, open = true) {
  if (!due) return "—";
  if (!open) return fmtDate(due);
  const n = daysFrom(today, due);
  if (n < 0) return `<span class="over">${fmtDate(due)} · ${-n} day${n === -1 ? "" : "s"} overdue</span>`;
  if (n === 0) return `${fmtDate(due)} · due today`;
  return `${fmtDate(due)} · ${n} day${n === 1 ? "" : "s"} left`;
}

let toastTimer;
export function toast(text) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.append(el); }
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3500);
}

export function busy(text) {
  const el = document.createElement("div");
  el.className = "overlay";
  el.innerHTML = `<div class="box"><span class="spinner dark"></span>${esc(text)}</div>`;
  document.body.append(el);
  return () => el.remove();
}

export const ICON = {
  bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path></svg>',
  menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"></path></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg>'
};

export function errorBox(message) {
  return `<div class="alert red" role="alert">${ICON.warn}<div class="grow">${esc(message)}</div></div>`;
}

export function query() {
  const q = location.hash.split("?")[1] ?? "";
  return Object.fromEntries(new URLSearchParams(q));
}
