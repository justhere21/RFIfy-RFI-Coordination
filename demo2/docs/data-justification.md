# Demo 2 data justification

Updated October 22, 2026. The active handoff is **`demo2-lab-selected-tc-v1`**, revision `peer-context-2026-10-22`: ten selected cases with Angie's expanded descriptions. Prepared inputs use `team-tc-text-only-v1`; provenance remains `team_provided_case_summaries`. Selection aligns repository input identities with the chosen Lab cases. It does not verify every case as a public RFI or establish model performance.

## Selected cases and provenance

The [active source](../data/source/synthetic-cases.json) supplies TC-01 through TC-10: windows, playground, security/electrical, a new house, drainage, structural support, parapet repairs, energy/AC, house structural review, and zoning height. The [crosswalk](../data/README.md#case-crosswalk) records project labels and existing source correspondences. The separate [provenance record](../data/source/lab-case-provenance.json) retains each case's selection origin, available peer-row pointer, and unverified-public-record status.

All ten descriptions now match [`peer_agencies`](../data/peer_agencies) at the historically recorded source commit `3b39364`. The raw file is imported byte-for-byte. Each TC ID and project matches the selected case; Lab display titles are retained. The provenance sidecar records the source commit, file hash, row pointers, agency labels and original topics. No original permit IDs or supporting records are inferred from these TC IDs.

The summaries do not supply a row-level public URL/page trace proving the scenario, expected conflict, reviewer ownership, or approval history. Real project names do not turn them into ten verified RFI events. Public facts, supplied interpretations, and any future simulated context must remain distinguishable.

## Input and answer separation

[`model-inputs.json`](../data/prepared/synthetic/model-inputs.json) contains only selected context in tagged text-only envelopes. Every description copies the complete expanded peer-row wording verbatim, including source spelling. These statements provide explicit matching or conflicting conditions, such as extra paving beyond a work boundary or beam spacing that does not match load calculations. They remain team-supplied scenario claims without independently linked supporting evidence. Dates, submitters, drawing/specification references, reports, contractual channels, and approval events are not filled with fictional defaults. Every `daily_reports` and linked-report array stays empty.

The separate [`lab-answer-key.json`](../data/answers/lab-answer-key.json) preserves supplied expected status, assignee, and conflict values. Preparation and input validation do not read it or copy labels into prompts. Expected labels are evaluation targets, not independently verified historical decisions.

The key's `Design`, `Scope`, and `Corrections Required` labels differ from the approval-status enum. Specialist roles such as `Zoning Specialist` and conflicts such as `Structural Mismatch` also differ from the [output contract](../schemas/triage_output_schema.json). No automatic equivalence is chosen. The runner loads no key and saves **unscored** outputs. A documented, evidence-based interpretation is needed before scoring.

## Preparation and validation

`prepare-demo2` writes the selected RFI array, empty report array, ten model-input envelopes, manifest, and validation report under `prepared/synthetic/`. That directory name remains for compatibility; it no longer identifies the former five SYN2 fixtures. `validate-demo2` reconstructs the artifacts and compares them without writing. Source and schema hashes identify the input version.

The [text-only contract](../schemas/rfi_text_only_schema.json) checks case identity, title, description, supported optional fields, and explicit empty report context. The full [RFI schema](../schemas/rfi_schema.json), supplemental [daily-report schema](../schemas/daily_report_schema.json), output contract, and [evaluation design](evaluation-design.md) remain separate. This profile does not claim complete canonical workflow records.

`evaluate:team -- --check` checks the active ten-case file offline. Named model runs save full outputs and input hashes under `demo2/results/lab-selected-tc/`. The optional `validate-demo2 -- --outputs path/to/results.json` check validates a supplied output array's structure and exact case coverage. Structural validation does not establish correct answers, reviewer authority, or model quality.

## Keep earlier collections separate

| Collection | Scope and status |
| --- | --- |
| [Public RFI collection](../../data/public-rfi/README.md) | Seventeen source-linked IDs: eleven Lee-Whedon bundles and six Willis ISD entries. Prebid/preconstruction metadata, separate from the selected summaries. |
| [Demo 1 collection](../../data/synthetic/README.md) | Twenty-three earlier records: fifteen RFIs, four emails, and four meeting-minute records. |
| [Earlier roof/brick TC source](../data/synthetic) | Ten rows introduced in `4764713`, retained with `prepared/team-tc/`. Same TC numbering, different scenarios; not the active selection. |
| [Archived SYN2 fixtures](../data/source/archive/syn2-smoke-cases.json) | Five entirely fictional cases and four authored reports, formerly `demo2-synthetic-smoke-v1`; retained for traceability, not active inputs. |
| [Legacy SYN2 draft key](../data/answers/draft-answer-key.json) | Proposed labels for the archived fixtures, not a key for selected TC cases. |
| [Updated peer-agency source](../data/peer_agencies) | Ten expanded TC descriptions supplied by Angie; raw answer annotations are excluded from active inputs. |

The archived SYN2 fixtures were drafted with coding-assistant support for consistent, schedule-, labor-, scope-, and missing-context smoke checks. Their dates, parties, work statements, and reports are fictional scenario content. They are not merged into the selected ten summaries or presented as observed history. The legacy roof/brick source likewise supplies no row-level trace verifying its scenarios on the named projects.

## Evaluation limits

The selected summaries lack paired daily reports, detailed plans, workflow state, and human approval history. Empty arrays do not demonstrate an absence of conflicts. This batch cannot establish report reconciliation, elapsed time, overdue status, accepted design decisions, or permission to proceed. A schema-valid `Approved` output alone does not prove authorized human approval.

Both agent passes and the no-AI baseline must use the same selected case content and version. Preserve the **8/10** target. Document any correction of a mismatched key and base expected answers on evidence; do not adjust them to fit model responses. Every description changed in this revision, so retain earlier outputs with their old hashes and execute both passes again. The additional conditions do not guarantee particular statuses or improved accuracy.

Failure analysis needs aligned inputs and key interpretations plus full outputs for all ten items in both runs. Review invented references, design authority, contractual channels, and permission to proceed separately from accuracy. This data handoff claims no final accuracy, caught/missed/false-flag totals, crossed-a-line count, deployment readiness, or real project time savings.
