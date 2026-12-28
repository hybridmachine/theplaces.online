// The paper tag every object wears: one atlas for all twelve, each drawn once for either side of its object, with the red
// string and the soft shadow in cells of their own, so that a tag, its string and its shadow are one draw. Only the shadow
// has any transparency.
import type * as THREE from 'three';
import {MEMENTOS} from '../../../shared/lakeside-mementos.ts';
import {MEMENTO_IDS, type MementoId} from '../../../shared/mementos.ts';

type Cell = readonly [number, number, number, number];   // u, v, width, height
const ACROSS = 4, DOWN = 7, WIDE = 256, HIGH = 160;        // cells, and the pixels in one
// The part of a cell that is used. The same is painted for this much further, so nothing of a neighbour shows from afar.
const MARGIN = .03, USED = 1 - 2 * MARGIN;
const cell = (n: number): Cell => [(n % ACROSS + MARGIN) / ACROSS, 1 - (Math.floor(n / ACROSS) + 1 - MARGIN) / DOWN, USED / ACROSS, USED / DOWN];
/** The side of its object a tag lies on, as the visitor sees it. The end with the hole is the one nearer the object. */
export type Side = typeof SIDES[number];
const SIDES = ['left', 'right'] as const;
/** The seed packet lies on the corner of its bed, where only the boards to its left hold a tag up. */
export const usualSide = (id: MementoId): Side => id === 'seeds' ? 'left' : 'right';

const place = (id: MementoId, side: Side) => MEMENTO_IDS.indexOf(id) + (side === 'left' ? MEMENTO_IDS.length : 0);
/** The part of the atlas with an object's tag on it, as [u, v, width, height]. */
export const tagCell = (id: MementoId, side = usualSide(id)): Cell => cell(place(id, side));
const STRING = 2 * MEMENTO_IDS.length, SHADOW = STRING + 1;
export const STRING_CELL = cell(STRING), SHADOW_CELL = cell(SHADOW);

/** Metres, in the shape of a cell. `hole` is how far along the tag its string goes through, and its corners are cut off to `shoulder`, by `cut` of its height. */
export const TAG = Object.freeze({length: .14, width: .14 * HIGH / WIDE, hole: .1, shoulder: .13, cut: .27});

// The lettering's share of the tag, clear of the hole, the least of its length that will do, and how far apart its lines are.
const LETTERS = {width: .76, least: .7, height: .9, left: .19, leading: .92};
// A tag is read at a slant, so its letters are drawn up to this much taller where there is room.
const TALLEST = 1.55;
const FONT = 'Georgia, \'Times New Roman\', serif';   // the page's own serif, on every system: nothing to wait for

/** The words broken into the lines that let them be largest while they still fill the width: `measure` gives a line's
 * width at a size of 1, and the size is a share of the tag's length. */
export function lettering(words: string, measure: (line: string) => number): {lines: string[]; size: number} {
  const [first, ...rest] = words.split(' ');
  const breaks = rest.reduce<string[][]>((all, word) => all.flatMap(lines => [[...lines, word], [...lines.slice(0, -1), `${lines.at(-1)} ${word}`]]), [[first]]);
  const sized = breaks.map(lines => {
    const widest = Math.max(...lines.map(measure)), size = Math.min(LETTERS.width / widest, LETTERS.height * HIGH / (lines.length * LETTERS.leading * WIDE));
    return {lines, size, fills: size * widest};
  });
  // Nothing fills the width when every line is too short for it: then the widest is best.
  const most = Math.max(...sized.map(s => s.fills)), {lines, size} = sized.filter(s => s.fills >= Math.min(LETTERS.least, most)).reduce((a, b) => b.size > a.size ? b : a);
  return {lines, size};
}

function drawTag(g: CanvasRenderingContext2D, words: string, side: Side) {
  const mirrored = side === 'left';
  g.fillStyle = '#f3e6c6'; g.fillRect(-WIDE, -HIGH, 3 * WIDE, 3 * HIGH);
  g.save();
  if (mirrored) { g.translate(WIDE, 0); g.scale(-1, 1); }
  // A darker edge, so the paper has one against a pale floor.
  const shoulder = TAG.shoulder * WIDE, cut = TAG.cut * HIGH;
  g.strokeStyle = '#a98f61'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(shoulder, 0); g.lineTo(WIDE, 0); g.lineTo(WIDE, HIGH); g.lineTo(shoulder, HIGH); g.lineTo(0, HIGH - cut); g.lineTo(0, cut); g.closePath(); g.stroke();
  // The string comes in over the end, to an eyelet of red card.
  const hole = TAG.hole * WIDE;
  g.strokeStyle = '#b3261e'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(-20, HIGH / 2); g.lineTo(hole, HIGH / 2); g.stroke();
  g.beginPath(); g.arc(hole, HIGH / 2, 9, 0, 2 * Math.PI); g.fillStyle = '#3a1a14'; g.fill(); g.stroke();
  g.restore();

  const font = (size: number) => { g.font = `700 ${size}px ${FONT}`; };
  font(100);
  const {lines, size} = lettering(words, line => g.measureText(line).width / 100), px = size * WIDE;
  font(px); g.fillStyle = '#1c130c'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const middle = LETTERS.left + LETTERS.width / 2;
  g.translate((mirrored ? 1 - middle : middle) * WIDE, HIGH / 2);
  g.scale(1, Math.min(TALLEST, LETTERS.height * HIGH / (lines.length * px * LETTERS.leading)));
  // Half the height of a letter below the middle of its line.
  lines.forEach((line, i) => g.fillText(line, 0, px * (.3 + (i - (lines.length - 1) / 2) * LETTERS.leading)));
}

function drawString(g: CanvasRenderingContext2D) {
  g.fillStyle = '#c22a20'; g.fillRect(-WIDE, -HIGH, 3 * WIDE, 3 * HIGH);
  g.strokeStyle = '#8f1a14'; g.lineWidth = 14;
  for (let x = -HIGH; x < WIDE; x += 42) { g.beginPath(); g.moveTo(x, HIGH); g.lineTo(x + HIGH, 0); g.stroke(); }
}

function drawShadow(g: CanvasRenderingContext2D) {
  g.scale(WIDE / 2, HIGH / 2); g.translate(1, 1);
  const soft = g.createRadialGradient(0, 0, 0, 0, 0, .97);
  for (const [at, alpha] of [[0, .55], [.45, .5], [.65, .32], [.85, .09], [1, 0]]) soft.addColorStop(at, `rgba(0,0,0,${alpha})`);
  g.fillStyle = soft; g.fillRect(-1, -1, 2, 2);
}

function draw(canvas: HTMLCanvasElement) {
  canvas.width = WIDE * ACROSS; canvas.height = HIGH * DOWN;
  const g = canvas.getContext('2d');
  // An object with no writing on its tag would be worse than none.
  if (!g) throw new Error('The tags cannot be drawn');
  const paint = (n: number, by: (g: CanvasRenderingContext2D) => void) => {
    g.save(); g.translate(n % ACROSS * WIDE, Math.floor(n / ACROSS) * HIGH);
    g.beginPath(); g.rect(0, 0, WIDE, HIGH); g.clip();
    g.translate(MARGIN * WIDE, MARGIN * HIGH); g.scale(USED, USED);
    by(g); g.restore();
  };
  for (const {id, tag} of MEMENTOS) for (const side of SIDES) paint(place(id, side), context => drawTag(context, tag, side));
  paint(STRING, drawString); paint(SHADOW, drawShadow);
}

// What a texture holds where there is no document to make a canvas with.
const nothing = (): ImageData => ({width: 1, height: 1, colorSpace: 'srgb', data: new Uint8ClampedArray(4)});

/** Drawn on `canvas`, or on one of its own, and throws if that can't be drawn on. Without a document it is an empty texture. */
export function tagAtlas(three: typeof THREE, canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas')): THREE.CanvasTexture {
  if (canvas) draw(canvas);
  const texture = new three.CanvasTexture(canvas ?? nothing());
  texture.name = 'memento-tags'; texture.colorSpace = three.SRGBColorSpace;
  // It is always seen at a slant, and mostly small.
  texture.anisotropy = 8;
  return texture;
}
