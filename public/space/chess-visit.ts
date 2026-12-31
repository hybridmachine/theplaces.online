// Falling into the captain's chess box and coming back: which of the two worlds is drawn, from where, and how the one gives way to the other.
// The visitor never moves. The view asks this for each frame, and draws the ship itself unless `covers`. Loaded when the box is first opened.
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {BOX, boxToShip} from '../../shared/lakeside-chess.ts';
import {deckHeight} from '../../shared/ship-plan.ts';
import {shipEye, type ShipPose} from '../../shared/ship-walk.ts';
import {HOME, between, nestEye, onScreen, type Eye} from './chess/camera.ts';
import type {ChessWorld} from './chess/index.ts';
import type {Shot} from './chess/table.ts';
import {toThree} from './geometry.ts';
import {waitingGame} from './ship/chess-box.ts';
import {inTime, type ShipFrame, type ShipHost} from './ship-transition.ts';
import {verticalFov} from './view-settings.ts';

export type Stage = 'preparing' | 'arriving' | 'inside' | 'leaving';
/** An ending that the visitor should be told the reason of, in the words of its message. They are let out gently. */
export class Stopped extends Error {}

type Point = [number, number, number];
/** Where the eye is on the way in, and how far the lid, the picture's place on the page and the pieces have come. */
export interface Passing {place: 'cabin' | 'deck'; eye: Eye; lid: number; framed: number; risen: number}

// In ms. The cut comes at CUT of the way in, and OUT of the way out. One picture lies fading over the other for a moment there, since the
// cabin's box has no letters or pieces and is seen in another light, and the eye waits for the most of that, or it would see double.
const ARRIVAL = 4000, LEAVING = 1200, CUT = .45, OUT = .4, HURRY = 240, REDUCED = 350;
const IN = {fade: 340, wait: .06}, BACK = {fade: 250, wait: .17};   // the wait as a share of the whole way
// Above the box, both worlds are seen from this angle, near enough to be over it and far enough to hold all of it.
const TILT = .95, FILLS = .97;
// Down on the deck, in the lane between the king and the queen, looking across at the dark pieces. No piece can stand in it.
// A narrow window sees more above and below, to have something of both.
const onDeck = (aspect: number): Eye => ({position: [0, .86, 5], target: [0, .74, -1.5], fov: Math.min(80, 2 * Math.atan(Math.tan(29 * Math.PI / 180) / Math.min(1, aspect)) * 180 / Math.PI)});
const LANDED = .52;   // of the way from the cut to the nest

const clamp01 = (t: number) => Math.min(1, Math.max(0, t)), ease = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const inCabin = (point: Point): Point => toThree(boxToShip(point));

/** The cabin as it is seen from a standing pose, in the ship's own metres with y up. What it looks at is a metre off. */
export const visitorsEye = (pose: ShipPose, eyeHeight: number, fov: number): Eye => {
  const [x, y, z] = toThree(shipEye(pose, eyeHeight)), {yaw, pitch} = pose;
  return {position: [x, y, z], target: [x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z - Math.cos(yaw) * Math.cos(pitch)], fov};
};
const headingOf = ({position: [x, y, z], target: [a, b, c]}: Eye) => ({yaw: Math.atan2(a - x, z - c), pitch: Math.atan2(b - y, Math.hypot(a - x, c - z))});

const CORNERS = [-1, 1].flatMap(x => [-1, 1].map((z): Point => [x * BOX.x, BOX.lip, z * BOX.z]));
/** The eye above the opened box at the moment of the cut, in the box's own units. The cabin's lens is kept, so nothing is seen to change but the light. */
const above = (fov: number, aspect: number): Eye => {
  const at = (away: number): Eye => ({position: [0, Math.sin(TILT) * away, Math.cos(TILT) * away], target: [0, 0, 0], fov});
  let near = 5, far = 60;
  for (let i = 0; i < 40; i++) { const away = (near + far) / 2; if (CORNERS.every(corner => onScreen(at(away), aspect, corner).every(v => Math.abs(v) < FILLS))) far = away; else near = away; }
  return at(far);
};
const cabinEye = (k: number, from: Eye, over: Eye): Eye => {
  const to = {position: inCabin(over.position), target: inCabin(over.target)}, a = headingOf(from), b = headingOf({...to, fov: from.fov}), turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  // The head turns down to the box before the body has gone far, or the box would be passed below the edge of the screen.
  const look = ease(k / .62), yaw = a.yaw + turn * look, pitch = mix(a.pitch, b.pitch, look), go = ease(k), [x, y, z] = from.position.map((v, i) => mix(v, to.position[i], go));
  if (k >= 1) return {...to, fov: from.fov};
  return {position: [x, y, z], target: [x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z - Math.cos(yaw) * Math.cos(pitch)], fov: from.fov};
};
const passing = (t: number, from: Eye, aspect: number, nest = nestEye(HOME, aspect)): Passing => {
  const over = above(from.fov, aspect);
  if (t < CUT) { const k = t / CUT; return {place: 'cabin', eye: cabinEye(k, from, over), lid: ease((k - .2) / .75), framed: 0, risen: 0}; }
  const k = clamp01((t - CUT - IN.wait) / (1 - CUT - IN.wait)), deck = onDeck(aspect), eye = k < LANDED ? between(over, deck, k / LANDED) : between(deck, nest, (k - LANDED) / (1 - LANDED));
  return {place: 'deck', eye, lid: 1, framed: ease((k - LANDED) / (1 - LANDED)), risen: clamp01(k / (LANDED * .92))};
};
/**
 * The way in, from 0 to 1. In the cabin the eye is in the ship's metres with y up, and `from` is the visitor's own. After the cut, at .45, it is in
 * the box's units. There both see the same picture. `nest` is where the game is played from.
 */
export const arrivalEye = (t: number, from: Eye, aspect: number, nest?: Eye): Passing => passing(clamp01(t), from, aspect, nest);

export type Module = Pick<typeof import('./chess/index.ts'), 'openChess'>;
export interface VisitOptions {
  /** The stage has changed. When it is null the visit is over, for the reason in `failure` if there is one. */
  changed(): void;
  load?(): Promise<Module>;
}

export class ChessVisit {
  readonly #host: ShipHost;
  readonly #changed: () => void;
  readonly #load: () => Promise<Module>;
  readonly #opening = new AbortController();
  #stage: Stage | null = 'preparing';
  #world: ChessWorld | null = null;
  #covers = false; #waiting: boolean;
  // How the cabin is seen while it isn't from the visitor's own eye, and the island while it isn't from the player's.
  #cabin: Eye | null = null; #shot: Shot | undefined;
  // The way under way: from where, since when, and whether it is past the cut, or on its last fade out.
  #from: Eye | null = null; #left: Eye | null = null; #since = 0; #cut = false; #out = false; #hurried = false;
  // What to do once what is on the screen has been copied to lie over the next picture, and then the fading of that copy.
  #next: ((now: number) => void) | null = null; #fade: {ms: number; since: number; done(): void} | null = null;
  #frame: ShipFrame | null = null; #frameAt = 0; #fresh = false;
  failure: unknown = null;

  constructor(host: ShipHost, {changed, load = () => import('./chess/index.ts')}: VisitOptions) { this.#host = host; this.#changed = changed; this.#load = load; this.#waiting = waitingGame(host.storage); }

  get stage() { return this.#stage; }
  /** The island is drawn, and the ship isn't. */
  get covers() { return this.#covers; }
  get world() { return this.#world; }
  /** What to tell the visitor of the failure, where it has words of its own. */
  get reason() { return this.failure instanceof Stopped ? this.failure.message : undefined; }
  /** What the ship is drawn with besides, while it is seen on the way: the eye, and that everything aboard holds still. */
  get cabin(): Partial<Pick<ShipFrame, 'paused' | 'eye'>> {
    const eye = this.#cabin, {pose} = this.#host.shipPreview ?? {}; if (this.#stage === 'preparing') return {};
    if (!eye || !pose) return {paused: true};
    const [x, y, z] = eye.position; return {paused: true, eye: {display: {...pose, ...headingOf(eye), position: [x, -z], eyeHeight: y - deckHeight(pose.surface, x)}, zoom: 1}};
  }

  async open() {
    const host = this.#host, {signal} = this.#opening;
    try {
      const {openChess} = await inTime(this.#load(), 'The chess set', signal); if (signal.aborted) return;
      const world = await openChess(THREE, host, {storage: host.storage, reduced: !host.motion, signal});
      if (signal.aborted) { world.dispose(); return; }
      this.#world = world;   // the next frame of the view sets out
    } catch (error) { if (!signal.aborted) this.#finish(error); }
  }
  /** Has the way in or out over with. */
  skip() { if (this.#stage === 'arriving' || this.#stage === 'leaving') this.#hurried = true; }
  /** Folds the box and goes back to the cabin, or opens nothing if it hadn't opened yet. An error ends the visit at once, unless it is one to be told gently. */
  leave(error?: unknown) {
    const world = this.#world, was = this.#stage; if (!was) return;
    if (!world || was === 'preparing' || error && !(error instanceof Stopped)) { this.#finish(error); return; }
    this.failure ??= error ?? null; if (was === 'leaving') return;
    try { world.play.leave(); this.#left = world.eye; world.use(false); } catch (failed) { this.#finish(failed); return; }
    this.#waiting = waitingGame(this.#host.storage); this.#since = performance.now(); this.#cut = false; this.#hurried = was === 'arriving';
    this.#stage = 'leaving'; this.#changed();
  }

  /** Once for each frame of the view, before the ship is drawn. */
  draw(frame: ShipFrame) {
    const now = performance.now(), fresh = this.#fresh; this.#frame = frame; this.#frameAt = now; this.#fresh = false; if (!this.#world || !this.#stage) return;
    try {
      this.#advance(now, frame);
      // It may have been drawn already for this refresh. But what is to be copied has to be drawn here, where the view copies it.
      if (this.#covers && (!fresh || this.#next)) this.#world?.draw(frame, this.#shot);
    } catch (error) { this.#finish(error); }
  }
  /** At every refresh of the screen, so that a dragged piece keeps up with the hand. The view has fewer frames. */
  refresh() {
    const frame = this.#frame; if (!this.#covers || !this.#world || !frame || this.#next) return;
    try {
      const now = performance.now(); this.#advance(now, null); if (!this.#covers) return;
      this.#world.draw(frame.paused || frame.stale || frame.reducedMotion ? frame : {...frame, motionSeconds: frame.motionSeconds + (now - this.#frameAt) / 1000}, this.#shot); this.#fresh = true;
    } catch (error) { this.#finish(error); }
  }
  /** Ends it here and now, with the game saved. */
  dispose() { this.#end(); }

  // ——— From one moment to the next ———

  /** What is drawn now is copied and fades over whatever `next` brings. */
  #swap(ms: number, next: (now: number) => void, done = () => {}) {
    this.#host.dropGhost(); this.#host.ghost = {node: null}; this.#fade = null;
    this.#next = now => { this.#fade = {ms, since: now, done}; next(now); };
  }
  /** `frame` is null between the view's own frames, when nothing can be copied and so nothing may give way to anything else. */
  #advance(now: number, frame: ShipFrame | null) {
    const next = this.#next; this.#next = null; next?.(now); this.#soften(now);
    if (this.#stage === 'preparing') { if (frame) this.#setOut(frame); }
    else if (this.#stage === 'arriving') this.#arrive(now, !!frame);
    else if (this.#stage === 'leaving' && !this.#out) this.#depart(now, !!frame);
  }
  #soften(now: number) {
    const fade = this.#fade, node = this.#host.ghost?.node; if (!fade) return;
    const k = clamp01((now - fade.since) / fade.ms); if (node) node.style.opacity = String(1 - ease(k));
    if (k === 1) { this.#fade = null; this.#host.dropGhost(); fade.done(); }
  }
  #setOut(frame: ShipFrame) {
    const {space, camera, shipPreview, motion} = this.#host; if (!shipPreview) throw new Error('There is no cabin to set out from.');
    this.#world?.warm(frame); if (this.#world?.warming) return;
    this.#from = visitorsEye(shipPreview.pose, space.eyeHeight, verticalFov(camera.aspect)); this.#stage = 'arriving'; this.#since = performance.now(); this.#changed();
    if (motion) this.#arrive(this.#since, true); else this.#swap(REDUCED, () => { this.#covers = true; }, () => this.#land());
  }
  #arrive(now: number, whole: boolean) {
    if (this.#next) return;
    if (this.#hurried) {
      // With reduced motion it may be there already, under the fade.
      if (this.#covers && !this.#shot) this.#land(); else if (whole) this.#swap(HURRY, () => { this.#covers = true; this.#land(); });
      return;
    }
    if (!this.#from || this.#covers && !this.#cut) return;
    // The visitor may ask for less motion on the way. Then the rest of it is one fade, as if they had asked before.
    if (!this.#host.motion) { if (whole) this.#swap(REDUCED, () => { this.#covers = true; this.#cut = false; this.#shot = undefined; }, () => this.#land()); return; }
    const t = clamp01((now - this.#since) / ARRIVAL), at = passing(this.#cut ? Math.max(CUT, t) : Math.min(t, CUT - 1e-9), this.#from, this.#host.camera.aspect, this.#world?.eye);
    if (this.#cut) { this.#shot = {...at.eye, framed: at.framed, risen: at.risen}; if (t === 1) this.#land(); return; }
    this.#cabin = at.eye; this.#lid(at.lid);
    if (t >= CUT) { this.#cut = true; this.#swap(IN.fade, later => { this.#covers = true; this.#since = later - CUT * ARRIVAL; }); }
  }
  #land() {
    if (this.#stage !== 'arriving') return;
    this.#stage = 'inside'; this.#cabin = null; this.#shot = undefined; this.#hurried = false; this.#world?.use(true); this.#changed();
  }
  #depart(now: number, whole: boolean) {
    if (this.#next) return;
    const {motion, camera: {aspect}} = this.#host, from = this.#from, left = this.#left;
    if (this.#hurried || !motion || !from || !left) {
      if (whole) { this.#out = true; this.#swap(this.#hurried ? HURRY : REDUCED, () => { this.#covers = false; this.#cabin = null; this.#lid(0); }, () => this.#finish(null)); }
      return;
    }
    const u = clamp01((now - this.#since) / LEAVING);
    if (this.#cut) {
      const {eye, lid} = passing((CUT - 1e-9) * (1 - clamp01((u - OUT - BACK.wait) / (1 - OUT - BACK.wait))), from, aspect); this.#cabin = eye; this.#lid(lid);
      if (u === 1) this.#finish(null);
      return;
    }
    const k = clamp01(u / OUT); this.#shot = {...between(left, above(from.fov, aspect), k), framed: 1 - ease(k), risen: 1 - k};
    if (k === 1 && whole) { this.#cut = true; this.#swap(BACK.fade, later => { this.#covers = false; this.#since = later - OUT * LEAVING; }); }
  }

  #lid(open: number) { this.#host.shipPreview?.chessBox?.set({open, waiting: this.#waiting}); }
  #finish(error: unknown) { if (!this.#stage) return; this.failure = error ?? this.failure; this.#end(); this.#changed(); }
  #end() {
    if (!this.#stage) return;
    const world = this.#world, fading = this.#fade || this.#next; this.#stage = this.#world = this.#cabin = this.#fade = this.#next = null; this.#covers = false; this.#opening.abort();
    try { world?.dispose(); } catch (error) { console.warn('The chess set could not be put away.', error); }
    if (fading) this.#host.dropGhost();
    this.#waiting = waitingGame(this.#host.storage); this.#lid(0);
  }
}
