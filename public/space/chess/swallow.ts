// The swallow: a small carving that sits on the rim until it has something to say, and then flies to the square it is talking about. With it goes
// the arrow for the move it would play, and a line for what that would attack. None can be touched, so a tap always means the board. The game does
// without them if they can't be made.
import type {BufferGeometry, Mesh} from 'three';
import type {Move, Square} from '../../../shared/chess/board.ts';
import {MOST_ATTACKS, type Attack} from '../../../shared/chess/guide.ts';
import {BOX, centreOf, type Eye} from './camera.ts';
import {Carver, carvedMaterial, type ChessTextures, type Paint} from './finish.ts';
import {loft} from './scene.ts';
import {toTheEnd} from './steps.ts';
import {createShine, type Shine} from './weather.ts';

type Three = typeof import('three');
export type Spot = [number, number, number];

// ——— The bird ———

// It faces -z and is about .95 long. Swallows are blue above, rust at the throat and pale below.
const BACK: Paint = {colour: 0x3f6bd0, grain: .6, rough: .34}, THROAT: Paint = {colour: 0xc05a2c, grain: .4, rough: .45}, BELLY: Paint = {colour: 0xf0d6a4, grain: .8, rough: .5},
  COPPER: Paint = {colour: 0xe0905c, metal: .85, rough: .28}, EYE: Paint = {colour: 0x120c0a, rough: .1};
// Along the body, from beak to tail: how far along, how thick, and how high its middle is.
const BODY = [[-.33, .012, .045], [-.29, .055, .05], [-.23, .088, .055], [-.16, .082, .045], [-.05, .108, .015], [.08, .1, .005], [.2, .062, .012], [.32, .022, .025]] as const;
const SHOULDER = {x: .055, y: .045}, SPAN = .64;
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp01 = (t: number) => Math.min(1, Math.max(0, t)), ease = (t: number) => t * t * (3 - 2 * t);
/** The front of the wing, `s` of the way to its tip, and how deep the wing is there. */
const lead = (s: number) => -.15 - .07 * Math.sin(Math.PI * Math.min(1, s * 1.7)) + .42 * s ** 2, chord = (s: number) => .235 * (1 - s) ** .75 + .01;

/** How the wings are held: `lift` is the angle at the shoulder. Returns where a point of the spread wing goes. */
const beating = (lift: number) => (x: number, y: number, z: number): Spot => {
  const out = Math.abs(x) - SHOULDER.x, up = y - SHOULDER.y, a = lift * (.55 + .6 * clamp01(out / SPAN));
  return [Math.sign(x) * (SHOULDER.x + out * Math.cos(a) - up * Math.sin(a)), SHOULDER.y + out * Math.sin(a) + up * Math.cos(a), z];
};
/** Laid along the body like a roof, the front of each wing down the flank and the tips over the tail. */
const folded = (x: number, y: number, z: number): Spot => {
  const out = Math.max(0, Math.abs(x) - SHOULDER.x), s = clamp01(out / SPAN), back = z - lead(s);
  const thick = y - SHOULDER.y; return [Math.sign(x) * (.118 - .085 * s - back * .42 + thick * .65), .04 + back * .38 + thick * .76, -.13 + out * .95];
};

function* carveBird(THREE: Three) {
  const carver = new Carver(THREE); let corners = 0;
  const add = (...[geometry, paint, placing]: Parameters<Carver['add']>) => { corners += geometry.getAttribute('position').count; carver.add(geometry, paint, placing); };
  const at = (t: number) => {
    const along = t * (BODY.length - 1), i = Math.min(BODY.length - 2, Math.floor(along)), k = ease(along - i), [a, b] = [BODY[i], BODY[i + 1]];
    return [mix(a[0], b[0], along - i), mix(a[1], b[1], k), mix(a[2], b[2], k)] as const;
  };
  const skin = (from: number, to: number, first: number, last: number, around: number, along: number, paint: Paint) => add(loft(THREE, around, along, (u, v) => {
    const [z, r, y] = at(mix(first, last, v)), a = mix(from, to, u) * Math.PI; return [Math.cos(a) * r, y + Math.sin(a) * r * .94, z];
  }), paint);
  // The back goes a little way round the sides, and below it the throat gives way to the belly.
  skin(-.1, 1.1, 0, 1, 8, 13, BACK); skin(1.1, 1.9, 0, .5, 6, 6, THROAT); skin(1.1, 1.9, .5, 1, 6, 7, BELLY);
  const beak = new THREE.ConeGeometry(.022, .08, 6).rotateX(-Math.PI / 2).translate(0, .044, -.355); add(beak, EYE);
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(.017, 6, 4).translate(side * .072, .078, -.255), EYE);
    // The long forks of the tail.
    add(loft(THREE, 2, 6, (u, v) => [side * (.012 + .15 * v ** 1.4 + (u - .5) * side * .062 * (1 - v) ** .6), .028 + .02 * v - Math.abs(u - .5) * .012, .25 + .37 * v], true), BACK);
    add(new THREE.CylinderGeometry(.008, .012, .075, 5).translate(side * .035, -.108, .03), COPPER);
  }
  yield;
  const wing = corners;
  for (const side of [-1, 1]) {
    const point = (s: number, back: number, up = 0): Spot => [side * (SHOULDER.x + SPAN * s), SHOULDER.y + .03 * s + up + .02 * Math.sin(Math.PI * back) * (1 - s), lead(s) + chord(s) * back];
    const across = (u: number) => side > 0 ? u : 1 - u;
    // Darker towards the long feathers, and paler again at the front.
    add(loft(THREE, 8, 4, (u, v) => point(across(u), v), true), BACK, {shade: (_, x, __, z) => 1.12 - .55 * clamp01((z - lead(clamp01((Math.abs(x) - SHOULDER.x) / SPAN))) / .22)});
    add(loft(THREE, 8, 1, (u, v) => point(across(u), v * .1 - .02, .008), true), COPPER);
  }
  const whole = yield* carver.steps();
  // The wings beat and fold as shapes the whole is mixed with, so that the bird stays one mesh.
  const position = whole.getAttribute('position'), normal = whole.getAttribute('normal'), {count} = position;
  const shape = (pose: typeof folded, turn: (side: number, x: number, y: number, z: number) => Spot) => {
    const moved = new Float32Array(count * 3), turned = new Float32Array(count * 3);
    for (let i = wing; i < count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)], to = pose(x, y, z), n: Spot = [normal.getX(i), normal.getY(i), normal.getZ(i)], face = turn(Math.sign(x), ...n);
      moved.set([to[0] - x, to[1] - y, to[2] - z], i * 3); turned.set([face[0] - n[0], face[1] - n[1], face[2] - n[2]], i * 3);
    }
    return [new THREE.BufferAttribute(moved, 3), new THREE.BufferAttribute(turned, 3)] as const;
  };
  const rolled = (a: number) => (side: number, x: number, y: number, z: number): Spot => [x * Math.cos(a) - side * y * Math.sin(a), y * Math.cos(a) + side * x * Math.sin(a), z];
  const shapes = [shape(beating(.85), rolled(.7)), shape(beating(-.6), rolled(-.5)), shape(folded, (side, _, y, z) => [side * y * .65, y * .76, z * .3])];
  whole.morphTargetsRelative = true; whole.morphAttributes = {position: shapes.map(([to]) => to), normal: shapes.map(([, face]) => face)};
  return whole;
}

// ——— The arrow ———

const AROUND = 6, STEPS = 15, THICK = .052, HEAD = {long: .42, wide: .155}, INK = [.05, .05, .16], AMBER = [1, .7, .12];
// Rings along a line from 0 to 1, which the shader bends over the board. It widens to a head at the end, which is as long whatever the way.
function buildArrow(THREE: Three) {
  // The back of the head is a flat ring of its own, marked by a negative.
  const rings: Spot[] = [[0, 0, 0], ...Array.from({length: STEPS + 1}, (_, i): Spot => [i / STEPS, THICK, 0]), [1, THICK, -1], [1, HEAD.wide, -1], [1, HEAD.wide, 0], [1, 0, 1]], position: number[] = [], index: number[] = [], round: number[] = [];
  for (const [j, ring] of rings.entries()) for (let i = 0; i <= AROUND; i++) {
    position.push(...ring); round.push(i / AROUND * Math.PI * 2);
    if (j && i < AROUND) { const a = (j - 1) * (AROUND + 1) + i, b = a + AROUND + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('round', new THREE.Float32BufferAttribute(round, 1)); geometry.setIndex(index);
  const uniforms = {start: {value: new THREE.Vector3()}, end: {value: new THREE.Vector3(1, 0, 0)}, rise: {value: 1}, grown: {value: 1}};
  const material = new THREE.ShaderMaterial({
    uniforms, toneMapped: false,
    vertexShader: `uniform vec3 start, end; uniform float rise, grown; attribute float round; varying vec3 face, eye; varying float back;
vec3 along( float t ) { return mix( start, end, t ) + vec3( 0., rise * 4. * t * ( 1. - t ), 0. ); }
void main() {
  float neck = 1. - ${HEAD.long} / max( length( end - start ) + rise, ${(HEAD.long * 1.6).toFixed(3)} ), t = mix( position.x * neck, 1., max( position.z, 0. ) ) * grown; back = - min( position.z, 0. );
  vec3 way = normalize( along( t + .01 ) - along( t - .01 ) ), side = normalize( vec3( start.z - end.z, 0., end.x - start.x ) + vec3( 1e-5, 0., 0. ) ), up = cross( side, way );
  face = mat3( modelViewMatrix ) * ( side * cos( round ) + up * sin( round ) );
  vec4 seen = modelViewMatrix * vec4( along( t ) + ( side * cos( round ) + up * sin( round ) ) * position.y, 1. ); 
  // Only how it is seen from the side matters, or an arrow going away from the eye would be all edge.
  eye = - seen.xyz; way = mat3( modelViewMatrix ) * way; eye -= way * dot( eye, way ); gl_Position = projectionMatrix * seen;
}`,
    // Its edges are drawn dark, or it would be lost over the honey squares.
    fragmentShader: `varying vec3 face, eye; varying float back;
void main() {
  float turned = max( dot( normalize( face ), normalize( eye ) ), step( .5, back ) * .47 ); vec3 colour = mix( vec3( ${INK.join(', ')} ), vec3( ${AMBER.join(', ')} ) * ( .82 + .18 * turned ), smoothstep( .38, .52, turned ) );
  gl_FragColor = vec4( colour, 1. );
  #include <colorspace_fragment>
}`
  });
  return {mesh: Object.assign(new THREE.Mesh(geometry, material), {name: 'arrow', visible: false, frustumCulled: false}), uniforms};
}

// ——— The line of attack ———

const FLAT = {high: .012, wide: .08}, CORAL = [1, .13, .07];
// Strips that lie on the board, one for each thing attacked. Flat and straight, it is told from the arrow without its colour. A strip with no length isn't seen.
function buildAttack(THREE: Three) {
  const position: number[] = [], span: number[] = [], index: number[] = [];
  for (let i = 0; i < MOST_ATTACKS; i++) {
    for (const [along, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { position.push(along, FLAT.high, side); span.push(i); }
    index.push(...[0, 1, 2, 2, 1, 3].map(corner => corner + i * 4));
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('span', new THREE.Float32BufferAttribute(span, 1)); geometry.setIndex(index);
  const uniforms = {spans: {value: Array.from({length: MOST_ATTACKS}, () => new THREE.Vector4())}, grown: {value: 1}};
  const material = new THREE.ShaderMaterial({
    uniforms, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `uniform vec4 spans[ ${MOST_ATTACKS} ]; uniform float grown; attribute float span; varying float across;
void main() {
  vec4 ends = spans[ int( span + .5 ) ]; vec2 way = ends.zw - ends.xy; float far = length( way ); way /= max( far, 1e-5 ); across = position.z;
  vec2 at = ends.xy + way * far * grown * position.x + vec2( - way.y, way.x ) * position.z * ${FLAT.wide} * step( 1e-4, far * grown );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( at.x, position.y, at.y, 1. );
}`,
    fragmentShader: `varying float across;
void main() {
  // Seen from low down there is no room for its dark edge, which would break it into dashes.
  float fine = fwidth( across ), ink = smoothstep( .76 - fine, .76 + fine, abs( across ) ) * ( 1. - smoothstep( .2, .5, fine ) );
  gl_FragColor = vec4( mix( vec3( ${CORAL.join(', ')} ), vec3( ${INK.join(', ')} ), ink ), 1. );
  #include <colorspace_fragment>
}`
  });
  return {mesh: Object.assign(new THREE.Mesh(geometry, material), {name: 'attack', visible: false, frustumCulled: false}), uniforms};
}

// ——— Where they are ———

/** What it talks about: the square to go to, if there is one, the move to draw with what that attacks, and the other squares it speaks of. */
export interface Talk {readonly at: Square | null; readonly arrow: Move | null; readonly attacks: readonly Attack[]; readonly squares: readonly Square[]}

// The near rim, to the right of the letters, looking over the board.
const PERCH = {at: [4.72, BOX.lip + .145, BOX.z - .06] satisfies Spot, heading: .55};
const SIZE = 1.2, FLIGHT = 900, GROWING = 450, OVER = 1.5, CLEAR = 1.3;   // ms, ms, and squares
const MIDDLE = .5;   // about how high the middle of a piece is
const BEATS = 3.2, HOVER = 1.5;   // wingbeats a second on the way and on the spot
const LANDED = .37;   // how far short of the middle the arrow stops where a piece stands

/** Above and beyond the square, to the side away from the `others`, so that neither the piece nor they are covered. */
export function hoverAt(at: Square, others: readonly Square[], {position, target}: Eye): Spot {
  const [x, , z] = centreOf(at), far: [number, number] = [target[0] - position[0], target[2] - position[2]], long = Math.hypot(...far) || 1, [fx, fz] = [far[0] / long, far[1] / long];
  const beside = (side: number): Spot => [x - fz * side * .74 + fx * .4, OVER, z + fx * side * .74 + fz * .4];
  // How much it would hide of the others from the eye, which looks past it at what stands farther off. The nearer ones count for more.
  const hides = ([bx, by, bz]: Spot) => {
    const past = position[1] > by + 1 ? (by - MIDDLE) / (position[1] - by) : 0, [sx, sz] = [bx + (bx - position[0]) * past, bz + (bz - position[2]) * past];
    return others.reduce((sum, other) => { const [ox, , oz] = centreOf(other); return other === at ? sum : sum + 1 / (.1 + (ox - sx) ** 2 + (oz - sz) ** 2); }, 0);
  };
  // With nothing to choose between them, it stays over the board.
  const inwards = x * -fz + z * fx > 0 ? -1 : 1, [here, there] = [hides(beside(inwards)), hides(beside(-inwards))];
  return beside(here > there + .02 ? -inwards : inwards);
}
const swing = (from: number, to: number, k: number) => { const turn = to - from; return from + (turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))) * k; };

export type Swallow = ReturnType<typeof createSwallow>;
export const createSwallow = (THREE: Three, options: {textures: ChessTextures; shine?: Shine}) => toTheEnd(swallowInSteps(THREE, options));
export function* swallowInSteps(THREE: Three, {textures, shine = createShine(THREE)}: {textures: ChessTextures; shine?: Shine}) {
  const geometry: BufferGeometry = yield* carveBird(THREE), material = carvedMaterial(THREE, textures, shine), bird: Mesh = Object.assign(new THREE.Mesh(geometry, material), {name: 'swallow', castShadow: true, receiveShadow: true, frustumCulled: false});
  const {mesh: arrow, uniforms} = buildArrow(THREE), {mesh: line, uniforms: strips} = buildAttack(THREE), group = new THREE.Group(); group.name = 'guide'; group.add(bird, arrow, line); bird.rotation.order = 'YXZ';
  bird.raycast = arrow.raycast = line.raycast = () => {};
  let going: {from: Spot; heading: number; to: Square | null; since: number} | null = null, bound: Square | null = null, drawn: Move | null = null, since = 0;
  let warming = false;
  const here: {at: Spot; heading: number} = {at: [...PERCH.at], heading: PERCH.heading};
  const pose = (spread: number, beat: number) => { const [up, down, fold] = [0, 1, 2]; const held = bird.morphTargetInfluences; if (!held) return; held[up] = Math.max(0, beat) * spread; held[down] = Math.max(0, -beat) * spread; held[fold] = 1 - spread; };
  pose(0, 0);
  return {
    group,
    /** Where the bird is, or null if it isn't drawn. Beside a piece it may not be. */
    get at(): Spot | null { return bird.visible && group.parent !== null ? here.at : null; },
    /** Shows the arrow and the line whatever is being said, so that the graphics card can get them ready. */
    set warming(on: boolean) { warming = on; },
    /**
     * Puts both where they are at this moment. `now` times the flight, in ms, and `seconds` the wings, which stand still with the sea.
     * `stands` is whether there is a piece on a square, which the arrow then stops short of. `risen` is how far the box has come to life.
     */
    frame(talk: Talk | null, {eye, now, seconds, reduced, risen = 1, stands}: {eye: Eye; now: number; seconds: number; reduced: boolean; risen?: number; stands(at: Square): boolean}) {
      const at = talk?.at ?? null, move = talk?.arrow ?? null, attacks = move ? talk?.attacks ?? [] : [];
      if (at !== bound) { going = {from: [...here.at], heading: here.heading, to: at, since: now}; bound = at; }
      const k = going && !reduced ? clamp01((now - going.since) / FLIGHT) : 1, t = ease(k), wave = Math.sin(seconds * Math.PI * 2 * (k < 1 ? BEATS : HOVER));
      const to = at === null ? PERCH.at : hoverAt(at, move ? [move.from, ...attacks.flatMap(({from, on}) => [from, on]).filter(other => other !== at), ...talk?.squares ?? []] : talk?.squares ?? [], eye), [cx, , cz] = at === null ? [0, 0, 0] : centreOf(at), towards = at === null ? PERCH.heading : Math.atan2(to[0] - cx, to[2] - cz);
      if (going && k < 1) {
        const {from} = going, away = Math.hypot(to[0] - from[0], to[2] - from[2]), ahead = away > .3 ? Math.atan2(from[0] - to[0], from[2] - to[2]) : towards;
        here.at = [mix(from[0], to[0], t), mix(from[1], to[1], t) + Math.sin(Math.PI * t) * (.35 + away * .1), mix(from[2], to[2], t)];
        here.heading = k < .7 ? swing(going.heading, ahead, ease(clamp01(k / .25))) : swing(ahead, towards, ease((k - .7) / .3));
      } else { here.at = [to[0], to[1], to[2]]; here.heading = towards; going = null; }
      const spread = at !== null ? k < 1 && going?.from[1] === PERCH.at[1] ? clamp01(k * 5) : 1 : k < 1 ? clamp01((1 - k) * 5) : 0, bob = at !== null && !reduced && k === 1 ? Math.sin(seconds * 2.1) * .035 : 0;
      bird.position.set(here.at[0], here.at[1] + bob, here.at[2]); bird.rotation.set(at !== null && k === 1 ? -.32 : 0, here.heading, 0); pose(spread, reduced ? .25 : wave * .8 + .1);
      // Beside a piece it could fill the lens.
      bird.scale.setScalar(SIZE * Math.max(.01, risen));
      bird.visible = risen > .02 && Math.hypot(eye.position[0] - here.at[0], eye.position[1] - here.at[1], eye.position[2] - here.at[2]) > CLEAR;

      if (move !== drawn) { drawn = move; since = now; }
      arrow.visible = move !== null || warming; line.visible = attacks.length > 0 || warming; if (!move) return;
      const from = centreOf(move.from), on = centreOf(move.to), dx = on[0] - from[0], dz = on[2] - from[2], long = Math.hypot(dx, dz), short = stands(move.to) ? LANDED : 0, isJump = Math.min(Math.abs(dx), Math.abs(dz)) > .5 && Math.abs(dx) !== Math.abs(dz);
      uniforms.start.value.set(from[0] + dx / long * .3, .1, from[2] + dz / long * .3); uniforms.end.value.set(on[0] - dx / long * short, .03, on[2] - dz / long * short);
      uniforms.rise.value = isJump ? 1.15 : .22 + long * .12; uniforms.grown.value = reduced ? 1 : Math.max(.02, ease(clamp01((now - since) / GROWING)));
      // What it attacks is drawn once the arrow has arrived, from the foot of the piece or the empty square it goes to.
      strips.grown.value = reduced ? 1 : ease(clamp01((now - since - GROWING) / GROWING));
      for (const [i, strip] of strips.spans.value.entries()) {
        const attack = attacks.at(i); if (!attack) { strip.set(0, 0, 0, 0); continue; }
        const [ax, , az] = centreOf(attack.from), [bx, , bz] = centreOf(attack.on), away = Math.hypot(bx - ax, bz - az) || 1, [wx, wz] = [(bx - ax) / away, (bz - az) / away], first = stands(attack.from) ? LANDED : .1;
        strip.set(ax + wx * first, az + wz * first, bx - wx * LANDED, bz - wz * LANDED);
      }
    },
    /** How many triangles, once each. */
    get triangles() { return [geometry, arrow.geometry, line.geometry].reduce((sum, {index}) => sum + (index?.count ?? 0) / 3, 0); },
    dispose() { group.removeFromParent(); geometry.dispose(); material.dispose(); for (const drawn of [arrow, line]) { drawn.geometry.dispose(); drawn.material.dispose(); } }
  };
}
