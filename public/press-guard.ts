// Keeps a press from landing on a button it wasn't meant for. Buttons come and change as a visitor walks, sometimes under their finger.
type Pressable = Event & {clientX?: number; clientY?: number; detail?: number; key?: string; repeat?: boolean; pointerId?: number};

/** ms in which a second press is taken for part of the first, and a button that has just come is not pressed. */
const SETTLING = 400;
const buttonOf = (event: Event) => event.target instanceof Element ? event.target.closest('button') : null;

export class PressGuard {
  /** What each part of the page was last seen to show, and since when. */
  #parts = new Map<Element, {shows: string; since: number}>();
  /** What the last finger, mouse button or Space went down on, as it then read, and when it came up. Its click comes with that or
   * never: a drag has none, and the end may not be seen at all. Any other click is somebody's screen reader or voice, or Enter's,
   * which comes on the way down. `by` is the pointer, or null for the key. */
  #began: {on: Element | null; text: string; by: number | null; ended: number | null} | undefined;
  /** Where the last press that counted was made, and when. */
  #spot: {box: DOMRect; at: number} | null = null;
  #clock: () => number;

  constructor(root: Document, clock: () => number) {
    this.#clock = clock;
    // All on the way down, before anything on the page has heard of it.
    root.addEventListener('pointerdown', event => {
      const on = buttonOf(event), {pointerId} = event;
      this.#began = {on, text: on?.textContent ?? '', by: pointerId, ended: null};
      if (this.#again(event)) this.#stop(event);
    }, true);
    root.addEventListener('keydown', (event: Pressable) => {
      const on = buttonOf(event);
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (!event.repeat) this.#began = on && event.key === ' ' ? {on, text: on.textContent, by: null, ended: null} : undefined;
      else if (on && this.#partOf(on)) event.preventDefault();   // held down, it presses once
    }, true);
    root.addEventListener('pointerup', event => this.#end(event.pointerId, event), true);
    root.addEventListener('keyup', event => { if (event.key === ' ') this.#end(null, event); }, true);
    root.addEventListener('pointercancel', event => { if (this.#began?.by === event.pointerId) this.#began = undefined; }, true);
    root.addEventListener('click', event => this.#click(event), true);
  }
  /** Once a frame: all that `part` shows a visitor who would press something in it. */
  watch(part: Element, shows: string) {
    if (this.#parts.get(part)?.shows !== shows) this.#parts.set(part, {shows, since: this.#clock()});
  }

  #end(by: number | null, {timeStamp}: Event) { if (this.#began?.by === by) this.#began.ended ??= timeStamp; }
  #partOf(button: Element) { return [...this.#parts].find(([part]) => part.contains(button))?.[1]; }
  #stop(event: Event) { event.preventDefault(); event.stopImmediatePropagation(); }
  // A finger's or a mouse's, again in the same place: whatever is there now, it was meant for what was there before.
  #again({clientX: x = 0, clientY: y = 0, timeStamp}: Pressable) {
    if (!this.#spot || timeStamp - this.#spot.at >= SETTLING) return false;
    const {left, right, top, bottom} = this.#spot.box;
    return x >= left && x <= right && y >= top && y <= bottom;
  }
  #click(event: Pressable) {
    const on = buttonOf(event), part = on && this.#partOf(on), began = this.#began;
    this.#began = undefined;
    if (event.detail && this.#again(event)) { this.#stop(event); return; }
    if (!on || !part) return;
    const its = began && began.ended !== null && event.timeStamp - began.ended < SETTLING && (began.by === null || event.detail);
    const elsewhere = its && (began.on !== on || began.text !== on.textContent);
    if (elsewhere || event.timeStamp - part.since < SETTLING) { this.#stop(event); return; }
    this.#spot = event.detail ? {box: on.getBoundingClientRect(), at: event.timeStamp} : null;
  }
}
