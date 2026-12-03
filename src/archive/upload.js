const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isReport = (item) => isObject(item) && "report_id" in item && !("RFI_ID" in item) && !("rfi_id" in item);
const isEnvelope = (item) => isObject(item) && ("rfi" in item || "input_profile" in item);


export function splitUpload(body) {
  if (Array.isArray(body)) {
    return { rfis: body.filter((item) => !isReport(item)), dailyReports: body.filter(isReport) };
  }
  if (isEnvelope(body)) return { rfis: [body], dailyReports: [] };
  if (isObject(body) && ("rfis" in body || "daily_reports" in body)) {
    return { rfis: [].concat(body.rfis ?? []), dailyReports: [].concat(body.daily_reports ?? []) };
  }
  if (isReport(body)) return { rfis: [], dailyReports: [body] };
  return { rfis: [body], dailyReports: [] };
}

export function unwrapInput(input) {
  if (!isEnvelope(input)) return { rfi: input, errors: [] };
  const errors = Object.keys(input)
    .filter((key) => !["input_profile", "rfi", "daily_reports"].includes(key))
    .map((field) => ({ code: "unexpected_envelope_field", field, message: "is not defined in the input envelope" }));
  if ("input_profile" in input && typeof input.input_profile !== "string") {
    errors.push({ code: "invalid_input_profile", field: "input_profile", message: "must be a supported profile string" });
  }
  if ("daily_reports" in input && !Array.isArray(input.daily_reports)) {
    errors.push({ code: "invalid_report_context", field: "daily_reports", message: "must be an array" });
  }
  return {
    rfi: input.rfi,
    inputProfile: input.input_profile,
    dailyReports: input.daily_reports,
    errors,
    envelope: input
  };
}
