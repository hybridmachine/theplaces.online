import {hasKey} from '../../../shared/guards.ts';
import type {Colour, ColourOf, FurnitureKit, Pigment, Palette, Paint, Placed, Placement, PolygonTools} from './model.ts';
import {BOOKSHELF_SHELVES, BOOKSHELF_SLOTS, LINEN_FILL, STONE_TILE, put} from './furniture-materials.ts';
import {KINDS} from '../../../shared/furniture.ts';
import {V} from '../geometry.ts';
import {hash} from '../scene/noise.ts';

// UV regions [u0, v0, u1, v1] inside public/assets/lakeside-interior-v1/explorer-atlas.webp (2048×2048, Three.js flipY = true).
export const EXPLORER_UV = Object.freeze({
  storm:       Object.freeze([.004, .691, .496, .996]),
  world:       Object.freeze([.504, .691, .996, .996]),
  starN:       Object.freeze([.004, .442, .246, .683]),
  starS:       Object.freeze([.254, .442, .496, .683]),
  coastal:     Object.freeze([.004, .192, .246, .433]),
  botanical:   Object.freeze([.254, .192, .371, .433]),
  alpine:      Object.freeze([.379, .192, .496, .433]),
  butterflies: Object.freeze([.504, .317, .996, .683]),
  journal:     Object.freeze([.379, .004, .496, .121]),
});

export function ringLoop(n: number, fn: (angle: number) => number[]) {
  return Array.from({length: n + 1}, (_, i) => fn((2 * Math.PI * i) / n));
}

export function atlasQuad(poly: PolygonTools['poly'], p00: readonly number[], p10: readonly number[], p11: readonly number[], p01: readonly number[], [u0, v0, u1, v1]: readonly number[], col: Paint, nHint: readonly number[]) {
  poly([p00, p10, p11, p01], [[0, 1, 2], [0, 2, 3]], col, {nHint, uvs: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]});
}

export function atlasDisc(poly: PolygonTools['poly'], [cx, cy, cz]: readonly number[], r: number, nHint: readonly number[], [uc, vc, ur]: readonly number[], col: Paint, segs = 14) {
  const pts = [[cx, cy, cz]], uvs = [[uc, vc]], tris = [];
  const horiz = Math.abs(nHint[2]) > .5;
  for (let i = 0; i <= segs; i++) {
    const a = (2 * Math.PI * i) / segs, ca = Math.cos(a), sa = Math.sin(a);
    pts.push(horiz ? [cx + r * ca, cy + r * sa, cz] : [cx + r * ca, cy, cz + r * sa]);
    uvs.push([uc + ur * ca, vc + ur * sa]);
  }
  for (let i = 1; i <= segs; i++) tris.push([0, i, i + 1]);
  poly(pts, tris, col, {nHint, uvs});
}

export function framedAtlasPiece(kit: FurnitureKit, e: Placed, pal: Palette, uvRect: readonly number[], {frameW = .038, depth = .032, gilt = false, frame = 'walnut', surface = 'atlas'}: {frameW?: number; depth?: number; gilt?: boolean; frame?: Pigment; surface?: string} = {}) {
  if (!e.along || e.z === undefined) throw new Error('Expected wall position for ' + e.id);
  const w = e.along[1] - e.along[0], h = KINDS[e.kind].height, at = kit.moved(kit.placed(e), [0, 0, e.z]), out = {};
  const timber = pal[frame](0, .05, 1.05);
  const atlasCol = pal.colour([.96, .95, .93], 2, .012);
  const hw = w / 2, hh = h / 2, iw = hw - frameW, ih = hh - frameW;
  put(out, 'wood', kit.soup(at, ({poly}) => {
    soupBox(poly, [-hw, hw], [-depth, 0], [ih, hh], timber, {skip: ['back'], tile: .35});
    soupBox(poly, [-hw, hw], [-depth, 0], [-hh, -ih], timber, {skip: ['back'], tile: .35});
    soupBox(poly, [-hw, -iw], [-depth, 0], [-ih, ih], timber, {skip: ['back'], tile: .35});
    soupBox(poly, [iw, hw], [-depth, 0], [-ih, ih], timber, {skip: ['back'], tile: .35});
  }, {tile: .35}));
  if (gilt) {
    const brass = pal.surface('brass', 1, .04, 1.06), g = .008;
    put(out, 'brass', kit.soup(at, ({poly}) => {
      soupBox(poly, [-iw - g, iw + g], [-depth + .004, -.010], [ih, ih + g], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, iw + g], [-depth + .004, -.010], [-ih - g, -ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [-iw - g, -iw], [-depth + .004, -.010], [-ih, ih], brass, {skip: ['back'], tile: .20});
      soupBox(poly, [iw, iw + g], [-depth + .004, -.010], [-ih, ih], brass, {skip: ['back'], tile: .20});
    }, {tile: .20}));
  }
  put(out, surface, kit.soup(at, ({poly}) => {
    atlasQuad(poly, [-iw, -.014, -ih], [iw, -.014, -ih], [iw, -.014, ih], [-iw, -.014, ih], uvRect, atlasCol, [0, -1, 0]);
  }, {tile: 1}));
  return out;
}

// Subtracts sorted cutout intervals `holes` ([lo, hi]) from [x0, x1], returning remaining non-empty spans.
export function subtractSpans([x0, x1]: readonly number[], holes: readonly (readonly number[])[]) {
  let spans = [[x0, x1]];
  for (const [lo, hi] of holes) {
    const next = [];
    for (const [a, b] of spans) {
      if (hi <= a || lo >= b) { next.push([a, b]); continue; }
      if (lo > a) next.push([a, lo]);
      if (hi < b) next.push([hi, b]);
    }
    spans = next;
  }
  return spans;
}

// Local frame for a slotted shelf instrument: drops to its shelf when set on a bookshelf, else rests on its parent's top.
export function shelfSlotFrame(kit: FurnitureKit, e: Placed, kind: string) {
  const base = kit.placed(e);
  if (e.parent?.kind !== 'bookshelf') return base;
  if (!hasKey(BOOKSHELF_SLOTS, kind)) throw new Error('Unknown shelf slot ' + kind);
  const slot = BOOKSHELF_SLOTS[kind];
  return kit.moved(base, [slot.x, slot.y, BOOKSHELF_SHELVES[slot.shelf] - KINDS.bookshelf.height], {turn: slot.turn});
}

// Axis-aligned box built inside a `kit.soup` callback with guaranteed outward normals and per-face planar UVs.
export const BOX_TRIS = [[0, 1, 2], [0, 2, 3]];
export const BOX_FACES = [
  ['under', [0, 2, 3, 1], [0, 0, -1], 0, 1],
  ['top',   [4, 5, 7, 6], [0, 0,  1], 0, 1],
  ['front', [0, 1, 5, 4], [0, -1, 0], 0, 2],
  ['back',  [2, 6, 7, 3], [0,  1, 0], 0, 2],
  ['left',  [0, 4, 6, 2], [-1, 0, 0], 1, 2],
  ['right', [1, 3, 7, 5], [ 1, 0, 0], 1, 2],
] as const;

export function soupBox(poly: PolygonTools['poly'], [x0, x1]: readonly number[], [y0, y1]: readonly number[], [z0, z1]: readonly number[], col: Paint, {skip = [], tile = .35}: {skip?: string[]; tile?: number} = {}) {
  const c = Array.from({length: 8}, (_, k) => [k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0]);
  for (const [name, idx, nHint, u, v] of BOX_FACES) {
    if (skip.includes(name)) continue;
    const pts = idx.map(k => c[k]);
    poly(pts, BOX_TRIS, col, {nHint, uvs: pts.map(p => [p[u] / tile, p[v] / tile])});
  }
}

// Extruded curved band between `inner` and `outer` polylines in the x-z plane across y ∈ [y0, y1], sharing vertices along each strip.
export function soupArcBand(poly: PolygonTools['poly'], inner: readonly (readonly number[])[], outer: readonly (readonly number[])[], y0: number, y1: number, col: Paint, {frontOnly = false, tile = .25} = {}) {
  const n = inner.length, stripTris = [];
  for (let i = 0; i < n - 1; i++) {
    const a = 2 * i, b = a + 1, c = a + 3, d = a + 2;
    stripTris.push([a, b, c], [a, c, d]);
  }
  const frontPts = [], frontUvs = [], backPts = [], backUvs = [], outPts = [], outUvs = [], inPts = [], inUvs = [];
  let sOut = 0, sIn = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      sOut += Math.hypot(outer[i][0] - outer[i - 1][0], outer[i][2] - outer[i - 1][2]);
      sIn += Math.hypot(inner[i][0] - inner[i - 1][0], inner[i][2] - inner[i - 1][2]);
    }
    frontPts.push([inner[i][0], y0, inner[i][2]], [outer[i][0], y0, outer[i][2]]);
    frontUvs.push([inner[i][0] / tile, inner[i][2] / tile], [outer[i][0] / tile, outer[i][2] / tile]);
    if (!frontOnly) {
      backPts.push([outer[i][0], y1, outer[i][2]], [inner[i][0], y1, inner[i][2]]);
      backUvs.push([outer[i][0] / tile, outer[i][2] / tile], [inner[i][0] / tile, inner[i][2] / tile]);
      outPts.push([outer[i][0], y0, outer[i][2]], [outer[i][0], y1, outer[i][2]]);
      outUvs.push([sOut / tile, y0 / tile], [sOut / tile, y1 / tile]);
      inPts.push([inner[i][0], y1, inner[i][2]], [inner[i][0], y0, inner[i][2]]);
      inUvs.push([sIn / tile, y1 / tile], [sIn / tile, y0 / tile]);
    }
  }
  poly(frontPts, stripTris, col, {nHint: [0, -1, 0], uvs: frontUvs});
  if (frontOnly) return;
  poly(backPts, stripTris, col, {nHint: [0, 1, 0], uvs: backUvs});
  poly(outPts, stripTris, col, {nHint: [0, 0, -1], uvs: outUvs});
  poly(inPts, stripTris, col, {nHint: [0, 0, 1], uvs: inUvs});
  for (const [k, dir] of [[0, [-1, 0, 0]], [n - 1, [1, 0, 0]]] as const) {
    const ik = inner[k], ok = outer[k], w = Math.hypot(ok[0] - ik[0], ok[2] - ik[2]);
    const capPts = [[ik[0], y0, ik[2]], [ok[0], y0, ok[2]], [ok[0], y1, ok[2]], [ik[0], y1, ik[2]]];
    const capUvs = [[0, y0 / tile], [w / tile, y0 / tile], [w / tile, y1 / tile], [0, y1 / tile]];
    poly(capPts, [[0, 1, 2], [0, 2, 3]], col, {nHint: dir, uvs: capUvs});
  }
}

// Analytical Earth biome key for a vintage terrestrial globe: deep cerulean oceans, shallow coastal shelves,
// lush green temperate/tropical landmasses, warm parchment-ochre deserts, and pale polar ice caps.
export const EARTH_LOBES = [
  // North America & Greenland
  [58, -106, 14, 34], [40, -98, 12, 24], [64, -150, 7, 16], [21, -100, 9, 9], [13, -86, 5, 8], [72, -42, 9, 16],
  // South America
  [-5, -62, 14, 18], [-12, -46, 10, 12], [-28, -64, 16, 9], [-46, -70, 10, 5],
  // Europe
  [49, 12, 10, 17], [40, -4, 5, 6], [54, -3, 4.5, 4.5], [63, 17, 8, 9],
  // Africa & Madagascar
  [22, 12, 13, 24], [6, 38, 10, 11], [-8, 24, 18, 13], [-26, 24, 10, 9], [-19, 47, 6, 3],
  // Asia & Japan
  [56, 76, 16, 56], [62, 135, 11, 28], [26, 46, 9, 12], [21, 79, 10, 9], [35, 108, 13, 18], [15, 102, 8, 8], [0, 114, 6, 14], [37, 139, 6, 4],
  // Australia & New Zealand
  [-25, 134, 11, 18], [-42, 173, 5, 3],
];
export function earthBiome(lat: number, lon: number) {
  if (lat > 76 || lat < -68) return 'ice';
  let best = 99;
  for (let i = 0; i < EARTH_LOBES.length; i++) {
    const [cLat, cLon, rLat, rLon] = EARTH_LOBES[i];
    const u = (lat - cLat) / rLat;
    let dl = lon - cLon;
    if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    const v = dl / rLon, d = u * u + v * v;
    if (d < best) best = d;
  }
  if (best > 1.28) return 'ocean';
  if (best > 1.0) return 'coast';
  if (lat > 63 && lon > -60 && lon < -20) return 'greenland';
  const arid = (lat > 14 && lat < 33 && lon > -16 && lon < 58)
    || (lat > 32 && lat < 46 && lon > 52 && lon < 96)
    || (lat > -31 && lat < -17 && lon > 118 && lon < 144)
    || (lat > 26 && lat < 39 && lon > -117 && lon < -101);
  if (arid) return 'arid';
  if (lat > 60) return 'tundra';
  return Math.abs(lat) < 20 ? 'tropics' : 'temperate';
}

// Smooth Catmull-Rom interpolation through local 3D control points for organic climbing vines and arching orchid spikes.
export function sampleSpline(ctrl: readonly (readonly number[])[], subs = 4) {
  if (ctrl.length < 2) return ctrl;
  const out = [];
  const at = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < subs; s++) {
      const t = s / subs, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map(c => .5 * (
        2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
        + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3
      )));
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}
export function polylineLength(pts: readonly (readonly number[])[]) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += V.len(V.sub(pts[i], pts[i - 1]));
  return len;
}

// Soft domestic cloth tints for folded linen: cream, warm ivory, oatmeal, faded blue, sage-grey.
export function linenPalette(pal: Palette) {
  return [
    pal.surface('cloth', 1, .05, 1.02),
    pal.surface('cloth', 2, .05, .92),
    pal.surface('cloth', 3, .06, .82),
    pal.blue(4, .08, .92),
    pal.green(5, .08, .90),
  ];
}

// Stacks of folded sheets/towels across [x0, x1] on shelf z0 (reaching from y0 back to y1): horizontal layered cushions with softly
// rounded tapered front edges so each stack reads as folded cloth, with an optional triangle of three rolled towels on one side.
export function linens(kit: FurnitureKit, at: Placement, [x0, x1]: readonly number[], y0: number, y1: number, z0: number, {head = .30, seed = 1, colours = undefined, rolled = false}: {head?: number; seed?: number; colours?: Colour[]; rolled?: boolean} = {}) {
  if (!colours?.length) throw new Error('Missing linen palette');
  const gs = [], span = (x1 - x0) * LINEN_FILL, rng = (i: number) => hash(seed * 31 + i, 17);
  const avail = Math.max(.08, head - .03);
  const end = x0 + .02 + span;
  let x = x0 + .025 + rng(1) * .018, stackIdx = 0;
  if (rolled && end - x > .28 && avail >= .16) {
    // a neat pyramid of three rolled bath towels lying front-to-back along y
    const r = .044, rx = x + .10, ry0 = y0 + .01, ry1 = Math.min(y1 - .01, y0 + .24);
    const tone = colours[Math.floor(rng(2) * colours.length) % colours.length];
    const tone2 = colours[(Math.floor(rng(3) * colours.length) + 1) % colours.length];
    gs.push(
      ...kit.roll(at, [rx - r - .004, ry0, z0 + r], [rx - r - .004, ry1, z0 + r], r, tone, {sides: 7}),
      ...kit.roll(at, [rx + r + .004, ry0, z0 + r], [rx + r + .004, ry1, z0 + r], r, tone, {sides: 7}),
      ...kit.roll(at, [rx, ry0 + .006, z0 + r * 2.65], [rx, ry1 - .006, z0 + r * 2.65], r, tone2, {sides: 7}),
    );
    x += .23;
  }
  while (x + .22 < end) {
    const k = stackIdx++ * 19 + 10;
    const w = Math.min(end - x, .28 + rng(k) * .09);
    const layers = Math.min(3, Math.max(2, Math.floor((avail * (.70 + rng(k + 1) * .26)) / .072)));
    const baseTone = Math.floor(rng(k + 2) * colours.length);
    let z = z0;
    for (let li = 0; li < layers; li++) {
      const thick = .062 + rng(k + 3 + li) * .018;
      if (z + thick > z0 + avail) break;
      const jx = (rng(k + 9 + li) - .5) * .014, jy = rng(k + 14 + li) * .015;
      const colour = colours[(baseTone + (li === layers - 1 ? 1 : 0)) % colours.length];
      gs.push(...kit.cushion(at, [x + jx, x + w + jx], [y0 + jy, y1], [z, z + thick], colour,
        {seed: seed * 13 + stackIdx * 7 + li, bulge: .48, sag: .12, taper: .36, cuts: 2, skip: ['under', 'back']}));
      z += thick * .95;
    }
    x += w + .04 + rng(k + 18) * .025;
  }
  return gs;
}

// A stadium-plan lofted vessel (straight sides along x, semicircular ends of radius ry): `profile` is [[rx, ry, z], ...] from bottom to inside.
export function stadiumLoft(kit: FurnitureKit, at: Placement, profile: readonly (readonly number[])[], colourOf: ColourOf, {ends = 6, tile = STONE_TILE} = {}) {
  const dirs: number[][] = [];
  for (let i = 0; i <= ends; i++) { const a = -Math.PI / 2 + Math.PI * i / ends; dirs.push([1, Math.cos(a), Math.sin(a)]); }
  for (let i = 0; i <= ends; i++) { const a = Math.PI / 2 + Math.PI * i / ends; dirs.push([-1, Math.cos(a), Math.sin(a)]); }
  dirs.push(dirs[0]);
  const spans = profile.slice(1).map(([, ry, z], k) => {
    const [, ry0, z0] = profile[k], l = Math.hypot(ry - ry0, z - z0);
    return l < 1e-9 ? null : [(z - z0) / l, -(ry - ry0) / l];
  });
  const flat = profile.map((_, k) => {
    const [p, q] = [spans[k - 1], spans[k]], m = p && q ? [p[0] + q[0], p[1] + q[1]] : p || q || [1, 0], l = Math.hypot(...m) || 1;
    return [m[0] / l, m[1] / l];
  });
  const rows = profile.map(([rx, ry, z]) => dirs.map(([side, ca, sa]) => rx === 0 && ry === 0 ? [0, 0, z] : [side * Math.max(0, rx - ry) + ry * ca, ry * sa, z]));
  const normals = flat.map(([nr, nz]) => dirs.map(([, ca, sa]) => [nr * ca, nr * sa, nz]));
  return kit.grid(at, rows, normals, colourOf, tile);
}
