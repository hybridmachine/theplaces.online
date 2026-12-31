// The player's hand: turns presses, drags and keys into what `ChessPlay` is asked to do, and carries the pieces while they are held or on
// their way. Turns, the chosen piece and the rules belong to `ChessPlay`. The page calls `frame` and draws what `pieces` and `marks` say.
import {DARK, LIGHT, nameOf, type Board, type Kind, type Move, type Square} from '../../../shared/chess/board.ts';
import {taken} from '../../../shared/chess/game.ts';
import {PIECE_NAMES, describeSquare} from '../../../shared/chess/notation.ts';
import {MARKS, centreOf} from './camera.ts';
import {BoardInput, type BoardElement, type Intentions, type Point} from './input.ts';
import {BoardKeys} from './keys.ts';
import {animate, piecesAt, renumbered, settle, type Held, type Moving, type Placed} from './motion.ts';
import {HEIGHTS, type createPieces} from './pieces.ts';
import type {ChessPlay} from './play.ts';
import type {Marks} from './scene.ts';
import type {BoardView} from './view.ts';

/** What the hand needs of the game. */
export type Playable = Pick<ChessPlay, 'phase' | 'selected' | 'board' | 'moves' | 'lost' | 'promoting' | 'trying' | 'ways' | 'tap' | 'tryMove' | 'refuse' | 'pointing'> & {readonly kept: {readonly seed: number} | null};
export interface HandElement extends BoardElement {matches(selector: string): boolean}
export interface HandOptions {
  play: Playable; view: BoardView;
  /** How far along a line a piece's carving is first met, or null. */
  meets: ReturnType<typeof createPieces>['meets'];
  /** Steadily rising, in ms. */
  now(): number;
  /** The marks or the view have changed. */
  changed(): void;
  /** Says what is on the square the marker has come to. */
  speak(text: string): void;
  /** Escape, on the board. The page asks `back` of this hand first. */
  escape(): void;
}

// How high a piece rides in the hand, where a finger would hide it lower down, and when chosen, in squares.
const HAND = {mouse: .3, touch: .6}, REST = .14;
// In ms: for a piece to come to the hand, and how long a tap waits to see whether it is the first of two.
const GATHER = 110, SECOND = 350;
// As far as a piece can be carried, over the lip of the box.
const REACH = {x: 5.3, z: 4.6};

/** A piece's square, and where it was let go or waits. */
interface Aim {readonly from: Square; readonly to: Square}
/** `off` is how far the piece was from the pointer when picked up, which it makes good in the first moments. `over` is for a piece that waits above the square it is going to, which is `to`. */
interface Carried {square: Square; at: [number, number, number]; lift: number; off: [number, number]; since: number; over: boolean; to?: Square}

export class ChessHand {
  readonly #options: HandOptions;
  readonly #element: HandElement;
  readonly #input: BoardInput;
  readonly #keys: BoardKeys;
  readonly #listening = new AbortController();
  #held: Carried | null = null; #aim: Square | null = null; #letGo: (Held & Aim) | null = null;
  #moving: Moving | null = null;
  readonly #raised = new Map<Square, number>();
  // A capture by a tap, which a second tap would turn into a dive. `due` is null while a press is down that may yet be that one.
  #waiting: {from: Square; to: Square; due: number | null} | null = null;
  // Where the last press was on a mark, what a tap there means, and what was picked there.
  #marked: {to: Square; seen: Square | null} | null = null;
  #sent: {to: Square; seen: Square | null; at: number} | null = null; #pressed = 0;
  #front: {chosen: Square; seen: Square} | null = null;
  // What the last tap chose, if that is all it did.
  #chose: Square | null = null;
  #choosing = false; #marker = false; #touch = false; #early = false; #before: number;
  #seen: {board: Board; moves: readonly Move[]; seed: number | undefined; looksBack: boolean};

  constructor(element: HandElement, options: HandOptions) {
    this.#element = element; this.#options = options; this.#before = options.now(); this.#seen = this.#look();
    const {view, now, changed} = options, {signal} = this.#listening, on: Intentions = {
      tap: at => this.#tap(this.#marked?.to ?? at, false), dive: at => this.#dive(this.#front?.chosen === at ? this.#front.seen : at, this.#pressed),
      lift: at => this.#lift(at), drag: point => this.#drag(point), drop: at => this.#drop(at), cancel: () => this.#putBack(),
      turn: (dx, dy) => { if (!this.#early) this.#turn(dx, dy); },
      zoom: (factor, at, from) => { view.zoom(factor, at ?? view.pointOf(this.#keys.square, now()), from, now()); changed(); },
      cursor: at => { this.#marker = true; view.show(at, now()); changed(); }
    };
    this.#input = new BoardInput(element, {pick: (x, y) => this.#pick({x, y}), alone: (point, picked) => this.#alone(point, picked), on});
    this.#keys = new BoardKeys(element, {
      on: {...on, tap: at => { this.#marker = true; this.#telling(() => { this.#tap(at, true); }); }, dive: at => { this.#telling(() => { this.#dive(at, now()); }); }, turn: (dx, dy) => this.#turn(dx, dy), cancel: () => { this.#telling(() => { options.escape(); }); }},
      look: () => ({turn: view.turned, diving: view.diving}), speak: at => this.#speak(at)
    });
    // After the input's own listeners, so by the time a press ends here it has been given its meaning.
    const listen = (type: string, handle: (event: Event) => void) => element.addEventListener(type, handle, {signal});
    listen('pointerdown', event => this.#press(event)); listen('pointermove', event => this.#hover(event));
    listen('pointerup', () => { const waiting = this.#waiting; if (waiting?.due === null) { this.#waiting = null; this.#send(waiting); changed(); } });
    // The press was lost, so nobody can say what it was going to be.
    for (const type of ['pointercancel', 'lostpointercapture']) listen(type, () => { if (this.#waiting?.due === null) this.#forget(); });
    const page = element.ownerDocument; page.defaultView?.addEventListener('blur', () => this.#forget(), {signal}); page.addEventListener('visibilitychange', () => { if (page.hidden) this.#forget(); }, {signal});
    listen('focus', () => { if (element.matches(':focus-visible')) { this.#marker = true; changed(); } });
    listen('blur', () => { this.#marker = false; this.#forget(); changed(); });
    // Whoever presses something else has turned to that, and a move that still waits would be made behind their back.
    page.addEventListener('pointerdown', event => { if (event.target !== element) this.#forget(); }, {signal, capture: true});
  }
  dispose() { this.#listening.abort(); this.#input.dispose(); this.#keys.dispose(); }

  // ——— For the page ———

  /** The last pieces to be set going, which may be at rest by now. */
  get moving() { return this.#moving; }
  /** When the last piece to be moved comes to rest, or did. */
  get rests() { return this.#moving?.until ?? -Infinity; }
  /** 'choosing' once Dive has been pressed and until a piece is, and then 'beside' it. */
  get dived(): 'above' | 'choosing' | 'beside' { return this.#options.view.diving ? 'beside' : this.#choosing ? 'choosing' : 'above'; }
  /** The next piece tapped is the one to dive to. Asked again, it isn't. */
  dive() { if (this.#options.view.diving || this.#options.play.phase === 'promoting') return; this.#telling(() => { this.#rest(); }); this.#choosing = !this.#choosing; this.#options.changed(); }
  rise() { this.#options.view.rise(this.#options.now()); this.#options.changed(); }
  /** Steps back from the last thing begun here. False if there was nothing. */
  back(): boolean {
    const {play, view} = this.#options;
    if (this.#held && !this.#held.over) this.#input.cancel();
    else if (this.#waiting || play.phase === 'promoting' || play.selected !== null) this.#rest();
    else if (this.#choosing) this.dive();
    else if (view.diving) this.rise();
    else return false;
    return true;
  }
  marks(): Marks {
    const {play} = this.#options, {board, selected} = play, legal = play.ways(selected), last = play.moves.at(-1), captures = legal.filter(move => taken(board, move)).map(({to}) => to);
    return {
      from: selected, quiet: legal.map(({to}) => to).filter(to => !captures.includes(to)), captures, last: last ? [last.from, last.to] : null,
      check: board.inCheck() ? board.kingOf(board.turn) : null, cursor: this.#aim ?? this.#waiting?.to ?? this.#over?.to ?? (this.#marker ? this.#keys.square : null)
    };
  }
  /** Every piece at this moment, in the hand or out of it. Call it once a frame. */
  frame(time: number): Placed[] {
    const waiting = this.#waiting; if (waiting && waiting.due !== null && time >= waiting.due) { this.#waiting = null; this.#send(waiting); this.#options.changed(); }
    const {play, view} = this.#options, passed = Math.min(100, Math.max(0, time - this.#before)), held = this.#held; this.#before = time;
    const standing = piecesAt(play.board, play.lost, this.#moving, time);
    for (const piece of standing) {
      if (held?.square === piece.id) {
        const [x, y, z] = held.at, k = held.since < 0 ? 0 : Math.max(0, 1 - (time - held.since) / GATHER), up = held.over ? held.lift : this.#touch ? HAND.touch : HAND.mouse;
        piece.at = [x + held.off[0] * k * k, y, z + held.off[1] * k * k]; held.lift += (up - held.lift) * Math.min(1, passed / 40); piece.lift = held.lift; continue;
      }
      // One that has been chosen stands a little higher.
      const want = play.selected === piece.id ? REST : 0, was = this.#raised.get(piece.id) ?? 0; if (!want && !was) continue;
      const lift = view.reduced ? want : was + (want - was) * Math.min(1, passed / 50); if (lift < .002) this.#raised.delete(piece.id); else this.#raised.set(piece.id, lift);
      piece.lift += lift;
    }
    return view.fade(standing, time);
  }
  /** Call it whenever the game says that it has changed. A move sets a piece going, whoever made it. Anything else is simply set out as it now stands. */
  follow() {
    const {play, view, now} = this.#options, was = this.#seen, next = this.#look(), {moves} = next, count = was.moves.length; this.#seen = next;
    const looksBack = next.looksBack || was.looksBack;
    if (next.seed !== was.seed || moves !== was.moves && (looksBack || !(moves.length >= count && moves.length <= count + 1 && was.moves.every((move, i) => same(move, moves[i]))))) {
      this.#held = this.#letGo = this.#moving = null; this.#forget(); this.#raised.clear(); this.#input.cancel();
      // Whoever is down beside a piece would find another there, or none.
      if (next.seed !== was.seed || looksBack) { this.#choosing = false; view.rise(now()); }
    } else if (moves.length > count) this.#glide(was.board, moves[count]);
    const over = this.#over, held = this.#held;
    if (over && !held?.over) this.#offer(over, was.board);
    else if (held && (held.over ? !over : play.phase !== 'yours')) { this.#settle(held); this.#input.cancel(); }
  }

  // ——— What is so just now ———

  #look() { const {board, moves, kept, phase} = this.#options.play; return {board, moves, seed: kept?.seed, looksBack: phase === 'review'}; }
  /** A move that has been chosen and can't be made yet, by a pawn that is to say what it becomes or by a piece whose move is being looked over. */
  get #over() { const {promoting, trying} = this.#options.play; return promoting ?? trying; }
  get #gliding() { return this.#moving !== null && this.#options.now() < this.#moving.until; }
  /** Whether a piece may be touched. */
  get #yours() { return this.#options.play.phase === 'yours' && !this.#gliding && !this.#options.view.diving && !this.#held; }
  #mine(at: Square | null) { return at !== null && this.#options.play.board.at(at)?.side === LIGHT; }
  #takes(from: Square | null, at: Square) { const {play} = this.#options; return play.ways(from).some(move => move.to === at && taken(play.board, move) !== null); }
  #legal(from: Square | null, at: Square | null) { return at !== null && this.#options.play.ways(from).some(({to}) => to === at); }

  /** The square meant by a point. A piece is wherever it is seen. One in the hand goes to the square under it, or to the piece it is held against. */
  #pick(point: Point): Square | null {
    const {play, view, now} = this.#options, time = now(), floor = view.squareAt(point, time), [front, behind] = view.piecesUnder(point, play.board, time), held = this.#held;
    if (held && !held.over) return !this.#legal(held.square, floor) && front !== held.square && front !== undefined && this.#legal(held.square, front) ? front : floor;
    if (front === undefined) return floor;
    // From above, the king's anchor stands before the pawn that most often moves first. What can't move gives way to what can.
    const through = this.#yours && !this.#choosing && !play.pointing && !this.#legal(play.selected, front) && !play.ways(front).length && behind !== undefined && play.ways(behind).length > 0;
    if (through) this.#front = {chosen: behind, seen: front}; else if (this.#front?.chosen === front) this.#front = null;
    return through ? behind : front;
  }

  /**
   * What a tap means on a mark, or null where there is none. The mark is meant wherever it shows, even in the room that `#pick` gives round a
   * piece. Where a carving covers it, whoever that is has been tapped. So it is with the rest of an empty square that can be moved to, as a
   * spoke of the king's wheel may reach out of his room. `picked` is what `#pick` said of the same point,
   * and `shows` is whether the mark itself was touched.
   */
  #markAt(point: Point, picked: Square | null): {meant: Square; shows: boolean} | null {
    const {play, view, now} = this.#options, time = now(), from = play.selected, at = view.squareAt(point, time), under = view.ground(point, time); if (!this.#yours || this.#choosing || at === null || !under || !this.#legal(from, at)) return null;
    const [x, , z] = centreOf(at), across = Math.abs(under[0] - x), along = Math.abs(under[1] - z), far = Math.hypot(across, along);
    const marked = this.#takes(from, at) ? Math.abs(far - MARKS.ring) <= MARKS.band && Math.min(across, along) >= MARKS.gap : far <= MARKS.dot; if (!marked && (picked !== at || play.board.at(at))) return null;
    const over = this.#carvingAt(point, time); if (over === null) return marked ? {meant: at, shows: true} : null;
    // A king that can't move still gives way to the pawn behind it.
    return {meant: this.#front?.seen === over && this.#front.chosen === picked ? picked : over, shows: false};
  }
  #onMark(point: Point, picked: Square | null): Square | null { return this.#markAt(point, picked)?.meant ?? null; }
  /** Whether a press right after the one that chose a piece is on one of its marks, where the mark shows. Then it is a move, and not the second half of a double tap. */
  #alone(point: Point, picked: Square | null) { return this.#chose !== null && this.#chose === this.#options.play.selected && this.#markAt(point, picked)?.shows === true; }
  /** The piece whose carving is what shows at a point, to a hair. It is only worth asking where the chosen piece could go. */
  #carvingAt(point: Point, time: number): Square | null {
    const {play, view, meets} = this.#options, {from, way} = view.sight(point, time); let over: Square | null = null, near = Infinity;
    for (let square = 0; square < 64; square++) {
      const piece = play.board.at(square), far = piece && meets({...piece, at: centreOf(square), lift: this.#raised.get(square) ?? 0}, from, way);
      if (far !== null && far < near) { near = far; over = square; }
    }
    return over;
  }

  // ——— What the player does ———

  /** Lets go of whatever has been chosen or begun by taps. */
  #rest() { this.#waiting = null; if (this.#held && !this.#held.over) return; this.#options.play.tap(null); }
  #forget() { if (this.#waiting) { this.#waiting = null; this.#options.changed(); } }
  #tap(at: Square | null, sure: boolean) {
    const {play} = this.#options, was = play.selected; this.#chose = null; this.#touched(at, sure);
    if (play.selected !== was) this.#chose = play.selected;
  }
  #touched(at: Square | null, sure: boolean) {
    const {play, view, now, changed} = this.#options; this.#waiting = null;
    if (this.#held && !this.#held.over) return;
    if (this.#choosing) { if (at !== null && play.board.at(at)) this.#dive(at, now()); else this.dive(); return; }
    if (play.phase === 'promoting') { play.tap(null); return; }
    if (view.diving && !play.pointing) return;
    // What is chosen before a piece has come to rest stays chosen. It can't be sent anywhere until then.
    if (this.#gliding && play.phase === 'yours' && !play.pointing) { if (this.#mine(at) && at !== play.selected) play.tap(at); return; }
    const from = play.selected;
    if (from === null || at === null || !this.#legal(from, at)) { play.tap(at); return; }
    // On a piece, this may be the first tap of two, and a double tap only dives. The square answers at once and the move waits to see.
    if (sure || !play.board.at(at)) this.#send({from, to: at}); else { this.#waiting = {from, to: at, due: now() + SECOND}; changed(); }
  }
  #send({from, to}: {from: Square; to: Square}) {
    if (!this.#yours) return;
    this.#sent = {to, seen: this.#marked?.to === to ? this.#marked.seen : to, at: this.#options.now()}; this.#options.play.tryMove(from, to);
  }
  /** `pressed` is when the press began that asked for it. */
  #dive(at: Square, pressed: number) {
    const {play, view, now, changed} = this.#options, piece = play.board.at(at), sent = this.#sent, again = sent !== null && (sent.to === at || sent.seen === at) && pressed - sent.at < SECOND; this.#waiting = null;
    // Twice on the square a piece has just been sent to is one tap too many, not a wish to dive.
    if (!piece || this.#held || play.phase === 'promoting' || again) { changed(); return; }
    this.#choosing = false; this.#rest(); view.dive(at, piece.kind, now()); changed();
  }
  #lift(at: Square): boolean {
    const {play, view, changed} = this.#options;
    // Reaching for a piece while another still glides is only a little early. It lifts nothing, but nor should it swing the board.
    this.#early = this.#gliding && !view.diving && this.#mine(at); if (this.#choosing || !this.#yours || !this.#mine(at)) return false;
    this.#waiting = null; if (play.selected !== at) play.tap(at);
    if (play.selected !== at) return false;   // the clock ran out
    this.#held = {square: at, at: centreOf(at), lift: this.#raised.get(at) ?? 0, off: [0, 0], since: -1, over: false}; changed(); return true;
  }
  #drag(point: Point) {
    const {view, now, changed} = this.#options, held = this.#held; if (!held || held.over) return;
    const under = view.ground(point, now()); if (!under) return;
    const x = Math.min(REACH.x, Math.max(-REACH.x, under[0])), z = Math.min(REACH.z, Math.max(-REACH.z, under[1])), [fromX, , fromZ] = held.at;
    if (held.since < 0) Object.assign(held, {off: [fromX - x, fromZ - z], since: now()});
    held.at = [x, 0, z];
    const over = this.#pick(point), next = this.#legal(held.square, over) ? over : null; if (next !== this.#aim) { this.#aim = next; changed(); }
  }
  #drop(at: Square | null) {
    const {play, view} = this.#options, held = this.#held; if (!held || held.over) return;
    const {square: from} = held;
    // Asked again here, for much can happen while a piece is held.
    if (at === null || view.diving || !this.#legal(from, at)) {
      this.#settle(held);
      // Put down where it was, it stays chosen, as after a tap. Anywhere else, why it can't stay there may be asked.
      if (at !== from && play.phase === 'yours') { play.tap(null); if (at !== null) play.refuse(from, at); } else this.#options.changed();
      return;
    }
    this.#held = this.#aim = null; this.#letGo = {from, to: at, at: held.at, lift: held.lift}; play.tryMove(from, at);
    // It was refused, as when the clock has just run out.
    if (this.#letGo) { this.#letGo = null; this.#settle(held); this.#options.changed(); }
  }
  /** Lets go of a piece in the hand without moving it. */
  #putBack() {
    const {play, changed} = this.#options, held = this.#held; if (!held || held.over) return;
    this.#settle(held); if (play.phase === 'yours') play.tap(null); else changed();
  }
  #settle({square, at, lift}: Carried) { this.#held = this.#aim = null; this.#moving = settle(square, {at, lift}, this.#options.now(), this.#options.view.reduced); }
  #turn(dx: number, dy: number) { this.#options.view.turn(dx, dy, this.#options.now()); this.#options.changed(); }
  /** Does what a key asks for, and says so if that picked a piece up or put one back. A move is read out by the game. */
  #telling(act: () => void) {
    const {play, speak} = this.#options, was = play.selected, {length} = play.moves; act(); const is = play.selected; if (is === was || play.phase !== 'yours' || play.moves.length !== length) return;
    const at = is ?? was, piece = at === null ? null : play.board.at(at); if (at === null || !piece) return;
    const name = `${PIECE_NAMES[piece.kind].replace(/^./, letter => letter.toUpperCase())} on ${nameOf(at)}`, ways = new Set(play.ways(is).map(({to}) => to)).size;
    speak(is === null ? `${name} put back.` : `${name} picked up. ${ways ? `It can go to ${ways} square${ways === 1 ? '' : 's'}.` : 'It has nowhere to go just now.'}`);
  }
  #speak(at: Square) { const {play, speak} = this.#options; speak(describeSquare(play.board, at) + (play.selected === at ? ', picked up' : this.#legal(play.selected, at) ? ', you can move here' : '')); }

  #press(event: Event) {
    const {changed, now} = this.#options; if (!isPointer(event) || event.button) return;
    this.#marker = this.#early = false; this.#touch = event.pointerType !== 'mouse'; this.#pressed = now();
    const {left, top} = this.#element.getBoundingClientRect(), point = {x: event.clientX - left, y: event.clientY - top}, seen = this.#pick(point), to = this.#onMark(point, seen), at = to ?? seen; if (at !== null) this.#keys.square = at;
    this.#marked = to === null ? null : {to, seen};
    // A capture that is waiting for a second tap waits for this press to show what it is, however slow. If it was neither that nor anything else, on it goes.
    if (this.#waiting) this.#waiting.due = null;
    changed();
  }
  #hover(event: Event) {
    if (!isPointer(event) || event.pointerType !== 'mouse' || event.buttons) return;
    const {left, top} = this.#element.getBoundingClientRect(), point = {x: event.clientX - left, y: event.clientY - top}, seen = this.#yours ? this.#pick(point) : null, at = this.#onMark(point, seen) ?? seen;
    this.#element.style.cursor = this.#options.play.pointing ? 'help' : this.#legal(this.#options.play.selected, at) ? 'pointer' : this.#mine(at) ? 'grab' : '';
  }

  // ——— What the game does ———

  #glide(before: Board, move: Move) {
    const {play, view, now} = this.#options, held = this.#held, own = this.#letGo ?? (held?.over ? {...held, from: held.square} : null);
    // It sets out from the hand only if this is the move the hand made. Another tab may have made one instead.
    const from = own?.from === move.from && own.to === move.to ? {at: own.at, lift: own.lift} : undefined; this.#letGo = null; if (held?.over) this.#held = null;
    this.#raised.set(move.to, from ? 0 : this.#raised.get(move.from) ?? 0); this.#raised.delete(move.from);
    view.renumber(renumbered(before, move, play.lost[before.turn === DARK ? LIGHT : DARK].length - 1));
    this.#moving = animate(before, move, now(), view.reduced, from);
  }
  /** The piece waits above the square it is going to, so that the choice shows at once. If it isn't to go there after all, `follow` sends it home. */
  #offer({from, to}: {from: Square; to: Square}, board: Board) {
    const victim: Kind | undefined = board.at(to)?.kind, [x, , z] = centreOf(to), at = this.#letGo?.at ?? centreOf(from); this.#letGo = null;
    this.#held = {square: from, at: [x, 0, z], lift: victim ? HEIGHTS[victim] + .04 : HAND.mouse, off: [at[0] - x, at[2] - z], since: this.#options.now(), over: true, to};
  }
}
const same = (a: Move, b: Move | undefined) => a.from === b?.from && a.to === b.to && a.promotion === b.promotion;
const isPointer = (event: Event): event is Event & Pick<PointerEvent, 'clientX' | 'clientY'> & Partial<Pick<PointerEvent, 'pointerType' | 'button' | 'buttons'>> =>
  'clientX' in event && typeof event.clientX === 'number' && 'clientY' in event && typeof event.clientY === 'number';
