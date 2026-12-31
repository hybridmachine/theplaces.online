// What everything in the chess world is made of. One material draws wood, brass, rope, velvet and lamps, told apart by each vertex, so a whole
// carving is one draw call. The textures are painted here from fixed seeds.
import type {BufferGeometry, DataTexture, Matrix4, MeshDepthMaterial, MeshStandardMaterial, Texture} from 'three';
import {roseRim} from '../../../shared/lakeside-chess.ts';
import {mergeGeometries} from '../geometry.ts';
import {clamp01, hash, smoothstep, stream} from '../scene/noise.ts';
import {LAMPS} from './lanterns.ts';
import {toTheEnd} from './steps.ts';
import {SKY, type Shine} from './weather.ts';

type Three = typeof import('three');

/** Any of these may be missing. What wears it is then plain: honey wood, indigo, flat water or an unlettered rim. */
export interface ChessTextures {wood: Texture | null; water: DataTexture | null; letters: Texture | null}
export const PLAIN: ChessTextures = Object.freeze({wood: null, water: null, letters: null});

// ——— Paint ———

const SIZE = 256, ROWS = 8;   // how many rows are painted at a stretch
const bytes = (THREE: Three, data: Uint8Array<ArrayBuffer>, name: string) => Object.assign(new THREE.DataTexture(data, SIZE, SIZE), {
  name, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter,
  generateMipmaps: true, anisotropy: 8, needsUpdate: true
});

// Value noise that repeats every `period` cells, so the texture has no seam.
const repeating = (x: number, y: number, period: number, seed: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = smoothstep(0, 1, x - i), v = smoothstep(0, 1, y - j), at = (a: number, b: number) => hash((a + period) % period, (b + period) % period, seed);
  const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const cloudy = (x: number, y: number, period: number, octaves: number, seed: number) => {
  let sum = 0, weight = .5, total = 0;
  for (let o = 0; o < octaves; o++, weight /= 2) { sum += weight * repeating(x * period, y * period, period, seed + o); total += weight; period *= 2; }
  return sum / total;
};

// How dark the grain is, with long wandering lines along v and broad bands of slower growth across u.
function* paintWood(THREE: Three) {
  const dark = new Float32Array(SIZE * SIZE), random = stream(1841, 1);
  for (let line = 0; line < 110; line++) {
    const across = random() * SIZE, strength = .1 + random() * .42, width = .7 + random() ** 2 * 3.2, sway = 1 + random() * 5, waves = 1 + Math.floor(random() * 2), phase = random() * 7, reach = Math.ceil(width * 3);
    for (let v = 0; v < SIZE; v++) {
      const t = v / SIZE * Math.PI * 2, centre = across + sway * Math.sin(t * waves + phase) + 1.5 * Math.sin(t * 3 + phase * 2), fade = .65 + .35 * Math.sin(t + phase * 5);
      for (let u = Math.floor(centre) - reach; u <= centre + reach; u++) dark[v * SIZE + (u % SIZE + SIZE) % SIZE] += strength * fade * Math.exp(-(((u - centre) / width) ** 2));
    }
    if (line % 4 === 3) yield;
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let v = 0; v < SIZE; v++) {
    for (let u = 0; u < SIZE; u++) {
      const at = v * SIZE + u, broad = cloudy(u / SIZE, v / SIZE, 4, 3, 77), pores = hash(u, v >> 3, 9) > .93 ? .16 : 0;
      data.set([clamp01(dark[at] * .62 + pores + (broad - .5) * .5) * 255, broad * 255, 0, 255], at * 4);
    }
    if (v % ROWS === ROWS - 1) yield;
  }
  return bytes(THREE, data, 'chess-wood');
}

// The slope of the ripples in r and g, their height in b, and in a the broad patches that serve as shoals in the sea and clouds in the sky.
function* paintWater(THREE: Three) {
  const height = new Float32Array(SIZE * SIZE), data = new Uint8Array(SIZE * SIZE * 4);
  for (let v = 0; v < SIZE; v++) { for (let u = 0; u < SIZE; u++) height[v * SIZE + u] = cloudy(u / SIZE, v / SIZE, 6, 4, 301); if (v % ROWS === ROWS - 1) yield; }
  const at = (u: number, v: number) => height[(v & SIZE - 1) * SIZE + (u & SIZE - 1)];
  const slope = (d: number) => clamp01(.5 + d * 5) * 255;
  for (let v = 0; v < SIZE; v++) {
    for (let u = 0; u < SIZE; u++) data.set([slope(at(u + 1, v) - at(u - 1, v)), slope(at(u, v + 1) - at(u, v - 1)), at(u, v) * 255, cloudy(u / SIZE, v / SIZE, 4, 5, 911) * 255], (v * SIZE + u) * 4);
    if (v % ROWS === ROWS - 1) yield;
  }
  return bytes(THREE, data, 'chess-water');
}

export const LETTERS = 'ABCDEFGH12345678';
// Sixteen cells, four across. Lettering needs the browser's own fonts, so there is none without a page.
function* paintLetters(THREE: Three): Generator<void, Texture | null> {
  yield;
  if (typeof document === 'undefined') return null;
  const canvas = Object.assign(document.createElement('canvas'), {width: 512, height: 512}), pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.font = '500 92px Georgia, "Times New Roman", serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  [...LETTERS].forEach((letter, i) => {
    const x = i % 4 * 128 + 64, y = (i >> 2) * 128 + 68;
    // Cut into the wood: shade on the side towards the sun, light caught on the far edge.
    pen.fillStyle = '#2a0c06'; pen.fillText(letter, x - 2.5, y - 2.5);
    pen.fillStyle = '#ffe9bd'; pen.fillText(letter, x, y);
  });
  return Object.assign(new THREE.CanvasTexture(canvas), {name: 'chess-letters', colorSpace: THREE.SRGBColorSpace, anisotropy: 8});
}

/** Everything painted for this world. Whoever calls this disposes of it, after the scene and the pieces that wear it. */
export const paintTextures = (THREE: Three) => toTheEnd(paintInSteps(THREE));
/** One that can't be painted is done without. `fails` has that happen to all of them: see chessFault. */
export function* paintInSteps(THREE: Three, fails = false) {
  function* trying<T>(paint: (THREE: Three) => Iterable<void, T>) {
    try { if (fails) throw new Error('Asked to fail.'); return yield* paint(THREE); } catch (error) { console.warn('A texture of the chess set could not be painted.', error); return null; }
  }
  const painted = {wood: yield* trying(paintWood), water: yield* trying(paintWater), letters: yield* trying(paintLetters)};
  return {...painted, dispose() { for (const texture of Object.values(painted)) texture?.dispose(); }};
}

// ——— The material ———

/** `grain` is how strongly the wood shows, `glow` how brightly it shines of itself. One below 0 takes the stain that keeps the dark squares dark. */
export interface Paint {colour: number; grain?: number; metal?: number; rough?: number; glow?: number}
export const STAINED = -1;

// Pieces fade by leaving out a growing share of their pixels. Nothing needs sorting, and a fading piece still hides what is behind it properly.
const FADE_VERTEX = `#ifdef USE_INSTANCING
attribute float fade; varying float vFade;
#endif`;
const FADE_FRAGMENT = `#ifdef USE_INSTANCING
varying float vFade;
#endif`;
const FADE = `#ifdef USE_INSTANCING
if ( vFade < .999 && vFade < fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) ) discard;
#endif`;
const FADE_PASS = `#ifdef USE_INSTANCING
vFade = fade;
#endif`;

// Where a point is in the world, for the light of the lanterns.
export const PLACED = `#ifdef USE_INSTANCING
vPlace = ( modelMatrix * instanceMatrix * vec4( transformed, 1. ) ).xyz;
#else
vPlace = ( modelMatrix * vec4( transformed, 1. ) ).xyz;
#endif`;
/** The shader lines that lay the lanterns' light on a material with lights of its own. */
export const LAMPLIT = 'if ( lanterns > 0. ) reflectedLight.indirectDiffuse += lampLight( vPlace, inverseTransformDirection( normal, viewMatrix ) ) * BRDF_Lambert( material.diffuseColor );';

/** `glows` holds how bright the lamps painted on it are. */
export function carvedMaterial(THREE: Three, {wood}: ChessTextures, {uniforms: shared}: Shine, glows: {value: number} = shared.lamps): MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({vertexColors: true, defines: {STANDARD: '', ...wood ? {CHESS_WOOD: ''} : {}}}), uniforms = {...shared, wood: {value: wood}, glows};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 finish; varying vec4 vFinish; varying vec2 vGrain; varying vec3 vPlace;\n${FADE_VERTEX}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFinish = finish; vGrain = uv;\n${FADE_PASS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${PLACED}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vFinish; varying vec2 vGrain; varying vec3 vPlace; uniform sampler2D wood; uniform float glows, stain;\n${FADE_FRAGMENT}\n${SKY}\n${LAMPS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE}`)
      // Wood darkens along its grain towards a deeper colour of its own, which suits honey and indigo alike.
      .replace('#include <color_fragment>', `#include <color_fragment>
float grain = 0.; diffuseColor.rgb *= 1. + min( vFinish.w, 0. ) * stain;
#ifdef CHESS_WOOD
grain = texture2D( wood, vGrain ).r * vFinish.x;
diffuseColor.rgb = mix( diffuseColor.rgb * mix( 1., 1.12, vFinish.x ), diffuseColor.rgb * diffuseColor.rgb * .85, grain );
#endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vFinish.z + grain * .16, .05, 1. );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * max( vFinish.w, 0. ) * glows;')
      // Brass is only as bright as what it reflects, so it and the varnish are given the sky.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${LAMPLIT}
vec3 mirrored = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
// What faces down reflects the warm board and rim, not the sea beyond them.
float under = smoothstep( .05, -.35, mirrored.y ); mirrored.y = abs( mirrored.y );
float facing = saturate( dot( geometryNormal, geometryViewDir ) );
reflectedLight.indirectSpecular += skyTowards( mirrored ) * mix( vec3( 1. ), vec3( .8, .58, .4 ), under ) * F_Schlick( material.specularColor, 1., facing ) * ( 1. - .75 * roughnessFactor ) * mix( .5, .95, vFinish.y );`);
  };
  material.customProgramCacheKey = () => 'chess-carved';
  return material;
}

/** The shadow a fading piece casts, which fades with it. */
export function fadingShadow(THREE: Three): MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking});
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${FADE_VERTEX}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${FADE_PASS}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FADE_FRAGMENT}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE}`);
  };
  material.customProgramCacheKey = () => 'chess-carved-shadow';
  return material;
}

// ——— Carving ———

export type Shade = (vertex: number, x: number, y: number, z: number) => number;
export type Grain = (x: number, y: number, z: number) => readonly [number, number];
export interface Placing {matrix?: Matrix4; shade?: Shade; grain?: Grain}
interface Part {geometry: BufferGeometry; paint: Paint; placing: Placing}

// Pieces are cut from one block, with the rings of the tree lying almost level through it. There are no seams, and the bands follow the turning.
const BLOCK: Grain = (x, y, z) => [Math.hypot(y + 1.3, x * .5 + .35) * .95 + z * .06, z * .24 + x * .1];

/** Gathers shapes, each with its paint, into one geometry for `carvedMaterial`. */
export class Carver {
  private readonly THREE: Three;
  private parts: Part[] = [];
  constructor(THREE: Three) { this.THREE = THREE; }

  /** Takes the geometry over. `shade` darkens a vertex, for hollows that light doesn't reach. */
  add(geometry: BufferGeometry, paint: Paint, placing: Placing = {}) { this.parts.push({geometry, paint, placing}); return this; }

  build() { return toTheEnd(this.steps()); }
  /** Painting every vertex is most of the work, so it waits until now and stops after each shape. */
  *steps() {
    const {parts} = this; this.parts = [];
    try {
      for (const part of parts) { this.paint(part); yield; }
      const whole = mergeGeometries(this.THREE, parts.map(({geometry}) => geometry)); yield;
      return whole;
    } finally { for (const {geometry} of parts) geometry.dispose(); }
  }
  private paint({geometry, paint: {colour, grain = 0, metal = 0, rough = .5, glow = 0}, placing: {matrix, shade, grain: along = BLOCK}}: Part) {
    if (matrix) geometry.applyMatrix4(matrix);
    const {THREE} = this, position = geometry.getAttribute('position'), {count} = position, tint = new THREE.Color(colour);
    const colours = new Float32Array(count * 3), finish = new Float32Array(count * 4), uv = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i), k = shade ? shade(i, x, y, z) : 1;
      colours.set([tint.r * k, tint.g * k, tint.b * k], i * 3); finish.set([grain, metal, rough, glow], i * 4); uv.set(along(x, y, z), i * 2);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3)); geometry.setAttribute('finish', new THREE.BufferAttribute(finish, 4)); geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
}

/** An eight-pointed star facing z, long points and short by turns. Each point is cut to a ridge, so it has a bright side and a dark one. */
export function compassRose(THREE: Three, outer: number, inner: number, ridge: number) {
  const rim = roseRim(outer, inner).map(([x, y]) => [x, y, 0]), position: number[] = [];
  for (let i = 0; i < 16; i++) position.push(0, 0, ridge, ...rim[i + 1], ...rim[i], 0, 0, -ridge, ...rim[i], ...rim[i + 1]);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.computeVertexNormals();
  return geometry;
}
