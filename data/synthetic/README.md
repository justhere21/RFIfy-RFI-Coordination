# Synthetic scenarios and source labels

This directory preserves team-authored synthetic source cases, labels, and notes. These are simulations, separate from observed public records in `data/public-rfi/` and data-team records received through `data/partner/`.

| Source file | Contents | Default preparation |
| --- | --- | --- |
| `synthetic-rfis.json` | Emma's 15 RFI cases (`RFI-001`–`RFI-015`), with source quality labels, routing decisions, and supplied synthetic metadata. | Included; labels are extracted into a separate answer key. |
| `synthetic_emails.csv` | Angie's four email cases (`EMAIL-001`–`EMAIL-004`). | Included. |
| `synthetic_minutes.csv` | Angie's four meeting-minute cases (`MIN-001`–`MIN-004`). | Included. |
| `synthetic_answer_key.csv` | Angie's eight source answer rows and review notes. | Separate answers only; never model input. |

Run `npm run prepare-data` from the repository root to create the **23-case** batch in [`data/prepared/synthetic/`](../prepared/synthetic/). Original case text and labels stay here. CSV line endings are normalized from CRLF to LF while preserving cell values. Generated inputs, answers, provenance, and validation reports are separate; prepared `items.json` is the intended handoff input for Ase, whose loading and prompt integration remain separate work.

The current Emma source already uses canonical field names and supplies dates, submitters, and disciplines. Preparation preserves them without adding placeholder metadata. The converter also supports the earlier `id`/`question` source format; only that legacy format may use documented synthetic defaults for missing metadata. Any applied legacy defaults are visible per record in the manifest, and they do not apply to partner intake.

Preparation uses deterministic field mapping, with no random generation or new model-authored content. Missing locations/references remain missing, and simulated attachment names do not represent supplied document contents. Only source input relationships are retained: the answer-side duplicate target for `MIN-003` stays outside prepared input. The optional `current_drawing_version` in `RFI-014` remains source evidence, type-checked by the data tools under their [preparation validation contract](../../scripts/schemas/input_schema.json).

Ase's original 15 smoke-test cases and historical results remain on his temporary branches and are not included on `main`. Keep case identity tied to its dataset: his `rfi-001` and Emma's `RFI-001` describe different scenarios. Choosing an input dataset and separating future outputs are integration tasks for Ase, not implemented by the preparation scripts.

Source labels remain provisional and require team review. The generated validation report preserves definition conflicts and limitations rather than treating the answers as accepted ground truth. No automatic scoring or measured AI benefit is claimed.

For the current submission, see the [data justification](../../docs/data-justification.md). A separate `npm run generate-synthetic` command creates 10 optional controlled fixtures under the ignored `data/prepared/generated-synthetic/` directory. Those generated fixtures have distinct `GEN-` IDs and are not included in the original 23 or used to claim a completed agent run. Its recipe documents new scenario construction, not the original authors' composition process.

See the [preparation and offline input-check commands](../../scripts/README.md) and [prepared-artifact guide](../prepared/README.md) for field mapping, checks, and the handoff to Ase. `npm run check-input` validates the prepared synthetic batch without a model call.
