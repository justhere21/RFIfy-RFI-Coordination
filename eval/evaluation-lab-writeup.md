# Demo #2 Evaluation Lab Write-Up

Our Demo #2 agent compares RFIs with daily site logs and tracks who should review them. For this demo, we’re mainly testing whether our agent can successfully and correctly label conflicts, assign status, and route each item to the appropriate individual. Our initial success target that we set before testing, was 8 out of 10 correct items.

So we ran the same 10 cases twice and we found that both agent runs generated identical outputs. Based on the current comparison with the manual summaries and at the basic conflict/no-conflict level, the agent correctly flagged all eight cases containing a problem and left TC-01 and TC-04 unflagged. Reviewer assignment matched the manual assessment on 9 out of 10 cases in both runs. However, a full-item score has not yet been finalized because the agent’s output labels do not map directly to several answer-key categories. The simple-way score also still needs to be confirmed.

The main failure/review groups were: different reviewer assignment (1 case), broad conflict labels (6 cases), and an added cost-impact flag requiring review (1 case). These findings cover seven distinct cases because TC-03 appears in more than one group.

In terms of the crossed-a-line count, it is currently not assessable from the summary table because the full responses still need to be reviewed for invented references, unauthorized decisions, or bypassed contractual channels.

Overall, the agent consistently detected whether a problem was present and showed strong routing agreement, but exact conflict classification still needs improvement. Next, we would clarify routing rules and expand the output vocabulary so safety, structural, HVAC, and height issues can be represented more precisely.


## Team Contributions

- Angie completed Steps 1 and 2.
- Ase completed Step 3.
- Louis completed Step 4.
- Emma completed Step 5.