export interface ShipPoint {height?: number; surface: string; position: number[]}
export type ShipPose = Pose & ShipPoint;
type Flight = typeof FLIGHTS[number];
interface Step extends ShipPoint {previous: Step | null}
interface Cell extends Step {i: number; j: number}
import type {Pose, WalkInput} from './walker.ts';
import {isRecord, required} from './guards.ts';
// The same plan coordinates can be above or below a flight. Only a crossing
// of its open threshold may change the surface of a walking visitor.
import {DECKS, FLIGHTS, GUARD, OBSTACLES, ACTIONS, DESTINATIONS, deckHeight} from './ship-plan.ts';
import {LAKESIDE_SPACE} from './lakeside-space.ts';
import {LAKESIDE_INTERIOR} from './lakeside-interior.ts';
import {stepOn, WALK} from './walker.ts';

const radius = LAKESIDE_INTERIOR.eyeClear, eps = 1e-8;
const flights = new Map(FLIGHTS.map(f => [f.id, f]));
const knot = required(ACTIONS.find(a => a.id === 'knot'), 'knot');
const climb = required(ACTIONS.find(a => a.id === 'climb'), 'climb');
const descend = required(ACTIONS.find(a => a.id === 'descend'), 'descend');
const decks = new Map(Object.values(DECKS).map(deck => [deck.id, {
  polygon: deck.polygon,
  stairs: FLIGHTS.filter(f => f.top === deck.id || f.bottom === deck.id),
  solids: OBSTACLES.filter(o => o.surface === deck.id)
}]));

const validPoint = (p: unknown) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const distance = (a: readonly number[],b: readonly number[]) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const point = ({surface,position}: ShipPoint) => ({surface, position:[...position]});
const pose = (state: ShipPose) => ({...point(state), yaw:state.yaw, pitch:state.pitch});

// Odd-even fill plus clearance to each finite edge, including re-entrant
// corners. The polygon is measured to the inside face of the guard or hull.
function fits(polygon: readonly (readonly number[])[], s: number, p: number, r: number) {
  let inside = false, [a,b] = polygon[polygon.length - 1];
  for (const [x,y] of polygon) {
    const dx = x-a, dy = y-b;
    if ((y > p) !== (b > p) && s < a+(p-b)*dx/dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((s-a)*dx+(p-b)*dy)/(dx*dx+dy*dy || 1)));
    if ((s-a-t*dx)**2 + (p-b-t*dy)**2 < r*r-eps) return false;
    a=x; b=y;
  }
  return inside;
}

// Distance to the closest point of a rectangle, so the circular walker can
// turn a corner without its centre ever jumping across the edge.
function hits(s: number,p: number,r: number,s0: number,s1: number,p0: number,p1: number) {
  const dx = Math.max(s0-s,0,s-s1), dy = Math.max(p0-p,0,p-p1);
  return dx*dx+dy*dy < r*r-eps;
}

function onFlight(f: Flight, [s,p]: readonly number[], r: number) {
  return s >= Math.min(f.s0,f.s1) && s <= Math.max(f.s0,f.s1) &&
    p >= f.p0+r-eps && p <= f.p1-r+eps;
}

function clearDeck(surface: string, [s,p]: readonly number[], r: number) {
  const deck = decks.get(surface);
  if (!deck || !fits(deck.polygon,s,p,r)) return false;
  for (const o of deck.solids) {
    if (hits(s,p,r,o.s0,o.s1,o.p0,o.p1)) return false;
  }
  for (const f of deck.stairs) {
    const entry = surface === f.top ? f.s0 : f.s1;
    const exit = surface === f.top ? f.s1 : f.s0;
    const along = (s-entry)*Math.sign(exit-entry);
    const length = Math.abs((surface === f.top ? f.cutEnd : exit)-entry);
    // On each level the whole flight is reserved: a hole above and a low
    // ceiling below. The two rails stop flush at this level's open end.
    if (along >= 0 && hits(along,p,r,0,length+GUARD,f.p0-GUARD,f.p1+GUARD)) return false;
    if (along < 0 && (hits(along,p,r,0,length,f.p0-GUARD,f.p0) ||
        hits(along,p,r,0,length,f.p1,f.p1+GUARD))) return false;
  }
  return true;
}

function standable(surface: string, position: readonly number[], r: number) {
  const f = flights.get(surface);
  return validPoint(position) && (f ? onFlight(f,position,r) : clearDeck(surface,position,r));
}

export function validShipPose(state: unknown, r = radius): state is ShipPose {
  if (!isRecord(state) || typeof state.yaw !== "number" || typeof state.pitch !== "number" ||
      typeof state.surface !== "string" || !Array.isArray(state.position)) return false;
  return Number.isFinite(state?.yaw) && Number.isFinite(state.pitch) &&
    Math.abs(state.pitch) <= WALK.pitchLimit && standable(state.surface,state.position,r);
}

export function restoreShipPose(saved?: unknown) {
  return pose(validShipPose(saved) ? saved : knot);
}

export const shipGroundHeight = ({surface,position}: ShipPoint) => deckHeight(surface,position[0]);
export const shipEye = (state: ShipPoint, height = LAKESIDE_SPACE.eyeHeight) => [...state.position,shipGroundHeight(state)+height];

// Crossing on a diagonal still has to fit *at* the newel, not just beyond it.
function through(f: Flight, from: readonly number[], to: readonly number[], station: number, r: number) {
  const t = (station-from[0])/(to[0]-from[0]);
  const p = from[1]+t*(to[1]-from[1]);
  return t >= 0 && t <= 1 && p >= f.p0+r-eps && p <= f.p1-r+eps;
}

function nextSurface(surface: string, from: readonly number[], to: readonly number[], r: number) {
  const active = flights.get(surface);
  if (active) {
    if (onFlight(active,to,r)) return surface;
    const u = (to[0]-active.s0)/(active.s1-active.s0);
    if (u >= 0 && u <= 1) return null;
    const landing = u < 0 ? active.top : active.bottom;
    return through(active,from,to,u < 0 ? active.s0 : active.s1,r) && clearDeck(landing,to,r) ? landing : null;
  }
  for (const f of decks.get(surface)?.stairs ?? []) {
    if (!onFlight(f,to,r)) continue;
    const entry = surface === f.top ? f.s0 : f.s1;
    if (through(f,from,to,entry,r)) return f.id;
  }
  return clearDeck(surface,to,r) ? surface : null;
}

export function stepShip(state: ShipPose,input: WalkInput,dt: number,r = radius) {
  let {surface} = state, next: string | null = null;
  const moved = stepOn({
    walkable(to: readonly number[],from: readonly number[]) {
      next = nextSurface(surface,from,to,r);
      return !!next;
    },
    moved() { surface = required(next, 'next ship surface'); },
    edgeDistance: () => Infinity, softMargin: 1
  },state,input,dt);
  return {surface,...moved};
}

export function canClimb(state: ShipPose) {
  return validShipPose(state) && [climb,descend].some(a => a.surface === state.surface &&
    distance(state.position,a.position) <= 1);
}

export function climbShip(state: ShipPose) {
  if (!canClimb(state)) return state;
  return pose(state.surface === climb.surface ? descend : climb);
}

// Trace the actual walk at substep scale, comparing surface IDs as well as
// coordinates. A tap visible through a void never jumps to a different deck.
function segment(start: ShipPoint,target: ShipPoint,r: number) {
  const a = start.position, b = target.position;
  const n = Math.max(1,Math.ceil(distance(a,b)/.06));
  let {surface} = start, from = a;
  for (let i=1; i<=n; i++) {
    const to = i===n ? b : [a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];
    const dest = nextSurface(surface,from,to,r);
    if (!dest) return false;
    surface = dest;
    from = to;
  }
  return surface === target.surface;
}

export function shipRoute(state: ShipPose, target: ShipPoint | null, r = radius) {
  if (!validShipPose(state,r) || !target || !standable(target.surface,target.position,r)) return null;
  const from = flights.get(state.surface), to = flights.get(target.surface);
  if (target.height !== undefined) {
    const allowance = to?.rise ?? 0;
    if (!Number.isFinite(target.height) || Math.abs(shipGroundHeight(target)-target.height) > allowance+.01) return null;
  }
  const end = point(target);
  if (state.surface === end.surface) return segment(state,end,r) ? [end] : null;
  const f = from ?? to, deck = from ? end.surface : state.surface;
  if (!f || (deck !== f.top && deck !== f.bottom)) return null;
  if (segment(state,end,r)) return [end];
  // An oblique approach can clear the newel by squaring up on the landing.
  const entry = deck === f.top ? f.s0 : f.s1;
  const direction = Math.sign(f.s1-f.s0)*(deck === f.top ? 1 : -1);
  const align = {surface:deck,position:[entry-direction*(r+.12),(f.p0+f.p1)/2]};
  return segment(state,align,r) && segment(align,end,r) ? [align,end] : null;
}

// A verification flood, never run at scene load. Its lattice includes the
// knot and uses the same 10 cm links and surface transitions as stepOn.
// Visit each [surface, i, j] independently, even directly under another walk.
export function shipFlood(r = radius, start = knot) {
  if (!validShipPose(start,r) || !decks.has(start.surface)) throw new RangeError('Invalid ship flood origin');
  const grid = .1, bySurface = new Map<string, Map<number, Cell>>(), queue: Cell[] = [];
  // The ship is under 11 m across, well below a 1024-cell row stride.
  const key = (i: number,j: number) => i*1024+j;
  function add(surface: string,i: number,j: number,position: number[],previous: Step | null) {
    if (!bySurface.has(surface)) bySurface.set(surface,new Map());
    const visited = required(bySurface.get(surface), 'ship grid');
    if (visited.has(key(i,j))) return;
    const cell = {surface,position,previous,i,j};
    visited.set(key(i,j),cell);
    queue.push(cell);
  }
  function nearest(target: ShipPoint) {
    const map = bySurface.get(target.surface);
    if (!map || !standable(target.surface,target.position,r)) return null;
    const x = Math.round(target.position[0]/grid), y = Math.round(target.position[1]/grid);
    let closest = null;
    for (let i=x-1; i<=x+1; i++) for (let j=y-1; j<=y+1; j++) {
      const cell = map.get(key(i,j));
      if (cell && (!closest || distance(cell.position,target.position) < distance(closest.position,target.position))
          && segment(cell,target,r)) closest = cell;
    }
    return closest;
  }
  function seed(p: ShipPoint, previous: Step | null) {
    const x = Math.round(p.position[0]/grid), y = Math.round(p.position[1]/grid);
    for (let i=x-1; i<=x+1; i++) for (let j=y-1; j<=y+1; j++) {
      const position = [i*grid,j*grid];
      if (segment(p,{surface:p.surface,position},r)) add(p.surface,i,j,position,{...point(p),previous});
    }
  }
  const directions = [[1,0],[-1,0],[0,1],[0,-1]];
  function spread(head: number) {
    for (; head<queue.length; head++) {
      const cell = queue[head], visited = required(bySurface.get(cell.surface), 'ship grid');
      for (const [dx,dy] of directions) {
        const i = cell.i+dx, j = cell.j+dy;
        if (visited.has(key(i,j))) continue;
        const position = [i*grid,j*grid];
        const surface = nextSurface(cell.surface,cell.position,position,r);
        if (surface) add(surface,i,j,position,cell);
      }
    }
  }
  seed(start,null);
  spread(0);
  // Climbing is a discrete action. The two endpoints must be reachable and
  // safe, independent of which deck was used as the initial flood seed.
  const [up,down] = start.surface === descend.surface ? [descend,climb] : [climb,descend];
  const ladder = nearest(up);
  if (ladder && validShipPose(down,r)) {
    const head = queue.length;
    seed(down,{...point(up),previous:ladder});
    spread(head);
  }
  return {
    count: queue.length,
    reached: DESTINATIONS.filter(nearest).map(a => a.id),
    actions: ACTIONS.filter(nearest).map(a => a.id),
    pathTo(target: ShipPoint) {
      const cell = nearest(target);
      if (!cell) return null;
      const result = [point(target)];
      for (let p: Step | null=cell; p; p=p.previous) {
        if (p.surface !== result[result.length - 1].surface || distance(p.position,result[result.length - 1].position)>eps) result.push(point(p));
      }
      return result.reverse();
    }
  };
}
