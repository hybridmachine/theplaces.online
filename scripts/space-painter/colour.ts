import type {Colour, Random} from './brushes.ts';

export const rng = (seed: number) => () => {
  seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
export const clamp = (x: number, a = 0, b = 255) => Math.max(a, Math.min(b, x));
export const css = (c: Colour, a = 1) => `rgba(${clamp(c[0]) | 0},${clamp(c[1]) | 0},${clamp(c[2]) | 0},${a})`;
export const mul = (c: Colour, k: number) => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a: Colour, b: Colour, t: number) => a.map((v, i) => v + (b[i] - v) * t);
export const lum = (c: Colour) => .3 * c[0] + .59 * c[1] + .11 * c[2];
export const around = (rand: () => number, a: number, spread: number) => a + (rand() - .5) * 2 * spread;
export const jitter = (rand: () => number, c: Colour, k = .08) => c.map(v => v * (1 + (rand() - .5) * k));

// Picks pixel colours from the named region, area-weighted; `keep` rejects pixels that belong to something else (after `tries`
// rejections it gives up and takes any pixel).
export function sampler(paint: ImageData, rects: readonly (readonly number[])[], rand: () => number, keep: ((colour: Colour) => boolean) | null = null, tries = 40) {
  const areas = rects.map(r => r[2] * r[3]), total = areas.reduce((a, b) => a + b, 0);
  const raw = (q: Random) => {
    let t = q() * total, k = 0; while (t > areas[k] && k < rects.length - 1) t -= areas[k++];
    const r = rects[k], x = r[0] + (q() * r[2] | 0), y = r[1] + (q() * r[3] | 0), i = (y * paint.width + x) * 4;
    return [paint.data[i], paint.data[i + 1], paint.data[i + 2]];
  };
  const pickWith = (q: Random) => { for (let n = 0; n < tries; n++) { const c = raw(q); if (!keep || keep(c)) return c; } return raw(q); };
  const pick = () => pickWith(rand);
  const mean = [0, 0, 0]; for (let n = 0; n < 3000; n++) { const c = pick(); for (let q = 0; q < 3; q++) mean[q] += c[q] / 3000; }
  // The same colours and mean, picked from another stream, so a card cell's picks never move any other cell's.
  return {pick, mean, using: (q: Random) => ({pick: () => pickWith(q), mean})};
}
