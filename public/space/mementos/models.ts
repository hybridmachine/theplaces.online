// The twelve objects a visitor can carry, each with its paper tag, made in code. Everything is pure geometry with plain
// surface colours (linear, no light in them): each place lights it in its own way.
//
// `body` is opaque: closed solids, seen from the front only. `paper` is one draw from the atlas in tags.ts, in the order
// it must be painted: the shadow, the string, the tag. Its material needs `map` (the atlas), `transparent: true`,
// `depthWrite: false`, `side: DoubleSide` (the string is a ribbon) and `polygonOffset` with factor and units of -1. It is
// then drawn after the opaque things, hides none of them, and doesn't flicker against the floor. The shadow is black, so
// light leaves it alone.
import type * as THREE from 'three';
import type {MementoId, Spot} from '../../../shared/mementos.ts';
import {V, basis, toThree} from '../geometry.ts';
import {lin} from '../scene/noise.ts';
import {SHADOW_CELL, STRING_CELL, TAG, tagCell, usualSide, type Side} from './tags.ts';

/** In the space of the place it lies in, with position, normal, color and uv. A body's uv is metres.
 * `metal` is true of the brass and copper ones, whose bodies shine. */
export interface Baked {body: THREE.BufferGeometry; paper: THREE.BufferGeometry; metal: boolean}
const METAL: readonly MementoId[] = ['candlestick', 'compass', 'bell', 'lantern'];

// ── solids ──
// Models are built in metres as the visitor sees them: x to the right, y away, z up from the floor.
type Point = readonly number[];
type Colour = readonly number[];
interface Solid {points: Point[]; faces: {at: readonly [number, number, number]; colour: Colour}[]; crease: number}
interface Model {
  solids: readonly Solid[];
  /** Its longest side in metres, whatever its parts add up to. */
  size: number;
  /** Radians anticlockwise it is turned from how it was built. */
  turn?: number;
  /** Its tag on either side of it. */
  left: Tag;
  right: Tag;
}
/** On the object as it lies, turned and on the floor: where the string is tied to its surface, then the middle of the tag, and
 * the radians anticlockwise it lies from straight. */
interface Tag {tie: Point; at: readonly [number, number, number]}
const TAU = 2 * Math.PI;
const paint = (hex: number): Colour => lin([hex >> 16, hex >> 8 & 255, hex & 255]);
const times = <T>(n: number, make: (i: number) => T): T[] => Array.from({length: n}, (_, i) => make(i));

// A closed solid through a list of outlines with as many points each, in order. The first and last are filled in, or
// joined to each other for a `loop`. Points that coincide become one, so an outline may shrink to a point. Edges sharper
// than `crease` stay sharp. `colour` can be told by the outline and the side.
function loft(outlines: readonly (readonly Point[])[], colour: Colour | ((outline: number, side: number) => Colour), {loop = false, crease = 50} = {}): Solid {
  const n = outlines[0].length, known = new Map<string, number>(), points: Point[] = [];
  const ids = outlines.map(outline => outline.map(p => {
    const key = p.map(v => Math.round(v * 1e6)).join(), id = known.get(key) ?? points.push(p) - 1;
    known.set(key, id);
    return id;
  }));
  const faces: Solid['faces'] = [], of = typeof colour === 'function' ? colour : () => colour;
  const face = (a: number, b: number, c: number, tint: Colour) => { if (a !== b && b !== c && c !== a) faces.push({at: [a, b, c], colour: tint}); };
  for (let i = 0; i < outlines.length - (loop ? 0 : 1); i++) for (let s = 0; s < n; s++) {
    const a = ids[i], b = ids[(i + 1) % ids.length], t = (s + 1) % n, tint = of(i, s);
    face(a[s], a[t], b[t], tint); face(a[s], b[t], b[s], tint);
  }
  if (!loop) for (let s = 1; s < n - 1; s++) {
    const first = ids[0], last = ids[ids.length - 1];
    face(first[0], first[s + 1], first[s], of(0, s)); face(last[0], last[s], last[s + 1], of(outlines.length - 2, s));
  }
  return {points, faces, crease};
}
const moved = (solid: Solid, to: (p: Point) => Point): Solid => ({...solid, points: solid.points.map(to)});
const shifted = (solid: Solid, by: Point) => moved(solid, p => V.add(p, by));

const circle = (radius: number, z: number, n: number): Point[] => times(n, i => [radius * Math.cos(i / n * TAU), radius * Math.sin(i / n * TAU), z]);
/** Turned on a lathe about the z axis, from a profile of [height, radius]. */
const turned = (profile: readonly (readonly [number, number])[], colour: Parameters<typeof loft>[1], n = 14, crease = 50) =>
  loft(profile.map(([z, r]) => circle(r, z, n)), colour, {crease});
/** A flat shape between two heights. */
const slab = (shape: readonly (readonly [number, number])[], z0: number, z1: number, colour: Colour) =>
  loft([z0, z1].map(z => shape.map(([x, y]) => [x, y, z])), colour);
const block = ([x0, x1]: Point, [y0, y1]: Point, [z0, z1]: Point, colour: Colour) => slab([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, colour);
/** A round bar along points of [x, y, z, radius]. */
function bar(path: readonly Point[], colour: Parameters<typeof loft>[1], n = 6): Solid {
  let across: number[] | null = null;
  return loft(path.map((p, k) => {
    const along = V.norm(V.sub(path[Math.min(path.length - 1, k + 1)].slice(0, 3), path[Math.max(0, k - 1)].slice(0, 3)));
    // Carry the outline along the curve so the bar doesn't twist where it bends.
    const u: number[] = across ? V.norm(V.sub(across, V.scale(along, V.dot(across, along)))) : basis(along)[0], w = V.cross(along, u);
    across = u;
    return times(n, s => V.add(V.add(p.slice(0, 3), u, p[3] * Math.cos(s / n * TAU)), w, p[3] * Math.sin(s / n * TAU)));
  }), colour, {crease: n < 8 ? 65 : 50});
}
/** A ring standing upright, facing the visitor. */
const ring = (radius: number, thick: number, colour: Colour, n = 14, sides = 5) => loft(times(n, i => {
  const c = Math.cos(i / n * TAU), s = Math.sin(i / n * TAU);
  return times(sides, k => { const a = k / sides * TAU, r = radius + thick * Math.cos(a); return [r * c, thick * Math.sin(a), r * s]; });
}), colour, {loop: true, crease: 80});

const BRASS = paint(0xd6a136), INK = paint(0x1d1916), RED = paint(0xb8322a);

// ── the twelve ──
function brush(): Model {
  // Outlines along it, of [x, half its breadth, half its thickness], all resting on the floor.
  const along = (parts: readonly Point[], colour: Parameters<typeof loft>[1], n: number) =>
    loft(parts.map(([x, b, t]) => times(n, i => [x, b * Math.cos(i / n * TAU), t + t * Math.sin(i / n * TAU)])), colour);
  const lacquer = paint(0x9c2f22), bare = paint(0xe0b878), steel = paint(0xc4cbd0), dark = paint(0x7d858c), hog = paint(0xe2c68f), blue = paint(0x2458a6);
  return {
    size: .26, turn: .5, right: {tie: [-.0071, -.0175, .0115], at: [.085, -.075, -.06]}, left: {tie: [-.0113, -.0194, .0111], at: [-.078, -.119, .1]},
    solids: [
      along([[-.13, .003, .003], [-.126, .0052, .005], [-.09, .0062, .006], [-.04, .0095, .0095], [-.012, .0118, .0115], [.006, .0112, .0108], [.022, .0098, .009]], i => i < 1 ? bare : lacquer, 8),
      along([[.012, .0118, .0108], [.03, .0128, .0104], [.033, .0142, .0112], [.037, .0142, .0112], [.04, .0135, .01], [.058, .0168, .0085]], i => i === 2 || i === 3 ? dark : steel, 10),
      along([[.054, .0155, .0075], [.07, .0205, .009], [.09, .0218, .0085], [.1, .0212, .0075], [.115, .0175, .0055], [.126, .009, .003], [.13, .002, .001]],
        (i, s) => i > 2 || (i === 2 && s % 3 === 0) ? blue : hog, 12),
    ],
  };
}

function stone(): Model {
  const grey = paint(0x8a9fae), quartz = paint(0xf0ece0), n = 16;
  // Outlines along it. The white vein runs slantwise round it.
  const ends = [-1, -.97, -.86, -.66, -.42, -.14, .02, .12, .36, .6, .82, .96, 1];
  return {
    size: .18, turn: -.25, right: {tie: [.0202, -.0641, .0383], at: [.1, -.105, -.12]}, left: {tie: [-.0137, -.0603, .0376], at: [-.1, -.108, .12]},
    solids: [loft(ends.map(u => {
      const r = Math.max(0, 1 - Math.abs(u) ** 2.4) ** (1 / 2.4);
      return times(n, i => {
        const y = r * Math.cos(i / n * TAU), z = r * Math.sin(i / n * TAU);
        return [.088 * u + .022 * y * (1 - u * u), .062 * y * (1 + .1 * u), .031 + .031 * z * (1 - .12 * u)];
      });
    }), i => i === 6 ? quartz : grey, {crease: 60})],
  };
}

function seeds(): Model {
  const paper = paint(0xf2e4bd), green = paint(0x2f6b41), leaf = paint(0x4c9a3f), orange = paint(0xe8741c), dark = paint(0xb9500f), x = .047, y = .07;
  const oblong = (dx: number, z: number): Point[] => [[-x + dx, -y + dx, z], [x - dx, -y + dx, z], [x - dx, y - dx, z], [-x + dx, y - dx, z]];
  const top = .0085, leafAt = (tip: readonly [number, number], wide: number) => slab([[-.003, .012], [tip[0] - wide, tip[1] * .62], [tip[0], tip[1]], [tip[0] + wide, tip[1] * .62], [.003, .012]], top - .001, top + .0012, leaf);
  return {
    size: .14, turn: .1, right: {tie: [.046, -.0451, .0088], at: [.135, -.048, -.05]}, left: {tie: [-.0359, -.0559, .0088], at: [-.135, -.048, .05]},
    solids: [
      loft([oblong(.001, 0), oblong(0, .003), oblong(.006, top)], paper),
      block([-.041, .041], [.041, .0635], [top - .002, top + .0008], green),
      block([-.03, .03], [.049, .0555], [top, top + .0014], paper),
      slab([[0, -.058], [.006, -.035], [.0135, .002], [.012, .012], [0, .016], [-.012, .012], [-.0135, .002], [-.006, -.035]], top - .001, top + .0016, orange),
      ...[[-.004, -.004], [.003, -.02], [-.002, -.034]].map(([a, b]) => block([a - .005, a + .005], [b, b + .002], [top, top + .002], dark)),
      leafAt([-.022, .036], .005), leafAt([0, .039], .005), leafAt([.022, .036], .005),
    ],
  };
}

function candlestick(): Model {
  const wax = paint(0xf6eed6), old = paint(0x9a6c1e);
  return {
    size: .24, right: {tie: [.077, -.002, .01], at: [.135, -.085, -.08]}, left: {tie: [.077, -.002, .01], at: [-.04, -.12, .06]},
    solids: [
      turned([[0, 0], [0, .052], [.005, .058], [.02, .066], [.022, .063], [.009, .05], [.008, .021], [.022, .015], [.036, .02], [.05, .0105], [.092, .0085], [.102, .0165], [.114, .0095], [.134, .011],
        [.139, .029], [.143, .029], [.143, .0155], [.166, .0165], [.168, 0]], i => i === 5 ? old : BRASS, 14),
      turned([[.16, 0], [.16, .0115], [.222, .0115], [.227, .009], [.225, 0]], wax, 10),
      bar([[0, 0, .222, .0018], [.001, 0, .233, .0018], [.004, 0, .24, .0014]], INK, 5),
      shifted(ring(.017, .0036, BRASS, 12), [.077, 0, .021]),
    ],
  };
}

function glasses(): Model {
  // Drawn flat, u across, v up the lenses and w behind them, then leant back on the folded arms.
  const lean = .55, c = Math.cos(lean), s = Math.sin(lean), stood = (solid: Solid) => moved(solid, ([u, w, v]) => [u, v * s + w * c, v * c - w * s]);
  const frame = paint(0x4a2113), lens = paint(0xc9dbe0), apart = .0365, r = .0285;
  const arm = (side: number, w: number) => bar([[.074 * side, .002, .021, .003], [.071 * side, w, .0215, .003], [0, w + .001, .0225, .0028], [-.04 * side, w + .002, .021, .003], [-.058 * side, w + .002, .008, .0036], [-.064 * side, w + .002, -.008, .003]], frame, 6);
  return {
    size: .15, turn: .2, right: {tie: [-.0005, -.0048, .038], at: [.09, -.085, -.1]}, left: {tie: [-.0005, -.0048, .038], at: [-.09, -.092, .1]},
    solids: [
      ...[-1, 1].flatMap(side => [
        shifted(ring(r, .0032, frame, 18, 6), [apart * side, 0, 0]),
        shifted(moved(turned([[-.0008, 0], [-.0008, r - .001], [.0008, r - .001], [.0008, 0]], lens, 14), ([x, y, z]) => [x, z, y]), [apart * side, 0, 0]),
        block(side < 0 ? [-.0765, -.064] : [.064, .0765], [-.003, .004], [.0165, .0255], frame),
        arm(side, side < 0 ? .015 : .023),
      ]).map(stood),
      stood(bar([[-.0095, 0, .008, .003], [-.005, 0, .013, .003], [.005, 0, .013, .003], [.0095, 0, .008, .003]], frame, 6)),
    ],
  };
}

function compass(): Model {
  const dial = paint(0xf7f0da), blue = paint(0x27466f), worn = paint(0xa8741f), r = .043, face = .0125, open = 1.8, c = Math.cos(open), s = Math.sin(open);
  const about = (solid: Solid, a: number) => moved(solid, ([x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]);
  const mark = (i: number) => about(block(i % 2 ? [-.0008, .0008] : [-.0018, .0018], [i % 2 ? .028 : .0225, .0325], [face - .001, face + .0006], INK), i * TAU / 8);
  const half = (way: number, colour: Colour) => about(slab([[-.0055, 0], [.0055, 0], [0, .027 * way]], face + .001, face + .003, colour), .5);
  return {
    size: .11, right: {tie: [.0059, -.0525, .0043], at: [.095, -.09, -.1]}, left: {tie: [-.0059, -.0525, .0043], at: [-.095, -.09, .1]},
    solids: [
      turned([[0, 0], [0, .037], [.004, r], [.013, r], [.016, .0405], [.016, .0365], [face, .0355], [face, 0]], i => i === 6 ? dial : BRASS, 22),
      // The lid is made lying shut, then swung back about the hinge on the far side.
      moved(turned([[.0025, 0], [.0025, .0345], [0, .0365], [0, r], [.004, r], [.007, .035], [.008, 0]], i => i < 2 ? worn : BRASS, 22), ([x, y, z]) => [x, r + (y - r) * c + z * s, .016 - (y - r) * s + z * c]),
      ...times(8, mark), half(1, RED), half(-1, blue),
      turned([[face, .004], [.0165, .003], [.0165, 0]], BRASS, 6),
      bar([[0, -.041, .007, .005], [0, -.049, .007, .005]], BRASS, 6),
      shifted(moved(ring(.0075, .002, BRASS, 10), ([x, y, z]) => [x, z, y]), [0, -.0545, .006]),
    ],
  };
}

function bell(): Model {
  const wood = paint(0x4a2414), shade = paint(0xa87420);
  return {
    size: .15, right: {tie: [.0027, -.0116, .0937], at: [.09, -.09, -.1]}, left: {tie: [-.0028, -.0116, .0942], at: [-.09, -.09, .1]},
    solids: [
      turned([[0, 0], [0, .041], [.004, .044], [.01, .042], [.013, .0385], [.028, .031], [.046, .0265], [.06, .022], [.069, .013], [.074, .009], [.082, .0095], [.084, .0065], [.086, 0]], i => i === 3 ? shade : BRASS, 18),
      turned([[.08, 0], [.08, .0065], [.09, .0085], [.094, .012], [.099, .0085], [.118, .0135], [.134, .0145], [.145, .0105], [.15, 0]], wood, 12),
    ],
  };
}

function feather(): Model {
  const pale = paint(0xf0ead9), bar1 = paint(0x55697d), tip = paint(0x2f3f52), quill = paint(0xf6efdb);
  // The shaft bends a little across the floor and off it.
  const shaft = (t: number): number[] => [-.14 + .28 * t, .026 * (1 - (2 * t - 1) ** 2), .003 + .02 * t * t];
  // How far along, and how broad each side is there. Where the vane has parted it narrows sharply.
  const vane: readonly Point[] = [[.2, .004, .003], [.25, .017, .013], [.34, .026, .017], [.45, .0305, .019], [.47, .021, .019], [.5, .0315, .02], [.58, .032, .0205], [.66, .031, .0205], [.68, .031, .011], [.71, .0295, .0195],
    [.78, .0265, .018], [.86, .021, .0145], [.93, .0135, .0095], [.98, .006, .0045], [1, .001, .001]];
  return {
    size: .28, turn: .38, right: {tie: [-.0846, -.0513, .0061], at: [.02, -.095, -.05]}, left: {tie: [-.0468, -.028, .007], at: [-.082, -.12, .06]},
    solids: [
      loft(vane.map(([t, up, down]) => {
        const [x, y, z] = shaft(t), sweep = .45;
        return [[x + up * sweep, y + up, z - .002], [x, y, z + .001], [x + down * sweep, y - down, z - .002], [x, y, z - .0014]];
      }), i => i > 10 ? tip : i === 9 || i === 7 || i === 6 || i === 3 || i === 2 ? bar1 : pale, {crease: 60}),
      bar([0, .04, .2, .4, .6, .8, .95].map((t, i) => [...V.add(shaft(t), [0, 0, .0008]), [.0014, .0032, .003, .0024, .0019, .0014, .0006][i]]), quill, 5),
    ],
  };
}

function boat(): Model {
  const hull = paint(0xb5332a), stripe = paint(0xf4ecd6), deck = paint(0xcf9f5e), spar = paint(0xa8743c), sail = paint(0xf7efdb), navy = paint(0x28466b);
  // It leans on its round bottom, away from the visitor, so the sails take the light.
  const heel = .24;
  // Stations from stern to stem, of [x, half breadth, keel, deck].
  const stations = [[-.11, .025, .01, .05], [-.07, .034, .002, .047], [-.01, .0385, 0, .045], [.045, .032, 0, .048], [.085, .018, .006, .054], [.12, .001, .02, .062]];
  const cloth = (corners: readonly [number, number][], belly: number, colour = sail) => {
    // A sail is two skins a little apart, blown out to one side at its middle.
    const [a, b, c] = corners, mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
    const skin = (y: number) => corners.map(([x, z]) => [x, y, z]);
    return loft([[0, 1, 2].map(() => [mid[0], belly - .001, mid[1]]), skin(-.001), skin(.001), [0, 1, 2].map(() => [mid[0], belly + .001, mid[1]])], colour);
  };
  return {
    size: .24, turn: .3, right: {tie: [.0069, -.0419, .0503], at: [.095, -.09, -.08]}, left: {tie: [.0035, -.0434, .0505], at: [-.085, -.122, .08]},
    solids: [
      loft(stations.map(([x, b, k, d]) => [[x, b, d], [x, b * .97, d - .012], [x, b * .72, k + (d - k) * .25], [x, 0, k], [x, -b * .72, k + (d - k) * .25], [x, -b * .97, d - .012], [x, -b, d]]),
        (_, side) => side === 6 ? deck : side === 0 || side === 5 ? stripe : hull, {crease: 40}),
      bar([[.022, 0, .04, .0036], [.022, 0, .225, .0024]], spar, 6),
      bar([[.02, 0, .072, .0026], [-.1, .0, .076, .0022]], spar, 5),
      cloth([[.016, .08], [.016, .212], [-.098, .082]], -.01),
      cloth([[.112, .068], [.03, .19], [.032, .076]], -.008),
      cloth([[.022, .222], [.022, .206], [-.014, .214]], -.0015, navy),
    ].map(solid => moved(solid, ([x, y, z]) => [x, y * Math.cos(heel) + z * Math.sin(heel), z * Math.cos(heel) - y * Math.sin(heel)])),
  };
}

function lantern(): Model {
  const copper = paint(0xc8693a), dark = paint(0x7f3b20), green = paint(0x6aa593), wax = paint(0xf6eed6);
  const square = (half: number, z: number): Point[] => [[-half, -half, z], [half, -half, z], [half, half, z], [-half, half, z]];
  const tiers = (list: readonly (readonly [number, number])[], colour: Parameters<typeof loft>[1]) => loft(list.map(([z, half]) => square(half, z)), colour, {crease: 20});
  return {
    size: .2, turn: .42, right: {tie: [-.02, -.056, .05], at: [.07, -.115, -.08]}, left: {tie: [-.02, -.056, .05], at: [-.09, -.118, .08]},
    solids: [
      tiers([[0, .05], [.01, .05], [.016, .043]], i => i ? copper : dark),
      ...[-1, 1].flatMap(a => [-1, 1].map(b => block([a * .038 - .0045, a * .038 + .0045], [b * .038 - .0045, b * .038 + .0045], [.013, .112], copper))),
      tiers([[.108, .044], [.112, .056], [.118, .056], [.146, .02], [.146, .024], [.153, .024], [.162, .008]], i => i === 1 || i === 4 ? green : copper),
      turned([[.012, 0], [.012, .015], [.062, .015], [.066, .012], [.064, 0]], wax, 10),
      bar([[0, 0, .062, .0018], [.002, 0, .076, .0014]], INK, 5),
      shifted(ring(.0175, .003, copper, 14), [0, 0, .1795]),
    ],
  };
}

function acorn(): Model {
  // The oak's own acorn, as on its newels: a brass collar, a walnut cup and an oak nut. Turned upright, then laid down.
  const nut = paint(0xc98a3c), point = paint(0x6b4120), cup = paint(0x6a4425), carved = paint(0x452a16), n = 16;
  const lay = (solid: Solid) => moved(solid, ([x, y, z]) => [z * .985 + x * .17, y, x * .985 - z * .17]);
  // The cup is carved in scales: every other corner stands out, and the next row fills the gaps.
  const scales = [[-.006, .012], [-.002, .029], [.008, .04], [.019, .0465], [.031, .048], [.04, .0455]].map(([z, r], i) => times(n, k => {
    const out = r * ((k + i) % 2 ? .955 : 1.03), a = k / n * TAU;
    return [out * Math.cos(a), out * Math.sin(a), z];
  }));
  return {
    size: .14, turn: .1, right: {tie: [-.06, -.0089, .0564], at: [.045, -.105, -.08]}, left: {tie: [-.06, -.0089, .0564], at: [-.13, -.088, .08]},
    solids: [
      lay(turned([[.03, 0], [.03, .039], [.045, .0405], [.065, .039], [.083, .0325], [.096, .0215], [.103, .0105], [.107, .005], [.113, 0]], i => i > 5 ? point : nut, 14)),
      lay(loft(scales, (i, s) => (s + i) % 2 ? cup : carved, {crease: 10})),
      lay(turned([[.0385, 0], [.0385, .0462], [.044, .0462], [.044, 0]], BRASS, 16)),
      lay(bar([[0, 0, -.002, .0062], [.002, 0, -.014, .0048], [.007, 0, -.026, .0058]], cup, 6)),
    ],
  };
}

function rope(): Model {
  const light = paint(0xf0e3c4), dark = paint(0xdcc59b), navy = paint(0x233f66), thick = .0112;
  // An overhand knot, loosely tied: one strand in from the left, round the loop, and out to the right, the two twisted
  // about each other three times below the loop.
  const twisted = (from: number) => times(11, i => { const a = from + i * .3 * Math.PI; return [-.03 + .006 * i, thick * 1.05 * Math.cos(a), thick * (2.05 + 1.05 * Math.sin(a))]; });
  const loop = times(13, i => { const a = -.75 + i / 12 * (Math.PI + 1.5), lift = Math.abs(i - 6) / 6; return [.042 * Math.cos(a), .043 + .038 * Math.sin(a), thick * (1 + lift ** 3 * .9)]; });
  const end = [[.043, -.015, 1.7], [.054, -.019, 1.2], [.066, -.024, 1]];
  const path = [...end.map(([x, y, k]) => [-x, y, thick * k]).reverse(), ...twisted(Math.PI), ...loop, ...twisted(0), ...end.map(([x, y, k]) => [x, y, thick * k])], last = path.length - 1;
  // Four strands laid round each other: outlines with four grooves, each turned a little from the one before.
  let across = basis(V.norm(V.sub(path[1], path[0])))[0];
  const laid = loft(path.map((p, k) => {
    const along = V.norm(V.sub(path[Math.min(last, k + 1)], path[Math.max(0, k - 1)]));
    across = V.norm(V.sub(across, V.scale(along, V.dot(across, along))));
    const beside = V.cross(along, across);
    return times(8, s => { const a = s / 8 * TAU + k * .62, r = thick * (s % 2 ? .8 : 1.06); return V.add(V.add(p, across, r * Math.cos(a)), beside, r * Math.sin(a)); });
  }), (_, s) => s % 4 < 2 ? light : dark, {crease: 60});
  const tip = (p: Point, q: Point) => {
    const out = V.norm(V.sub(p, q)), at = (d: number, r: number) => [...V.add(p, out, d), r];
    return [bar([at(-.007, thick * 1.12), at(.004, thick * 1.12)], navy, 8), bar([at(.003, .0095), at(.016, .0135)], light, 7)];
  };
  return {size: .16, right: {tie: [-.06, -.0578, .0138], at: [.035, -.105, -.06]}, left: {tie: [.06, -.0578, .0138], at: [-.035, -.105, .06]}, solids: [laid, ...tip(path[0], path[1]), ...tip(path[last], path[last - 1])]};
}

const MODELS: Record<MementoId, () => Model> = {brush, stone, seeds, candlestick, glasses, compass, bell, feather, boat, lantern, acorn, rope};

// ── from a model to what is drawn ──
interface Drawn {position: number[]; normal: number[]; color: number[]; uv: number[]; index: number[]}
const drawn = (): Drawn => ({position: [], normal: [], color: [], uv: [], index: []});

// Adds a solid with its faces outward, smooth but for its sharp edges.
function addSolid(to: Drawn, {points, faces, crease}: Solid) {
  const volume = faces.reduce((sum, {at: [a, b, c]}) => sum + V.dot(points[a], V.cross(points[b], points[c])), 0);
  const all = faces.map(({at: [a, b, c], colour}) => {
    const at = volume < 0 ? [a, c, b] : [a, b, c], area = V.cross(V.sub(points[at[1]], points[at[0]]), V.sub(points[at[2]], points[at[0]]));
    return {at, colour, area, facing: V.norm(area)};
  });
  const around = points.map((): typeof all => []), least = Math.cos(crease * Math.PI / 180), known = new Map<string, number>();
  for (const f of all) for (const id of f.at) around[id].push(f);
  for (const f of all) for (const id of f.at) {
    const normal = V.norm(around[id].filter(g => V.dot(f.facing, g.facing) >= least).reduce((sum, g) => V.add(sum, g.area), [0, 0, 0]));
    const key = [id, ...normal.map(v => v.toFixed(3)), ...f.colour].join(), p = points[id];
    const vertex = known.get(key) ?? to.position.length / 3;
    if (!known.has(key)) {
      known.set(key, vertex);
      to.position.push(...toThree(p)); to.normal.push(...toThree(normal)); to.color.push(...f.colour); to.uv.push(p[0], p[1] + p[2]);
    }
    to.index.push(vertex);
  }
}

// A strip of the atlas: pairs of points from left to right, each lower then upper, with where they are in the cell.
function addPaper(to: Drawn, [u, v, du, dv]: readonly number[], pairs: readonly {at: readonly [Point, Point]; along: number; rise: readonly [number, number]}[]) {
  const first = to.position.length / 3;
  for (const {at, along, rise} of pairs) for (const k of [0, 1]) {
    to.position.push(...toThree(at[k])); to.normal.push(0, 1, 0); to.color.push(1, 1, 1); to.uv.push(u + du * along, v + dv * rise[k]);
  }
  for (let i = 0; i < pairs.length - 1; i++) { const a = first + 2 * i; to.index.push(a, a + 2, a + 3, a, a + 3, a + 1); }
}

// The shadow is one square, and the first thing in the paper.
const SHADOW_INDICES = 6;
// Metres above the floor: the shadow, the string where it lies, and the tag, whose far end curls up a little more.
const LIFT = {shadow: .002, string: .003, tag: .004, curl: .007};
const RIBBON = .0019;   // half the string's width
// The string is a ribbon turned toward someone standing where the tag is read from.
const READER = V.norm([0, -.4, .9]);

function addTag(to: Drawn, id: MementoId, side: Side, {tie, at: [x, y, turn]}: Tag) {
  const c = Math.cos(turn), s = Math.sin(turn), {length, width, shoulder, cut} = TAG, mirrored = side === 'left';
  // `along` is from the end with the hole.
  const on = (along: number, rise: number, z: number) => { const a = (along - .5) * length * (mirrored ? -1 : 1), b = (rise - .5) * width; return [x + a * c - b * s, y + a * s + b * c, z]; };
  const across = (along: number, inset: number, z: number) => ({at: [on(along, inset, z), on(along, 1 - inset, z)] as const, along: mirrored ? 1 - along : along, rise: [inset, 1 - inset] as const});
  // From the knot down to the floor, with some slack, and to the tag's end.
  const end = on(0, .5, LIFT.tag), slack = V.sub(end, tie), aside = [-slack[1], slack[0]], sag = (k: number, bend: number, z: number) => [tie[0] + slack[0] * k + aside[0] * bend, tie[1] + slack[1] * k + aside[1] * bend, z];
  const line = [tie, sag(.4, .16, LIFT.string + (tie[2] - LIFT.string) * .22), sag(.75, .1, LIFT.string), end];
  addPaper(to, STRING_CELL, line.map((p, i) => {
    const along = V.norm(V.sub(line[Math.min(3, i + 1)], line[Math.max(0, i - 1)])), side = V.norm(V.cross(READER, along));
    return {at: [V.add(p, side, -RIBBON), V.add(p, side, RIBBON)], along: i / 3, rise: [.4, .6]};
  }));
  const strip = [across(0, cut, LIFT.tag), across(shoulder, 0, LIFT.tag), across(1, 0, LIFT.tag + LIFT.curl)];
  addPaper(to, tagCell(id, side), mirrored ? strip.reverse() : strip);
}

function build(id: MementoId): {body: Drawn; left: Drawn; right: Drawn} {
  const {solids, size, turn = 0, ...tags} = MODELS[id](), points = solids.flatMap(solid => solid.points);
  const span = (k: number, of = points) => { const all = of.map(p => p[k]); return [Math.min(...all), Math.max(...all)]; };
  const [across, away, up] = [0, 1, 2].map(k => span(k));
  const scale = size / Math.max(...[across, away, up].map(([from, to]) => to - from)), c = Math.cos(turn), s = Math.sin(turn);
  // Its middle over the spot, its lowest point on the floor.
  const put = ([x, y, z]: Point) => {
    const a = (x - (across[0] + across[1]) / 2) * scale, b = (y - (away[0] + away[1]) / 2) * scale;
    return [a * c - b * s, a * s + b * c, (z - up[0]) * scale];
  };
  const body = drawn();
  for (const solid of solids) addSolid(body, moved(solid, put));
  // The shadow spreads a little past whatever is near the floor.
  const near = points.filter(p => (p[2] - up[0]) * scale < .05), [x0, x1] = span(0, near), [y0, y1] = span(1, near);
  const wide = (x1 - x0) * .22 + .008, deep = (y1 - y0) * .22 + .008;
  const shade = (x: number, y: number) => { const [a, b] = put([x, y, 0]); return [a, b, LIFT.shadow]; };
  const paper = (side: Side) => {
    const to = drawn();
    addPaper(to, SHADOW_CELL, [x0 - wide, x1 + wide].map((x, i) => ({at: [shade(x, y0 - deep), shade(x, y1 + deep)] as const, along: i, rise: [0, 1] as const})));
    addTag(to, id, side, tags[side]);
    return to;
  };
  return {body, left: paper('left'), right: paper('right')};
}

const built = new Map<MementoId, ReturnType<typeof build>>();
function modelOf(id: MementoId) {
  const model = built.get(id) ?? build(id);
  built.set(id, model);
  return model;
}

/** Whether its model has been made. That takes a few milliseconds and is done once; to lay it somewhere then takes a tenth of one. */
export const isShaped = (id: MementoId) => built.has(id);
export function shapeMemento(id: MementoId) { modelOf(id); }

/** How far the tag and its string reach from the spot when they lie on that side: metres to that side, and toward the visitor. */
export function tagReach(id: MementoId, side = usualSide(id)): {aside: number; near: number} {
  const way = side === 'right' ? 1 : -1, reach = {aside: 0, near: 0}, {position} = modelOf(id)[side];
  // The shadow's four points come first.
  for (let i = 4 * 3; i < position.length; i += 3) {
    reach.aside = Math.max(reach.aside, position[i] * way);
    reach.near = Math.max(reach.near, position[i + 2]);
  }
  return reach;
}

/** Raises an object off its floor by this much more, leaving its shadow out. */
export function liftMemento({body, paper}: Baked, by: number) {
  paper.setDrawRange(SHADOW_INDICES, Infinity);
  for (const part of [body, paper]) part.translate(0, by, 0);
}

/** The object as it lies at `spot`: `height` metres up on whatever is there, whose `normal` is [x, y, up]. It is turned about that
 * normal. `side` is where its tag lies, for a spot with something in the way on its usual side. */
export function bakeMemento(three: typeof THREE, id: MementoId, spot: Spot, height: number, normal: readonly number[], side = usualSide(id)): Baked {
  const model = modelOf(id);
  const up = new three.Vector3(...toThree([0, 0, 1])), lean = new three.Quaternion().setFromUnitVectors(up, new three.Vector3(...toThree(normal)));
  const turn = lean.multiply(new three.Quaternion().setFromAxisAngle(up, -spot.yaw));
  const place = new three.Matrix4().makeRotationFromQuaternion(turn).setPosition(...toThree([...spot.position, height]));
  const bake = ({position, normal: normals, color, uv, index}: Drawn) => {
    const g = new three.BufferGeometry();
    for (const [name, list, n] of [['position', position, 3], ['normal', normals, 3], ['color', color, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new three.Float32BufferAttribute(list, n));
    g.setIndex(index);
    return g.applyMatrix4(place);
  };
  return {body: bake(model.body), paper: bake(model[side]), metal: METAL.includes(id)};
}
