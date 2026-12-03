# Prepared datasets

This directory contains reproducible derived artifacts. Edit the original sources or correct their field mapping, then regenerate the appropriate batch; do not manually edit prepared JSON.

## Synthetic batch

The checked-in `synthetic/` dataset contains **23 cases**: Emma's 15 RFIs (`RFI-001`–`RFI-015`) plus Angie's four emails and four meeting-minute records. Ase's original 15 smoke-test cases (`rfi-001`–`rfi-015`) are different scenarios, preserved with his agent work on the temporary branches and not included on `main`. Agent loading of the prepared batch is a later handoff to Ase.

| File | Use |
| --- | --- |
| [`synthetic/items.json`](synthetic/items.json) | The handoff input file, including source-side context and no answer labels. |
| [`synthetic/answer-key.json`](synthetic/answer-key.json) | Source answers, original labels, and notes requiring team review. Keep separate from model input. |
| [`synthetic/manifest.json`](synthetic/manifest.json) | Source/schema hashes, source-row pointers, and any legacy default assumptions. |
| [`synthetic/validation-report.json`](synthetic/validation-report.json) | Counts, errors, and preserved review warnings. |

Run these checks from the repository root after `npm ci`:

```sh
npm run prepare-data
npm run validate-data
npm test
npm run check-input
```

`validate-data` checks all four synthetic artifacts against deterministic regeneration from the raw sources without modifying files. It exits nonzero for invalid or stale output. `check-input` independently validates the selected prepared JSON array without API credentials, network requests, or output writes. It defaults to the prepared 23-case input and `synthetic` provenance. No agent runtime is installed on `main`; see the [script guide](../../scripts/README.md) for the handoff boundary.

Current Emma records supply synthetic dates, submitters, and disciplines, so the 23-case batch does not need fabricated metadata defaults. If an older RFI source format is used, its explicit fixture defaults are documented per record in the manifest. Missing locations/references remain missing, attachment names are simulated declarations, and answer-only relationships are not injected into input. The optional `current_drawing_version` is preserved and type-checked by the data tools. Their standalone contract is [`scripts/schemas/input_schema.json`](../../scripts/schemas/input_schema.json), separate from Ase's branch-owned runtime work.

## Data-team batches

The partner intake tool writes local artifacts to the ignored directory `partner/<dataset_id>/`: `items.json`, `manifest.json`, and `validation-report.json`. The manifest records the actual receipt, field mapping, source hash, and source-record pointers. Only `items.json` is intended as handoff input; any future source labels must remain separate.

There are no received partner batches included here. Follow the [data-team intake guide](../partner/README.md) to retain the actual source, complete a receipt with explicit `provenance: "partner"`, dry-run conversion, resolve diagnostics, prepare the separate batch, and validate it with `npm run check-input -- --input FILE --provenance partner`. Missing row-level provenance can inherit only that receipt declaration; synthetic/public sources retain their existing workflows and are rejected by partner intake. Intake supplies no invented dates or submitters and does not run the agent.

A valid report confirms data structure and reproducibility. It does not mean that source labels have been accepted or that model accuracy or coordination benefits have been measured. Resolve answer-definition warnings with the team before designing a scoring comparison.
