// Where each name on a map page is written, in the page's own pixels: in its room if it fits there, on two lines or
// turned if need be, and otherwise on the blank paper beside it with a thin line to the room. No name covers a wall,
// a stair or another name. Pure, so it guesses how wide a word is instead of measuring it, and guesses wide.
import type {Point} from '../../../shared/map-plan.ts';

export interface Place {name: string; outline: readonly Point[]; at: Point}
export interface Written {name: string; lines: string[]; at: Point; size: number; turned: boolean; leader: [Point, Point] | null}
/** `lines` may not be written over, nor `solid` shapes. A name outside its room keeps off every one of `areas` too, though its
 * line may cross those in `ways`, which have no name to confuse it with. `avoid` is the visitor's marker and the like. */
export interface Paper {width: number; height: number; size: number; lines: readonly (readonly Point[])[]; areas: readonly (readonly Point[])[];
  ways: readonly (readonly Point[])[]; solid: readonly (readonly Point[])[]; avoid: readonly Box[]}
interface Spot {b: Box; cost: number; written: Omit<Written, 'name'> & {leader: [Point, Point]}}
type Line = readonly [Point, Point];
export type Box = readonly [number, number, number, number];   // left, top, right, bottom

const LEADING = 1.12, PAD = 1.5, SMALLEST = 10, FARTHEST = 110;

// Georgia's letters as parts of its size: right to about a twentieth for any name here.
const LETTER = (c: string) => /[ijltf'’ .]/.test(c) ? .3 : /[rsc]/.test(c) ? .42 : /[eazxyv]/.test(c) ? .48 : /[mwMW]/.test(c) ? .8 : /[A-Z]/.test(c) ? .67 : .56;
const SPARE = 1.06;   // for that, and for the wider faces that stand in for Georgia
const widths = new Map<string, number>();   // the same few names are measured thousands of times a page
export function wide(text: string, size: number) {
  let unit = widths.get(text);
  if (unit === undefined) widths.set(text, unit = [...text].reduce((sum, c) => sum + LETTER(c), 0));
  return size * unit;
}

function within(outline: readonly Point[], [x, y]: Point) {
  let inside = false;
  for (const [i, [bx, by]] of outline.entries()) {
    const [ax, ay] = outline[(i || outline.length) - 1];
    if (ay > y !== by > y && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}
const around = (outline: readonly Point[]): Box => {
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const between = ([ax, ay]: Point, [bx, by]: Point, t: number): Point => [ax + (bx - ax) * t, ay + (by - ay) * t];
const along = (a: Point, b: Point, step: number) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({length: n + 1}, (_, i) => between(a, b, i / n));
};
const sampled = (line: readonly Point[]) => line.slice(1).flatMap((b, i) => along(line[i], b, 2));
// Whether anything is marked in a box, however large, from running sums over cells of two pixels.
function marked(width: number, height: number, points: Iterable<Point>) {
  const across = Math.ceil(width / 2) + 1, down = Math.ceil(height / 2) + 1, sums = new Uint32Array((across + 1) * (down + 1));
  const cell = (v: number, most: number) => Math.max(0, Math.min(most, v));
  for (const [x, y] of points) if (x >= 0 && y >= 0 && x <= width && y <= height) sums[(Math.floor(y / 2) + 1) * (across + 1) + Math.floor(x / 2) + 1] = 1;
  for (let j = 1; j <= down; j++) for (let i = 1; i <= across; i++) {
    const k = j * (across + 1) + i;
    sums[k] += sums[k - 1] + sums[k - across - 1] - sums[k - across - 2];
  }
  return ([l, t, r, b]: Box) => {
    const [i0, j0, i1, j1] = [cell(Math.floor(l / 2), across), cell(Math.floor(t / 2), down), cell(Math.ceil(r / 2), across), cell(Math.ceil(b / 2), down)];
    const at = (i: number, j: number) => sums[j * (across + 1) + i];
    return at(i1, j1) - at(i0, j1) - at(i1, j0) + at(i0, j0) > 0;
  };
}
// Points two pixels apart all over a shape, row by row.
function filled(outline: readonly Point[]) {
  const ys = outline.map(p => p[1]), out: Point[] = [];
  for (let y = Math.floor(Math.min(...ys)) + .5; y < Math.max(...ys); y += 2) {
    const xs = outline.flatMap(([bx, by], i) => {
      const [ax, ay] = outline[(i || outline.length) - 1];
      return ay > y !== by > y ? [ax + (y - ay) * (bx - ax) / (by - ay)] : [];
    }).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 2) for (let x = xs[i - 1]; x < xs[i]; x += 2) out.push([x, y]);
  }
  return out;
}
// Whether two straight lines cross.
const side = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point) => (bx - ax) * (cy - ay) > (by - ay) * (cx - ax);
const cross = ([a, b]: Line, [c, d]: Line) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
const grown = ([l, t, r, b]: Box, x: number, y: number): Box => [l - x, t - y, r + x, b + y];
// Whether an end of either comes within a few pixels of the other.
const brush = (a: Line, c: Line) => a.some(p => off(p, c) < 4) || c.some(p => off(p, a) < 4);
function off([x, y]: Point, [[ax, ay], [bx, by]]: Line) {
  const [dx, dy] = [bx - ax, by - ay], t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
// Whether a line passes through a box: it starts or ends there, or crosses a diagonal of it.
const through = (line: Line, box: Box) => holds(box, line[0]) || holds(box, line[1])
  || cross(line, [[box[0], box[1]], [box[2], box[3]]]) || cross(line, [[box[0], box[3]], [box[2], box[1]]]);
const holds = ([l, t, r, b]: Box, [x, y]: Point) => x > l && x < r && y > t && y < b;
const meets = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
// Points all over a box, close enough together to notice anything drawn that could matter.
const spots = ([l, t, r, b]: Box) => along([l, t], [r, t], 6).flatMap(([x]) => along([x, t], [x, b], 6));

// The ways to break a name, the fewest lines first, each as even as it can be.
function broken(name: string) {
  const words = name.split(' '), out = [[name]];
  const longest = (lines: string[]) => Math.max(...lines.map(l => wide(l, 1)));
  if (words.length > 1) out.push(words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
    .reduce((best, next) => longest(next) < longest(best) ? next : best));
  if (words.length > 2) out.push(words);
  return out;
}

export function writeNames(places: readonly Place[], paper: Paper): Written[] {
  const lines = paper.lines.flatMap(sampled), inked = marked(paper.width, paper.height, lines);
  const used = marked(paper.width, paper.height, [...lines, ...[...new Set(paper.areas)].flatMap(filled)]);
  const taken: Box[] = [], out = new Map<Place, Written>();
  const box = (text: string[], size: number, turned: boolean, [x, y]: Point): Box => {
    const w = Math.max(...text.map(l => wide(l, size))) * SPARE / 2 + PAD, h = text.length * size * LEADING / 2 + PAD - 1;
    return turned ? [x - h, y - w, x + h, y + w] : [x - w, y - h, x + w, y + h];
  };
  // Two names keep half a line between them, or they would read as one name on two lines.
  const near = (a: Box, b: Box) => meets(grown(a, 4, paper.size * LEADING / 2), b);
  const clear = (b: Box, avoid: readonly Box[]) => b[0] >= 0 && b[1] >= 0 && b[2] <= paper.width && b[3] <= paper.height
    && !taken.some(other => near(b, other)) && !avoid.some(other => meets(b, other));
  const keep = (place: Place, b: Box, written: Omit<Written, 'name'>) => { taken.push(b); out.set(place, {name: place.name, ...written}); };

  // In the room, as near its own spot as may be. A little smaller is better than under the visitor's marker or outside.
  function inside(place: Place) {
    const [l, t, r, b] = around(place.outline), tall = b - t > (r - l) * 1.5;
    const near = along([l, t], [r, t], 4).flatMap(([x]) => along([x, t], [x, b], 4))
      .map(p => ({p, far: Math.hypot(p[0] - place.at[0], p[1] - place.at[1])})).sort((a, c) => a.far - c.far).map(({p}) => p);
    for (const avoid of [paper.avoid, []]) for (const size of [paper.size, Math.max(SMALLEST, paper.size - 1.5)]) {
      for (const turned of tall ? [false, true] : [false]) for (const text of broken(place.name)) {
        for (const at of [place.at, ...near]) {
          const area = box(text, size, turned, at);
          if (area[0] < l || area[1] < t || area[2] > r || area[3] > b || inked(area) || !clear(area, avoid)) continue;
          if (!spots(area).every(p => within(place.outline, p) && !paper.solid.some(s => within(s, p)))) continue;
          keep(place, area, {lines: text, at, size, turned, leader: null});
          return true;
        }
      }
    }
    return false;
  }

  // The spots on blank paper for a name, the shortest line first. A line runs to just inside the room, and crosses no other
  // room with a name.
  const rooms = marked(paper.width, paper.height, paper.areas.filter(area => !paper.ways.includes(area)).flatMap(filled));
  const ways = marked(paper.width, paper.height, paper.ways.flatMap(filled)), on = ([x, y]: Point): Box => [x, y, x + .1, y + .1];
  function spotsFor(place: Place) {
    const out: Spot[] = [], size = Math.max(SMALLEST, paper.size - 1);
    for (const text of broken(place.name).slice(0, 2)) for (let turn = 0; turn < 72; turn++) for (let far = 12; far <= FARTHEST; far += 4) {
      const angle = turn * Math.PI / 36, at: Point = [place.at[0] + Math.cos(angle) * far * 1.4, place.at[1] + Math.sin(angle) * far];
      const b = box(text, size, false, at);
      if (used([b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]) || !clear(b, paper.avoid)) continue;
      // From the letters themselves, on whichever line of them is nearest.
      const row = text[Math.max(0, Math.min(text.length - 1, Math.floor((place.at[1] - b[1]) / size / LEADING)))], half = wide(row, size) / 2 + 1;
      const from: Point = [Math.max(at[0] - half, Math.min(at[0] + half, place.at[0])), Math.max(b[1], Math.min(b[3], place.at[1]))];
      const line = along(from, place.at, 2), door = line.findIndex(p => within(place.outline, p)), path = line.slice(0, door + 3);
      if (door < 0 || path.some(p => taken.some(other => holds(grown(other, 3, 2), p)))) continue;
      if (line.slice(0, Math.max(0, door - 1)).some(p => rooms(on(p)))) continue;   // short of its own edge
      out.push({b, cost: path.length + (text.length - 1) * 2 + line.slice(0, door).filter(p => ways(on(p))).length, written: {lines: text, at, size, turned: false, leader: [from, path[path.length - 1]]}});
    }
    return out.sort((a, c) => a.cost - c.cost).slice(0, 200);   // a name with more than that is easily placed
  }
  const apart = (a: Spot, c: Spot) => !near(a.b, c.b) && !through(a.written.leader, grown(c.b, 3, 2)) && !through(c.written.leader, grown(a.b, 3, 2))
    && !cross(a.written.leader, c.written.leader) && !brush(a.written.leader, c.written.leader);

  // The name with the fewest spots left goes down first, and never where it would leave another with none.
  type Open = [Place, Spot[]];
  let tries = 0;
  const stuck = new Map<Place, number>();
  function lay(open: Open[]): Map<Place, Spot> | null {
    const [first, ...rest] = open.toSorted((a, c) => a[1].length - c[1].length);
    if (!first) return new Map();
    for (const spot of first[1]) {
      if (++tries > 60) return null;
      const left = rest.map(([place, theirs]): Open => [place, theirs.filter(other => apart(spot, other))]), none = left.find(([, theirs]) => !theirs.length);
      if (none) { stuck.set(none[0], (stuck.get(none[0]) ?? 0) + 1); continue; }
      const laid = lay(left);
      if (laid) return laid.set(first[0], spot);
    }
    return null;
  }
  // Where they can't all go down, the one that most often had nowhere is left out. The words beside the page still have it.
  let open = places.filter(place => !inside(place)).map((place): Open => [place, spotsFor(place)]).filter(([, spots]) => spots.length), laid = lay(open);
  while (!laid) {
    const worst = [...stuck].sort((a, c) => c[1] - a[1])[0]?.[0] ?? open[0][0];
    open = open.filter(([place]) => place !== worst); stuck.clear(); tries = 0;
    laid = lay(open);
  }
  // With all of them down, some can come nearer, or send one other a little farther off if that is shorter for the two together.
  const choices = new Map(open), down = laid;
  const against = (spot: Spot, ...but: Place[]) => [...down].filter(([other, theirs]) => !but.includes(other) && !apart(spot, theirs)).map(([other]) => other);
  for (let pass = 0; pass < 2; pass++) for (const [place, spots] of open) for (const spot of spots) {
    const old = down.get(place), [other, more] = against(spot, place);
    if (!old || spot.cost >= old.cost) break;
    if (more) continue;
    const theirs = other && down.get(other), instead = theirs && choices.get(other)?.find(s => s.cost - theirs.cost < old.cost - spot.cost && apart(s, spot) && !against(s, place, other).length);
    if (other && !instead) continue;
    down.set(place, spot); if (other && instead) down.set(other, instead);
    break;
  }
  for (const [place, {b, written}] of laid) keep(place, b, written);
  return places.flatMap(place => out.get(place) ?? []);
}
