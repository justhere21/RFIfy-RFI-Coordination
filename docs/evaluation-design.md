# Evaluation Design for RFI Triage Agent

## Purpose

This evaluation tests whether an AI-assisted RFI triage system can identify common information-quality and coordination problems before an RFI is routed further through the project team.

The evaluation focuses on whether the agent can recognize issues such as incomplete information, unclear questions, missing document references, related or duplicate RFIs, and possible drawing/specification conflicts.

The goal is not for the AI agent to make final design, contractual, or approval decisions. The agent only assists with triage and flags potential issues for human review.

## Relationship to the Team Schema

This evaluation design uses the team’s existing input and output schema.

The agent’s existing output includes:

- `item_id`
- `needs_response`
- `respond_from`
- `due_by`
- `contract_risk`
- `flags`
- `human_review_required`

The labeling rules in this document are intended to define the types of issues that can appear in the agent’s `flags` field.

The `expected_labels` used in the synthetic RFI dataset are human-reviewed ground-truth labels used only for evaluation. They are not required agent output fields.

## Thesis and Hypothesis

Our thesis is that RFI response time is partly driven by insufficient information validation at the GC routing stage and limited visibility into RFI status and ownership.

We hypothesize that an AI-assisted pre-routing review, combined with a shared RFI status view, could reduce average RFI response time by at least 20% and clarification or resubmission cycles by at least 25% compared with a conventional workflow.

These percentages are evaluation targets to be tested and should not be presented as measured results unless the project produces evidence supporting them.

## What the Agent Should Check

For each RFI, the agent should consider whether:

- The question is clear and answerable.
- A project location is provided when needed.
- Relevant drawing references are included when needed.
- Relevant specification references are included when needed.
- Supporting documentation or attachments are included when needed.
- The RFI appears related to or duplicative of an earlier RFI.
- There is a possible conflict between drawings, specifications, schedules, or other project information.
- The request is sufficiently complete for further routing.
- Human review is required before any final action is taken.

## Labeling Rules

The following labels may be used as expected human labels and may also map to values in the agent’s `flags` field.

### `INCOMPLETE`

Use when the RFI is missing information that is necessary to understand or evaluate the request.

Examples may include missing location, missing references, or missing supporting documentation.

### `UNCLEAR_QUESTION`

Use when the question is vague, overly broad, contains multiple unrelated questions, or does not clearly state what clarification is being requested.

### `MISSING_LOCATION`

Use when the relevant project location is necessary to understand the issue but is not provided.

### `MISSING_DRAWING_REFERENCE`

Use when the issue refers to project drawings but does not provide the relevant drawing reference.

### `MISSING_SPEC_REFERENCE`

Use when a specification reference would reasonably be required to understand the issue but none is provided.

### `MISSING_SUPPORTING_DOCUMENTATION`

Use when a photo, sketch, markup, attachment, or other supporting document is needed to understand the issue but is not included.

### `RELATED_OR_DUPLICATE`

Use when the RFI appears related to or potentially duplicative of an earlier RFI or other project record.

A related RFI should not automatically be treated as an exact duplicate. Human review may still be required.

### `POSSIBLE_CONFLICT`

Use when the RFI identifies or appears to involve conflicting information between drawings, specifications, schedules, or other project documents.

### `READY`

Use when the RFI is sufficiently clear and complete and no major information-quality issue is identified.

### `NEEDS_HUMAN_REVIEW`

Use when the RFI involves an issue that requires judgment from the GC, design team, engineer, or other authorized project staff.

## Suggested Agent Flag Values

The agent may return the following standardized values in the existing `flags` field:

- `incomplete`
- `unclear_question`
- `missing_location`
- `missing_drawing_reference`
- `missing_spec_reference`
- `missing_supporting_documentation`
- `related_or_duplicate`
- `possible_conflict`

The exact naming convention should remain consistent across the prompt, synthetic RFIs, and evaluation script.

## Synthetic RFI Ground Truth

Each synthetic RFI should include one or more human-reviewed expected labels for evaluation purposes.

Example:

```json
{
  "item_id": "rfi-001",
  "expected_labels": [
    "POSSIBLE_CONFLICT",
    "NEEDS_HUMAN_REVIEW"
  ]
}
```

The expected labels represent the human-defined ground truth for the test case.

The synthetic dataset should include a mixture of:

- Complete RFIs
- Incomplete RFIs
- Unclear questions
- Missing locations
- Missing drawing references
- Missing specification references
- Missing supporting documentation
- Related or duplicate RFIs
- Possible document conflicts
- Cases that should not be unnecessarily flagged

This variation is important so the agent is tested on both positive and negative cases.

## Evaluation Definitions

### Caught

A problem is considered caught when the agent correctly identifies an issue that is present in the human-reviewed expected labels.

For example:

Expected label:

`MISSING_DRAWING_REFERENCE`

Agent flag:

`missing_drawing_reference`

Result:

`Caught`

### Missed

A problem is considered missed when an issue is present in the human-reviewed expected labels, but the agent does not identify it.

For example:

Expected label:

`UNCLEAR_QUESTION`

The agent does not return:

`unclear_question`

Result:

`Missed`

### False Flag

A false flag occurs when the agent identifies a problem that the human-reviewed ground truth does not contain.

For example:

Expected label:

`READY`

Agent returns:

`missing_spec_reference`

Result:

`False Flag`

### Correct Pass

A correct pass occurs when an RFI is sufficiently clear and complete and the agent does not incorrectly identify unnecessary problems.

## Evaluation Method

The evaluation will compare the human-reviewed expected labels with the agent’s returned `flags`.

For each RFI, the team should record:

- Expected human labels
- Agent-generated flags
- Correctly caught issues
- Missed issues
- False flags
- Whether the agent correctly recognized whether a response was required
- Whether the agent identified an appropriate responding party
- Whether human review remained required

The evaluation should be performed across the full synthetic test set rather than relying on a single example.

## Measures

The evaluation may report:

- Total number of expected issues
- Total correctly caught issues
- Total missed issues
- Total false flags
- Percentage of expected issues correctly detected
- Accuracy of `needs_response`
- Accuracy of `respond_from`, where a clear expected responder exists
- Number of related or duplicate RFIs correctly identified
- Number of possible conflicts correctly identified
- Number of complete RFIs incorrectly flagged

These results should be treated as measured performance of the prototype on the synthetic evaluation dataset only.

## Routing Readiness

Routing readiness may be used as a human-reviewed evaluation concept even though it is not currently a required field in the team’s output schema.

For evaluation purposes, an RFI may be classified as:

- `READY`: The RFI is sufficiently clear and complete for further routing.
- `REVISE`: The RFI is missing information or is unclear enough that it should be corrected before routing.
- `REVIEW`: The RFI is understandable but involves a possible conflict, related record, or other issue requiring human judgment.

This classification can be used when reviewing the synthetic test cases without replacing the team’s existing output schema.

If the team later decides to include routing readiness directly in the agent output, this evaluation classification can be mapped to a future output field.

## Response Time and Clarification Hypothesis

The project thesis proposes that better pre-routing validation may reduce RFI response time and clarification or resubmission cycles.

However, the current synthetic evaluation does not by itself prove a reduction in real construction response time.

Unless sufficient workflow data or a controlled comparison is available, the proposed 20% reduction in response time and 25% reduction in clarification or resubmission cycles should remain hypotheses rather than reported findings.

The synthetic evaluation is intended to measure whether the agent can identify information-quality and coordination problems that could contribute to unnecessary clarification and delay.

## Human Review

The AI agent does not make final design, contractual, routing, or approval decisions.

Human reviewers remain responsible for confirming the agent’s flags, reviewing possible conflicts or related RFIs, and approving any final routing or project action.

The existing team output schema requires:

`human_review_required: true`

This should remain true for all agent outputs.

The agent is intended to support pre-routing review and information-quality checks, not replace the GC, design team, engineer, or other authorized project staff.

If the agent is uncertain about an issue, the item should be escalated for human review rather than treated as a final decision.