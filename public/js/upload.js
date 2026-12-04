import { api, esc, fmtDate, fmtTime, busy, tip, errorBox } from "./ui.js";
import { ctx } from "./app.js";

export async function uploadPage(el) {
  if (ctx.me.role !== "gc") { el.innerHTML = '<div class="page"><div class="alert blue">Only the GC uploads daily logs.</div></div>'; return; }
  let data = await api("/logs");
  let results = null;
  let error = "";
  const draw = () => {
    const r = data.range;
    el.innerHTML = `<div class="page narrow">
      <div class="page-head"><div><h1>Upload daily logs</h1><div class="sub">${r.days ? `${r.days} days on file, ${fmtDate(r.first, true)} to ${fmtDate(r.last, true)} · ${r.entries} entries` : "No daily logs yet"}</div></div></div>
      <section class="card stack">
        <div class="drop" id="drop"><strong>Drop daily log files here</strong><span class="muted small">Raken JSON exports, or the daily, work log and notes CSVs. Up to 4 MB each.</span>
          <label class="btn" style="cursor:pointer">Choose files<input type="file" id="files" class="hidden" multiple accept=".json,.csv"></label></div>
        <p class="small muted" style="margin:0">Upload in any order. Entries you've already uploaded aren't counted twice. ${tip("After you upload", "RFIfy connects new entries to open RFIs. If an RFI's evidence changes, you'll be asked to run its AI review again.")}</p>
      </section>
      ${error ? errorBox(error) : ""}
      ${results ? `<section class="card stack"><h2>Upload result</h2>${results.map((x) => x.ok
        ? `<div class="alert green"><div class="grow"><strong>${esc(x.file)}</strong> · ${x.counts.days_added} new day${x.counts.days_added === 1 ? "" : "s"}, ${x.counts.entries_added} new entr${x.counts.entries_added === 1 ? "y" : "ies"}, ${x.counts.entries_updated} updated, ${x.counts.entries_unchanged} already on file</div></div>`
        : `<div class="alert red"><div class="grow"><strong>${esc(x.file)} wasn't added.</strong><ul style="margin:6px 0 0;padding-left:18px">${x.problems.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div></div>`).join("")}</section>` : ""}
      <section class="card"><div class="card-head"><h2>Earlier uploads</h2></div>
        ${data.uploads.length ? `<table class="list"><thead><tr><th>File</th><th>Uploaded</th><th>By</th><th>New entries</th></tr></thead><tbody>${data.uploads.map((u) => `<tr><td>${esc(u.file)}</td><td>${esc(fmtTime(u.at))}</td><td>${esc(u.uploaded_by)}</td><td>${u.counts.entries_added}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No uploads yet.</div>'}
      </section></div>`;
    const input = el.querySelector("#files");
    const drop = el.querySelector("#drop");
    const send = async (files) => {
      if (!files.length) return;
      const form = new FormData();
      for (const f of files) form.append("file", f);
      const stop = busy(`Uploading ${files.length} file${files.length === 1 ? "" : "s"}…`);
      error = "";
      try {
        const res = await api("/logs", { method: "POST", form });
        results = res.results;
        data = await api("/logs");
      } catch (e) { error = e.message; } finally { stop(); draw(); }
    };
    input.onchange = () => send([...input.files]);
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); send([...e.dataTransfer.files]); };
  };
  draw();
}
