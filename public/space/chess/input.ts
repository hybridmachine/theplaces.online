// Turns a mouse, a finger or two on the board into what a hand does there. It knows nothing of chess: the game says what may be lifted.
import type {Square} from '../../../shared/chess/board.ts';

/** In CSS px from the upper left corner of the board's element. */
export interface Point {x: number; y: number}

/** What the player means to do. Pointers and keys both end here, and neither holds any of the game. */
export interface Intentions {
  tap(square: Square | null): void;
  dive(square: Square): void;
  /** False when it isn't theirs to move now. Otherwise exactly one `drop` or `cancel` follows. */
  lift(square: Square): boolean;
  drag(point: Point): void;
  drop(square: Square | null): void;
  /** Put back what is held, or, from a key, step back. Pointers only call it while holding something. */
  cancel(): void;
  turn(dx: number, dy: number): void;
  /** What was under `from`, or under `at` when that is left out, is to end up under `at`. Null is wherever the game thinks best. */
  zoom(factor: number, at: Point | null, from?: Point): void;
  cursor(square: Square): void;
}

/** What the board needs of its element. */
export interface BoardElement extends EventTarget {
  readonly ownerDocument: EventTarget & {readonly hidden: boolean; readonly defaultView: EventTarget | null};
  readonly style: {cursor: string};
  setPointerCapture(id: number): void;
  releasePointerCapture(id: number): void;
  getBoundingClientRect(): {left: number; top: number};
}

type Pointer = Event & Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'> & Partial<Pick<PointerEvent, 'button' | 'buttons' | 'pointerType'>>;
const isPointer = (event: Event): event is Pointer => 'pointerId' in event && typeof event.pointerId === 'number' && 'clientX' in event && typeof event.clientX === 'number' && 'clientY' in event && typeof event.clientY === 'number';
type Wheel = Event & Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'clientX' | 'clientY'> & Partial<Pick<WheelEvent, 'ctrlKey'>>;
const isWheel = (event: Event): event is Wheel => 'deltaY' in event && typeof event.deltaY === 'number' && 'deltaMode' in event && typeof event.deltaMode === 'number' && 'clientX' in event && typeof event.clientX === 'number' && 'clientY' in event && typeof event.clientY === 'number';

// How far, in px, and for how long, in ms, a press may last and still be a tap; and how soon a second one makes it a dive.
const SLOP = {mouse: 6, touch: 10}, TAP = 350, TWICE = 350;
// A second press this many times SLOP from the first is the same one again, though it may have landed on the next square.
const SAME = 1.5;
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y), middle = (a: Point, b: Point): Point => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

interface Press {id: number; start: Point; last: Point; square: Square | null; time: number; slop: number; twice: Square | null; doing: 'pressing' | 'holding' | 'turning'}

export class BoardInput {
  readonly #element: BoardElement;
  readonly #pick: (x: number, y: number) => Square | null;
  readonly #alone: (point: Point, square: Square | null) => boolean;
  readonly #on: Intentions;
  readonly #listening = new AbortController();
  readonly #fingers = new Map<number, Point>();
  #press: Press | null = null;
  #tapped: {square: Square; start: Point; time: number} | null = null;
  #slow: ReturnType<typeof setTimeout> | undefined;

  /** `alone` is asked of a press so soon and so close after another that it would make a double tap: does it mean something by itself instead? */
  constructor(element: BoardElement, {pick, alone, on}: {pick(x: number, y: number): Square | null; alone(point: Point, square: Square | null): boolean; on: Intentions}) {
    this.#element = element; this.#pick = pick; this.#alone = alone; this.#on = on;
    const {signal} = this.#listening, page = element.ownerDocument;
    const listen = (type: string, handle: (event: Pointer) => void) => element.addEventListener(type, event => { if (isPointer(event)) handle(event); }, {signal});
    listen('pointerdown', event => this.#down(event)); listen('pointermove', event => this.#move(event)); listen('pointerup', event => this.#up(event));
    listen('pointercancel', event => this.#lost(event)); listen('lostpointercapture', event => this.#lost(event));
    element.addEventListener('wheel', event => { if (isWheel(event)) this.#wheel(event); }, {signal, passive: false});
    element.addEventListener('contextmenu', event => event.preventDefault(), {signal});
    // A call, another window or a turned phone. The release may never come, or come where the board no longer is.
    for (const type of ['blur', 'resize']) page.defaultView?.addEventListener(type, () => this.cancel(), {signal});
    page.addEventListener('visibilitychange', () => { if (page.hidden) this.cancel(); }, {signal});
  }

  /** Puts back what is held, and pays no more attention to any finger until it has been lifted and pressed again. */
  cancel() {
    const fingers = [...this.#fingers.keys()]; this.#fingers.clear(); this.#tapped = null; this.#stop();
    // Forgotten first, since letting go may be answered at once.
    for (const id of fingers) try { this.#element.releasePointerCapture(id); } catch {}   // it has already gone
  }
  dispose() { this.cancel(); this.#listening.abort(); }

  #point(event: {clientX: number; clientY: number}): Point {
    const {left, top} = this.#element.getBoundingClientRect();
    return {x: event.clientX - left, y: event.clientY - top};
  }
  /** Ends the press without letting it count as anything. */
  #stop() {
    const holding = this.#press?.doing === 'holding';
    this.#press = null; clearTimeout(this.#slow); this.#element.style.cursor = '';
    if (holding) this.#on.cancel();
  }

  #down(event: Pointer) {
    if (event.button || this.#fingers.size > 1) return;
    const point = this.#point(event), {pointerId: id, timeStamp: time} = event, slop = event.pointerType === 'mouse' ? SLOP.mouse : SLOP.touch;
    try { this.#element.setPointerCapture(id); } catch { return; }   // it has already gone
    this.#fingers.set(id, point);
    if (this.#fingers.size === 2) { this.#tapped = null; this.#stop(); return; }
    const square = this.#pick(point.x, point.y), before = this.#tapped; this.#tapped = null;
    const twice = before && time - before.time <= TWICE && (square === before.square || gap(point, before.start) <= slop * SAME) && !this.#alone(point, square) ? before.square : null;
    this.#press = {id, start: point, last: point, square, time, slop, twice, doing: 'pressing'};
    // Held still for long enough, a piece comes up under the finger.
    this.#slow = setTimeout(() => this.#begin(), TAP + 1);
  }
  /** The press has turned out to be a drag. */
  #begin(): 'holding' | 'turning' | null {
    const press = this.#press; if (!press) return null;
    clearTimeout(this.#slow);
    press.doing = press.square !== null && this.#on.lift(press.square) ? 'holding' : 'turning';
    this.#element.style.cursor = 'grabbing';
    if (press.doing === 'holding') this.#on.drag(press.last);
    return press.doing;
  }
  #move(event: Pointer) {
    const {pointerId: id} = event, was = this.#fingers.get(id), press = this.#press; if (!was) return;
    // The button came up where nobody could hear it.
    if (event.pointerType === 'mouse' && !((event.buttons ?? 0) & 1)) { this.cancel(); return; }
    const point = this.#point(event); this.#fingers.set(id, point);
    const other = [...this.#fingers].find(([finger]) => finger !== id)?.[1];
    if (other) { this.#on.zoom(Math.max(1, gap(point, other)) / Math.max(1, gap(was, other)), middle(point, other), middle(was, other)); return; }
    if (press?.id !== id) return;
    if (press.doing === 'pressing') {
      const {start, slop} = press, far = gap(point, start); press.last = point;
      if (far <= slop) return;
      if (this.#begin() !== 'turning') return;
      // The view sets off from the edge of what might have been a tap, so it neither jumps nor lags behind a quick hand.
      press.last = {x: start.x + (point.x - start.x) * slop / far, y: start.y + (point.y - start.y) * slop / far};
    }
    const {x, y} = press.last; press.last = point;
    if (press.doing === 'holding') this.#on.drag(point);
    else if (point.x !== x || point.y !== y) this.#on.turn(point.x - x, point.y - y);
  }
  #up(event: Pointer) {
    const press = this.#press; if (!this.#fingers.delete(event.pointerId) || press?.id !== event.pointerId) return;
    const point = this.#point(event), {square, start, time, twice} = press;
    if (press.doing === 'pressing' && gap(point, start) > press.slop) { press.last = point; this.#begin(); }
    if (press.doing === 'holding') { this.#press = null; this.#element.style.cursor = ''; this.#on.drop(this.#pick(point.x, point.y)); return; }
    const tapped = press.doing === 'pressing'; this.#stop(); if (!tapped) return;
    if (twice !== null) { this.#on.dive(twice); return; }
    if (square !== null) this.#tapped = {square, start, time};
    this.#on.tap(square);
  }
  #lost(event: Pointer) { if (this.#fingers.has(event.pointerId)) this.cancel(); }
  #wheel(event: Wheel) {
    event.preventDefault();
    // Lines and pages in px. A trackpad's pinch arrives as a wheel with Control down, in much smaller steps.
    const step = event.deltaY * ([1, 16, 400][event.deltaMode] ?? 1);
    this.#on.zoom(Math.exp(-Math.min(240, Math.max(-240, step)) * (event.ctrlKey ? .01 : .0016)), this.#point(event));
  }
}
