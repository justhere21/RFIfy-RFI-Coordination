# Data inventory

The current project lens uses **17 unique RFI IDs across two public projects**: 11 Lee-Whedon Memorial Library RFI bundles and six Willis ISD Multi-Campus HVAC Renovation entries. Both collections describe prebid or preconstruction clarification. Some RFI bundles contain several questions, so 17 IDs does not mean 17 individual questions.

## Current files

| File | Contents |
| --- | --- |
| [Lee-Whedon metadata](public-rfi/lee-whedon-july3-metadata.csv) | 11 IDs from the July 3, 2025 prebid log, with source pages, raw and normalized dates, reported and derived intervals, and extracted document references. |
| [Willis ISD metadata](public-rfi/willis-isd-rfi-metadata.csv) | Six populated entries from the September 24, 2024 preconstruction log. Project and discipline IDs distinguish repeated original row numbers. |
| [Public RFI guide](public-rfi/README.md) | Provenance, field definitions, date-quality issues, and interpretation limits. |
| [Source inventory](sources.json) | Primary URLs, research verification dates, page evidence, document roles, available fields, and limitations. |

The Lee-Whedon July 7 log and Addendum 3 provide revision context for the same project. They are not additional RFI observations. The Willis project manual, Cannan drawings, corrected mechanical schedule, and addenda provide source-grounding material. A researcher match between the Mechanical 1 RFI and drawing MH8.1C remains distinct from an original RFI citation.

## What the records support

The CSVs preserve factual metadata and point to the original questions and answers. Sixteen date pairs support an explicitly labeled elapsed calendar-date calculation. The malformed Lee-Whedon PRFI-09 date remains unparsed. Reported durations remain separate from derived intervals because the source uses inconsistent day counts.

Related RFI references, drawing references, and specification references can support retrieval and human-reviewed citation examples. Blank fields mean unknown or unavailable. The public records do not provide complete follow-up histories, GC forwarding events, approval timestamps, or observed AI outcomes. They cannot establish that AI reduced construction waiting time, clarification rounds, or cost.

See the [project lens](../docs/project-lens.md), [data dictionary](../docs/data-dictionary.md), [team overview](../docs/team-overview.md), and [web presence](../docs/team-web-presence.md) for the study framing, field semantics, and team context. The team's [published Data page](https://sites.google.com/view/gc-and-subcontractor-coordinat/data) describes the two collections and their relationship to the planned demonstrations.

## Historical candidate

The [San Bruno archive](archive/san-bruno/) preserves an earlier exploratory candidate: [original source inventory](archive/san-bruno/sources.json) and [public report summaries](archive/san-bruno/public-cases.json). These are historical discovery notes and are excluded from the current 17-ID dataset.

## Synthetic scenarios

The separately stored [synthetic sources](synthetic/README.md) now include Emma's 15 RFI cases and Angie's four email and four meeting-minute cases. Deterministic preparation creates a [23-case batch](prepared/README.md) with handoff input, source answers, a provenance manifest, and a validation report in separate files. Ase's different 15 smoke-test cases remain on his temporary branches, outside `main` and this prepared batch. None of these simulations are added to the public CSVs or counted among the 17 public RFI IDs.

The current Emma records supply synthetic dates, submitters, and disciplines; preparation preserves them without adding metadata defaults. The converter retains documented compatibility with the older RFI field format. Source labels still require team review. Keep future simulations, fabricated stage events, and controlled variants separate from observed public metadata and any partner records. See the [script guide](../scripts/README.md) for reproducible preparation and offline checks.

## Data-team intake

The [partner intake guide](partner/README.md), receipt template, and `prepare-partner` command support separately received structured JSON/CSV data explicitly declared `partner` in its receipt. The supplying data team need not be an outside company; authorship alone does not reclassify Emma's and Angie's synthetic cases or observed public records. Those sources retain their separate workflows. No actual partner records are included or claimed as received. Raw files, completed receipts, and prepared partner batches use ignored local directories; partner tests create fictional fixtures in operating-system temporary directories and clean them up.

Intake records actual receipt details, source hashes, field mapping, and source-record pointers. Required missing metadata blocks conversion rather than being invented; intentional blank locations and references remain blank. Prepared input is ready for handoff, with future labels kept separate. Use the independent `check-input` script for offline validation; loading this data into the agent remains Ase's work. Intake and offline checks make no model calls and do not establish measured AI benefits.
