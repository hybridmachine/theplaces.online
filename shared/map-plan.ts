// One page of the visitor's map as outlines, wall lines, names and marks, taken from the same data the rooms are
// built from so the two can't disagree. Plan metres with y up the page. Pure: no three.js.
import {AREAS, PAGES, areaAt, oakRects, type Explored, type PageId, type Standing} from './explored.ts';
import {freezeCopy} from './freeze.ts';
import {required} from './guards.ts';
import {LAKESIDE_INTERIOR} from './lakeside-interior.ts';
import {LAKESIDE_DRESSING, oakPlan} from './lakeside-dressing.ts';
import {LAKESIDE_SPACE} from './lakeside-space.ts';
import {HEART, niches, spiralHeight, spiralPoint} from './oak-heartwood.ts';
import {oakFlights, stairPoint, type OakFlight} from './oak-rooms.ts';
import {CABIN_SIDE, DECKS, FLIGHTS, OPENINGS, ROOM_RUNS} from './ship-plan.ts';

export type Point = readonly [number, number];
export type Bounds = readonly [number, number, number, number];   // west, south, east, north
export interface MapPlan {
  page: PageId; bounds: Bounds;
  areas: {id: string; outline: Point[]; name: string | null; label: Point | null; stair: boolean}[];
  walls: Point[][];                                        // open lines, broken at every doorway
  treads: Point[][];                                       // lines across a stair, so that it reads as one
  trunk: Point[] | null;                                   // the Heartwood shaft, solid as the Great Fork sees it
  ground: {kind: 'lake' | 'wall' | 'path' | 'canopy' | 'cottage' | 'oak' | 'bed'; line: Point[]; closed: boolean; name?: string; label?: Point}[];   // yard only
}
interface Shape {id: string; outline: Point[]; walls: Point[][]; treads: Point[][]; label: Point; stair: boolean; height: number}
type Box = readonly [number, number, number, number];      // a doorway: x from and to, y from and to

const point = ([x, y]: readonly number[]): Point => [x, y];
const corners = ([w, e, s, n]: readonly number[]): Point[] => [[w, s], [e, s], [e, n], [w, n]];
const closed = (line: Point[]) => [...line, line[0]];
const middle = (line: readonly Point[]): Point => {
  const xs = line.map(p => p[0]), ys = line.map(p => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
};

const shapes = new Map<PageId, Shape[]>(PAGES.map(p => [p.id, []]));
const doors = new Map<PageId, Box[]>(PAGES.map(p => [p.id, []]));
const door = (page: PageId, box: Box) => required(doors.get(page), 'page').push(box);
// An area is walled all round unless its walls are given. Its height matters only where floors lie over one another.
function draw(id: string, outline: Point[], {walls = [closed(outline)], treads = [], label = middle(outline), stair = false, height = 0}:
  Partial<Omit<Shape, 'id' | 'outline'>> = {}) {
  for (const page of required(AREAS.get(id), id).pages) required(shapes.get(page), 'page').push({id, outline, walls, treads, label, stair, height});
}
// A flight is walled along its sides and open at both ends. Its treads are drawn wider apart than they are, so that
// they stay apart on a phone.
function flight(id: string, left: Point[], right: Point[]) {
  const along = (side: Point[], t: number): Point => {
    const i = Math.min(side.length - 2, Math.floor(t * (side.length - 1))), u = t * (side.length - 1) - i, [a, b] = [side[i], side[i + 1]];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const [a, b] = [left[0], required(left.at(-1), 'end')], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .55);
  const treads = Array.from({length: n - 1}, (_, i) => [along(left, (i + 1) / n), along(right, (i + 1) / n)]);
  draw(id, [...left, ...right.toReversed()], {walls: [left, right], treads, stair: true});
}

// The cottage. Its windows are no doorways; the front door is one, though it is not among the openings between rooms.
{
  const I = LAKESIDE_INTERIOR, pages = ['cottage-down', 'cottage-up'] as const;
  for (const r of I.rooms) draw(`cabin:${r.id}`, corners([...r.a, ...r.d]));
  for (const o of I.openings) {
    const [from, to] = o.span;
    door(pages[o.floor], o.line === 'a' ? [o.at, o.at, from, to] : [from, to, o.at, o.at]);
  }
  door('cottage-down', [I.door.a - I.door.width / 2, I.door.a + I.door.width / 2, 0, 0]);
  const [w, e] = I.stair.a, [s, n] = I.stair.d;
  flight('cabin:stair', [[w, s], [w, n]], [[e, s], [e, n]]);
}

// The oak. A bare gap is a way through, and so is the front door; a gap marked anything else is a window, a rail or a shut door.
{
  // The largest strip of the room beside a flight that would otherwise cross its name.
  const clearSpot = ([w, e, s, n]: readonly number[], holes: readonly Point[][]): Point | undefined => {
    const [x, y] = middle(corners([w, e, s, n]));
    for (const hole of holes) {
      const xs = hole.map(p => p[0]), ys = hole.map(p => p[1]);
      const [hw, he, hs, hn] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (x < hw - .5 || x > he + .5 || y < hs - .5 || y > hn + .5) continue;
      const strips = [[w, hw, s, n], [he, e, s, n], [w, e, s, hs], [w, e, hn, n]];
      const area = ([a, b, c, d]: number[]) => Math.max(0, b - a) * Math.max(0, d - c);
      return middle(corners(strips.reduce((best, next) => area(next) > area(best) ? next : best)));
    }
  };
  const side = (f: OakFlight, offset: number) => Array.from({length: 25}, (_, i) => point(stairPoint(f, i / 24, offset)));
  const flights = oakFlights.map(f => ({id: `oak:${f.id}`, left: side(f, f.width / 2), right: side(f, -f.width / 2)}));
  // The Great Fork's middle is the Heartwood shaft, so its name goes below.
  const names: Record<string, Point> = {'oak:02': [1, -4]};
  for (const {id, rect} of oakRects) {
    const pages = required(AREAS.get(id), id).pages, [w, e, s, n] = rect.bounds;
    const holes = flights.filter(f => required(AREAS.get(f.id), f.id).pages.includes(pages[0]))
      .map(f => [...f.left, ...f.right]).filter(hole => { const [x, y] = middle(hole); return x > w && x < e && y > s && y < n; });
    draw(id, corners(rect.bounds), {label: names[id] ?? clearSpot(rect.bounds, holes)});
    for (const [gaps, at, upright] of [[rect.west, w, true], [rect.east, e, true], [rect.south, s, false], [rect.north, n, false]] as const) {
      for (const [centre, width, kind] of gaps ?? []) {
        if (kind && kind !== 'door') continue;
        const from = centre - width / 2, to = centre + width / 2;
        door(pages[0], upright ? [at, at, from, to] : [from, to, at, at]);
      }
    }
  }
  for (const f of flights) flight(f.id, f.left, f.right);
}

let trunk: Point[] = [];   // the shaft from outside
// The Heartwood: a ring of stair between the newel and the shaft, with a room off it at each landing. Steps are
// counted as in oak-heartwood, clockwise from the south; two of the alcoves lie over one another there.
{
  const {newel, shaft, neck, neckEnd, alcove, back, landing, lip, far, end, step: sector} = HEART;
  const rim = (step: number, radius: number = shaft) => point(spiralPoint(step, radius));
  const arc = (from: number, to: number, radius: number = shaft) => {
    const n = Math.max(1, Math.ceil(Math.abs(to - from) * 4));
    return Array.from({length: n + 1}, (_, i) => rim(from + (to - from) * i / n, radius));
  };
  // Half the steps of shaft wall that an opening takes, and the steps to where the Root Landing's near edge meets it.
  const mouth = Math.asin(alcove / shaft) / sector, way = Math.asin(neck / shaft) / sector, corner = Math.acos(lip / shaft) / sector;

  // The turns lie over one another, so each is the whole ring, open where rooms lead off that turn. It counts as just
  // above the rooms it leads to, which start a little inside it.
  const ring = [...arc(0, 24), ...arc(24, 0, newel)], inner = arc(0, 24, newel);
  const treads = Array.from({length: 24}, (_, i) => [rim(i + .5, newel), rim(i + .5)]);
  const turn = (n: number, ...walls: Point[][]) => draw(`oak:30:${n}`, ring, {walls: [inner, ...walls], treads, stair: true, height: spiralHeight(24 * n - 1)});
  turn(0, arc(way, 8 - mouth), arc(8 + mouth, 16 - mouth), arc(16 + mouth, 24 - mouth));
  turn(1, arc(mouth, 24 - mouth));
  turn(2, arc(mouth, 24 - corner));

  // Each alcove starts where one can already stand in it. The two that share ground have their names at different
  // depths, so both can be read.
  const labels: Record<string, number> = {knothole: 2.9, keeper: 3.55};
  for (const {id, step, z} of niches) {
    const at = (depth: number, side: number) => point(spiralPoint(step, depth, side));
    const sides = (from: number) => [at(from, -alcove), at(back, -alcove), at(back, alcove), at(from, alcove)];
    draw(`oak:${id}`, sides(2.15), {walls: [sides(Math.sqrt(shaft ** 2 - alcove ** 2))], label: at(labels[id] ?? 3.15, 0), height: z});
  }

  // The vestibule reaches out through the shaft to the Great Fork, and the Root Landing lies beyond it at the foot
  // of the last turn. Both share a little of the ring's south.
  const lap = -2, west = [rim(-end), ...arc(-end, 0, newel)];
  draw('oak:29', [...west, [0, lap], [-neck, lap], [-neck, -neckEnd], [neck, -neckEnd], ...arc(-way, -end)], {
    walls: [west, [[neck, -neckEnd], ...arc(-way, -end)], [[-neck, -neckEnd], rim(way)]], label: rim(-.75, 1.7), height: spiralHeight(-2)});
  const edge: Point[] = [...arc(end, corner), [-landing, -lip], [-landing, -far], [landing, -far], [landing, -lip]];
  draw('oak:31', [...arc(0, end, newel), ...edge, ...arc(-corner, -way), [neck, lap], [0, lap]], {
    walls: [[...arc(0, end, newel), ...edge, rim(-corner)]], label: [0, -4.3], height: spiralHeight(72)});

  // Seen from the hall the shaft is a round wall with one way in.
  trunk = [...arc(way, 24 - way), [neck, -neckEnd], [-neck, -neckEnd]];
  const round = [arc(way, 24 - way), [rim(way), [-neck, -neckEnd] as const], [rim(-way), [neck, -neckEnd] as const]];
  for (const s of required(shapes.get('oak-lower'), 'page')) if (s.id === 'oak:02') s.walls.push(...round);
}

// The Celestial, s along the page towards the bow and p up it towards port.
function clip(outline: Point[], axis: 0 | 1, limit: number, keep: 1 | -1) {
  if (!Number.isFinite(limit)) return outline;
  const inside = (p: Point) => (p[axis] - limit) * keep >= 0;
  return outline.flatMap((b, i) => {
    const a = outline[(i + outline.length - 1) % outline.length];
    if (inside(a) === inside(b)) return inside(b) ? [b] : [];
    const t = (limit - a[axis]) / (b[axis] - a[axis]);
    const cross: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return inside(b) ? [cross, b] : [cross];
  });
}
// The lookout is high over the main deck, so it is set apart above the stern.
const stern = Math.max(...DECKS.weather.polygon.map(p => p[1]));
const inset = ([s, p]: readonly number[]): Point => [s - DECKS.lookout.s0, p + stern + 1 + Math.max(...DECKS.lookout.polygon.map(q => q[1]))];
{
  for (const deck of ['weather', 'living', 'hold'] as const) {
    let aft = -Infinity;
    for (const {room, to, port, starboard} of ROOM_RUNS[deck]) {
      const run = clip(clip(DECKS[deck].polygon.map(point), 0, aft, 1), 0, to, -1);
      const side = port ? CABIN_SIDE : Infinity;
      draw(`ship:${room}`, clip(clip(run, 1, -side, 1), 1, side, -1));
      if (port) draw(`ship:${port}`, clip(run, 1, CABIN_SIDE, 1));
      if (starboard) draw(`ship:${starboard}`, clip(run, 1, -CABIN_SIDE, -1));
      aft = to;
    }
  }
  draw('ship:lookout', DECKS.lookout.polygon.map(inset));
  // Hatches, gratings and windows are no doorways; the rope aloft is a passage but leaves no wall to break.
  for (const o of OPENINGS) if (o.kind === 'door' || o.kind === 'passage') {
    const page: PageId = o.surface === 'weather' ? 'ship-upper' : o.surface === 'living' ? 'ship-living' : 'ship-hold';
    if (o.to !== '04') door(page, [o.s0, o.s1, o.p0, o.p1]);
  }
  for (const f of FLIGHTS) flight(`ship:${f.id}`, [[f.s0, f.p1], [f.s1, f.p1]], [[f.s0, f.p0], [f.s1, f.p0]]);
}

// The yard: the land inside the garden wall, and what can be seen on it from the start.
const ground: MapPlan['ground'] = [];
const yardBounds: Bounds = (() => {
  const {shoreline, wall, cabin, oak, beds} = LAKESIDE_SPACE;
  const xs = wall.map(p => p[0]), ys = wall.map(p => p[1]);
  const [west, south, east, north] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const bounds: Bounds = [west - 1, south - 1, east + 1, north + 1];
  const shore = (from: number, to: number) => {
    const at = (x: number): Point => {
      const i = Math.max(1, shoreline.findIndex(p => p[0] >= x)), [ax, ay] = shoreline[i - 1], [bx, by] = shoreline[i];
      return [x, ay + (x - ax) / (bx - ax) * (by - ay)];
    };
    return [at(from), ...shoreline.filter(p => p[0] > from && p[0] < to).map(point), at(to)];
  };
  const box = ([x, y]: readonly number[], [long, wide]: readonly number[], yaw: number) => [[1, 1], [1, -1], [-1, -1], [-1, 1]]
    .map(([u, v]): Point => [x + u * long / 2 * Math.sin(yaw) + v * wide / 2 * Math.cos(yaw), y + u * long / 2 * Math.cos(yaw) - v * wide / 2 * Math.sin(yaw)]);
  const [ox, oy] = oak.position, {clumps} = oakPlan(LAKESIDE_SPACE, LAKESIDE_DRESSING);
  // How far the leaves reach from the trunk, all round.
  const canopy = Array.from({length: 72}, (_, i): Point => {
    const x = Math.cos(i * Math.PI / 36), y = Math.sin(i * Math.PI / 36);
    const reach = Math.max(...clumps.map(({center: [cx, cy], radius}) => {
      const along = (cx - ox) * x + (cy - oy) * y, aside = (cx - ox) * y - (cy - oy) * x;
      return Math.abs(aside) < radius ? along + Math.sqrt(radius ** 2 - aside ** 2) : 0;
    }));
    return [ox + x * reach, oy + y * reach];
  });
  ground.push({kind: 'lake', line: [...shore(bounds[0], bounds[2]), [bounds[2], bounds[1]], [bounds[0], bounds[1]]], closed: true, name: 'Stillwater', label: [13, -11.5]},
    {kind: 'wall', line: [[west, shore(west, east)[0][1]], [west, north], [east, north], [east, required(shore(west, east).at(-1), 'shore')[1]]], closed: false},
    {kind: 'path', line: LAKESIDE_DRESSING.path.map(point), closed: false},
    {kind: 'canopy', line: canopy, closed: true, name: 'The Old Oak', label: [ox, oy + 3.4]},
    {kind: 'cottage', line: box(cabin.center, cabin.size, cabin.yaw), closed: true, name: 'The cottage', label: point(cabin.center)},
    {kind: 'oak', line: Array.from({length: 24}, (_, i): Point =>
      [oak.position[0] + oak.radius * Math.cos(i * Math.PI / 12), oak.position[1] + oak.radius * Math.sin(i * Math.PI / 12)]), closed: true},
    ...beds.map(b => ({kind: 'bed' as const, line: box(b.center, b.size, b.yaw), closed: true})));
  draw('yard', [...shore(west, east), [east, north], [west, north]], {walls: [], label: [2, 15]});
  return bounds;
})();

// The parts of a line that no doorway covers.
function cut(line: Point[], boxes: readonly Box[]) {
  const SLACK = .001, out: Point[][] = [];
  let run: Point[] = [];
  const stop = () => { if (run.length > 1) out.push(run); run = []; };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], at = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    let kept = [[0, 1]];
    for (const [x0, x1, y0, y1] of boxes) {
      let lo = 0, hi = 1;
      for (const [from, move, min, max] of [[a[0], b[0] - a[0], x0, x1], [a[1], b[1] - a[1], y0, y1]]) {
        if (!move) { if (from < min - SLACK || from > max + SLACK) hi = -1; continue; }
        const [near, away] = [(min - SLACK - from) / move, (max + SLACK - from) / move].sort((x, y) => x - y);
        lo = Math.max(lo, near); hi = Math.min(hi, away);
      }
      if (lo < hi) kept = kept.flatMap(([s, e]) => [[s, Math.min(e, lo)], [Math.max(s, hi), e]]).filter(([s, e]) => e - s > 1e-9);
    }
    if (!kept.length) stop();
    for (const [s, e] of kept) {
      if (s > 0 || !run.length) { stop(); run = [at(s)]; }
      run.push(at(e));
      if (e < 1) stop();
    }
  }
  stop();
  return out;
}

// Whether a point is within an outline, or as near its edge as `reach`.
function covers(outline: readonly Point[], [x, y]: Point, reach: number) {
  let inside = false;
  for (const [i, [bx, by]] of outline.entries()) {
    const [ax, ay] = outline[(i || outline.length) - 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= reach) return true;
    if (ay > y !== by > y && x < ax + (y - ay) * dx / dy) inside = !inside;
  }
  return inside;
}
// The parts of a line that can be seen from above, with other floors lying over it. A line along the edge of one is hidden
// too: that floor has either its own wall there or a way through.
function uncovered(line: readonly Point[], above: readonly (readonly Point[])[]) {
  const STEP = .05, out: Point[][] = [];
  let run: Point[] = [];
  const stop = () => { if (run.length > 1) out.push(run); run = []; };
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP);
    const at = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let k = 0; k < n; k++) {
      if (above.some(outline => covers(outline, at((k + .5) / n), .06))) { stop(); continue; }
      if (!run.length) run = [at(k / n)];
      else if (k) run.pop();   // one point for a straight stretch, not one for each step
      run.push(at((k + 1) / n));
    }
  }
  stop();
  return out;
}

const pageBounds = new Map<PageId, Bounds>();
for (const [page, list] of shapes) {
  for (const s of list) s.walls = s.walls.flatMap(line => cut(line, required(doors.get(page), 'page')));
  // Lower floors first, and stairs over the rooms they cross.
  list.sort((a, b) => a.height - b.height || Number(a.stair) - Number(b.stair));
  const xs = list.flatMap(s => s.outline.map(p => p[0])), ys = list.flatMap(s => s.outline.map(p => p[1]));
  pageBounds.set(page, page === 'yard' ? yardBounds : [Math.min(...xs) - .5, Math.min(...ys) - .5, Math.max(...xs) + .5, Math.max(...ys) + .5]);
}

const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** The bounds are the whole page's from the start, so the drawing doesn't jump as it fills. */
export function mapPlan(page: PageId, explored: Explored): MapPlan {
  const seen = required(shapes.get(page), 'page').filter(s => explored.areas.has(s.id));
  // Only the Heartwood's floors lie over one another. The rest of a page is all at one height.
  const lines = (kind: 'walls' | 'treads') => seen.flatMap(s => {
    const above = seen.filter(o => o.height > s.height).map(o => o.outline);
    return above.length ? s[kind].flatMap(line => uncovered(line, above)) : s[kind];
  });
  return freezeCopy({page, bounds: required(pageBounds.get(page), 'page'),
    areas: seen.map(({id, outline, label, stair}) => {
      const name = AREAS.get(id)?.name;
      // The whole yard is in sight, so what stands in it is named and it is not.
      return {id, outline, name: name ? capital(name) : null, label: name && page !== 'yard' ? label : null, stair};
    }),
    walls: lines('walls'), treads: lines('treads'),
    trunk: page === 'oak-lower' && seen.some(s => s.id === 'oak:02') ? trunk : null,
    ground: page === 'yard' ? ground : []});
}

/** The pages that have a tab: the yard, and every floor the visitor has been on. */
export function pagesReached(explored: Explored, at: Standing): PageId[] {
  const reached = new Set<PageId>(['yard', ...areaAt(at)?.pages ?? []]);
  for (const id of explored.areas) for (const page of AREAS.get(id)?.pages ?? []) reached.add(page);
  return PAGES.map(p => p.id).filter(id => reached.has(id));
}

/** Where the visitor's marker or an object goes on a page, or null when it isn't on that page. */
export function onPage(page: PageId, at: Standing): Point | null {
  const area = areaAt(at), [x, y] = at.position;
  if (!area?.pages.includes(page) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return area.id === 'ship:lookout' ? inset([x, y]) : [x, y];
}
