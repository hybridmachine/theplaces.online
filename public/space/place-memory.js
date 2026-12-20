import {oakValid} from '../../shared/treehouse.js';
import {entrance, flightA, stairPoint, validOakPose} from '../../shared/oak-rooms.js';
import {walkable} from '../../shared/space.js';
import {WALK} from '../../shared/walker.js';
import {floorArea, onStair} from '../../shared/interior.js';

import {PLACE_KEY, forgetStoredPlace} from '../visit-memory.js';
export {PLACE_KEY};
export const STILL_MS = 3000;
const MAX_TEXT = 512, TAU = Math.PI * 2;

const placeOf = s => s.place ?? 'yard';
const same = (a, b) => !!a && !!b && placeOf(a) === placeOf(b) && a.floor === b.floor && a.surface === b.surface && a.position[0] === b.position[0] && a.position[1] === b.position[1] && a.yaw === b.yaw && a.pitch === b.pitch;
export const plain = s => placeOf(s) === 'cabin'
  ? {place: 'cabin', floor: s.floor, position: [s.position[0], s.position[1]], yaw: s.yaw, pitch: s.pitch}
  : {place: placeOf(s), ...(s.surface ? {surface:s.surface} : {}), position: [s.position[0], s.position[1]], yaw: s.yaw, pitch: s.pitch};
const serialize = (s, savedAt) => JSON.stringify(s.surface ? {version: 3, ...s, ...(s.surface === 'A' ? {curved:true} : {}), savedAt} : s.place === 'cabin'
  ? {version: 2, ...s, savedAt} : {version: 1, position: s.position, yaw: s.yaw, pitch: s.pitch, savedAt});

// Recover pre-realignment positions only if the original surface no
// longer fits. D keeps its progress and lateral tread offset.
// The caller validates the result against the current plan and furniture.
function movedOakPosition({surface,position:[x,y]}) {
  if (surface === '01' && x >= -5 && x <= -1) return [x + 3 + entrance.x, y];
  if (['D','10','11','12'].includes(surface)) return [x,y-4.5];
  // Fit displaced saves between the south wall and the new gallery guard.
  if (surface === '21' && x >= -4 && x <= 4 && y <= -3 && y >= -4.4)
    return [x,Math.max(-5.25,Math.min(-4.4,y-1.1))];
  return [x,y];
}

// Remembers where a visitor stopped. Any storage failure ends all further storage use for this instance.
export class PlaceMemory {
  constructor({storage, space, interior = null, treehouse = false, clock = Date.now}) {
    this.treehouse = treehouse; this.storage = storage; this.space = space; this.interior = interior; this.clock = clock;
    this.dead = !storage; this.written = null; this.noted = null; this.stillSince = null; this.forgotten = null;
  }
  #use(fn) {
    if (this.dead) return null;
    try { return fn(this.storage); } catch { this.dead = true; return null; }
  }
  load() {
    const text = this.#use(s => s.getItem(PLACE_KEY));
    if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
    let r; try { r = JSON.parse(text); } catch { return null; }
    if (!r || typeof r !== 'object') return null;
    const cabin = r.version === 2 && r.place === 'cabin' && !!this.interior;
    const oak = r.version === 3 && this.treehouse && typeof r.surface === 'string'
      && (r.place === 'treehouse' || (r.place === 'yard' && ['landing','stair'].includes(r.surface)));
    if (r.version !== 1 && !cabin && !oak) return null;
    const {position: p, yaw, pitch, floor} = r;
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return null;

    if (Math.abs(pitch) > WALK.pitchLimit) return null;
    const turned = ((yaw % TAU) + TAU) % TAU;
    if (oak) {
      const state = {...plain(r), yaw: turned};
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
    if (floor !== 0 && floor !== 1) return null;
    if (!floorArea(this.interior, floor, p) && !onStair(this.interior, p)) return null;
    return this.written = {place: 'cabin', floor, position: [p[0], p[1]], yaw: turned, pitch};
  }
  note(state, moving) {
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
  flush(state) {
    if (this.forgotten) { if (same(state, this.forgotten)) return; this.forgotten = null; }
    if (same(state, this.written)) return;
    const next = plain(state);
    const ok = this.#use(s => (s.setItem(PLACE_KEY, serialize(next, this.clock())), true));
    if (ok) this.written = next;
  }
  forget(state) {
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

// A one-use same-tab reload hint. The persistent place stays the cabin, so
// an opt-out or a failed import always has the normal return path. The ship
// validates the actual surface and coordinates after loading its plan.
const previewKey = PLACE_KEY + ':ship-preview';
export function savePreviewPose(pose) {
  try {
    if (!pose) { sessionStorage.removeItem(previewKey); return; }
    const {surface,position,yaw,pitch} = pose;
    sessionStorage.setItem(previewKey,JSON.stringify({version:4,plan:1,place:'ship',surface,position,yaw,pitch}));
  } catch { /* Private storage may be disabled. */ }
}
export function takePreviewPose() {
  try {
    const raw = sessionStorage.getItem(previewKey);
    sessionStorage.removeItem(previewKey);
    if (!raw || raw.length>MAX_TEXT || performance.getEntriesByType('navigation')[0]?.type!=='reload') return null;
    const p = JSON.parse(raw);
    return p?.version===4 && p.plan===1 && p.place==='ship' ? p : null;
  } catch { return null; }
}
