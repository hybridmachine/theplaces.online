// Which room, corridor or stair a pose stands in, and which page of the visitor's map draws it. Pure: no three.js.
// Area ids are saved in browsers, so they come from room ids and plan coordinates, never from the order of a list.
import {isRecord, safeInteger} from './guards.ts';
import {onStair, roomAt} from './interior.ts';
import {LAKESIDE_INTERIOR} from './lakeside-interior.ts';
import {heartNames, isHeart} from './oak-heartwood.ts';
import {canopyRooms, crownRooms, oakEye, oakFlights, oakNames, oakRooms, upperRooms, type OakRoom} from './oak-rooms.ts';
import {DECKS, DESTINATIONS, FLIGHTS, deckHeight, roomAt as shipRoomAt} from './ship-plan.ts';

export type PageId = 'yard' | 'cottage-down' | 'cottage-up' | 'oak-lower' | 'oak-galleries' | 'oak-canopy' | 'oak-crown'
  | 'oak-heartwood' | 'ship-upper' | 'ship-living' | 'ship-hold';
export interface Standing {place?: string; floor?: number; surface?: string; position: readonly number[]}
/** A corridor or a stair has no name: walking one must not name the room at its end. A stair lists its lower page first. */
export interface Area {id: string; pages: readonly PageId[]; name: string | null}

const page = (id: PageId, group: string, name: string) => Object.freeze({id, group, name});
export const PAGES: readonly {id: PageId; group: string; name: string}[] = Object.freeze([
  page('yard', 'Yard', 'Yard'),
  page('cottage-down', 'Cottage', 'Downstairs'), page('cottage-up', 'Cottage', 'Upstairs'),
  page('oak-lower', 'Old Oak', 'Lower rooms'), page('oak-galleries', 'Old Oak', 'Galleries'), page('oak-canopy', 'Old Oak', 'Canopy'),
  page('oak-crown', 'Old Oak', 'Crown'), page('oak-heartwood', 'Old Oak', 'Heartwood'),
  page('ship-upper', 'The Celestial', 'Upper deck'), page('ship-living', 'The Celestial', 'Living deck'), page('ship-hold', 'The Celestial', 'Hold'),
]);

const cabinPages: readonly PageId[] = ['cottage-down', 'cottage-up'];
const deckPages: Record<string, PageId> = {weather: 'ship-upper', lookout: 'ship-upper', living: 'ship-living', hold: 'ship-hold'};
// The ship's plan answers which room a spot is in but keeps no list of them.
const shipRooms: Record<string, string[]> = {
  weather: ['01', '02', '03'],
  living: ['05', 'lobby-a', '06', '07', 'corridor-a', '08', '09', '10', 'corridor-b', 'lobby-b'],
  hold: ['11', '12', '13'],
};

// By level, not by each room's base: the Entrance Hall's floor sits below the rest of its storey.
const levels: [readonly OakRoom[], PageId][] = [[oakRooms, 'oak-lower'], [upperRooms, 'oak-galleries'], [canopyRooms, 'oak-canopy'], [crownRooms, 'oak-crown']];
const rects = levels.flatMap(([rooms]) => rooms);
const oakPage = (id: string) => levels.find(([rooms]) => rooms.some(r => r.id === id))?.[1];
const roomIds = new Set(rects.filter(r => !r.connector).map(r => r.id));
const isCorridor = (r: OakRoom) => !!r.connector && roomIds.has(r.id);
const rectArea = (r: OakRoom) => isCorridor(r) ? `oak:${r.id}@${r.bounds[0]},${r.bounds[2]}` : `oak:${r.id}`;

const lookup = (names: Readonly<Record<string, string>>, id: string) => Object.hasOwn(names, id) ? names[id] : null;
const shipName = (room: string) => DESTINATIONS.find(d => d.id === room)?.name ?? null;

function buildAreas() {
  const areas = new Map<string, Area>();
  const add = (id: string, name: string | null, ...pages: (PageId | undefined)[]) =>
    areas.set(id, Object.freeze({id, name, pages: Object.freeze([...new Set(pages.filter(p => p !== undefined))])}));

  add('yard', 'Yard', 'yard');

  // The oak has a Library too, and the cabin a library nook upstairs.
  for (const r of LAKESIDE_INTERIOR.rooms) add(`cabin:${r.id}`, r.id === 'study' ? 'Cottage library' : r.name, cabinPages[r.floor]);
  add('cabin:stair', null, ...cabinPages);

  for (const r of rects) add(rectArea(r), isCorridor(r) ? null : lookup(oakNames, r.id), oakPage(r.id));
  for (const f of oakFlights) add(`oak:${f.id}`, null, oakPage(f.from), oakPage(f.to));
  // The three turns of the spiral share a name and a page, so they count as a stair.
  for (const surface of Object.keys(heartNames)) add(`oak:${surface}`, surface.startsWith('30:') ? null : lookup(heartNames, surface), 'oak-heartwood');

  for (const [deck, rooms] of Object.entries(shipRooms)) for (const room of rooms) add(`ship:${room}`, shipName(room), deckPages[deck]);
  add('ship:lookout', shipName('04'), deckPages.lookout);
  for (const f of FLIGHTS) add(`ship:${f.id}`, null, deckPages[f.bottom], deckPages[f.top]);
  return areas;
}
export const AREAS: ReadonlyMap<string, Area> = buildAreas();

// A wall line lies in neither of its rooms, and the only way to stand on one is in a doorway.
function cabinId(floor: number, p: readonly number[]) {
  const I = LAKESIDE_INTERIOR;
  if (onStair(I, p)) return 'cabin:stair';
  const [a, d] = p, reach = I.wall / 2 + I.eyeClear;
  const room = roomAt(I, floor, p)?.id ?? I.openings.find(o => {
    const [across, along] = o.line === 'a' ? [a, d] : [d, a];
    return o.floor === floor && Math.abs(across - o.at) <= reach && along >= o.span[0] && along <= o.span[1];
  })?.rooms[0];
  return room && `cabin:${room}`;
}

function oakId(surface: string, [x, y]: readonly number[]) {
  if (isHeart(surface) || oakFlights.some(f => f.id === surface)) return `oak:${surface}`;
  const holding = rects.filter(({id, bounds: [w, e, s, n]}) => id === surface && x >= w && x <= e && y >= s && y <= n);
  // On the seam between a corridor and its room, the room has not been entered yet.
  const rect = holding.find(isCorridor) ?? holding[0];
  return rect && rectArea(rect);
}

function shipId(surface: string, p: readonly number[]) {
  if (surface === 'lookout' || FLIGHTS.some(f => f.id === surface)) return `ship:${surface}`;
  const room = shipRoomAt(surface, p);
  return room && `ship:${room}`;
}

function areaId({place, floor, surface, position}: Standing) {
  if (place === undefined || place === 'yard') return 'yard';
  if (position.length < 2 || !position.every(Number.isFinite)) return null;
  if (place === 'cabin') return floor === 0 || floor === 1 ? cabinId(floor, position) : null;
  if (surface === undefined) return null;
  if (place === 'treehouse') return oakId(surface, position);
  return place === 'ship' ? shipId(surface, position) : null;
}

export function areaAt(at: Standing): Area | null {
  const id = areaId(at);
  return id ? AREAS.get(id) ?? null : null;
}

// Whether someone on a stair is nearer its head than its foot.
function climbed({place, surface = '', position}: Standing) {
  if (place === 'cabin') {
    const [foot, head] = LAKESIDE_INTERIOR.stair.d;
    return position[1] > (foot + head) / 2;
  }
  const oak = oakFlights.find(f => f.id === surface);
  if (place === 'treehouse' && oak) return oakEye({surface, position: [...position]}, 0)[2] > oak.base + oak.rises * oak.rise / 2;
  const ship = FLIGHTS.find(f => f.id === surface);
  return !!ship && deckHeight(surface, position[0]) > (DECKS[ship.top].h + DECKS[ship.bottom].h) / 2;
}

/** The page the map opens at. A pose that resolves to nothing gets the yard, which is always drawn. */
export function pageAt(at: Standing): PageId {
  const pages = areaAt(at)?.pages ?? [];
  return (pages.length > 1 && climbed(at) ? pages[1] : pages[0]) ?? 'yard';
}

/** `reset` counts how often the map has been started again. */
export interface Explored {reset: number; areas: ReadonlySet<string>}
export const nothingExplored: Explored = Object.freeze({reset: 0, areas: new Set<string>()});

export function explore(e: Explored, at: Standing): Explored {
  const area = areaAt(at);
  return !area || e.areas.has(area.id) ? e : {reset: e.reset, areas: new Set([...e.areas, area.id])};
}

export function joinExplored(a: Explored, b: Explored): Explored {
  if (a.reset !== b.reset) return a.reset > b.reset ? a : b;
  return {reset: a.reset, areas: new Set([...a.areas, ...b.areas])};
}

// Far above the number of areas there are, and small enough to check at once.
const MOST_SAVED = 300;

export function readExplored(value: unknown): Explored | null {
  if (!isRecord(value)) return null;
  const {reset, areas} = value;
  if (!safeInteger(reset) || reset < 0 || !Array.isArray(areas) || areas.length > MOST_SAVED) return null;
  if (!areas.every(id => typeof id === 'string')) return null;
  return {reset, areas: new Set(areas.filter(id => AREAS.has(id)))};
}

export const writeExplored = (e: Explored): {reset: number; areas: string[]} => ({reset: e.reset, areas: [...e.areas]});
