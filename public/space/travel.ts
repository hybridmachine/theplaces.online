// Carries the visitor between any two places: the far one is made ready, then the passage's fade moves them there.
// Loaded after the first view. It begins nothing by itself and keeps nothing; the view goes on without it.
import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {Yard} from '../../shared/space.ts';
import type {Pose} from '../../shared/walker.ts';
import {floorArea, onStair} from '../../shared/interior.ts';
import {validOakPose} from '../../shared/oak-rooms.ts';
import {validShipPose} from '../../shared/ship-walk.ts';
import {walkable} from '../../shared/space.ts';
import {oakValid} from '../../shared/treehouse.ts';
import {plain, shipHome, type ViewPose} from './place-memory.ts';

/** `preparing` until the far place is built, `leaving` while the view fades out and in, `boarding` while the ship opens. */
export type Journey = 'preparing' | 'leaving' | 'boarding';
export type Destination = Omit<ViewPose, 'position'> & {position: readonly number[]};

export interface Fade {readonly over: boolean; divert(pose: Pose): boolean}

/** The part of SpaceView it uses. */
export interface TravelHost {
  state: ViewPose;
  readonly space: Yard;
  /** Null without a cabin, when there is no fade either. */
  readonly passage: {readonly busy: boolean; send(pose: Pose, options?: {afterFirstDraw?: boolean}): Fade} | null;
  readonly keys: {input(): {forward: number; strafe: number}};
  readonly route?: object | null;
  readonly glideFrom: Pose | null;
  readonly sitting: string | null;
  readonly observing: boolean;
  readonly openingScope: object | null;
  readonly openingShip: object | null;
  /** Not null while the captain's chess set is opening, open or closing. */
  readonly chessStage: string | null;
  readonly shipPreview: {readonly nav: {readonly walking: boolean}; readonly controls: {readonly state: {readonly mode: string}}} | null;
  readonly shipEnabled: boolean;
  readonly treehouse: boolean;
  readonly walkPlan: InteriorPlan | null;
  readonly inside: {readonly pending: readonly unknown[]; buildNext(): unknown} | null;
  readonly insideFailed: boolean;
  readonly interiorArtLoading: object | null;
  readonly oakInside?: object | null;
  readonly oakFailed?: boolean;
  /** Where on the ship to board to, once the visitor stands by the bottle. */
  resumeShip: ViewPose | null;
  clearMotion(): void;
  prefetchInteriorArt(): unknown;
  prefetchExplorerAtlas(): unknown;
  buildInside(): void;
  loadOak(): unknown;
  leaveShip(): void;
  flushPlace(): void;
}

interface Trip {
  state: Journey;
  to: ViewPose;
  from: ViewPose;
  /** By the bottle, where someone bound for the ship from elsewhere is set down first. */
  landing: ViewPose | null;
  /** Its own, once it has set out. Another may have begun by the time this one is seen to be over. */
  fade: Fade | null;
  waited: number;
  last: number;
}

const LONGEST_FRAME = 1000;   // ms; a longer gap is a hidden page, when nothing can be built
const placeOf = (pose: Destination) => pose.place ?? 'yard';
const copy = (pose: Destination): ViewPose => ({...pose, position: [...pose.position]});

export class Travel {
  #view: TravelHost;
  #limit: number;
  #clock: () => number;
  #trip: Trip | null = null;
  #failed = false;

  constructor(view: TravelHost, {limit = 10000, clock = () => performance.now()}: {limit?: number; clock?: () => number} = {}) {
    this.#view = view; this.#limit = limit; this.#clock = clock;
  }
  get state(): Journey | null { return this.#trip?.state ?? null; }
  /** The way was closed: true until takeFailure() is asked. A ship that will not open has its own message instead. */
  get failed() { return this.#failed; }
  takeFailure() { const failed = this.#failed; this.#failed = false; return failed; }

  /** Whether its place is on, has not failed, and has room for them at that pose. What is not built yet can still be. */
  canGo(destination: Destination) {
    const view = this.#view, to = copy(destination), {position, surface} = to;
    if (!Number.isFinite(to.yaw) || !Number.isFinite(to.pitch)) return false;
    switch (placeOf(to)) {
      case 'yard': return view.treehouse ? oakValid(view.space, to) : surface === undefined && walkable(view.space, position);
      case 'cabin': return this.#cabinHas(to);
      case 'treehouse': return view.treehouse && !view.oakFailed && surface !== undefined && validOakPose({...to, surface});
      case 'ship': return validShipPose(to) && (!!view.shipPreview || view.shipEnabled && !!this.#byTheBottle());
      default: return false;
    }
  }
  #cabinHas({floor, position}: ViewPose) {
    const {walkPlan, insideFailed} = this.#view;
    return !!walkPlan && !insideFailed && (floor === 0 || floor === 1) && (floorArea(walkPlan, floor, position) || onStair(walkPlan, position));
  }
  // Facing the bottle, or null where it can't be shown.
  #byTheBottle() {
    const {walkPlan, insideFailed} = this.#view;
    return !insideFailed && walkPlan?.furniture?.some(p => p.id === 'sky-ship-bottle') ? shipHome(walkPlan, null) : null;
  }

  /** False when no journey begins by it: there is one already, the visitor is engaged, or the way is closed. */
  go(destination: Destination): boolean {
    const view = this.#view;
    this.#settle();
    if (this.#trip || this.#engaged()) return false;
    this.#failed = !this.canGo(destination);
    if (this.#failed) return false;
    view.clearMotion();
    this.#trip = {state: 'preparing', to: copy(destination), from: view.state, landing: null, fade: null, waited: 0, last: this.#clock()};
    return true;
  }
  /** Stays here, or lets a fade already begun finish without boarding the ship after it. */
  cancel() {
    this.#settle();
    const view = this.#view, trip = this.#trip;
    if (!trip) return;
    if (trip.state !== 'preparing') view.resumeShip = null;
    if (trip.state === 'leaving') {
      if (trip.landing) { trip.to = trip.landing; trip.landing = null; }
      return;
    }
    this.#trip = null;
    if (trip.state === 'boarding' && view.openingShip) view.leaveShip();
  }
  /** Once a step, before anything else moves. */
  frame() {
    this.#settle();
    const trip = this.#trip;
    if (trip?.state === 'preparing') this.#prepare(trip);
    else if (trip?.state === 'leaving') this.#turnBack(trip);
  }
  // Catches up with a fade, or a boarding, that has ended since. Everything that acts on a journey asks this first: a press can
  // come between the step in which the fade ends and the next.
  #settle() {
    const view = this.#view, trip = this.#trip;
    if (trip?.state === 'leaving' && trip.fade?.over) {
      const {to, from} = trip;
      if (from.place === 'ship' && view.state.place !== 'ship') view.flushPlace();   // as on any return from the ship
      if (trip.landing) trip.state = 'boarding';
      else {
        this.#trip = null;
        this.#failed = to.place !== 'ship' && placeOf(view.state) !== placeOf(to) && !this.canGo(to);   // it failed as they arrived, and put them out
      }
    }
    if (trip?.state === 'boarding' && !view.openingShip && !view.resumeShip) this.#trip = null;   // aboard, or left in the Sky Room
  }
  // In the middle of something that has the visitor or the view.
  #engaged() {
    const {passage, sitting, observing, openingScope, openingShip, chessStage, shipPreview} = this.#view;
    return !!(passage?.busy || sitting || observing || openingScope || openingShip || chessStage) || !!shipPreview && shipPreview.controls.state.mode !== 'walking';
  }
  #walkedOff({from}: Trip) {
    const {state, keys, route, glideFrom, shipPreview} = this.#view, {forward, strafe} = keys.input();
    return !!(forward || strafe || route || glideFrom || shipPreview?.nav.walking) || placeOf(state) !== placeOf(from) || state.floor !== from.floor ||
      state.surface !== from.surface || state.position[0] !== from.position[0] || state.position[1] !== from.position[1];
  }
  #fail() { this.#trip = null; this.#failed = true; }

  #prepare(trip: Trip) {
    if (this.#engaged() || this.#walkedOff(trip)) { this.cancel(); return; }
    const ready = this.#build(trip.to), now = this.#clock();
    if (!this.canGo(trip.to)) { this.#fail(); return; }
    if (ready) { this.#setOut(trip); return; }
    trip.waited += Math.min(now - trip.last, LONGEST_FRAME); trip.last = now;
    if (trip.waited >= this.#limit) this.#fail();
  }
  // Asks for whatever is missing, a little each frame. True once the place can be walked.
  #build(to: ViewPose) {
    const view = this.#view, place = placeOf(to);
    if (place === 'yard' || place === 'ship' && view.shipPreview) return true;
    if (place === 'treehouse') { view.loadOak(); return !!view.oakInside; }
    view.prefetchInteriorArt();
    if (place === 'ship' || to.floor === 1) view.prefetchExplorerAtlas();
    if (!view.inside) { if (!view.interiorArtLoading) view.buildInside(); return false; }
    if (view.shipPreview && view.inside.pending.length) view.inside.buildNext();   // elsewhere the view's own step builds the rooms
    return !view.inside.pending.length;
  }
  #setOut(trip: Trip) {
    const view = this.#view, {to} = trip;
    if (!view.passage) { view.state = plain(to); this.#trip = null; return; }
    if (to.place === 'ship' && !view.shipPreview) trip.landing = this.#byTheBottle();
    trip.state = 'leaving';
    trip.fade = view.passage.send(trip.landing ?? to, {afterFirstDraw: true});
    view.resumeShip = trip.landing && to;   // a saved visit still waiting is given up: they have chosen otherwise
  }
  // The place, or the ship under them, may be lost before they have moved. The fade then ends where they stand.
  #turnBack({to, landing, fade}: Trip) {
    const view = this.#view, sunk = to.place === 'ship' && !landing && !view.shipPreview;
    if (!sunk && this.canGo(to) || !fade?.divert(view.state)) return;
    view.resumeShip = null; this.#trip = null; this.#failed = !sunk;
  }
}
