
import { readJson, writeJson, jsonExists, nowIso, newId, normName } from "./store.js";
import { hashPassword, verifyPassword, checkPasswordRules } from "./auth.js";

export class DirectoryError extends Error {
  constructor(status, message) { super(message); this.name = "DirectoryError"; this.status = status; }
}

const slug = (name) => normName(name).replace(/ /g, "-");

export class Directory {
  constructor(file, { seedFile, autoAdd = true } = {}) {
    this.file = file;
    this.autoAdd = autoAdd;
    if (!jsonExists(file)) {
      if (!seedFile) throw new Error(`No directory at ${file} and no seed file given`);
      writeJson(file, readJson(seedFile));
    }
    this.data = readJson(file);
    this.data.people ??= [];
    this.data.companies ??= [];
    this.data.join_requests ??= [];
  }

  save() { if (this.autoAdd) writeJson(this.file, this.data); }

  /* ---------- companies ---------- */

  get companies() { return this.data.companies; }

  /** The company whose name or alias matches, ignoring case and punctuation. */
  resolveCompany(name) {
    const key = normName(name);
    if (!key) return null;
    return this.companies.find((c) => normName(c.name) === key || (c.aliases ?? []).some((a) => normName(a) === key)) ?? null;
  }

  /** Exact directory name for any spelling, or null. */
  companyName(name) { return this.resolveCompany(name)?.name ?? null; }

  /**
   * Resolves a name, adding it when unknown (live app). A log name such as
   * "Javen - Acme" whose prefix is a known company becomes a sub-tier of it.
   */
  ensureCompany(name, { reviewerRole = null } = {}) {
    const found = this.resolveCompany(name);
    if (found) {
      if (reviewerRole && !found.reviewer_role) { found.reviewer_role = reviewerRole; this.save(); }
      return found;
    }
    const clean = String(name ?? "").trim();
    if (!clean || !this.autoAdd) return null;
    const company = { name: clean, kind: reviewerRole ? "reviewer" : "contractor", trade: null, parent: null, aliases: [], reviewer_role: reviewerRole, auto_added: true, added_at: nowIso() };
    const split = /^(.+?)\s*-\s*(.+)$/.exec(clean);
    const parent = split && this.resolveCompany(split[1]);
    if (parent && !reviewerRole) {
      company.name = split[2].trim();
      company.parent = parent.name;
      company.kind = "sub-tier";
      company.aliases = [clean];
      const existing = this.resolveCompany(company.name);
      if (existing) { existing.aliases = [...new Set([...(existing.aliases ?? []), clean])]; this.save(); return existing; }
    }
    this.companies.push(company);
    this.save();
    return company;
  }

  reviewers() { return this.companies.filter((c) => c.reviewer_role); }

  /** The design reviewers RFIs can be routed to, with their roles. */
  designReviewers() { return this.reviewers().map((c) => ({ name: c.name, role: c.reviewer_role })); }

  /** Companies that submit RFIs or do the work (not design reviewers, the owner or the construction manager). */
  contractors() { return this.companies.filter((c) => !c.reviewer_role && !["owner", "construction_manager"].includes(c.kind)); }

  roleOf(name) {
    const c = this.resolveCompany(name);
    if (!c) return null;
    if (c.reviewer_role) return c.reviewer_role;
    if (c.kind === "owner") return "Owner";
    if (c.kind === "construction_manager") return "Construction manager";
    return c.parent ? `Subcontractor to ${c.parent}` : (c.trade ? `Contractor · ${c.trade}` : "Contractor");
  }

  /* ---------- people ---------- */

  get people() { return this.data.people; }
  person(id) { return this.people.find((p) => p.id === id) ?? null; }
  gcPeople() { return this.people.filter((p) => p.role === "gc"); }
  /** Subcontractor or design users who belong to a company. */
  membersOf(companyName) {
    const name = this.companyName(companyName);
    return name ? this.people.filter((p) => p.role !== "gc" && p.company === name) : [];
  }

  /* ---------- passwords ---------- */

  hasPassword(id) { return Boolean(this.person(id)?.password?.hash); }
  checkPassword(id, password) { return verifyPassword(password, this.person(id)?.password); }
  /** Sets or resets a password. A reset signs the person out everywhere. */
  setPassword(id, password) {
    const person = this.person(id);
    if (!person) throw new DirectoryError(404, "No such person");
    const problem = checkPasswordRules(password);
    if (problem) throw new DirectoryError(400, problem);
    person.password = hashPassword(password, (person.password?.v ?? 0) + 1);
    writeJson(this.file, this.data);
    return person;
  }
  /** First run: gives every GC the INITIAL_GC_PASSWORD when no GC has a password yet. */
  bootstrapGcPassword(password) {
    if (!password || this.gcPeople().some((p) => p.password?.hash)) return false;
    for (const p of this.gcPeople()) p.password = hashPassword(password, 1);
    writeJson(this.file, this.data);
    return true;
  }

  /* ---------- join requests ---------- */

  addJoinRequest({ name, company, role, password }) {
    const cleanName = String(name ?? "").trim();
    if (cleanName.length < 2) throw new DirectoryError(400, "Enter your full name");
    if (!["gc", "sub", "design"].includes(role)) throw new DirectoryError(400, "Choose a role");
    let companyName = null;
    if (role !== "gc") {
      const c = this.resolveCompany(company);
      const allowed = role === "design" ? this.reviewers() : this.contractors();
      if (!c || !allowed.includes(c)) throw new DirectoryError(400, role === "design" ? "Choose a design company from the list" : "Choose a company from the list");
      companyName = c.name;
    }
    if (this.people.some((p) => normName(p.name) === normName(cleanName))) throw new DirectoryError(409, `${cleanName} is already on the team`);
    if (this.data.join_requests.some((r) => r.status === "pending" && normName(r.name) === normName(cleanName))) {
      throw new DirectoryError(409, `A request for ${cleanName} is already waiting for approval`);
    }
    const problem = checkPasswordRules(password);
    if (problem) throw new DirectoryError(400, problem);
    const request = { id: newId("JR"), name: cleanName, company: companyName, role, status: "pending", requested_at: nowIso(), password: hashPassword(password, 1) };
    this.data.join_requests.push(request);
    writeJson(this.file, this.data);
    return request;
  }

  decideJoinRequest(id, decision, by) {
    const request = this.data.join_requests.find((r) => r.id === id);
    if (!request) throw new DirectoryError(404, "Request not found");
    if (request.status !== "pending") throw new DirectoryError(409, "That request was already decided");
    if (!["approve", "decline"].includes(decision)) throw new DirectoryError(400, "Decision must be approve or decline");
    request.status = decision === "approve" ? "approved" : "declined";
    request.decided_by = by;
    request.decided_at = nowIso();
    let person = null;
    if (decision === "approve") {
      let id2 = slug(request.name);
      while (this.person(id2)) id2 += "-2";
      person = { id: id2, name: request.name, company: request.company, role: request.role, added_at: nowIso(), ...(request.password ? { password: request.password } : {}) };
      this.people.push(person);
    }
    delete request.password;
    writeJson(this.file, this.data);
    return { request, person };
  }
}
