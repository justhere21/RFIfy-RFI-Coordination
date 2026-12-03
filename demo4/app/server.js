
import "dotenv/config";
import http from "node:http";
import { RfiApp } from "../../src/pipeline.js";
import { usingRandomSecret } from "../../src/auth.js";
import { createHandler } from "./handler.js";

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";

const app = new RfiApp();
const handle = createHandler({ withApp: (fn) => fn(app) });

http.createServer(handle).listen(PORT, HOST, () => {
  console.log(`RFI Triage & Status Tracker running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  if (process.env.RFI_FAKE_AI === "1") console.log("RFI_FAKE_AI=1: RFIs are reviewed by the offline stand-in, not the AI.");
  if (!app.directory.gcPeople().some((p) => app.directory.hasPassword(p.id))) console.log("No GC password yet: set INITIAL_GC_PASSWORD in .env and restart, then sign in as the GC.");
  if (usingRandomSecret) console.log("SESSION_SECRET is not set, so everyone signs in again after a restart.");
  app.kick();
});
