# Demo 2 offline verification

## Current selected-case scope

The active input selection is now `demo2-lab-selected-tc-v1`, the team's ten school-project and Seattle-permit summaries in [`model-inputs.json`](../data/prepared/synthetic/model-inputs.json). [`lab-answer-key.json`](../data/answers/lab-answer-key.json) is a separate raw key; the runner does not use it for automatic scoring. The former five SYN2 fixtures are retained in [`source/archive/syn2-smoke-cases.json`](../data/source/archive/syn2-smoke-cases.json), and the earlier ten roof/brick TC inputs remain separate legacy artifacts.

## Expanded peer-context revision, October 22

Revision `peer-context-2026-10-22` imports [`peer_agencies`](../data/peer_agencies) byte-for-byte from Angie's source, historically recorded at commit `3b39364`. All ten generated descriptions equal the matching source description exactly; selected Lab titles, projects and TC IDs remain intact. The source commit/hash and all ten agency/topic/row mappings are recorded in the provenance sidecar. Both answer-key files are unchanged.

| Command or comparison | Observed result |
| --- | --- |
| `npm run prepare-demo2` and `npm run validate-demo2` | Ten expanded inputs prepared and reproduced; zero reports, 20 context/provenance warnings retained. |
| `npm run evaluate:team -- --check` | Ten selected cases accepted offline; no model call or run output. |
| `npm test` | **117 passed**, zero failures or skipped tests; fake-triage checks confirm every expanded description reaches the prompt without answer fields. |
| `npm run check-demo2-readiness` | Offline audit and local documentation checks passed. |
| `npm run validate-demo2-team` and `npm run validate-data` | Legacy roof/brick artifacts and existing 23-case data still reproduce separately. |
| Exact source-to-input comparison | All ten descriptions match; no dates, submitters, report bodies or answer fields added. |
| `git diff --check` | Passed. |

Prepared `model-inputs.json` SHA-256: `a9d4b241228e52357580c67ca2dade409901ceb47b40016e22f5749861906b4d`. This is an input revision, not an agent-performance result. Ase must run both passes with new run names and retain earlier outputs with their original input hashes. No real model request or deployment was performed for this update.

## Initial selected-case verification, October 21

Working-tree verification on October 21, 2026, for this selected dataset produced the following results:

| Command | Observed result |
| --- | --- |
| `npm run prepare-demo2` and `npm run validate-demo2` | Ten selected TC inputs prepared and reproduced successfully, with zero daily reports. |
| `npm run evaluate:team -- --check` | Ten selected IDs accepted; report identifies `demo2-lab-selected-tc-v1`. No model call or run output. |
| `npm test` | **116 passed**, zero failures. Model behavior remains injected in runtime/runner tests. |
| `npm run check-demo2-readiness` | Offline audit passed; not a deployment test. |
| `npm run validate-demo2-team` | Retained roof/brick collection reproduced separately. |
| `npm run validate-data` and `npm run intervals -- --check` | Existing 23-case preparation and 17-record interval checks passed. |
| `git diff --check` | Passed. |

The archived SYN2 source is byte-identical to its former committed source. No actual model request, new evaluated output, or deployment was made for this selection. The raw Lab key is not automatically scored; taxonomy and evidence limits remain in the [current handoff](team-tc-compatibility.md).

The records below describe earlier datasets and commits. Their old input paths and case counts do not redefine the current selection.

## Historical verification records

Verified on **2026-10-21 at 14:18 PDT (America/Los_Angeles)** using a clean `git archive` of historical commit `702b3f17970de7ac979aef31bf02c292ca994418`. The archive contained committed files only; the existing checkout and raw data were not modified. This record covers the data implementation at that commit, before the deployment and readiness documentation was added.

Runtime: **Node.js v24.18.0**, **npm 11.16.0**. Dependencies were installed in the temporary archive with the committed lockfile. Installation succeeded with six packages added; lifecycle scripts, audit requests, and funding output were disabled. The temporary archive was removed after verification.

## Commands and results

All commands ran from the temporary repository root and exited with code `0`.

| Command | Observed result |
| --- | --- |
| `npm ci --ignore-scripts --no-audit --no-fund` | Clean dependency installation succeeded. |
| `npm test` | **94 passed**, 0 failed, 0 skipped. |
| `npm run validate-demo2` | Five reproducible SYN2 inputs and four supplied daily reports; one preserved missing-context warning for `SYN2-RFI-005`. No files written. |
| `npm run validate-demo2-team` | Compatibility artifacts reproduced for all 10 TC source rows: **10 blocked, 0 ready model inputs**. Audit succeeded; import remains blocked. No files written. |
| `npm run validate-data` | Demo 1's 23 inputs and 23 separate source answers validated; all four prepared artifacts current. Eleven documented warnings retained. No files changed. |
| `npm run intervals -- --check` | Seventeen public records checked: 16 calculated intervals, one unknown, zero failures and zero stored mismatches. Eight printed-duration differences retained as source-quality warnings. No files changed. |

## Meaning and limits

These results establish clean dependency installation, passing automated checks, and reproducible offline data artifacts. The SYN2 missing-report warning is intentional preserved context, and the TC audit's successful exit does not make its blocked records ready for import. The public date intervals remain descriptive source measurements, with different date meanings across projects; they do not measure GC delay or AI benefit.

No model, credentials, external application API, application startup, production build, hosted deployment, or approval workflow was exercised. The repository at the checked commit supplied no runnable Demo 2 application or build/start scripts. No triage-output file was available for the optional output-contract check. Status mappings, provisional daily-report fields, and draft answer labels still require team agreement. Data validation therefore does not establish application behavior, approval enforcement, accuracy, or deployment readiness.

Repeat the commands above after changing the source data, schemas, scripts, dependency lockfile, or application integration. See the [data guide](../data/README.md) for preparation commands and the distinction between blocked TC candidates and the separate SYN2 smoke batch.

## Readiness follow-up

After adding the run/deployment guide, local readiness checker, documentation links, and access-check record on October 21, the working-tree regression completed with **99 passed tests**, zero failures, and zero skipped tests. `npm run check-demo2-readiness` passed its offline checks and explicitly reported the application as blocked; it did not run or deploy an application. The existing 23-case validation and 17-record interval check also passed again.

This follow-up is a working-tree check of the added readiness work. The clean-archive installation record above remains scoped to `702b3f1` and its 94 tests. No dependencies or lockfile entries changed in the follow-up.

## Text-only TC handoff

Verified October 21, 2026, after Ase's application commit and the peer-agency merge. The original ten TC source rows, original full RFI/output contracts, peer-agency source, and SYN2 source remain unchanged. The explicit `team-tc-text-only-v1` handoff now supplies ten inputs without dates, submitters, reports, or source answer annotations.

- `npm test`: **111 passed**, zero failures. Model behavior is injected in the runtime/runner tests; no real model requests are made. Two injected ten-case runs save independent outputs in temporary test directories.
- `npm run validate-demo2-team`: ten reproducible text-only inputs, zero profile blockers; full canonical requirements remain separately incomplete.
- `npm run evaluate:team -- --check`: ten unique TC IDs accepted offline; no files written or model called.
- Existing SYN2 and 23-case data validations, local document links, readiness inventory, and `git diff --check` pass.
- Local server started with an empty queue and no model credentials. `GET /`, `GET /api/rfis`, and `GET /evaluation` each returned HTTP 200. No upload, queued work, live model request, or human approval action was exercised.

The operator still needs to run both real Gemini passes and retain the named result directories. These text-only responses do not establish report reconciliation, elapsed time, or a Lab accuracy score. See the [TC run instructions](team-tc-compatibility.md).
