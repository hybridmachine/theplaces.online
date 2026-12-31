// Playing by keyboard: a marker that goes from square to square, and keys that do what a hand does.
import type {Square} from '../../../shared/chess/board.ts';
import type {BoardElement, Intentions} from './input.ts';

type Key = Event & Pick<KeyboardEvent, 'key'> & Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'repeat'>>;
const isKey = (event: Event): event is Key => 'key' in event && typeof event.key === 'string';

// To the right and up the screen.
const WAYS = new Map<string, readonly [number, number]>([['ArrowRight', [1, 0]], ['ArrowUp', [0, 1]], ['ArrowLeft', [-1, 0]], ['ArrowDown', [0, -1]]]);
const TURN = 45, CLOSER = 1.3;   // px of a drag that an arrow with Shift is worth, and how much one press zooms

export interface KeyOptions {
  on: Intentions;
  /** Says what is on the square the marker has come to. */
  speak(square: Square): void;
  /** How far round the view is turned, and whether it is beside a piece: the arrows then look round instead. */
  look(): {readonly turn: number; readonly diving: boolean};
}

export class BoardKeys {
  /** Where the marker is. A pointer may move it, so that the arrows go on from there. */
  square: Square = 12;
  readonly #options: KeyOptions;
  readonly #listening = new AbortController();

  constructor(element: BoardElement, options: KeyOptions) {
    this.#options = options;
    element.addEventListener('keydown', event => {
      if (!isKey(event) || event.ctrlKey || event.altKey || event.metaKey || !this.#press(event)) return;
      // What the board uses must not also walk about the ship, scroll the page or press a button.
      event.preventDefault(); event.stopPropagation();
    }, {signal: this.#listening.signal});
  }
  dispose() { this.#listening.abort(); }

  /** Whether it is one of the board's keys. */
  #press({key, shiftKey = false, repeat = false}: Key): boolean {
    const {on, look, speak} = this.#options, way = WAYS.get(key), {turn, diving} = look();
    if (way) {
      const [x, y] = way;
      if (shiftKey || diving) on.turn(-x * TURN, y * TURN);
      else if (this.#go(x, y, turn)) { on.cursor(this.square); speak(this.square); }
      return true;
    }
    if (key === '+' || key === '=') on.zoom(CLOSER, null);
    else if (key === '-' || key === '_') on.zoom(1 / CLOSER, null);
    else {
      const act = key === 'Enter' || key === ' ' ? () => on.tap(this.square) : key === 'Escape' ? () => on.cancel() : key === 'd' || key === 'D' ? () => on.dive(this.square)
        : key === '0' ? () => on.zoom(0, null) : null;
      // Held down, these would pick up and put down over and over.
      if (act && !repeat) act();
      return act !== null;
    }
    return true;
  }
  /** One square that way on the screen, to the nearest quarter turn of the view. */
  #go(x: number, y: number, turn: number) {
    const quarter = Math.round(turn / (Math.PI / 2)) * Math.PI / 2, cos = Math.round(Math.cos(quarter)), sin = Math.round(Math.sin(quarter));
    const file = (this.square & 7) + x * cos - y * sin, rank = (this.square >> 3) + x * sin + y * cos;
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return false;
    this.square = rank * 8 + file; return true;
  }
}
