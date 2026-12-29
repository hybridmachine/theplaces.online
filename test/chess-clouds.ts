// How much of the sky is covered, over the cottage and over the chess world, worked out from the same pictures and by the same rules as their shaders.
import sharp from 'sharp';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {required} from '../shared/guards.ts';
import {cloudAlpha, sampleCloudLayers} from '../shared/sky.ts';
import {SCENES} from '../shared/world.ts';
import {paintTextures} from '../public/space/chess/finish.ts';

const {sky} = SCENES[0], [WIDE] = sky.atlasSize, TURN = Math.PI * 2, TOP = 60 * Math.PI / 180, DEEP = 56 * Math.PI / 180;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, fract = (x: number) => x - Math.floor(x);
const atlas = await sharp(new URL(`../public${sky.assets.clouds}`, import.meta.url).pathname).ensureAlpha().raw().toBuffer();
const {water} = paintTextures(THREE), painted = required(water, 'the painted clouds').image, SIZE = painted.width;

/** Every way looked in: all round, from 20 to 45 degrees up, with as many to each part of the sky as it is wide. */
export const WAYS = Array.from({length: 12}, (_, j) => { const y = Math.sin(20 * Math.PI / 180) + (j + .5) / 12 * (Math.sin(45 * Math.PI / 180) - Math.sin(20 * Math.PI / 180)); return Array.from({length: 120}, (_, i) => { const a = (i + j / 12) / 120 * TURN, r = Math.sqrt(1 - y * y); return [r * Math.sin(a), y, -r * Math.cos(a)] as const; }); }).flat();
/** How thick the cloud is over the cottage, as sky-dome.ts draws it. */
export function yardClouds(cloud: number, rain: number, motionSeconds: number) {
  const layers = sampleCloudLayers({realSeconds: motionSeconds, weather: {cloud, rain}, config: {seed: 617, layers: sky.layers}});
  return WAYS.map(([x, y, z]) => {
    let clear = 1;
    for (const [i, {phase, deformation, density}] of layers.entries()) {
      const {rect: [left, top, w, h], period, deformationAmount} = sky.layers[i];
      let u = Math.atan2(x, -z) / TURN * Math.max(1, Math.round(360 / (period * 100))) - phase / period, v = (TOP - Math.asin(y)) / DEEP;
      v += Math.sin(u * TURN + deformation) * deformationAmount; u += Math.sin(v * 5 + deformation) * deformationAmount * .3;
      const paint = atlas[(Math.round(top + Math.min(1, Math.max(0, v)) * (h - 1)) * WIDE + Math.round(left + fract(u) * (w - 1))) * 4 + 3] / 255;
      clear *= 1 - cloudAlpha(paint, density);
    }
    return 1 - clear;
  });
}
const cloudAt = (u: number, v: number) => {
  const x = fract(u) * SIZE - .5, y = fract(v) * SIZE - .5, i = Math.floor(x), j = Math.floor(y), at = (a: number, b: number) => painted.data[((b + SIZE) % SIZE * SIZE + (a + SIZE) % SIZE) * 4 + 3] / 255, s = x - i, t = y - j;
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
};
/** The same over the chess world, as `cloudTowards` in weather.ts draws it. */
export function thicknessThere([a, b, c, d]: readonly number[]) {
  return WAYS.map(([x, y, z]) => { const k = .085 / (y + .16), u = x * k, v = z * k; return cloudAt(u + a, v + b) * .7 + cloudAt(u * 2.7 + c, v * 2.7 + d) * .3; });
}
export const chessClouds = ([edge, soft, solid, least]: readonly number[], drift: readonly number[]) => thicknessThere(drift).map(thick => Math.max(smooth(edge - soft, edge + soft, thick) * solid, least));
export const share = (cover: readonly number[]) => cover.reduce((sum, v) => sum + v, 0) / cover.length;
