# Data justification for the RFI demonstration

Updated October 15, 2026. This note explains the public evidence, the separate synthetic test cases, and the limits of the data prepared for handoff. The [team planning table](https://docs.google.com/document/d/1joIemOwicCKzblRu5HxrWZ8IHJ0tg_8Nd-k2Cllz11g/edit?tab=t.gwizvc80a7z1) assigns Louis the interval script, scenario loading and validation, this justification, and review of data claims in the demo note. An individual contribution statement is a separate submission.

## Why these public records

The public collection contains **17 distinct curated RFI IDs**: 11 Lee-Whedon Memorial Library bundles and six Willis ISD Multi-Campus HVAC Renovation entries. These are records from two different projects, not 17 individual questions or 17 construction-stage workflows. Some library bundles contain several questions. The July 7 library log revises the same IDs and supplies version context; it is not an additional set of RFIs.

The sources are useful because they contain real clarification examples, including document conflicts, references to earlier RFIs, and revised answers. The [public metadata guide](../data/public-rfi/README.md), [source inventory](../data/sources.json), and [project lens](project-lens.md) retain source URLs, one-based PDF pages, project identity, date meanings, and document versions. Original third-party PDFs are linked rather than redistributed.

There are **16 readable date pairs and one unknown pair**. The available intervals are Lee-Whedon received-to-closed and Willis submitted-to-response, calculated as elapsed calendar days. They are not interchangeable with first-answer time, GC processing time, working days, or production delay. The malformed received date for Lee-Whedon PRFI-09 remains unparsed; inconsistent reported durations remain visible beside derived values. Missing values are not replaced with zero.

Both collections are prebid/preconstruction proxies. They do not contain complete subcontractor-to-GC-to-design-team routing, follow-up threads, approval histories, current next-action ownership, cost effects, or observed AI outcomes. The public records can ground examples and descriptive intervals, but cannot demonstrate that AI reduced RFI waiting or clarification cycles.

## Why the demonstration uses synthetic cases

The planning table sets a Tuesday, October 13 morning cutoff: no reply from the data team means a synthetic-only demonstration. The team reported that the data-request email remained unanswered by that cutoff; no received partner records are included in this repository. This note records that reported status rather than independently verifying email delivery or replies. Partner intake tooling remains ready for a later documented receipt and does not constitute an actual intake.

The current primary synthetic set contains **23 cases**: Emma's 15 RFIs, Angie's four emails, and Angie's four meeting-minute records. The planning table assigns Emma to “hand-write about 15 synthetic RFIs” and Angie to create synthetic emails/minutes. That supports attribution and the intended assignment method, not a verified history of how every sentence was composed or whether an author used AI assistance. Louis's preparation scripts do not establish that history.

These cases deliberately cover missing locations, absent references, declared-but-missing attachments, repeated questions, and possible document conflicts, together with cases that should pass without unnecessary flags. Some RFIs explicitly model patterns from public PRFI-05 and PRFI-07; this is a documented analogy, not an observed follow-up on the original project. Synthetic dates, submitters, disciplines, and attachment filenames are scenario content, not observed project facts or supplied document contents. The set supports controlled coverage of selected problems; its small, purposefully constructed composition does not estimate how often those problems occur in practice.

## Scenario authorship and data preparation are different steps

The original source cases and labels remain in [`data/synthetic/`](../data/synthetic/README.md). The preparation pipeline converts existing JSON/CSV into a consistent input format; it does not generate the original 23 scenarios. It uses deterministic field mapping, no random generation, and no model calls. Current Emma records already supply their required synthetic dates, submitters, and disciplines, so the prepared batch uses no generated metadata defaults. Legacy-format fixture defaults apply only if that older input format is used and are recorded per record.

The four artifacts in [`data/prepared/synthetic/`](../data/prepared/README.md) keep the 23 input records, source answer key, provenance manifest, and validation report separate. Only `items.json` is intended as agent input. Source hashes and record pointers make the conversion traceable; intentional blanks remain blank. Answer-only information is not injected into input: for example, `MIN-003`'s duplicate target remains in the answer key rather than becoming an input link.

The standalone [preparation validation contract](../scripts/schemas/input_schema.json) and offline checks confirm structure, provenance, identifiers, relationships, and reproducibility. They do not confirm the correctness of the source labels or the behavior of an agent.

## Separate reproducible analysis and generation tools

[`scripts/calculate-intervals.js`](../scripts/calculate-intervals.js) calculates the public-source calendar intervals, preserving the distinction between reported and derived durations. `npm run intervals -- --out data/prepared/public/interval-report.json` writes its report; `npm run intervals -- --check` checks existing derived interval values without modifying source files. Its results remain descriptive public metadata, not measurements of AI performance or construction-stage GC handling.

The optional [`scripts/generate-synthetic.js`](../scripts/generate-synthetic.js) supplies a separate controlled generation recipe rather than claiming to generate Emma's or Angie's original cases. `npm run generate-synthetic -- --seed 42` creates **10 additional recipe-defined fixtures**—six RFIs, two emails, and two meeting-minute records—in `data/prepared/generated-synthetic/`. A fixed unsigned 32-bit seed, recipe version, code hashes, recipe pointers, and controlled-mutation notes make the output reproducible; the default seed is 42. `--dry-run` checks the recipe without writing outputs. Input and provisional recipe expectations are separate artifacts, all clearly synthetic. These optional fixtures are not part of the primary 23-case set, not additional public observations, and not model-evaluation results. Original source records are not rewritten or replaced.

## What the data can and cannot establish

The expected labels are fixed source annotations retained for review, not accepted ground truth simply because they appear in an answer file. The [validation report](../data/prepared/synthetic/validation-report.json) identifies unresolved response-need, respondent, and contract-risk definitions. Quality-label vocabulary and any mapping to an evaluator also need agreement. The team should resolve these issues before reporting caught, missed, or falsely flagged issues or calculating field-specific accuracy and issue-level precision/recall.

The verified handoff is **23 cases prepared and checked**. Integration and a complete model evaluation on those 23 have not been verified. Ase's separate public evaluation branch currently defaults to his different 15-case sample set; existing sample results do not establish performance on the prepared 23. No overall accuracy score is asserted here. The proposed 20% response-time and 25% clarification-cycle reductions remain hypotheses, not findings; neither source-date intervals nor assigned synthetic events measure those effects.

The committed [23-case manifest](../data/prepared/synthetic/manifest.json), source files, answer key, and validation report preserve the evidence behind this handoff. The final repository now contains both the data tooling and the application code, with the legacy Lab runtime kept separately under `src/legacy/`. This note does not report a new model run or a completed human-versus-AI comparison.

## Submission note

Our public evidence includes 17 distinct RFI IDs: 11 Lee-Whedon bundles and six Willis ISD entries. Sixteen date pairs support descriptive calendar intervals; one malformed pair remains unknown. These prebid/preconstruction sources show real clarification and document-reference patterns, but lack complete GC routing, follow-up threads, approval histories, and measured AI outcomes.

The team's reported data-request email had no reply by the October 13 cutoff, so the demonstration uses a separate primary set of 23 synthetic cases: Emma's 15 RFIs and Angie's four emails and four meeting-minute records. The assignment specifies hand-written RFIs; it does not independently verify each author's composition process. These targeted scenarios cover missing context, attachment declarations, related questions, and document conflicts without claiming to represent real project frequencies.

The scripts convert and validate existing cases rather than generate those original scenarios. Inputs, source answers, provenance, and warnings remain separate. Current source metadata is preserved without added defaults. A separate deterministic recipe supplies optional controlled fixtures, outside the primary 23.

The verified result is 23 prepared inputs and 23 separate answer records, with no conversion failures. Source labels remain pending team agreement on response need, respondent, risk, and issue definitions. A completed model evaluation on all 23 has not been verified; no overall accuracy or real time-saving result is claimed. The proposed 20% and 25% improvements remain hypotheses. Full source paths, reproducibility details, and limitations appear in this repository note.
