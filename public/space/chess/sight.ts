// What of the chess world is in the picture, for whoever puts it into words. A thing is there if some of it is in the window, not under the card or a button,
// and neither the box nor a piece stands before it.
import type {PerspectiveCamera} from 'three';
import {BOX} from '../../../shared/lakeside-chess.ts';
import {smoothstep} from '../scene/noise.ts';
import {LANTERNS} from './lanterns.ts';
import {HEIGHTS, anchorAt, type PieceAt} from './pieces.ts';
import {RINGS} from './weather.ts';

type Three = typeof import('three');
export type Point = readonly [number, number, number];
export interface Room {left: number; top: number; right: number; bottom: number}

/** What there is to be seen, wherever the camera looks. */
export interface Scenery {
  readonly lanterns: boolean; readonly stars: boolean;
  /** How hard it rains, or 0 if none of it is drawn. */
  readonly rain: number;
  /** Which way the moon is, if it is drawn. */
  readonly moon: Point | null;
  /** How little cloud there is that way, from 0 to 1. */
  clearTowards(way: Point): number;
  /** Whether a far hill stands that way from the eye. */
  hillTowards(eye: Point, way: Point): boolean;
}
export interface Things {
  readonly pieces: readonly PieceAt[]; readonly swallow: Point | null;
  /** Some points of each sandglass, or none while they aren't there. */
  readonly glasses: readonly (readonly Point[])[];
}
export interface Window {readonly width: number; readonly height: number; /** px of the picture to one of the page. */ readonly dense: number; /** Above the room that the box has are only buttons. */ readonly within: Room; /** What else is written over. */ readonly covers: readonly Room[]}

// How high the far hills reach, how much of the sky or of the moon's place in it has to be clear, and how far off either is.
const HILLS = .17, STARRY = 1 / 3, MOONLIT = .35, FAR = 200;
// Points to look at, across the window and down it, and how many of them have to show the rain or the stars.
const ACROSS = 12, DOWN = 16, ENOUGH = 3, FAINT = .3;
// How many rings there should be in what is seen of the sea, of the larger kind that every tier has. In a drizzle over a sliver of it there may be none for a while.
const FALLING = 4;
// The glow of a lantern is still bright this high above its flame, which itself may be behind the rim.
const GLOWING = .2;
// How far out a piece reaches at its foot and above it.
const FOOT = {wide: .36, high: .16}, BODY = .22;

export function whatIsSeen(THREE: Three, camera: PerspectiveCamera, {width, height, dense, within, covers}: Window, {lanterns, rain, stars, moon, clearTowards, hillTowards}: Scenery, {pieces, swallow, glasses}: Things) {
  const v = new THREE.Vector3(), {x: ex, y: ey, z: ez} = camera.position, solid = pieces.filter(({opacity, size = 1}) => opacity > .5 && size > .5);
  /** Which part of the way from the eye to `to` lies inside these bounds of one axis. */
  const slab = (from: number, to: number, low: number, high: number): [number, number] => {
    const way = to - from; if (Math.abs(way) < 1e-9) return from > low && from < high ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const a = (low - from) / way, b = (high - from) / way; return a < b ? [a, b] : [b, a];
  };
  const inTheWay = (...spans: [number, number][]) => { const near = Math.max(0, ...spans.map(([a]) => a)), far = Math.min(.999, ...spans.map(([, b]) => b)); return near < far; };
  const isHidden = ([x, y, z]: Point) => {
    if (inTheWay(slab(ex, x, -BOX.x, BOX.x), slab(ey, y, BOX.bottom, 0), slab(ez, z, -BOX.z, BOX.z))) return true;
    const dx = x - ex, dz = z - ez, flat = dx * dx + dz * dz || 1e-9;
    return solid.some(({kind, at: [px, py, pz], lift}) => {
      const ax = ex - px, az = ez - pz, b = ax * dx + az * dz, foot = py + lift;
      const through = (wide: number, low: number, high: number) => { const inside = b * b - flat * (ax * ax + az * az - wide * wide); if (inside <= 0) return false; const root = Math.sqrt(inside); return inTheWay([(-b - root) / flat, (-b + root) / flat], slab(ey, y, low, high)); };
      return through(FOOT.wide, foot, foot + FOOT.high) || through(BODY, foot, foot + HEIGHTS[kind]);
    });
  };
  const isFree = (across: number, down: number) => across > 0 && across < width && down > within.top && down < height && !covers.some(({left, top, right, bottom}) => across > left && across < right && down > top && down < bottom);
  const isInPicture = ([x, y, z]: Point) => { v.set(x, y, z).project(camera); return v.z < 1 && isFree((v.x + 1) / 2 * width, (1 - v.y) / 2 * height); };
  const isSeen = (point: Point) => isInPicture(point) && !isHidden(point);
  /** The way through a point of the window. */
  const wayAt = (across: number, down: number) => v.set(across / width * 2 - 1, 1 - down / height * 2, .5).unproject(camera).sub(camera.position).normalize();
  /** Where the sea is seen there, as [x, z], or null in the sky or too far off for rain to show. */
  const seaAt = (across: number, down: number): [number, number] | null => { const {x, y, z} = wayAt(across, down), far = (BOX.sea - ey) / y; return y < 0 && far < RINGS.far ? [ex + x * far, ez + z * far] : null; };
  const far = ([x, y, z]: Point): Point => [ex + x * FAR, ey + y * FAR, ez + z * FAR];

  // The part of the window that one point stands for, in pixels of the picture.
  const patch = width / ACROSS * (height - within.top) / DOWN * dense * dense;
  let ringed = 0, falling = 0, open = 0, starry = 0;
  if (rain || stars) for (let i = 0; i < ACROSS; i++) for (let j = 0; j < DOWN; j++) {
    const across = (i + .5) / ACROSS * width, down = within.top + (j + .5) / DOWN * (height - within.top); if (!isFree(across, down)) continue;
    if (rain) {
      // How much sea one pixel holds, as the shader reckons it: what is finer than that it leaves out.
      const at = seaAt(across, down), beside = at && seaAt(across + 1 / dense, down), below = at && seaAt(across, down + 1 / dense);
      if (at && beside && below) {
        const [ax, az] = [beside[0] - at[0], beside[1] - at[1]], [bx, bz] = [below[0] - at[0], below[1] - at[1]], fine = Math.hypot(Math.abs(ax) + Math.abs(bx), Math.abs(az) + Math.abs(bz));
        if (1 - smoothstep(RINGS.fades, RINGS.gone, fine) > FAINT && !isHidden([at[0], BOX.sea, at[1]])) { ringed++; falling += Math.abs(ax * bz - az * bx) * patch * RINGS.cells ** 2 * rain * RINGS.share; }
      }
    }
    if (stars) { const {x, y, z} = wayAt(across, down), way: Point = [x, y, z]; if (y > HILLS && !isHidden(far(way))) { open++; starry += clearTowards(way); } }
  }
  const kings = pieces.filter(({anchor = 0}) => anchor > 0);
  return {
    lanterns: lanterns && LANTERNS.some(([x, y, z]) => isSeen([x, y + GLOWING, z])),
    rain: ringed >= ENOUGH && falling >= FALLING, stars: starry >= ENOUGH && starry > open * STARRY,
    moon: moon !== null && isSeen(far(moon)) && clearTowards(moon) > MOONLIT && !(moon[1] < HILLS && hillTowards([ex, ey, ez], moon)),
    swallow: swallow !== null && [0, .12].some(up => isSeen([swallow[0], swallow[1] + up, swallow[2]])),
    // They are spoken of as a pair.
    glasses: glasses.length > 0 && glasses.every(points => points.some(isSeen)),
    anchors: kings.length > 0 && kings.every(king => king.anchor === 1 && anchorAt(king).some(isSeen))
  };
}
