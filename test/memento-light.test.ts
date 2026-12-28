// The light round each object lies evenly round it, wherever that is, and most of all where a visitor first finds it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {SPARKS, createSparks} from '../public/space/mementos/sparks.ts';
import {required} from '../shared/guards.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import type {MementoId, Spot} from '../shared/mementos.ts';
import {canRest, lightReach, restingPlace} from '../shared/resting.ts';
import {standable} from './standing-poses.ts';

const UP = [0, 0, 1], WAYS = SPARKS.ways, {material} = createSparks(THREE); assert.ok(material instanceof THREE.ShaderMaterial);
// How strong the light is, worked out as the shader does: `r` is nothing in the middle and 1 at the rim.
const LIGHT = required(/vShape\.z < 1\.5 \) \{ ([^}]*?) cover/.exec(material.fragmentShader)?.[1], 'the light').replace('float ', 'const ');
const strength: (r: number) => number = Function(`return r => { let strength = 0; ${LIGHT} return r < 1 ? strength : 0; };`)();
const ways = Array.from({length: WAYS}, (_, i) => [Math.sin(i / WAYS * 2 * Math.PI), Math.cos(i / WAYS * 2 * Math.PI)] as const);
const reach = (spot: Spot & {on?: string}) => lightReach(spot, SPARKS.radius, WAYS);
// The least that one way has of the one across, but for those across that go no further than `little`.
const evenness = (far: readonly number[], little = 0) => Math.min(...far.map((r, i) => { const across = far[(i + WAYS / 2) % WAYS]; return across > little ? r / across : 1; }));

/** What is drawn of the light so far from the middle along a way, and how far the thing itself goes out that way. */
function lit(id: MementoId, spot: Spot & {on?: string}) {
  const {body, glow} = bakeMemento(THREE, id, spot, 0, UP, reach(spot)), [x, y] = spot.position, at = glow.getAttribute('position'), shape = glow.getAttribute('shape'), index = required(glow.index, 'index');
  const corner = (i: number) => ({p: [at.getX(i) - x, -at.getZ(i) - y], s: [shape.getX(i), shape.getY(i)]}), faces: ReturnType<typeof corner>[][] = [];
  for (let i = 0; i < index.count; i += 3) { const own = [0, 1, 2].map(k => index.getX(i + k)); if (own.every(k => shape.getZ(k) === 1)) faces.push(own.map(corner)); }
  const p = body.getAttribute('position');
  return {
    outline: ([s, c]: readonly number[]) => { let far = 0; for (let i = 0; i < p.count; i++) far = Math.max(far, (p.getX(i) - x) * s + (-p.getZ(i) - y) * c); return far; },
    light(px: number, py: number) {
      for (const [a, b, c] of faces) {
        const [bx, by, cx, cy] = [b.p[0] - a.p[0], b.p[1] - a.p[1], c.p[0] - a.p[0], c.p[1] - a.p[1]], area = bx * cy - cx * by; if (Math.abs(area) < 1e-12) continue;
        const v = ((px - a.p[0]) * cy - cx * (py - a.p[1])) / area, w = (bx * (py - a.p[1]) - (px - a.p[0]) * by) / area; if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
        return strength(Math.hypot(...[0, 1].map(k => a.s[k] + v * (b.s[k] - a.s[k]) + w * (c.s[k] - a.s[k]))));
      }
      return 0;
    },
  };
}

for (const {id, home} of MEMENTOS) test(`at home the light lies evenly round the ${id}, and shows past it on every side`, () => {
  const far = reach(home), {outline, light} = lit(id, home);
  assert.ok(evenness(far) >= .6, `one side has ${evenness(far).toFixed(2)} of the one across`);
  assert.ok(Math.min(...far) >= .1 && Math.max(...far) <= 2.2 * Math.min(...far), `${Math.min(...far).toFixed(3)} to ${Math.max(...far).toFixed(3)} m`);
  for (const [i, way] of ways.entries()) {
    const edge = outline(way), past = edge + .02;
    assert.ok(far[i] - edge >= .03, `${((far[i] - edge) * 100).toFixed(1)} cm past it, way ${i}`);
    assert.ok(light(way[0] * past, way[1] * past) > .2, `${light(way[0] * past, way[1] * past).toFixed(2)} beside it, way ${i}`);
  }
});

test('wherever one is set down the light is as wide on one side of it as on the other, or nearly, and never all hidden', () => {
  const spots: Spot[] = []; for (let x = -15; x < 40; x += .7) for (let y = -14; y < 24; y += .7) { const spot: Spot = {place: 'yard', position: [x, y], yaw: 0}; if (canRest(spot)) spots.push(spot); }
  let turn = 0;
  for (const {place, floor, surface, position: [x, y]} of standable()) {
    const spot = restingPlace({place, floor, surface, position: [x, y], yaw: turn += 2.4, pitch: 0}, []);
    if (typeof spot === 'object') spots.push(spot);
  }
  let held = 0;
  for (const spot of spots) {
    const far = reach(spot), where = `${spot.place} ${spot.floor ?? spot.surface ?? ''} ${spot.position}`;
    assert.ok(evenness(far, .121) >= .6, `${evenness(far, .121).toFixed(2)} at ${where}`); assert.ok(Math.max(...far) > .11, `${Math.max(...far)} at ${where}`); if (Math.max(...far) < .25) held++;
  }
  assert.ok(spots.length > 1500 && held > 100, `${held} of ${spots.length} lie by something`);
});
