// Source references and RFI numbers belong to the Raken project identified in the export.
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/lib/csv.js";

const read = (filename) => readFileSync(new URL(filename, import.meta.url), "utf8");
const { rfi_mentions, coordination_events } = JSON.parse(read("raken_daily_logs_all.json"));
const recordsByReference = new Map();
for (const period of ["2026-02", "2026-02-20_to_03-11"]) {
  for (const [table, sourceType] of [["work_logs", "work_log"], ["notes", "note"]]) {
    const filename = `raken_${table}_${period}.csv`;
    let sourceRow = 2;
    for (const row of parseCsv(read(filename), filename)) {
      const record = {
        date: row.date,
        sourceType,
        referenceNumber: row.reference_number,
        text: row.description,
        updatedAt: row.updated_at,
        sourceFile: `demo4/${filename}`,
        sourceRow,
      };
      const revisions = recordsByReference.get(record.referenceNumber) ?? [];
      revisions.push(record);
      recordsByReference.set(record.referenceNumber, revisions);
      sourceRow += 1 + Object.values(row).reduce((sum, value) => sum + (value.match(/\r\n|\r|\n/g) ?? []).length, 0);
    }
  }
}

/** Return every source revision for a Raken reference number, preserving its own timestamp. */
export function findSourceRecords(referenceNumber) {
  return (recordsByReference.get(referenceNumber) ?? []).map((record) => ({ ...record }));
}

/** Search only explicit, numbered RFI mentions in this project's field logs. */
export function findRfiEvidence(identifier) {
  const match = /^(?:RFI[-\s#]*)?0*(\d+)$/i.exec(String(identifier ?? "").trim());
  if (!match) return [];
  const results = [];
  for (const mention of rfi_mentions) {
    if (mention.document_type !== "RFI" || mention.identifier !== match[1]) continue;
    const eventIds = coordination_events
      .filter((event) => event.reference_number === mention.reference_number &&
        event.event_date === mention.log_date && event.source_record_type === mention.source_record_type)
      .map((event) => event.event_id);
    for (const source of findSourceRecords(mention.reference_number)) {
      if (source.date !== mention.log_date || source.sourceType !== mention.source_record_type) continue;
      results.push({
        ...source,
        mentionId: mention.mention_id,
        identifier: mention.identifier,
        documentRecordProvided: mention.document_record_provided === "yes",
        eventIds,
      });
    }
  }
  return results;
}
