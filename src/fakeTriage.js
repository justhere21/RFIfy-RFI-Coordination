/**
 * fakeTriage.js
 * OFFLINE STAND-IN, NOT AI. Used only when RFI_FAKE_AI=1, so the app can be
 * demonstrated and tested without a Gemini key. It applies a few fixed text
 * rules and returns output in the same shape as the model. Its results are
 * labeled "Offline stand-in" everywhere and should never be used to judge
 * the AI.
 */
import { renderPrompt } from "./triage.js";
import { parseCurrencyToCents } from "./rfiMetrics.js";

const cents = (v) => { try { return parseCurrencyToCents(v ?? "0", "x"); } catch { return 0; } };

export async function fakeTriageRfi(rfi, context = {}) {
  const prompt = renderPrompt(rfi, context);
  const text = `${rfi.Title} ${rfi.Simple_Problem}`.toLowerCase();
  const entries = context.evidence?.entries ?? [];
  const routing = context.routing ?? [];
  const submitter = routing.find((o) => o.kind.startsWith("submitter"))?.name;
  const reviewer = routing.find((o) => o.name.toLowerCase() === String(rfi.Assigned_Reviewer ?? "").toLowerCase())?.name
    ?? routing.find((o) => o.kind === "reviewer")?.name ?? submitter;
  const flags = [];
  const flag = (conflict_type, severity, details, refs = []) => flags.push({ conflict_type, severity, details, evidence_refs: refs });

  // Labor: a claimed crew size compared with the same company's work logs on the RFI's log day.
  const claimed = /(\d+)[- ]person|(\d+)[- ](?:workers|plumbers|laborers)/.exec(text);
  if (claimed) {
    const n = Number(claimed[1] ?? claimed[2]);
    const day = (/(\d{4}-\d{2}-\d{2})/.exec(rfi.Daily_Log_File ?? "") ?? [])[1];
    const lines = entries.filter((e) => e.type === "work_log" && e.date === day && e.company === context.company);
    const logged = lines.reduce((s, e) => s + (e.workers ?? 0), 0);
    if (lines.length && logged !== n) flag("Labor Discrepancy", "H", `The RFI claims ${n} workers; the ${day} log records ${logged}.`, lines.map((e) => e.reference_number));
  }
  // Dates and status that the logs contradict.
  const dated = entries.find((e) => /discovered on (\d+\/\d+\/\d{4})/i.test(e.description));
  if (dated && /first time/.test(text)) flag("Schedule Mismatch", "M", `The RFI says this is the first time it was found; the log says it was discovered on ${/discovered on (\S+)/i.exec(dated.description)[1]}.`, [dated.reference_number]);
  const moved = entries.find((e) => /\bmoved\b/i.test(e.description));
  if (moved && /not been moved|still in the wrong/.test(text)) flag("Schedule Mismatch", "M", `The RFI says it has not been moved; the ${moved.date} log says it was moved.`, [moved.reference_number]);
  if (!flags.some((f) => f.conflict_type === "Schedule Mismatch") && (rfi.Schedule_Delay_Days > 0 || /stood down|on hold|cannot be set|delay/.test(text))) {
    flag("Schedule Mismatch", "M", "The RFI describes a delay or work held up.");
  }
  if (/wrong location|instead|propose|different from the drawings|damaged by|replacing it/.test(text)) flag("Scope Variance", "M", "The RFI describes work that differs from the documents.");
  if (rfi.Schedule_Delay_Days > 0 || cents(rfi.Direct_Fix_Cost) > 0) flag("Cost Impact", "M", "The RFI claims a delay or fix cost.");

  const unclear = /which option|the joint/.test(text) && text.length < 220;
  const result = {
    rfi_id: rfi.RFI_ID,
    current_assignee: unclear ? submitter : reviewer,
    approval_status: unclear ? "Pending Review" : flags.length ? "Conflict Flagged" : "Approved",
    flagged_conflicts: unclear ? [] : flags,
    recommended_action: unclear
      ? `Ask ${submitter} to say which item and which options they mean before the question is answered.`
      : flags.length ? `Resolve the flagged items, then route to ${reviewer}.` : `Route to ${reviewer} as written.`
  };
  return { prompt, raw: JSON.stringify(result), result, model: "Offline stand-in (not AI)" };
}
