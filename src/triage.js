import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import fs from "node:fs";
import { PROMPT_FILE } from "./config.js";
import { assertValidOutput, outputSchemaFor } from "./validate.js";
import { checkRfiMetrics } from "./rfiMetrics.js";

export const promptTemplate = () => fs.readFileSync(PROMPT_FILE, "utf8");
const DEFAULT_MODEL = "gemini-flash-latest";
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 60_000);
const MAX_ATTEMPTS = 3;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
/**
 * Fixed sampling settings so repeated runs vary as little as possible.
 * Temperature 0 by default; GEMINI_SEED adds a fixed seed. Gemini still does
 * not guarantee identical output, so evaluation runs record these settings and
 * `runEvaluation.js --repeat N` measures how much results vary.
 */
export const GENERATION_SETTINGS = {
  temperature: Number(process.env.GEMINI_TEMPERATURE ?? 0),
  ...(process.env.GEMINI_SEED ? { seed: Number(process.env.GEMINI_SEED) } : {})
};

let ai;
function client() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set. Copy '.env.example' to .env and add your key, or set RFI_FAKE_AI=1 for the offline stand-in.");
  }
  ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return ai;
}
const field = (label, value) => (value === undefined || value === null || value === "" ? null : `${label}: ${value}`);
const n = (v, word) => (v === undefined || v === null ? null : `${v} ${word}${v === 1 ? "" : "s"}`);

function formatEntry(e) {
  const crew = e.type === "work_log" ? [n(e.workers, "worker"), e.hours_each != null ? `${e.hours_each} h each` : null, e.total_hours != null ? `${e.total_hours} h total` : null].filter(Boolean).join(", ") : "";
  return [
    `- Ref ${e.reference_number} | ${e.date} | ${e.type === "work_log" ? "Work log" : "Note"}${e.type === "work_log" ? ` | ${e.work_log}${e.company && e.company !== e.work_log ? ` (${e.company})` : ""}` : ""}${crew ? ` | ${crew}` : ""}`,
    `  ${e.description || "(no text)"}`
  ].join("\n");
}

function formatDay(d) {
  const parts = [d.day_of_week, d.temp_low_f != null ? `${d.temp_low_f}-${d.temp_high_f}°F` : null, d.precip_since_midnight_in != null ? `precip ${d.precip_since_midnight_in} in` : null,
    d.weather_delay ? `weather delay: ${d.weather_delay}` : null, `${n(d.totals.workers, "worker")}, ${d.totals.hours} h on site in total`].filter(Boolean);
  return `- ${d.date}: ${parts.join(" · ")}`;
}

/**
 * Builds the prompt. `context` carries the matched evidence, the design
 * reviewers from the directory, clarifications, GC material and who uploaded
 * the logs.
 */
export function renderPrompt(rfi, context = {}) {
  const { company, evidence, reviewers = [], clarifications = [], materials = [], logUploaders = [], designThread = [], designNote = null, edits = [] } = context;
  const totalDelayCost = checkRfiMetrics(rfi).total_delay_cost;
  const entries = evidence?.entries ?? [];
  const selfUploaded = logUploaders.filter((u) => u.role === "sub" && u.company === company);
  const lines = [
    `Title: ${rfi.Title}`,
    `Submitting company: ${company ?? rfi.Subcontractor ?? "Not supplied"}`,
    field("Assigned Reviewer", rfi.Assigned_Reviewer),
    `Date Sent: ${rfi.Date_Sent ?? "Not supplied"}`,
    field("Drawing Page", rfi.Drawing_Page),
    field("Submittal", rfi.Submittal_File),
    field("Inspection Record", rfi.Inspection_File),
    field("Daily Log Day", rfi.Daily_Log_File),
    field("Schedule Delay (days)", rfi.Schedule_Delay_Days),
    field("Daily Overhead Cost", rfi.Daily_Overhead_Cost),
    field("Direct Fix Cost", rfi.Direct_Fix_Cost),
    totalDelayCost ? field("Total Delay Cost (calculated)", totalDelayCost) : field("Total Delay Cost (as uploaded; could not be checked)", rfi.Total_Delay_Cost),
    `Problem: ${rfi.Simple_Problem}`,
    "",
    "Design reviewers (choose suggested_reviewer from these exact names):",
    ...reviewers.map((o) => `- ${o.name} — ${o.role}`),
    "",
    "Linked daily log evidence:",
    ...(entries.length ? entries.map(formatEntry) : ["None linked. Absence of logs is not evidence that no conflict exists."]),
    ...(evidence?.days?.length ? ["", "Day summaries:", ...evidence.days.map(formatDay)] : []),
    ...(entries.length ? ["", `Logs uploaded by: ${[...new Map(logUploaders.map((u) => [u.id, `${u.name}${u.company ? ` (${u.company})` : " (GC)"}`])).values()].join(", ") || "unknown"}.`] : []),
    ...(selfUploaded.length ? ["Note: some of these logs were uploaded by the submitting company itself."] : []),
    ...(clarifications.length ? ["", "Clarification replies from the submitter (newest last):", ...clarifications.map((c) => `- ${c.at?.slice(0, 10) ?? ""} ${c.by?.name ?? ""}: ${c.text}`)] : []),
    ...(materials.length ? ["", "Material added by the reviewer:", ...materials.map((m) => `- ${m.name}${m.note ? `: ${m.note}` : ""}`)] : []),
    ...(designThread.length ? ["", "Design reviewer's questions and the answers (newest last):", ...designThread.map((m) => `- ${m.at?.slice(0, 10) ?? ""} ${m.kind === "question" ? "Question from" : "Reply from"} ${m.by?.name ?? ""} (${m.by?.company ?? ""}): ${m.text}`)] : []),
    ...(designNote && designNote.type !== "recalled" ? ["", `${designNote.company} ${designNote.type === "invalid" ? "marked this RFI invalid" : "requested a revision"}: ${designNote.message}`] : []),
    ...(edits.length ? ["", "Fields edited by the GC since upload (the RFI above shows the current values):", ...edits.map((e) => `- ${e.label}${e.field === "Simple_Problem" ? " rewritten" : `: ${e.from ?? "—"} → ${e.to}`}`)] : [])
  ].filter((line) => line !== null);

  // Function replacers, so "$$" or "$'" in RFI text is inserted literally.
  return promptTemplate()
    .replaceAll("{{item_id}}", () => rfi.RFI_ID)
    .replaceAll("{{rfi_text}}", () => lines.join("\n"));
}

/** Calls Gemini with a timeout, retrying rate limits, server errors and timeouts. */
async function generate(prompt, model, schema) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await client().models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json", responseJsonSchema: schema, ...GENERATION_SETTINGS, abortSignal: AbortSignal.timeout(TIMEOUT_MS) }
      });
    } catch (error) {
      const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
      const retryable = timedOut || RETRYABLE_STATUS.has(error?.status);
      if (!retryable || attempt >= MAX_ATTEMPTS) {
        throw timedOut ? new Error(`Gemini did not answer within ${TIMEOUT_MS / 1000} seconds (tried ${attempt} times)`) : error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** (attempt - 1)));
    }
  }
}
export async function triageRfi(rfi, context = {}) {
  const prompt = renderPrompt(rfi, context);
  const names = (context.reviewers ?? []).map((o) => o.name);
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  let raw = null;
  try {
    const response = await generate(prompt, model, outputSchemaFor(names));
    raw = response.text ?? null;
    if (typeof raw !== "string" || !raw.trim()) {
      const reason = response.promptFeedback?.blockReason ?? response.candidates?.[0]?.finishReason ?? "no text returned";
      throw new Error(`Gemini returned no output (${reason})`);
    }
    let result;
    try { result = JSON.parse(raw); } catch { throw new Error("Gemini's output is not valid JSON"); }
    assertValidOutput(result, rfi.RFI_ID, names);
    return { prompt, raw, result, model: response.modelVersion ?? model };
  } catch (error) {
    error.prompt = prompt;
    error.raw = raw;
    throw error;
  }
}
