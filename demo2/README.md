# Demo #2: GC & Subc RFI Status Tracker & AI Approval Gatekeeper

## Project Overview
It provides an AI-driven triage system that tracks RFI pipeline status, checks incoming RFIs against daily field reports, highlights discrepancies, and manages approval workflows.

## Subfolder Structure
- `schemas/`: Structured JSON schemas (`rfi_schema.json`, `triage_output_schema.json`).
- `data/`: The selected ten Lab cases, a separate answer key, prepared inputs, and preserved earlier batches.
- `app/`: Codex UI prompts, application code, and status tracker interface.
- `docs/`: Evaluation design and data justification doc.

## Team Roles
- **Angie Liu:** Coordination, Setup, Schemas, UI/UX Layout Prompts, Public Records Outreach.
- **Ase Ase:** Codex Integration, Application Dashboad & Approval Logic.
- **Louis Lin:** Data Parsing, Schema Validation & Data Justification.
- **Emma Hamlet:** Evaluation Design, Test Case Execution & Walkthrough Video.

## Offline Data Handoff

From the repository root:

```sh
npm ci
npm run prepare-demo2
npm run validate-demo2
npm run evaluate:team -- --check
```

The active handoff is **TC-01 through TC-10 from the team's selected Lab case list**, identified by `demo2-lab-selected-tc-v1`. Upload [`data/prepared/synthetic/model-inputs.json`](data/prepared/synthetic/model-inputs.json) to the application. The directory name is retained for compatibility; the file now contains the ten selected school-project and Seattle-permit summaries, not the earlier five SYN2 fixtures or ten roof/brick cases.

These are sparse team-provided case summaries under `team-tc-text-only-v1`. No dates, submitters, daily reports, drawing references, or approval histories are invented. Project names alone do not verify that each summary or expected label is an observed fact. The separate [`Lab answer key`](data/answers/lab-answer-key.json) preserves the team's supplied status, reviewer, and conflict values; it is not included in model inputs or automatically scored.

Use `npm run evaluate:team -- --run run-1` and `--run run-2` with the operator's Gemini configuration to retain two actual passes. The runner defaults to the active ten-case file and saves outputs under `demo2/results/lab-selected-tc/`. See the [handoff guide](docs/team-tc-compatibility.md) for commands and the [data guide](data/README.md) for the case crosswalk and legacy files.

Preparation and preflight verify input structure and reproducibility. Named model runs remain unscored because the supplied key uses categories outside the current output contract. Confirm how those categories will be evaluated before reporting a score or failure count. Both agent runs and the no-AI baseline must use the same saved inputs. See [data justification](docs/data-justification.md) for evidence limits.

## Running and delivery checks

The [run/deployment guide](../DEPLOY.md) lists verified commands and the actual handoff needed for API/deployment checks. The [clean-install record](docs/verification.md) documents a fresh installation and offline regression results. The [public-link check](docs/public-link-check.md) records website and shared-document access evidence.

Run `npm run check-demo2-readiness` for a read-only local readiness report. A successful offline audit does not mark the application as deployed. The original draft PR is closed; the Louis branch remains the location of this handoff.
