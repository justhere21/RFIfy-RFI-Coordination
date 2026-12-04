import { api, esc, query, toast, busy, tip, fmtDate, errorBox } from "./ui.js";
import { ctx, go } from "./app.js";

const STEPS = ["Title", "Problem", "Attachments", "Review"];
const KINDS = [
  ["Drawing_Page", "Drawing page", "Sheet numbers, such as P-101 / S-101. You can also attach the drawing."],
  ["Daily_Log_File", "Daily log day", "The day the daily log shows the problem."],
  ["Linked_Log_Refs", "Daily log entries", "Reference numbers of specific daily log entries, one per line."],
  ["Submittal_File", "Submittal", "The submittal number. You can also attach the file."],
  ["Inspection_File", "Inspection record", "The inspection record number. You can also attach the file."],
  ["Additional", "Other document", "Photos, markups or anything else that helps answer the question."]
];
const KIND_LABEL = Object.fromEntries(KINDS.map(([k, l]) => [k, l]));

export async function newRfiPage(el) {
  if (ctx.me.role !== "sub") { el.innerHTML = '<div class="page"><div class="alert blue">Only subcontractors create RFIs.</div></div>'; return; }
  const q = query();
  const st = { id: q.id || null, step: 0, f: { Title: "", Simple_Problem: "", Drawing_Page: "", Daily_Log_File: "", Linked_Log_Refs: [], Submittal_File: "", Inspection_File: "" }, files: [], kind: "Drawing_Page", note: "", saved: true, error: "" };
  if (st.id) {
    const d = await api(`/rfis/${encodeURIComponent(st.id)}`);
    if (d.rfi.Status !== "Draft") { location.hash = `#/rfi/${st.id}`; return; }
    for (const k of Object.keys(st.f)) st.f[k] = d.rfi[k] ?? st.f[k];
    st.files = d.attachments;
  }
  const ready = () => Boolean(st.f.Title.trim() && st.f.Simple_Problem.trim());

  async function ensureDraft() {
    if (st.id) return st.id;
    const r = await api("/rfis", { method: "POST", body: st.f });
    st.id = r.RFI_ID;
    history.replaceState(null, "", `#/new?id=${st.id}`);
    return st.id;
  }
  async function save(quiet = true) {
    if (!st.id && !st.f.Title && !st.f.Simple_Problem) return;
    await ensureDraft();
    await api(`/rfis/${encodeURIComponent(st.id)}`, { method: "PATCH", body: st.f });
    st.saved = true;
    if (!quiet) toast(`Draft ${st.id} saved.`);
  }

  const refsSummary = () => {
    const items = [];
    if (st.f.Drawing_Page) items.push(["Drawing page", esc(st.f.Drawing_Page), "Drawing_Page"]);
    if (st.f.Daily_Log_File) items.push(["Daily log day", fmtDate(st.f.Daily_Log_File, true), "Daily_Log_File"]);
    if (st.f.Linked_Log_Refs.length) items.push(["Daily log entries", `${st.f.Linked_Log_Refs.length} reference${st.f.Linked_Log_Refs.length === 1 ? "" : "s"}`, "Linked_Log_Refs"]);
    if (st.f.Submittal_File) items.push(["Submittal", esc(st.f.Submittal_File), "Submittal_File"]);
    if (st.f.Inspection_File) items.push(["Inspection record", esc(st.f.Inspection_File), "Inspection_File"]);
    return items;
  };

  function stepBody() {
    if (st.step === 0) return `
      <div class="drop" id="drop"><strong>Start from a document (optional)</strong><span class="muted small">Upload a PDF, Word or Excel file and we'll fill in the answers for you to check. Up to 4 MB.</span>
        <label class="btn secondary small" style="cursor:pointer">Choose a file<input type="file" id="prefill" accept=".pdf,.docx,.xlsx" class="hidden"></label></div>
      <label class="field">Subcontractor <span class="hint">Filled in from your account</span><input type="text" value="${esc(ctx.me.company)}" readonly></label>
      <label class="field">RFI title <span class="hint">Name the item and where it is, such as "Floor drain FD-2 over beam B-12"</span><input type="text" id="title" maxlength="160" value="${esc(st.f.Title)}"></label>`;
    if (st.step === 1) return `
      <label class="field">What's the problem? <span class="hint">Say what you found, where it is, what work it affects, and the question you need answered. Stick to what you saw on site.</span>
      <textarea id="problem" rows="9">${esc(st.f.Simple_Problem)}</textarea></label>`;
    if (st.step === 2) {
      const kind = KINDS.find((k) => k[0] === st.kind);
      const input = st.kind === "Daily_Log_File" ? `<input type="date" id="ref" value="${esc(st.f.Daily_Log_File)}">`
        : st.kind === "Linked_Log_Refs" ? `<textarea id="ref" rows="3">${esc(st.f.Linked_Log_Refs.join("\n"))}</textarea>`
        : st.kind === "Additional" ? `<input type="text" id="ref" placeholder="What is it? (optional)" value="${esc(st.note)}">`
        : `<input type="text" id="ref" value="${esc(st.f[st.kind])}">`;
      const fileOk = ["Drawing_Page", "Submittal_File", "Inspection_File", "Additional"].includes(st.kind);
      const refs = refsSummary();
      return `<p class="muted" style="margin:0">Optional. Add what helps the reviewer answer faster.</p>
        <div class="grid2">
          <label class="field"><span>What are you attaching? ${tip("Attachments", "Drawing pages, submittals and inspection records are reference numbers; attach the file too if you have it. Daily log entries link your RFI to what the logs recorded.")}</span>
          <select id="kind">${KINDS.map(([k, l]) => `<option value="${k}" ${k === st.kind ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="field">${esc(kind[1])} <span class="hint">${esc(kind[2])}</span>${input}</label>
        </div>
        <div class="row">${st.kind !== "Additional" ? '<button class="btn secondary" id="add-ref">Save reference</button>' : ""}${fileOk ? '<label class="btn secondary" style="cursor:pointer">Attach a file<input type="file" id="file" class="hidden" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg"></label><span class="muted small">PDF, Word, Excel or image, up to 4 MB</span>' : ""}</div>
        ${refs.length || st.files.length ? `<div class="files">${refs.map(([l, v, k]) => `<div class="file"><span><strong>${l}</strong> · ${v}</span><button class="link-btn small" style="margin-left:auto" data-clear="${k}">Remove</button></div>`).join("")}
          ${st.files.map((f) => `<div class="file"><span><strong>${esc(f.name)}</strong> <span class="kind">${esc(KIND_LABEL[f.kind] ?? "Document")}${f.description ? ` · ${esc(f.description)}` : ""}</span></span><button class="link-btn small" style="margin-left:auto" data-rmfile="${esc(f.id)}">Remove</button></div>`).join("")}</div>` : ""}`;
    }
    const refs = refsSummary();
    return `<dl class="refs">
      <dt>Subcontractor</dt><dd>${esc(ctx.me.company)}</dd>
      <dt>Title</dt><dd>${st.f.Title ? esc(st.f.Title) : '<span class="err">Missing</span>'}</dd>
      <dt>Problem</dt><dd style="white-space:pre-wrap">${st.f.Simple_Problem ? esc(st.f.Simple_Problem) : '<span class="err">Missing</span>'}</dd>
      <dt>References</dt><dd>${refs.length ? refs.map(([l, v]) => `${l}: ${v}`).join("<br>") : '<span class="muted">None</span>'}</dd>
      <dt>Files</dt><dd>${st.files.length ? st.files.map((f) => esc(f.name)).join("<br>") : '<span class="muted">None</span>'}</dd></dl>
      <div class="alert ${ready() ? "green" : "yellow"}"><div class="grow">${ready() ? "<strong>Ready to submit.</strong> When you submit, the GC is notified and the due date is set from the project's response period." : "<strong>Not ready yet.</strong> Add a title and describe the problem."}</div></div>`;
  }

  function draw() {
    const pct = Math.round(((st.step + 1) / STEPS.length) * 100);
    el.innerHTML = `<div class="page narrow">
      <a class="back" href="#/rfis?tab=drafts">← RFIs</a>
      <div class="page-head"><div><h1>${st.id ? `Draft ${esc(st.id)}` : "New RFI"}</h1><div class="sub">Step ${st.step + 1} of ${STEPS.length} · ${STEPS[st.step]}${ready() ? ' · <span class="ok">Ready to submit</span>' : ""}</div></div></div>
      <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Questionnaire progress"><div style="width:${pct}%"></div></div>
      <div class="steps">${STEPS.map((s, i) => `<button data-step="${i}" class="${i === st.step ? "on" : ""} ${(i === 0 && st.f.Title) || (i === 1 && st.f.Simple_Problem) ? "done" : ""}">${i + 1}. ${s}${i === 2 ? " (optional)" : ""}</button>`).join("")}</div>
      ${st.error ? errorBox(st.error) : ""}
      <section class="card stack">${stepBody()}</section>
      <div class="row">
        ${st.step > 0 ? '<button class="btn secondary" id="back">Back</button>' : ""}
        <button class="btn secondary" id="save">Save draft</button>
        ${st.id ? '<button class="link-btn small" id="delete">Delete draft</button>' : ""}
        <span style="margin-left:auto"></span>
        ${st.step < STEPS.length - 1 ? '<button class="btn" id="next">Next</button>' : `<button class="btn orange" id="submit" ${ready() ? "" : "disabled"}>Submit RFI</button>`}
      </div></div>`;
    bind();
  }

  function capture() {
    const v = (id) => el.querySelector(id)?.value;
    if (st.step === 0 && v("#title") !== undefined) st.f.Title = v("#title");
    if (st.step === 1 && v("#problem") !== undefined) st.f.Simple_Problem = v("#problem");
  }

  async function run(fn) {
    st.error = "";
    try { await fn(); } catch (error) { st.error = error.message; }
    draw();
  }

  function bind() {
    const $ = (s) => el.querySelector(s);
    el.querySelectorAll("[data-step]").forEach((b) => { b.onclick = () => run(async () => { capture(); await save(); st.step = Number(b.dataset.step); }); });
    if ($("#back")) $("#back").onclick = () => run(async () => { capture(); await save(); st.step--; });
    if ($("#next")) $("#next").onclick = () => run(async () => { capture(); await save(); st.step++; });
    $("#save").onclick = () => run(async () => { capture(); if (!st.f.Title && !st.f.Simple_Problem && !st.id) throw new Error("Add a title first."); await save(false); });
    if ($("#delete")) $("#delete").onclick = async () => {
      if (!confirm("Delete this draft? This can't be undone.")) return;
      await api(`/rfis/${encodeURIComponent(st.id)}`, { method: "DELETE" });
      toast("Draft deleted.");
      go("#/rfis?tab=drafts");
    };
    if ($("#submit")) $("#submit").onclick = async () => {
      capture();
      const done = busy("Submitting and running the AI review…");
      try {
        await save();
        await api(`/rfis/${encodeURIComponent(st.id)}/submit`, { method: "POST" });
        done();
        toast(`${st.id} was submitted. The GC has been notified.`);
        go(`#/rfi/${st.id}`);
      } catch (error) { done(); st.error = error.message; draw(); }
    };
    const prefill = $("#prefill");
    const doPrefill = (file) => run(async () => {
      capture();
      const done = busy(`Reading ${file.name}…`);
      try {
        await ensureDraft();
        const form = new FormData();
        form.append("file", file);
        const r = await api(`/rfis/${encodeURIComponent(st.id)}/prefill`, { method: "POST", form });
        const s = r.suggestions;
        if (s.title) st.f.Title = s.title;
        if (s.simple_problem) st.f.Simple_Problem = s.simple_problem;
        if (s.drawing_page && !st.f.Drawing_Page) st.f.Drawing_Page = s.drawing_page;
        if (s.submittal_file && !st.f.Submittal_File) st.f.Submittal_File = s.submittal_file;
        if (s.inspection_file && !st.f.Inspection_File) st.f.Inspection_File = s.inspection_file;
        if (/^\d{4}-\d{2}-\d{2}$/.test(s.daily_log_date ?? "") && !st.f.Daily_Log_File) st.f.Daily_Log_File = s.daily_log_date;
        st.files = r.detail.attachments;
        await save();
        toast(`We filled in the answers from ${file.name}. Check each step before you submit.`);
      } finally { done(); }
    });
    if (prefill) {
      prefill.onchange = () => prefill.files[0] && doPrefill(prefill.files[0]);
      const drop = $("#drop");
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
      drop.ondragleave = () => drop.classList.remove("over");
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); if (e.dataTransfer.files[0]) doPrefill(e.dataTransfer.files[0]); };
    }
    if ($("#kind")) $("#kind").onchange = () => { st.kind = $("#kind").value; draw(); };
    if ($("#add-ref")) $("#add-ref").onclick = () => run(async () => {
      const val = $("#ref").value;
      if (st.kind === "Linked_Log_Refs") st.f.Linked_Log_Refs = [...new Set(val.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
      else st.f[st.kind] = val.trim();
      await save();
      toast("Reference saved.");
    });
    if ($("#file")) $("#file").onchange = () => run(async () => {
      const file = $("#file").files[0];
      if (!file) return;
      if (st.kind === "Additional") st.note = $("#ref").value;
      await ensureDraft();
      await save();
      const form = new FormData();
      form.append("file", file);
      form.append("kind", st.kind);
      form.append("description", st.kind === "Additional" ? st.note : "");
      const d = await api(`/rfis/${encodeURIComponent(st.id)}/files`, { method: "POST", form });
      st.files = d.attachments;
      if (st.kind !== "Additional" && !st.f[st.kind]) st.f[st.kind] = d.rfi[st.kind] ?? "";
      st.note = "";
      toast(`${file.name} attached.`);
    });
    el.querySelectorAll("[data-clear]").forEach((b) => { b.onclick = () => run(async () => { const k = b.dataset.clear; st.f[k] = k === "Linked_Log_Refs" ? [] : ""; await save(); }); });
    el.querySelectorAll("[data-rmfile]").forEach((b) => { b.onclick = () => run(async () => { const d = await api(`/rfis/${encodeURIComponent(st.id)}/files/${b.dataset.rmfile}`, { method: "DELETE" }); st.files = d.attachments; }); });
  }
  draw();
}
