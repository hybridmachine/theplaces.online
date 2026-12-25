import type {Revision} from './types.ts';
import {isRecord} from '../../../shared/guards.ts';
import type {BrowserStorage} from '../../visit-memory.ts';
import {isAhead, isComplete, pack, unpack} from '../../../shared/jigsaw.ts';

export const JIGSAW_KEY = 'a-view:jigsaw:lakeside-cottage';
const keyOf = (id: string) => `${JIGSAW_KEY}:${id}`;
const parse = (text: string | null | undefined): unknown => { try { return text == null ? null : JSON.parse(text); } catch { return null; } };
// All of a record but how the puzzle is seen.
const workOf = (record: unknown) => isRecord(record) ? JSON.stringify([record.order, record.pieces, record.done]) : '';

// 'closed' if it has never been opened, 'finished' if it is whole now, and otherwise 'started', framed before or not.
export const boxState = (record: (Pick<Revision, 'state'> & {done?: number | null}) | null | undefined) => !record ? 'closed' : isComplete(record.state) ? 'finished' : 'started';

// Keeps each puzzle in this browser. Someone's pieces are never written over unread: an unreadable record is moved
// aside and a newer one is left alone. So is anything from a later version of this code, for good: it is never moved, removed or
// written over. After a write fails nothing more is written, though reading goes on, and whatever could not be stored is held here
// for the rest of the visit.
export class JigsawMemory {
  storage: BrowserStorage | null | undefined;
  ids: readonly string[];
  works: Map<string, string>;
  readOnly: boolean;
  readable: boolean | undefined;
  revs: Map<string, number>;
  unsaved: Map<string, ReturnType<typeof pack>>;
  unsavedOpen: string | null | undefined;

  constructor({storage, ids}: {storage?: BrowserStorage | null; ids: readonly string[]}) {
    this.storage = storage; this.ids = ids;
    this.works = new Map();   // id → the pieces of the revision in `revs`, since two tabs can each have written one of that number
    this.readOnly = !storage; this.readable = undefined; this.revs = new Map();
    this.unsaved = new Map(); this.unsavedOpen = undefined;
  }
  // Not where every read so far has thrown: that browser keeps nothing. One that fails among others that work says nothing of the rest.
  get available() { return !this.readOnly && this.readable !== false; }
  // undefined when this one read fails; null when there is nothing under the key.
  #get(key: string) {
    try { const text = this.storage ? this.storage.getItem(key) : null; this.readable = true; return text; } catch { this.readable ??= false; return undefined; }
  }
  #write(fn: (storage: BrowserStorage) => void) {
    if (this.readOnly || !this.storage) return false;
    try { fn(this.storage); return true; } catch { this.readOnly = true; return false; }
  }
  // Moves an unreadable record to the first free spare key. False if it has to stay where it is.
  #setAside(key: string, text: string) {
    let spare = `${key}:unreadable`, taken;
    for (let n = 2; (taken = this.#get(spare)) !== null; n++) {
      if (taken === undefined) return false;
      spare = `${key}:unreadable-${n}`;
    }
    return this.#write(storage => { storage.setItem(spare, text); storage.removeItem(key); });
  }
  // Null can make the caller tip out afresh, unless the puzzle is ahead(). Where a stored puzzle may be hidden behind it, the
  // revision is forgotten, so that the next save answers 'newer' and leaves the stored one alone.
  load(id: string) {
    const held = this.unsaved.get(id);
    // A held copy does not count as seen: a newer stored revision must still win.
    if (held) {
      const copy = unpack(held, id);
      if (!copy) this.revs.delete(id);
      return copy;
    }
    const key = keyOf(id), text = this.#get(key);
    if (text === undefined) this.revs.delete(id);
    if (typeof text !== 'string') return null;
    const value = parse(text), record = unpack(value, id);
    if (record) { this.revs.set(id, record.rev); this.works.set(id, workOf(value)); }
    else if (isAhead(value)) this.revs.delete(id);
    else this.#setAside(key, text);
    return record;
  }
  // Whether all there is of this puzzle was written by a later version. Null from load() is then no reason to tip out afresh.
  ahead(id: string) { return !this.unsaved.has(id) && isAhead(parse(this.#get(keyOf(id)))); }
  isKey(key: string | null, id: string) { return key === keyOf(id); }
  // Another tab has just written this puzzle. 'replaced' if its pieces took the place of the ones saved here, 'older' if they are from
  // before those, and null if there is nothing to put right.
  overtaken(id: string) {
    const known = this.revs.get(id), value = parse(this.#get(keyOf(id)) ?? null), stored = unpack(value, id);
    if (!known || !stored || this.unsaved.has(id)) return null;
    return stored.rev < known ? 'older' : stored.rev === known && workOf(value) !== this.works.get(id) ? 'replaced' : null;
  }
  // 'saved', 'newer' if another tab has gone further, or 'unavailable' if it can only be held here. Seeing the same pieces in another
  // way is no new revision, or a tab that was only looked at would have the other one give up its next move. What
  // one tab writes takes a moment to reach the others, even under a Web Lock, so two can save the same revision at once. The one that was
  // written over then finds other pieces under its own revision, and they are the newer ones.
  save(id: string, {state, view, done}: Revision) {
    const key = keyOf(id), known = this.revs.get(id) ?? 0, record = pack(id, state, {rev: known + 1, view, done});
    const text = this.readOnly ? undefined : this.#get(key), value = parse(text);
    if (text !== undefined && !isAhead(value)) {
      const stored = unpack(value, id);
      const theirs = stored && workOf(value), ours = workOf(record);
      if (stored && stored.rev > known || stored?.rev === known && theirs !== this.works.get(id)) { this.unsaved.delete(id); return 'newer'; }
      if (stored?.rev === known && theirs === ours) record.rev = known;
      if ((text === null || stored || this.#setAside(key, text)) && this.#write(storage => storage.setItem(key, JSON.stringify(record)))) {
        this.unsaved.delete(id); this.revs.set(id, record.rev); this.works.set(id, ours);
        return 'saved';
      }
    }
    this.unsaved.set(id, record);
    return 'unavailable';
  }
  get open() {
    const id = this.unsavedOpen !== undefined ? this.unsavedOpen : this.#openStored();
    return id != null && this.ids.includes(id) ? id : null;
  }
  set open(id: string | null) {
    const text = this.readOnly ? undefined : this.#get(JIGSAW_KEY);
    const stored = text !== undefined && !isAhead(parse(text)) && this.#write(storage => storage.setItem(JIGSAW_KEY, JSON.stringify({version: 1, open: id})));
    this.unsavedOpen = stored ? undefined : id;
  }
  #openStored() {
    const record = parse(this.#get(JIGSAW_KEY) ?? null);
    return isRecord(record) && record.version === 1 && typeof record.open === 'string' && !isAhead(record) ? record.open : null;
  }
  // Only looks: nothing is moved aside, and no revision counts as seen.
  finished() {
    return this.ids.filter(id => (this.unsaved.get(id) ?? unpack(parse(this.#get(keyOf(id)) ?? null), id))?.done);
  }
}
