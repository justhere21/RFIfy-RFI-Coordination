# Reproducible public date-interval report

[`interval-report.json`](interval-report.json) is generated from the two preserved [public CSVs](../../public-rfi/README.md):

```sh
npm run intervals -- --out data/prepared/public/interval-report.json
npm run intervals -- --check
```

The report contains 17 source records, 16 readable date intervals, one unknown pair, and zero mismatches against stored derived intervals. Eight differences between printed source durations and calculated date differences remain visible as quality warnings. The malformed Lee-Whedon PRFI-09 date stays unparsed.

| Collection and date meaning | Readable pairs | Unknown pairs | Mean calendar-date difference |
| --- | ---: | ---: | ---: |
| Lee-Whedon received to closed | 10 | 1 | 4.1 days |
| Willis ISD submitted to response | 6 | 0 | 6.333333 days |

These small, differently defined source intervals are descriptive only. They are not working days, GC handling times, first-answer times, measured production delay, or an AI comparison. Means exclude unknown values; no overall cross-project mean is reported.

Source hashes, original and normalized date strings, per-record source pointers, stored/derived comparisons, and calculation rules are included in the report. The script never rewrites the source CSVs. Regenerate the report deliberately after a reviewed source change; `--check` verifies the CSV-derived values read-only. The [script guide](../../../scripts/README.md#reproduce-public-date-intervals) describes the command and the [data justification](../../../docs/data-justification.md) explains its limits.
