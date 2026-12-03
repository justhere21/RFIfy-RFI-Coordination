# Demo 2 selected Lab cases

The active dataset is **`demo2-lab-selected-tc-v1`**: ten team-selected school-project and Seattle-permit cases, `TC-01` through `TC-10`. The October 22 revision includes Angie's expanded descriptions from [`peer_agencies`](peer_agencies), historically recorded at source commit `3b39364`. Its provenance remains `team_provided_case_summaries`; each input uses `team-tc-text-only-v1`. The exact source hash and row mappings are preserved in [`lab-case-provenance.json`](source/lab-case-provenance.json). The historical `prepared/synthetic/` directory name is retained for these active files.

## Prepare and run the selected cases

From the repository root:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run prepare-demo2
npm run validate-demo2
npm run evaluate:team -- --check
```

Preparation writes deterministic artifacts under `prepared/synthetic/`. Validation reconstructs them and compares their bytes without writing. Preflight checks the selected inputs without calling a model. With the application operator's existing Gemini configuration, save two passes separately:

```sh
npm run evaluate:team -- --run peer-context-1
npm run evaluate:team -- --run peer-context-2
```

The default input is [`prepared/synthetic/model-inputs.json`](prepared/synthetic/model-inputs.json), also accepted by the application upload. Named runs save full outputs and input-version evidence under `demo2/results/lab-selected-tc/<run-name>/`; existing run names are refused. See the [handoff guide](../docs/team-tc-compatibility.md).

## Active artifacts

| Path | Role |
| --- | --- |
| [`source/synthetic-cases.json`](source/synthetic-cases.json) | Selected ten-case source; dataset identity and provenance distinguish it from earlier batches. |
| [`source/lab-case-provenance.json`](source/lab-case-provenance.json) | Revision, peer source commit/hash, all ten row pointers, original topics/agencies, and provenance limits. |
| [`answers/lab-answer-key.json`](answers/lab-answer-key.json) | Supplied expected status, assignee, and conflict, separate from model input. |
| [`prepared/synthetic/rfis.json`](prepared/synthetic/rfis.json) | Prepared RFI fields. Upload the full model-input envelopes instead. |
| [`prepared/synthetic/daily-reports.json`](prepared/synthetic/daily-reports.json) | Empty: no daily-report evidence supplied for this batch. |
| [`prepared/synthetic/model-inputs.json`](prepared/synthetic/model-inputs.json) | Ten tagged text-only envelopes with `rfi` and `daily_reports: []`. |
| [`prepared/synthetic/manifest.json`](prepared/synthetic/manifest.json) | Source/schema hashes, case identities, and traceability. |
| [`prepared/synthetic/validation-report.json`](prepared/synthetic/validation-report.json) | Structural validation and preserved limitations. |

Preparation and input validation do not read the answer key or copy expected outcomes into prompts. No dates, submitters, report bodies, drawing references, workflow states, or approval events are invented.

## Case crosswalk

All ten descriptions are copied verbatim from the matching TC rows in [`peer_agencies`](peer_agencies). Selected Lab titles and project names are retained; source topics and agency names are recorded in the provenance sidecar. The following statements are supplied scenario context, not independent verification of original project records.

| Lab ID | Project | Selected case | Expanded context from matching peer row |
| --- | --- | --- | --- |
| TC-01 | P.S. 80 - QUEENS | Window updates | Window size and plan match architect drawings. |
| TC-02 | PORT RICHMOND SCHOOL | Playground upgrade | Extra asphalt paving extends outside the agreed work boundary. |
| TC-03 | P.S. 56 - STATEN ISLAND | Security and electrical upgrade | Electrical box blocks hallway fire clearance. |
| TC-04 | Seattle Permit Log | Building a new house | Site rules and zoning requirements are stated as met. |
| TC-05 | Seattle Permit Log | Water drainage check | Proposed yard height is three feet above the maximum. |
| TC-06 | J.H.S. 50 - BROOKLYN | Building structural support | Steel beam spacing does not match foundation load calculations. |
| TC-07 | P.S. 96 - BRONX | Parapet wall repairs | Work finishes four weeks after school reopening. |
| TC-08 | Seattle Permit Log | Energy and AC check | Air ducts conflict with ceiling clearance. |
| TC-09 | Seattle Permit Log | House structure plan check | Shear wall placement fails weight and wind load requirements. |
| TC-10 | Seattle Permit Log | City zoning height check | Roof exceeds the neighborhood height limit. |

Every source row now uses its TC ID; no original permit or project-record identifier is inferred. No source URLs, plans, calculations, or rule documents accompany these statements. Real project names do not establish that the scenarios, expected conflicts, or reviewer assignments are verified public facts.

## Scoring and evidence limits

The [Lab key](answers/lab-answer-key.json) preserves supplied labels, including `Design`, `Scope`, `Corrections Required`, specialist roles, and conflicts such as `Structural Mismatch`. They differ from the application's [output enums](../schemas/triage_output_schema.json) and are not silently converted to approval states or model-output categories. The runner saves **unscored** responses; agree on a documented interpretation before grading.

The added facts give the agent explicit conditions to assess; they do not guarantee a particular output distribution. These cases supply no dates, daily reports, detailed drawings, contractual channels, or human approval history. They cannot establish report reconciliation, overdue timing, or authorized approval. Full output text and supporting evidence are needed for a Step 4 boundary review. Keep the original **8/10** target; both agent runs and the no-AI baseline must use the same selected input version. Preserve prior runs with their old hashes and rerun this changed input. Do not adjust expected answers to fit outputs.

## Earlier batches retained separately

| Collection | Status |
| --- | --- |
| [`synthetic`](synthetic) and [`prepared/team-tc/ready-inputs.json`](prepared/team-tc/ready-inputs.json) | Earlier ten roof/brick cases, also using TC IDs. Preserved for traceability, not the selected Lab input. `prepare-demo2-team` and `validate-demo2-team` operate on this legacy collection. |
| [`source/archive/syn2-smoke-cases.json`](source/archive/syn2-smoke-cases.json) | Archived five fictional SYN2 fixtures and their authored reports; not active inputs. |
| [`answers/draft-answer-key.json`](answers/draft-answer-key.json) | Legacy SYN2 draft key; does not score the selected TC cases. |
| [`peer_agencies`](peer_agencies) | Angie's current ten expanded source rows, imported byte-for-byte from `3b39364`; answer annotations stay in the raw source and separate key. |
| [Public RFI metadata](../../data/public-rfi/README.md) | Seventeen source-linked curated IDs, separate from these team summaries. |
| [Demo 1 collection](../../data/synthetic/README.md) | Twenty-three earlier inputs, not part of this ten-case evaluation. |

Matching TC IDs across collections do not identify matching scenarios. Only reuse a run if its saved input content and version match the selected dataset; otherwise retain it as an earlier run and execute the selected cases separately.
