
import crypto from "node:crypto";

export const MIN_PASSWORD = 8;
const SESSION_DAYS = 14;
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
export const usingRandomSecret = !process.env.SESSION_SECRET;

export function checkPasswordRules(password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) return `Passwords must be at least ${MIN_PASSWORD} characters`;
  if (password.length > 200) return "That password is too long";
  return null;
}

export function hashPassword(password, version = 1) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { salt, hash, v: version, set_at: new Date().toISOString() };
}

export function verifyPassword(password, stored) {
  if (!stored?.salt || !stored?.hash || typeof password !== "string") return false;
  const expected = Buffer.from(stored.hash, "hex");
  const actual = crypto.scryptSync(password, stored.salt, expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

const b64 = (s) => Buffer.from(s).toString("base64url");
const sign = (payload) => crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");

/** A token for this person and password version, valid for SESSION_DAYS. */
export function issueToken(person) {
  const payload = b64(JSON.stringify({ p: person.id, v: person.password?.v ?? 0, e: Date.now() + SESSION_DAYS * 864e5 }));
  return `${payload}.${sign(payload)}`;
}

/** The person id and password version in a valid token, or null. */
export function readToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expected = sign(payload);
  if (!sig || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.e !== "number" || data.e < Date.now()) return null;
    return { id: data.p, v: data.v };
  } catch { return null; }
}
