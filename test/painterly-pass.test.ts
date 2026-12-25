import type * as THREE from 'three';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {PainterlyPass, canPaint} from '../public/space/painterly-pass.ts';

test('the painterly pass needs a context that can render to half-float colour', () => {
  const gl = (names: readonly string[]) => ({getExtension: (name: string) => names.includes(name) ? {} : null});
  assert.equal(canPaint(gl(['EXT_color_buffer_float'])), true);
  assert.equal(canPaint(gl(['EXT_color_buffer_half_float'])), true);
  assert.equal(canPaint(gl(['EXT_color_buffer_float', 'EXT_color_buffer_half_float'])), true);
  assert.equal(canPaint(gl(['OES_texture_float_linear', 'WEBGL_lose_context'])), false);
  assert.equal(canPaint(gl([])), false);
  // A context that is already lost answers null for every extension, and one that throws must not break start-up.
  assert.equal(canPaint({getExtension() { throw new Error('lost'); }}), false);
  assert.equal(canPaint(null), false);
});

test('the painterly pass masks the lake in the yard and nothing indoors, where the downstairs floor lies at the water\'s height', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const drawn: THREE.Object3D[] = [], renderer = {setRenderTarget() {}, render(scene: THREE.Object3D) { drawn.push(scene); }};
  const pass = new PainterlyPass(THREE, renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const mask = () => pass.canvas.uniforms.waterMask.value;
  assert.match(pass.canvas.fragmentShader, /float water=max\(waterMask,through\)\*land\*/);
  pass.render(scene, camera); assert.equal(mask(), 1);
  pass.render(scene, camera, {water: false}); assert.equal(mask(), 0);
  pass.render(scene, camera, {water: true}); assert.equal(mask(), 1);
  pass.render(scene, camera, {water: false}); pass.render(scene, camera); assert.equal(mask(), 1, 'the yard is masked again by default');
  assert.equal(drawn.filter(x => x === scene).length, 5);
  pass.dispose();
});

test('the painterly pass draws the views after the scene and before the filter, and tells the filter where they lie', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const order: unknown[][] = [], renderer = {setRenderTarget(t: unknown) { order.push(['target', t]); }, render(scene: THREE.Object3D) { order.push(['render', scene]); }};
  const pass = new PainterlyPass(THREE, renderer, {stencil: true}), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), u = pass.canvas.uniforms;
  assert.equal(pass.sceneTarget.stencilBuffer, true); assert.equal(pass.sceneTarget.resolveStencilBuffer, false);
  assert.deepEqual([pass.depth.format, pass.depth.type], [THREE.DepthStencilFormat, THREE.UnsignedInt248Type]);
  const eyes = [new THREE.Matrix4().makeTranslation(1, 2, 3), new THREE.Matrix4().makeTranslation(4, 5, 6)];
  const views = {prepared: [{rect: [.1, .2, .3, .4], eye: eyes[0]}, {rect: [0, 0, 1, 1], eye: eyes[1]}], draw(r: object) { assert.equal(r, renderer); order.push(['views']); }};
  pass.render(scene, camera, {water: false, views});
  assert.deepEqual(order.slice(0, 3), [['target', pass.sceneTarget], ['render', scene], ['views']]);
  assert.equal(order.filter(e => e[0] === 'views').length, 1);
  assert.equal(u.viewCount.value, 2); assert.deepEqual(u.viewRect.value[0].toArray(), [.1, .2, .3, .4]);
  assert.ok(u.viewEye.value[1].equals(eyes[1]));
  assert.match(pass.canvas.fragmentShader, /uniform int viewCount;uniform vec4 viewRect\[3\];uniform mat4 viewEye\[3\];/);
  // Where rectangles overlap, the tighter one is found first: the uniforms are filled smallest first.
  const wide = {rect: [0, 0, 1, 1], eye: eyes[0]}, mid = {rect: [.2, .2, .7, .8], eye: eyes[1]}, tight = {rect: [.4, .4, .5, .5], eye: new THREE.Matrix4()};
  pass.render(scene, camera, {views: {prepared: [wide, mid, tight], draw() {}}});
  assert.deepEqual(u.viewRect.value.map((r: THREE.Vector4) => r.toArray()), [tight.rect, mid.rect, wide.rect]);
  assert.ok(u.viewEye.value[2].equals(eyes[0]) && u.viewEye.value[1].equals(eyes[1]));
  // A draw that reports failure drew nothing: the filter is told of no views.
  pass.render(scene, camera, {views: {prepared: [wide], draw: () => false}});
  assert.equal(u.viewCount.value, 0);
  // Without views the filter is told of none, and the pass is as before.
  order.length = 0; pass.render(scene, camera);
  assert.equal(u.viewCount.value, 0); assert.ok(!order.some(e => e[0] === 'views'));
  pass.dispose();
});

test('with something drawn over the views, only that last draw into the scene target resolves its depth', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const pass: {p?: PainterlyPass} = {}, seen: unknown[][] = [], renderer = {setRenderTarget() {}, render(scene: THREE.Object3D) { seen.push([scene.name, required(pass.p, 'pass.p').sceneTarget.resolveDepthBuffer]); }};
  pass.p = new PainterlyPass(THREE, renderer, {stencil: true});
  const scene = new THREE.Scene(), yard = new THREE.Scene(), top = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.name = 'rooms'; yard.name = 'yard'; top.name = 'over';
  const views = {prepared: [], draw(r: typeof renderer) { r.render(yard); return true; }, over(r: typeof renderer) { r.render(top); }};
  pass.p.render(scene, camera, {water: false, views});
  assert.deepEqual(seen.slice(0, 3), [['rooms', false], ['yard', false], ['over', true]]);
  assert.equal(pass.p.sceneTarget.resolveDepthBuffer, true);
  // without an `over`, every draw resolves its depth as before
  seen.length = 0; pass.p.render(scene, camera, {water: false, views: {prepared: [], draw(r: typeof renderer) { r.render(yard); }}});
  assert.deepEqual(seen.slice(0, 2), [['rooms', true], ['yard', true]]);
  // a views draw that throws leaves the target resolving its depth
  assert.throws(() => required(pass.p, 'pass.p').render(scene, camera, {views: {prepared: [], draw() { throw new Error('x'); }, over() {}}}));
  assert.equal(pass.p.sceneTarget.resolveDepthBuffer, true);
  pass.p.dispose();
});

test('the painterly pass builds its depth-stencil scene target only when asked; by default its target is the plain one', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js'), renderer = {setRenderTarget() {}, render() {}};
  const plain = new PainterlyPass(THREE, renderer), want = new THREE.DepthTexture(1, 1);
  assert.equal(plain.sceneTarget.stencilBuffer, false); assert.equal(plain.sceneTarget.depthBuffer, true); assert.equal(plain.sceneTarget.samples, 4);
  assert.deepEqual([plain.depth.format, plain.depth.type], [want.format, want.type]);
  assert.equal(plain.sceneTarget.depthTexture, plain.depth);
  const marked = new PainterlyPass(THREE, renderer, {stencil: true});
  assert.equal(marked.sceneTarget.stencilBuffer, true); assert.equal(marked.sceneTarget.resolveStencilBuffer, false);
  assert.deepEqual([marked.depth.format, marked.depth.type], [THREE.DepthStencilFormat, THREE.UnsignedInt248Type]);
  plain.dispose(); marked.dispose();
});
