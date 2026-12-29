import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {createLightField, lightAt} from '../shared/interior-light.ts';
import {litShader as compile} from './light-shader.ts';
import {createInteriorLight} from '../public/space/interior/light.ts';

const field = createLightField(I, viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING));
// A frame's dials with every term in play: a cool day, a little fill, each room's lamp at its own level and the fire burning.
const DIALS_NOW = {day: [.5, .6, .7], fill: [.01, .02, .03], lamps: I.rooms.map((_, i) => (i + 1) / 20), fire: .7, embers: 1, doorway: .2};
const rgb = (u: {value: THREE.Vector3 | number[]}) => Array.isArray(u.value) ? u.value : [u.value.x, u.value.y, u.value.z];

test('the lit material sums the dials by a vertex\'s weights, as lightAt does', () => {
  const light = createInteriorLight(THREE, {rooms: I.rooms.length}), u = light.uniforms;
  light.set(DIALS_NOW);
  const samples = [[0, [4.2, .6, 1], [0, 1, 0]], [0, [1.2, 3.5, .4], [1, 0, 0]], [0, [9, 3, 0], [0, 0, 1]], [0, [14, 9, 2.7], [0, 0, -1]],
    [0, [3, 10, 0], [0, 0, 1]], [1, [3, 3, 3], [0, 0, 1]], [1, [16, 11, 4], [-1, 0, 0]], [0, [-1, -1, 0], [0, 0, 1]], [0, [8, 9.5, 0], [0, 0, 1]], [0, [7.4, 3.5, 1], [1, 0, 0]]] as const;
  assert.ok(samples.some(([f, p, n]) => field.weigh(f, p, n).spill > 0), 'some sample takes a neighbour\'s spill');
  for (const [floor, p, n] of samples) {
    const w = field.weigh(floor, p, n), lamp = required(w.room, 'w.room') < 0 ? 0 : u.lamps.value[w.room], spilt = w.spillRoom < 0 ? 0 : u.lamps.value[w.spillRoom];
    // the vertex shader's sum (the line pinned below), term for term
    const shaded = [0, 1, 2].map(i => rgb(u.day)[i] * w.day + rgb(u.fill)[i] + rgb(u.warm)[i] * (lamp * w.lamp + spilt * w.spill) + rgb(u.fireWarm)[i] * u.fire.value * w.fire);
    const want = lightAt(field, DIALS_NOW, floor, p, n);
    shaded.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-6, `${p} channel ${i}: ${v} against ${want[i]}`));
  }
  light.dispose();
});

test('every lit material shares one set of uniforms, and set(dials) fills them', () => {
  const light = createInteriorLight(THREE, {rooms: I.rooms.length});
  const a = light.material({}), b = light.material({side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0});
  assert.ok(a.isMeshBasicMaterial && a.vertexColors && b.side === THREE.DoubleSide && b.stencilWrite);
  const [sa, sb] = [compile(a), compile(b)];
  for (const k of ['day', 'fill', 'lamps', 'fire', 'warm', 'fireWarm'] as const) {
    assert.equal(sa.uniforms[k], light.uniforms[k], k); assert.equal(sb.uniforms[k], light.uniforms[k], k);
  }
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey());
  light.set(DIALS_NOW);
  assert.deepEqual(rgb(light.uniforms.day).map(v => +v.toFixed(9)), DIALS_NOW.day);
  assert.deepEqual(rgb(light.uniforms.fill).map(v => +v.toFixed(9)), DIALS_NOW.fill);
  assert.deepEqual([...light.uniforms.lamps.value].map(v => +v.toFixed(6)), DIALS_NOW.lamps);
  assert.ok(Math.abs(light.uniforms.fire.value - DIALS_NOW.fire) < 1e-12);
  light.dispose();
});

test('the shader\'s sum is the one lightSum makes: this exact line, which the test above follows term for term', () => {
  // If either changes, change both: shared/interior-light.js's lightSum and this line in light.js.
  const s = compile(createInteriorLight(THREE, {rooms: I.rooms.length}).material({})), n = I.rooms.length - 1;
  const lines = s.vertexShader.split('\n').map(l => l.trim()).filter(l => /^(float roomLamp|float spillLamp|if \( (light\.w|spill\.y)|vLight =)/.test(l));
  assert.deepEqual(lines, ['float roomLamp = 0.0;', `if ( light.w > -0.5 ) roomLamp = lamps[ int( clamp( light.w, 0.0, ${n}.0 ) + 0.5 ) ];`,
    'float spillLamp = 0.0;', `if ( spill.y > -0.5 ) spillLamp = lamps[ int( clamp( spill.y, 0.0, ${n}.0 ) + 0.5 ) ];`,
    'vLight = day * light.x + fill + warm * ( roomLamp * light.y + spillLamp * spill.x ) + fireWarm * ( fire * light.z );']);
  assert.ok(s.vertexShader.includes('attribute vec2 spill;'));
});

test('the shader patch declares the light attribute and a lamp array sized to the rooms', () => {
  const light = createInteriorLight(THREE, {rooms: I.rooms.length}), s = compile(light.material({}));
  assert.ok(s.vertexShader.includes('attribute vec4 light;'));
  assert.ok(s.vertexShader.includes(`lamps[${I.rooms.length}]`) && I.rooms.length === 18);
  assert.ok(s.vertexShader.includes('varying vec3 vLight;') && /vLight\s*=/.test(s.vertexShader));
  // vLight is set inside main, after the chunks it follows; the fragment multiplies the diffuse colour by it after vertex colour
  assert.ok(s.vertexShader.indexOf('vLight =') > s.vertexShader.indexOf('#include <color_vertex>'));
  assert.ok(s.vertexShader.indexOf('vLight =') > s.vertexShader.indexOf('void main'));
  assert.ok(s.fragmentShader.includes('varying vec3 vLight;') && s.fragmentShader.includes('diffuseColor.rgb *= vLight;'));
  assert.ok(s.fragmentShader.indexOf('diffuseColor.rgb *= vLight;') > s.fragmentShader.indexOf('#include <color_fragment>'));
  assert.ok(s.fragmentShader.indexOf('varying vec3 vLight;') < s.fragmentShader.indexOf('void main'));
  light.dispose();
});

test('a material with a pale base adds it under the light, in a program of its own that shares the uniforms', () => {
  const light = createInteriorLight(THREE, {rooms: I.rooms.length}), plain = light.material({}), based = light.material({base: [.3, .27, .21]});
  const s = compile(based);
  assert.ok(s.fragmentShader.includes('diffuseColor.rgb = ( diffuseColor.rgb + vec3( 0.3000, 0.2700, 0.2100 ) ) * vLight;'));
  assert.ok(!s.fragmentShader.includes('diffuseColor.rgb *= vLight;'));
  assert.ok(s.fragmentShader.indexOf('vec3( 0.3000') > s.fragmentShader.indexOf('#include <color_fragment>'));
  assert.notEqual(based.customProgramCacheKey(), plain.customProgramCacheKey());
  assert.match(based.customProgramCacheKey(), /^interior-light-/);
  assert.equal('base' in based ? based.base : undefined, undefined, 'the base is not passed on to three as a material option');
  assert.equal(s.uniforms.lamps, light.uniforms.lamps);
  light.dispose();
});

test('a glossy or metallic material adds view-dependent sheen modulated by vLight, shares uniforms, and strips finish options', () => {
  const light = createInteriorLight(THREE, {rooms: I.rooms.length});
  const matte = light.material({});
  const porcelain = light.material({sheen: .38, gloss: 48});
  const metal = light.material({sheen: .28, gloss: 24, metallic: .65});
  const sPorc = compile(porcelain), sMetal = compile(metal);
  assert.ok(sPorc.vertexShader.includes('varying vec3 vSheenNormal;') && sPorc.vertexShader.includes('vSheenView = cameraPosition'));
  assert.ok(sPorc.fragmentShader.includes('sheenFres') && sPorc.fragmentShader.includes('48.0') && sPorc.fragmentShader.includes('0.3800'));
  assert.ok(sMetal.fragmentShader.includes('0.6500') && sMetal.fragmentShader.includes('24.0'));
  assert.notEqual(porcelain.customProgramCacheKey(), matte.customProgramCacheKey());
  assert.notEqual(porcelain.customProgramCacheKey(), metal.customProgramCacheKey());
  assert.match(porcelain.customProgramCacheKey(), /^interior-light-/);
  assert.equal('sheen' in porcelain ? porcelain.sheen : undefined, undefined);
  assert.equal('gloss' in porcelain ? porcelain.gloss : undefined, undefined);
  assert.equal('metallic' in metal ? metal.metallic : undefined, undefined);
  assert.equal(sPorc.uniforms.lamps, light.uniforms.lamps);
  assert.equal(sMetal.uniforms.lamps, light.uniforms.lamps);
  const glass = light.material({transparent: true, opacity: .16, depthWrite: false, sheen: .78, gloss: 72, fresnelAlpha: .56});
  const sGlass = compile(glass);
  assert.ok(sGlass.fragmentShader.includes('diffuseColor.a = clamp( diffuseColor.a + sheenFres * 0.5600 + sheenSpec * 0.45, 0.0, 0.92 );'));
  assert.notEqual(glass.customProgramCacheKey(), porcelain.customProgramCacheKey());
  assert.match(glass.customProgramCacheKey(), /^interior-light-.*-fa-0\.560$/);
  assert.equal('fresnelAlpha' in glass ? glass.fresnelAlpha : undefined, undefined, 'fresnelAlpha is not passed on to three as a material option');
  assert.equal(glass.transparent, true);
  assert.equal(glass.depthWrite, false);
  assert.equal(sGlass.uniforms.lamps, light.uniforms.lamps);
  light.dispose();
});

test('a material may ask for a least light, which only the dark calls for', () => {
  const light = createInteriorLight(THREE, {rooms: I.rooms.length}), plain = light.material({}), least = {above: .127, below: .032};
  const dim = light.material({least}), brass = light.material({least, sheen: .28, gloss: 24, metallic: .65}), s = compile(dim);
  // It lifts the sum the weights make, all three channels alike, and by nothing where there is as much already.
  const lift = 'vLight *= max( 1.0, mix( 0.0320, 0.1270, 0.5 + 0.5 * normalize( mat3( modelMatrix ) * normal ).y ) / max( dot( vLight, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ) );';
  assert.ok(s.vertexShader.includes(lift)); assert.ok(s.vertexShader.indexOf(lift) > s.vertexShader.indexOf('vLight = day'));
  assert.ok(compile(brass).vertexShader.includes(lift));
  assert.ok(!compile(plain).vertexShader.includes('vLight *='), 'nobody else has one');
  assert.equal(plain.customProgramCacheKey(), `interior-light-${I.rooms.length}`, 'nor another program');
  assert.equal(new Set([plain, dim, brass].map(m => m.customProgramCacheKey())).size, 3);
  assert.match(dim.customProgramCacheKey(), /^interior-light-/); assert.equal('least' in dim, false);
  assert.equal(s.uniforms.lamps, light.uniforms.lamps); light.dispose();
});
