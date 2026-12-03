import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { readFileSync } from "node:fs";
import { assertValidOutput, demo2OutputSchema, isDemo2Rfi, outputSchema, TEAM_TEXT_ONLY_PROFILE } from "./validate.js";
import { checkRfiMetrics } from "./rfiMetrics.js";

export const promptTemplate = readFileSync(
  new URL("../../prompts/legacy_triage_prompt.txt", import.meta.url),
  "utf8"
);
const DEFAULT_MODEL = "gemini-flash-latest";
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 60_000);
const MAX_ATTEMPTS = 3;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

let ai;
function client() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set. Copy '.env .example' to .env and add your key.");
  }
  ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return ai;
}

function formatDailyReport(report) {
  return [
    `- Report ID: ${report.report_id}`,
    `  Date: ${report.report_date}`,
    `  Reported By: ${report.reported_by}`,
    `  Location: ${report.location}`,
    report.labor_count == null ? null : `  Labor Count: ${report.labor_count}`,
    `  Work Description: ${report.work_description}`
  ]
    .filter(Boolean)
    .join("\n");
}

const field = (label, value) =>
  value === undefined || value === null || value === "" ? null : `${label}: ${value}`;

export function renderPrompt(rfi, dailyReports = [], { inputProfile, clarifications = [] } = {}) {
  const totalDelayCost = checkRfiMetrics(rfi).total_delay_cost;
  const inputFields = isDemo2Rfi(rfi) ? [
    `Title: ${rfi.title}`,
    `Project: ${rfi.project_id ?? "Not supplied"}`,
    `Submitted By: ${rfi.submitted_by ?? "Not supplied"}`,
    `Date Submitted: ${rfi.date_submitted ?? "Not supplied"}`,
    field("Spec Section", rfi.spec_section),
    `Description: ${rfi.description}`
  ] : [
    `Title: ${rfi.Title}`,
    `Subcontractor: ${rfi.Subcontractor ?? "Not supplied"}`,
    field("Assigned Reviewer", rfi.Assigned_Reviewer),
    `Date Sent: ${rfi.Date_Sent ?? "Not supplied"}`,
    field("Drawing Page", rfi.Drawing_Page),
    field("Submittal", rfi.Submittal_File),
    field("Inspection Record", rfi.Inspection_File),
    field("Daily Log File", rfi.Daily_Log_File),
    field("Schedule Delay (days)", rfi.Schedule_Delay_Days),
    field("Daily Overhead Cost", rfi.Daily_Overhead_Cost),
    field("Direct Fix Cost", rfi.Direct_Fix_Cost),
    field("Total Delay Cost (calculated)", totalDelayCost ?? rfi.Total_Delay_Cost),
    `Problem: ${rfi.Simple_Problem}`
  ];
  const rfiText = [
    ...inputFields,
    "",
    "Linked Daily Field Reports:",
    dailyReports.length
      ? dailyReports.map(formatDailyReport).join("\n")
      : "None supplied.",
    ...(clarifications.length
      ? ["", "Clarification replies from the subcontractor (newest last):",
         ...clarifications.map((reply) => `- ${reply.at?.slice(0, 10) ?? ""} ${reply.text}`)]
      : [])
  ]
    .filter((line) => line !== null)
    .join("\n");

  // Function replacers, so "$$" or "$'" in RFI text is inserted literally.
  const rendered = promptTemplate
    .replaceAll("{{item_id}}", () => rfi.RFI_ID ?? rfi.rfi_id)
    .replaceAll("{{rfi_text}}", () => rfiText);
  return inputProfile === TEAM_TEXT_ONLY_PROFILE
    ? rendered + "\n\nText-only evaluation context: Submission metadata and daily logs were not supplied unless explicitly shown above. Assess only the supplied RFI wording. Do not invent dates, daily logs, labor counts, actual delays, or human approval. Absence of logs is not evidence that no conflict exists. State material missing context in recommended_action; this run cannot verify RFI–log conflicts or elapsed time.\n"
    : rendered;
}

/** Calls Gemini with a timeout, retrying rate limits, server errors and timeouts. */
async function generate(prompt, model, schema) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await client().models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          abortSignal: AbortSignal.timeout(TIMEOUT_MS)
        }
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

export async function triageRfi(rfi, dailyReports = [], options = {}) {
  const prompt = renderPrompt(rfi, dailyReports, options);
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  let raw = null;
  try {
    const legacy = isDemo2Rfi(rfi);
    const response = await generate(prompt, model, legacy ? demo2OutputSchema : outputSchema);
    raw = response.text ?? null;
    if (typeof raw !== "string" || !raw.trim()) {
      const reason = response.promptFeedback?.blockReason ?? response.candidates?.[0]?.finishReason ?? "no text returned";
      throw new Error(`Gemini returned no output (${reason})`);
    }
    let result;
    try {
      result = JSON.parse(raw);
    } catch {
      throw new Error("Gemini's output is not valid JSON");
    }
    assertValidOutput(result, rfi.RFI_ID ?? rfi.rfi_id, legacy);
    return { prompt, raw, result, model: response.modelVersion ?? model };
  } catch (error) {
    // Keep what was sent and received so the error record can be debugged.
    error.prompt = prompt;
    error.raw = raw;
    throw error;
  }
}
