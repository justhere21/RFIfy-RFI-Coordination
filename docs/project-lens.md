# Project lens: public RFI records and data justification

Active team lens: Lee-Whedon Memorial Library and Willis ISD Multi-Campus HVAC Renovation. Updated October 8, 2026.

## Project lens text

Our project examines whether AI pre-checks and a shared status view can help people prepare, route, and track construction Requests for Information (RFIs). We will use two public collections of real clarification records: the Lee-Whedon Memorial Library project in New York and the Willis Independent School District multi-campus HVAC renovation in Texas. Together, they provide 17 distinct RFI IDs across two separate projects. These records come from the prebid or preconstruction stage. They offer a practical project lens for clarification work, while construction-stage subcontractor-to-GC routing remains outside the observed data.

The main collection is Passero Associates' Lee-Whedon prebid RFI log, published in July 2025. Its 11 entries include an ID, subject, question, answer, received date, closed date, and reported total days. Many entries combine several questions. We retain the July 3 and July 7 versions separately and link each record to its source page. These snapshots are revisions of the same 11 RFIs, not additional observations. The examples include answers that refer to earlier RFIs, questions about drawing and specification inconsistencies, and revised answers documented in Addendum 3 (Passero Associates, 2025a, 2025b, 2025c). These features connect directly to our planned related-question search, pre-check, and document-linking demonstrations.

The second collection contains six populated entries in the Willis ISD preconstruction RFI log. It supplies discipline, description, submitted date, response date, and answer. The district also publishes the associated drawings, project manual, and addenda. This gives us a small source-grounding example where a question about mechanical schedule notes can be checked against the original and corrected documents (Willis Independent School District, 2024a, 2024b). We keep the two projects separate and add project and discipline identifiers because original row numbers can repeat across disciplines.

We found these records by searching for public RFI logs and checking documents on the project consultant's and district's websites. Our local metadata tables preserve raw dates, source URLs, page numbers, and snapshot dates. We calculate elapsed calendar days only when both relevant dates are readable. Received dates and closed dates keep their original meanings. They are not assumed to be the subcontractor's sent time or the first answer time. The library log contains a malformed date and inconsistent reported durations, so those issues remain visible and uncertain parsed values remain blank.

These collections do not provide complete message threads, follow-up rounds, GC forwarding events, approval histories, or an AI comparison. Missing fields remain unknown. For the workflow demonstrations, we propose 20–30 clearly labeled synthetic scenarios that vary missing references, related questions, document versions, and responsibility for the next action. Fabricated stage events will stay separate from public records. A human reviewer will evaluate suggested relationships and citations and approve any proposed routing or response.

The public records support realistic examples and descriptive baseline intervals. The synthetic scenarios support controlled comparisons of citation correctness, missed information, and task completion steps. We have not measured a reduction in waiting time, follow-up questions, or project cost. The thesis therefore remains a hypothesis to evaluate through a controlled demonstration and, later, construction-stage partner data.

## Repository data

- [Lee-Whedon July 3 metadata CSV](../data/public-rfi/lee-whedon-july3-metadata.csv)
- [Willis ISD metadata CSV](../data/public-rfi/willis-isd-rfi-metadata.csv)
- [Provenance, field definitions, and quality notes](../data/public-rfi/README.md)
- [Source inventory and supporting documents](../data/sources.json)
- [Four demo concepts](demo-plan.md)

## References

Passero Associates. (2025a, July 3). *Lee-Whedon Memorial Library: Prebid RFI log* [PDF]. https://www.passero.com/files/DTW8jv/LW%20PRFI%20Log%2007032025.pdf

Passero Associates. (2025b, July 7). *Lee-Whedon Memorial Library: Prebid RFI log* [Revised PDF]. https://www.passero.com/files/pYVe56/LW%20PRFI%20Log%2007072025.pdf

Passero Associates. (2025c, July 7). *Lee-Whedon Memorial Library: Addendum 3* [PDF]. https://www.passero.com/files/0sgvKO/2025-07-07%20LWL%20Addendum%203.pdf

Willis Independent School District. (2024a, September 24). *Multi-campus HVAC renovation: Pre-construction RFI log* [PDF]. https://resources.finalsite.net/images/v1727268413/willisisdorg/tgj49gcix5unho6osqph/MultiCampusHVACRFILog.pdf

Willis Independent School District. (2024b, September 9). *Closed bid: Willis ISD multi-campus HVAC CSP*. https://www.willisisd.org/about/news/article/~board/important-announcements/post/current-bid-willis-isd-multi-campus-hvac-csp
