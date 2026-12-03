# Public RFI metadata for Team 5

Metadata prepared October 6, 2026. Guide updated October 8, 2026. These files contain factual metadata for the two selected public RFI collections. Original questions and answers remain in the linked source documents.

- [Lee-Whedon metadata](lee-whedon-july3-metadata.csv): 11 distinct RFI bundles in the July 3, 2025 prebid snapshot.
- [Willis ISD metadata](willis-isd-rfi-metadata.csv): six populated preconstruction entries in the September 24, 2024 log.

There are 17 unique curated record IDs across two projects. Some bundles contain multiple questions, so the ID count is not a count of individual questions. Blank cells mean **unknown or unavailable**, not zero. Zero elapsed calendar days means a readable same-day date pair.

See the [current source inventory](../sources.json), [project lens](../../docs/project-lens.md), and [data dictionary](../../docs/data-dictionary.md). The [San Bruno archive](../archive/san-bruno/) contains an earlier exploratory candidate and is excluded from these 17 IDs.

## Provenance

**Lee-Whedon Memorial Library, project 20223440.0003.** Publisher: Passero Associates. Source: [July 3 prebid RFI log](https://www.passero.com/files/DTW8jv/LW%20PRFI%20Log%2007032025.pdf), PDF pages 1–3. Relevant dates on pages 2 and 3 were checked against rendered pages because text extraction omitted date cells. Sources were accessed October 6, 2026.

Later versions are separate source documents and are not extra observations: [July 7 revised log](https://www.passero.com/files/pYVe56/LW%20PRFI%20Log%2007072025.pdf), [Addendum 3](https://www.passero.com/files/0sgvKO/2025-07-07%20LWL%20Addendum%203.pdf).

The July 7 standalone log has four PDF pages. Addendum 3 has nine PDF pages: page 1 explains response corrections and an omitted-question issue, while pages 2–4 contain the RFI log. The standalone fourth page contains continuation material rather than an additional RFI ID. Use the July 3 CSV as the metadata base and the July 7 documents as version context.

**Willis ISD Multi-Campus HVAC Renovation.** Owner/publisher: Willis Independent School District. Engineer: EMA Engineering & Consulting. Source: [September 24, 2024 preconstruction RFI log](https://resources.finalsite.net/images/v1727268413/willisisdorg/tgj49gcix5unho6osqph/MultiCampusHVACRFILog.pdf), PDF page 1. [Official project page](https://www.willisisd.org/about/news/article/~board/important-announcements/post/current-bid-willis-isd-multi-campus-hvac-csp) supplies the original drawings, specifications, and addenda. Sources were accessed October 6, 2026.

Supporting Willis documents are the [331-page project manual](https://www.willisisd.org/fs/resource-manager/view/fb2903e3-8070-4fd2-bedb-f3e7e7bb55a1), [14-page Cannan drawing set](https://www.willisisd.org/fs/resource-manager/view/2322c2fa-7722-4b8b-a84c-7e08998840ad), [one-page corrected mechanical schedule](https://www.willisisd.org/fs/resource-manager/view/68d40d29-bcbe-4726-bea0-2fb74dfca21d), and [Addendum 3 cover](https://resources.finalsite.net/images/v1727268413/willisisdorg/lkemhbk2xabceziehgnf/ADDENDUM3Nar.pdf). Drawing MH8.1C is PDF page 9 of the Cannan set. This page location is a researcher document match; the RFI's original drawing-reference cell is blank. Page numbers throughout this guide refer to one-based PDF pages rather than printed section page labels.

No explicit open-data redistribution license was identified in these source documents. The files contain limited factual metadata with attribution. Readers should open the originals for complete questions, answers, and drawings.

## Field definitions

| Column | Meaning |
| --- | --- |
| `record_ID` | Curated unique project-specific identifier. |
| `project` | Project name. Keep projects separate in analysis. |
| `original_ID` | Original RFI number or ID, kept as text. |
| `original_discipline` | Original Willis discipline, which disambiguates repeated row numbers. Blank for library because no separate discipline field exists. |
| `source_page` | One-based PDF page number. |
| `source_snapshot_date` | Date printed for the source snapshot; not a record's submitted date. |
| `received_or_submitted_date_raw` | Original printed date text. Embedded newline in malformed PRFI-09 is preserved in quoted CSV. |
| `received_or_submitted_date_iso` | Readable, unambiguous date normalized to `YYYY-MM-DD`. Blank if unclear. |
| `received_or_submitted_date_semantics` | Original label: library received date or Willis submitted date. |
| `closed_or_response_date_raw` | Original printed close/response date. |
| `closed_or_response_date_iso` | Date normalized to `YYYY-MM-DD`. |
| `closed_or_response_date_semantics` | Original label: library closed date or Willis response date. |
| `reported_total_days` | Days shown in the library source, preserved without correction. Blank for Willis because the log has no reported duration field. |
| `derived_elapsed_calendar_days` | Exclusive difference between the two readable normalized dates, in calendar days. |
| `back_and_forth_rounds` | Unavailable in both corpora. All values are blank/unknown. |
| `gc_forwarded_date_iso` | Unavailable in both corpora. All values are blank/unknown. |
| `quality_notes` | Source issues and curation notes. |
| `source_url` | Direct link to the original PDF. |
| `drawing_refs_in_record` | Drawing identifiers explicitly found in the question or answer, separated by semicolons. Formatting is preserved. Blank means no explicit identifier extracted, not that drawings were irrelevant. |
| `spec_refs_in_record` | Explicit specification section identifiers in question or answer, separated by semicolons. Formatting is preserved. |
| `related_rfi_refs_in_response` | Earlier RFI identifiers explicitly cited in the answer. This is a reference relationship, not a validated duplicate label. |

## Transformations and quality issues

Derived interval = `closed_or_response_date_iso - received_or_submitted_date_iso` at midnight UTC, divided by 86,400,000 milliseconds. This produces a date difference, not working days or proven production delay. It uses no holiday assumptions. There are 16 readable date pairs and one unknown pair.

Reproduce and verify the stored derived values with `npm run intervals -- --check`. Save a deterministic, source-linked [report](../prepared/public/interval-report.json) with `npm run intervals -- --out data/prepared/public/interval-report.json`; see the [script guide](../../scripts/README.md#reproduce-public-date-intervals). Source CSVs and their raw dates are not rewritten.

Library PRFI-09 prints `6/30/2502` with `5` on the next line. Its parsed received date and derived interval remain blank. June 30, 2025 may be intended, but that correction has not been treated as observed fact.

The library's reported days are inconsistent with a single date-difference convention. PRFI-11 has readable dates June 23 and July 3, a ten-day difference, but the source reports one day. Both values remain visible. July 7 revisions change some answers and dates and omit some received-date cells. They must not be appended as new RFIs or silently merged into this July 3 metadata.

Willis row numbers repeat across General, Mechanical, and Electrical. Curated IDs incorporate discipline to preserve six distinct observations. Empty discipline sections and blank rows in the source are excluded.

Drawing/specification identifiers in the library file were manually extracted from the original question and answer. Willis entries do not provide populated drawing/specification identifier columns. Its Mechanical 1 example can be linked by separate researcher annotation to MH8.1C and the corrected mechanical schedule, but this inferred document match is not recorded as an original RFI citation. Keep source citations and researcher document matches distinct.

## Interpretation limits

Both datasets are prebid/preconstruction proxies for clarification and document coordination. They do not observe construction-stage subcontractor-to-GC-to-design-team routing. A received date does not establish original sent time, and a closed date does not establish first-answer time. Complete message histories, follow-up rounds, approval timestamps, GC forwarding events, cost impacts, and AI outcomes are unavailable.

The files support descriptive metadata and source-linked examples. They cannot establish that an AI system reduced waiting, follow-up, or costs. Proposed 20–30 synthetic demonstration scenarios must be labeled and stored separately, with their assumptions and generation method documented.
