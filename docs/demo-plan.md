# Four-demo plan

This plan follows the order in the team's shared document. The demos are proposed experiments; no reduction in waiting time, follow-up questions, or construction cost has been measured.

## Data foundation

The two selected projects supply **17 distinct curated RFI record IDs**:

- **Lee-Whedon Memorial Library:** 11 RFI bundles from the July 3, 2025 prebid log. The July 7 log and Addendum 3 are separate document versions of the same project, not 11 additional RFIs. Some bundles contain several questions.
- **Willis ISD Multi-Campus HVAC Renovation:** six populated entries from the September 24, 2024 preconstruction log. Associated public documents include the 14-page Cannan drawing set, a 331-page project manual, and a corrected mechanical schedule.

See the [public metadata and source notes](../data/public-rfi/README.md) and [data dictionary](data-dictionary.md). Keep project identity, original IDs, source pages, and document versions visible. The CSVs contain limited metadata; consult the linked source documents for complete questions and answers.

These records do not observe a complete construction-stage subcontractor-to-GC-to-design-team workflow. GC forwarding events, follow-up rounds, current owners, approval histories, cost effects, and AI outcomes are unavailable. Missing values remain unknown.

## 1. Measure RFI intervals and follow-ups

**Question:** What do the available records show about clarification intervals, and which additional events are needed to measure follow-ups?

Use readable date pairs to describe elapsed calendar days, preserving each project's labels: Lee-Whedon received-to-closed and Willis submitted-to-response. The current metadata has 16 readable date pairs and one unknown pair. Preserve reported library durations separately from calculated differences; do not silently reconcile inconsistent values or repair malformed dates.

The public records cannot establish GC processing time, first-answer time, or complete clarification cycles. Demonstrate those measurements with separately labeled synthetic event sequences containing explicit submission, return, resubmission, routing, answer, and closure events. Count a follow-up cycle only when a return and resubmission are linked. Report descriptive public intervals and simulated workflow measures separately.

## 2. AI flags for missing information, conflicts, and related RFIs

**Question:** Can a reviewed pre-check identify missing context, drawing/specification conflicts, and potentially repeated or related questions?

Use source-linked examples, such as Lee-Whedon PRFI-05's drawing/specification conflict and PRFI-07's reference to PRFI-02. Willis's mechanical question and original/corrected schedule provide another grounded comparison. An explicit related-RFI citation establishes a reference relationship, not a duplicate label.

Proposed synthetic cases vary missing location details, unavailable attachments, incomplete references, related questions, and conflicting document versions. Each AI flag should show its reason and evidence. A human reviewer validates the flag and decides the next action. Evaluate citation correctness, false positives, false negatives, and related-record retrieval against human annotations; these results have not yet been measured.

## 3. Linked RFI and document records

**Question:** Can users follow an RFI to relevant artifacts and identify which version supports an answer?

Link RFIs to dated answers, drawings, specification sections, and addenda within the same project. Lee-Whedon's two log snapshots and Addendum 3 support answer-version comparison. Willis's original and corrected mechanical schedules support a document-version example. Keep identifiers explicitly cited in the source separate from researcher-annotated matches, including the Willis Mechanical 1 match to MH8.1C.

Show source availability and provenance for every link. Do not imply that full Lee-Whedon bid drawings are freely available, or invent links to uncollected change orders, daily reports, inspection records, or cost records. Evaluate whether reviewers can locate the supporting artifact and relevant version; no performance improvement is established yet.

## 4. Shared status, current owner, and human approval

**Question:** Can a shared view help participants identify an RFI's state, responsibility for the next action, and required approval?

Use clearly labeled synthetic events to illustrate GC, subcontractor, design-team, and owner roles. Display status, current next-action owner, handoff history, source context, and human decisions. Neither real project's log supplies a complete event or approval history for reconstructing this view.

Suggestions to route, request clarification, or escalate remain reviewable proposals. Record the reviewer and decision before treating an action as approved. Evaluate state/owner identification accuracy and observed participant task time separately from assigned simulation delays.

## Proposed scenario set and comparison

We propose **20–30 synthetic scenarios**, stored separately from real metadata and labeled with their generation method and assumptions. This set is not a completed or measured dataset. Preserve the same case family across baseline, pre-check-only, shared-view-only, and combined conditions where a controlled comparison is appropriate.

Measure only outcomes supported by collected events or participant observations. Technical design answers and binding project decisions remain with authorized professionals. Preserve source citations, AI suggestions, and human decisions in an audit trail.
