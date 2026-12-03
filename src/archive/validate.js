import Ajv from "ajv";
import addFormats from "ajv-formats";
import { readFileSync } from "node:fs";
import { checkRfiMetrics } from "./rfiMetrics.js";

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

/** Folder holding the four schema files, relative to this file (src/). Keep the trailing slash. */
export const SCHEMAS_DIR = new URL("../demo3/schemas/", import.meta.url);

const loadSchema = (name) =>
  JSON.parse(readFileSync(new URL(name, SCHEMAS_DIR), "utf8"));

const rfiSchema = loadSchema("rfi_schema.json");
const textOnlyRfiSchema = loadSchema("rfi_text_only_schema.json");
const dailyReportSchema = loadSchema("daily_report_schema.json");
/** The model output schema. triage.js sends this same object to Gemini. */
export const outputSchema = loadSchema("triage_output_schema.json");

export const validateRfiSchema = ajv.compile(rfiSchema);
const validateTextOnlyRfiSchema = ajv.compile(textOnlyRfiSchema);
export const TEAM_TEXT_ONLY_PROFILE = "team-tc-text-only-v1";
export const validateDailyReportSchema = ajv.compile(dailyReportSchema);
export const validateOutput = ajv.compile(outputSchema);

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function schemaErrors(validator, record) {
  if (validator(record)) return [];
  return validator.errors.map((error) => ({
    code: "schema",
    field: error.instancePath || error.params?.missingProperty || "",
    message: error.message
  }));
}

function blankRequiredFields(record, schema) {
  if (!isObject(record)) return [];
  return (schema.required ?? [])
    .filter((key) => typeof record[key] === "string" && !record[key].trim())
    .map((key) => ({ code: "blank_required_field", field: key, message: "must not be blank" }));
}

function unexpectedFields(record, schema) {
  if (!isObject(record)) return [];
  return Object.keys(record)
    .filter((key) => !Object.hasOwn(schema.properties ?? {}, key))
    .map((key) => ({ code: "unexpected_field", field: key, message: "is not defined in the schema" }));
}

export function validateDailyReport(report) {
  const errors = [
    ...schemaErrors(validateDailyReportSchema, report),
    ...blankRequiredFields(report, dailyReportSchema)
  ];
  return { valid: errors.length === 0, errors };
}

/**
 * Daily_Log_File is matched to a daily report's report_id, ignoring case and
 * any file extension: "DL-2026-11-03.pdf" finds report_id "DL-2026-11-03".
 */
const reportKey = (value) =>
  typeof value === "string" ? value.trim().replace(/\.[A-Za-z0-9]{1,5}$/, "").toLowerCase() : "";

export function findDailyReport(fileName, dailyReportPool = []) {
  const key = reportKey(fileName);
  if (!key) return null;
  return dailyReportPool.find((report) => reportKey(report?.report_id) === key) ?? null;
}

/**
 * Standard RFIs use the full schema and look up their daily log in the pool.
 * The explicit team text-only profile uses the limited text schema and no logs.
 * Metric problems (a wrong uploaded total, say) are warnings, never errors.
 */
export function validateRfi(rfi, dailyReportPool = [], { inputProfile } = {}) {
  const textOnly = inputProfile === TEAM_TEXT_ONLY_PROFILE;
  const schema = textOnly ? textOnlyRfiSchema : rfiSchema;
  const errors = [
    ...schemaErrors(textOnly ? validateTextOnlyRfiSchema : validateRfiSchema, rfi),
    ...blankRequiredFields(rfi, textOnly ? { ...schema, required: Object.keys(schema.properties) } : schema),
    ...unexpectedFields(rfi, schema)
  ];
  const warnings = [];
  const dailyReports = [];
  if (inputProfile !== undefined && !textOnly) {
    errors.push({ code: "unknown_input_profile", field: "input_profile", message: "Unsupported input profile" });
  }

  if (textOnly) {
    if (rfi?.Daily_Log_File || dailyReportPool.length) {
      errors.push({ code: "text_only_report_context", field: "daily_reports", message: "Text-only inputs must not include daily reports or a Daily_Log_File" });
    }
    warnings.push({
      code: "text_only_context",
      field: "",
      message: "Text-only run: submission metadata and daily logs may be absent. It cannot verify RFI–log conflicts or elapsed-time claims."
    });
    return { valid: errors.length === 0, errors, warnings, dailyReports };
  }

  if (isObject(rfi) && rfi.Date_Sent && rfi.Date_Closed && rfi.Date_Closed < rfi.Date_Sent) {
    errors.push({ code: "date_order", field: "Date_Closed", message: "is before Date_Sent" });
  }

  const logFile = isObject(rfi) ? rfi.Daily_Log_File : undefined;
  if (typeof logFile !== "string" || !logFile.trim()) {
    warnings.push({
      code: "no_linked_report",
      field: "Daily_Log_File",
      message: "No daily log is linked. Schema validity does not establish completeness or approval readiness."
    });
  } else {
    const report = findDailyReport(logFile, dailyReportPool);
    if (!report) {
      // A warning, not an error: the RFI is still triaged, just without log evidence.
      warnings.push({ code: "unresolved_report", field: "Daily_Log_File", message: `"${logFile}" was not found in the daily report pool, so the AI can't compare the RFI against it` });
    } else {
      for (const error of validateDailyReport(report).errors) {
        errors.push({ ...error, field: `${report.report_id}${error.field}` });
      }
      if (typeof report.report_date === "string" && typeof rfi.Date_Sent === "string" && report.report_date > rfi.Date_Sent) {
        warnings.push({
          code: "later_report_context",
          field: "Daily_Log_File",
          message: "The report postdates submission; establish the review time before using it as evidence."
        });
      }
      dailyReports.push(report);
    }
  }

  warnings.push(...checkRfiMetrics(rfi).warnings);
  return { valid: errors.length === 0, errors, warnings, dailyReports };
}

export function assertValidOutput(output, rfiId) {
  if (!validateOutput(output)) {
    throw new Error(
      `Output validation failed for ${rfiId}:\n` +
        JSON.stringify(validateOutput.errors, null, 2)
    );
  }
  if (output.rfi_id !== rfiId) {
    throw new Error(`LLM output rfi_id "${output.rfi_id}" does not match input "${rfiId}"`);
  }
}
