// The same plan coordinates can be above or below a flight. Only a crossing
// of its open threshold may change the surface of a walking visitor.
import {DECKS, FLIGHTS, GUARD, OBSTACLES, ACTIONS, DESTINATIONS, deckHeight} from './ship-plan.js';
import {LAKESIDE_SPACE} from './lakeside-space.js';
import {LAKESIDE_INTERIOR} from './lakeside-interior.js';
import {stepOn, WALK} from './walker.js';

const radius = LAKESIDE_INTERIOR.eyeClear, eps = 1e-8;
const flights = new Map(FLIGHTS.map(f => [f.id, f]));
const knot = ACTIONS.find(a => a.id === 'knot');
const climb = ACTIONS.find(a => a.id === 'climb');
const descend = ACTIONS.find(a => a.id === 'descend');
const decks = new Map(Object.values(DECKS).map(deck => [deck.id, {
  polygon: deck.polygon,
  stairs: FLIGHTS.filter(f => f.top === deck.id || f.bottom === deck.id),
  solids: OBSTACLES.filter(o => o.surface === deck.id)
}]));

const validPoint = p => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const distance = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const point = ({surface,position}) => ({surface, position:[...position]});
const pose = state => ({...point(state), yaw:state.yaw, pitch:state.pitch});

// Odd-even fill plus clearance to each finite edge, including re-entrant
// corners. The polygon is measured to the inside face of the guard or hull.
function fits(polygon, s, p, r) {
  let inside = false, [a,b] = polygon.at(-1);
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
function hits(s,p,r,s0,s1,p0,p1) {
  const dx = Math.max(s0-s,0,s-s1), dy = Math.max(p0-p,0,p-p1);
  return dx*dx+dy*dy < r*r-eps;
}

function onFlight(f, [s,p], r) {
  return s >= Math.min(f.s0,f.s1) && s <= Math.max(f.s0,f.s1) &&
    p >= f.p0+r-eps && p <= f.p1-r+eps;
}

function clearDeck(surface, [s,p], r) {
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

function standable(surface, position, r) {
  const f = flights.get(surface);
  return validPoint(position) && (f ? onFlight(f,position,r) : clearDeck(surface,position,r));
}

export function validShipPose(state, r = radius) {
  return Number.isFinite(state?.yaw) && Number.isFinite(state.pitch) &&
    Math.abs(state.pitch) <= WALK.pitchLimit && standable(state.surface,state.position,r);
}

export function restoreShipPose(saved) {
  return pose(validShipPose(saved) ? saved : knot);
}

export const shipGroundHeight = ({surface,position}) => deckHeight(surface,position[0]);
export const shipEye = (state, height = LAKESIDE_SPACE.eyeHeight) => [...state.position,shipGroundHeight(state)+height];

// Crossing on a diagonal still has to fit *at* the newel, not just beyond it.
function through(f, from, to, station, r) {
  const t = (station-from[0])/(to[0]-from[0]);
  const p = from[1]+t*(to[1]-from[1]);
  return t >= 0 && t <= 1 && p >= f.p0+r-eps && p <= f.p1-r+eps;
}

function nextSurface(surface, from, to, r) {
  const active = flights.get(surface);
  if (active) {
    if (onFlight(active,to,r)) return surface;
    const u = (to[0]-active.s0)/(active.s1-active.s0);
    if (u >= 0 && u <= 1) return null;
    const landing = u < 0 ? active.top : active.bottom;
    return through(active,from,to,u < 0 ? active.s0 : active.s1,r) && clearDeck(landing,to,r) ? landing : null;
  }
  for (const f of decks.get(surface).stairs) {
    if (!onFlight(f,to,r)) continue;
    const entry = surface === f.top ? f.s0 : f.s1;
    if (through(f,from,to,entry,r)) return f.id;
  }
  return clearDeck(surface,to,r) ? surface : null;
}

export function stepShip(state,input,dt,r = radius) {
  let {surface} = state, next;
  const moved = stepOn({
    walkable(to,from) {
      next = nextSurface(surface,from,to,r);
      return !!next;
    },
    moved() { surface = next; },
    edgeDistance: () => Infinity, softMargin: 1
  },state,input,dt);
  return {surface,...moved};
}

export function canClimb(state) {
  return validShipPose(state) && [climb,descend].some(a => a.surface === state.surface &&
    distance(state.position,a.position) <= 1);
}

export function climbShip(state) {
  if (!canClimb(state)) return state;
  return pose(state.surface === climb.surface ? descend : climb);
}

// Trace the actual walk at substep scale, comparing surface IDs as well as
// coordinates. A tap visible through a void never jumps to a different deck.
function segment(start,target,r) {
  const a = start.position, b = target.position;
  const n = Math.max(1,Math.ceil(distance(a,b)/.06));
  let {surface} = start, from = a;
  for (let i=1; i<=n; i++) {
    const to = i===n ? b : [a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];
    surface = nextSurface(surface,from,to,r);
    if (!surface) return false;
    from = to;
  }
  return surface === target.surface;
}

export function shipRoute(state, target, r = radius) {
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
  const grid = .1, bySurface = new Map(), queue = [];
  // The ship is under 11 m across, well below a 1024-cell row stride.
  const key = (i,j) => i*1024+j;
  function add(surface,i,j,position,previous) {
    if (!bySurface.has(surface)) bySurface.set(surface,new Map());
    const visited = bySurface.get(surface);
    if (visited.has(key(i,j))) return;
    const cell = {surface,position,previous,i,j};
    visited.set(key(i,j),cell);
    queue.push(cell);
  }
  function nearest(target) {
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
  function seed(p, previous) {
    const x = Math.round(p.position[0]/grid), y = Math.round(p.position[1]/grid);
    for (let i=x-1; i<=x+1; i++) for (let j=y-1; j<=y+1; j++) {
      const position = [i*grid,j*grid];
      if (segment(p,{surface:p.surface,position},r)) add(p.surface,i,j,position,{...point(p),previous});
    }
  }
  const directions = [[1,0],[-1,0],[0,1],[0,-1]];
  function spread(head) {
    for (; head<queue.length; head++) {
      const cell = queue[head], visited = bySurface.get(cell.surface);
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
    pathTo(target) {
      const cell = nearest(target);
      if (!cell) return null;
      const result = [point(target)];
      for (let p=cell; p; p=p.previous) {
        if (p.surface !== result.at(-1).surface || distance(p.position,result.at(-1).position)>eps) result.push(point(p));
      }
      return result.reverse();
    }
  };
}
