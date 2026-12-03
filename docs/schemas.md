# Data-preparation contract

The standalone validation contract for Louis's data tools is [`scripts/schemas/input_schema.json`](../scripts/schemas/input_schema.json). It defines prepared records for handoff; it is not agent runtime code or an installed agent's shared schema. `main` contains data tools and documentation only. Ase's original agent code, prompts, samples, and experimental results remain on the temporary branches.

## Prepared input fields

Each item is one RFI, email, or set of meeting minutes:

- **item_id**: its name, like RFI-014
- **item_type**: rfi, email, or minutes
- **provenance**: where it came from (synthetic, observed_public, or partner)
- **submitted_date**: when it was sent
- **submitted_by**: who sent it
- **discipline**: the trade, like mechanical or electrical
- **location**: where on the project (leave blank if it doesn't say)
- **question_text**: the whole message
- **drawing_refs**: drawing numbers it mentions (empty if none)
- **spec_refs**: spec sections it mentions (empty if none)
- **attachments**: declared attachment names/references (empty if none)
- **related_item_ids**: earlier messages it explicitly mentions

The data tools also preserve **current_drawing_version** from `RFI-014` as optional source evidence and validate it as a string. Preserving this field does not determine whether a future agent prompt will use it.

Prepared synthetic handoff input lives in `data/prepared/synthetic/items.json`; the source answer key, manifest, and validation report are separate files. Current Emma records already supply synthetic dates, submitters, and disciplines. Legacy-format defaults are documented only when that older source format needs them.

## Data-team mapping and provenance

Data-team intake can map structured JSON/CSV column names using `receipt.field_map` in the direction **canonical input field → source field**. The receipt must explicitly declare `provenance: "partner"`; only that declaration can supply absent row-level provenance. Synthetic/public receipt or row values are rejected and retain their separate workflows, including Emma's and Angie's existing synthetic cases.

Intake records receipt details, source hashes, and mappings in a manifest. It supplies no invented dates or submitters: absent required fields block preparation, while intentional blank locations and reference lists remain valid. Attachment entries record source declarations; import does not load document contents. Future answer labels remain outside prepared input.

## Offline validation and handoff

`npm run check-input` validates the prepared synthetic batch by default. Select another prepared file with `--input FILE` and its expected provenance with `--provenance synthetic|partner|observed_public`. The script rejects invalid fields, unknown input keys, unsafe or duplicate IDs, unresolved references, and mismatched provenance without API credentials, network requests, or output writes. Invalid input returns a nonzero exit code.

These checks prepare a handoff, not an agent integration. The desired agent interface should select one prepared input file, keep the separate answer key and source notes out of prompts, preserve provenance separation, and distinguish dataset identity when writing results. Ase owns those later integration decisions and changes on his branches.

See the [script guide](../scripts/README.md) and [intake guide](../data/partner/README.md) for commands and source-label review limits.

## Planned output concepts

The team's planned analysis fields include **item_id**, **needs_response**, **respond_from**, **due_by**, **contract_risk**, **flags**, and **human_review_required**. These concepts describe a future handoff and evaluation discussion; no agent output schema or executable agent is installed on `main`.

Source quality labels and routing decisions remain separate review targets. Preparing data does not accept those labels, score model outputs, or establish measured AI benefit.
