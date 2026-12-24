import type {LightShader} from './interior/light.ts';

const particlePatches = new WeakSet<import('three').Material['onBeforeCompile']>();

/** Particle shaders only patch source and uniforms, independent of a WebGL context. */
export function isParticleMaterial(material: import('three').Material):
  material is import('three').Material & {onBeforeCompile(shader: LightShader): void} {
  return particlePatches.has(material.onBeforeCompile);
}


export interface ParticleSpec {
  count: number;
  bounds: readonly number[];
  size: number;
  seed: number;
  room: string | null;
  kind: 'motes' | 'fireflies';
  colorA: readonly number[];
  colorB: readonly number[];
}
import type {OakKit} from './oak-kit.ts';
import {stream} from './scene/noise.ts';
import {sheet} from './geometry.ts';
import {entrance} from '../../shared/oak-rooms.ts';

const tau = 2 * Math.PI;
export const PARTICLE_PERIOD = 120;
export function particlePhase(motionSeconds = 0) {
  const s = Number.isFinite(motionSeconds) ? motionSeconds : 0;
  const wrapped = ((s % PARTICLE_PERIOD) + PARTICLE_PERIOD) % PARTICLE_PERIOD;
  return wrapped * (tau / PARTICLE_PERIOD);
}
const walnut = [.225, .10, .045], oak = [.64, .36, .17], brass = [1.45, .88, .28];
const amber = [2.6, 1.55, .36], emerald = [.34, .92, .42], indigo = [.07, .19, .29], cream = [.96, .82, .56];

// Build a single-triangle-per-particle glowing orb batch. Every particle sits
// at a unique deterministic 3D coordinate with its own tilted plane so zero
// triangles are coplanar, and carries full position/light/spill attributes to
// match oak-rooms.js lifecycle, disposal, and flat-fallback invariants.
export function createParticleLayer(THREE: typeof import('three'), {count, bounds, size, seed, room, kind, colorA, colorB}: ParticleSpec) {
  const random = stream(seed, 41);
  const [w, e, s, n, lo, hi] = bounds;
  const positions = new Float32Array(count * 9);
  const normals = new Float32Array(count * 9);
  const uvs = new Float32Array(count * 6);
  const colors = new Float32Array(count * 9);
  const light = new Float32Array(count * 12);
  const spill = new Float32Array(count * 6);
  const seeds = new Float32Array(count * 12);

  // Equilateral triangle inscribed around UV (0.5, 0.5) so radius 0.5 fits cleanly.
  const tri = [
    [0, 1, .5, 1],
    [-.866025, -.5, .067, .25],
    [.866025, -.5, .933, .25],
  ];

  for (let i = 0; i < count; i++) {
    const px = w + (e - w) * random();
    const py = s + (n - s) * random();
    const pz = lo + (hi - lo) * random();
    // Convert plan [px, py, pz] -> Three [px, pz, -py].
    const cx = px, cy = pz, cz = -py;
    const yaw = random() * tau, pitch = (random() - .5) * 1.3;
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Two orthogonal tangent vectors in Three.js space plus plane normal.
    const ux = cyaw, uy = 0, uz = -syaw;
    const vx = syaw * sp, vy = cp, vz = cyaw * sp;
    const nx = syaw * cp, ny = -sp, nz = cyaw * cp;

    const r = size * (.65 + .7 * random());
    const mixT = random();
    const cr = colorA[0] + (colorB[0] - colorA[0]) * mixT;
    const cg = colorA[1] + (colorB[1] - colorA[1]) * mixT;
    const cb = colorA[2] + (colorB[2] - colorA[2]) * mixT;

    const phase = random() * tau;
    // Exact integer harmonic base so every shader trig term is 2*pi-periodic in uPhase
    // with zero discontinuity at the PARTICLE_PERIOD wrap boundary.
    const harmonic = 4 + Math.floor(random() * 6);
    const drift = .08 + .16 * random();
    const glow = .65 + .55 * random();

    for (let k = 0; k < 3; k++) {
      const [a, b, u, v] = tri[k];
      const vi = i * 3 + k;
      positions[vi * 3] = cx + (a * ux + b * vx) * r;
      positions[vi * 3 + 1] = cy + (a * uy + b * vy) * r;
      positions[vi * 3 + 2] = cz + (a * uz + b * vz) * r;
      normals[vi * 3] = nx;
      normals[vi * 3 + 1] = ny;
      normals[vi * 3 + 2] = nz;
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = v;
      colors[vi * 3] = cr;
      colors[vi * 3 + 1] = cg;
      colors[vi * 3 + 2] = cb;
      light[vi * 4] = 1;
      light[vi * 4 + 1] = 1;
      light[vi * 4 + 2] = 0;
      light[vi * 4 + 3] = -1;
      spill[vi * 2] = 0;
      spill[vi * 2 + 1] = -1;
      seeds[vi * 4] = phase;
      seeds[vi * 4 + 1] = harmonic;
      seeds[vi * 4 + 2] = drift;
      seeds[vi * 4 + 3] = glow;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('light', new THREE.BufferAttribute(light, 4));
  geometry.setAttribute('spill', new THREE.BufferAttribute(spill, 2));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const uniforms = {
    uPhase: {value: 0},
    uOpacity: {value: 0},
    uWind: {value: new THREE.Vector3()},
  };
  const isFirefly = kind === 'fireflies';
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  material.customProgramCacheKey = () => 'oak-atmosphere-' + kind;
  material.onBeforeCompile = (shader: LightShader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aSeed;
uniform float uPhase;
uniform vec3 uWind;
varying vec2 vOrbUv;
varying float vPulse;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vOrbUv = uv;
float h = aSeed.y;
float p = aSeed.x;
float drift = aSeed.z;
transformed.x += sin(uPhase * (h + 2.0) + p) * drift + uWind.x * ${isFirefly ? '0.28' : '0.12'};
transformed.y += sin(uPhase * h + p * 1.7 + 1.3) * drift * ${isFirefly ? '0.9' : '1.4'};
transformed.z += cos(uPhase * (h + 1.0) + p * 2.3 + 2.1) * drift - uWind.y * ${isFirefly ? '0.28' : '0.12'};
vPulse = aSeed.w * (${isFirefly ? '0.22 + 0.78 * pow(0.5 + 0.5 * sin(uPhase * (h * 2.0 + 4.0) + p), 3.0)' : '0.52 + 0.48 * sin(uPhase * (h + 3.0) + p)'});`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uOpacity;
varying vec2 vOrbUv;
varying float vPulse;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 d = vOrbUv - vec2(0.5, 0.5);
float r2 = dot(d, d);
if (r2 > 0.061) discard;
float edge = 1.0 - smoothstep(0.012, 0.061, r2);
float halo = exp(-r2 * ${isFirefly ? '78.0' : '92.0'}) * edge;
diffuseColor.a *= uOpacity * vPulse * halo;`);
  };

  particlePatches.add(material.onBeforeCompile);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'oak-' + kind;
  mesh.userData.room = room;
  mesh.renderOrder = 2;
  // Never intercept floor taps, portrait picks, or furniture/sightline raycasts.
  mesh.raycast = () => {};
  mesh.visible = false;

  return {
    mesh,
    room,
    kind,
    uniforms,
    update({motionSeconds = 0, sun = 0, dusk = 0, rain = 0, wind, lit = true, visible = true}: { motionSeconds?: number; sun?: number; dusk?: number; rain?: number; wind?: import('three').Vector3; lit?: boolean; visible?: boolean }) {
      if (!lit) {
        uniforms.uOpacity.value = 0;
        mesh.visible = false;
        return;
      }
      uniforms.uPhase.value = particlePhase(motionSeconds);
      if (wind) uniforms.uWind.value.copy(wind);
      const strength = isFirefly
        ? Math.max(0, (dusk - .18) / .82) * Math.max(0, 1 - rain * 2.5) * .92
        : Math.max(0, Math.min(1, sun * .68));
      uniforms.uOpacity.value = strength;
      mesh.visible = visible && strength > .015;
    },
  };
}

// Deterministic breath on the unused fire channel: warm lanterns gently live at
// dusk and night while remaining constant when reduced motion freezes motionSeconds.
export function lanternBreath(motionSeconds = 0, dusk = 0) {
  const wave = .88 + .12 * (.6 * Math.sin(motionSeconds * 1.13) + .4 * Math.sin(motionSeconds * 2.41 + .7));
  return (.16 + .84 * Math.max(0, Math.min(1, dusk))) * wave;
}

// Entrance Hall (01) inhabited arrival details: leaded amber-and-emerald oak-leaf
// roundel in the transom, family height marks on the east jamb, and a southwest
// peg rail with a draped woven scarf and leaning walking stick.
export function entranceArrival({THREE, lit, box, rod}: Pick<OakKit, 'THREE' | 'lit' | 'box' | 'rod'>) {
  // 1. Stained-glass oak-leaf roundel proudly inset inside the round transom
  // (existing round-glass sits at y=-10.48, dark ring at y=-10.455).
  const rx = entrance.x, ry = -10.442, rz = 6.21;
  const ring = (r: number, c: readonly number[], thick: number, y = ry) => rod(Array.from({length: 25}, (_, i) => [
    rx + r * Math.cos(i * tau / 24), y, rz + r * Math.sin(i * tau / 24), thick,
  ]), c, 'bronze', 6);
  ring(.228, walnut, .009, ry);
  ring(.168, brass, .006, ry + .002);
  // Radial lead cames dividing the warm outer halo.
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8 + Math.PI / 8;
    rod([
      [rx + .168 * Math.cos(a), ry + .002, rz + .168 * Math.sin(a), .0045],
      [rx + .228 * Math.cos(a), ry + .002, rz + .228 * Math.sin(a), .0045],
    ], walnut, 'bronze', 4);
  }
  // Central oak leaf in emerald and sunlit amber jewel lobes (single-sided facing +Y into room 01).
  const leafBlade = (ax: number, az: number, len: number, width: number, angle: number, tint: readonly number[], yOff: number) => {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const g = sheet(THREE, (s, t) => {
      const along = s * len;
      const across = (t - .5) * width * Math.sin(Math.PI * s) ** .72;
      return [rx + ax + along * ca - across * sa, ry + yOff, rz + az + along * sa + across * ca];
    }, {ns: 8, nt: 2, outward: [0, 1, 0]});
    lit(g, tint, 'glaze');
  };
  // Main upright oak leaf with paired side lobes and a warm amber acorn at the base.
  leafBlade(0, -.095, .22, .082, Math.PI / 2, emerald, .006);
  leafBlade(-.015, -.025, .125, .062, Math.PI * .76, emerald, .009);
  leafBlade(.015, -.025, .125, .062, Math.PI * .24, emerald, .009);
  leafBlade(-.012, .038, .092, .048, Math.PI * .72, amber, .012);
  leafBlade(.012, .038, .092, .048, Math.PI * .28, amber, .012);
  // Midrib and tiny brass acorn cup at the stem.
  rod([[rx, ry + .015, rz - .118, .005], [rx, ry + .015, rz + .108, .0035]], brass, 'bronze', 5);
  rod([
    [rx, ry + .014, rz - .145, .003],
    [rx, ry + .014, rz - .126, .022],
    [rx, ry + .014, rz - .104, .019],
    [rx, ry + .014, rz - .095, .002],
  ], amber, 'flame', 8);

  // 2. Family height marks on the east entrance bay (wall inner face x = 6.496,
  // bay y = -10.40..-9.44 clear of the vertical post at -9.375 and above the dado at +0.86).
  const hx = 6.483, hy = -9.95, floor01 = entrance.floor;
  box(hx, hy, floor01 + 1.38, .014, .11, .94, oak, 'joinery');
  const marks = [.96, 1.09, 1.22, 1.35, 1.48, 1.61, 1.73];
  for (let i = 0; i < marks.length; i++) {
    const mz = floor01 + marks[i];
    const span = .044 + .018 * ((i * 3) % 3);
    box(hx - .010, hy + (i % 2 ? .008 : -.006), mz, .004, span, .006, walnut, 'joinery');
    rod([[hx - .008, hy + .034, mz, .004], [hx - .016, hy + .034, mz, .002]], brass, 'bronze', 5);
  }

  // 3. Southwest coat-peg rail, woven indigo-and-cream scarf, and leaning walking stick
  // on the west bay (wall inner face x = 1.504, bay y = -10.40..-9.44 clear of the
  // vertical post at -9.375 and well outside the walker boundary x >= 1.73).
  const wx = 1.522, wy = -9.92, railZ = floor01 + 1.56;
  box(wx, wy, railZ, .026, .78, .11, walnut, 'joinery');
  box(wx + .016, wy, railZ, .004, .74, .022, brass, 'bronze');
  for (let i = 0; i < 4; i++) {
    const py = wy - .27 + i * .18;
    rod([
      [wx + .014, py, railZ, .014],
      [wx + .054, py, railZ + .01, .011],
      [wx + .074, py, railZ + .016, .017],
      [wx + .084, py, railZ + .018, .002],
    ], oak, 'joinery', 7);
    rod([[wx + .068, py, railZ + .014, .018], [wx + .075, py, railZ + .016, .018]], brass, 'bronze', 7);
  }
  // Softly draped woven scarf hanging from the second peg (above the dado z > floor01 + 0.87).
  const pegY = wy - .09;
  const scarf = sheet(THREE, (s, t) => {
    const drop = t * .62;
    const width = (.058 + .024 * t) * (2 * s - 1);
    const sway = .007 * Math.sin(t * 7 + s * 3);
    const wave = .008 * Math.sin(t * 5) + .01 * t;
    return [wx + .064 + wave + .005 * Math.cos(s * Math.PI), pegY + width + sway, railZ + .006 - drop];
  }, {ns: 8, nt: 16, outward: [1, 0, 0]});
  const sc = scarf.attributes.color;
  for (let i = 0; i < sc.count; i++) {
    const row = Math.floor(i / 9);
    const stripe = row === 13 || row === 14;
    const shade = .74 + .26 * Math.sin((i % 9) * Math.PI / 8);
    const c = stripe ? cream : indigo;
    sc.setXYZ(i, c[0] * shade, c[1] * shade, c[2] * shade);
  }
  lit(scarf, null, 'linen');
  // Walking stick with turned brass ferrule and bent crook leaning cleanly past the dado.
  const stickTop = [1.568, wy + .28, floor01 + 1.24];
  const stickFoot = [1.608, wy + .34, floor01 + .014];
  rod([[...stickFoot, .014], [...stickTop, .017]], oak, 'joinery', 8);
  rod([[...stickFoot, .016], [stickFoot[0] - .005, stickFoot[1] - .008, floor01 + .09, .016]], brass, 'bronze', 8);
  const crook = Array.from({length: 10}, (_, i) => {
    const a = i * Math.PI / 9;
    return [stickTop[0] + .012 * Math.sin(a), stickTop[1] + .05 * (1 - Math.cos(a)), stickTop[2] + .052 * Math.sin(a), .016 - .003 * (i / 9)];
  });
  rod(crook, walnut, 'joinery', 7);
}
