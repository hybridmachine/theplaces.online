import {isRecord} from '../../../shared/guards.ts';
import {isAhead, pack, unpack} from '../../../shared/chess/record.ts';
import type {Kept} from '../../../shared/chess/record.ts';
import type {BrowserStorage} from '../../visit-memory.ts';

export const CHESS_KEY = 'a-view:chess:celestial';

const parse = (text: string | null | undefined): unknown => { try { return text == null ? null : JSON.parse(text); } catch { return null; } };
// What makes it the game it is. The clocks and settings may differ without it being another one.
const workOf = (record: unknown) => isRecord(record) ? JSON.stringify([record.opponent, record.minutes, record.seed, record.moves, record.over, record.by]) : '';

// Keeps the one game in this browser, with the habits of the jigsaws' memory. A game is never written over unread: an unreadable
// record is moved aside, and anything from a later version of this code is left where it is for good. After a write fails nothing
// more is written, though reading goes on, and whatever could not be stored is held here for the rest of the visit.
export class ChessMemory {
  private storage: BrowserStorage | null | undefined;
  private readOnly: boolean;
  private readable: boolean | undefined;
  private rev = 0;      // the revision last read or written, or 0 for none
  private work = '';    // the game of that revision, since two tabs can each have written one of that number
  private unsaved: unknown = null;

  constructor({storage}: {storage: BrowserStorage | null | undefined}) {
    this.storage = storage; this.readOnly = !storage;
  }
  // Not where every read so far has thrown: that browser keeps nothing.
  get available() { return !this.readOnly && this.readable !== false; }
  /** A later version owns the record. */
  get locked() { return isAhead(parse(this.#get(CHESS_KEY))); }
  // undefined when this one read fails; null when there is nothing under the key.
  #get(key: string) {
    try { const text = this.storage ? this.storage.getItem(key) : null; this.readable = true; return text; } catch { this.readable ??= false; return undefined; }
  }
  #write(fn: (storage: BrowserStorage) => void) {
    if (this.readOnly || !this.storage) return false;
    try { fn(this.storage); return true; } catch { this.readOnly = true; return false; }
  }
  // Moves an unreadable record to the first free spare key. False if it has to stay where it is.
  #setAside(text: string) {
    let spare = `${CHESS_KEY}:unreadable`, taken;
    for (let n = 2; (taken = this.#get(spare)) !== null; n++) {
      if (taken === undefined) return false;
      spare = `${CHESS_KEY}:unreadable-${n}`;
    }
    return this.#write(storage => { storage.setItem(spare, text); storage.removeItem(CHESS_KEY); });
  }
  // Whether another tab has gone further than this one. What one tab writes takes a moment to reach the others, so two can save
  // the same revision at once. The one that was written over then finds another game under its own revision: the newer one.
  #passed(value: unknown) {
    const stored = unpack(value);
    return !!stored && (stored.rev > this.rev || stored.rev === this.rev && workOf(value) !== this.work);
  }
  load(): Kept | null {
    const text = this.#get(CHESS_KEY), value = parse(text);
    // A stored game may be hidden behind what comes back now, so it no longer counts as seen: the next save leaves it alone.
    if (text === undefined) this.rev = 0;
    if (isAhead(value)) return null;
    if (this.unsaved) {
      // A held copy does not count as seen, and a newer stored game still wins.
      if (!this.#passed(value)) return unpack(this.unsaved)?.kept ?? null;
      this.unsaved = null;
    }
    if (typeof text !== 'string') return null;
    const record = unpack(value);
    if (!record) { this.#setAside(text); return null; }
    this.rev = record.rev; this.work = workOf(value);
    return record.kept;
  }
  // 'saved', 'newer' if another tab has gone further, or 'unavailable' if it can't be stored. The same game with other clocks or
  // settings is no new revision, or a tab that was only looked at would have the other one give up its next move.
  save(kept: Kept): 'saved' | 'newer' | 'unavailable' {
    const record = pack(kept, this.rev + 1), ours = workOf(record);
    const text = this.#get(CHESS_KEY), value = parse(text);
    if (isAhead(value)) return 'unavailable';
    if (this.#passed(value)) { this.unsaved = null; return 'newer'; }
    const stored = unpack(value), rev = stored?.rev === this.rev && workOf(value) === ours ? this.rev : this.rev + 1;
    // Where the read failed, nothing is known of what is there, so nothing is written.
    if (text !== undefined && (text === null || stored || this.#setAside(text))
      && this.#write(storage => storage.setItem(CHESS_KEY, JSON.stringify(pack(kept, rev))))) {
      this.unsaved = null; this.rev = rev; this.work = ours;
      return 'saved';
    }
    this.unsaved = record;
    return 'unavailable';
  }
}
