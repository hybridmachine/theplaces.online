// The opened box afloat as an island, with the sea, sky and far shores round it. The pieces are not here (see pieces.ts).
import type {BufferGeometry, Texture} from 'three';
import type {Square} from '../../../shared/chess/board.ts';
import {hash, stream} from '../scene/noise.ts';
import {BOX, centreOf, slotOf} from './camera.ts';
import {Carver, DAYLIGHT, LETTERS, SKY, carvedMaterial, compassRose, skyUniforms, type ChessTextures, type Paint} from './finish.ts';

type Three = typeof import('three');

/** What is pointed out on the board. */
export interface Marks {from: Square | null; quiet: Square[]; captures: Square[]; last: [Square, Square] | null; check: Square | null; cursor: Square | null}

const MAHOGANY: Paint = {colour: 0x8a4029, grain: .85, rough: .42}, BRASS: Paint = {colour: 0xe8b04a, metal: .75, rough: .32}, VELVET: Paint = {colour: 0x988450, rough: 1},
  HONEY: Paint = {colour: 0xe6bf85, grain: .75, rough: .5}, SEA_GREEN: Paint = {colour: 0x5a8a8c, grain: .75, rough: .5};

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

// Half a square, short of the join; then, from the middle outwards, where the velvet begins and ends, and how far along the box it runs.
const TILE = .492, EDGE = 4.34, WALL = 5.42, PILLOW = 4.18;

function buildBox(THREE: Three) {
  const joiner = new Joiner(THREE), {carver} = joiner, both = (each: (side: number) => void) => { each(-1); each(1); };
  const span = (side: number, a: number, b: number): readonly [number, number] => side > 0 ? [a, b] : [-b, -a];
  // Two leaves, with a hair's breadth between them at the hinge.
  both(s => {
    const leaf = (a: number, b: number) => span(s, a, b), {x, z, lip, bottom, velvet} = BOX, floor = velvet - .02;
    joiner.plank([-x, x], [bottom, floor], leaf(.008, z), MAHOGANY, 'x');
    joiner.plank([-EDGE, EDGE], [floor, -.03], leaf(.008, z - .1), MAHOGANY, 'x');
    joiner.plank([-x, x], [floor, lip], leaf(z - .1, z), MAHOGANY, 'x');
    both(side => {
      joiner.plank(span(side, WALL, x), [floor, lip], leaf(.008, z - .1), MAHOGANY, 'z');
      joiner.plank(span(side, EDGE, WALL), [floor, -.03], leaf(PILLOW, z - .1), MAHOGANY, 'x');
      joiner.plank(span(side, EDGE, WALL), [floor, -.03], leaf(.008, .05), MAHOGANY, 'x');
      joiner.plank(span(side, EDGE, WALL), [floor, velvet], leaf(.05, PILLOW), VELVET, 'z');
      // Brass: a hinge plate on each leaf inside and out, a cap on the outer corner and a star beside it.
      joiner.plank(span(side, 4.04, 4.31), [-.03, -.012], leaf(.02, .27), BRASS, 'x');
      joiner.plank(span(side, WALL - .012, x + .012), [lip, lip + .012], leaf(.02, .4), BRASS, 'z');
      joiner.plank(span(side, x - .34, x + .014), [bottom + .16, lip + .014], leaf(z - .012, z + .014), BRASS, 'x');
      joiner.plank(span(side, x - .012, x + .014), [bottom + .16, lip + .014], leaf(z - .34, z), BRASS, 'x');
      // Eight points, let into the corner of the rim.
      carver.add(compassRose(THREE, .165, .05, .02).rotateX(-Math.PI / 2).translate(side * (EDGE + WALL) / 2, -.03, s * (PILLOW + z - .1) / 2), BRASS);
    });
  });
  both(side => carver.add(new THREE.CylinderGeometry(.03, .03, .27, 8).rotateZ(Math.PI / 2).translate(side * 4.175, -.004, 0), BRASS));
  // A pressed hollow in the velvet for each lost piece.
  for (const side of [0, 1] as const) for (let i = 0; i < 16; i++) {
    const [x, y, z] = slotOf(side, i);
    carver.add(new THREE.CircleGeometry(.29, 24).rotateX(-Math.PI / 2).translate(x, y + .003, z), VELVET, {shade: i => i ? .66 : .88});
  }
  for (let at = 0; at < 64; at++) {
    const [x, , z] = centreOf(at), light = (at + (at >> 3)) % 2 === 1;
    joiner.plank([x - TILE, x + TILE], [-.05, 0], [z - TILE, z + TILE], light ? HONEY : SEA_GREEN, light ? 'z' : 'x', .95 + hash(at, 3, 5) * .09);
  }
  return carver.build();
}

// Files along light's edge and ranks up the left, all from one painted sheet.
function buildLetters(THREE: Three, map: Texture) {
  const position: number[] = [], uv: number[] = [], normal: number[] = [], index: number[] = [], half = .19;
  [...LETTERS].forEach((_, i) => {
    const x = i < 8 ? i - 3.5 : -4.17, z = i < 8 ? 4.27 : 3.5 - (i - 8), column = i % 4, row = i >> 2, base = i * 4;
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { position.push(x + a * half, -.026, z + b * half); normal.push(0, 1, 0); uv.push((column + .5 + a * .44) / 4, 1 - (row + .5 + b * .44) / 4); }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1}));
  return Object.assign(mesh, {name: 'letters', receiveShadow: true, renderOrder: 1});
}

// ——— Marks ———

const MARK = {from: 1, quiet: 2, capture: 4, last: 8, check: 16, cursor: 32};
// All of them on one sheet over the board, drawn from an 8 × 8 picture of which square has which. Each has a shape of its own, so none rests on
// its colour: a ring, a dot, a broken ring, a wash with a line round it, a glow, and four corners.
function buildMarks(THREE: Three) {
  const data = new Uint8Array(64 * 4), squares = Object.assign(new THREE.DataTexture(data, 8, 8), {name: 'chess-marks', needsUpdate: true});
  const material = new THREE.ShaderMaterial({
    uniforms: {squares: {value: squares}}, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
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
  if ( ( bits & ${MARK.quiet} ) != 0 ) { lay( ink0, .75 * within( d, .15 ) ); lay( cream, within( d, .115 ) ); }
  if ( ( bits & ${MARK.capture} ) != 0 ) { float gap = smoothstep( .1, .1 + blur * 3., min( abs( q.x ), abs( q.y ) ) ); lay( ink0, .55 * band( d, .445, .058 ) * gap ); lay( coral, band( d, .445, .042 ) * gap ); }
  if ( ( bits & ${MARK.cursor} ) != 0 ) { float corner = smoothstep( .24, .24 + blur * 2., min( abs( q.x ), abs( q.y ) ) ); lay( ink0, .8 * band( side, .455, .042 ) * corner ); lay( vec3( 1. ), band( side, .455, .024 ) * corner ); }
  gl_FragColor = ink;
  #include <colorspace_fragment>
}`
  });
  const mesh = Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2).translate(0, .003, 0), material), {name: 'marks', visible: false, renderOrder: 2});
  const set = ({from, quiet, captures, last, check, cursor}: Marks) => {
    data.fill(0);
    const put = (squares: readonly (Square | null)[], bit: number) => { for (const at of squares) if (at !== null) data[at * 4] |= bit; };
    put([from], MARK.from); put(quiet, MARK.quiet); put(captures, MARK.capture); put(last ?? [], MARK.last); put([check], MARK.check); put([cursor], MARK.cursor);
    squares.needsUpdate = true; mesh.visible = data.some(Boolean);
  };
  return {mesh, set, dispose() { squares.dispose(); }};
}

// ——— Sea and sky ———

const detailOf = (tier: string) => tier === 'full' ? 2 : tier === 'light' ? 1 : 0;

function buildSea(THREE: Three, water: Texture | null, tier: string) {
  const colour = (hex: number) => ({value: new THREE.Color(hex)});
  const material = new THREE.ShaderMaterial({
    defines: {DETAIL: detailOf(tier), ...water ? {CHESS_WATER: ''} : {}},
    uniforms: {...skyUniforms(THREE), water: {value: water}, seconds: {value: 0}, deep: colour(DAYLIGHT.deep), shallow: colour(DAYLIGHT.shallow)},
    vertexShader: 'varying vec3 world; void main() { world = ( modelMatrix * vec4( position, 1. ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( world, 1. ); }',
    fragmentShader: `varying vec3 world; uniform sampler2D water; uniform float seconds; uniform vec3 deep, shallow;
${SKY}
float fromBox( vec2 p ) { vec2 q = abs( p ) - vec2( ${BOX.x.toFixed(2)}, ${BOX.z.toFixed(2)} ); return length( max( q, 0. ) ); }
void main() {
  vec2 p = world.xz; vec3 ray = world - cameraPosition; float far = length( ray ), shoal = .5, height = .5; ray /= far;
  vec3 up = vec3( 0., 1., 0. );
#ifdef CHESS_WATER
  vec2 drift = seconds * vec2( .0065, .004 );
  vec4 swell = texture2D( water, p * .047 + drift );
  vec2 slope = ( swell.rg - .5 ) * .8; height = swell.b;
  // The same patches at two sizes, bent by the swell so that their edges wander.
  shoal = texture2D( water, p * .016 + drift * .25 + slope * .12 ).a * .6 + texture2D( water, p * .043 - drift * .4 + slope * .2 ).a * .4;
#if DETAIL > 0
  vec4 ripple = texture2D( water, p * .15 - drift * 2.1 + .37 ); slope += ( ripple.rg - .5 ) * .9; height = mix( height, ripple.b, .45 );
#endif
#if DETAIL > 1
  slope += ( texture2D( water, p.yx * .43 + drift * 4. ).rg - .5 ) * .8 + ( texture2D( water, p * 1.27 - drift * 9. ).rg - .5 ) * .6;
#endif
  slope *= 1.1 / ( 1. + far * .03 );
  up = normalize( vec3( - slope.x, 1., - slope.y ) );
#endif
  vec3 colour = mix( deep, shallow, smoothstep( .33, .68, shoal + ( height - .5 ) * .7 ) );
  colour *= .68 + .65 * height;
  // The box darkens the water beside it, most on the side away from the sun, and the sea breaks along it in a thin line.
  float beside = fromBox( p ), shaded = fromBox( p + sunAt.xz / sunAt.y * .75 );
  colour *= mix( .5, 1., smoothstep( 0., .9, shaded ) ) * mix( .72, 1., smoothstep( 0., 1.5, beside ) );
  vec3 mirrored = reflect( ray, up ); mirrored.y = abs( mirrored.y ) + .015;
  float fresnel = .025 + .975 * pow( 1. - max( dot( - ray, up ), 0. ), 5. );
  colour = mix( colour, skyTowards( mirrored ), clamp( fresnel, 0., 1. ) );
  colour += sunColour * pow( max( dot( mirrored, sunAt ), 0. ), 110. ) * .75;
#ifdef CHESS_WATER
  float lap = .22 * height + .03 * sin( seconds * .9 + ( p.x + p.y ) * 1.7 );
  colour = mix( colour, vec3( .62, .85, .8 ), .55 * ( 1. - smoothstep( .01, .05, abs( beside - lap ) ) ) * smoothstep( .42, .62, height ) );
#endif
  colour = mix( colour, skyTowards( normalize( vec3( ray.x, .01, ray.z ) ) ), smoothstep( 40., 210., far ) );
  gl_FragColor = vec4( colour, 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  return Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(520, 520).rotateX(-Math.PI / 2).translate(0, BOX.sea, 0), material), {name: 'sea'});
}

function buildSky(THREE: Three, water: Texture | null) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, defines: water ? {CHESS_WATER: ''} : {}, uniforms: {...skyUniforms(THREE), water: {value: water}, seconds: {value: 0}},
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
    fragmentShader: `varying vec3 way; uniform sampler2D water; uniform float seconds;
${SKY}
void main() {
  vec3 d = normalize( way ), colour = skyTowards( d );
#ifdef CHESS_WATER
  vec2 q = d.xz / ( max( d.y, 0. ) + .16 ) * .085 + seconds * .0004;
  float thick = texture2D( water, q ).a * .7 + texture2D( water, q * 2.7 + .4 ).a * .3, lit = texture2D( water, q + sunAt.xz * .012 ).a;
  float cloud = smoothstep( .46, .66, thick ) * smoothstep( .015, .2, d.y );
  colour = mix( colour, mix( skyMiddle * 1.08 + sunColour * .12, mix( skyTop, skyMiddle, .55 ) * .82, smoothstep( .42, .72, lit ) ), cloud );
#endif
  colour += sunColour * smoothstep( .9986, .9993, dot( d, sunAt ) ) * 3.;
  gl_FragColor = vec4( colour, 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  return Object.assign(new THREE.Mesh(new THREE.SphereGeometry(255, 32, 20), material), {name: 'sky', renderOrder: -1});
}

// ——— Far shores and passing ships ———

// A sheet over a grid of points. A thin one, such as a sail, is given a back as well.
function loft(THREE: Three, across: number, along: number, point: (u: number, v: number) => readonly [number, number, number], back = false) {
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

const SHORES = [[-58, -88, 15], [-20, -122, 20], [62, -92, 18], [96, -56, 11], [-112, -20, 14], [-84, 74, 17], [28, 116, 20], [104, 58, 14]] as const;
function buildShores(THREE: Three) {
  const carver = new Carver(THREE);
  for (const [i, [x, z, high]] of SHORES.entries()) {
    const random = stream(63, i), phase = [random() * 6, random() * 6, random() * 6], wide = high * (1.7 + random() * .7);
    const hill = loft(THREE, 36, 8, (u, v) => {
      const a = u * Math.PI * 2, t = 1 - v, ridge = 1 + (.22 * Math.sin(a * 3 + phase[0]) + .12 * Math.sin(a * 7 + phase[1]) + .06 * Math.sin(a * 13 + phase[2] + t * 9)) * Math.min(1, t * 2.5);
      return [x - Math.cos(a) * wide * t * ridge, BOX.sea - .5 + high * (1 - t ** .74) + high * .05 * Math.sin(a * 5 + t * 11 + phase[1]) * t, z + Math.sin(a) * wide * t * ridge];
    });
    carver.add(hill, {colour: i % 2 ? 0x7fa79c : 0x6f9c92, rough: 1});
  }
  return carver.build();
}

/** A three-master a unit long, its bow towards -z. */
function buildShip(THREE: Three) {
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
  carver.add(loft(THREE, 1, 4, (u, v) => [.03 * Math.sin(Math.PI * v), .24 + (.56 * v) * (1 - u), -.62 + .35 * v + u * .1 * (1 - v)], true), sail);
  return carver.build();
}
// Each sails a wide ring round the board, inside the shores and always bow first, one each way. A round takes over half an hour.
const PASSING = [{away: 64, from: -.5, scale: 8, speed: .16}, {away: 56, from: .87, scale: 6.5, speed: -.12}] as const;

// ——— All together ———

/**
 * The world without its pieces. Its one sun casts shadows on the full tier only. `update` takes the shared motion clock, and holding that
 * clock still holds the sea and the ships still too.
 */
export function createIsland(THREE: Three, {tier, textures}: {tier: string; textures: ChessTextures}) {
  const scene = new THREE.Scene(), material = carvedMaterial(THREE, textures), geometries: BufferGeometry[] = [];
  const carved = (geometry: BufferGeometry, name: string) => { geometries.push(geometry); const mesh = Object.assign(new THREE.Mesh(geometry, material), {name}); scene.add(mesh); return mesh; };
  scene.name = 'chess'; scene.fog = new THREE.Fog(new THREE.Color(DAYLIGHT.middle).lerp(new THREE.Color(DAYLIGHT.top), .35), 60, 330);

  const {sun: way, sunColour, sunStrength, above, below, fill} = DAYLIGHT, sun = new THREE.DirectionalLight(sunColour, sunStrength), {shadow} = sun;
  sun.position.set(...way as [number, number, number]).normalize().multiplyScalar(16);
  shadow.mapSize.set(2048, 2048); shadow.radius = 4; shadow.bias = -.0004; shadow.normalBias = .02; shadow.intensity = .82;
  Object.assign(shadow.camera, {left: -7, right: 7, top: 6.6, bottom: -6.6, near: 4, far: 28});
  scene.add(sun, new THREE.HemisphereLight(above, below, fill));

  const box = carved(buildBox(THREE), 'box'); box.castShadow = box.receiveShadow = true;
  carved(buildShores(THREE), 'shores');
  const hull = buildShip(THREE), ships = PASSING.map(({scale}, i) => { const ship = carved(hull, `ship-${i}`); ship.scale.setScalar(scale); return ship; });
  const sea = buildSea(THREE, textures.water, tier), sky = buildSky(THREE, textures.water), marks = buildMarks(THREE), letters = textures.letters && buildLetters(THREE, textures.letters);
  scene.add(sky, sea, marks.mesh); if (letters) scene.add(letters);

  const update = (seconds: number) => {
    sea.material.uniforms.seconds.value = sky.material.uniforms.seconds.value = seconds;
    for (const [i, {away, from, speed}] of PASSING.entries()) {
      const a = from + seconds * speed / away, ahead = Math.sign(speed);
      ships[i].position.set(Math.sin(a) * away, BOX.sea - .1 + .12 * Math.sin(seconds * .6 + i * 2), -Math.cos(a) * away);
      ships[i].rotation.set(0, Math.atan2(-Math.cos(a) * ahead, -Math.sin(a) * ahead), .025 * Math.sin(seconds * .5 + i));
    }
  };
  const resize = (next: string) => {
    sun.castShadow = next === 'full';
    if (!sun.castShadow) { shadow.map?.dispose(); shadow.map = null; }
    if (sea.material.defines.DETAIL !== detailOf(next)) { sea.material.defines.DETAIL = detailOf(next); sea.material.needsUpdate = true; }
  };
  resize(tier); update(0);
  return {
    scene, mark: marks.set, resize, update,
    dispose() {
      for (const geometry of new Set(geometries)) geometry.dispose();
      for (const mesh of [sea, sky, marks.mesh, ...letters ? [letters] : []]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      material.dispose(); marks.dispose(); sun.dispose(); scene.clear();
    }
  };
}
