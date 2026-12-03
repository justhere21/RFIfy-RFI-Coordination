# Project lens: San Bruno Recreation and Aquatics Center

Status: archived candidate. The active team lens is Lee-Whedon Memorial Library and Willis ISD Multi-Campus HVAC Renovation. Public sources for this earlier candidate were verified October 4, 2026.

## Text to paste into the team document

We propose the San Bruno Recreation and Aquatics Center in California as our project lens. The City's project acceptance form records final completion in February 2025 (City of San Bruno, 2025, p. 145). The owner is the City of San Bruno, the construction contractor is Lathrop Construction, and Griffin Structures provided construction management and inspection services. Group 4 is identified as the design consultant in the same packet (pp. 144–146).

Public construction updates offer examples of coordination issues. The March 28, 2023 report identifies RFI 245/245.1/245.2 as wall revisions involving plumbing accommodation (City of San Bruno, 2023, pp. 24–25). These summaries provide realistic scenarios for our proposed GC completeness check and shared status view. They do not establish that this project's GC forwarded incomplete RFIs or that status visibility caused delays.

We will use the public documents to anchor scenario content. If individual RFI logs are unavailable, we propose separately labeled simulated submissions, communications, and workflow events. This would allow us to test our prototype in a controlled setting, but would not measure this project's historical RFI response times or establish field effectiveness.

## Available and missing data

| Data needed | Verified availability | Consequence for our experiment |
| --- | --- | --- |
| Finished public project and project parties | Completion packet, pp. 144–146 | Establishes project context |
| Individual RFI identifiers and issue topics | Selected entries in the March 2023 potential change order report, p. 24 | Can seed scenarios; not a complete RFI register |
| Selected issue/solution narrative | RFI 245 group, p. 25 | Supports a realistic coordination scenario |
| Aggregate RFI and submittal status | January 2022 update, p. 5: 119 of 137 RFIs resolved; 148 of 177 submittals reviewed | Descriptive snapshot only; no individual latency calculation |
| Drawing references and locations | Floor plans A2.3-1 and A2.3-2 reproduced in a 2026 janitorial RFP, PDF pp. 47–48 | Limited reference/location context; not the complete construction drawing set |
| Complete technical specifications and linked drawing revisions for each RFI | Not found in verified sources | Cannot reliably adjudicate technical correctness or original document ambiguity |
| Original RFI question, GC pre-check, attachments, complete answer | Not found | Needed for completeness labels and realistic original threads |
| Sender, recipient, routing history, current action owner | Not found at individual RFI level | Needed to study handoff failures and visibility |
| Sent, routed, returned, first-response, final-response and closure timestamps | Not found | Historical waiting times cannot be computed |
| Clarification messages and reason for each return | Not found | Historical follow-up rounds cannot be counted |
| Who could view each status and when they viewed it | Not found | Cannot establish the proposed visibility mechanism historically |

“Not found” describes the reviewed public evidence; it does not claim that the City or project team lacks these records.

The floor-plan source is a later janitorial procurement document. Its service requirements are not the original construction specifications. The plan sheets are not assumed to be current as-built drawings.

## Proposed synthetic-data approach

Create an initial set of 20–30 fictional RFI scenarios spanning complete submissions, missing locations, missing supporting references, unavailable referenced sheets, unclear questions, and unclear next-action ownership. Use public issue topics only as anchors; identify invented details explicitly. Include complete control cases so the agent is tested for unnecessary flagging as well as missed omissions.

For each scenario, store a canonical complete submission and a deliberately degraded version, an expected missing-information label, role assignments, and source availability. Have a teammate review the labels against an agreed intake checklist. The checklist should assess whether information is sufficient for routing; it must not treat an unavailable source as proof of a design error.

Compare four conditions: baseline, pre-check only, shared status only, and both. This separates the effects of the two proposed interventions. Counterbalance case assignments across participants so repeating a case does not teach its answer. Keep scripted response delays equal across conditions. Measure observed task completion time in the exercise separately from simulated waiting time. Pre-check errors, clarification cycles, and identification of the next responsible party are useful outcomes.

If workflow waiting times are assigned by a simulator, report them as assumptions or sensitivity analysis. Do not program shorter delays into the AI condition and then present that as evidence of benefit. A small classroom study supports prototype evaluation, not a general causal claim about the construction industry.

## Office-hour issue to resolve

Is a completed public project with partial RFI summaries plus an explicitly labeled workflow simulation acceptable as the project lens, or does the course require original individual RFI threads and timestamps?

## References

City of San Bruno. (2022, January 19). *San Bruno Recreation & Aquatic Center: Advisory committee update* [Presentation]. https://www.sanbrunocable.com/DocumentCenter/View/2858

City of San Bruno. (2023, March 28). *San Bruno Recreation & Aquatic Center: City council update* [Presentation]. https://www.sanbruno.ca.gov/DocumentCenter/View/4686/RAC-CC-Update-03-28-23-FINAL

City of San Bruno. (2025, February 25). *City council agenda packet* (Recreation and Aquatics Center completion item, pp. 139–146). https://www.sanbruno.ca.gov/AgendaCenter/ViewFile/Agenda/_02252025-2295

City of San Bruno. (2026, April 10). *Request for proposals: Janitorial services, Recreation & Aquatic Center (RAC)* (Floor-plan attachments, pp. 47–48). https://www.sanbruno.ca.gov/DocumentCenter/View/8801

These are project-source references. Add actual course readings and the team's RFI Lab finding to the thesis section; neither has been invented here.
