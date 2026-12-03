/**
 * Small JSON file helpers shared by the stores.
 * Inside runWithState(state, fn), paths under that state's folder are read from
 * and written to the state object (Redis on Vercel) instead of the disk.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage();
/** Runs fn with a per-request state store (see redisState.js). */
export const runWithState = (state, fn) => scope.run(state, fn);
const stateFor = (file) => { const s = scope.getStore(); return s && s.owns(file) ? s : null; };

export const jsonExists = (file) => { const s = stateFor(file); return s ? s.has(file) : fs.existsSync(file); };
/** Names of the .json files in a folder. */
export const listJson = (dir) => {
  const s = stateFor(path.join(dir, "x.json"));
  if (s) return s.list(dir).filter((n) => n.endsWith(".json"));
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".json")) : [];
};
export const ensureDir = (dir) => { if (!stateFor(path.join(dir, "x.json"))) fs.mkdirSync(dir, { recursive: true }); };

export const readJson = (file, fallback = undefined) => {
  const s = stateFor(file);
  if (s) {
    const value = s.get(file);
    if (value !== undefined) return value;
    if (fallback !== undefined) return fallback;
    throw new Error(`Not found in state: ${file}`);
  }
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`File not found: ${file}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
};

/** Writes to a temp file and renames it into place, so a crash never leaves half a file. */
export const writeJson = (file, value) => {
  const s = stateFor(file);
  if (s) return s.set(file, value);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, file);
};

export const nowIso = () => new Date().toISOString();

let counter = 0;
/** Short, sortable, unique id with a prefix, e.g. "SUB-lx3k9a-1". */
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${(++counter).toString(36)}${crypto.randomBytes(2).toString("hex")}`;

/** Lowercase words only, so "Javen-Residential Steel" and "Javen - Residential Steel" compare equal. */
export const normName = (value) =>
  String(value ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
