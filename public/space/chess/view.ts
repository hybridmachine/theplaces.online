// The eye from moment to moment: where the player has turned, zoomed and dived to, the journeys between, and what lies under a point of the
// screen. It draws nothing, and holds nothing of the game.
import {BISHOP, KING, QUEEN, type Board, type Kind, type Square} from '../../../shared/chess/board.ts';
import {HOME, between, centreOf, clampNest, diveEye, fillsLens, groundAt, moveNest, nestEye, onScreen, wayThrough, type Eye, type Nest} from './camera.ts';
import type {Point} from './input.ts';
import type {Placed} from './motion.ts';
import {HEIGHTS} from './pieces.ts';

interface Dive {square: Square; kind: Kind; look: {yaw: number; pitch: number}}
interface Journey {from: Eye; to: Eye; since: number; ms: number}

// In ms: a dive or a rise, a step along with the marker, and what is left of either once the player takes hold.
const TRAVEL = 1400, STEP = 220, HURRY = 380;
// Radians for each px of a drag.
const TURN = .006, TILT = .005;
const FADE = 200, SLOWEST = 50;   // ms to fade right out, and the longest frame that counts as one
// For telling which piece is under a finger, each is a foot, a body and a top: how wide and how high. Of the three that end in something thin,
// the top begins this far up, and only its stem is solid: the rest is room for a finger.
const FOOT = {wide: .32, high: .13}, BODY = .25, TOP = .15, STEM = .05, SHOULDER = new Map<Kind, number>([[KING, .72], [QUEEN, .8], [BISHOP, .88]]);
const MARGIN = {x: .82, y: .8};   // how near the edge of the screen the marker may come

export class BoardView {
  /** Set to move between views at once. */
  reduced: boolean;
  #nest: Nest = HOME;
  #dive: Dive | null = null;
  #journey: Journey | null = null;
  // The part of the screen the box is fitted to, beside and between whatever is written there. The picture goes on beyond it.
  #width = 1; #height = 1; #top = 0; #left = 0;
  readonly #shown = new Map<number, number>(); #faded = 0;

  constructor({reduced}: {reduced: boolean}) { this.reduced = reduced; }

  get diving() { return this.#dive !== null; }
  get turned() { return this.#nest.turn; }
  /** Whether the nest has been turned, tilted or zoomed. */
  get changed() { const {turn, tilt, zoom} = this.#nest; return turn !== HOME.turn || tilt !== HOME.tilt || zoom !== HOME.zoom; }
  /** Look from here at once, for captures. */
  place(nest: Nest) { this.#nest = clampNest({...nest, timed: this.#nest.timed}); this.#dive = this.#journey = null; }

  get #aspect() { return this.#width / this.#height; }
  #goal(): Eye { return this.#dive ? diveEye(this.#dive.square, this.#dive.kind, this.#dive.look) : nestEye(this.#nest, this.#aspect); }
  #at(now: number): Eye {
    const journey = this.#journey; if (!journey) return this.#goal();
    return between(journey.from, journey.to, Math.min(1, Math.max(0, (now - journey.since) / journey.ms)));
  }
  travelling(now: number) { return this.#journey !== null && now - this.#journey.since < this.#journey.ms; }
  eye(now: number): Eye {
    if (!this.travelling(now)) this.#journey = null;
    return this.#at(now);
  }

  // `between` picks the shorter way round each time it is asked, so a goal that moved on the way could swing the view right round. A journey
  // keeps the goal it set out for, and anything new sets out afresh from where the eye is.
  #travel(ms: number, now: number, change: () => void) {
    const from = this.eye(now); change();
    this.#journey = this.reduced ? null : {from, to: this.#goal(), since: now, ms};
  }
  /** Whether the view is the player's to move. On a journey it isn't yet, but wanting it gets the journey over with. */
  #ready(now: number) {
    if (!this.travelling(now)) { this.#journey = null; return true; }
    const journey = this.#journey; if (journey && journey.since + journey.ms - now > HURRY) this.#journey = {from: this.#at(now), to: journey.to, since: now, ms: HURRY};
    return false;
  }

  dive(square: Square, kind: Kind, now: number) { this.#travel(TRAVEL, now, () => { this.#dive = {square, kind, look: {yaw: 0, pitch: 0}}; }); }
  /** Back to the nest as it was left. */
  rise(now: number) { if (this.#dive) this.#travel(TRAVEL, now, () => { this.#dive = null; }); }
  /** The whole board, as at first. */
  whole(now: number) { this.#travel(this.#dive ? TRAVEL : STEP * 2, now, () => { this.#dive = null; this.#nest = {...HOME, timed: this.#nest.timed}; }); }
  /** How many px a square is across, near enough, with the whole box in view. */
  #scale() { return this.#height / Math.tan(nestEye({...this.#nest, zoom: 1, at: [0, 0]}, this.#aspect).fov * Math.PI / 360); }
  /**
   * Refits the box. Close to, the squares stay as large as they were: a phone laid on its side would otherwise come much closer still.
   * `clear` is how much of each edge to keep the box out of, in px, and whether there are sandglasses to make room for as well.
   */
  resize(width: number, height: number, now: number, {top = 0, right = 0, bottom = 0, left = 0, timed = false}: {top?: number; right?: number; bottom?: number; left?: number; timed?: boolean} = {}) {
    const change = () => {
      const before = this.#scale(); this.#nest = clampNest({...this.#nest, timed}); this.#width = Math.max(1, width - left - right); this.#height = Math.max(1, height - top - bottom); this.#top = top; this.#left = left;
      if (this.#nest.zoom > 1) this.#nest = clampNest({...this.#nest, zoom: this.#nest.zoom * before / this.#scale()});
    }, journey = this.travelling(now) ? this.#journey : null;
    // Where the picture itself stays, it only leans a little to let the glasses in.
    const leans = timed !== !!this.#nest.timed && !this.#dive && width - left - right === this.#width && height - top - bottom === this.#height && top === this.#top && left === this.#left;
    if (journey) this.#travel(journey.since + journey.ms - now, now, change); else if (leans) this.#travel(STEP * 2, now, change); else change();
  }

  turn(dx: number, dy: number, now: number) {
    if (!this.#ready(now)) return;
    const dive = this.#dive;
    if (dive) dive.look = {yaw: dive.look.yaw - dx * TURN, pitch: Math.min(1.3, Math.max(-.3, dive.look.pitch + dy * TILT))};
    else this.#nest = clampNest({...this.#nest, turn: this.#nest.turn - dx * TURN, tilt: this.#nest.tilt + dy * TILT});
  }
  /** Beside a piece there is nothing to zoom. */
  zoom(factor: number, at: Point, from: Point | undefined, now: number) {
    if (!this.#dive && this.#ready(now)) this.#nest = moveNest(this.#nest, this.#aspect, factor, this.#spot(at), this.#spot(from ?? at));
  }
  /** Slides just far enough for this square to be well in sight. */
  show(square: Square, now: number) {
    if (this.#dive) return;
    const [x, y] = onScreen(nestEye(this.#nest, this.#aspect), this.#aspect, centreOf(square)), to = [Math.min(MARGIN.x, Math.max(-MARGIN.x, x)), Math.min(MARGIN.y, Math.max(-MARGIN.y, y))] as const;
    if (Math.hypot(to[0] - x, to[1] - y) < 1e-6) return;
    const next = moveNest(this.#nest, this.#aspect, 1, to, [x, y]); this.#travel(STEP, now, () => { this.#nest = next; });
  }

  #spot({x, y}: Point): [number, number] { return [(x - this.#left) / this.#width * 2 - 1, 1 - (y - this.#top) / this.#height * 2]; }
  /** Where on the screen a square's middle is, in px. */
  pointOf(square: Square, now: number): Point { const [x, y] = onScreen(this.#at(now), this.#aspect, centreOf(square)); return {x: this.#left + (x + 1) / 2 * this.#width, y: this.#top + (1 - y) / 2 * this.#height}; }
  /** The [x, z] under a point of the screen. */
  ground(point: Point, now = 0) { return groundAt(this.#at(now), this.#aspect, this.#spot(point)); }
  /** The line of sight through a point of the screen. */
  sight(point: Point, now = 0) { const eye = this.#at(now); return {from: eye.position, way: wayThrough(eye, this.#aspect, this.#spot(point))}; }
  squareAt(point: Point, now = 0): Square | null {
    const at = this.ground(point, now); if (!at) return null;
    const file = Math.floor(at[0] + 4), rank = Math.floor(4 - at[1]);
    return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? rank * 8 + file : null;
  }
  /** The square of the piece seen there, whose head may well be in front of another square. */
  pieceAt(point: Point, board: Board, now = 0): Square | null { return this.piecesUnder(point, board, now)[0] ?? null; }
  /**
   * The squares of every piece under that point, the one in front first. The room round a thin top gives way to a head
   * behind it: that may be all there is to see of the other piece, and this one can be touched lower down.
   */
  piecesUnder(point: Point, board: Board, now = 0): Square[] {
    const eye = this.#at(now), [dx, dy, dz] = wayThrough(eye, this.#aspect, this.#spot(point)), flat = dx * dx + dz * dz, solid: {square: Square; far: number}[] = [], thin: typeof solid = [];
    for (let square = 0; square < 64; square++) {
      const piece = board.at(square), at = centreOf(square); if (!piece || fillsLens(eye, at, piece.kind)) continue;
      let near = Infinity, nearThin = Infinity; const x = eye.position[0] - at[0], z = eye.position[2] - at[2], b = x * dx + z * dz, high = HEIGHTS[piece.kind], shoulder = high * (SHOULDER.get(piece.kind) ?? 1);
      for (const [wide, low, top] of [[FOOT.wide, 0, FOOT.high], [BODY, FOOT.high, shoulder], [TOP, shoulder, high]] as const) {
        // An upright cylinder: the way in is through its side, or else through its top.
        const inside = b * b - flat * (x * x + z * z - wide * wide); if (inside < 0 || low === top) continue;
        const root = Math.sqrt(inside), ends = [(low - eye.position[1]) / dy, (top - eye.position[1]) / dy], hit = Math.max((-b - root) / flat, Math.min(...ends));
        if (hit <= 0 || hit > Math.min((-b + root) / flat, Math.max(...ends))) continue;
        if (wide === TOP && x * x + z * z - b * b / flat > STEM * STEM) nearThin = Math.min(nearThin, hit); else near = Math.min(near, hit);
      }
      if (near < Infinity) solid.push({square, far: near}); else if (nearThin < Infinity) thin.push({square, far: nearThin});
    }
    return [solid, thin].flatMap(found => found.sort((a, b) => a.far - b.far).map(({square}) => square));
  }

  /** Carries what has faded so far over to each piece's new number, given as [old, new], when a move gives it one. */
  renumber(pairs: readonly (readonly [number, number])[]) {
    const shown = pairs.map(([old]) => this.#shown.get(old)); for (const pair of pairs) for (const id of pair) this.#shown.delete(id);
    for (const [index, [, id]] of pairs.entries()) { const was = shown[index]; if (was !== undefined) this.#shown.set(id, was); }
  }
  /** The same pieces, faded as far as they are in the way of the lens. On a journey they are out of the way before it gets to them. */
  fade(pieces: readonly Placed[], now: number): Placed[] {
    const soon = this.#journey ? [0, FADE / 2, FADE].map(ahead => this.#at(now + ahead)) : [this.#at(now)], step = Math.min(SLOWEST, Math.max(0, now - this.#faded)) / FADE, seen = new Set<number>();
    this.#faded = now;
    const faded = pieces.map(piece => {
      const wanted = this.#dive || this.#journey ? soon.some(eye => fillsLens(eye, [piece.at[0], piece.at[1] + piece.lift, piece.at[2]], piece.kind)) ? 0 : 1 : 1, was = this.#shown.get(piece.id) ?? wanted;
      const shown = wanted > was ? Math.min(wanted, was + step) : Math.max(wanted, was - step);
      seen.add(piece.id); this.#shown.set(piece.id, shown);
      return shown === 1 ? piece : {...piece, opacity: piece.opacity * shown};
    });
    for (const id of this.#shown.keys()) if (!seen.has(id)) this.#shown.delete(id);
    return faded;
  }
}
