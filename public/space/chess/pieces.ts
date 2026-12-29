// The captain's carvings, turned and cut in code. Each kind and side is one geometry and one draw call. The sides differ in how they are
// carved as well as in colour: light wears rope, spines and level stripes; dark wears studs, fins and winding ones.
import type {BufferGeometry, Matrix4} from 'three';
import {BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, type Kind, type Side} from '../../../shared/chess/board.ts';
import {clamp01, smoothstep} from '../scene/noise.ts';
import {Carver, carvedMaterial, compassRose, fadingShadow, type ChessTextures, type Paint} from './finish.ts';
import {createGlows} from './lanterns.ts';
import {toTheEnd} from './steps.ts';
import {createShine, type Shine} from './weather.ts';

type Three = typeof import('three');
type Profile = readonly (readonly [radius: number, height: number])[];

/** How tall each stands, in squares. Kept close together, so that a tall piece doesn't hide the head of the one behind it. */
export const HEIGHTS: Record<Kind, number> = {[PAWN]: .68, [KNIGHT]: 1.08, [BISHOP]: 1.2, [ROOK]: 1.0, [QUEEN]: 1.32, [KING]: 1.5};

/** `at` is the middle of its foot. `lift` is how far it is held above that. `size` is 1 except while it is growing. `anchor` is how far a king has lowered his, from 0 to 1. */
export interface PieceAt {side: Side; kind: Kind; at: [number, number, number]; lift: number; opacity: number; size?: number; anchor?: number}

interface Paints {wood: Paint; trim: Paint; band: Paint; rope: Paint; flag: Paint; lamp: Paint; eye: Paint}
const PAINTS: readonly [Paints, Paints] = [{
  wood: {colour: 0xefc98d, grain: .95, rough: .46}, trim: {colour: 0xe8b04a, metal: .85, rough: .27}, band: {colour: 0xc9503a, grain: .35, rough: .5},
  rope: {colour: 0xcfa367, rough: .95}, flag: {colour: 0xd8432f, rough: .8}, lamp: {colour: 0xffb23e, glow: 1.1}, eye: {colour: 0x2a1408, rough: .15}
}, {
  wood: {colour: 0x3b4384, grain: .85, rough: .42}, trim: {colour: 0xdb8558, metal: .85, rough: .28}, band: {colour: 0x1f8f86, grain: .35, rough: .5},
  rope: {colour: 0x8d9cb0, rough: .95}, flag: {colour: 0x2bb3a4, rough: .8}, lamp: {colour: 0x9ff5e6, glow: .9}, eye: {colour: 0x9ff5e6, glow: .7}
}];

const TAU = Math.PI * 2, ROUND = 32;
const foot = (r: number): Profile => [[0, 0], [r - .012, 0], [r, .012], [r + .01, .034], [r, .062], [r - .035, .078], [r - .03, .1], [r - .055, .13]];
const radiusAt = (profile: Profile, y: number) => {
  for (let i = 1; i < profile.length; i++) { const [r, low] = profile[i - 1], [s, high] = profile[i]; if (y <= high && high > low) return r + (s - r) * clamp01((y - low) / (high - low)); }
  return profile[profile.length - 1][0];
};

/** The few cuts every carving is made from. */
class Bench {
  readonly carver: Carver;
  readonly THREE: Three;
  constructor(THREE: Three) { this.THREE = THREE; this.carver = new Carver(THREE); }

  private place(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): Matrix4 {
    const {THREE} = this;
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  }
  /** Turned on a lathe. Hollows are darker, as they are on a real turned piece. */
  turn(profile: Profile, paint: Paint, round = ROUND) {
    const hollow = profile.map(([r, y]) => 1 - .5 * clamp01(4.5 * Math.max(0, ...profile.map(([s, h]) => s - r - Math.abs(h - y) * .9))) - .3 * (1 - smoothstep(0, .07, y)));
    this.carver.add(new this.THREE.LatheGeometry(profile.map(([r, y]) => new this.THREE.Vector2(r, y)), round), paint, {shade: i => hollow[i % profile.length]});
  }
  /** A hoop with as many sides as the turned shape it goes round, so that the two meet evenly. */
  ring(radius: number, thick: number, y: number, paint: Paint) {
    this.carver.add(new this.THREE.TorusGeometry(radius, thick, 5, ROUND), paint, {matrix: this.place(0, y, 0, Math.PI / 2)});
  }
  /** A hoop that slants across a turned shape and follows its surface all the way round. */
  sash(profile: Profile, y: number, slant: number, thick: number, paint: Paint) {
    const geometry = new this.THREE.TorusGeometry(1, thick, 6, ROUND).rotateX(Math.PI / 2), position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), out = Math.hypot(x, z), level = y + slant * x / out, r = radiusAt(profile, level) + out - 1;
      position.setXYZ(i, x / out * r, level + position.getY(i), z / out * r);
    }
    this.carver.add(geometry, paint);
  }
  /** One turn of rope. Its strands are only painted, but wind the right way round. */
  rope(radius: number, thick: number, y: number, paint: Paint, round = 42, sides = 5) {
    this.carver.add(new this.THREE.TorusGeometry(radius, thick, sides, round), paint, {matrix: this.place(0, y, 0, Math.PI / 2), shade: i => .76 + .3 * Math.cos((i % (round + 1) / 3 + Math.floor(i / (round + 1)) / sides) * TAU)});
  }
  ball(radius: number, x: number, y: number, z: number, paint: Paint, [sx, sy, sz] = [1, 1, 1], [rx, ry, rz] = [0, 0, 0], round = 10) {
    this.carver.add(new this.THREE.SphereGeometry(radius, round, Math.ceil(round * .7)), paint, {matrix: this.place(x, y, z, rx, ry, rz, sx, sy, sz)});
  }
  /** A rod or, with nothing at the far end, a spike. */
  rod(from: readonly number[], to: readonly number[], r0: number, r1: number, paint: Paint, sides = 6) {
    const {THREE} = this, a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), along = b.clone().sub(a), length = along.length();
    const matrix = new THREE.Matrix4().compose(a.add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()), new THREE.Vector3(1, 1, 1));
    this.carver.add(new THREE.CylinderGeometry(r1, r0, length, sides, 1), paint, {matrix});
  }
  arc(radius: number, thick: number, y: number, paint: Paint, from: number, sweep: number) {
    this.carver.add(new this.THREE.TorusGeometry(radius, thick, 6, 16, sweep), paint, {matrix: this.place(0, y, 0, 0, 0, from)});
  }
  /** A flat shape seen from both sides, such as a pennant. Its corners are [along, up]. */
  cloth(corners: readonly (readonly [number, number])[], turned: number, paint: Paint) {
    const shape = new this.THREE.Shape(corners.map(([x, y]) => new this.THREE.Vector2(x, y)));
    this.carver.add(new this.THREE.ExtrudeGeometry(shape, {depth: .012, bevelEnabled: false}), paint, {matrix: this.place(0, 0, 0, 0, turned, 0)});
  }
  /** A stripe wound round a turned shape, standing just proud of it. It rises out of `low` and runs out at `high`. */
  wind(profile: Profile, low: number, high: number, turns: number, wide: number, start: number, paint: Paint) {
    const {THREE} = this, steps = 40, position: number[] = [], index: number[] = [];
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= 2; j++) {
      const angle = start + i / steps * turns * TAU, y = Math.min(high, Math.max(low, low - wide + (high - low + wide) * i / steps + wide * j / 2)), r = radiusAt(profile, y) + .008;
      position.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
      if (i < steps && j < 2) { const a = i * 3 + j; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
    this.carver.add(geometry, paint);
  }
  /** A limb of changing thickness along a curve. */
  limb(points: readonly (readonly [number, number, number])[], thick: (t: number) => number, paint: Paint, steps: number, sides: number, shade?: (t: number) => number) {
    const {THREE} = this, path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), geometry = new THREE.TubeGeometry(path, steps, 1, sides), position = geometry.getAttribute('position'), v = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const centre = path.getPointAt(i / steps), r = thick(i / steps);
      for (let j = 0; j <= sides; j++) { const at = i * (sides + 1) + j; v.fromBufferAttribute(position, at).sub(centre).multiplyScalar(r).add(centre); position.setXYZ(at, v.x, v.y, v.z); }
    }
    geometry.computeVertexNormals();
    // The tube's first and last sides meet, so they share a normal and no seam shows.
    const normal = geometry.getAttribute('normal'), w = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const a = i * (sides + 1), b = a + sides; v.fromBufferAttribute(normal, a).add(w.fromBufferAttribute(normal, b)).normalize();
      normal.setXYZ(a, v.x, v.y, v.z); normal.setXYZ(b, v.x, v.y, v.z);
    }
    this.carver.add(geometry, paint, {shade: shade && (i => shade(Math.floor(i / (sides + 1)) / steps))});
  }
}

const around = (count: number, each: (cos: number, sin: number) => void, start = 0) => { for (let i = 0; i < count; i++) { const angle = start + i / count * TAU; each(Math.cos(angle), Math.sin(angle)); } };
const table = (stops: readonly (readonly [number, number])[]) => (t: number) => {
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, x] = stops[i - 1], [b, y] = stops[i]; return x + (y - x) * (t - a) / (b - a); }
  return stops[stops.length - 1][1];
};

// Everything faces -z, across the board, as light's pieces do.
type Carving = (bench: Bench, paint: Paints, dark: boolean) => void;

// A mooring bollard. Light: three turns of rope under a plain cap. Dark: two thick turns, a copper hoop and a studded cap.
const pawn: Carving = (b, {wood, trim, rope}, dark) => {
  b.turn([...foot(.275), [.17, .165], [.125, .24], [.115, .36], [.14, .4], [.2, .425], [.226, .45], [.236, .482], [.231, .515], [.21, .548], [.17, .576], ...dark ? [[.11, .588], [0, .592]] as const : [[.12, .6], [.06, .615], [0, .62]] as const], wood);
  if (dark) {
    for (const y of [.262, .32]) b.rope(.124, .034, y, rope);
    b.ring(.229, .013, .487, trim); b.ball(.062, 0, .59, 0, trim, [1, .55, 1]);
  } else for (const y of [.24, .285, .33]) b.rope(.126, .026, y, rope);
};

// A lighthouse. Light: level red stripes and a round roof. Dark: two winding stripes and a tall pointed roof. The roof is painted, and ribbed
// with metal, so that it can't be taken for a pawn from overhead.
const rook: Carving = (b, {wood, trim, band, lamp}, dark) => {
  const tower: Profile = [[.222, .165], [.2, .32], [.18, .5], [.168, .64]];
  b.turn([...foot(.315), ...tower, [.18, .67], [.24, .7], [.246, .735], [.24, .75], [0, .75]], wood);
  if (dark) for (const start of [0, Math.PI]) b.wind(tower, .19, .61, 1.15, .1, start, band);
  else for (const [low, high] of [[.21, .33], [.45, .57]] as const) b.turn([[radiusAt(tower, low), low], [radiusAt(tower, low) + .008, low + .006], [radiusAt(tower, high) + .008, high - .006], [radiusAt(tower, high), high]], band);
  b.turn([[.115, .75], [.115, .885]], lamp, 8);
  around(dark ? 6 : 8, (x, z) => b.rod([x * .222, .75, z * .222], [x * .222, .82, z * .222], .01, .01, trim, 4));
  b.ring(.222, .012, .82, trim);
  b.turn(dark ? [[.17, .875], [.178, .89], [.12, .95], [.05, 1.05], [0, 1.09]] : [[.165, .875], [.172, .895], [.15, .95], [.1, .995], [.04, 1.02], [0, 1.022]], band, 20);
  around(4, (x, z) => b.rod([x * .168, .9, z * .168], [x * .02, dark ? 1.09 : 1.03, z * .02], .02, .016, trim, 4), Math.PI / 4);
  b.ball(dark ? .024 : .034, 0, dark ? 1.095 : 1.045, 0, trim);
};

// A seahorse, turned a little so that its face shows from behind and from in front. Light: a crest of spines. Dark: one tall scalloped fin.
const knight: Carving = (b, {wood, trim, band, eye}, dark) => {
  b.turn([...foot(.315), [.21, .15], [.17, .172], [0, .176]], wood); b.ring(.264, .014, .118, trim);
  if (dark) b.ring(.205, .012, .156, trim);
  const thick = table([[0, 0], [.012, .022], [.16, .04], [.3, .066], [.46, .13], [.57, .124], [.68, .088], [.77, .124], [.85, .112], [.91, .056], [.96, .044], [.985, .046], [.996, .034], [1, 0]]);
  b.limb([[0, .195, .03], [0, .165, -.05], [0, .235, -.11], [0, .31, -.05], [0, .33, .06], [0, .45, .095], [0, .6, -.005], [0, .74, .0], [0, .9, .075], [0, 1.0, .02], [0, .985, -.12], [0, .9, -.245], [0, .855, -.31]],
    t => thick(t) * (1 + (t < .68 ? .05 : 0) * Math.sin(t * 140)), wood, 130, 11, t => t < .68 ? .86 + .16 * Math.sin(t * 140) : 1);
  const spine: readonly (readonly [y: number, z: number, lean: number])[] = [[.62, .085, .9], [.735, .09, 1.05], [.85, .145, 1.2], [.97, .155, 1.0], [1.055, .1, .55], [1.09, .015, .1]];
  if (dark) for (const [i, [y, z, lean]] of spine.entries()) b.ball(.078 + .012 * Math.sin(i), 0, y, z, band, [.16, 1, .72], [lean, 0, 0], 8);
  else for (const [y, z, lean] of spine) b.rod([0, y - .015 * Math.cos(lean), z - .03 * Math.sin(lean)], [0, y + .1 * Math.cos(lean), z + .1 * Math.sin(lean)], .034, .002, band, 5);
  b.ball(.105, 0, .5, .175, band, [.13, 1, .75]);
  for (const x of [-1, 1]) { b.ball(.085, x * .1, .72, .04, band, [.16, .8, .6], [.5, x * .7, 0]); b.ball(.02, x * .1, 1.012, -.07, eye, [1, 1, 1], [0, 0, 0], 8); }
};

// A furled sail under a yard, which makes a bold bar across its head from overhead. Light: one slanting brass band and a pointed pennant.
// Dark: two bands and a swallow-tailed one.
const bishop: Carving = (b, {wood, trim, flag}, dark) => {
  const sail: Profile = [[.115, .55], [.18, .62], [.225, .72], [.234, .79], [.21, .88], [.145, .985], [.06, 1.06], [0, 1.085]];
  b.turn([...foot(.3), [.18, .175], [.125, .3], [.108, .43], [.18, .47], [.186, .495], [.18, .515], ...sail], wood);
  b.ring(.184, .013, .493, trim);
  for (const y of dark ? [.7, .87] : [.79]) b.sash(sail, y, dark ? -.075 : .12, dark ? .017 : .021, trim);
  b.rod([0, 1.05, 0], [0, 1.24, 0], .013, .009, trim);
  // Slung aslant, so that it lies along neither the ranks nor the files.
  const [yardX, yardZ] = [.2, .15];
  b.rod([-yardX, 1.06, yardZ], [yardX, 1.06, -yardZ], .034, .034, trim, 8);
  for (const s of [-1, 1]) b.ball(.05, s * yardX, 1.06, -s * yardZ, flag, [1, 1, 1], [0, 0, 0], 8);
  b.cloth(dark ? [[0, 1.13], [.2, 1.12], [.145, 1.175], [.2, 1.235], [0, 1.23]] : [[0, 1.12], [.2, 1.17], [0, 1.23]], dark ? Math.PI : 0, flag);
};

// A column with a coronet and a compass rose. Light: eight spikes. Dark: eight pearls, and the rose set in a hoop.
const queen: Carving = (b, {wood, trim, lamp}, dark) => {
  b.turn([...foot(.335), [.21, .185], [.15, .36], [.128, .58], [.195, .62], [.202, .645], [.195, .665], [.135, .7], [.15, .79], [.2, .89], [.236, .96], [.222, .972], [.12, .93], [.09, .97], [0, 1.0]], wood);
  b.ring(.199, .015, .643, trim); b.ring(.246, .012, .16, trim);
  around(8, (x, z) => dark ? b.ball(.034, x * .218, 1.0, z * .218, trim, [1, 1, 1], [0, 0, 0], 7) : b.rod([x * .216, .955, z * .216], [x * .24, 1.08, z * .24], .036, .003, trim, 6));
  if (dark) b.ring(.222, .012, .965, trim);
  b.carver.add(compassRose(b.THREE, .175, .055, .03).rotateY(dark ? .35 : -.35).translate(0, 1.165, 0), trim); b.ball(.036, 0, 1.165, 0, lamp);
  if (dark) b.arc(.115, .011, 1.165, trim, 0, TAU);
};

// An admiral's column with a ship's wheel for a collar and an anchor on top. Light: eight spokes. Dark: six stout ones and a second rim.
const king: Carving = (b, {wood, trim}, dark) => {
  b.turn([...foot(.35), [.23, .19], [.165, .4], [.145, .64], [.215, .69], [.222, .715], [.215, .74], [.15, .775], [.16, .87], [.205, .97], [.222, 1.02], [.21, 1.04], [.11, 1.055], [0, 1.065]], wood);
  b.ring(.219, .018, .715, trim); b.ring(.26, .013, .165, trim); b.ring(.219, .015, 1.015, trim);
  around(dark ? 6 : 8, (x, z) => { b.rod([x * .2, .715, z * .2], [x * .325, .715, z * .325], .013, dark ? .024 : .018, trim, 5); }, dark ? .3 : 0);
  if (dark) { b.ring(.274, .012, .715, trim); b.ring(.15, .014, 1.066, trim); }
};
// It stands across the board, so its flukes show from either side. It is cut on its own, since a king who has lost lowers it.
const base = 1.05, RING = {up: base + .39, wide: .045, thick: .016}, CROWNED = RING.up + RING.wide + RING.thick;
const anchor: Carving = (b, {trim: all}, dark) => {
  // Bare copper has only a dark sky to mirror at night, and would be lost against indigo. Dark's is duller, so that it takes the light of the lanterns.
  const trim = dark ? {...all, metal: .45, rough: .36, glow: .05} : all;
  b.rod([0, base, 0], [0, base + .34, 0], .024, .02, trim, 8); b.arc(.145, .024, base + .175, trim, Math.PI * 1.08, Math.PI * .84);
  for (const x of [-1, 1]) b.rod([x * .134, base + .115, 0], [x * .15, base + .235, 0], .044, .002, trim, 6);
  b.rod([-.105, base + .29, 0], [.105, base + .29, 0], .018, .018, trim); for (const x of [-1, 1]) b.ball(.024, x * .105, base + .29, 0, trim, [1, 1, 1], [0, 0, 0], 6);
  b.arc(RING.wide, RING.thick, RING.up, trim, 0, TAU);
};
// It is lifted off his head, carried out over the rim of the wheel on the player's side, and hung there by its ring.
const HUNG = {high: .7, out: .335, rise: .07};
// What it hangs by: a mooring post, so that his head isn't bare, and a rope over the rim. Both are drawn out as the anchor goes down. They are
// plainer than the rest of him, being drawn beside everything else on the board when a game is drawn.
const RIM = 1.07, TAUT = .06;   // the least they are drawn out: the ring has come down to the rim, and the rope goes straight across to it
const mooringPost: Carving = (b, {trim, rope}) => {
  b.turn([[.085, RIM - .02], [.06, RIM + .02], [.05, RIM + .09], [.085, RIM + .125], [.1, RIM + .155], [.09, RIM + .185], [0, RIM + .2]], trim, 12); b.rope(.066, .02, RIM + .055, rope, 18, 4);
  b.limb([[.05, RIM + .055, .03], [.03, RIM + .05, .14], [0, RIM + .01, .25], [0, RIM - .06, HUNG.out - .01], [0, HUNG.high + RING.wide, HUNG.out]], () => .016, rope, 10, 4);
};
/** How far up and out it is from where it stands on his head. */
const lowered = (t: number): [up: number, out: number] => { const down = smoothstep(.42, 1, t); return [HUNG.rise * smoothstep(0, .3, t) * (1 - down) - (RING.up - HUNG.high) * down, HUNG.out * smoothstep(.12, .5, t)]; };

/** Some points of a king's anchor, from its ring to its flukes, as he stands. */
export const anchorAt = ({at: [x, y, z], lift, anchor: down = 0}: Pick<PieceAt, 'at' | 'lift' | 'anchor'>) => { const [up, out] = lowered(down); return ([[0, RING.up], [0, base + .1], [-.14, base + .15], [.14, base + .15]] as const).map(([aside, high]) => [x + aside, y + lift + high + up, z + out] as const); };

const CARVINGS: Record<Kind, Carving> = {[PAWN]: pawn, [KNIGHT]: knight, [BISHOP]: bishop, [ROOK]: rook, [QUEEN]: queen, [KING]: king};
const KINDS = [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] as const;
// Enough to one side that the face can be told from behind, and still across the board.
const KNIGHT_TURN = .95;

function* carve(THREE: Three, side: Side, kind: Kind, cut = CARVINGS[kind]): Generator<void, BufferGeometry> {
  const bench = new Bench(THREE); cut(bench, PAINTS[side], side === 1); yield;
  const geometry = yield* bench.carver.steps(), turn = (kind === KNIGHT ? KNIGHT_TURN : 0) + (side && cut !== mooringPost ? Math.PI : 0);   // whoever loses, the rope hangs on the player's side
  if (turn) geometry.rotateY(turn);
  // Whatever its details, a kind is exactly as tall on both sides as HEIGHTS says.
  geometry.computeBoundingBox();
  geometry.scale(1, HEIGHTS[kind] / (kind === KING ? CROWNED : geometry.boundingBox?.max.y ?? 1), 1);
  return geometry;
}

// Nine queens is the most a side can have. The rest is room for pieces that are fading out and in at once.
const MOST = 16, ALL = 64, CAST_DARK = .5;

// A soft darkness where each foot meets the board, which settles the pieces on the full tier. The lighter tiers cast no shadows, and there it
// lies away from the sun or the moon as well, as far as the piece is tall and as dark as they are bright. An instance is as high as its piece, told in
// feet, which a flat sheet has no other use for.
function contactShadows(THREE: Three, {uniforms}: Shine) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geometry.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(ALL), 1));
  const material = new THREE.ShaderMaterial({
    name: 'chess-contact', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: {...uniforms},
    vertexShader: `attribute float fade; uniform vec2 lean; varying float vFade; varying vec2 at, along;
void main() {
  along = lean * instanceMatrix[ 1 ][ 1 ]; at = position.xz * 2.; vec2 far = max( at * sign( along ), 0. ) * abs( along ); at += far * sign( along ); vFade = fade;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( at.x * .5, 0., at.y * .5, 1. );
}`,
    fragmentShader: `uniform float contact; varying float vFade; varying vec2 at, along;
void main() {
  float dark = contact * smoothstep( 1., .42, length( at ) ), reach = dot( along, along );
  if ( reach > .001 ) { float t = clamp( dot( at, along ) / reach, 0., 1. ); dark = 1. - ( 1. - dark ) * ( 1. - ${CAST_DARK} * smoothstep( .85, .25, length( at - along * t ) ) * ( 1. - .55 * t ) ); }
  gl_FragColor = vec4( .03, .035, .07, vFade * dark );
}`
  });
  const mesh = new THREE.InstancedMesh(geometry, material, ALL);
  mesh.name = 'contact'; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.raycast = () => {};
  return mesh;
}
// Where the lamp of a lighthouse is, and the light of each side's.
const LAMP_HIGH = .82, LAMP_LIGHT = [[1, .42, .1], [.3, .85, .72]] as const;

/** The 32 carvings. `place` says where every piece is, whether standing, moving or laid in its slot, and replaces what it was told before. */
export const createPieces = (THREE: Three, options: {textures: ChessTextures; shine?: Shine}) => toTheEnd(carveInSteps(THREE, options));
export function* carveInSteps(THREE: Three, {textures, shine = createShine(THREE)}: {textures: ChessTextures; shine?: Shine}) {
  const carved: {side: Side; kind?: Kind; part?: string; geometry: BufferGeometry}[] = []; let whole = false;
  try {
    for (const side of [0, 1] as const) for (const kind of KINDS) { carved.push({side, kind, geometry: yield* carve(THREE, side, kind)}); yield; }
    for (const cut of [anchor, mooringPost]) for (const side of [0, 1] as const) { carved.push({side, part: cut === anchor ? 'anchor' : 'post', geometry: yield* carve(THREE, side, KING, cut)}); yield; }
    whole = true;
  } finally { if (!whole) for (const {geometry} of carved) geometry.dispose(); }
  const group = new THREE.Group(), material = carvedMaterial(THREE, textures, shine), shadow = fadingShadow(THREE), contact = contactShadows(THREE, shine), glows = createGlows(THREE, MOST * 2, shine, 'beacons'), matrix = new THREE.Matrix4();
  group.name = 'pieces';
  const sets = carved.map(({side, kind, part = kind, geometry}) => {
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1), mesh = new THREE.InstancedMesh(geometry, material, MOST);
    geometry.setAttribute('fade', fade);
    Object.assign(mesh, {name: `${side ? 'dark' : 'light'}-${part}`, count: 0, castShadow: true, receiveShadow: true, customDepthMaterial: shadow});
    group.add(mesh);
    return {mesh, fade, faces: (geometry.index?.count ?? 0) / 3};
  });
  const [anchors, posts] = [sets.slice(-4, -2), sets.slice(-2)], contactFade = contact.geometry.getAttribute('fade'), ray = new THREE.Raycaster(), alone = new THREE.Mesh(sets[0].mesh.geometry, material);
  group.add(contact, glows.points); contact.count = 0;
  return {
    group,
    place(squares: readonly PieceAt[]) {
      for (const {mesh} of sets) mesh.count = 0;
      contact.count = 0; glows.start();
      for (const {side, kind, at: [x, y, z], lift, opacity, size = 1, anchor: down = 0} of squares) {
        const {mesh, fade} = sets[side * KINDS.length + kind - 1];
        if (!(opacity > 0) || mesh.count === MOST) continue;
        mesh.setMatrixAt(mesh.count, matrix.makeScale(size, size, size).setPosition(x, y + lift, z)); fade.setX(mesh.count++, opacity);
        if (kind === KING) {
          const [up, out] = lowered(down), isHung = up <= RIM - RING.up + RING.wide, drawn = Math.max(TAUT, clamp01((RIM - RING.up - RING.wide - up) / (RIM - HUNG.high - RING.wide)));
          const put = ({mesh, fade}: typeof sets[number], high: number, over: number, far: number) => { if (mesh.count === MOST) return; mesh.setMatrixAt(mesh.count, matrix.makeScale(size, size * high, size).setPosition(x, y + lift + over * size, z + far * size)); fade.setX(mesh.count++, opacity); };
          put(anchors[side], 1, up, out); if (isHung) put(posts[side], drawn, RIM * (1 - drawn), 0);
        }
        if (kind === ROOK) glows.put(x, y + lift + LAMP_HIGH * size, z, LAMP_LIGHT[side], opacity * .7, .5 * size);
        if (contact.count === ALL) continue;
        // Higher up, its shadow is wider and fainter.
        const wide = (kind === PAWN ? .84 : .98) * (1 + lift * .5) * size;
        contact.setMatrixAt(contact.count, matrix.makeScale(wide, HEIGHTS[kind] * size * 2 / wide, wide).setPosition(x, y + .004, z)); contactFade.setX(contact.count++, opacity / (1 + lift * 5));
      }
      for (const {mesh, fade} of sets) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = fade.needsUpdate = true; mesh.boundingSphere = null; }
      contact.instanceMatrix.needsUpdate = contactFade.needsUpdate = true; glows.finish();
    },
    /** How far along a line a carving is first met, as it is drawn, or null if it isn't. Asking all 32 takes well under a millisecond. */
    meets({side, kind, at: [x, y, z], lift}: Omit<PieceAt, 'opacity'>, from: readonly [number, number, number], way: readonly [number, number, number]): number | null {
      alone.position.set(x, y + lift, z); alone.updateMatrixWorld(); ray.ray.origin.set(...from); ray.ray.direction.set(...way).normalize();
      // A king is only asked about while the game goes on, and then his anchor is up.
      const met = [sets[side * KINDS.length + kind - 1], ...kind === KING ? [anchors[side]] : []].flatMap(({mesh}) => { alone.geometry = mesh.geometry; return ray.intersectObject(alone)[0]?.distance ?? []; });
      return met.length ? Math.min(...met) : null;
    },
    /** How many triangles the pieces now placed are made of, once each. */
    get triangles() { return sets.reduce((sum, {mesh, faces}) => sum + mesh.count * faces, contact.count * 2); },
    dispose() {
      group.removeFromParent();
      for (const mesh of [...sets.map(set => set.mesh), contact]) { mesh.geometry.dispose(); mesh.dispose(); }
      material.dispose(); shadow.dispose(); contact.material.dispose(); glows.points.geometry.dispose(); glows.points.material.dispose();
    }
  };
}
