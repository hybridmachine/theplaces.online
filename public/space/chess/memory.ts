import {isRecord} from '../../../shared/guards.ts';
import {CHESS_KEY} from '../../../shared/lakeside-chess.ts';
import {isAhead, pack, unpack} from '../../../shared/chess/record.ts';
import type {Kept} from '../../../shared/chess/record.ts';
import type {BrowserStorage} from '../../visit-memory.ts';

// The cabin reads this key too, to tell whether a game waits.
export {CHESS_KEY};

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
  private asked: Pick<Kept, 'warnings' | 'intro'> | null = null;   // the settings last read from or written to storage for this tab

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
  #passed(stored: ReturnType<typeof unpack>, value: unknown) {
    return !!stored && (stored.rev > this.rev || stored.rev === this.rev && workOf(value) !== this.work);
  }
  // The same game at the same revision, which another tab may have written since: no clock goes back up, and a setting this tab
  // hasn't changed stays as it is stored.
  #merged(own: Kept, stored: Kept): Kept {
    const {left, warnings, intro} = own, asked = this.asked;
    return {...own,
      left: left && stored.left ? [Math.min(left[0], stored.left[0]), Math.min(left[1], stored.left[1])] : left,
      warnings: warnings === asked?.warnings ? stored.warnings : warnings,
      intro: intro === asked?.intro ? stored.intro : intro,
    };
  }
  load(): Kept | null {
    const text = this.#get(CHESS_KEY), value = parse(text);
    // A stored game may be hidden behind what comes back now, so it no longer counts as seen: the next save leaves it alone.
    // Not while a game is held: that one is shown, and this tab's own earlier record must not count as newer than it.
    if (text === undefined && !this.unsaved) this.rev = 0;
    if (isAhead(value)) return null;
    const record = unpack(value);
    if (this.unsaved) {
      // A held copy does not count as seen, and a newer stored game still wins.
      if (!this.#passed(record, value)) return unpack(this.unsaved)?.kept ?? null;
      this.unsaved = null;
    }
    if (typeof text !== 'string') return null;
    if (!record) { this.#setAside(text); return null; }
    const {warnings, intro} = record.kept;
    this.rev = record.rev; this.work = workOf(value); this.asked = {warnings, intro};
    return record.kept;
  }
  // 'saved', 'newer' if another tab has gone further, or 'unavailable' if it can't be stored. The same game with other clocks or
  // settings is no new revision, or a tab that was only looked at would have the other one give up its next move.
  save(kept: Kept): 'saved' | 'newer' | 'unavailable' {
    const ours = workOf(pack(kept, this.rev + 1));   // throws, before anything is touched, for what couldn't be read back
    const text = this.#get(CHESS_KEY), value = parse(text);
    if (isAhead(value)) return 'unavailable';
    const stored = unpack(value);
    if (this.#passed(stored, value)) { this.unsaved = null; return 'newer'; }
    const same = stored?.rev === this.rev && workOf(value) === ours;
    const rev = same ? this.rev : this.rev + 1, record = pack(same ? this.#merged(kept, stored.kept) : kept, rev);
    // Where the read failed, nothing is known of what is there, so nothing is written.
    if (text !== undefined && (text === null || stored || this.#setAside(text))
      && this.#write(storage => storage.setItem(CHESS_KEY, JSON.stringify(record)))) {
      const {warnings, intro} = kept;   // what was passed in, not the merged result, or the next save would look like a change
      this.unsaved = null; this.rev = rev; this.work = ours; this.asked = {warnings, intro};
      return 'saved';
    }
    this.unsaved = record;
    return 'unavailable';
  }
}
