import type {InputCanvas, TablePointer} from './dom.ts';
import {pointerEvent} from './dom.ts';

export interface InputOptions {
  hit(point: number[], type: string): number;
  together?(a: number, b: number): boolean;
  on: {
    pick(index: number, point: number[], type: string): void;
    dragTo(index: number, dx: number, dy: number): void;
    turn(index: number, direction: number): void;
    drop(index: number): void;
    bare?(): void;
    press?(): void;
    pan(dx: number, dy: number): void;
    zoom(point: number[], factor: number): void;
  };
}

// Turns pointers on the table's canvas into what a hand does. `hit(point, type)` gives the piece there or -1, and
// `together(a, b)` whether two are joined. Points are CSS px on the canvas. It calls:
//   pick(index, point, type)   a press on a piece. Exactly one drop(index) follows it, whether or not it was moved.
//   dragTo(index, dx, dy)      how far the pointer now is from that press, in px. Never a step to be added up.
//   turn(index, direction)     a double press, after its second drop, or the right button while holding
//   pan(dx, dy), zoom(point, factor)   steps for the view
//   bare()                     a press on the table itself, if anyone cares
//   press()                    any pointer going down, before anything is asked about what is there
const DRAG = 6, TWICE = 350;   // px and ms

export class TableInput {
  canvas: InputCanvas;
  hit: InputOptions['hit'];
  on: InputOptions['on'];
  together: (a: number, b: number) => boolean;

  #pointers = new Map<number, number[]>();
  #held: {id: number; index: number; press: number[]; dragging: boolean; twice: boolean} | null = null;
  #last: {index: number; time: number} | null = null; #listening = new AbortController();
  constructor(canvas: InputCanvas, {hit, on, together = (a, b) => a === b}: InputOptions) {
    this.canvas = canvas; this.hit = hit; this.on = on; this.together = together;
    const listen = (type: string, handle: (event: TablePointer) => void) => canvas.addEventListener(type, event => { if (pointerEvent(event)) handle.call(this, event); }, {signal: this.#listening.signal, passive: false});
    listen('pointerdown', this.#down); listen('pointermove', this.#move); listen('pointerup', this.#up);
    listen('pointercancel', this.#lost); listen('lostpointercapture', this.#uncaptured); canvas.addEventListener('wheel', event => this.#wheel(event), {signal: this.#listening.signal, passive: false});
    canvas.addEventListener('contextmenu', event => event.preventDefault(), {signal: this.#listening.signal});
  }
  #point(event: Pick<MouseEvent, 'clientX' | 'clientY'>) {
    const {left, top} = this.canvas.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  }
  #capture(id: number) { try { this.canvas.setPointerCapture(id); return true; } catch { return false; } }   // false if it has already gone
  #cursor(name: string) { this.canvas.style.cursor = name; }
  #down(event: TablePointer) {
    if (event.button !== 0 || this.#pointers.size > 1) return;
    const point = this.#point(event), {pointerId: id, pointerType: type = ''} = event;
    this.on.press?.();
    this.#capture(id);
    this.#pointers.set(id, point);
    if (this.#pointers.size === 2) { this.#last = null; this.#release(); return; }
    const index = this.hit(point, type);
    this.#cursor('grabbing');
    if (index < 0) { this.#last = null; this.on.bare?.(); return; }
    const twice = !!this.#last && event.timeStamp - this.#last.time <= TWICE && this.together(this.#last.index, index);
    this.#held = {id, index, press: point, dragging: false, twice};
    this.#last = {index, time: event.timeStamp};
    this.on.pick(index, point, type);
  }
  #move(event: TablePointer) {
    const {pointerId: id} = event, before = this.#pointers.get(id), point = this.#point(event), held = this.#held;
    if (!before) {
      if (event.pointerType === 'mouse' && !event.buttons) this.#cursor(this.hit(point, 'mouse') < 0 ? '' : 'grab');
      return;
    }
    // While one button is down, another going down or up arrives as a move.
    if (event.pointerType === 'mouse' && !((event.buttons ?? 0) & 1)) { this.#up(event); return; }
    const dx = point[0] - before[0], dy = point[1] - before[1];
    if (this.#pointers.size === 2) {
      const other = [...this.#pointers].find(([key]) => key !== id)?.[1] ?? point, apart = (p: readonly number[]) => Math.max(1, Math.hypot(p[0] - other[0], p[1] - other[1]));
      this.#pointers.set(id, point);
      this.on.pan(dx / 2, dy / 2);
      this.on.zoom([(point[0] + other[0]) / 2, (point[1] + other[1]) / 2], apart(point) / apart(before));
      return;
    }
    this.#pointers.set(id, point);
    if (!held) { if (dx || dy) this.on.pan(dx, dy); return; }
    const far: [number, number] = [point[0] - held.press[0], point[1] - held.press[1]];
    if (Math.hypot(...far) >= DRAG && !held.dragging) { held.dragging = true; this.#last = null; }
    if (held.dragging && (dx || dy)) this.on.dragTo(held.index, ...far);
    if (event.button === 2 && (event.buttons ?? 0) & 2) { this.#last = null; held.twice = false; this.on.turn(held.index, 1); }
  }
  #up(event: TablePointer) {
    if (!this.#pointers.delete(event.pointerId)) return;
    const held = this.#held;
    this.#release();
    if (event.pointerType === 'mouse') this.#cursor(this.hit(this.#point(event), 'mouse') < 0 ? '' : 'grab');
    if (held?.twice && !held.dragging) { this.#last = null; this.on.turn(held.index, 1); }
  }
  #lost(event: TablePointer) {
    if (!this.#pointers.delete(event.pointerId)) return;
    this.#last = null; this.#cursor(''); this.#release();
  }
  // Chrome lets go of the pointer when the right button comes up, though the left is still down. Take it back.
  #uncaptured(event: TablePointer) {
    if (!((event.buttons ?? 0) & 1 && this.#pointers.has(event.pointerId) && this.#capture(event.pointerId))) this.#lost(event);
  }
  #release() {
    const held = this.#held;
    this.#held = null;
    if (held) this.on.drop(held.index);
  }
  #wheel(event: Event) {
    if (!('deltaY' in event) || typeof event.deltaY !== 'number' || !('deltaMode' in event) || typeof event.deltaMode !== 'number' ||
      !('clientX' in event) || typeof event.clientX !== 'number' || !('clientY' in event) || typeof event.clientY !== 'number') return;
    event.preventDefault();
    // Lines and pages in px. A trackpad pinch arrives as a wheel with Control down, in much smaller steps.
    const step = event.deltaY * [1, 16, 400][event.deltaMode];
    this.on.zoom(this.#point({clientX: event.clientX, clientY: event.clientY}), Math.exp(-Math.min(Math.max(step, -240), 240) * ('ctrlKey' in event && event.ctrlKey ? .01 : .0016)));
  }
  // Puts down whatever is held and forgets every finger until it is lifted and pressed again.
  cancel() { this.#pointers.clear(); this.#last = null; this.#cursor(''); this.#release(); }
  dispose() { this.cancel(); this.#listening.abort(); }
}
