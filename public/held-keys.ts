// The keys that were pressed while the chess box was there, or on the button that opens it. Held on after it has gone, they ask the ship for
// nothing, whatever other keys are pressed meanwhile. Each is known by where it is on the keyboard, since Shift changes what it is called.
export type Key = Pick<KeyboardEvent, 'type' | 'code' | 'key' | 'repeat'>;

export class HeldKeys {
  readonly #held = new Set<string>();
  /** Hears of every press and release. True if this is only the rest of a press that was meant for the box, which has gone. */
  mine({type, code, key, repeat}: Key, box: boolean): boolean {
    const id = code || key;
    if (type === 'keydown' && repeat) return !box && this.#held.has(id);
    // Pressed afresh it is anybody's, even if its release was never heard.
    if (type === 'keydown' && box) this.#held.add(id); else this.#held.delete(id);
    return false;
  }
}
