# RFI data dictionary

## Current public metadata

The [public RFI collection README](../data/public-rfi/README.md) records sources, curation methods, and quality issues. Both current CSVs use the same **21-column schema**:

- `lee-whedon-july3-metadata.csv`: 11 Lee-Whedon Memorial Library RFI bundles from the July 3, 2025 prebid snapshot.
- `willis-isd-rfi-metadata.csv`: six populated Willis ISD Multi-Campus HVAC Renovation entries from the September 24, 2024 preconstruction log.

The 17 curated IDs are distinct records across two projects, not a count of individual questions. The July 7 Lee-Whedon log is a separate source version, not additional unique RFIs. Full question-and-answer text is not reproduced in these CSVs.

Blank CSV cells mean **unknown or unavailable**, not zero. A zero calculated interval means a readable same-day date pair. Preserve raw values alongside parsed or derived values.

| Actual CSV column | Meaning and availability |
| --- | --- |
| `record_ID` | Curated unique project-specific key. Willis keys include discipline because original numbers repeat. |
| `project` | Project name. Keep unrelated projects and their document corpora separate. |
| `original_ID` | Original RFI number or identifier, preserved as text. |
| `original_discipline` | Discipline printed in the Willis log. Blank for Lee-Whedon, which has no separate discipline field. |
| `source_page` | One-based page number in the source PDF. |
| `source_snapshot_date` | Source snapshot date in `YYYY-MM-DD`; not a submission or workflow-event date. |
| `received_or_submitted_date_raw` | Original printed received/submitted date. Preserve malformed text and embedded line breaks. |
| `received_or_submitted_date_iso` | Unambiguous date normalized to `YYYY-MM-DD`; blank when unclear. |
| `received_or_submitted_date_semantics` | Original meaning: Lee-Whedon received date or Willis submitted date. |
| `closed_or_response_date_raw` | Original printed closed/response date. |
| `closed_or_response_date_iso` | Readable closed/response date normalized to `YYYY-MM-DD`. |
| `closed_or_response_date_semantics` | Original meaning: Lee-Whedon closed date or Willis response date. |
| `reported_total_days` | Duration printed in Lee-Whedon, without correction. Blank for Willis because its log has no reported duration field. |
| `derived_elapsed_calendar_days` | Later date minus earlier date, calculated only for readable normalized pairs. Calendar days, not working days or proven project delay. |
| `back_and_forth_rounds` | Unavailable in both collections. All current values are blank. |
| `gc_forwarded_date_iso` | Unavailable in both collections. All current values are blank. |
| `quality_notes` | Source anomalies and curation notes; keep uncertainty visible. |
| `source_url` | Direct link to the original source PDF. |
| `drawing_refs_in_record` | Drawing identifiers explicitly found in source question/answer text, separated by semicolons. Blank means none extracted, not that no drawing was relevant. |
| `spec_refs_in_record` | Explicit specification identifiers in source question/answer text, separated by semicolons. Preserve formatting. |
| `related_rfi_refs_in_response` | Earlier RFI identifiers explicitly cited in an answer. A reference relationship is not a validated duplicate label. |

Current CSV document references are source citations. Researcher matches, such as Willis Mechanical 1 to MH8.1C and the corrected schedule, belong in a separate annotation with evidence and reviewer decisions; do not relabel them as original citations. Full GC event histories, approvals, cost records, and AI outcomes are unavailable here.

## Proposed RFI record

The fields below describe future partner collection or the proposed **20–30 synthetic scenarios**. They are not additional observed columns in the public CSVs. Store RFIs, document-link annotations, and workflow events separately: one RFI can have many messages and state changes.

| Field | Meaning |
| --- | --- |
| `rfi_id`, `project_id` | Stable identifiers; preserve the relationship to `record_ID` for public examples |
| `provenance` | `observed_public`, `authorized_partner`, or `synthetic`; distinguish derived fields and researcher annotations from observed values |
| `source_id`, `source_page`, `source_snapshot_date` | Source document, evidence location, and version; null for wholly synthetic values |
| `question_text`, `requested_decision` | Full question and what decision is needed |
| `trade`, `location` | Discipline, building/level/room/grid as applicable |
| `drawing_refs` | Sheet/detail IDs and revisions; include availability and source-versus-annotation provenance |
| `spec_refs` | Specification section/paragraph and edition/revision; include availability and provenance |
| `attachments` | Photo/sketch/document inventory and accessible references |
| `originator_role`, `reviewer_role`, `design_discipline` | Parties involved; use role aliases for simulated records |
| `priority`, `needed_by_at` | Urgency and requested decision date; not the same as sent date |
| `checklist_version`, `completeness_labels` | Agreed intake criteria and human-reviewed missing items |
| `return_reasons` | Missing information, unavailable reference, design clarification, wrong recipient, etc. |
| `first_substantive_answer_at`, `final_answer`, `accepted_resolution_at`, `closed_at` | Separate first answer, accepted resolution, and administrative closure; do not infer them from one public date |
| `conflict_labels`, `related_rfi_ids` | Reviewed conflicts and related/repeated-question candidates; preserve cited evidence and reviewer decisions |
| `experiment_condition`, `case_group` | Condition and matched scenario family |

Document-link annotations should record `rfi_id`, `document_id`, `document_version`, `relationship_type`, `evidence_source`, `evidence_page`, `provenance`, and `reviewer_decision`. Keep explicit citations, inferred matches, and AI suggestions distinguishable.

## Proposed event record

`event_id`, `rfi_id`, `occurred_at`, `event_type`, `actor_role`, `from_role`, `to_role`, `status_before`, `status_after`, `next_action_owner`, `message_text`, `reason`, `visible_to_roles`, `provenance`, `source_id`.

Suggested event types: `submitted`, `gc_received`, `gc_reviewed`, `returned_for_information`, `resubmitted`, `routed_to_design`, `acknowledged`, `substantively_answered`, `resolution_accepted`, `closed`, `owner_assigned`, `status_viewed`, and `approval_decided`. An approval event identifies the reviewer, proposed action, and decision. A suggestion alone is not approval.

Record timestamp timezone and evidence where available; preserve ordering. Distinguish event time from extraction or publication time. Do not manufacture timestamps from date-only public metadata.

## Measurement rules

- **Public date interval:** calculate `closed_or_response_date_iso - received_or_submitted_date_iso` as an exclusive calendar-date difference. Midnight UTC is only the calculation convention, not an observed event time. Report Lee-Whedon received-to-closed and Willis submitted-to-response separately. Neither interval establishes construction-stage GC processing or first-answer time.
- **Date quality:** there are 16 readable pairs and one unknown pair. Leave Lee-Whedon PRFI-09's malformed received date unparsed. Preserve `reported_total_days` separately from derived intervals, including discrepancies such as PRFI-11. Do not silently merge July 7 revisions into July 3 records.
- **Clarification cycle:** one explicit return for additional information followed by a linked resubmission. Complete counts are unavailable in the public collection; do not infer cycles from ID suffixes, revised snapshots, or related-RFI references.
- **GC processing interval:** GC receipt to routing to the design team. Split active review and idle time only with supporting event evidence. The public collection has no GC forwarding events.
- **Design response interval:** routing to the design team to its first substantive answer. Acknowledgement is separate. A public closed date does not establish either time.
- **End-to-end resolution:** initial submission to accepted resolution. Report administrative closure separately when known.
- **Pre-check quality:** compare missing-information, conflict, and related-RFI flags with human-reviewed annotations; report citation correctness, false positives, and false negatives.
- **Linked-record task:** measure whether a reviewer finds the supporting artifact and relevant version; separate source citations from researcher or AI suggestions.
- **Shared visibility:** accuracy and participant time for identifying state and next-action owner. Visibility permission does not establish viewing. Historical owner and approval states remain unknown here.
- **Missing values and cost:** retain unknown historical fields as blank/null. Do not estimate GC events, approvals, or cost effects from schedules, snapshot dates, or page counts.
- **Simulation and findings:** store synthetic cases separately with generation method and assumptions. Distinguish assigned delays from observed participant task time. The 20–30 scenarios are proposed; no AI benefit, reduced waiting time, or construction-cost saving has been measured.
