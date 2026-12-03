# Data and reproducibility

This note separates the repository's public records, field-log exports, team-authored scenarios, and evaluation artifacts. They support different claims and should not be combined into one accuracy or response-time result.

## Dataset inventory

| Dataset | Count | Type | What it supports | What it does not support |
| --- | ---: | --- | --- | --- |
| Lee-Whedon and Willis ISD RFI metadata | 17 distinct IDs; 16 readable date pairs | Public prebid/preconstruction records | Source-grounded examples and descriptive date intervals | Construction-stage GC routing time or AI impact |
| Primary prepared batch | 23 items | Team-authored synthetic RFIs, emails, and meeting minutes | Repeatable schema and preparation checks | Field performance |
| RFI Lab set | 10 items | Team-provided text-only cases | Conflict/no-conflict and reviewer comparison | Full RFI chronology or linked-log reconciliation |
| Demo 3 benchmark | 25 cases | Team benchmark with stored outputs and draft key | Repeatable application and workflow demonstration | Independently validated accuracy |
| Raken-derived exports | 40 dates, 89 work logs, 12 notes, 25 annotated coordination events | Supplied field-log records plus team annotations | Dated source lookup and coordination examples | Complete RFI records, approval history, or causal delay estimates |

## Real versus synthetic data

Files under `data/public-rfi/` preserve factual metadata and source URLs from public documents. Files under `demo4/` were derived from supplied Raken exports and preserve dated work-log and note references. These are treated as source records, but the repository does not contain every underlying RFI mentioned by those logs.

Files under `data/synthetic/`, the primary 23-item prepared batch, and the controlled Lab/benchmark cases are team-created test material. They are useful for controlled comparisons because expected conditions can be specified, but they are not observations from an active construction project's full RFI process.

## Timing math

The final paper reports:

- Manual workflow: 3 minutes 58 seconds = 238 seconds.
- RFIfy workflow: 3 minutes 35 seconds = 215 seconds.
- General-purpose LLM workflow: 3 minutes 4 seconds = 184 seconds.
- RFIfy improvement versus manual: `(238 - 215) / 238 × 100 = 9.66%`, reported as 9.7%.
- RFIfy versus general-purpose LLM: `215 - 184 = 31 seconds slower`.

The 9.7% figure is below the 20% target. Because the comparison used a small task sample and measured completion time rather than the full RFI response cycle, it should be described as an initial workflow test rather than a validated project-level reduction.

## Reproduction commands

```sh
npm ci
npm run validate-data
npm run intervals -- --check
npm run prepare-demo2
npm run validate-demo2
npm run evaluate:team -- --check
npm test
```

`npm run intervals -- --check` recalculates public date intervals and compares them with the committed report. Preparation and validation commands do not make model calls. Live model runs require an operator-provided `GEMINI_API_KEY` and must preserve a separate run name and output directory.

## Reproducibility limits

- The public interval calculation is reproducible from committed metadata, but it is not an RFI response-time experiment.
- Stored model outputs can be inspected, but they do not prove that a later run will be identical unless the provider, model, prompt, inputs, and settings are frozen.
- The Lab answer key and several model labels use different vocabularies; exact-tag accuracy should not be reported without a documented mapping.
- Human timing requires the same task instructions, completion criteria, order, and environment across conditions.
- Missing values remain unknown. They should not be filled with inferred dates, owners, approvals, or costs.
