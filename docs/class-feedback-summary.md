# Class feedback summary: first two demos

**Team 5 — GC and subcontractor coordination**
Prepared October 29, 2026 with LLM assistance.

## Sources and scope

This summary uses Vikram's two posts in the course Discord `team-5-gc` channel. They summarize classmates' reviews and include the TA's recommendations. The individual peer-feedback forms were not reviewed for this document; the counts below are reported in the posts.

| Demo | Feedback posted | Reported review counts | Source |
| --- | --- | --- | --- |
| Demo 1: RFI review | October 22, 2026, 1:17 PM | 16 reviews; 11 found the test clearly falsifiable | [Discord feedback](https://discord.com/channels/1549862675151069258/1560752270251925565/1562922762845032651) |
| Demo 2: RFI conflict detection and routing | October 26, 2026, 12:47 PM | 14 reviews; four highlighted the failure diagnostics as their favorite part | [Discord feedback](https://discord.com/channels/1549862675151069258/1560752270251925565/1564364947557843096) |

Times are in America/Los_Angeles. This LLM-generated summary was checked against the linked posts. Suggested next steps are future work, not completed fixes or measured improvements.

## Demo 1

### What worked

The synthetic cases and answer key gave reviewers a clear way to see whether the agent was right or wrong. Reviewers also appreciated our openness about a failure: the agent used a broad flag where a more specific one applied.

### Main concerns

- **Our thesis numbers were still untested.** Flagging problems in synthetic RFIs did not demonstrate a 20% reduction in response time or a 25% reduction in clarification or resubmission cycles.
- **Scoring needed a clearer explanation.** Reviewers struggled to describe how accuracy was calculated and whether we were grading the agent's process, its final output, or both.
- **Labels were sometimes too general.** Finding a problem did not necessarily mean describing it precisely enough for the reviewer.

### Suggested next steps

Vikram recommended choosing one thesis metric to measure, or clearly stating that it was outside the quarter's scope. For resubmissions, he suggested asking someone outside the team whether a flagged-and-corrected RFI contained enough information to avoid being sent back, using criteria written in advance. He also recommended tracking how often the agent chooses a general flag when a specific one applies.

## Demo 2

### What worked

- **Failure analysis stood out.** Reviewers valued the explanation of a system-design cause behind the labeling problem and what we intended to change.
- **The evaluation setup received positive feedback.** It included ten structured cases, an 80% success target set before testing, a separate answer key, and two recorded runs. The 80% figure was a target, not a confirmed overall score.
- **The interactive interface and plan to involve a real GC role received positive mentions.**

### Main concerns

- **The broad-label problem remained.** Explaining the cause did not establish that it had been fixed.
- **More evidence was needed.** Reviewers wanted more actual test outputs, more realistic examples, and comparisons using different data.
- **Ten cases were a small sample.** One case changes a ten-case score by ten percentage points. Vikram recommended expanding to 40–50 cases before the next demo.

### Suggested next steps

For Demo 3, measure the rate of overly general labels and compare it across versions. Expand and vary the cases, show representative outputs, and continue connecting the interface to a realistic GC workflow.

## Takeaway across both demos

The feedback supports our separate answer key, repeated runs, and honest failure reporting. It also shows that we need clearer scoring, more precise labels, and stronger evidence connecting our tool to coordination outcomes. Neither feedback post validates the 20% response-time or 25% clarification/resubmission targets. An independent review of original and corrected RFIs could help test the resubmission claim.
