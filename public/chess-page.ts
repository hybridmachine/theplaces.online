// What the page does while the captain's chess box is open: which of its buttons stay, where the keyboard goes, and who a press belongs to on the
// way in and out. Loaded with the chess set. The board and what is written beside it look after themselves.
import type {ChessVisit} from './space/chess-visit.ts';
import type {Hear} from './space/chess/sounds.ts';

export interface ChessPageOptions {
  view(): {readonly chessStage?: ChessVisit['stage']; readonly chess?: Pick<ChessVisit, 'skip' | 'world' | 'covers'> | null};
  dialogOpen(): boolean;
  /** Plays a sound of the board, if there is to be any. */
  cue: Hear;
  window?: EventTarget; document?: Document;
}
type Press = Event & Partial<Pick<PointerEvent, 'pointerId' | 'detail'>> & Partial<Pick<KeyboardEvent, 'key' | 'code' | 'repeat' | 'ctrlKey' | 'altKey' | 'metaKey'>>;

const PRESSED_TWICE = 400;   // ms in which a second press is taken for part of the first
// These do something of their own, or nothing until another key is pressed too.
const ASIDE = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);
const stop = (event: Event) => { if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation(); };
/** The page's own buttons go on working all the while. */
const onControl = ({target}: Event) => !!target && 'closest' in target && typeof target.closest === 'function' && !!target.closest('button, a, input, select, textarea, dialog');

export class ChessPage {
  readonly #options: ChessPageOptions;
  readonly #page: Document;
  #stage: ChessVisit['stage'] = null;
  #world: ChessVisit['world'] = null; #isMute = false;
  // The press that skipped the way: until when another is taken for the rest of it, and the finger that is still down.
  #until = -Infinity; #finger: number | null = null;
  // The keys pressed while the chess set was there, by where they are on the keyboard, since Shift changes what they are called. Held on after
  // it has gone, they ask the ship for nothing. Those kept from everybody else have a release that nobody else hears of either.
  readonly #had = new Set<string>(); readonly #kept = new Set<string>();

  constructor(options: ChessPageOptions) {
    this.#options = options; this.#page = options.document ?? document; const page = options.window ?? window;
    // On the way down, before the ship, the board or the page hears of it.
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointercancel', 'click'] as const) page.addEventListener(type, event => this.#hear(type, event), true);
    // A release may go to another window. What was pressed is still not for the ship, but the next release is no part of it.
    page.addEventListener('blur', () => this.#kept.clear());
  }

  /** Once for each frame of the view, after the ship's own buttons have been brought up to date. */
  sync() {
    const {chessStage: stage = null, chess} = this.#options.view(), {body} = this.#page, was = this.#stage;
    const {world = null} = chess ?? {}; if (world !== this.#world) { this.#world = world; world?.hear(this.#options.cue); }
    world?.play.hold('page', this.#options.dialogOpen()); if (stage === was) return;
    this.#stage = stage; body.classList.toggle('at-chess', stage !== null && stage !== 'preparing');
    if (stage === 'inside') { if (this.#adrift) world?.focus(); }
    else if (!stage && this.#adrift) this.#page.querySelector<HTMLElement>('#ship-actions [data-ship-action="chess"]')?.focus({preventScroll: true});
  }
  /** The board and the game in words while they are what is seen, and otherwise null: on the way in and out the cabin may be. */
  describe(): string | null {
    const {chess} = this.#options.view(); if (!chess?.covers || !chess.world) return null;
    try { return chess.world.describe(); } catch (error) { if (!this.#isMute) console.warn('The chess board could not be described.', error); this.#isMute = true; return null; }
  }
  /** Whether the keyboard has been left nowhere, or on what has only been standing in for this. */
  get #adrift() { const {activeElement: at, body} = this.#page; return !at || at === body || at.id === 'ship-button' || at.id === 'chess-board' || !at.getClientRects().length; }

  #hear(type: string, event: Press) {
    const {chessStage: stage, chess} = this.#options.view(), under = (stage === 'arriving' || stage === 'leaving') && !this.#options.dialogOpen(), again = event.timeStamp < this.#until, {key = '', code = '', pointerId = null} = event, id = code || key;
    const skip = () => { stop(event); if (under) { chess?.skip(); this.#until = event.timeStamp + PRESSED_TWICE; } };
    if (type === 'keydown') {
      const aside = ASIDE.has(key) || event.ctrlKey || event.altKey || event.metaKey;
      if (event.repeat) { if (under && !aside || this.#kept.has(id) || !stage && this.#had.has(id)) stop(event); return; }
      this.#kept.delete(id); if (stage) this.#had.add(id); else this.#had.delete(id);
      if (aside || (key === 'Enter' || key === ' ') && onControl(event) || !under && !again) return;
      this.#kept.add(id); skip();
    } else if (type === 'keyup') { this.#had.delete(id); if (this.#kept.delete(id)) stop(event); }
    else if (type === 'pointerdown') { this.#finger = null; if ((under || again) && !onControl(event)) { this.#finger = pointerId; skip(); } }
    // The click comes after the finger has gone, and to whatever has appeared under it since. Safari's says nothing of the finger, but it isn't one made
    // by the keyboard, which counts no presses.
    else if (this.#finger !== null && (pointerId === this.#finger || type === 'click' && pointerId === null && event.detail !== 0)) { stop(event); if (type !== 'pointerup') this.#finger = null; }
  }
}
