/**
 * notifications.js
 * One inbox per person. "action" items need that person to do something
 * (answer a question, review an RFI, approve a member); "update" items are
 * status news. The header shows the number of unread items.
 */
import { readJson, writeJson, nowIso, newId } from "./store.js";

export class Notifications {
  constructor(file) {
    this.file = file;
    this.items = readJson(file, []);
  }

  save() { writeJson(this.file, this.items); }

  notify(personIds, { kind = "update", title, text = "", rfi_key = null, link = null }) {
    const ids = [...new Set(personIds.filter(Boolean))];
    for (const to of ids) this.items.push({ id: newId("N"), to, kind, title, text, rfi_key, link, at: nowIso(), read: false });
    if (ids.length) this.save();
    return ids.length;
  }

  forPerson(id) { return this.items.filter((n) => n.to === id).sort((a, b) => (a.at < b.at ? 1 : -1)); }
  unread(id) { return this.items.filter((n) => n.to === id && !n.read).length; }

  markRead(personId, ids = null) {
    let changed = 0;
    for (const n of this.items) {
      if (n.to === personId && !n.read && (!ids || ids.includes(n.id))) { n.read = true; changed++; }
    }
    if (changed) this.save();
    return changed;
  }

  /** Marks a person's unread items about one RFI as read, e.g. once they've answered the question. */
  markRfiRead(personIds, rfiKey) {
    let changed = 0;
    for (const n of this.items) if (personIds.includes(n.to) && n.rfi_key === rfiKey && !n.read) { n.read = true; changed++; }
    if (changed) this.save();
  }
}
