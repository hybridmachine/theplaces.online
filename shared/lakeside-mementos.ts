// The twelve objects: what each is called, where it lies at home and where a visitor arrives who is led there.
// Plan coordinates, taken from the blueprints where they have the thing named. `name` follows "Pick up the",
// `goTo` follows "Go to", and `at` is what is announced on arrival.
import {freezeCopy} from './freeze.ts';
import {required} from './guards.ts';
import {KINDS} from './furniture.ts';
import {LAKESIDE_DRESSING, gardenPlan} from './lakeside-dressing.ts';
import {LAKESIDE_INTERIOR} from './lakeside-interior.ts';
import {LAKESIDE_SPACE} from './lakeside-space.ts';
import {HEART} from './oak-heartwood.ts';
import {TABLE_HEIGHT, oakFittings, oakRooms} from './oak-rooms.ts';
import {DESTINATIONS} from './ship-plan.ts';
import {terrainHeight} from './space.ts';
import type {MementoId, Spot} from './mementos.ts';

export interface Memento {
  id: MementoId; name: string; goTo: string; at: string;
  /** `on` names what it lies on, `height` that top above its floor. */
  home: Spot & {on?: string; height?: number};
  /** The nearest free floor, where it lies if that piece is missing. */
  below?: Spot;
  /** The arrival turned to the object, where it can't be reached while looking at the view. */
  stand?: Spot;
  arrive: Spot & {pitch: number};
}

type Point = readonly [number, number];
type Ground = Pick<Spot, 'place' | 'floor' | 'surface'>;
const yard: Ground = {place: 'yard'}, downstairs: Ground = {place: 'cabin', floor: 0}, upstairs: Ground = {place: 'cabin', floor: 1};
const oak = (surface: string): Ground => ({place: 'treehouse', surface});

// A pair from a blueprint's loosely typed list.
const point = ([x, y]: readonly number[]): Point => [required(x, 'x'), required(y, 'y')];
const heading = ([x, y]: Point, [tx, ty]: Point) => Math.atan2(tx - x, ty - y);
const arriving = (ground: Ground, position: Point, facing: Point, pitch: number) =>
  ({...ground, position, yaw: heading(position, facing), pitch});
// An object at home is turned the way the arriving visitor looks at it.
const lying = (arrive: Memento['arrive'], position: Point): Spot => {
  const {pitch: _pitch, ...from} = arrive;
  return {...from, position, yaw: heading(from.position, position)};
};

const piece = (id: string) => required(LAKESIDE_INTERIOR.furniture.find(e => e.id === id), id);
const pieceAt = (id: string): Point => point(required(piece(id).at, id));
// A point of a piece's top, `x` across it and `y` back from its middle, in the plan.
function onPiece(id: string, x: number, y: number): Point {
  const [a, d] = pieceAt(id), turn = piece(id).turn ?? 0, c = Math.cos(turn), s = Math.sin(turn);
  return [a + x * c - y * s, d + x * s + y * c];
}
const turnedTo = (arrive: Memento['arrive'], home: Spot): Spot => ({...home, position: arrive.position});

const [tableX, tableY] = oakFittings.table;
// The middle of the opening of a kind in a room's wall.
function opening(room: string, side: 'north' | 'south', kind: string): Point {
  const found = required(oakRooms.find(r => r.id === room && !r.connector), room);
  const [u] = required(found[side]?.find(gap => gap[2] === kind), kind);
  return [u, found.bounds[side === 'north' ? 3 : 2]];
}

// The nearest point of the water's edge: straight out from the bank.
function shore([x, y]: Point): Point {
  const points = LAKESIDE_SPACE.shoreline.slice(1).map(([bx, by], i): Point => {
    const [ax, ay] = LAKESIDE_SPACE.shoreline[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return [ax + t * dx, ay + t * dy];
  });
  return points.reduce((best, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best);
}

// The corn bed's end nearest the path. The packet lies on the soil in the corner, as near the boards as its light leaves it,
// and far enough from the end one to be seen over it with light on this side of it.
const corn = required(LAKESIDE_SPACE.beds.find(b => b.id === 'corn'), 'corn bed');
const onCorn = (along: number, across: number): Point => [corn.center[0] + along * Math.sin(corn.yaw) + across * Math.cos(corn.yaw),
  corn.center[1] + along * Math.cos(corn.yaw) - across * Math.sin(corn.yaw)];
const cornEnd = corn.size[0] / 2, cornSide = corn.size[1] / 2, IN = [.23, .18] as const;
// The soil is level, but for the little it is drawn uneven, and the ground under the bed is not, so its height is taken where the packet lies.
const CLODS = .02, soilTop = required(gardenPlan(LAKESIDE_SPACE, LAKESIDE_DRESSING).beds.find(b => b.id === corn.id), 'corn bed').top + CLODS;

function memento(id: MementoId, words: Pick<Memento, 'name' | 'goTo' | 'at'>, arrive: Memento['arrive'],
  place: Pick<Memento, 'home' | 'below' | 'stand'>): Memento {
  return {id, ...words, ...place, arrive};
}
type Words = Parameters<typeof memento>[1];
function onGround(id: MementoId, words: Words, arrive: Memento['arrive'], position: Point, stand = false) {
  const home = lying(arrive, position);
  return memento(id, words, arrive, {home, ...(stand && {stand: turnedTo(arrive, home)})});
}
// `below` is a point of the plan; `x` and `y` are on the piece.
// Clear of what else stands on the piece, and far enough from its edge for the light to show all round it.
function onFurniture(id: MementoId, words: Words, arrive: Memento['arrive'], on: string, [x, y]: Point, below: Point, stand = false) {
  const home = lying(arrive, onPiece(on, x, y));
  return memento(id, words, arrive, {home: {...home, on, height: KINDS[piece(on).kind].height}, below: lying(arrive, below), ...(stand && {stand: turnedTo(arrive, home)})});
}

const fire: Point = [LAKESIDE_INTERIOR.fireplace.a, LAKESIDE_INTERIOR.fireplace.d];
const cornArrival = arriving(yard, onCorn(cornEnd + 1.18, 0), point(corn.center), -.3);
const seedHome = lying(cornArrival, onCorn(cornEnd - IN[0], IN[1] - cornSide));
// The bell stands clear of the cloth, the cups and the pot.
const bellArrival = arriving(oak('02'), [4.12, -2.7], opening('02', 'north', 'lake'), -.12);
const bellHome = lying(bellArrival, [tableX + .38, tableY - .3]);
const lookout = required(DESTINATIONS.find(d => d.id === '04'), 'lookout');
const aloft: Ground = {place: 'ship', surface: lookout.surface};
const ropeArrival: Memento['arrive'] = {...aloft, position: point(lookout.position), yaw: lookout.yaw, pitch: lookout.pitch};

export const MEMENTOS: readonly Memento[] = freezeCopy([
  onGround('brush', {name: 'paintbrush', goTo: 'the painting\'s view', at: 'At the painting\'s view'},
    {...yard, position: point(LAKESIDE_SPACE.arrival.position), yaw: LAKESIDE_SPACE.arrival.yaw, pitch: LAKESIDE_SPACE.arrival.pitch},
    [.9, .8]),
  onGround('stone', {name: 'lake stone', goTo: 'the water\'s edge', at: 'At the water\'s edge'},
    arriving(yard, [2.6, -5.9], shore([2.6, -5.9]), -.2), [3, -7]),
  memento('seeds', {name: 'seed packet', goTo: 'the kitchen garden', at: 'In the kitchen garden'},
    cornArrival, {home: {...seedHome, on: corn.id, height: soilTop - terrainHeight(LAKESIDE_SPACE, ...seedHome.position)}}),
  onFurniture('candlestick', {name: 'brass candlestick', goTo: 'the hearth', at: 'By the hearth'},
    arriving(downstairs, [3.5, 4], fire, -.2), 'low-table', [-.15, -.155], [2.65, 4.3]),
  onFurniture('glasses', {name: 'reading glasses', goTo: 'the cottage library', at: 'In the cottage library'},
    arriving(downstairs, [14.4, 2.71], pieceAt('bookshelf-study-2'), -.15), 'study-cabinet', [-.15, -.03], [13.67, 3.35], true),
  onFurniture('compass', {name: 'pocket compass', goTo: 'the Sky Room', at: 'In the Sky Room'},
    arriving(upstairs, [6.11, 10.55], pieceAt('telescope'), -.1), 'sky-trunk', [-.07, -.11], [5.4, 11], true),
  memento('bell', {name: 'handbell', goTo: 'the Great Fork', at: 'In the Great Fork'},
    bellArrival, {home: {...bellHome, on: 'table', height: TABLE_HEIGHT}, below: lying(bellArrival, [3.05, -2])}),
  onGround('feather', {name: 'fallen feather', goTo: 'the Nest Hide', at: 'In the Nest Hide'},
    arriving(oak('08'), [17.5, -4.5], opening('08', 'south', 'nest'), -.12), [17, -5.5]),
  onGround('boat', {name: 'toy boat', goTo: 'the Water Porch', at: 'On the Water Porch'},
    arriving(oak('11'), [4, -17], opening('11', 'south', 'water'), -.2), [3.5, -18]),
  // The carved door stands in the middle of the Root Landing's south wall.
  onGround('lantern', {name: 'copper lantern', goTo: 'the foot of the Heartwood', at: 'At the foot of the Heartwood'},
    arriving(oak('31'), [0, -3.2], [0, -HEART.far], -.1), [1, -4]),
  // South from the Crown: the open lake.
  onGround('acorn', {name: 'carved acorn', goTo: 'the Crown', at: 'On the Crown'},
    arriving(oak('28'), [-12.5, -1.5], [-12.5, -6], -.15), [-13.4, -.6], true),
  // Whoever climbs up looks out over the other rail. When they turn round it has to come into view above the page's buttons, so it lies in
  // the far corner, below the coat.
  onGround('rope', {name: 'knotted rope', goTo: 'the Celestial', at: 'Aboard the Celestial'},
    ropeArrival, [16.7, .9], true),
]);
