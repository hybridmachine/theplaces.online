// The lanterns that hang round the outside of the rim and are lit at dusk. Their light is painted: a few lines for the shaders of whatever it falls on,
// and a soft glow in the air round each flame. The lighthouses on the board have that glow too.
import type {BufferAttribute, BufferGeometry} from 'three';
import {LAMP} from '../../../shared/chess-light.ts';
import {BOX, BOX_COLOURS} from '../../../shared/lakeside-chess.ts';
import {smooth} from '../../../shared/world.ts';
import type {Carver, Paint} from './finish.ts';
import type {Shine} from './weather.ts';

type Three = typeof import('three');

const OUT = .17, IN = .27, HIGH = 0;
/**
 * The middle of each flame. They hang beyond the rim and hardly rise above it, one by each corner and one in the middle of each side, where nothing
 * stands behind them: neither a letter nor a slot. So they never come between the eye and the game.
 */
export const LANTERNS: readonly (readonly [number, number, number])[] = [[1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0]].map(([x, z]) => [x * (z ? BOX.x - IN : BOX.x + OUT), HIGH, z * (z ? BOX.z + OUT : 0)] as const);

// How their light falls off, and how strong it is.
const FALL = .3, REACH = 4;
// The wood right beside one is given less than that, since otherwise the red rim would shine brighter than the flames.
const BESIDE = {least: .45, from: .9, to: 2.2};
const float = (v: number) => v.toFixed(4);
/** What the lanterns' light does. `lampLight` is what falls on a point that faces `n`, and `lampsOnWater` how they shine in the sea. */
export const LAMPS = `uniform float lanterns;
const vec3 LAMP = vec3( ${LAMP.map(float).join(', ')} );
const vec3 HUNG[ ${LANTERNS.length} ] = vec3[ ${LANTERNS.length} ]( ${LANTERNS.map(at => `vec3( ${at.map(float).join(', ')} )`).join(', ')} );
vec3 lampLight( vec3 at, vec3 n ) {
  float sum = 0.;
  for ( int i = 0; i < ${LANTERNS.length}; i ++ ) { vec3 to = HUNG[ i ] + vec3( 0., .9, 0. ) - at; float d = dot( to, to ); sum += max( .5 + .5 * dot( n, to ) * inversesqrt( d ), 0. ) / ( 1. + d * ${FALL} ) * mix( ${BESIDE.least}, 1., smoothstep( ${float(BESIDE.from)}, ${float(BESIDE.to)}, sqrt( d ) ) ); }
  return LAMP * ( sum * ${REACH.toFixed(3)} * lanterns );
}
vec3 lampsOnWater( vec3 at, vec3 mirrored, float fresnel, float height, vec3 water ) {
  float pool = 0., shine = 0.;
  for ( int i = 0; i < ${LANTERNS.length}; i ++ ) {
    vec3 to = HUNG[ i ] - at; float d = dot( to, to ); pool += 1. / ( 1. + d * 2.4 );
    vec3 off = to - mirrored * max( dot( to, mirrored ), 0. ); shine += .012 / ( .012 + dot( off, off ) );
  }
  return LAMP * lanterns * ( ( water * 1.8 + .02 ) * pool * ( .4 + 1.2 * height ) + shine * ( .1 + fresnel ) );
}`;

/** The same sum as `lampLight`, for a point of the board that faces up. For the tests, which can't ask a shader. */
export const lampOnBoard = (x: number, z: number) => REACH * LANTERNS.reduce((sum, [a, b, c]) => { const [dx, dy, dz] = [a - x, b + .9, c - z], d = dx * dx + dy * dy + dz * dz, far = Math.sqrt(d); return sum + (.5 + .5 * dy / far) / (1 + d * FALL) * (BESIDE.least + (1 - BESIDE.least) * smooth(BESIDE.from, BESIDE.to, far)); }, 0);

const BRASS: Paint = {colour: BOX_COLOURS.brass, metal: .8, rough: .32}, GLASS: Paint = {colour: 0xffc46a, rough: .3, glow: 1.5};
/** Gathers all of them into one shape, for a material that glows only as they do. */
export function hangLanterns(THREE: Three, carver: Carver) {
  for (const [x, y, z] of LANTERNS) {
    const way = z ? Math.atan2(0, z) : Math.atan2(x, 0), add = (geometry: BufferGeometry, paint: Paint) => { carver.add(geometry.rotateY(way).translate(x, y, z), paint); };
    add(new THREE.CylinderGeometry(.052, .066, .15, 6, 1, true), GLASS);
    add(new THREE.ConeGeometry(.098, .075, 6, 1, false).translate(0, .112, 0), BRASS);
    add(new THREE.CylinderGeometry(.08, .062, .035, 6, 1, false).translate(0, -.092, 0), BRASS);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; add(new THREE.CylinderGeometry(.008, .008, .16, 3, 1, true).translate(Math.sin(a) * .068, 0, Math.cos(a) * .068), BRASS); }
    // An iron arm from the side of the box, which it hangs by.
    add(new THREE.BoxGeometry(.022, .022, .2).translate(0, -.12, -.09), BRASS);
  }
}

// ——— The glow in the air ———

/** A soft round glow for each flame, drawn towards the eye so that its own lamp doesn't cut it. `put` moves one and says how bright and wide it is. */
export function createGlows(THREE: Three, most: number, {uniforms}: Shine, name: string) {
  const geometry = new THREE.BufferGeometry(), position: BufferAttribute = new THREE.BufferAttribute(new Float32Array(most * 3), 3), look: BufferAttribute = new THREE.BufferAttribute(new Float32Array(most * 4), 4), high = {value: 1}, size = new THREE.Vector2();
  geometry.setAttribute('position', position); geometry.setAttribute('look', look); geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    name: 'chess-glows', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: {...uniforms, high},
    vertexShader: `attribute vec4 look; uniform float lanterns, high; varying vec3 colour;
void main() {
  vec4 seen = modelViewMatrix * vec4( position, 1. ); float far = length( seen.xyz ); colour = look.rgb * lanterns;
  gl_PointSize = lanterns > .004 ? 2. * look.w * projectionMatrix[ 1 ][ 1 ] * high / - seen.z : 0.; seen.xyz *= max( .3, 1. - .3 / far ); gl_Position = lanterns > .004 ? projectionMatrix * seen : vec4( 0., 0., 2., 1. );
}`,
    fragmentShader: `varying vec3 colour;
void main() {
  float d = length( gl_PointCoord - .5 ) * 2., k = max( 0., 1. - d ); gl_FragColor = vec4( colour * ( .17 * k * k + .5 * pow( k, 7. ) ), 1. );
  #include <colorspace_fragment>
}`
  });
  const points = Object.assign(new THREE.Points(geometry, material), {name, frustumCulled: false, renderOrder: 3}); let count = 0;
  points.raycast = () => {}; points.onBeforeRender = renderer => { high.value = renderer.getDrawingBufferSize(size).y / 2; };
  return {
    points,
    start() { count = 0; },
    put(x: number, y: number, z: number, [r, g, b]: readonly number[], strength: number, wide: number) { if (count === most) return; position.setXYZ(count, x, y, z); look.setXYZW(count++, r * strength, g * strength, b * strength, wide); },
    finish() { geometry.setDrawRange(0, count); position.needsUpdate = look.needsUpdate = true; }
  };
}
