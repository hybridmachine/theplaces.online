import type {TableScreen} from './types.ts';
import type {Piece, PuzzleView, PuzzleState} from '../../../shared/jigsaw.ts';
import type {TableElement, TableKey} from './dom.ts';
import {bounds, keyEvent, tableWindow} from './dom.ts';
import {required} from '../../../shared/guards.ts';

export interface KeyOptions {
  buttons: TableElement[];
  lid: TableElement;
  speech: Speech;
  on: {
    look(): {state: PuzzleState | null; view: PuzzleView | null; screen: TableScreen; top: number;
      shapes?: ReturnType<typeof import('./table-draw.ts').outlines>; held?: {index: number; keys?: boolean} | null};
    used(): void;
    choose(): void;
    lift(index: number): void;
    put(): void;
    nudge(dx: number, dy: number): void;
    turn(index: number, direction: number): void;
    zoom(way: number): void;
    whole(): void;
    see(view: PuzzleView): void;
  };
}

import {COLS, COUNT, PIECE, TABLE, groupOf} from '../../../shared/jigsaw.ts';
import {hitPiece} from './table-draw.ts';
import {showing, toScreen, toTable} from './table-view.ts';

// Playing by keyboard: which piece is chosen, what the keys do to it, and what is said of it.
const WAYS: Record<string, number[]> = {ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1]};
const STEP = 500, STRIDE = 3000;                     // 1/100 mm an arrow moves a lifted piece, and with Shift
const SETTLED = 300, SOON = 60, WAKING = 200;        // ms without another arrow before anything is said; before anything else is, so that the same words twice are heard twice; and after the table comes within reach, so that a screen reader has found the region
const OTHER = new Set(['+', '=', '-', '_', '0']);    // zooming
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);
const MARGIN = 14;                                   // px left clear round the chosen piece
const LOOKS = [[0, 0], [-1000, -1100], [1000, -1100], [-1000, 1100], [1000, 1100]];   // places on a piece that no neighbour's tab reaches
export const WORDS = {
  lifted: 'Lifted.', down: 'Put down.', turned: 'Turned.', joined: 'Joined.', whole: 'The picture is complete. It can now be hung on the wall.',
  keys: 'Arrow keys choose a piece. Space or Enter lifts it, and puts it down. While it is lifted, arrow keys move it, further with Shift. R turns it, and Shift R turns it the other way. Plus and minus zoom, and 0 shows the whole table. Escape puts it down, or steps back.',
};

// ——— Finding the way ———

// The piece to go to from `from`, one way along [x, y], or -1. A group is one thing: its own pieces are passed over, it is come into at
// whichever piece is nearest, and left from there. What lies more that way than across it comes first, however far: if the nearest on that
// side were taken whatever its angle, some pieces could never be reached. Pieces lying exactly together are held a hair apart, by number.
export function nearestPiece({pieces}: Pick<PuzzleState, 'pieces'>, from: number, [wx, wy]: readonly number[]) {
  const p = pieces[from], hair = (i: number) => [i * .01, i * 37 % COUNT * .01], [hx, hy] = hair(from);
  let best = -1, least = Infinity;
  for (let i = 0; i < COUNT; i++) {
    const q = pieces[i];
    if (q.group === p.group) continue;
    const x = q.x - p.x + hair(i)[0] - hx, y = q.y - p.y + hair(i)[1] - hy, along = x * wx + y * wy, across = Math.abs(x * wy + y * wx);
    if (along <= 0) continue;
    const far = Math.hypot(x, y) + (across > along ? 1e6 : 0);
    if (far < least) { least = far; best = i; }
  }
  return best;
}
// [left, top, right, bottom] of these pieces, without their tabs.
function around({pieces}: PuzzleState, members: readonly number[]) {
  const half = Math.max(...PIECE) / 2, xs = members.map(i => pieces[i].x), ys = members.map(i => pieces[i].y);
  return [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half];
}

// ——— What is said ———

const PLACES = [['upper left', 'upper middle', 'upper right'], ['middle left', 'centre', 'middle right'], ['lower left', 'lower middle', 'lower right']];
function placeOf(state: PuzzleState, index: number) {
  const [x0, y0, x1, y1] = around(state, groupOf(state, index)), third = (v: number, size: number) => Math.min(2, Math.max(0, Math.floor(v / size * 3)));
  return PLACES[third((y0 + y1) / 2, TABLE[1])][third((x0 + x1) / 2, TABLE[0])];
}
// What someone who can see it would say of it, and no more: never which piece it is or where it belongs.
export function describePiece(state: PuzzleState, index: number) {
  const members = groupOf(state, index), sides = (i: number) => Number(i % COLS === 0 || i % COLS === COLS - 1) + Number(i < COLS || i >= COUNT - COLS), most = Math.max(...members.map(sides));
  const kind = members.length === 1 ? `${['Inner', 'Edge', 'Corner'][most]} piece, loose` : `Joined pieces${['', ' with an edge', ' with a corner'][most]}`;
  return `${kind}, ${placeOf(state, index)}.`;
}
// The one region that speaks for the table. What passes, as an arrow is held, gives way to what comes next until it settles; all else is said. While it is held, since nobody could hear it, all that is said waits.
export class Speech {
  node: Pick<TableElement, 'textContent'>;

  #said: string[] = []; #passing = ''; #timer?: ReturnType<typeof setTimeout>; #held = false;
  constructor(node: Pick<TableElement, 'textContent'>) { this.node = node; }
  say(text: string, passing = false) {
    if (passing) this.#passing = text;
    else { this.#said.push(this.#passing, text); this.#passing = ''; }
    this.node.textContent = '';
    this.#speak(passing ? SETTLED : SOON);
  }
  #speak(after: number) {
    clearTimeout(this.#timer);
    if (!this.#held) this.#timer = setTimeout(() => { const words = [...this.#said, this.#passing].filter(Boolean).join(' '); this.hush(); this.node.textContent = words; }, after);
  }
  hold() { this.#held = true; clearTimeout(this.#timer); }
  release() { this.#held = false; if (this.#said.length || this.#passing) this.#speak(WAKING); }
  hush() { clearTimeout(this.#timer); this.#said = []; this.#passing = ''; this.node.textContent = ''; }
}

// ——— The keys ———

// Listens on the table's canvas, so only while that has focus. `buttons` are what stands along the bottom of the screen and `lid` in its top
// right corner. It calls:
//   look()                     for {state, view, screen, shapes, held, top} as they are: held is {index, keys} or null, top the px kept for the page's buttons, and no state means there is nothing to play with
//   used()                     a key has been used here, or focus has come by one
//   choose()                   another piece is chosen, or the same one shown again
//   lift(index), put()         never from a key that is only being held down
//   nudge(dx, dy)              for what is lifted, on the table
//   turn(index, direction)
//   zoom(way), whole()
//   see(view)                  where to look, to keep the chosen piece clear
export class TableKeys {
  declare on: KeyOptions['on'];
  declare canvas: TableElement;
  declare speech: Speech;
  declare lid: TableElement;
  declare buttons: TableElement[];

  chosen = -1; shown = false;   // which piece, and whether it is outlined: not once a pointer has taken over
  #trail: {from: number; to: number; way: readonly number[]}[] = []; #trod: PuzzleState | null = null;    // the ways taken since the pieces last moved, {from, to, way}: the opposite arrow goes back along them
  #mark: {state: PuzzleState; index: number; hidden: boolean} | null = null;                 // {state, chosen, hidden} as last looked at
  #byKey;                       // whether a key, and not a pointer, was the last thing used on the page. The browser's own :focus-visible forgets the pointer sooner
  #listening = new AbortController();
  constructor(canvas: TableElement, {on, speech, buttons, lid}: KeyOptions) {
    Object.assign(this, {canvas, on, speech, buttons, lid});
    const {signal} = this.#listening, page = canvas.ownerDocument;
    this.#byKey = !!page.activeElement?.matches?.(':focus-visible');   // it is the button that was pressed to come here
    tableWindow(page).addEventListener('pointerdown', () => { this.#byKey = false; this.#ring(false); }, {signal, capture: true});
    tableWindow(page).addEventListener('keydown', event => { if (!keyEvent(event)) return; const {key, ctrlKey, altKey, metaKey} = event; if (!ctrlKey && !altKey && !metaKey && !MODIFIERS.has(key)) this.#byKey = true; }, {signal, capture: true});
    canvas.addEventListener('keydown', event => { if (keyEvent(event)) this.#down(event); }, {signal});
    canvas.addEventListener('focus', () => { this.#ring(this.#byKey); if (this.#byKey) on.used(); }, {signal});
  }
  look() { return this.on.look(); }
  // The pieces can be reached for as long as there are any to move, those of the puzzle called `title`.
  offer(title: string | null) {
    this.canvas.tabIndex = title ? 0 : -1;
    if (title) { this.canvas.setAttribute('aria-label', `Jigsaw table: ${title}`); this.canvas.removeAttribute('aria-hidden'); } else this.canvas.setAttribute('aria-hidden', 'true');
  }
  // The ring round the table while it has focus, for keys alone.
  #ring(on: boolean) { const name = on ? 'keyed' : ''; if (this.canvas.className !== name) this.canvas.className = name; }
  // A pointer goes down on the table, on this piece or on none.
  point(index = this.chosen) { this.chosen = index; if (this.shown) { this.shown = false; this.on.choose(); } }
  forget() { this.chosen = -1; this.shown = false; this.#mark = null; this.#trail = []; this.#trod = null; }
  dispose() { this.#listening.abort(); }

  #down(event: TableKey) {
    const {key, shiftKey, repeat} = event, {state, held} = this.look(), way = WAYS[key], turns = key === 'r' || key === 'R', lifts = key === ' ' || key === 'Enter';
    if (event.ctrlKey || event.altKey || event.metaKey || !state || !(way || turns || lifts || OTHER.has(key))) return;
    event.preventDefault();
    if (repeat && (turns || lifts)) return;
    // In a pointer's hand it can only be turned.
    if (held && !held.keys) { if (turns) this.on.turn(held.index, shiftKey ? -1 : 1); return; }
    this.on.used(); this.#ring(true);
    if (key === '0') { this.on.whole(); return; }
    if (!way && !turns && !lifts) { this.on.zoom(key === '-' || key === '_' ? -1 : 1); return; }
    if (held && way) {
      const far = shiftKey ? STRIDE : STEP;
      this.on.nudge(way[0] * far, way[1] * far); this.keepClear();
      this.speech.say(placeOf(this.#active().state, held.index).replace(/^./, c => c.toUpperCase()) + '.', true);
    } else if (held && lifts) this.on.put();
    else if (!this.#found()) this.#choose(this.#middle());
    else if (way) this.#go(way);
    else if (turns) { this.#show(); this.on.turn(this.chosen, shiftKey ? -1 : 1); this.keepClear(); }
    else { this.#show(); this.on.lift(this.chosen); this.speech.say(WORDS.lifted); this.keepClear(); }
  }
  // Whether there is a piece to go on from. One that was last touched by a pointer and has since gone out of sight is not.
  #active() {
    const {state, view, ...rest} = this.look();
    return {...rest, state: required(state, 'active puzzle'), view: required(view, 'active view')};
  }
  #found() {
    if (this.chosen < 0 || this.shown) return this.chosen >= 0;
    const {state, view, screen} = this.#active(), {x, y} = state.pieces[this.chosen], [sx, sy] = toScreen(view, screen, [x, y]);
    return sx > 0 && sy > 0 && sx < screen.width && sy < screen.height;
  }
  #middle() {
    const {state, view, screen} = this.#active(), [x, y] = toTable(view, screen, [screen.width / 2, screen.height / 2]), far = (p: Piece) => Math.hypot(p.x - x, p.y - y);
    return state.pieces.reduce((best, p, i) => far(p) < far(state.pieces[best]) ? i : best, 0);
  }
  #go(way: readonly number[]) {
    const {state} = this.#active(), last = this.#trail.at(-1);
    if (this.#trod !== state) { this.#trod = state; this.#trail = []; }
    else if (last?.to === this.chosen && last.way[0] === -way[0] && last.way[1] === -way[1]) { this.#trail.pop(); this.#choose(last.from); return; }
    const to = nearestPiece(state, this.chosen, way);
    if (to < 0) { this.#show(); return; }
    this.#trail.push({from: this.chosen, to, way});
    this.#choose(to);
  }
  #show() { if (!this.shown) { this.shown = true; this.on.choose(); } }
  #choose(index: number) {
    this.chosen = index; this.shown = true;
    this.on.choose(); this.keepClear();
    this.speech.say(describePiece(this.#active().state, index), true);
  }
  // Looks no further along than it must for the chosen piece, and its group if there is room, to be clear of everything on the screen.
  keepClear(view = this.look().view) {
    if (!view) return;
    if (!this.shown) { this.on.see(view); return; }
    const {state, screen, top} = this.#active(), all = around(state, groupOf(state, this.chosen)), lid = this.lid.hidden ? null : bounds(this.lid);
    const bottom = Math.min(screen.height, ...this.buttons.map(node => bounds(node)).filter(at => at.height).map(at => at.top)), free = [MARGIN, top + MARGIN, screen.width - MARGIN, bottom - MARGIN];
    const fits = [0, 1].every(i => (all[i + 2] - all[i]) * view.scale / 100 <= (free[i + 2] - free[i]) * .8);
    this.on.see(showing(view, screen, fits ? all : around(state, [this.chosen]), free, lid && [lid.left - MARGIN, 0, screen.width, lid.bottom + MARGIN]));
  }
  // Where the chosen piece is on the screen, for zooming there. Null if it is not shown.
  get at() { const {state, view, screen} = this.look(), p = this.shown && state?.pieces[this.chosen]; return p && view ? toScreen(view, screen, [p.x, p.y]) : null; }
  // What to outline: {index, hidden}, or null. A piece almost wholly beneath others is hidden: its shape is then not drawn, only where it lies.
  mark() {
    const {state, shapes, held} = this.look();
    if (!state || !shapes || !this.shown) return null;
    if (this.#mark?.state !== state || this.#mark.index !== this.chosen) {
      const members = groupOf(state, this.chosen), loose = members.length === 1;
      const seen = (i: number, [x, y]: readonly number[]) => state.pieces[hitPiece(state, shapes, [state.pieces[i].x + x, state.pieces[i].y + y])]?.group === state.pieces[i].group;
      const [some, all] = held ? [1, 1] : loose ? [LOOKS.filter(at => seen(this.chosen, at)).length, LOOKS.length] : [members.filter(i => seen(i, [0, 0])).length, members.length];
      this.#mark = {state, index: this.chosen, hidden: some < all * .3};
    }
    return this.#mark;
  }
}
