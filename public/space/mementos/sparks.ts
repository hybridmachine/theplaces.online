// What marks an object: a warm light on whatever it lies on and a few golden motes that drift up from round it, one look for all
// twelve and for nothing else. Its shadow is drawn with them, so all that is not the object itself is one draw.
//
// For whatever draws the objects in a place:
// - One `Sparks` serves every place. Each mesh takes its `material` as it is, never one of the place's own: no light falls on it and
//   it doesn't go flat with the rest. Whoever made it disposes of it.
// - `sparkle` gives the geometry in the place's own space. Draw it after all that lies behind it: the motes write no depth, so a
//   window's view or a pane drawn later paints over them.
// - `time` is called once a frame with the seconds that place moves by, and how much sun there is, from 0 to 1, whatever the place.
//   When the seconds stand still the motes hang where they are.
// - Its program is made in a frame of its own, before an object needs it: see warming.ts.
import type * as THREE from 'three';
import type {Spot} from '../../../shared/mementos.ts';

/** Metres and seconds. The light goes out to `radius`, told in so many `ways`, and is as strong `beside`
 * the object where it has less room as where it has all of it; the motes come from between `from` and `to` of the
 * middle and rise so high. Between the `fades` all of it goes, so it is gone before the object is. Among patches of sun it has an `edge`,
 * faint from nearer than the first of the `edges` and full from beyond the second, where all of it is only a few dots across. */
export const SPARKS = Object.freeze({radius: .25, ways: 32, beside: .08, motes: 8, from: .1, to: .19, low: .03, rise: [.33, .45] as const, size: [.034, .052] as const, least: .0115, fades: [24, 34] as const, edge: [.55, 1] as const, edges: [1.6, 4] as const});
/** They repeat after this many seconds, in which each mote rises `RISES` times. */
export const LOOP = 55;
const RISES = 10;
const KEY = 'memento-sparks';

// Everything about how a mote moves, in numbers alone, so that test/memento-sparks.test.ts can work it out as the shader does. All of
// them rise at much the same pace from evenly spread starts, each a little ahead or behind by turns: so there are always some at every
// height, whenever they are stopped. Each sine turns a whole number of times in the loop.
const MOTION = `
  float p = fract( course.x + loop * ${RISES}. + .035 * sin( TAU * ( loop * 6. + course.w ) ) );
  float up = p * ( 1.3 - .3 * p );
  float seen = smoothstep( 0., .16, p ) * ( 1. - smoothstep( .6, 1., p ) );
  float east = up * .024 * sin( TAU * ( loop * 11. + course.w * 3. ) );
  float south = up * .024 * sin( TAU * ( loop * 8. + course.w * 5. ) );
  float wide = course.z * ( 1. - .4 * p );`;
// `shape` is where a corner is across its shadow, light or mote, which of those it is (0, 1, 2), and how much of it is left as it is
// taken away. `course` is a mote's start, rise, size and what sets it apart; `drift` how far it leans in as it rises, and
// then, alike for all that is drawn of one thing, how far the place lays patches of sun about it.
const VERTEX = `#define TAU 6.283185307179586
attribute vec4 shape, course; attribute vec3 drift; uniform float loop, sun; varying vec4 vShape; varying float vEdge;
#include <clipping_planes_pars_vertex>
void main() {
  vec3 at = position; vec2 corner = vec2( 0. ); vShape = shape;
  if ( shape.z > 1.5 ) {${MOTION}
    at += vec3( drift.x * up + east, course.y * up, drift.y * up + south );
    corner = shape.xy * wide; vShape.w *= seen;
  }
  vec4 mvPosition = modelViewMatrix * vec4( at, 1. ); float far = length( mvPosition.xyz );
  vShape.w *= 1. - smoothstep( ${SPARKS.fades.map(n => n.toFixed(1)).join(', ')}, far );
  vEdge = sun * drift.z * mix( ${SPARKS.edge.map(n => n.toFixed(2)).join(', ')}, smoothstep( ${SPARKS.edges.map(n => n.toFixed(1)).join(', ')}, far ) );
  // From across the yard a mote would be less than a dot, and is drawn a little larger than it is.
  mvPosition.xy += corner * clamp( ${SPARKS.least} * far / max( course.z, 1e-6 ), 1., 2.2 );
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;
// Each gives the light it adds and how much of what is behind it still shows. Partly covering, they show on a white cabinet, where
// light that is only added is lost, and are no brighter than their own gold on the darkest night.
// In parts of the Old Oak the sun lies on the boards in patches of the same yellow, as bright as anything can be drawn, and no more light
// would show on those. There each has a deeper amber glow `under` it, which its own light hides in the middle. It falls away evenly from
// there to nothing, or it would be a ring round each mote. It comes and goes with the sun. Anywhere else there is none, and all that is
// drawn is the light and the motes.
const fragment = (light: string, gold: string, pale: string, amber: string) => `varying vec4 vShape; varying float vEdge;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  float r = length( vShape.xy ), strength = 0., cover = 0., under = 0.; vec3 colour = vec3( 0. );
  if ( r >= 1. ) discard;
  if ( vShape.z < .5 ) cover = .55 * ( 1. - smoothstep( .35, 1., r ) );
  else if ( vShape.z < 1.5 ) { float k = 1. - r * r; strength = .86 * k * k * ( .45 + .55 * k ); cover = .5 * strength; colour = ${light}; under = k * k; }
  else { float core = 1. - smoothstep( .12, .42, r ), k = 1. - r; strength = max( core, .8 * k * k ); cover = .85 * strength; colour = mix( ${gold}, ${pale}, core ); under = k * k; }
  gl_FragColor = vec4( colour, 1. );
  #include <colorspace_fragment>
  under *= vEdge * ( 1. - cover );
  gl_FragColor = vec4( gl_FragColor.rgb * strength + linearToOutputTexel( vec4( ${amber}, 1. ) ).rgb * under, cover + under ) * vShape.w;
}`;

export interface Sparks {
  readonly material: THREE.Material;
  time(seconds: number, sun?: number): void;
  dispose(): void;
}
export function createSparks(three: typeof THREE): Sparks {
  const colour = (hex: number) => `vec3( ${new three.Color(hex).toArray().map(v => v.toFixed(4)).join(', ')} )`, loop = {value: 0}, sun = {value: 0};
  const material = new three.ShaderMaterial({name: KEY, uniforms: {loop, sun}, vertexShader: VERTEX, fragmentShader: fragment(colour(0xffc45e), colour(0xffb63e), colour(0xfff3c4), colour(0xc87418)),
    transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, clipping: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1});
  material.customProgramCacheKey = () => KEY;
  return {
    material,
    time(seconds, light = 0) {
      if (Number.isFinite(seconds)) loop.value = (seconds % LOOP + LOOP) % LOOP / LOOP;
      sun.value = light > 0 ? Math.min(light, 1) : 0;
    },
    dispose() { material.dispose(); },
  };
}

/** The corners of an object's shadow, in the order a sheet is made: near left, near right, far left, far right. */
export type Shade = readonly (readonly number[])[];
const MOST = .7;   // of the way to the rim, that the light is at its strongest
const GROUND = 1;   // `shape`'s third number is no more than this for what lies on the ground

/** All of it for something lying at `spot`. `shade`, `middle` and `rim` are on what it lies on, already in the place's space: where the
 * light is strongest, and where it is gone, each way round. `up` is away from that. `sunlit` is how much of the edge it has by day. */
export function sparkle(three: typeof THREE, spot: Spot, {shade, middle, rim, sunlit = 0}: {shade: Shade; middle: readonly number[]; rim: Shade; sunlit?: number}): THREE.BufferGeometry {
  const position: number[] = [], shape: number[] = [], course: number[] = [], drift: number[] = [], index: number[] = [];
  const point = (at: readonly number[], like: readonly number[], path: readonly number[] = [0, 0, 0, 0], lean: readonly number[] = [0, 0]) => {
    position.push(...at); shape.push(...like, 1); course.push(...path); drift.push(...lean, sunlit);
    return position.length / 3 - 1;
  };
  const [a, b, c, d] = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y], i) => point(shade[i], [x, y, 0]));
  index.push(a, b, d, a, d, c);
  // Where there is little room it fades from the object's edge out, not from under it, or all that shows would be the faint end of it.
  const centre = point(middle, [0, 0, GROUND]), around = rim.map((at, i) => {
    const turn = i / rim.length * 2 * Math.PI, out = Math.hypot(...at.map((v, n) => v - middle[n])), part = Math.min(SPARKS.beside / Math.max(out, 1e-6), MOST);
    const ring = (across: number, along: number) => point(middle.map((v, n) => v + (at[n] - v) * along), [across * Math.sin(turn), across * Math.cos(turn), GROUND]);
    return [ring(SPARKS.beside / SPARKS.radius, part), ring(1, 1)];
  });
  around.forEach(([near, far], i) => { const [nearNext, farNext] = around[(i + 1) % around.length]; index.push(centre, nearNext, near, near, farNext, far, near, nearNext, farNext); });
  // Two that lie near each other are not in step. The spot alone decides, so every view of one agrees.
  const start = Math.abs(spot.position[0] * .37 + spot.position[1] * .61) % 1;
  for (let i = 0; i < SPARKS.motes; i++) {
    const k = i / (SPARKS.motes - 1), other = i * .618 % 1, way = Math.round(i * .382 * rim.length) % rim.length, [dx, , dz] = rim[way].map((v, n) => v - middle[n]), out = Math.hypot(dx, dz);
    const far = Math.min(SPARKS.from + (SPARKS.to - SPARKS.from) * other, out * .75), [x, z] = out ? [dx / out * far, dz / out * far] : [0, 0];
    const size = SPARKS.size[0] + (SPARKS.size[1] - SPARKS.size[0]) * (i * .755 % 1), foot = [middle[0] + x, middle[1] + SPARKS.low, middle[2] + z];
    const path = [(start + i * 3 % SPARKS.motes / SPARKS.motes) % 1, SPARKS.rise[0] + (SPARKS.rise[1] - SPARKS.rise[0]) * k, size, other];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => point(foot, [u, v, 2], path, [-.2 * x, -.2 * z]));
    index.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
  }
  const g = new three.BufferGeometry();
  for (const [name, list, n] of [['position', position, 3], ['shape', shape, 4], ['course', course, 4], ['drift', drift, 3]] as const) g.setAttribute(name, new three.Float32BufferAttribute(list, n));
  g.setIndex(index);
  // Round all they ever reach, which the points alone don't tell.
  g.boundingSphere = new three.Sphere(new three.Vector3(middle[0], middle[1] + .3, middle[2]), .75);
  return g;
}

/** As the object is taken: the motes go up `by` more with it, and all of it is gone when `t` is 1, the light and the shadow first. */
export function raise(geometry: THREE.BufferGeometry, by: number, t: number) {
  const position = geometry.getAttribute('position'), shape = geometry.getAttribute('shape');
  for (let i = 0; i < shape.count; i++) {
    const lies = shape.getZ(i) <= GROUND;
    if (!lies) position.setY(i, position.getY(i) + by);
    shape.setW(i, Math.max(0, lies ? 1 - t / .4 : 1 - t * t));
  }
  position.needsUpdate = shape.needsUpdate = true;
}
