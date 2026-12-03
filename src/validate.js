import Ajv from "ajv";
import addFormats from "ajv-formats";
import path from "node:path";
import { readJson } from "./store.js";
import { SCHEMAS_DIR } from "./config.js";
import { checkRfiMetrics } from "./rfiMetrics.js";

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

const loadSchema = (name) => readJson(path.join(SCHEMAS_DIR, name));
export const rfiSchema = loadSchema("rfi_schema.json");
/** The model output schema. triage.js sends a copy with the assignee names filled in. */
export const outputSchema = loadSchema("triage_output_schema.json");
const validateRfiSchema = ajv.compile(rfiSchema);
const validateOutputSchema = ajv.compile(outputSchema);

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function schemaErrors(validator, record) {
  if (validator(record)) return [];
  return validator.errors.map((e) => ({ code: "schema", field: e.instancePath.replace(/^\//, "") || e.params?.missingProperty || e.params?.additionalProperty || "", message: e.message }));
}

/**
 * Checks one RFI. Never throws for bad input.
 * - Resolves Subcontractor and Assigned_Reviewer to exact directory names
 *   (adding unknown ones in the live app, with a warning).
 * - A subcontractor may only submit RFIs for their own company.
 * Metric problems (a wrong uploaded total, say) are warnings, never errors.
 */
export function validateRfi(rfi, { directory, uploader } = {}) {
  const errors = schemaErrors(validateRfiSchema, rfi).filter((e) => !(e.message === "must NOT have additional properties"));
  const warnings = [];
  if (isObject(rfi)) {
    for (const key of Object.keys(rfi)) {
      if (!Object.hasOwn(rfiSchema.properties, key)) errors.push({ code: "unexpected_field", field: key, message: "is not an RFI field" });
    }
    for (const key of rfiSchema.required) {
      if (typeof rfi[key] === "string" && !rfi[key].trim()) errors.push({ code: "blank_required_field", field: key, message: "must not be blank" });
    }
    if (rfi.Date_Sent && rfi.Date_Closed && rfi.Date_Closed < rfi.Date_Sent) errors.push({ code: "date_order", field: "Date_Closed", message: "is before Date_Sent" });
  }

  let company = null;
  if (isObject(rfi) && typeof rfi.Subcontractor === "string" && rfi.Subcontractor.trim() && directory) {
    const known = directory.resolveCompany(rfi.Subcontractor);
    if (uploader?.role === "sub") {
      if (!known || known.name !== uploader.company) {
        errors.push({ code: "company_mismatch", field: "Subcontractor", message: `is "${rfi.Subcontractor}", but you can only submit RFIs for ${uploader.company}` });
      } else company = known.name;
    } else {
      const c = known ?? directory.ensureCompany(rfi.Subcontractor);
      company = c?.name ?? rfi.Subcontractor.trim();
      if (!known) warnings.push({ code: "company_added", field: "Subcontractor", message: `"${rfi.Subcontractor}" was not in the directory and has been added` });
      else if (known.name !== rfi.Subcontractor.trim()) warnings.push({ code: "company_alias", field: "Subcontractor", message: `"${rfi.Subcontractor}" is listed in the directory as ${known.name}` });
    }
  }
  if (isObject(rfi) && typeof rfi.Assigned_Reviewer === "string" && rfi.Assigned_Reviewer.trim() && directory) {
    const known = directory.resolveCompany(rfi.Assigned_Reviewer);
    if (!known) {
      directory.ensureCompany(rfi.Assigned_Reviewer, { reviewerRole: "Reviewer" });
      warnings.push({ code: "reviewer_added", field: "Assigned_Reviewer", message: `"${rfi.Assigned_Reviewer}" was not in the directory and has been added as a reviewer` });
    } else if (!known.reviewer_role) {
      warnings.push({ code: "reviewer_not_reviewer", field: "Assigned_Reviewer", message: `${known.name} is listed as a contractor, not a reviewer` });
    }
  }
  if (isObject(rfi)) warnings.push(...checkRfiMetrics(rfi).warnings);
  return { valid: errors.length === 0, errors, warnings, company };
}

/** The output schema with current_assignee limited to the exact names the model may choose. */
export function outputSchemaFor(assigneeNames) {
  const schema = structuredClone(outputSchema);
  if (assigneeNames?.length) schema.properties.current_assignee.enum = [...assigneeNames];
  return schema;
}

export function assertValidOutput(output, rfiId, assigneeNames = []) {
  if (!validateOutputSchema(output)) {
    throw new Error(`Output validation failed for ${rfiId}:\n` + JSON.stringify(validateOutputSchema.errors, null, 2));
  }
  if (output.rfi_id !== rfiId) throw new Error(`LLM output rfi_id "${output.rfi_id}" does not match input "${rfiId}"`);
  if (assigneeNames.length && !assigneeNames.includes(output.current_assignee)) {
    throw new Error(`LLM output current_assignee "${output.current_assignee}" is not one of the directory names`);
  }
}
