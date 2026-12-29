// The rules for the twelve objects a visitor can carry: where each one is, and what may be done with it. Pure: no
// three.js. Records come from a browser's storage, so everything read is untrusted. An object is in exactly one place.
import {freezeCopy} from './freeze.ts';
import {isRecord} from './guards.ts';

// The ids are saved in browsers: never change one.
export const MEMENTO_IDS = Object.freeze(
  ['brush', 'stone', 'seeds', 'candlestick', 'glasses', 'compass', 'bell', 'feather', 'boat', 'lantern', 'acorn', 'rope'] as const);
export type MementoId = typeof MEMENTO_IDS[number];
/** Plan [x, y], and yaw clockwise from north in radians. The cabin has a floor; the oak and the ship have a surface. */
export interface Spot {place: 'yard' | 'cabin' | 'treehouse' | 'ship'; floor?: number; surface?: string; position: readonly [number, number]; yaw: number}
export type Where = 'home' | 'bag' | Spot;
export interface Belongings {found: readonly MementoId[]; where: Readonly<Record<MementoId, Where>>}

const everyWhere = (at: (id: MementoId) => Where): Record<MementoId, Where> => ({
  brush: at('brush'), stone: at('stone'), seeds: at('seeds'), candlestick: at('candlestick'), glasses: at('glasses'),
  compass: at('compass'), bell: at('bell'), feather: at('feather'), boat: at('boat'), lantern: at('lantern'), acorn: at('acorn'), rope: at('rope'),
});
export const untouched: Belongings = freezeCopy({found: [], where: everyWhere(() => 'home')});

const moved = (b: Belongings, id: MementoId, to: Where): Belongings =>
  freezeCopy({found: b.found.includes(id) ? b.found : [...b.found, id], where: {...b.where, [id]: to}});

export function pickUp(b: Belongings, id: MementoId): Belongings {
  return b.where[id] === 'bag' ? b : moved(b, id, 'bag');
}

// A spot that could not be read back would damage the whole record, so the object stays in the bag.
export function setDown(b: Belongings, id: MementoId, spot: Spot): Belongings {
  const kept = readSpot(spot);
  return b.where[id] === 'bag' && kept ? moved(b, id, kept) : b;
}

export function putBack(b: Belongings, id: MementoId): Belongings {
  return b.where[id] === 'bag' ? moved(b, id, 'home') : b;
}

export const leads = (b: Belongings, id: MementoId): boolean => typeof b.where[id] === 'object';

const asId = (value: unknown) => MEMENTO_IDS.find(id => id === value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
// Longer than any surface id there is.
const MOST_SURFACE = 40;
// Far longer than a list of twelve, even a much repeated one.
const MOST_FOUND = 100;

// Only the shape: whether the surface still exists and the floor there is free is for whoever draws the object.
function readSpot(value: unknown): Spot | null {
  if (!isRecord(value)) return null;
  const {place, floor, surface, position, yaw} = value;
  if (!Array.isArray(position) || position.length !== 2 || !finite(yaw)) return null;
  const [x, y]: unknown[] = position;
  if (!finite(x) || !finite(y)) return null;
  const at = {position: [x, y] as const, yaw};
  if (place === 'yard') return {place, ...at};
  if (place === 'cabin') return floor === 0 || floor === 1 ? {place, floor, ...at} : null;
  if (place !== 'treehouse' && place !== 'ship') return null;
  return typeof surface === 'string' && surface.length > 0 && surface.length <= MOST_SURFACE ? {place, surface, ...at} : null;
}

const readWhere = (value: unknown): Where | null => value === 'home' || value === 'bag' ? value : readSpot(value);

export function readBelongings(value: unknown): Belongings | null {
  if (!isRecord(value)) return null;
  const {found, where} = value;
  if (!Array.isArray(found) || found.length > MOST_FOUND || !isRecord(where)) return null;
  const seen = new Set<MementoId>(), places = everyWhere(() => 'home');
  for (const each of found) {
    const id = asId(each);
    if (!id) return null;
    seen.add(id);
  }
  for (const [key, each] of Object.entries(where)) {
    const id = asId(key), at = readWhere(each);
    if (!id || !at) return null;
    places[id] = at;
    // Away from home means it has been picked up, whatever the list says.
    if (at !== 'home') seen.add(id);
  }
  return freezeCopy({found: [...seen], where: places});
}

/** Only what has been found, and only those away from home. */
export function writeBelongings(b: Belongings): {found: MementoId[]; where: Partial<Record<MementoId, Where>>} {
  const away = MEMENTO_IDS.filter(id => b.where[id] !== 'home');
  return {found: [...b.found], where: Object.fromEntries(away.map(id => [id, b.where[id]]))};
}
