# Data-team intake

Owner: Louis. This tool accepts data-team records explicitly declared `partner` in their receipt; the supplying team may be internal or external to the project. Team authorship alone does not change provenance: Emma's and Angie's existing cases remain `synthetic`, and public records remain `observed_public`, using their separate workflows.

This directory provides intake instructions and a receipt template. **No actual partner intake is claimed or included.** Intake tests in `tests/partner-import.test.js` create clearly fictional inputs in operating-system temporary directories and clean them up; there is no checked-in received-data fixture directory.

## Record what was received

Preserve the supplied JSON or CSV unchanged in `data/partner/raw/`. Copy [`receipt-template.json`](receipt-template.json) into `data/partner/receipts/` and complete it with actual receipt information. The template's blank/null values must be filled; they are not example facts.

| Receipt field | Required value |
| --- | --- |
| `dataset_id` | A distinct dataset identifier used for the prepared output directory. |
| `provenance` | Explicit `"partner"` declaration based on the source classification; the template's `null` value must be replaced. |
| `source_name` | The name of the supplying data team or source. |
| `received_date` | Actual receipt date, formatted `YYYY-MM-DD`. |
| `source_reference` | A traceable delivery reference, filename, or source location. |
| `sharing_scope` | `local_only` or `team_use`, according to the supplied handling scope. |
| `field_map` | Optional object mapping canonical input field names to source column names. |
| `field_descriptions` | Optional object documenting the supplied meaning of canonical input fields. |

The receipt records where the data came from and how it may be handled; it does not claim that the source is complete or authorize a model run. Both sharing scopes use ignored local directories by default.

## Map structured input

Supported sources are a JSON array of records or a CSV with a header row. Canonical names follow the [data-preparation validation contract](../../scripts/schemas/input_schema.json). This schema belongs to the data tools, not an installed agent runtime. If names differ, set `receipt.field_map` in the direction **canonical field → source field**, for example `"question_text": "question"`. Map only source information actually present. Unrelated source columns, including answers, are excluded; explicitly mapping recognizable answer/label columns or explanatory notes into model fields is rejected.

Every item needs an ID, type, source date, submitter, discipline, location, question text, and drawing/specification/attachment/relationship lists. A missing row-level provenance value can inherit only the receipt's explicit `provenance: "partner"` declaration. Synthetic/public receipt or row values are rejected and must use their existing separate workflows. Missing required source fields, invalid dates, duplicate or unsafe IDs, and unresolved relationships must be resolved before conversion succeeds. The tool does not invent missing dates, submitters, or other source context.

Preserve intentional blank locations and reference lists when the source leaves them blank. Blank evidence is different from an absent required column. Importing an attachment filename or reference does not load or verify the attachment contents. Answer and label columns never become model input; retain any future review labels separately rather than mapping them to input fields.

List fields accept string arrays in JSON, JSON-array text in a CSV cell, or `|`-separated strings such as `A-101|A-201`. An empty cell becomes `[]`; spaces inside a specification reference are preserved. Keep identifiers and source wording intact when correcting a field mapping.

## Check, prepare, and preflight

Run `npm ci` from the repository root before using the tools. In the commands below, replace the uppercase filenames and `DATASET_ID` with actual received-file and receipt values.

```sh
npm run prepare-partner -- --input data/partner/raw/RECEIVED_FILE.csv --receipt data/partner/receipts/RECEIPT.json --dry-run
```

The dry run checks the receipt, mappings, conversion, and complete input batch without writing files or calling a model. Errors produce a nonzero exit code. Read the diagnostics, correct a mistaken mapping or receipt value, or obtain missing source information from the data team; do not substitute invented values to clear validation.

Once the dry run succeeds, prepare the files:

```sh
npm run prepare-partner -- --input data/partner/raw/RECEIVED_FILE.csv --receipt data/partner/receipts/RECEIPT.json
```

The default output is `data/prepared/partner/<dataset_id>/`, containing `items.json`, `manifest.json`, and `validation-report.json`. The manifest retains the raw-source SHA-256 hash, source-record pointers, receipt metadata, and column mapping. `--out-dir DIR` selects another destination. The raw source remains untouched, and only `items.json` is intended for handoff as model input.

Check the selected prepared input with the independent offline validator:

```sh
npm run check-input -- --input data/prepared/partner/DATASET_ID/items.json --provenance partner
```

`check-input` loads no agent or Google client code, needs no API credentials, and creates no outputs. Its default input is the prepared synthetic batch, so a partner check must specify both the selected file and `--provenance partner`. Invalid data produces a nonzero exit code.

The prepared artifacts are ready for handoff to Ase. No agent runtime is installed on `main`; his original code and experiments remain on the temporary branches. Actual agent loading, prompt use, output separation, and evaluation integration remain his work. Intake and offline checks perform no model calls, scoring, or measurement of AI benefit. Any later live use needs a separate integration and the supplied data's handling scope.

## Keep received data local by default

`data/partner/raw/`, `data/partner/receipts/`, and `data/prepared/partner/` are ignored by Git. This intake tool does not configure model result paths or run the agent. Guides and the empty receipt template can be shared without treating fictional fixtures as received data. Do not add real records or labels to a shared repository without the data team's stated sharing scope.

See the [script guide](../../scripts/README.md) for synthetic preparation, independent input checks, the handoff boundary, and source-label review limits.
