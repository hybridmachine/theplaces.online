import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {Pose} from '../../shared/walker.ts';
import type {Yard} from '../../shared/space.ts';
import {isRecord} from '../../shared/guards.ts';
import type {BrowserStorage} from '../visit-memory.ts';

export interface ViewPose extends Pose {home?: Pose}

export interface PlaceOptions {
  storage?: BrowserStorage | null;
  space: Yard;
  interior?: InteriorPlan | null;
  treehouse?: boolean;
  ship?: boolean;
  clock?: () => number;
}

/** A saved camera must have a finite orientation and a two-dimensional floor position. */
function cameraPose(value: unknown): value is Record<string, unknown> & Pick<Pose, 'position' | 'yaw' | 'pitch'> {
  return isRecord(value) && Array.isArray(value.position) && value.position.length === 2 &&
    value.position.every(Number.isFinite) && typeof value.yaw === 'number' && Number.isFinite(value.yaw) &&
    typeof value.pitch === 'number' && Number.isFinite(value.pitch) && Math.abs(value.pitch) <= WALK.pitchLimit;
}

import {oakValid} from '../../shared/treehouse.ts';
import {entrance, flightA, stairPoint, validOakPose} from '../../shared/oak-rooms.ts';
import {walkable} from '../../shared/space.ts';
import {WALK} from '../../shared/walker.ts';
import {floorArea, onStair} from '../../shared/interior.ts';

import {PLACE_KEY, forgetStoredPlace} from '../visit-memory.ts';
export {PLACE_KEY};
export const STILL_MS = 3000;
const MAX_TEXT = 512, TAU = Math.PI * 2;

// Store only the safe standing pose. The ship plan stays behind the lazy
// import so this parser cannot decide whether a particular tread still fits.
export const SHIP_PLAN = 1;
export function shipHome(interior: InteriorPlan | null | undefined, candidate: unknown) {
  const pedestal=interior?.furniture?.find(p=>p.id==='sky-pedestal');
  if (!pedestal?.at || !interior) return null;
  const fallback={place:'cabin',floor:1,position:[1.93,10.32],yaw:TAU-1.25,pitch:-.43};
  for(const p of [candidate,fallback]) {
    if (!isRecord(p) || p.place !== 'cabin' || p.floor !== 1 || !cameraPose(p)) continue;
    const [x,y]=p.position;
    if(Math.hypot(x-pedestal.at[0],y-pedestal.at[1])<=1.35 && floorArea(interior,1,p.position)) return plain({...p, place: 'cabin', floor: 1});
  }
  return null;
}

const placeOf = (s: Pose) => s.place ?? 'yard';
const same = (a: Pose | null, b: Pose | null) => !!a && !!b && placeOf(a) === placeOf(b) && a.floor === b.floor && a.surface === b.surface && a.position[0] === b.position[0] && a.position[1] === b.position[1] && a.yaw === b.yaw && a.pitch === b.pitch;
export const plain = (s: ViewPose): ViewPose => placeOf(s) === 'cabin'
  ? {place: 'cabin', floor: s.floor, position: [s.position[0], s.position[1]], yaw: s.yaw, pitch: s.pitch}
  : {place: placeOf(s), ...(s.place==='ship' && s.home?.place==='cabin' ? {home:plain(s.home)} : {}), ...(s.surface ? {surface:s.surface} : {}), position: [s.position[0], s.position[1]], yaw: s.yaw, pitch: s.pitch};
const serialize = (s: ViewPose, savedAt: number) => JSON.stringify(s.place==='ship'
  ? {version:4,plan:SHIP_PLAN,...s,savedAt} : s.surface ? {version: 3, ...s, ...(s.surface === 'A' ? {curved:true} : {}), savedAt} : s.place === 'cabin'
  ? {version: 2, ...s, savedAt} : {version: 1, position: s.position, yaw: s.yaw, pitch: s.pitch, savedAt});

// Recover pre-realignment positions only if the original surface no
// longer fits. D keeps its progress and lateral tread offset.
// The caller validates the result against the current plan and furniture.
function movedOakPosition({surface,position:[x,y]}: Pose) {
  if (surface === '01' && x >= -5 && x <= -1) return [x + 3 + entrance.x, y];
  if (['D','10','11','12'].includes(surface ?? '')) return [x,y-4.5];
  // Fit displaced saves between the south wall and the new gallery guard.
  if (surface === '21' && x >= -4 && x <= 4 && y <= -3 && y >= -4.4)
    return [x,Math.max(-5.25,Math.min(-4.4,y-1.1))];
  return [x,y];
}

// Remembers where a visitor stopped. Any storage failure ends all further storage use for this instance.
export class PlaceMemory {
  ship: boolean;
  pendingShip: (ViewPose & {home: Pose}) | null;
  treehouse: boolean;
  storage: PlaceOptions["storage"];
  space: Yard;
  interior: InteriorPlan | null;
  clock: () => number;
  dead: boolean;
  written: ViewPose | null;
  noted: ViewPose | null;
  stillSince: number | null;
  forgotten: ViewPose | null;

  constructor({storage, space, interior = null, treehouse = false, ship = false, clock = Date.now}: PlaceOptions) {
    this.ship = ship; this.pendingShip = null;
    this.treehouse = treehouse; this.storage = storage; this.space = space; this.interior = interior; this.clock = clock;
    this.dead = !storage; this.written = null; this.noted = null; this.stillSince = null; this.forgotten = null;
  }
  #use<T>(fn: (storage: BrowserStorage) => T) {
    if (this.dead || !this.storage) return null;
    try { return fn(this.storage); } catch { this.dead = true; return null; }
  }
  load() {
    this.pendingShip=null;
    const text = this.#use(s => s.getItem(PLACE_KEY));
    if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
    let r: unknown; try { r = JSON.parse(text); } catch { return null; }
    if (!isRecord(r)) return null;
    if (r.version===4 && r.place==='ship') {
      const home=shipHome(this.interior,r.home);
      if (!home) return null;
      if (this.ship && r.plan===SHIP_PLAN && typeof r.surface==='string' && r.surface.length<=16 &&
          cameraPose(r)) {
        this.pendingShip = {...plain({...r, place: 'ship', surface: r.surface}), home};
      }
      // Rebuild the cabin first. Only a successful lazy draw commits the ship.
      return home;
    }
    const cabin = r.version === 2 && r.place === 'cabin' && !!this.interior;
    const oak = r.version === 3 && this.treehouse && typeof r.surface === 'string'
      && (r.place === 'treehouse' || (r.place === 'yard' && ['landing','stair'].includes(r.surface)));
    if ((r.version !== 1 && !cabin && !oak) || !cameraPose(r)) return null;
    const {position: p, yaw, pitch, floor} = r;
    const turned = ((yaw % TAU) + TAU) % TAU;
    if (oak && typeof r.surface === 'string' && typeof r.place === 'string') {
      const state = {...plain(r), place: r.place, surface: r.surface, yaw: turned};
      if (state.place === 'yard') {
        if (!oakValid(this.space,state)) return null;
      } else if (state.surface === 'A' && !r.curved) {
        // Both straight versions overlap the new sweep in plan. Preserve
        // progress and side offset even when the old point still fits.
        const [x,y] = p, [cx,cy] = x < 6 ? [5.35,1] : [6.6,-.15];
        state.position = stairPoint(flightA,.5+(y-cy)/flightA.length,x-cx);
        if (!validOakPose(state)) return null;
      } else if (!validOakPose(state)) {
        state.position=movedOakPosition(state);
        if (!validOakPose(state)) return null;
      }
      return this.written = state;
    }
    if (!cabin && !(this.treehouse ? oakValid(this.space, {position:p}) : walkable(this.space, p))) return null;
    if (!cabin) return this.written = {place: 'yard', position: [p[0], p[1]], yaw: turned, pitch};
    if (!this.interior || floor !== 0 && floor !== 1) return null;
    if (!floorArea(this.interior, floor, p) && !onStair(this.interior, p)) return null;
    return this.written = {place: 'cabin', floor, position: [p[0], p[1]], yaw: turned, pitch};
  }
  note(state: ViewPose, moving: boolean) {
    if (moving) this.forgotten = null;
    else if (this.forgotten && same(state, this.forgotten)) { this.noted = plain(state); this.stillSince = null; return; }
    else this.forgotten = null;
    if (moving || !same(state, this.noted)) this.stillSince = null;
    this.noted = plain(state);
    if (moving) return;
    const now = this.clock();
    this.stillSince ??= now;
    if (now - this.stillSince >= STILL_MS) this.flush(state);
  }
  flush(state: ViewPose) {
    if (this.forgotten) { if (same(state, this.forgotten)) return; this.forgotten = null; }
    if (same(state, this.written)) return;
    const next = plain(state);
    const text=serialize(next,this.clock());
    if(text.length>MAX_TEXT) return;
    const ok = this.#use(s => (s.setItem(PLACE_KEY,text), true));
    if (ok) this.written = next;
  }
  forget(state?: ViewPose | null) {
    const pending = state && !same(state, this.written) && !same(state, this.forgotten) ? plain(state) : null;
    const written = pending ?? this.written;
    this.forgotten = state ? plain(state) : this.noted ?? written;
    this.written = null; this.stillSince = null;
    const restore = this.#use(storage => forgetStoredPlace(storage, pending && serialize(pending, this.clock())));
    if (!restore) return null;
    return () => {
      if (!this.#use(restore)) return false;
      this.written = written; this.forgotten = null;
      return true;
    };
  }
}
