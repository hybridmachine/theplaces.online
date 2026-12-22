import {pack, unpack} from '../../../shared/jigsaw.js';

export const JIGSAW_KEY = 'a-view:jigsaw:lakeside-cottage';
const keyOf = id => `${JIGSAW_KEY}:${id}`;
const parse = text => { try { return JSON.parse(text); } catch { return null; } };

// Keeps each puzzle in this browser. Someone's pieces are never written over unread: an unreadable record is moved
// aside and a newer one is left alone. Any storage failure ends all further storage use for this instance.
export class JigsawMemory {
  constructor({storage, ids, clock = Date.now}) {
    this.storage = storage; this.ids = ids; this.clock = clock;
    this.dead = !storage; this.revs = new Map();
  }
  get available() { return !this.dead; }
  #use(fn) {
    if (this.dead) return null;
    try { return fn(this.storage); } catch { this.dead = true; return null; }
  }
  // The record under the puzzle's key, after moving an unreadable one to the first free spare key.
  #read(id, storage) {
    const key = keyOf(id), text = storage.getItem(key);
    if (text === null) return null;
    const record = unpack(parse(text), id);
    if (record) return record;
    let spare = `${key}:unreadable`;
    for (let n = 2; storage.getItem(spare) !== null; n++) spare = `${key}:unreadable-${n}`;
    storage.setItem(spare, text);
    storage.removeItem(key);
    return null;
  }
  load(id) {
    const record = this.#use(storage => this.#read(id, storage));
    if (record) this.revs.set(id, record.rev);
    return record;
  }
  save(id, {state, view, done}) {
    return this.#use(storage => {
      const stored = this.#read(id, storage)?.rev ?? 0, known = this.revs.get(id) ?? 0;
      if (stored > known) return 'newer';
      const rev = known + 1;
      storage.setItem(keyOf(id), JSON.stringify(pack(id, state, {rev, view, done})));
      this.revs.set(id, rev);
      return 'saved';
    }) ?? 'unavailable';
  }
  get open() {
    const record = parse(this.#use(storage => storage.getItem(JIGSAW_KEY)));
    return record?.version === 1 && this.ids.includes(record.open) ? record.open : null;
  }
  set open(id) {
    this.#use(storage => storage.setItem(JIGSAW_KEY, JSON.stringify({version: 1, open: id})));
  }
  // Only looks: nothing is moved aside, and no revision counts as seen.
  finished() {
    return this.ids.filter(id => this.#use(storage => unpack(parse(storage.getItem(keyOf(id))), id)?.done));
  }
}
