// The opened box afloat as an island, with the sea, sky and far shores round it. The pieces are not here (see pieces.ts).
import type {BufferGeometry, Color, Object3D, Texture} from 'three';
import type {Square} from '../../../shared/chess/board.ts';
import {LAMP, type ChessLight} from '../../../shared/chess-light.ts';
import {BOX_COLOURS, ROSE, TILE, leafPlanks, type Plank} from '../../../shared/lakeside-chess.ts';
import {hash, stream} from '../scene/noise.ts';
import {BOX, MARKS, centreOf, slotOf} from './camera.ts';
import {Carver, LAMPLIT, LETTERS, PLACED, STAINED, carvedMaterial, compassRose, type ChessTextures, type Paint} from './finish.ts';
import {LAMPS, LANTERNS, createGlows, hangLanterns} from './lanterns.ts';
import type {Scenery} from './sight.ts';
import {toTheEnd} from './steps.ts';
import {buildWeather, createShine, fairLight, type Drawn, type Shine} from './weather.ts';

type Three = typeof import('three');

/** What is pointed out on the board. The swallow has marks of its own: `told` is round what it speaks of, and `reach` on the empty squares. */
export interface Marks {from: Square | null; quiet: Square[]; captures: Square[]; last: [Square, Square] | null; check: Square | null; cursor: Square | null; told?: Square[]; reach?: Square[]}

const MAHOGANY: Paint = {colour: BOX_COLOURS.mahogany, grain: .85, rough: .42}, BRASS: Paint = {colour: BOX_COLOURS.brass, metal: .75, rough: .32}, VELVET: Paint = {colour: BOX_COLOURS.velvet, rough: 1},
  HONEY: Paint = {colour: BOX_COLOURS.honey, grain: .75, rough: .5}, SEA_GREEN: Paint = {colour: BOX_COLOURS.seaGreen, grain: .75, rough: .5, glow: STAINED};
const PAINTS: Record<Plank['of'], Paint> = {mahogany: MAHOGANY, brass: BRASS, velvet: VELVET};

/** How the boards of the box lie: each is a plank with its grain along one axis. */
class Joiner {
  readonly carver: Carver;
  private readonly THREE: Three;
  private cut = 0;
  constructor(THREE: Three) { this.THREE = THREE; this.carver = new Carver(THREE); }
  plank([x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], paint: Paint, along: 'x' | 'z', shade = 1) {
    // Every plank comes from its own part of the tree.
    const n = this.cut++, u = hash(n, 1, 5), v = hash(n, 2, 5), geometry = new this.THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.carver.add(geometry, paint, {shade: () => shade, grain: (x, y, z) => along === 'x' ? [(z + y) * .6 + u, x * .12 + v] : [(x + y) * .6 + u, z * .12 + v]});
  }
}

function* buildBox(THREE: Three) {
  const joiner = new Joiner(THREE), {carver} = joiner, both = (each: (side: number) => void) => { each(-1); each(1); };
  // The leaves are cut as the box in the great cabin is, so the one can take the other's place.
  for (const leaf of [-1, 1] as const) {
    for (const {x, y, z, of, along} of leafPlanks(leaf)) joiner.plank(x, y, z, PAINTS[of], along);
    both(side => { const [x, y, z] = ROSE.at; carver.add(compassRose(THREE, ROSE.outer, ROSE.inner, ROSE.ridge).rotateX(-Math.PI / 2).translate(side * x, y, leaf * z), BRASS); });
    yield;
  }
  both(side => carver.add(new THREE.CylinderGeometry(.03, .03, .23, 8).rotateZ(Math.PI / 2).translate(side * 4.155, -.004, 0), BRASS));
  // A pressed hollow in the velvet for each lost piece.
  for (const side of [0, 1] as const) for (let i = 0; i < 16; i++) {
    const [x, y, z] = slotOf(side, i);
    carver.add(new THREE.CircleGeometry(.29, 24).rotateX(-Math.PI / 2).translate(x, y + .003, z), VELVET, {shade: i => i ? .66 : .88});
  }
  for (let at = 0; at < 64; at++) {
    const [x, , z] = centreOf(at), light = (at + (at >> 3)) % 2 === 1;
    joiner.plank([x - TILE, x + TILE], [-.05, 0], [z - TILE, z + TILE], light ? HONEY : SEA_GREEN, light ? 'z' : 'x', .95 + hash(at, 3, 5) * .09); if (at % 16 === 15) yield;
  }
  return yield* carver.steps();
}

// Files along light's edge and ranks up the left, all from one painted sheet.
function buildLetters(THREE: Three, map: Texture, {uniforms}: Shine) {
  const position: number[] = [], uv: number[] = [], normal: number[] = [], index: number[] = [], half = .19;
  [...LETTERS].forEach((_, i) => {
    const x = i < 8 ? i - 3.5 : -4.17, z = i < 8 ? 4.27 : 3.5 - (i - 8), column = i % 4, row = i >> 2, base = i * 4;
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { position.push(x + a * half, -.026, z + b * half); normal.push(0, 1, 0); uv.push((column + .5 + a * .44) / 4, 1 - (row + .5 + b * .44) / 4); }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1}));
  mesh.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <project_vertex>', `#include <project_vertex>\n${PLACED}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPlace;\n${LAMPS}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LAMPLIT}`);
  };
  mesh.material.customProgramCacheKey = () => 'chess-letters';
  return Object.assign(mesh, {name: 'letters', receiveShadow: true, renderOrder: 1});
}

// ——— Marks ———

const MARK = {from: 1, quiet: 2, capture: 4, last: 8, check: 16, cursor: 32, told: 64, reach: 128};
// All of them on one sheet over the board, drawn from an 8 × 8 picture of which square has which. Each has a shape of its own, so none rests on
// its colour: a ring, a dot, a broken ring, a wash with a line round it, a glow, four corners, and for the swallow a large diamond and a small one.
function buildMarks(THREE: Three) {
  const data = new Uint8Array(64 * 4), squares = Object.assign(new THREE.DataTexture(data, 8, 8), {name: 'chess-marks', needsUpdate: true});
  const material = new THREE.ShaderMaterial({
    name: 'chess-marks', uniforms: {squares: {value: squares}}, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'varying vec2 at; void main() { at = uv * 8.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
    fragmentShader: `uniform sampler2D squares; varying vec2 at; vec4 ink; float blur;
void lay( vec3 colour, float alpha ) { ink.rgb = mix( ink.rgb, colour, alpha / max( alpha + ink.a * ( 1. - alpha ), 1e-4 ) ); ink.a = alpha + ink.a * ( 1. - alpha ); }
float within( float d, float r ) { return 1. - smoothstep( r - blur, r + blur, d ); }
float band( float d, float r, float w ) { return within( abs( d - r ), w ); }
void main() {
  int bits = int( texelFetch( squares, ivec2( clamp( at, 0., 7.99 ) ), 0 ).r * 255. + .5 );
  if ( bits == 0 ) discard;
  vec2 q = fract( at ) - .5; float d = length( q ), side = max( abs( q.x ), abs( q.y ) );
  blur = max( length( fwidth( at ) ) * .5, .004 );
  const vec3 amber = vec3( 1., .56, .08 ), coral = vec3( .95, .1, .05 ), cream = vec3( 1., .9, .68 ), ink0 = vec3( .012, .016, .07 );
  if ( ( bits & ${MARK.last} ) != 0 ) { lay( amber, .34 * within( side, .49 ) ); lay( amber, .8 * band( side, .455, .014 ) ); }
  if ( ( bits & ${MARK.check} ) != 0 ) lay( coral, within( side, .49 ) * mix( .35, .95, smoothstep( .15, .5, d ) ) );
  if ( ( bits & ${MARK.from} ) != 0 ) { lay( amber, .3 * within( side, .49 ) ); lay( ink0, .5 * band( d, .43, .045 ) ); lay( vec3( 1., .66, .12 ), band( d, .43, .028 ) ); }
  if ( ( bits & ${MARK.quiet} ) != 0 ) { lay( ink0, .75 * within( d, ${MARKS.dot} ) ); lay( cream, within( d, .115 ) ); }
  if ( ( bits & ${MARK.capture} ) != 0 ) { float gap = smoothstep( ${MARKS.gap}, ${MARKS.gap} + blur * 3., min( abs( q.x ), abs( q.y ) ) ); lay( ink0, .55 * band( d, ${MARKS.ring}, ${MARKS.band} ) * gap ); lay( coral, band( d, ${MARKS.ring}, .042 ) * gap ); }
  float lozenge = abs( q.x ) + abs( q.y );
  if ( ( bits & ${MARK.told} ) != 0 ) { lay( amber, .3 * within( lozenge, .47 ) ); lay( ink0, .8 * band( lozenge, .47, .068 ) ); lay( vec3( 1., .72, .16 ), band( lozenge, .47, .04 ) ); }
  if ( ( bits & ${MARK.reach} ) != 0 ) { lay( ink0, .8 * band( lozenge, .3, .075 ) ); lay( vec3( 1., .72, .16 ), band( lozenge, .3, .042 ) ); }
  if ( ( bits & ${MARK.cursor} ) != 0 ) { float corner = smoothstep( .24, .24 + blur * 2., min( abs( q.x ), abs( q.y ) ) ); lay( ink0, .8 * band( side, .455, .042 ) * corner ); lay( vec3( 1. ), band( side, .455, .024 ) * corner ); }
  gl_FragColor = ink;
  #include <colorspace_fragment>
}`
  });
  const mesh = Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2).translate(0, .003, 0), material), {name: 'marks', visible: false, renderOrder: 2});
  const set = ({from, quiet, captures, last, check, cursor, told = [], reach = []}: Marks) => {
    data.fill(0);
    const put = (squares: readonly (Square | null)[], bit: number) => { for (const at of squares) if (at !== null) data[at * 4] |= bit; };
    put([from], MARK.from); put(quiet, MARK.quiet); put(captures, MARK.capture); put(last ?? [], MARK.last); put([check], MARK.check); put([cursor], MARK.cursor); put(told, MARK.told); put(reach, MARK.reach);
    squares.needsUpdate = true; mesh.visible = data.some(Boolean);
  };
  return {mesh, set, dispose() { squares.dispose(); }};
}

// ——— Far shores and passing ships ———

// A sheet over a grid of points. A thin one, such as a sail, is given a back as well.
export function loft(THREE: Three, across: number, along: number, point: (u: number, v: number) => readonly [number, number, number], back = false) {
  const position: number[] = [], index: number[] = [];
  for (let face = 0; face < (back ? 2 : 1); face++) {
    const base = position.length / 3;
    for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) position.push(...point(i / across, j / along));
    for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
      const a = base + j * (across + 1) + i, b = a + across + 1;
      index.push(...face ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]);
    }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
  return geometry;
}

// Where each far hill stands and how high it is. Of the 36 parts it would have all round, it has only those that can be seen from the board or above it, and one
// more at either end: from which to which, counted from the one that faces the board. Their flanks are uneven, so it isn't the same for all.
const SHORES = [
  [-58, -88, 15, -13, 14], [-20, -122, 20, -10, 8], [62, -92, 18, -14, 12], [96, -56, 11, -16, 13], [-112, -20, 14, -11, 13], [-84, 74, 17, -10, 14], [28, 116, 20, -12, 11], [104, 58, 14, -15, 12]
] as const;
function* buildShores(THREE: Three) {
  const carver = new Carver(THREE);
  for (const [i, [x, z, high, from, to]] of SHORES.entries()) {
    const random = stream(63, i), phase = [random() * 6, random() * 6, random() * 6], wide = high * (1.7 + random() * .7);
    const first = Math.round(Math.atan2(-z, x) / Math.PI * 18) + from, parts = to - from + 1, hill = loft(THREE, parts, 8, (u, v) => {
      const a = (first + u * parts) / 18 * Math.PI, t = 1 - v, ridge = 1 + (.22 * Math.sin(a * 3 + phase[0]) + .12 * Math.sin(a * 7 + phase[1]) + .06 * Math.sin(a * 13 + phase[2] + t * 9)) * Math.min(1, t * 2.5);
      return [x - Math.cos(a) * wide * t * ridge, BOX.sea - .5 + high * (1 - t ** .74) + high * .05 * Math.sin(a * 5 + t * 11 + phase[1]) * t, z + Math.sin(a) * wide * t * ridge];
    });
    carver.add(hill, {colour: i % 2 ? 0x7fa79c : 0x6f9c92, rough: 1}); yield;
  }
  return yield* carver.steps();
}

/** A three-master a unit long, its bow towards -z. */
function* buildShip(THREE: Three) {
  const carver = new Carver(THREE), wood: Paint = {colour: 0x8a4526, rough: .7}, pole: Paint = {colour: 0xc89a55, rough: .6}, sail: Paint = {colour: 0xfff2dc, rough: .95}, flag: Paint = {colour: 0xd8432f, rough: .9};
  const beam = (t: number) => .2 * Math.sin(Math.PI * Math.min(1, .16 + t * .88)) ** .7 * (t > .985 ? .6 : 1) + .001;
  const top = (t: number) => .18 * (1 + .42 * (Math.abs(t - .5) * 2) ** 2.4 + (t < .3 ? .75 * Math.min(1, (.3 - t) / .06) : 0));
  carver.add(loft(THREE, 10, 20, (u, t) => { const v = u * 2 - 1; return [beam(t) * v, top(t) - (top(t) + .03) * (1 - Math.abs(v) ** 2.6), .46 - .92 * t]; }, true), wood);
  carver.add(loft(THREE, 1, 20, (u, t) => [beam(t) * (1 - u * 2) * .97, top(t) - .025, .46 - .92 * t]), pole);
  const rod = (from: readonly [number, number, number], to: readonly [number, number, number], r: number) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a), matrix = new THREE.Matrix4().compose(a.add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), new THREE.Vector3(1, 1, 1));
    carver.add(new THREE.CylinderGeometry(r * .7, r, way.length(), 5, 1, true), pole, {matrix});
  };
  for (const [z, high, yards] of [[-.25, .98, [[.55, .43, .27], [.8, .34, .2], [.96, .2, .13]]], [0, 1.3, [[.62, .5, .32], [.95, .42, .28], [1.2, .27, .2]]], [.24, .96, [[.6, .36, .23], [.86, .26, .19]]]] as const) {
    rod([0, .1, z], [0, high, z], .014);
    for (const [y, wide, tall] of yards) {
      rod([-wide * .56, y, z - .015], [wide * .56, y, z - .015], .008);
      carver.add(loft(THREE, 6, 5, (u, v) => { const a = u * 2 - 1; return [-a * wide / 2 * (1.08 - .16 * v), y - tall * (1 - v), z - .02 - .055 * Math.sin(Math.PI * (v * .85 + .1)) * (1 - .5 * a * a)]; }, true), sail);
    }
    carver.add(loft(THREE, 1, 1, (u, v) => [0, high - .07 + v * .07 * (1 - u) + .03 * u, z + u * .18], true), flag);
  }
  rod([0, .2, -.42], [0, .34, -.72], .012);
  carver.add(loft(THREE, 1, 4, (u, v) => [.03 * Math.sin(Math.PI * v), .24 + (.56 * v) * (1 - u), -.62 + .35 * v + u * .1 * (1 - v)], true), sail); yield;
  return yield* carver.steps();
}
// Each sails a wide ring round the board, inside the shores and always bow first, one each way. A round takes over half an hour.
const PASSING = [{away: 64, from: -.5, scale: 8, speed: .16}, {away: 56, from: .87, scale: 6.5, speed: -.12}] as const;

// ——— All together ———

function* buildLanterns(THREE: Three) { const carver = new Carver(THREE); hangLanterns(THREE, carver); return yield* carver.steps(); }
const [WICK, GLOW] = [LAMP.map(v => v * .9), .62];

/**
 * The world without its pieces. `light` says what time and weather it is, for everything that wears the same `shine`. Its one sun casts shadows on
 * the full tier only. `update` takes the shared motion clock, and holding that clock still holds the sea, the ships and the flames still too.
 */
export const createIsland = (THREE: Three, options: {tier: string; textures: ChessTextures; shine?: Shine}) => toTheEnd(islandInSteps(THREE, options));
export function* islandInSteps(THREE: Three, {tier, textures, shine = createShine(THREE)}: {tier: string; textures: ChessTextures; shine?: Shine}) {
  const cut: BufferGeometry[] = []; let whole = false;
  try { for (const build of [buildBox, buildShores, buildShip, buildLanterns]) cut.push(yield* build(THREE)); whole = true; } finally { if (!whole) for (const geometry of cut) geometry.dispose(); }
  const [boards, hills, hull, lamps] = cut, scene = new THREE.Scene(), material = carvedMaterial(THREE, textures, shine), burning = carvedMaterial(THREE, textures, shine, shine.uniforms.lanterns), fog = new THREE.Fog(0, 60, 330);
  const carved = (geometry: BufferGeometry, name: string, worn = material) => { const mesh = Object.assign(new THREE.Mesh(geometry, worn), {name}); scene.add(mesh); return mesh; };
  scene.name = 'chess'; scene.fog = fog;

  const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight(), {shadow} = sun;
  shadow.mapSize.set(2048, 2048); shadow.radius = 4; shadow.bias = -.0004; shadow.normalBias = .02; shadow.intensity = .82;
  Object.assign(shadow.camera, {left: -7, right: 7, top: 6.6, bottom: -6.6, near: 4, far: 28});
  scene.add(sun, sky);

  const box = carved(boards, 'box'); box.castShadow = box.receiveShadow = true;
  const shores = carved(hills, 'shores'), ray = new THREE.Raycaster(); carved(lamps, 'lanterns', burning).raycast = () => {};
  const ships = PASSING.map(({scale}, i) => { const ship = carved(hull, `ship-${i}`); ship.scale.setScalar(scale); return ship; }), glows = createGlows(THREE, LANTERNS.length + ships.length, shine, 'glows');
  const weather = buildWeather(THREE, {water: textures.water, tier, shine}), marks = buildMarks(THREE), letters = textures.letters && buildLetters(THREE, textures.letters, shine);
  scene.add(weather.sky, weather.stars, weather.sea, marks.mesh, glows.points); if (letters) scene.add(letters);

  let lit = fairLight(); const horizon = new THREE.Color(), open = new THREE.Color();
  /** Everything takes its light from this, at once. `blown` is how far the wind has carried the clouds by now (integratedWind). */
  const light = (to: ChessLight, blown = 0) => {
    lit = to; shine.set(to); weather.drift(blown);
    sun.position.set(...to.keyAt).multiplyScalar(16); sun.color.setRGB(...to.key); sun.intensity = to.strength;
    sky.color.setRGB(...to.above); sky.groundColor.setRGB(...to.below); sky.intensity = to.fill; fog.color.setRGB(...to.mist); fog.far = to.haze;
    horizon.setRGB(...to.mist); open.setRGB(...to.deep).lerp(shine.uniforms.shallow.value, .45);
  };
  const update = (seconds: number) => {
    shine.uniforms.seconds.value = seconds; glows.start();
    for (const [i, [x, y, z]] of LANTERNS.entries()) glows.put(x, y, z, WICK, 1 + .06 * Math.sin(seconds * 2.3 + i * 1.9) + .04 * Math.sin(seconds * 5.1 + i), GLOW);
    for (const [i, {away, from, speed, scale}] of PASSING.entries()) {
      const a = from + seconds * speed / away, ahead = Math.sign(speed), {position, rotation} = ships[i];
      position.set(Math.sin(a) * away, BOX.sea - .1 + .12 * Math.sin(seconds * .6 + i * 2) * shine.uniforms.swell.value, -Math.cos(a) * away);
      rotation.set(0, Math.atan2(-Math.cos(a) * ahead, -Math.sin(a) * ahead), .025 * Math.sin(seconds * .5 + i) * shine.uniforms.swell.value);
      // The lantern at her stern, which is at the other end from her bow.
      glows.put(position.x + Math.sin(rotation.y) * scale * .45, position.y + scale * .36, position.z + Math.cos(rotation.y) * scale * .45, WICK, 1, 1.7);
    }
    glows.finish();
  };
  let casting = true, drawnAs = tier;
  const resize = (next: string) => {
    drawnAs = next; sun.castShadow = casting && next === 'full'; shine.painted = !sun.castShadow; shine.set(lit);
    if (!sun.castShadow) { shadow.map?.dispose(); shadow.map = null; }
    weather.resize(next);
  };
  /** One colour in the place of a shader that won't run. It goes on following the hour. */
  const flatten = (mesh: Drawn, color: Color, fogged: boolean) => { mesh.material.dispose(); mesh.material = Object.assign(new THREE.MeshBasicMaterial({side: THREE.DoubleSide, fog: fogged, depthWrite: fogged}), {color}); };
  /** Does without the shaders of these materials: the sky and the sea are plain, and what only adds to the picture goes. Throws if nobody could play without them. */
  const without = (lost: ReadonlySet<unknown>) => {
    const gone: Object3D[] = [];
    scene.traverse(part => {
      if (!(part instanceof THREE.Mesh || part instanceof THREE.Points)) return;
      // With no shadow cast, the painted ones do.
      if (lost.has(part.customDepthMaterial)) { casting = false; part.customDepthMaterial = undefined; }
      if (lost.has(part.material)) if (part.material instanceof THREE.MeshStandardMaterial || part === marks.mesh) throw new Error('The chess board cannot be drawn.'); else gone.push(part);
    });
    for (const part of gone) if (part === weather.sky) { flatten(weather.sky, horizon, false); weather.sky.renderOrder = -1; } else if (part === weather.sea) flatten(weather.sea, open, true); else part.removeFromParent();
    resize(drawnAs);
  };

  light(lit); resize(tier); update(0);
  const isShown = (mesh: Drawn) => mesh.material instanceof THREE.ShaderMaterial;
  return {
    /** What there is of the night and the weather, wherever the camera looks. What of it is in the picture is worked out in sight.ts. */
    get seen(): Scenery {
      const {lanterns, rain, stars, moon, moonAt, clouds} = lit;   // under a cover of cloud as thick as that of rain, only a few faint stars are left
      return {lanterns: lanterns > .05, rain: rain > .02 && isShown(weather.sea) ? rain : 0, stars: stars > .3 && clouds[3] < .3 && weather.stars.parent !== null, moon: moon > .1 && moonAt[1] > .02 && isShown(weather.sky) ? moonAt : null, clearTowards: weather.clearTowards, hillTowards(eye, way) { ray.ray.origin.set(...eye); ray.ray.direction.set(...way).normalize(); return ray.intersectObject(shores).length > 0; }};
    },
    /** What the box wears, for whatever stands on it. */
    scene, material, mark: marks.set, resize, update, light, without,
    dispose() {
      for (const geometry of cut) geometry.dispose();
      for (const made of [weather.sky, weather.stars, weather.sea, glows.points, marks.mesh, ...letters ? [letters] : []]) { made.geometry.dispose(); made.material.dispose(); }
      material.dispose(); burning.dispose(); marks.dispose(); sun.dispose(); scene.clear();
    }
  };
}
