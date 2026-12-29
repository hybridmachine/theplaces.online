import {isRecord, safeInteger} from '../shared/guards.ts';
import type {BrowserStorage} from './visit-memory.ts';

export type Loaded<T> = {state: 'kept'; value: T} | {state: 'empty' | 'damaged' | 'ahead'; value: null};

// One small JSON record kept in this browser. Nothing in it is written over unread: a damaged record is moved aside,
// and one from a later version of this code is left alone for good. After a write fails nothing more is written,
// though reading goes on.
export class KeptRecord<T> {
  #storage: BrowserStorage | null;
  #key: string;
  #version: number;
  #read: (value: unknown) => T | null;
  #write: (value: T) => object;
  #readOnly: boolean;
  #readable: boolean | undefined;
  #ahead = false;
  // The stored text as this tab last read or wrote it. Null also stands for nothing seen yet, so that whatever
  // is there unread counts as newer.
  #seen: string | null = null;

  constructor({storage, key, version, read, write}: {storage?: BrowserStorage | null; key: string; version: number;
    read: (value: unknown) => T | null; write: (value: T) => object}) {
    this.#storage = storage ?? null; this.#key = key; this.#version = version;
    this.#read = read; this.#write = write;
    this.#readOnly = !storage;
  }
  // False after a refused write, or where every read so far has thrown.
  get available() { return !this.#readOnly && this.#readable !== false; }
  /** Whether a later version's record has been met, on reading or on saving. */
  get ahead() { return this.#ahead; }
  // undefined when this one read fails; null when there is nothing under the key.
  #get(key: string) {
    if (!this.#storage) return null;
    try { const text = this.#storage.getItem(key); this.#readable = true; return text; } catch { this.#readable ??= false; return undefined; }
  }
  #change(fn: (storage: BrowserStorage) => void) {
    if (this.#readOnly || !this.#storage) return false;
    try { fn(this.#storage); return true; } catch { this.#readOnly = true; return false; }
  }
  // Moves a damaged record to the first free spare key. If it has to stay where it is, it stays unseen, so no save
  // can write over it.
  #setAside(text: string) {
    let spare = `${this.#key}:unreadable`, taken;
    for (let n = 2; (taken = this.#get(spare)) !== null; n++) {
      if (taken === undefined) return;
      spare = `${this.#key}:unreadable-${n}`;
    }
    this.#change(storage => { storage.setItem(spare, text); storage.removeItem(this.#key); });
  }
  #parse(text: string): unknown { try { return JSON.parse(text); } catch { return undefined; } }
  #isAhead(value: unknown) { return isRecord(value) && safeInteger(value.version) && value.version > this.#version; }

  load(): Loaded<T> {
    const text = this.#get(this.#key);
    this.#seen = null;
    if (typeof text !== 'string') return {state: 'empty', value: null};
    const parsed = this.#parse(text);
    if (this.#isAhead(parsed)) { this.#ahead = true; return {state: 'ahead', value: null}; }
    const value = isRecord(parsed) && parsed.version === this.#version ? this.#read(parsed) : null;
    if (value === null) { this.#setAside(text); return {state: 'damaged', value: null}; }
    this.#seen = text;
    return {state: 'kept', value};
  }
  // 'newer' if the stored text is not what this tab last read or wrote: load again before saving.
  save(value: T): 'saved' | 'newer' | 'unavailable' {
    if (this.#readOnly || this.#ahead) return 'unavailable';
    const stored = this.#get(this.#key);
    if (stored === undefined) return 'unavailable';
    if (stored !== this.#seen) {
      if (stored !== null && this.#isAhead(this.#parse(stored))) { this.#ahead = true; return 'unavailable'; }
      return 'newer';
    }
    const text = JSON.stringify({...this.#write(value), version: this.#version});
    if (!this.#change(storage => storage.setItem(this.#key, text))) return 'unavailable';
    this.#seen = text;
    return 'saved';
  }
}
