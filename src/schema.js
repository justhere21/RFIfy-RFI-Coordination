const typeOk = (t, v) => {
  if (t === "object") return v !== null && typeof v === "object" && !Array.isArray(v);
  if (t === "array") return Array.isArray(v);
  if (t === "integer") return Number.isInteger(v);
  if (t === "number") return typeof v === "number" && Number.isFinite(v);
  return typeof v === t;
};

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export function validate(schema, value, at = "") {
  const errors = [];
  const walk = (s, v, p) => {
    if (!s) return;
    if (s.type && !typeOk(s.type, v)) { errors.push(`${p || "value"} must be ${s.type}`); return; }
    if (s.enum && !s.enum.includes(v)) errors.push(`${p || "value"} must be one of ${s.enum.join(", ")}`);
    if (typeof v === "string") {
      if (s.minLength && v.length < s.minLength) errors.push(`${p} must not be empty`);
      if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push(`${p} has an invalid format`);
      if (s.format === "date" && !isDate(v)) errors.push(`${p} must be a YYYY-MM-DD date`);
    }
    if (typeof v === "number" && s.minimum !== undefined && v < s.minimum) errors.push(`${p} must be at least ${s.minimum}`);
    if (Array.isArray(v)) {
      if (s.minItems && v.length < s.minItems) errors.push(`${p} must have at least ${s.minItems} item(s)`);
      if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) errors.push(`${p} must not repeat items`);
      if (s.items) v.forEach((x, i) => walk(s.items, x, `${p}[${i}]`));
    }
    if (typeOk("object", v)) {
      for (const k of s.required ?? []) if (v[k] === undefined) errors.push(`${p ? `${p}.` : ""}${k} is required`);
      for (const [k, x] of Object.entries(v)) {
        if (s.properties?.[k]) walk(s.properties[k], x, `${p ? `${p}.` : ""}${k}`);
        else if (s.additionalProperties === false) errors.push(`${p ? `${p}.` : ""}${k} is not allowed`);
      }
    }
  };
  walk(schema, value, at);
  return errors;
}
