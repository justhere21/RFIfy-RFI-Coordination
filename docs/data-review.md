# Demo 1 data-claims review

Reviewed October 15, 2026 against the shared planning document's 10/16 tab and the public repository. This review covers preparation and data claims; it does not approve labels on behalf of the team or certify an unobserved model run.

## Verified preparation

- The primary batch contains 23 inputs: 15 RFIs, four emails, and four meeting-minute records. The 23 source-answer records are stored separately.
- The checked-in preparation report records zero conversion failures. The manifest traces the source bytes and record locations; current supplied synthetic metadata needs no generated defaults.
- Public evidence remains separate: 17 RFI IDs across two projects, with 16 readable date pairs and one unknown pair. The interval script recalculates calendar-date differences without inventing workflow events or correcting malformed raw dates.
- Partner intake instructions and tooling are available. No actual partner batch is included. The team reported an unanswered data request; the planning table permits synthetic-only work after the cutoff.
- The optional seeded generator creates a distinct 10-case set. These new fixtures do not change the primary 23-case count and have no model results.

## Source-label decisions before scoring

The [validation report](../data/prepared/synthetic/validation-report.json) preserves 11 review warnings. Some describe intentional missing fields, simulated attachments, and answer-only relationships; they are not conversion failures. The remaining decisions require agreement with the case authors and evaluator owner:

| Question | Preserved evidence and required decision |
| --- | --- |
| Response need | EMAIL-001, EMAIL-002, EMAIL-003, and MIN-003 ask for confirmation but retain source answers of `no`. Agree on whether confirmation counts as requiring a response before scoring; no source answer has been silently changed. |
| Related records | MIN-003's answer identifies EMAIL-004, while its input declares no relationship. Keep that answer target outside the model input. |
| Respondent | A submitter named in a source answer may differ from the party expected to respond. Agree on the role definition and acceptable equivalents. |
| Contract risk | Schedule/coordination risk in source answers must not be silently relabeled contractual risk. Define the target before scoring. |
| Issue vocabulary | Agree on a mapping from RFI quality labels to agent flags; preserve specific missing-field labels rather than treating every issue as generic incompleteness. |
| Routing readiness | The source recommendation is a distinct target. It must not supply otherwise absent response, respondent, or risk answers. |

The source answers remain provisional, with their original values and review notes retained. This review completes the data audit; it does not claim that team agreement has already happened.

## Corrections to the demo note

The [reviewed demo note](demo-note.md) replaces claims of completed 23-case model evaluation with the verified result: 23 valid inputs, 23 separate source answers, and no conversion failures. The final repository keeps the Lab evaluator and its source contract under [`src/legacy/`](../src/legacy/) while the Demo 4 application uses the current runtime under `src/`. The team should still confirm the selected dataset and actual model run before reporting full-batch performance.

The note also removes an unsupported overall accuracy claim. For a future agreed-label evaluation, report caught, missed, and false-flag counts; issue precision is `caught / (caught + false flags)` and recall is `caught / (caught + missed)`. Mark zero denominators as undefined rather than inventing a score. Field-level accuracy requires an explicitly defined field, eligible records, and matching rule. Do not combine these into a single score without a stated method.

The proposed 20% response-time and 25% clarification-cycle reductions remain hypotheses. Synthetic issue detection and public date intervals do not establish either improvement.

## Handoff

Give Ase the prepared `items.json`, separate answer key, manifest, validation report, and this review. Agent loading, prompt use, scoring implementation, and final model-run evidence remain with the agent owner. The data work does not change `src/`, prompts, results, or the temporary branches. The current [data justification](data-justification.md) explains the separate source methods and generation recipe.
