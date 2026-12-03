# Demo note

Reviewed October 15, 2026. The note below matches the current [10/16 shared-document note](https://docs.google.com/document/d/1joIemOwicCKzblRu5HxrWZ8IHJ0tg_8Nd-k2Cllz11g/edit?tab=t.gwizvc80a7z1). Supporting data claims and limits are documented in the [data justification](data-justification.md).

**What it tests**

Our thesis is that RFI delays come partly from weak checking as a question travels from the subcontractor to the general contractor (GC) and then to the design team. RFIs may reach the designers with some information missing, unclear questions, or repeated. It could be missing location, no drawing or spec numbers, or a question someone already asked. This demo tests one part of our idea, “can an AI catch these problems before the question reaches the design team?”

To test this, our agent is designed to read RFIs, emails, and meeting notes and return structured triage: possible issues, who should act next, a due date, and possible contract risk. Its suggestions still require human review. Ultimately, a person from the team makes the final decision.

**How to test**

We prepared 23 synthetic cases: 15 RFIs, four emails, and four meeting-minute records. They cover missing information, unsupported attachments, related questions, and possible document conflicts. The scripts keep model inputs separate from source answers and record source files and validation warnings. Offline checks confirm 23 valid inputs and 23 separate answer records, with no conversion failures. This verifies data preparation; it does not measure model accuracy. The source labels still need final agreement on response need, respondent, risk, and issue definitions. To evaluate the agent, we will compare its flags with agreed labels and report caught, missed, and false-flag counts, issue precision/recall, and clearly defined field-level accuracy. Ase's currently published evaluator defaults to a separate 15-case sample set, so a completed run on the prepared 23-case batch has not been verified. No full-batch accuracy score is claimed here. The demo tests detection of information-quality problems that may contribute to clarification, while a person retains routing and approval authority. It does not establish a reduction in real project response time or clarification cycles; the proposed 20% and 25% improvements remain hypotheses.
