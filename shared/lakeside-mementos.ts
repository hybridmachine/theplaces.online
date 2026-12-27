// The twelve objects: what each is called, where it lies at home and where a visitor arrives who is led there.
// Plan coordinates, taken from the blueprints where they have the thing named. `name` follows "Pick up the",
// `goTo` follows "Go to", and `at` is what is announced on arrival.
import {freezeCopy} from './freeze.ts';
import {required} from './guards.ts';
import {KINDS} from './furniture.ts';
import {LAKESIDE_DRESSING} from './lakeside-dressing.ts';
import {LAKESIDE_INTERIOR} from './lakeside-interior.ts';
import {LAKESIDE_SPACE} from './lakeside-space.ts';
import {oakFittings, oakRooms} from './oak-rooms.ts';
import {DESTINATIONS} from './ship-plan.ts';
import type {MementoId, Spot} from './mementos.ts';

export interface Memento {
  id: MementoId; name: string; tag: string; goTo: string; at: string;
  /** `on` names what it lies on, `height` that top above its floor. */
  home: Spot & {on?: string; height?: number};
  /** Where it lies if that piece is missing. */
  below?: Spot;
  /** A pose from which it can be reached, where the arrival is not one. */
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
const atop = (arrive: Memento['arrive'], id: string, x: number, y: number) => {
  const home = lying(arrive, onPiece(id, x, y));
  return {home: {...home, on: id, height: KINDS[piece(id).kind].height}, below: home};
};

const [tableX, tableY] = oakFittings.table;
// The hall table's top is where great-fork.ts builds it; the bell stands clear of the cloth, the cups and the pot.
const TABLE_HEIGHT = .76;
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

// The corn bed's end nearest the path: the middle of its end board, and a point 1.2 m out from there.
const corn = required(LAKESIDE_SPACE.beds.find(b => b.id === 'corn'), 'corn bed');
const alongCorn = (distance: number): Point =>
  [corn.center[0] + distance * Math.sin(corn.yaw), corn.center[1] + distance * Math.cos(corn.yaw)];
const cornBoard = corn.size[0] / 2 - LAKESIDE_DRESSING.garden.board / 2;

function memento(id: MementoId, words: Pick<Memento, 'name' | 'tag' | 'goTo' | 'at'>, arrive: Memento['arrive'],
  place: Pick<Memento, 'home' | 'below' | 'stand'>): Memento {
  return {id, ...words, ...place, arrive};
}
const onGround = (id: MementoId, words: Parameters<typeof memento>[1], arrive: Memento['arrive'], position: Point) =>
  memento(id, words, arrive, {home: lying(arrive, position)});
const onFurniture = (id: MementoId, words: Parameters<typeof memento>[1], arrive: Memento['arrive'], on: string, x: number, y: number) =>
  memento(id, words, arrive, atop(arrive, on, x, y));

const fire: Point = [LAKESIDE_INTERIOR.fireplace.a, LAKESIDE_INTERIOR.fireplace.d];
const cornArrival = arriving(yard, alongCorn(cornBoard + 1.2), point(corn.center), -.3);
const seedHome = lying(cornArrival, alongCorn(cornBoard));
const bellArrival = arriving(oak('02'), [4.12, -2.6], opening('02', 'north', 'lake'), -.12);
const bellHome = lying(bellArrival, [tableX + .38, tableY - .3]);
const lookout = required(DESTINATIONS.find(d => d.id === '04'), 'lookout');
const aloft: Ground = {place: 'ship', surface: lookout.surface};
const ropeArrival = {...aloft, position: point(lookout.position), yaw: lookout.yaw, pitch: lookout.pitch};

export const MEMENTOS: readonly Memento[] = freezeCopy([
  onGround('brush', {name: 'paintbrush', tag: 'The painting\'s view', goTo: 'the painting\'s view', at: 'At the painting\'s view'},
    {...yard, position: point(LAKESIDE_SPACE.arrival.position), yaw: LAKESIDE_SPACE.arrival.yaw, pitch: LAKESIDE_SPACE.arrival.pitch},
    [.9, .8]),
  onGround('stone', {name: 'lake stone', tag: 'The water\'s edge', goTo: 'the water\'s edge', at: 'At the water\'s edge'},
    arriving(yard, [2.6, -5.9], shore([2.6, -5.9]), -.2), [3, -7]),
  memento('seeds', {name: 'seed packet', tag: 'The kitchen garden', goTo: 'the kitchen garden', at: 'In the kitchen garden'},
    cornArrival, {home: {...seedHome, on: corn.id, height: corn.height}}),
  onFurniture('candlestick', {name: 'brass candlestick', tag: 'The hearth', goTo: 'the hearth', at: 'By the hearth'},
    arriving(downstairs, [3.47, 4], fire, -.2), 'low-table', 0, -.14),
  onFurniture('glasses', {name: 'reading glasses', tag: 'The cottage library', goTo: 'the cottage library', at: 'In the cottage library'},
    arriving(downstairs, [14.4, 2.71], pieceAt('bookshelf-study-2'), -.15), 'study-cabinet', -.13, .04),
  onFurniture('compass', {name: 'pocket compass', tag: 'The Sky Room', goTo: 'the Sky Room', at: 'In the Sky Room'},
    arriving(upstairs, [6.11, 10.55], pieceAt('telescope'), -.1), 'sky-trunk', -.04, -.12),
  memento('bell', {name: 'handbell', tag: 'The Great Fork', goTo: 'the Great Fork', at: 'In the Great Fork'},
    bellArrival, {home: {...bellHome, on: 'table', height: TABLE_HEIGHT}, below: bellHome}),
  onGround('feather', {name: 'fallen feather', tag: 'The Nest Hide', goTo: 'the Nest Hide', at: 'In the Nest Hide'},
    arriving(oak('08'), [17.5, -4.5], opening('08', 'south', 'nest'), -.12), [17, -5.5]),
  onGround('boat', {name: 'toy boat', tag: 'The Water Porch', goTo: 'the Water Porch', at: 'On the Water Porch'},
    arriving(oak('11'), [4, -17], opening('11', 'south', 'water'), -.2), [3.5, -18]),
  // The carved door stands in the middle of the Root Landing's south wall, 4.7 m out.
  onGround('lantern', {name: 'copper lantern', tag: 'The roots', goTo: 'the foot of the Heartwood', at: 'At the foot of the Heartwood'},
    arriving(oak('31'), [0, -3.2], [0, -4.7], -.1), [1, -4]),
  // South from the Crown: the open lake.
  onGround('acorn', {name: 'carved acorn', tag: 'The Crown', goTo: 'the Crown', at: 'On the Crown'},
    arriving(oak('28'), [-12.5, -1.5], [-12.5, -6], -.15), [-13.4, -.6]),
  onGround('rope', {name: 'knotted rope', tag: 'The Celestial', goTo: 'the Celestial', at: 'Aboard the Celestial'},
    ropeArrival, [16.3, .4]),
]);
