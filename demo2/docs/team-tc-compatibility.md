# Selected Lab TC input handoff

Updated October 22, 2026. The active dataset is **`demo2-lab-selected-tc-v1`**, revision `peer-context-2026-10-22`: ten selected cases with Angie's expanded descriptions, historically recorded at source commit `3b39364`. Use [`model-inputs.json`](../data/prepared/synthetic/model-inputs.json) for both the application and named CLI runs. The exact imported source hash is preserved in [`lab-case-provenance.json`](../data/source/lab-case-provenance.json). Earlier roof/brick cases in `prepared/team-tc/` share the TC numbering but are a different, retained dataset.

## Input profile and case identity

Each active input has `input_profile: "team-tc-text-only-v1"`, a nested `rfi`, and `daily_reports: []`. Source provenance is `team_provided_case_summaries`, not a claim that every summary is a verified real RFI. See the [case crosswalk](../data/README.md#case-crosswalk) for all ten identities and expanded peer descriptions.

| Supplied material | Input treatment |
| --- | --- |
| Selected TC-01 through TC-10 identity | Preserved as `rfi.rfi_id`; case content and dataset version identify which TC collection is meant. |
| Project and selected Lab display title | Preserved; original agency and topic retained in the provenance sidecar. |
| Expanded descriptions from all ten `peer_agencies` rows | Copied verbatim, including supplied compliance, discrepancy and schedule statements. No extra history or evidence inferred. |
| No dates, submitters, or daily reports | Left absent; linked-report and report arrays stay empty. |
| Expected status, assignee, and conflict | Kept only in [`lab-answer-key.json`](../data/answers/lab-answer-key.json), outside model inputs. |

The tagged [text-only schema](../schemas/rfi_text_only_schema.json) requires case ID, title, and description. Unknown fields and duplicate TC IDs remain errors. Full RFI and output schemas remain unchanged. All ten peer rows map by exact TC ID and project; source commit, byte hash and row pointers are saved in [`lab-case-provenance.json`](../data/source/lab-case-provenance.json).

## Prepare and check

From the repository root:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run prepare-demo2
npm run validate-demo2
npm run evaluate:team -- --check
```

These commands run offline after installation. Preparation writes selected artifacts under `prepared/synthetic/`; validation compares reproducible bytes without writing. Preflight validates the ten inputs without a model call or run output. Structural readiness does not establish complete evidence or evaluation correctness.

## Two named agent runs

The operator supplies their existing `GEMINI_API_KEY` through the local environment or ignored `.env`. No credential belongs in the dataset or Git.

```sh
npm run evaluate:team -- --run peer-context-1
npm run evaluate:team -- --run peer-context-2
```

Both commands default to the active [`model-inputs.json`](../data/prepared/synthetic/model-inputs.json) and make real Gemini requests when invoked. Each pass writes ten case outputs, an input hash, a run manifest, and a summary under `demo2/results/lab-selected-tc/<run-name>/`. Existing run names are refused. Keep full outputs for failure and boundary analysis; three summary fields cannot establish whether the agent invented references or claimed unauthorized authority.

This revision changes every description. Preserve earlier runs and use new names for both passes. The expanded conditions give the agent more to assess; a different status distribution or improved accuracy must be established from the new outputs.

Alternatively, start `npm run demo2:app` and upload the same active file. Use the named CLI runs when both passes must be saved separately. The no-AI baseline must use the same case content, not a different same-numbered TC list.

## Separate key and scoring

The [selected Lab key](../data/answers/lab-answer-key.json) preserves raw expected values. `Design`, `Scope`, and `Corrections Required` are not silently mapped to approval states. Specialist roles and conflict names also differ from the output schema. The runner does not load the key and saves responses as **unscored**. Establish any interpretation and supporting evidence before reporting scores or failure counts; the Lab target remains **8/10**.

Without reports, the run cannot establish RFI-report reconciliation. Without dates it cannot establish elapsed time or overdue status. Without workflow and human approval history it cannot establish authority to approve. Empty report arrays mean no reports were supplied, not that there are no conflicts.

If an earlier output used exactly the selected input content and version, changing only a separate key does not itself require a rerun. If case content changed, keep the earlier result separate and execute the selected ten cases. Record why a key was corrected and base expected answers on evidence, not outputs.

## Legacy collections

`prepare-demo2-team` and `validate-demo2-team` still operate on the retained [`synthetic`](../data/synthetic) roof/brick collection and `prepared/team-tc/` artifacts. They do not prepare the active Lab dataset. The five SYN2 fixtures are archived in [`source/archive/syn2-smoke-cases.json`](../data/source/archive/syn2-smoke-cases.json); their legacy key does not apply to these ten TC cases. Public records and Demo 1 data remain separate. The active descriptions now come from Angie's updated ten-row `peer_agencies` source.
