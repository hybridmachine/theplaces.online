import {rng, clamp, css, mul, mix, lum, around, jitter, sampler} from './colour.ts';
import type {Blade, Branch, Colour, Courses, Dab, Leaves, Palette, Random, Sample, Stone} from './brushes.ts';
import {context2d} from '../shared-painter/canvas.ts';
import {hasKey} from '../../shared/guards.ts';
// Offline stroke painter (runs in a browser page): turns colours sampled from the day painting into tileable, brushed textures.
import {SPACE_ART} from '../../shared/lakeside-space-art.ts';
import {REGIONS} from './regions.ts';

// One fixed seed per slot; every random number a texture uses comes from it.
export const SEEDS = Object.freeze({meadow: 3, earth: 5, shore: 9, stone: 13, slate: 17, bark: 19, water: 37, drystone: 43, hills: 41,
  door: 47, window: 53, cards: 59, windowLit: 61});

const TAU = Math.PI * 2;

function canvas(w: number, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// One tapered, bristle-streaked dab, blunt at its start and drawn out to a point, centred on (x, y).
function dab(g: CanvasRenderingContext2D, x: number, y: number, s: Dab, rand: () => number) {
  const {angle = 0, len: L, width: W, color: c, alpha = .9, bend = 0, bristles = 4, ridge = 0, taper = 1} = s;
  const h = W / 2, b = bend * W;
  g.save(); g.translate(x, y); g.rotate(angle);
  g.beginPath();
  g.moveTo(-L / 2, -h * .85);
  g.bezierCurveTo(-L / 6, -h * 1.05 + b, L / 4, -h * (1 - .3 * taper) + b, L / 2, b * .6 + (rand() - .5) * h * .5 * taper + h * (1 - taper) * -.9);
  if (taper < 1) g.lineTo(L / 2, h * (1 - taper) * .9 + b * .6);
  g.bezierCurveTo(L / 4, h * (1 - .3 * taper) + b, -L / 6, h * 1.05 + b, -L / 2, h * .85);
  g.quadraticCurveTo(-L / 2 - h * .8, 0, -L / 2, -h * .85);
  g.fillStyle = css(c, alpha); g.fill();
  g.lineCap = 'round';
  for (let k = 0; k < bristles; k++) {
    const o = (rand() * 2 - 1) * h * .8, shade = 1 + (rand() - .5) * .38;
    g.strokeStyle = css(mul(c, shade), .3 + rand() * .35);
    g.lineWidth = Math.max(.6, W * (.05 + rand() * .1));
    const s0 = -L / 2 + rand() * L * .15, e = L / 2 * (1 - Math.abs(o) / h * .5) - rand() * L * .25;
    g.beginPath(); g.moveTo(s0, o); g.quadraticCurveTo(0, o + b * .9, e, o * .5 + b * .6); g.stroke();
  }
  if (ridge > 0) { // a lighter lip on the upper edge, like paint catching light
    g.strokeStyle = css(mul(c, 1.25), ridge); g.lineWidth = Math.max(.7, W * .1);
    g.beginPath(); g.moveTo(-L / 2 + W * .2, -h * .7); g.quadraticCurveTo(0, -h * .95 + b, L * .35, -h * .4 + b * .6); g.stroke();
  }
  g.restore();
}

// Draws a dab at (x, y) and at every wrapped copy that reaches into the tile, so the tile repeats seamlessly.
function wrapped(g: CanvasRenderingContext2D, size: number, x: number, y: number, s: Dab, rand: () => number) {
  const r = s.len / 2 + s.width, seed = rand() * 1e9 | 0; // every copy replays the same bristles
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    const px = x + dx, py = y + dy;
    if (px < -r || px > size + r || py < -r || py > size + r) continue;
    dab(g, px, py, s, rng(seed));
  }
}

// Tileable clump field in about [-1, 1]: soft blobs scattered (wrapped) over the unit tile.
function clumpField(rand: () => number, n = 40, rmin = .04, rmax = .12) {
  const blobs = Array.from({length: n}, () => [rand(), rand(), rmin + rand() * (rmax - rmin), rand() < .55 ? 1 : -1]);
  return (u: number, v: number) => {
    let s = 0;
    for (const [x, y, r, k] of blobs) {
      let dx = Math.abs(u - x), dy = Math.abs(v - y); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const d2 = (dx * dx + dy * dy) / (r * r); if (d2 < 1) s += k * (1 - d2) * (1 - d2);
    }
    return Math.max(-1, Math.min(1, s));
  };
}

// A ground of one colour, then `count` wrapped strokes from `stroke(i, n) -> {x, y, ...dab}`.
function strokeTile(size: number, ground: Colour, count: number, stroke: (i: number, n: number) => Dab & {x: number; y: number}, rand: () => number) {
  const c = canvas(size), g = context2d(c);
  g.fillStyle = css(ground); g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) { const s = stroke(i, count); wrapped(g, size, s.x, s.y, s, rand); }
  return c;
}

// One stone of w × h centred on (cx, cy), wrapped: an angular shape painted flat, shadowed below and lit on top, then worked with
// broken-colour dabs (some of them moss when `moss`).
function stoneAt(g: CanvasRenderingContext2D, r: Random, S: number, cx: number, cy: number, w: number, h: number, from: Sample, {round, sides: [s0, s1], moss = false}: Stone) {
  const k = S / 1024, col = mix(from.mean, from.pick(), .55), kk = .88 + r() * .28;
  const pts = [], sides = s0 + (r() * (s1 - s0) | 0), a0 = r() * TAU;
  for (let q = 0; q < sides; q++) { const an = a0 + (q + (r() - .5) * .5) / sides * TAU, j = .82 + r() * .3;
    pts.push([clamp(Math.cos(an) * round * j, -.5, .5) * w, clamp(Math.sin(an) * round * j, -.5, .5) * h]); }
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const ox = cx + dx, oy = cy + dy;
    if (ox < -w || ox > S + w || oy < -h || oy > S + h) continue;
    g.beginPath(); pts.forEach(([px, py], q) => q ? g.lineTo(ox + px, oy + py) : g.moveTo(ox + px, oy + py)); g.closePath();
    g.fillStyle = css(mul(col, kk)); g.fill();
    g.save(); g.clip();
    g.fillStyle = css(mul(col, kk * .72), .55); g.fillRect(ox - w, oy + h * .22, w * 2, h);
    g.fillStyle = css(mix(mul(col, kk * 1.18), [235, 222, 190], .2), .5); g.fillRect(ox - w, oy - h, w * 2, h * .62);
    g.restore();
  }
  const dabs = 4 + (w * h / (700 * k * k) | 0);
  for (let d = 0; d < dabs; d++) {
    const ry = (r() - .5) * h * .8;
    wrapped(g, S, cx + (r() - .5) * w * .85, cy + ry, {angle: around(r, 0, .3), len: (16 + r() * 28) * k, width: (8 + r() * 10) * k,
      color: jitter(r, mul(mix(moss && r() < .6 ? [104, 118, 64] : col, from.pick(), .35), kk * (1.08 - ry / h * .5) * (1 + (r() - .5) * .16)), .05), alpha: .7, bristles: 4, taper: .5, ridge: ry < 0 ? .3 : 0}, r);
  }
}

// Courses of stones (see stoneAt) over a mortar ground, veiled with small dabs that cross stones and joints alike. Sizes are in pixels of a 1024 tile and scale with `size`.
function coursed(r: Random, size: number, from: Sample, {mortar, course, length, gap, round, sides: [s0, s1] = [5, 8], moss = 0}: Courses) {
  const c = canvas(size), g = context2d(c), S = size, k = size / 1024;
  g.fillStyle = css(mortar); g.fillRect(0, 0, S, S);
  for (let q = 0; q < 1500; q++) wrapped(g, S, r() * S, r() * S, {angle: r() * TAU, len: (20 + r() * 30) * k, width: (10 + r() * 10) * k, color: jitter(r, mortar, .2), alpha: .5, bristles: 2}, r);
  const rows = []; let y = 0;
  while (y < S) { const h = (course[0] + r() * (course[1] - course[0])) * k; rows.push(h); y += h; }
  const scale = S / y; let yy = 0;
  for (const h0 of rows) {
    const h = h0 * scale, start = r() * 60 * k; let x = start;
    while (x < start + S - 40 * k) {
      const w = Math.min((length[0] + r() * (length[1] - length[0])) * k, start + S - x - gap[0] * k);
      stoneAt(g, r, S, x + w / 2, yy + h / 2, w, h, from, {round, sides: [s0, s1], moss: r() < moss});
      x += w + (gap[0] + r() * (gap[1] - gap[0])) * k;
    }
    yy += h;
  }
  for (let q = 0; q < 5000; q++) wrapped(g, S, r() * S, r() * S, {angle: around(r, 0, .6), len: (8 + r() * 18) * k, width: (4 + r() * 7) * k,
    color: mix(from.pick(), from.mean, .3), alpha: .32, bristles: 2, taper: .6}, r);
  return c;
}

const greenish = (c: Colour) => c[1] >= c[2] * 1.12 && c[1] >= c[0] * .85 && lum(c) > 55;
const earthy = (c: Colour) => c[0] >= c[1] * .95 && c[0] > c[2] * 1.08;

const PAINTERS = {
  // Short upright dabs, light and dark patches from a slow periodic field, a few cream specks of flower.
  meadow(paint: ImageData, r: Random, size: number) {
    const meadow = sampler(paint, REGIONS.meadow, r, greenish), cream = sampler(paint, REGIONS.meadow, r, c => lum(c) > 190);
    const field = clumpField(r, 90, .03, .09), k = size / 1024;
    return strokeTile(size, meadow.mean, 16000, (i, n) => {
      const x = r() * size, y = r() * size, f = field(x / size, y / size), late = i / n, flower = late > .985 && r() < .5;
      const c = flower ? mix(cream.pick(), [238, 232, 205], .4) : mul(mix(meadow.pick(), [96, 118, 62], .18), 1 + .1 * f + (late > .85 ? .08 : 0));
      return {x, y, angle: around(r, -Math.PI / 2, .45), len: (flower ? 6 + r() * 6 : 16 + r() * 30) * k, width: (flower ? 5 + r() * 3 : 5 + r() * 6) * k,
        color: c, alpha: .85, bristles: 3, bend: (r() - .5) * .6, ridge: late > .8 ? .25 : 0};
    }, r);
  },
  // Worn earth: rounded dabs in every direction, then small pebbles of light and dark.
  earth(paint: ImageData, r: Random, size: number) {
    const earth = sampler(paint, REGIONS.earth, r, c => earthy(c) && lum(c) > 125), k = size / 1024;
    return strokeTile(size, earth.mean, 9000, (i, n) => {
      const pebble = i / n > .9, c = pebble ? mul(earth.pick(), r() < .5 ? .76 : 1.1) : mix(earth.pick(), earth.mean, .35);
      return {x: r() * size, y: r() * size, angle: r() * TAU, len: (pebble ? 6 + r() * 10 : 20 + r() * 34) * k, width: (pebble ? 5 + r() * 5 : 10 + r() * 14) * k,
        color: c, alpha: .85, bristles: 3, ridge: pebble ? .4 : .15};
    }, r);
  },
  // Shore: sand worked with blunt, blocky stones.
  shore(paint: ImageData, r: Random, size: number) {
    const shore = sampler(paint, REGIONS.shore, r, c => c[2] < c[0] * 1.02 && lum(c) > 50 && !greenish(c) && Math.max(...c) - Math.min(...c) < 60), earth = sampler(paint, REGIONS.earth, r, c => earthy(c) && lum(c) > 125);
    const k = size / 1024, c = strokeTile(size, mix(shore.mean, earth.mean, .6), 8000, (i, n) => {
      const grit = i / n > .85, col = grit ? mul(shore.pick(), .8 + r() * .35) : mix(shore.pick(), earth.pick(), .6);
      return {x: r() * size, y: r() * size, angle: r() * TAU, len: (grit ? 6 + r() * 10 : 14 + r() * 24) * k, width: (grit ? 5 + r() * 5 : 8 + r() * 10) * k,
        color: col, alpha: .85, bristles: 3, ridge: grit ? .35 : .1};
    }, r), g = context2d(c);
    for (let q = 0; q < 70; q++) { // scattered rounded stones, each sitting in its own soft shadow
      const w = (36 + r() * 90) * k, h = w * (.55 + r() * .3), x = r() * size, y = r() * size;
      wrapped(g, size, x + w * .08, y + h * .3, {angle: around(r, 0, .2), len: w * 1.05, width: h * .8, color: mul(shore.mean, .55), alpha: .45, bristles: 0, taper: .2}, r);
      stoneAt(g, r, size, x, y, w, h, shore, {round: .52, sides: [8, 11], moss: r() < .2});
    }
    return c;
  },
  // Cottage stone: courses of honey stones over light mortar.
  stone(paint: ImageData, r: Random, size: number) {
    const stone = sampler(paint, REGIONS.stone, r, c => c[0] > c[2] * 1.15 && c[0] >= c[1] * .98 && lum(c) > 110);
    return coursed(r, size, stone, {mortar: mix(mul(stone.mean, .78), [150, 140, 120], .35), course: [34, 94], length: [45, 175], gap: [2, 6], round: .62});
  },
  // Slate: courses across the roof, strokes following the slope (texture v runs up the slope), a shadow under each course.
  slate(paint: ImageData, r: Random, size: number) {
    const slate = sampler(paint, REGIONS.slate, r, c => Math.max(...c) - Math.min(...c) < 34 && lum(c) < 160 && lum(c) > 60);
    const c = canvas(size), g = context2d(c), S = size, k = size / 1024, rows = 16, rh = S / rows;
    g.fillStyle = css(mul(slate.mean, .72)); g.fillRect(0, 0, S, S);
    for (let row = 0; row < rows; row++) {
      // Each row starts anywhere across a whole slate and slates vary two-to-one in width, so joints never line up in a lattice.
      const start = r() * 110 * k; let x = start;
      while (x < start + S - 24 * k) {
        const left = start + S - x - 3 * k; let w = (36 + r() * 74) * k; if (left - w < 34 * k) w = left;
        const col = mix(slate.pick(), slate.mean, .3), shade = .85 + r() * .3;
        for (const o of [-.25, 0, .25]) // three side-by-side strokes fill each slate from its top edge down
          wrapped(g, S, x + w / 2 + (o + (r() - .5) * .1) * w, row * rh + rh * .55 + (r() - .5) * rh * .15, {angle: around(r, Math.PI / 2, .06), len: rh * (.95 + r() * .2), width: w * (.45 + r() * .15),
            color: jitter(r, mul(mix(col, slate.pick(), .25), shade), .06), alpha: .9, bristles: 5, taper: .3, ridge: .2}, r);
        x += w + 3 * k;
      }
      for (let x2 = 0; x2 < S; x2 += 30 * k) wrapped(g, S, x2 + r() * 20 * k, row * rh + 3 * k, {angle: around(r, 0, .05), len: (40 + r() * 30) * k, width: (4 + r() * 3) * k, color: mul(slate.mean, .5), alpha: .7, bristles: 1}, r);
    }
    return c;
  },
  // Bark: long vertical strokes over a dark ground, lighter ridges, a little moss.
  bark(paint: ImageData, r: Random, size: number) {
    const bark = sampler(paint, REGIONS.bark, r), k = size / 1024;
    return strokeTile(size, mul(bark.mean, .7), 5000, (i, n) => {
      const moss = r() < .12, c = moss ? mix(bark.pick(), [110, 120, 70], .5) : mul(mix(bark.pick(), bark.mean, .25), .85 + r() * .35);
      return {x: r() * size, y: r() * size, angle: around(r, Math.PI / 2, .06), len: (80 + r() * 200) * k, width: (6 + r() * 12) * k, color: c, alpha: .85, bristles: 4, bend: (r() - .5) * .5, ridge: i / n > .6 ? .3 : 0};
    }, r);
  },
  // Water: long, thin horizontal strokes of the lake's silvery blues, in slow lighter and darker bands like soft reflections.
  water(paint: ImageData, r: Random, size: number) {
    const water = sampler(paint, REGIONS.water, r, c => c[2] >= c[1] * .97), k = size / 1024;
    const waves = Array.from({length: 5}, () => [1 + (r() * 4 | 0), 0, r() * TAU]);
    const band = (u: number, v: number) => waves.reduce((t, [n, m, p]) => t + Math.sin(TAU * (n * v + m * u) + p), 0) / 2.5;
    return strokeTile(size, water.mean, 9000, () => {
      const x = r() * size, y = r() * size, f = band(x / size, y / size);
      return {x, y, angle: around(r, 0, .02), len: (60 + r() * 220) * k, width: (3 + r() * 7) * k, alpha: .75, bristles: 3, taper: .6,
        color: f > .45 && r() < .5 ? mix(water.pick(), [226, 224, 210], .35) : mul(water.pick(), 1 + .06 * f)};
    }, r);
  },
  // Dry-stone wall: rounder grey stones in rough courses over deep shadowed joints, some mossy.
  drystone(paint: ImageData, r: Random, size: number) {
    const dry = sampler(paint, REGIONS.drystone, r, c => lum(c) > 95 && !greenish(c));
    return coursed(r, size, dry, {mortar: mul(dry.mean, .42), course: [110, 190], length: [130, 300], gap: [6, 14], round: .6, sides: [8, 11], moss: .25});
  },
  // Far hills: soft slanting dabs of hazy greens and blues.
  hills(paint: ImageData, r: Random, size: number) {
    const hills = sampler(paint, REGIONS.hills, r, c => lum(c) < 185), k = size / 1024;
    return strokeTile(size, hills.mean, 3500, () => ({
      x: r() * size, y: r() * size, angle: around(r, r() < .5 ? .5 : -.5, .3), len: (40 + r() * 80) * k, width: (16 + r() * 24) * k, color: hills.pick(), alpha: .8, bristles: 3}), r);
  },
};

// ── Brush cards: alpha-tested shapes, one per 512 px cell, painted in cell pixels (scaled by `k` if the cell size changes). ──

const MARGIN = 8, FRINGE_ALPHA = 8; // clear border per cell; 8-bit alpha of the colour carried under the transparent interior

// A blade from (x, y) rising `lean` radians off upright and turning by `curl` radians over its length, tapering to a point. It is
// laid as overlapping tapered brush strokes along its spine, darker at the foot and lighter toward the tip, each stroke a little
// off in colour, so the outline breaks where one stroke hands over to the next. Returns false (drawing nothing) if any part would
// leave the cell's clear margin.
function blade(g: CanvasRenderingContext2D, x: number, y: number, {len, lean, curl = 0, width, color, rib = false}: Blade, n: number, r: Random) {
  // Uneven steps along a curling spine, so strokes differ in length and their joins fall irregularly.
  const steps = Math.max(5, Math.min(18, Math.round(len / (width * 1.5)))), weights = Array.from({length: steps}, () => .55 + r() * .9), total = weights.reduce((p, q) => p + q, 0);
  const spine = []; let a = lean, px = x, py = y;
  for (let q = 0; q <= steps; q++) { spine.push([px, py, a]); if (q === steps) break; const d = len * weights[q] / total; px += Math.sin(a) * d; py -= Math.cos(a) * d; a += curl * weights[q] / total; }
  const half = (q: number) => width / 2 * (1 - q / steps) ** .7 * 1.25 + 4;
  if (spine.some(([u, v], q) => u - half(q) < MARGIN + 4 || u + half(q) > n - MARGIN - 4 || v - half(q) < MARGIN + 4 || v > n - MARGIN)) return false;
  for (let q = 0; q < steps; q++) {
    const [u0, v0, a0] = spine[q], [u1, v1] = spine[q + 1], t = (q + .5) / steps, last = q === steps - 1, angle = a0 - Math.PI / 2, seg = Math.hypot(u1 - u0, v1 - v0);
    // Each stroke takes its own seeded tone and a slight warm or cool cast, and its width and place on the spine step by at least
    // a pixel or two however thin the blade is, so even narrow arching leaves break in tone and outline along their length.
    const base = width * (1 - t) ** .7, thin = base < 9, spread = thin ? .56 : .3;
    const shade = (.62 + .56 * t ** .8) * (1 - spread / 2 + r() * spread), cast = r() < .5 ? [176, 150, 86] : [70, 98, 52];
    const w = Math.max(2, base * (.85 + r() * .4) + (r() - .5) * 2.4 + 1.5), off = (r() - .5) * Math.max(.35 * w, 3.2);
    const col = jitter(r, mix(mul(color, shade), cast, r() * (thin ? .4 : .16)), .06);
    const cx = (u0 + u1) / 2 - Math.sin(angle) * off, cy = (v0 + v1) / 2 + Math.cos(angle) * off;
    dab(g, cx, cy, {angle: angle + (r() - .5) * .12, len: seg * (last ? 1.15 : 1.25 + r() * .5), width: w, color: col,
      alpha: 1, bristles: 3, bend: (r() - .5) * .4, taper: last ? 1 : .5, ridge: rib && t > .3 ? .45 : 0}, r);
    if (!last && r() < (thin ? .3 : .2)) { // a nick or dry-bristle trail standing a pixel or two off one edge, pointing on up the blade
      const side = r() < .5 ? -1 : 1, e = w * .5 + .5 + r();
      dab(g, cx - Math.sin(angle) * side * e, cy + Math.cos(angle) * side * e, {angle: angle + side * (.04 + r() * .08), len: Math.max(5, seg * (.4 + r() * .4)), width: Math.max(2, w * (.25 + r() * .2)),
        color: jitter(r, mul(col, .88 + r() * .3), .08), alpha: 1, bristles: 1, taper: .9}, r);
    }
  }
  return true;
}
// Keeps trying a blade, a little shorter each time, until it fits inside the cell.
function fitBlade(g: CanvasRenderingContext2D, x: number, y: number, s: Blade, n: number, r: Random) { for (let t = 0; t < 12 && !blade(g, x, y, s, n, r); t++) s = {...s, len: s.len * .88}; }

// Leaf masses (oak and woods): strokes scattered inside a union of lobes, minus small holes, lit from above both across the whole
// clump and on each lobe. With `rosette`, two to five leaves radiate unevenly from each point like the oak's sprays; otherwise each
// stroke stands alone, pointing outward at the edge so the outline breaks. `calm` pulls every colour toward the middle tone.
function leafMass(g: CanvasRenderingContext2D, r: Random, n: number, {lobes, holes = [], floor = n, count, leaf, rosette, light, mid, dark, contrast, calm = 0, taper = .7}: Leaves) {
  const field = (x: number, y: number) => lobes.reduce<[number, Leaves['lobes'][number] | null]>((b, l) => {
    const dx = (x - l.x) / (l.rx ?? l.rad), dy = (y - l.y) / (l.column && y > l.y ? l.rad * 2.6 : l.rad), f = 1 - Math.hypot(dx, dy);
    return f > b[0] ? [f, l] : b;
  }, [-9, null]);
  const marks = [];
  for (let q = 0, tries = 0; q < count && tries < count * 40; tries++) {
    const x = MARGIN + r() * (n - 2 * MARGIN), y = MARGIN + r() * (n - 2 * MARGIN), [f, l] = field(x, y);
    if (!l || f < 0 || y > floor - r() * 18 || holes.some(([hx, hy, hr]) => Math.hypot(x - hx, y - hy) < hr)) continue;
    const up = -(y - l.y) / l.rad, high = 1 - 2 * y / n, lit = .55 * up + .45 * high + (r() - .5) * .45;
    marks.push({x, y, f, lit, l}); q++;
  }
  marks.sort((a, b) => a.lit - b.lit); // shadowed leaves first, lit leaves laid over them
  for (const {x, y, f, lit, l} of marks) {
    const from = lit > .3 ? light : lit < -.15 ? dark : mid, col = mul(mix(from.pick(), mid.mean, calm), 1 + contrast * lit * .22);
    const out = Math.atan2(y - l.y, x - l.x), edge = f < .25, leaves = rosette ? 2 + (r() * 4 | 0) : 1, a0 = r() * TAU;
    for (let q = 0; q < leaves; q++) {
      const angle = rosette ? a0 + q / leaves * TAU + (r() - .5) * 1.4 : edge ? out + (r() - .5) * 1.2 : r() * TAU;
      const len = leaf[0] + r() * (leaf[1] - leaf[0]), o = rosette ? len * .45 : 0;
      dab(g, x + Math.cos(angle) * o, y + Math.sin(angle) * o, {angle, len, width: len * (.55 + r() * .3), color: jitter(r, col, .1), alpha: 1, bristles: 3,
        bend: (r() - .5) * .7, taper, ridge: lit > .5 ? .3 : 0}, r);
    }
  }
}

// Lobes for one oak spray: a large heart, then three or four branches of lobes reaching out and up from it, each lobe overlapping
// the one it grows from, then a few lobes filling between them, so the spray is one connected, lobed mass with an irregular
// outline. Every lobe records its parent so the twigs can follow the same branching.
function oakLobes(r: Random, n: number) {
  const k = n / 512, heart: Branch = {x: n / 2, y: n * .6, rad: 70 * k, parent: null}, lobes = [heart], branches = 3 + (r() * 2 | 0), lean = (r() - .5) * .4;
  const grow = (p: Branch, ang: number) => {
    const rad = (36 + r() * 32) * k, d = (p.rad + rad) * (.55 + r() * .2), x = p.x + Math.cos(ang) * d * 1.3, y = p.y + Math.sin(ang) * d * .8;
    if (x < rad + 34 * k || x > n - rad - 34 * k || y < rad + 30 * k || y > n * .6 + 46 * k) return null;
    const l = {x, y, rad, parent: p}; lobes.push(l); return l;
  };
  for (let b = 0; b < branches; b++) {
    const dir = -Math.PI / 2 + lean + (b / (branches - 1) - .5) * 3 + (r() - .5) * .3;
    for (let p: Branch | null = heart, q = 0, steps = 2 + (r() * 3 | 0); p && q < steps; q++) p = grow(p, dir + (r() - .5) * .6);
  }
  for (let q = 0, fill = 3 + (r() * 3 | 0); q < fill * 4 && lobes.length < 8 + branches * 4; q++) grow(lobes[r() * lobes.length | 0], -Math.PI / 2 + (r() - .5) * 3);
  return lobes;
}

// Removes the soft part of every edge (cards are alpha-tested near 0.5), then carries edge colour outward across the whole cell
// interior under a faint alpha (below the cut, but enough for the colour to survive encoding), so texture filtering and every mip
// level see the shape's own colour instead of black. The cell's outer MARGIN stays fully clear.
function finishCard(g: CanvasRenderingContext2D, n: number) {
  const img = g.getImageData(0, 0, n, n), d = img.data, filled = new Uint8Array(n * n), inside = (x: number, y: number) => x >= MARGIN && y >= MARGIN && x < n - MARGIN && y < n - MARGIN;
  let front: number[] = [];
  for (let p = 0; p < n * n; p++) { const a = d[p * 4 + 3] / 255; d[p * 4 + 3] = clamp(((a - .5) * 3.2 + .5) * 255); if (d[p * 4 + 3] >= 128) { filled[p] = 1; front.push(p); } }
  while (front.length) { // grow ring by ring; each new pixel takes the mean colour of its already-coloured neighbours
    const ring = [];
    for (const p of front) for (const [dx, dy] of NEIGHBOURS) { const x = p % n + dx, y = (p / n | 0) + dy, q = y * n + x;
      if (inside(x, y) && !filled[q]) { filled[q] = 2; ring.push(q); } }
    for (const q of ring) { let s0 = 0, s1 = 0, s2 = 0, m = 0; const x = q % n, y = q / n | 0;
      for (const [dx, dy] of NEIGHBOURS) { const o = (y + dy) * n + x + dx; if (filled[o] === 1) { s0 += d[o * 4]; s1 += d[o * 4 + 1]; s2 += d[o * 4 + 2]; m++; } }
      d[q * 4] = s0 / m; d[q * 4 + 1] = s1 / m; d[q * 4 + 2] = s2 / m; d[q * 4 + 3] = Math.max(d[q * 4 + 3], FRINGE_ALPHA); }
    for (const q of ring) filled[q] = 1;
    front = ring;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inside(x, y)) d.fill(0, (y * n + x) * 4, (y * n + x) * 4 + 4);
  return img;
}
const NEIGHBOURS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

// What each kind of cell holds. `n` is the cell size, `i` the cell's place among its kind. Grass, flowers and reeds stand on the
// cell's bottom edge (just inside the margin) at its centre.
const CARDS = {
  // Lobed, lacy oak sprays: small leaves in uneven rosettes, yellow-green where lit, olive beneath, sky through small gaps.
  oak(g: CanvasRenderingContext2D, r: Random, n: number, i: number, s: Palette) {
    const lobes = oakLobes(r, n), k = n / 512, holes: number[][] = [];
    for (let q = 0, want = 9 + (r() * 4 | 0); q < want * 6 && holes.length < want; q++) { // small sky gaps, kept apart so none merge into a void
      const l = lobes[r() * lobes.length | 0], h = [l.x + (r() - .5) * l.rad, l.y + (r() - .5) * l.rad, (8 + r() * 7) * k];
      if (holes.every(([x, y, hr]) => Math.hypot(x - h[0], y - h[1]) > hr + h[2] + 34 * k)) holes.push(h); }
    let area = 0; // leaf count follows the mass's area so every spray is equally dense
    for (let y = 0; y < n; y += 8) for (let x = 0; x < n; x += 8) if (lobes.some(l => Math.hypot(x - l.x, y - l.y) < l.rad)) area += 64;
    const leaves = canvas(n), lg = context2d(leaves, {willReadFrequently: true});
    // The painting's oak is sunlit from behind the viewer's right: its lit leaves are lifted and warmed past the sampled mean, the
    // shadowed ones only a little, so the cells carry the canopy's own light and the scene's tint stays near 1.
    const lift = (from: Sample, k: number, warm: number) => ({pick: () => mix(mul(from.pick(), k), [214, 206, 120], warm), mean: mix(mul(from.mean, k), [214, 206, 120], warm)});
    leafMass(lg, r, n, {lobes, holes, count: area * .0062, leaf: [10 * k, 19 * k], rosette: true, light: lift(s.leafLight, 1.24, .22), mid: lift(s.leaf, 1.3, .12),
      dark: lift(s.leafDark, 1.18, 0), contrast: .8, calm: .2, taper: .75});
    // Twigs follow the branching from each lobe's parent to it, only in the shadowed lower part (the lit top has none), and only
    // where leaves cover both ends, so a twig shows through gaps in the mass but never ends in open sky. Leaves go over them.
    const cover = context2d(leaves).getImageData(0, 0, n, n).data, covered = (x: number, y: number) => {
      for (let dy = -3; dy <= 3; dy += 3) for (let dx = -3; dx <= 3; dx += 3) if (cover[((Math.round(y + dy) * n) + Math.round(x + dx)) * 4 + 3] < 200) return false; return true; };
    const heart = lobes[0]; g.lineCap = 'round'; g.strokeStyle = css(mul(s.bark.mean, .6));
    for (const l of lobes.slice(1)) {
      if (!l.parent) continue;
      const p = l.parent, sx = p.x + (r() - .5) * p.rad * .3, sy = p.y + (r() - .5) * p.rad * .3, ex = l.x + (r() - .5) * l.rad * .3, ey = l.y + (r() - .5) * l.rad * .3;
      if (l.y < heart.y - heart.rad * .5 || !covered(sx, sy) || !covered(ex, ey)) continue;
      g.lineWidth = (2 + r() * 2) * k; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + ex) / 2, Math.min(sy, ey) - 6 * k, ex, ey); g.stroke();
    }
    g.drawImage(leaves, 0, 0);
  },
  // A stretch of distant woodland, made to repeat: the scene lays these cells end to end (either way round) along curved bands,
  // so the mass runs edge to edge, everything is periodic across the cell's used width, and every cell's top line crosses that
  // width's ends at the same height. The top line is the heads of a few broad, shallow crowns of uneven width and height with
  // rougher detail at four finer scales over them, softened by blunt dabs and a few short flicks. Inside, every stroke is
  // a close neighbour of one mid tone: each crown a little lighter on its head and a little darker beneath, rows of them
  // overlapping down the mass, with broad soft patches of tone between; no light speckle, no dark row.
  woods(g: CanvasRenderingContext2D, r: Random, n: number, i: number, s: Palette) {
    const k = n / 512, inset = MARGIN + 8, P = n - 2 * inset, foot = n - MARGIN - 1, mid = s.woods.mean, line = n * .4;
    const smooth = (f: number) => f * f * (3 - 2 * f), turn = (x: number) => ((x - inset) / P % 1 + 1) % 1, clamp01 = (f: number) => Math.max(0, Math.min(1, f));
    const wave = (count: number) => { const v = Array.from({length: count}, () => r() - .5);
      return (x: number) => { const t = turn(x) * count, a = Math.floor(t) % count; return v[a] + (v[(a + 1) % count] - v[a]) * smooth(t - Math.floor(t)); }; };
    // crowns: [centre x, head y, half-width, depth], broad and shallow, of uneven width and height, repeating every period
    const row = (count: number, y: number, spread: number, wide: number[]) => Array.from({length: count}, () => { const rx = (wide[0] + r() ** 1.5 * (wide[1] - wide[0])) * k;
      return [inset + r() * P, y + (r() - .5) * spread * k, rx, (.5 + r() * .3) * rx]; });
    const heads = [[inset, line, 84 * k, 46 * k], ...row(3, line + 10 * k, 80, [62, 150])];
    const rows = [heads, row(4, line + 84 * k, 60, [60, 130]), row(4, line + 166 * k, 60, [60, 130]), row(3, line + 252 * k, 40, [70, 130])];
    // how far below a crown's outline a point lies, in crown depths (∞ outside its width)
    const under = ([cx, cy, rx, ry]: number[], x: number, y: number) => { const d = Math.abs(((x - cx) / P % 1 + 1.5) % 1 - .5) * P / rx; return d >= 1 ? Infinity : (y - cy) / ry - d ** 3; };
    const fine = [[7, 12], [15, 9], [31, 6], [63, 4]].map(([count, amp]) => [wave(count), amp * k] as const), rough = (x: number) => fine.reduce((y, [w, a]) => y + a * w(x), 0);
    const saddle = wave(3), over = (list: number[][], x: number, y: number) => { for (const c of list) { const t = under(c, x, c[1]); if (t <= 0) y = Math.min(y, c[1] - t * c[3]); } return y; };
    const broad = (x: number) => over(heads, x, line + (58 + 30 * saddle(x)) * k);
    // smaller heads ride on the broad ones, so the line is lobed rather than a row of single domes
    for (let q = 0, lobes = 5 + r() * 4; q < lobes; q++) { const x = inset + 40 * k + r() * (P - 80 * k), rx = (18 + r() ** 2 * 50) * k; heads.push([x, broad(x) + (4 - r() * 16) * k, rx, (.5 + r() * .35) * rx]); }
    const raw = (x: number) => over(heads, x, broad(x)) + rough(x);
    // every cell's line is eased to the same height where the period turns over, so any two meet
    const seam = line - raw(inset), topY = (x: number) => { const d = Math.abs(turn(x) - .5) * 2; return Math.max(MARGIN + 40 * k, raw(x) + seam * smooth(clamp01((d - .7) / .3))); };
    // broad patches of tone, periodic across the cell
    const cols = 5, bands = 5, patch = Array.from({length: cols * bands}, () => r() - .5), at = (a: number, b: number) => patch[(b % bands) * cols + a % cols];
    const patches = (x: number, y: number) => { const u = turn(x) * cols, v = y / n * bands, a = Math.floor(u), b = Math.floor(v), fu = smooth(u - a), fv = smooth(v - b);
      return at(a, b) * (1 - fu) * (1 - fv) + at(a + 1, b) * fu * (1 - fv) + at(a, b + 1) * (1 - fu) * fv + at(a + 1, b + 1) * fu * fv; };
    // the tone at a point: the nearest crown over it (lower rows stand in front) lights its head and shades beneath, the shade
    // fading out lower down into whatever stands behind
    const shade = (c: Colour, x: number, y: number, lit: number) => { const t = under(c, x, y); if (t <= -.2 || t >= 2.4) return lit; return lit + (.1 - .2 * smooth(clamp01(t / 1.5)) - lit) * (1 - smooth(clamp01((t - 1.3) / 1.1))); };
    const tone = (x: number, y: number) => {
      let lit = 0;
      for (const list of rows) for (const c of list) lit = shade(c, x, y, lit);
      // toward the ends of the period only the crown every cell shares is left, so any two cells meet in the same tones
      const own = smooth(clamp01((.5 - Math.abs(turn(x) - .5)) * P / (56 * k)));
      return 1 - .05 * clamp01((y - line) / (foot - line)) + shade(heads[0], x, y, 0) * (1 - own) + (lit + .09 * patches(x, y)) * own;
    };
    const colour = (x: number, y: number) => jitter(r, mul(mix(s.woods.pick(), mid, .84), tone(x, y)), .035);
    // every stroke is drawn again one period over where it nears an end, so the cell repeats without a join
    const wrapped = (x: number, y: number, stroke: Dab) => { const seed = r() * 4294967296 | 0; for (const o of [0, P, -P]) if (x + o > -40 * k && x + o < n + 40 * k) dab(g, x + o, y, stroke, rng(seed)); };
    g.fillStyle = css(mul(mid, .98)); g.beginPath(); g.moveTo(0, foot);
    for (let x = 0; x <= n; x += 2) g.lineTo(x, topY(x) + 3 * k);
    g.lineTo(n, foot); g.fill();
    // the edge: blunt dabs sitting on the line, turned every way, and a few short flicks out of it
    for (let q = 0, lumps = 1500 * k; q < lumps; q++) {
      const x = inset + r() * P, len = (6 + r() * 12) * k, y = topY(x) + (r() * 8 - 2) * k;
      wrapped(x, y, {angle: r() * TAU, len, width: len * (.55 + r() * .3), color: colour(x, y), alpha: 1, bristles: 2, bend: (r() - .5) * .5, taper: .5});
    }
    for (let q = 0, flicks = 240 * k; q < flicks; q++) {
      const x = inset + r() * P, len = (5 + r() ** 2 * 9) * k, angle = -Math.PI / 2 + (r() - .5) * 1.5, y = topY(x) + 3 * k;
      wrapped(x + Math.cos(angle) * len * .3, y + Math.sin(angle) * len * .3, {angle, len, width: len * (.35 + r() * .2), color: colour(x, y), alpha: 1, bristles: 1, bend: (r() - .5) * .5, taper: .85});
    }
    // the body, in blunt strokes turned every way, laid from the top down so nearer crowns' heads lie over what stands behind
    const marks = [];
    for (let q = 0, strokes = 6000 * k * k; q < strokes; q++) { const x = inset + r() * P, y0 = topY(x) + 5 * k; marks.push([x, y0 + r() * (foot - y0)]); }
    marks.sort((a, b) => a[1] - b[1]);
    for (const [x, y] of marks) {
      const len = (10 + r() * 14) * k;
      wrapped(x, y, {angle: r() * TAU, len, width: len * (.6 + r() * .3), color: colour(x, y), alpha: 1, bristles: 2, bend: (r() - .5) * .6, taper: .6});
    }
  },
  // Neutral light dabs (the scene tints them): one long loaded stroke, or a pair; ragged where the bristles run dry.
  dab(g: CanvasRenderingContext2D, r: Random, n: number, i: number) {
    const k = n / 512, strokes = i === 0 ? [[n / 2, n / 2, 0, 380, 160]] : [[n * .43, n * .42, -.16, 280, 120], [n * .58, n * .6, .1, 270, 112]];
    for (const [x, y, angle, len, width] of strokes) {
      const v = 214 + r() * 16, grey = [v, v, v], L = len * k, W = width * k;
      dab(g, x, y, {angle, len: L, width: W, color: grey, alpha: 1, bristles: 18, taper: .45, ridge: .5, bend: (r() - .5) * .3}, r);
      g.save(); g.translate(x, y); g.rotate(angle); g.lineCap = 'round';
      for (let q = 0; q < 7; q++) { // a few dry bristle trails past the tip
        const o = (r() - .5) * W * .6, from = L * (.3 + r() * .15);
        g.strokeStyle = css(mul(grey, .9 + r() * .12)); g.lineWidth = (4 + r() * 5) * k;
        g.beginPath(); g.moveTo(from, o); g.lineTo(from + (20 + r() * 40) * k, o * (1.05 + r() * .15)); g.stroke();
      }
      for (let q = 0; q < 12; q++) { const t = (r() - .5) * L * .85, side = r() < .5 ? -1 : 1; // nicks and lumps along both edges
        dab(g, t, side * W * (.4 + r() * .12), {angle: (r() - .5) * .5, len: (26 + r() * 46) * k, width: (12 + r() * 16) * k, color: mul(grey, .94 + r() * .1), alpha: 1, bristles: 3, taper: .7}, r); }
      g.restore();
    }
  },
  // Tufts of long blades fanning from one foot; each cell a different height, the last with a few seed heads.
  grass(g: CanvasRenderingContext2D, r: Random, n: number, i: number, s: Palette) {
    const k = n / 512, top = [470, 330, 420][i % 3] * k, foot = n - MARGIN - 1, blades = [150, 120, 130][i % 3];
    for (let q = 0; q < blades; q++) {
      const spread = (r() - .5) * 2, x = n / 2 + spread * 80 * k, len = top * (.32 + r() * .68) * (1 - .3 * Math.abs(spread)), lean = spread * .92 + (r() - .5) * .45;
      const col = r() < .14 ? mix(s.meadow.pick(), [180, 166, 110], .55) : mul(mix(s.meadow.pick(), [124, 150, 68], .3), .92 + r() * .28);
      fitBlade(g, x, foot, {len, lean, curl: lean * (.2 + r() * 1.1) + (r() - .5) * .5, width: (6 + r() * 9) * k, color: col, rib: r() < .4}, n, r);
    }
    if (i % 3 === 2) for (let q = 0; q < 7; q++) seedStalk(g, r, n, n / 2 + (r() - .5) * 110 * k, foot, top * (.8 + r() * .2), (r() - .5) * .5, mix(s.meadow.mean, [190, 172, 118], .6));
  },
  // Cow parsley: a thin stem carrying a flat cream umbel of small umbellets, a smaller side umbel, two small leaves low down.
  flower(g: CanvasRenderingContext2D, r: Random, n: number, i: number, s: Palette) {
    const k = n / 512, foot = n - MARGIN - 1, stem = mix(s.meadow.mean, [96, 112, 58], .5);
    const umbel = (ux: number, uy: number, size: number) => {
      const rays = 11 + (r() * 4 | 0); g.lineWidth = 2.6 * k; g.strokeStyle = css(mix(stem, [190, 190, 150], .25));
      const ends = Array.from({length: rays}, (_, q) => { const a = (q / (rays - 1) - .5) * 2.3 + (r() - .5) * .15, len = size * (.8 + r() * .3);
        return [ux + Math.sin(a) * len * 1.2, uy - Math.cos(a) * len * .5 - size * .1]; });
      for (const [ex, ey] of ends) { g.beginPath(); g.moveTo(ux, uy); g.lineTo(ex, ey); g.stroke(); }
      for (const [ex, ey] of ends) for (let d = 0; d < 22; d++) { const t = r() * Math.PI, rr = r() ** .6 * size * .3;
        g.fillStyle = css(mul(mix(s.cream.pick(), [242, 236, 214], .5), .8 + .22 * Math.sin(t)));
        g.beginPath(); g.arc(ex + Math.cos(t) * rr, ey - Math.sin(t) * rr * .5, (3.5 + r() * 3) * k, 0, TAU); g.fill(); }
    };
    g.lineCap = 'round'; g.strokeStyle = css(stem);
    const ux = n / 2 + 18 * k, uy = 140 * k, bx = n / 2 + 4 * k, by = 300 * k, sx = bx - 100 * k, sy = 228 * k;
    g.lineWidth = 5 * k; g.beginPath(); g.moveTo(n / 2, foot); g.quadraticCurveTo(n / 2 - 14 * k, 320 * k, ux, uy); g.stroke();
    g.lineWidth = 3.5 * k; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx - 50 * k, 268 * k, sx, sy); g.stroke();
    for (const [lx, ly, a] of [[n / 2 - 2 * k, 440 * k, -1], [n / 2 + 1 * k, 395 * k, .9]]) for (let d = 0; d < 5; d++) // two small divided leaves
      dab(g, lx + Math.sin(a) * (14 + d * 9) * k, ly - Math.cos(a) * (14 + d * 9) * k - d * 3 * k, {angle: a - Math.PI / 2 + (r() - .5) * .8, len: (24 - d * 3) * k, width: (13 - d * 1.5) * k, color: mul(stem, .9 + r() * .2), alpha: 1, bristles: 2, taper: .8}, r);
    umbel(ux, uy, 92 * k); umbel(sx, sy, 50 * k);
  },
  // Upright reed clusters: long narrow leaves standing nearly straight, some tips bending, a few feathery seed heads.
  reeds(g: CanvasRenderingContext2D, r: Random, n: number, i: number, s: Palette) {
    const k = n / 512, foot = n - MARGIN - 1;
    for (let q = 0; q < 60; q++) {
      const spread = (r() - .5) * 2, x = n / 2 + spread * 70 * k, len = (220 + r() * 270) * k, lean = spread * .28 + (r() - .5) * .24;
      fitBlade(g, x, foot, {len, lean, curl: r() < .22 ? (r() < .5 ? -1 : 1) * (.6 + r() * .7) : (r() - .5) * .25, width: (7 + r() * 8) * k, color: mul(s.reeds.pick(), .88 + r() * .3), rib: r() < .5}, n, r);
    }
    for (let q = 0; q < 4 + i * 2; q++) seedStalk(g, r, n, n / 2 + (r() - .5) * 70 * k, foot, (360 + r() * 120) * k, (r() - .5) * .3, mix(s.reeds.mean, [168, 146, 98], .55));
  },
};

// A thin stalk ending in a loose, feathery seed head of short upward strokes.
function seedStalk(g: CanvasRenderingContext2D, r: Random, n: number, x: number, foot: number, len: number, lean: number, color: Colour) {
  const k = n / 512, tx = x + Math.sin(lean) * len, ty = foot - Math.cos(lean) * len;
  if (ty < MARGIN + 50 * k || tx < MARGIN + 30 * k || tx > n - MARGIN - 30 * k) return;
  g.strokeStyle = css(mul(color, .8)); g.lineWidth = 2.5 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, foot); g.lineTo(tx, ty); g.stroke();
  for (let d = 0; d < 16; d++) { const t = r() * .3, px = tx - Math.sin(lean) * len * t, py = ty + Math.cos(lean) * len * t, side = r() < .5 ? -1 : 1;
    dab(g, px + side * 5 * k, py, {angle: -Math.PI / 2 + lean + side * (.3 + r() * .4), len: (12 + r() * 10) * k, width: (4 + r() * 3) * k, color: mul(color, .85 + r() * .3), alpha: 1, bristles: 1, taper: .9}, r); }
}

// Where each card cell's random stream starts, as a number of steps along the cards seed's stream (index = atlas cell). Every cell
// paints and picks its colours from its own stream, so changing one cell's painting can never move another's. Most are the
// points the atlas's old shared running stream had reached when each cell began, so the approved cells paint exactly as they
// were; the two woods cells (4, 5) start far along, millions of steps from each other and from every other cell, so their picks
// never run into another cell's. To re-roll one cell, change its entry.
const STEP = 0x6D2B79F5;
const CELL_STREAMS = Object.freeze([2462901, 2533051, 2591138, 2648799, 41000003, 67000001, 2753604, 2753605, 2753606, 2754081, 2754478, 2754914,
  2889858, 2890570]);

function paintCards(paint: ImageData, r: Random) {
  const {size, cell: n, cells} = SPACE_ART.cards, atlas = canvas(size), ag = context2d(atlas), per = size / n;
  const leafy = (c: Colour) => c[1] >= c[2] * 1.12 && c[1] >= c[0] * .85, S = (name: keyof typeof REGIONS, keep?: (colour: Colour) => boolean) => sampler(paint, REGIONS[name], r, keep, 2000);
  const s = {leaf: S('foliage', c => leafy(c) && c[1] >= c[0] * .95 && lum(c) > 80 && lum(c) < 140), leafLight: S('foliage', c => c[1] >= c[0] * .98 && c[1] > c[2] * 1.3 && lum(c) >= 135),
    leafDark: S('foliage', c => leafy(c) && lum(c) > 35 && lum(c) <= 85), bark: S('bark'),
    woods: S('woods', c => leafy(c) && c[1] >= c[0] && lum(c) > 70 && lum(c) < 130), woodsLight: S('woods', c => leafy(c) && c[1] >= c[0] && lum(c) >= 115 && lum(c) < 170),
    woodsDark: S('woods', c => leafy(c) && c[1] >= c[0] && lum(c) > 45 && lum(c) <= 85), meadow: S('meadow', greenish), cream: S('meadow', c => lum(c) > 190),
    reeds: S('reeds', c => c[1] >= c[2] * 1.15 && c[1] >= c[0] * .95 && lum(c) > 60 && lum(c) < 165)};
  for (const [kind, list] of Object.entries(cells)) list.forEach((index, i) => {
    // The cell's own stream: its first number seeds its painting, the rest pick its colours. Nothing else draws from it.
    const own = rng(Math.imul(CELL_STREAMS[index], STEP) + SEEDS.cards | 0), seed = own() * 4294967296 | 0;
    const picks = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.using(own)]));
    const c = canvas(n), g = context2d(c, {willReadFrequently: true});
    if (!hasKey(CARDS, kind)) throw new Error('Unknown card kind ' + kind);
    CARDS[kind](g, rng(seed), n, i, picks);
    ag.putImageData(finishCard(g, n), (index % per) * n, Math.floor(index / per) * n);
  });
  return atlas;
}

// ── Panels: opaque, painted to the full panel. ──
const PANELS = {
  // A weathered dark green ledged plank door in a painted frame, iron strap hinges and latch.
  door(paint: ImageData, r: Random, w: number, h: number) {
    const c = canvas(w, h), g = context2d(c), door = sampler(paint, REGIONS.door, r), k = w / 256;
    const green = mix(mul(door.mean, .7), [52, 76, 60], .45), frame = mix(green, [70, 88, 74], .5), F = 18 * k, planks = 4, pw = (w - 2 * F) / planks;
    g.fillStyle = css(mul(green, .55)); g.fillRect(0, 0, w, h);
    for (let p = 0; p < planks; p++) { // vertical strokes along each plank, each plank its own tone
      const x0 = F + p * pw, tone = .9 + r() * .2;
      for (let q = 0; q < 70; q++) dab(g, x0 + 4 * k + r() * (pw - 8 * k), F + r() * (h - 2 * F), {angle: around(r, Math.PI / 2, .02), len: (60 + r() * 140) * k, width: (6 + r() * 10) * k,
        color: jitter(r, mul(mix(green, door.pick(), .25), tone * (.92 + r() * .14)), .05), alpha: .9, bristles: 4, taper: .3}, r);
      g.strokeStyle = css(mul(green, .38)); g.lineWidth = 2.5 * k; g.beginPath(); g.moveTo(x0, F); // the joint
      for (let y = F; y <= h - F; y += 24 * k) g.lineTo(x0 + (r() - .5) * 1.4 * k, y); g.stroke();
    }
    for (let q = 0; q < 45; q++) dab(g, F + r() * (w - 2 * F), F + r() * (h - 2 * F), {angle: around(r, Math.PI / 2, .03), len: (20 + r() * 60) * k, width: (2 + r() * 3) * k,
      color: mix(door.pick(), [160, 170, 150], .3), alpha: .18 + r() * .17, bristles: 1, taper: .6}, r); // worn, dry paint
    const grime = g.createLinearGradient(0, h * .72, 0, h); grime.addColorStop(0, css([40, 44, 34], 0)); grime.addColorStop(1, css([40, 44, 34], .45));
    g.fillStyle = grime; g.fillRect(0, h * .72, w, h);
    for (const fy of [.2, .8]) for (let x = F + pw / 2; x < w - F; x += pw) for (const dy of [-6, 6]) { // nail heads where the ledges are
      g.fillStyle = css([34, 36, 30], .8); g.beginPath(); g.arc(x + (r() - .5) * 4 * k, h * fy + dy * k, 2.4 * k, 0, TAU); g.fill(); }
    for (const fy of [.18, .78]) { // strap hinges from the hanging side
      const y = h * fy; g.fillStyle = css([44, 40, 36]); g.beginPath(); g.moveTo(F - 2 * k, y - 6 * k); g.lineTo(F + 120 * k, y - 3 * k); g.lineTo(F + 132 * k, y); g.lineTo(F + 120 * k, y + 3 * k); g.lineTo(F - 2 * k, y + 6 * k); g.fill();
      g.fillStyle = css([110, 72, 48], .35); g.fillRect(F + 20 * k, y + 1 * k, 80 * k, 3 * k);
    }
    g.fillStyle = css([40, 38, 34]); g.fillRect(w - F - 46 * k, h * .5 - 16 * k, 20 * k, 32 * k); // latch plate, ring and keyhole
    g.strokeStyle = css([52, 48, 42]); g.lineWidth = 3.5 * k; g.beginPath(); g.arc(w - F - 36 * k, h * .5 + 22 * k, 9 * k, 0, TAU); g.stroke();
    g.fillStyle = css([20, 20, 18]); g.fillRect(w - F - 38 * k, h * .5 + 46 * k, 4 * k, 9 * k);
    // The painted frame around it, lighter on its worn inner edge, with a shadow where it meets the planks.
    for (const [x, y, fw, fh, angle] of [[0, 0, w, F, 0], [0, 0, F, h, Math.PI / 2], [w - F, 0, F, h, Math.PI / 2], [0, h - F, w, F, 0]]) {
      g.fillStyle = css(frame); g.fillRect(x, y, fw, fh);
      for (let q = 0; q < 40; q++) dab(g, x + r() * fw, y + r() * fh, {angle: around(r, angle, .03), len: (30 + r() * 60) * k, width: (5 + r() * 6) * k, color: jitter(r, mix(frame, door.pick(), .3), .08), alpha: .85, bristles: 3}, r);
    }
    g.fillStyle = css([24, 28, 22], .55); g.fillRect(F, F, w - 2 * F, 5 * k); g.fillRect(F, F, 4 * k, h - 2 * F);
    g.fillStyle = css(mix(frame, [200, 204, 186], .35), .6); g.fillRect(w - F - 2 * k, F, 2 * k, h - 2 * F);
    return c;
  },
  // A dark glazed casement: three by three panes behind pale painted bars, in a pale frame with a shadowed reveal. No light inside.
  window(paint: ImageData, r: Random, w: number, h: number) {
    const c = canvas(w, h), g = context2d(c), k = w / 256;
    // Keep the seeded stream aligned with the original window plate.
    sampler(paint, REGIONS.window, r);
    const glassFrom = sampler(paint, REGIONS.window, r, x => lum(x) < 85), paleFrom = sampler(paint, REGIONS.window, r, x => lum(x) > 150);
    const glass = mix(glassFrom.mean, [34, 42, 40], .4), pale = mix(paleFrom.mean, [214, 210, 196], .55), F = 22 * k, B = 7 * k;
    g.fillStyle = css(glass); g.fillRect(0, 0, w, h);
    for (let q = 0; q < 260; q++) dab(g, r() * w, r() * h, {angle: r() * TAU, len: (14 + r() * 30) * k, width: (6 + r() * 8) * k,
      color: jitter(r, mul(mix(glass, glassFrom.pick(), .35), .9 + r() * .2), .06), alpha: .7, bristles: 2, taper: .4}, r);
    for (let q = 0; q < 6; q++) dab(g, F + r() * (w - 2 * F), F + r() * (h * .5), {angle: -.9 + (r() - .5) * .2, len: (24 + r() * 40) * k, width: (4 + r() * 6) * k,
      color: [112, 124, 130], alpha: .08 + r() * .07, bristles: 1, taper: .8}, r); // dull reflections of the sky, nothing lit within
    g.fillStyle = css([14, 18, 16], .5); g.fillRect(F, F, w - 2 * F, 9 * k); g.fillRect(F, F, 8 * k, h - 2 * F); // reveal shadow
    const bar = (x: number, y: number, bw: number, bh: number, vertical: boolean) => { // a painted bar: a pale stroke laid along it, wobbling a little
      for (let q = 0; q < Math.max(bw, bh) / (24 * k); q++) {
        const t = (q + .5) * 24 * k, px = vertical ? x + bw / 2 + (r() - .5) * k : x + t, py = vertical ? y + t : y + bh / 2 + (r() - .5) * k;
        dab(g, px, py, {angle: (vertical ? Math.PI / 2 : 0) + (r() - .5) * .03, len: 36 * k, width: Math.min(bw, bh) * 1.05, color: jitter(r, mul(mix(pale, paleFrom.pick(), .3), .92 + r() * .14), .05), alpha: 1, bristles: 2, taper: .2}, r);
      }
    };
    for (const t of [1 / 3, 2 / 3]) { bar(F + (w - 2 * F) * t - B / 2, F, B, h - 2 * F, true); bar(F, F + (h - 2 * F) * t - B / 2, w - 2 * F, B, false); }
    for (const [x, y, fw, fh, v] of [[0, 0, w, F, false], [0, h - F, w, F, false], [0, 0, F, h, true], [w - F, 0, F, h, true]] as const) { // the frame: long strokes along each side
      g.fillStyle = css(mul(pale, .9)); g.fillRect(x, y, fw, fh);
      for (let q = 0; q < 16; q++) dab(g, x + (v ? fw * (.25 + r() * .5) : r() * fw), y + (v ? r() * fh : fh * (.25 + r() * .5)), {angle: (v ? Math.PI / 2 : 0) + (r() - .5) * .03,
        len: (50 + r() * 70) * k, width: Math.min(fw, fh) * (.35 + r() * .25), color: jitter(r, mul(mix(pale, paleFrom.pick(), .3), .86 + r() * .16), .04), alpha: .9, bristles: 3, taper: .3}, r);
    }
    g.fillStyle = css([30, 30, 26], .35); g.fillRect(F, h - F - 3 * k, w - 2 * F, 3 * k); // the bottom rail's lip
    return c;
  },
  // The same casement with a lamp lit inside: the frame and bars where `window` has them, the glass a warm lamp-lit ochre,
  // brightest toward the middle, the bars and frame dark against it. The yard shows it as emitted light, so nothing here is lit by day.
  windowLit(paint: ImageData, r: Random, w: number, h: number) {
    const c = canvas(w, h), g = context2d(c), paleFrom = sampler(paint, REGIONS.window, r, x => lum(x) > 150), k = w / 256;
    const F = 22 * k, B = 7 * k, lamp = [236, 176, 92], deep = [150, 86, 34], dark = mix(mul(paleFrom.mean, .22), [44, 30, 20], .5);
    const glow = g.createRadialGradient(w / 2, h * .54, 8 * k, w / 2, h * .54, w * .62);
    glow.addColorStop(0, css([252, 214, 140])); glow.addColorStop(.45, css(lamp)); glow.addColorStop(1, css(deep));
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    for (let q = 0; q < 220; q++) { // loose warm strokes, lighter toward the middle
      const x = r() * w, y = r() * h, near = 1 - Math.min(1, Math.hypot(x - w / 2, y - h * .54) / (w * .6));
      dab(g, x, y, {angle: r() * TAU, len: (14 + r() * 30) * k, width: (6 + r() * 8) * k,
        color: jitter(r, mix(deep, [250, 206, 130], Math.min(1, near * 1.25) * (.85 + r() * .2)), .06), alpha: .28, bristles: 2, taper: .4}, r);
    }
    g.fillStyle = css([60, 30, 12], .45); g.fillRect(F, F, w - 2 * F, 9 * k); g.fillRect(F, F, 8 * k, h - 2 * F); // reveal shadow
    const bar = (x: number, y: number, bw: number, bh: number, vertical: boolean) => { // a dark bar, laid as in `window`
      for (let q = 0; q < Math.max(bw, bh) / (24 * k); q++) {
        const t = (q + .5) * 24 * k, px = vertical ? x + bw / 2 + (r() - .5) * k : x + t, py = vertical ? y + t : y + bh / 2 + (r() - .5) * k;
        dab(g, px, py, {angle: (vertical ? Math.PI / 2 : 0) + (r() - .5) * .03, len: 36 * k, width: Math.min(bw, bh) * 1.05, color: jitter(r, mul(dark, .9 + r() * .2), .05), alpha: 1, bristles: 2, taper: .2}, r);
      }
    };
    for (const t of [1 / 3, 2 / 3]) { bar(F + (w - 2 * F) * t - B / 2, F, B, h - 2 * F, true); bar(F, F + (h - 2 * F) * t - B / 2, w - 2 * F, B, false); }
    for (const [x, y, fw, fh, v] of [[0, 0, w, F, false], [0, h - F, w, F, false], [0, 0, F, h, true], [w - F, 0, F, h, true]] as const) { // the frame, in shadow
      g.fillStyle = css(mul(dark, 1.1)); g.fillRect(x, y, fw, fh);
      for (let q = 0; q < 16; q++) dab(g, x + (v ? fw * (.25 + r() * .5) : r() * fw), y + (v ? r() * fh : fh * (.25 + r() * .5)), {angle: (v ? Math.PI / 2 : 0) + (r() - .5) * .03,
        len: (50 + r() * 70) * k, width: Math.min(fw, fh) * (.35 + r() * .25), color: jitter(r, mul(mix(dark, paleFrom.pick(), .12), .9 + r() * .3), .04), alpha: .9, bristles: 3, taper: .3}, r);
    }
    g.fillStyle = css([128, 70, 28], .5); g.fillRect(F, F, w - 2 * F, 2 * k); g.fillRect(F, F, 2 * k, h - 2 * F); // lamplight on the frame's inner edge
    return c;
  },
};

// Paints one slot's texture at its exported size. `painting` is the ImageData of the day painting.
export async function paintSlot(slot: string, painting: ImageData) {
  if (hasKey(SEEDS, slot)) {
    const r = rng(SEEDS[slot]);
    if (slot === 'cards') return paintCards(painting, r);
    if (hasKey(SPACE_ART.panels, slot) && hasKey(PANELS, slot)) {
      const {width, height} = SPACE_ART.panels[slot];
      return PANELS[slot](painting, r, width, height);
    }
    if (hasKey(SPACE_ART.surfaces, slot) && hasKey(PAINTERS, slot)) {
      return PAINTERS[slot](painting, r, SPACE_ART.surfaces[slot].size);
    }
  }
  throw new Error(`No painter for slot '${slot}'`);
}
