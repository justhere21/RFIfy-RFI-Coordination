import fs from "node:fs";
import path from "node:path";
import { validate } from "./schema.js";
import { toCsv } from "./csv.js";
import { refKey } from "./logs.js";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const TRIAGE_PROMPT = read("prompts/triage_prompt.txt");
const PREFILL_PROMPT = read("prompts/prefill_prompt.txt");
export const inputSchema = JSON.parse(read("schemas/triage_input_schema.json"));
export const outputSchema = JSON.parse(read("schemas/triage_output_schema.json"));


export const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const FAKE = process.env.RFI_FAKE_AI === "1";
const TIMEOUT_MS = 90000;
const NS = "Not supplied";

export const aiConfigured = () => FAKE || Boolean(process.env.GEMINI_API_KEY);

export function buildTriageInput(rfi, { evidence, uploadedBy, clarifications, materials, directory }) {
  const opt = (v) => (v === undefined || v === null || v === "" ? NS : String(v));
  const input = {
    item_id: rfi.RFI_ID,
    rfi: {
      RFI_ID: rfi.RFI_ID,
      Title: rfi.Title,
      Subcontractor: rfi.Subcontractor,
      Submitted_By: opt(rfi.Submitted_By),
      Assigned_Reviewer: opt(rfi.Assigned_Reviewer),
      Date_Sent: rfi.Date_Sent,
      Due_Date: rfi.Due_Date,
      Drawing_Page: opt(rfi.Drawing_Page),
      Daily_Log_File: opt(rfi.Daily_Log_File),
      Linked_Log_Refs: [...new Set((rfi.Linked_Log_Refs ?? []).filter(Boolean))],
      Submittal_File: opt(rfi.Submittal_File),
      Inspection_File: opt(rfi.Inspection_File),
      Simple_Problem: rfi.Simple_Problem
    },
    log_evidence: {
      uploaded_by: uploadedBy || NS,
      entries: evidence.entries.map((e) => {
        const o = { reference_number: e.reference_number, date: e.date, kind: e.kind, text: e.text || "" };
        if (e.company_or_crew) o.company_or_crew = e.company_or_crew;
        if (Number.isInteger(e.workers)) o.workers = e.workers;
        if (Number.isFinite(e.hours_each)) o.hours_each = e.hours_each;
        if (Number.isFinite(e.total_hours)) o.total_hours = e.total_hours;
        if (e.issue_flag) o.issue_flag = e.issue_flag;
        return o;
      }),
      day_summaries: evidence.days.map((d) => {
        const o = { date: d.date, weather_delay: Boolean(d.weather_delay), work_log_entries: d.work_log_entries ?? 0 };
        if (d.weather_summary) o.weather_summary = d.weather_summary;
        if (Number.isFinite(d.manpower_workers)) o.manpower_workers = Math.round(d.manpower_workers);
        if (Number.isFinite(d.manpower_hours)) o.manpower_hours = d.manpower_hours;
        return o;
      })
    },
    clarifications: clarifications.map((c) => ({ date: c.date, from: c.from, text: c.text })).filter((c) => c.text),
    reviewer_material: materials.filter(Boolean),
    directory
  };
  const problems = validate(inputSchema, input);
  if (problems.length) throw new Error(`The AI review input is incomplete: ${problems.slice(0, 5).join("; ")}`);
  return input;
}

function rfiText(input) {
  const r = input.rfi;
  const ev = input.log_evidence;
  const lines = [
    `RFI ID: ${r.RFI_ID}`,
    `Title: ${r.Title}`,
    `Submitting company: ${r.Subcontractor}`,
    `Submitted by (username): ${r.Submitted_By}`,
    `Assigned Reviewer: ${r.Assigned_Reviewer}`,
    `Date Sent: ${r.Date_Sent}`,
    `Due Date: ${r.Due_Date}`,
    `Drawing Page: ${r.Drawing_Page}`,
    `Daily Log File: ${r.Daily_Log_File}`,
    `Linked Log Refs: ${r.Linked_Log_Refs.length ? r.Linked_Log_Refs.join(", ") : NS}`,
    `Submittal: ${r.Submittal_File}`,
    `Inspection Record: ${r.Inspection_File}`,
    `Problem: ${r.Simple_Problem}`,
    "",
    `Linked daily log evidence (uploaded by ${ev.uploaded_by}; only entries dated on or before ${r.Date_Sent}):`
  ];
  if (!ev.entries.length) lines.push("None linked. Absence of log entries is not evidence that no conflict exists.");
  for (const e of ev.entries) {
    const crew = e.kind === "work_log" ? [e.company_or_crew, e.workers != null ? `${e.workers} workers` : null, e.hours_each != null ? `${e.hours_each} h each` : null, e.total_hours != null ? `${e.total_hours} h total` : null].filter(Boolean).join(", ") : "";
    lines.push(`- Ref ${e.reference_number} | ${e.date} | ${e.kind === "work_log" ? "Work log" : "Note"}${crew ? ` | ${crew}` : ""}${e.issue_flag ? ` | flag: ${e.issue_flag}` : ""}`);
    lines.push(`  ${e.text || "(no text)"}`);
  }
  if (ev.day_summaries.length) {
    lines.push("", "Day summaries:");
    for (const d of ev.day_summaries) lines.push(`- ${d.date}: weather delay ${d.weather_delay ? "Yes" : "No"}${d.weather_summary ? `, ${d.weather_summary}` : ""}, ${d.manpower_workers ?? 0} workers, ${d.manpower_hours ?? 0} h on site, ${d.work_log_entries ?? 0} work log entries`);
  }
  if (input.clarifications.length) {
    lines.push("", "Clarification replies from the submitter (newest last):");
    for (const c of input.clarifications) lines.push(`- ${c.date}${c.from ? ` ${c.from}` : ""}: ${c.text}`);
  }
  if (input.reviewer_material.length) {
    lines.push("", "Material added by the reviewer (descriptions only):");
    for (const m of input.reviewer_material) lines.push(`- ${m}`);
  }
  return lines.join("\n");
}

export function renderPrompt(input) {
  const dir = toCsv(["username", "full_name", "company", "role", "email"], input.directory).trim();
  return TRIAGE_PROMPT
    .replaceAll("{{item_id}}", () => input.item_id)
    .replaceAll("{{rfi_text}}", () => rfiText(input))
    .replaceAll("{{directory}}", () => dir);
}

function forModel(schema) {
  const copy = structuredClone(schema);
  const walk = (s) => {
    if (!s || typeof s !== "object") return;
    delete s.$schema; delete s.title; delete s.format;
    for (const v of Object.values(s.properties ?? {})) walk(v);
    if (s.items) walk(s.items);
  };
  walk(copy);
  return copy;
}

let client;
async function generate(prompt, schema) {
  if (!process.env.GEMINI_API_KEY) throw new Error("The AI isn't connected. Add GEMINI_API_KEY in the project settings.");
  const { GoogleGenAI } = await import("@google/genai");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await client.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: { responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0, abortSignal: AbortSignal.timeout(TIMEOUT_MS) }
      });
      const text = res.text;
      if (!text || !text.trim()) throw new Error("The AI returned no answer.");
      try { return { data: JSON.parse(text), model: res.modelVersion || MODEL }; } catch { throw new Error("The AI's answer was not valid JSON."); }
    } catch (error) {
      const retry = [429, 500, 502, 503, 504].includes(error?.status) || error?.name === "TimeoutError";
      if (!retry || attempt >= 3) throw error;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

function fakeTriage(input) {
  const r = input.rfi;
  const text = r.Simple_Problem.toLowerCase();
  const sub = input.directory.find((p) => p.company === r.Subcontractor && p.role === "Sub");
  const design = input.directory.find((p) => p.company === r.Assigned_Reviewer) ?? input.directory.find((p) => p.role === "Design");
  const flags = [];
  const refs = input.log_evidence.entries.map((e) => e.reference_number);
  const crewClaim = /(\d+)[- ]person|(\d+)\s+(workers|crew)/.exec(text);
  if (crewClaim && refs.length) flags.push({ conflict_type: "Labor Discrepancy", severity: "M", details: `The RFI describes a ${crewClaim[1] || crewClaim[2]}-person crew; the linked logs record different crew sizes. Confirm the crew size with ${r.Subcontractor}.`, evidence_refs: refs.slice(0, 2) });
  if (/delay|stopped|idle|stood|held/.test(text)) flags.push({ conflict_type: "Schedule Mismatch", severity: "M", details: `The RFI claims work was held up; check the claim against the linked logs before accepting any delay.`, evidence_refs: refs.slice(-1) });
  if (/relocat|reroute|rework|core|cost/.test(text)) flags.push({ conflict_type: "Cost Impact", severity: "L", details: "Relocating or rerouting work adds cost. Hold the cost until the fix is confirmed.", evidence_refs: [] });
  const clarify = flags.some((f) => f.conflict_type !== "Cost Impact") && !input.clarifications.length;
  const who = clarify ? sub ?? design : design ?? sub;
  const days = input.log_evidence.entries.map((e) => e.date).sort();
  return {
    rfi_id: r.RFI_ID,
    current_assignee: who.username,
    approval_status: flags.length ? "Conflict Flagged" : "Approved",
    flagged_conflicts: flags,
    delay_assessment: {
      work_held_up: /delay|stopped|idle|held/.test(text) ? "Yes" : "Unclear",
      ...(days.length && /delay|stopped|idle|held/.test(text) ? { suggested_delay_start_date: days.at(-1) } : {}),
      ...(/relocat|reroute/.test(text) ? { suggested_direct_fix_cost: 1850 } : {}),
      confidence: "M",
      basis: "Estimated from the RFI text and the linked daily log entries.",
      evidence_refs: refs.slice(-1)
    },
    recommended_action: clarify ? `${who.full_name} (${who.company}) should confirm the facts the logs contradict before design answers.` : `Route to ${who.full_name} (${who.company}) to answer the question.`
  };
}

export async function runTriage(input) {
  const prompt = renderPrompt(input);
  const usernames = input.directory.map((p) => p.username);
  let data, model;
  if (FAKE) { data = fakeTriage(input); model = "offline-stand-in"; }
  else {
    const schema = forModel(outputSchema);
    schema.properties.current_assignee.enum = usernames;
    ({ data, model } = await generate(prompt, schema));
  }
  const problems = validate(outputSchema, data);
  if (problems.length) throw new Error(`The AI's answer didn't match the expected format: ${problems.slice(0, 5).join("; ")}`);
  if (data.rfi_id !== input.item_id) throw new Error(`The AI answered for ${data.rfi_id} instead of ${input.item_id}.`);
  if (!usernames.includes(data.current_assignee)) throw new Error(`The AI suggested "${data.current_assignee}", who isn't in the project directory.`);
  const known = new Set(input.log_evidence.entries.map((e) => refKey(e.reference_number)));
  const keep = (refs) => (refs ?? []).filter((x) => known.has(refKey(x)));
  data.flagged_conflicts = data.flagged_conflicts.map((f) => ({ ...f, evidence_refs: keep(f.evidence_refs) }));
  data.delay_assessment.evidence_refs = keep(data.delay_assessment.evidence_refs);
  return { output: data, model, prompt };
}

export async function runPrefill(fileName, text, pdf = null) {
  const clipped = text.slice(0, 20000);
  if (!clipped && (FAKE || !process.env.GEMINI_API_KEY)) throw new Error("We couldn't find any text in this file. If it's a scan, type the answers instead.");
  if (FAKE || !process.env.GEMINI_API_KEY) {
    const lines = clipped.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const sheet = /\b[A-Z]{1,2}-\d{3}\b/.exec(clipped)?.[0] ?? "";
    return { title: (lines[0] ?? "").slice(0, 80), simple_problem: lines.slice(1).join(" ").slice(0, 900), drawing_page: sheet, submittal_file: "", inspection_file: "", daily_log_date: (/\d{4}-\d{2}-\d{2}/.exec(clipped) ?? [""])[0] };
  }
  const schema = {
    type: "object",
    required: ["title", "simple_problem", "drawing_page", "submittal_file", "inspection_file", "daily_log_date"],
    properties: Object.fromEntries(["title", "simple_problem", "drawing_page", "submittal_file", "inspection_file", "daily_log_date"].map((k) => [k, { type: "string" }]))
  };
  const prompt = PREFILL_PROMPT.replaceAll("{{file_name}}", () => fileName).replaceAll("{{document_text}}", () => clipped || "The document is attached as a PDF.");
  const contents = !clipped && pdf ? [{ role: "user", parts: [{ inlineData: { mimeType: "application/pdf", data: pdf.toString("base64") } }, { text: prompt }] }] : prompt;
  const { data } = await generate(contents, schema);
  return data;
}
