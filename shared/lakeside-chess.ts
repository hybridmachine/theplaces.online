// The captain's chess box, as the great cabin and the world inside it both need to know it. The cabin loads only this, never the game.
// In the box's own units one square is 1. The board's centre is the origin, y is up and light sits at +z. The hinge is z = 0.
import type {Side} from './chess/board.ts';
import {isRecord, safeInteger} from './guards.ts';

export type Span = readonly [number, number];

/** The opened box: half its width and length, its lip, its underside and the sea it floats in. Everything drawn of it is built to these. */
export const BOX = {x: 5.52, z: 4.64, lip: .07, bottom: -.74, sea: -.5, velvet: -.2,
  // Where the velvet begins and ends: across, from the board outwards, and along, from the hinge to the pillow end.
  edge: 4.29, wall: 5.46, hinge: .05, pillow: 4.22};
export const BOX_COLOURS = {mahogany: 0x8a4029, brass: 0xe8b04a, velvet: 0x988450, honey: 0xe6bf85, seaGreen: 0x5a8a8c};
/** Half a square, short of the join. */
export const TILE = .492;

// Eight slots to each leaf, so none lies across the hinge, in two staggered columns as far apart as the velvet lets a queen stand. Even two
// lost queens side by side don't touch.
const QUEENS_FOOT = .345;
const SLOT = {near: BOX.edge + QUEENS_FOOT, far: BOX.wall - QUEENS_FOOT, first: BOX.pillow - QUEENS_FOOT, last: BOX.hinge + QUEENS_FOOT};
export const slotOf = (side: Side, index: number): [number, number, number] => {
  const along = SLOT.first - (index & 7) * (SLOT.first - SLOT.last) / 7, z = index < 8 ? along : along - SLOT.first - SLOT.last;
  const x = (index + (index >> 3)) % 2 ? SLOT.far : SLOT.near;
  return [side ? -x : x, BOX.velvet, z];
};

/** A board of the box, with its grain along one axis. */
export interface Plank {x: Span; y: Span; z: Span; of: 'mahogany' | 'brass' | 'velvet'; along: 'x' | 'z'}
/** One leaf of the opened box, light's (1) or dark's (-1), without its squares. The two are a hair's breadth apart at the hinge. */
export function leafPlanks(leaf: 1 | -1): Plank[] {
  const {x, z, lip, bottom, velvet, edge, wall, hinge, pillow} = BOX, floor = velvet - .02, planks: Plank[] = [];
  const span = (side: number, a: number, b: number): Span => side > 0 ? [a, b] : [-b, -a];
  const plank = (across: Span, up: Span, [a, b]: Span, of: Plank['of'], along: Plank['along']) => { planks.push({x: across, y: up, z: span(leaf, a, b), of, along}); };
  plank([-x, x], [bottom, floor], [.008, z], 'mahogany', 'x');
  plank([-edge, edge], [floor, -.03], [.008, z - .1], 'mahogany', 'x');
  plank([-x, x], [floor, lip], [z - .1, z], 'mahogany', 'x');
  for (const side of [-1, 1]) {
    plank(span(side, wall, x), [floor, lip], [.008, z - .1], 'mahogany', 'z');
    plank(span(side, edge, wall), [floor, -.03], [pillow, z - .1], 'mahogany', 'x');
    plank(span(side, edge, wall), [floor, -.03], [.008, hinge], 'mahogany', 'x');
    plank(span(side, edge, wall), [floor, velvet], [hinge, pillow], 'velvet', 'z');
    // Brass: a hinge plate inside and out, and a cap on the outer corner in two pieces.
    plank(span(side, 4.04, 4.27), [-.03, -.012], [.02, .27], 'brass', 'x');
    plank(span(side, wall - .012, x + .012), [lip, lip + .012], [.02, .4], 'brass', 'z');
    plank(span(side, x - .34, x + .014), [bottom + .16, lip + .014], [z - .012, z + .014], 'brass', 'x');
    plank(span(side, x - .012, x + .014), [bottom + .16, lip + .014], [z - .34, z - .012], 'brass', 'x');
  }
  return planks;
}
/** The brass stars let into the rim beside each outer corner: how big, and the middle of one of the four. */
export const ROSE = {outer: .15, inner: .045, ridge: .02, at: [(BOX.edge + BOX.wall) / 2, -.03, (BOX.pillow + BOX.z - .1) / 2]} as const;
/** Round an eight-pointed star, long points and short by turns, back to where it began. */
export const roseRim = (outer: number, inner: number): [number, number][] => Array.from({length: 17}, (_, i) => {
  const a = i / 8 * Math.PI, r = i % 2 ? inner : i % 4 ? outer * .68 : outer; return [Math.sin(a) * r, Math.cos(a) * r];
});

// ——— In the great cabin ———

/**
 * Where the opened box lies on the window seat, as [station, port, height] in ship metres: the middle of the board, level with the top of
 * its squares. `scale` is metres to a square, so the board is 42 cm across. The lid swings up clear of the ledge under the windows.
 */
export const CHESS_BOX: {centre: [number, number, number]; scale: number; reach: 2.15} = {centre: [.58, -.25, -1.8108], scale: .053, reach: 2.15};
/** From the box's own units to the ship. The first rank faces the cabin, with the a file to starboard. */
export const boxToShip = ([x, y, z]: readonly [number, number, number]): [number, number, number] => {
  const {centre: [s, p, h], scale} = CHESS_BOX;
  return [s + z * scale, p + x * scale, h + y * scale];
};

// ——— The game that waits ———

export const CHESS_KEY = 'a-view:chess:celestial';
/** The version of the record under that key. chess/record.ts, which the cabin doesn't load, writes and reads it by this number. */
export const CHESS_VERSION = 1;
/** Whether what is kept under `CHESS_KEY` is a game still to be finished, in this version's record or an earlier one's. Anything missing, broken or from a later version is not. */
export function gameWaits(text: string | null | undefined) {
  if (!text) return false;
  try {
    const kept: unknown = JSON.parse(text);
    return isRecord(kept) && safeInteger(kept.version) && kept.version >= 1 && kept.version <= CHESS_VERSION && kept.waiting === true;
  } catch { return false; }
}
