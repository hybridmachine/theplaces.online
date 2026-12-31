import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import type {Camera, Material, Mesh, Object3D, Points, Scene} from 'three';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {required} from '../shared/guards.ts';
import {WORLD_DAY, calendar, realTime, weather} from '../shared/world.ts';
import {Stopped} from '../public/space/chess-visit.ts';
import {openChess} from '../public/space/chess/index.ts';
import {LATEST, type ShipFrame} from '../public/space/ship-transition.ts';
import {chessFault} from '../public/space/view-settings.ts';
import {browser} from './chess-table.ts';
import {StubElement} from './jigsaw-page.ts';

const FRAME = {tier: 'full', calendar: calendar(0, 0), weather: weather(0, 0), motionSeconds: 3, reducedMotion: false, paused: false} as unknown as ShipFrame;
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(done => setImmediate(done)); };
type Drawn = {meshes: (Mesh | Points)[]; materials: Set<unknown>};
type Sheet = StubElement & {rel: string; onload(): void; onerror(): void};
const isSheet = (node: StubElement): node is Sheet => 'rel' in node;

class Part extends StubElement {
  dataset: Record<string, string> = {};
  matches() { return true; } blur() {}
  getBoundingClientRect() { return {left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800}; }
  remove() { const from = this.parentNode?.children; from?.splice(from.indexOf(this), 1); Reflect.deleteProperty(this, 'parentNode'); }
  before(...nodes: StubElement[]) { const {children} = this.parentNode; for (const node of nodes) { if (node instanceof Part && node.parentNode) node.remove(); node.parentNode = this.parentNode; children.splice(children.indexOf(this), 0, node); } }
  after(...nodes: StubElement[]) { const {children} = this.parentNode; for (const node of nodes) node.parentNode = this.parentNode; children.splice(children.indexOf(this) + 1, 0, ...nodes); }
  // The letters are painted by a real browser only.
  getContext() { return null as unknown as ReturnType<StubElement['getContext']>; }
}

type Module = typeof import('../public/space/chess/index.ts');
/** The module as it is before any box has been opened, when it has no style sheet. */
const fresh = async (): Promise<Module> => await import(`../public/space/chess/index.ts?${Math.random()}`) as Module;

/** The real chess world, on a page, a graphics card and a computer to play against that are all made up. */
function cabin(t: TestContext, {slow = false, search = '', from = {openChess}}: {slow?: boolean; search?: string; from?: Pick<Module, 'openChess'>} = {}) {
  const page = Object.assign(new EventTarget(), {
    hidden: false, activeElement: null as StubElement | null, elementFromPoint: () => null, defaultView: Object.assign(new EventTarget(), {devicePixelRatio: 1}), createElement: (tag: string): Part => new Part(tag, page),
    querySelector(selector: string) { const all = (node: StubElement): StubElement[] => [node, ...node.children.flatMap(all)]; return all(body).find(node => selector[0] === '#' ? node.id === selector.slice(1) : 'rel' in node) ?? null; }
  }), body: Part = new Part('body', page), head = new Part('head', page), world = new Part('canvas', page), panel = new Part('section', page), listening: AbortSignal[] = [];
  const worlds: {dispose(): void}[] = []; t.after(() => { for (const made of worlds) made.dispose(); });   // before the page goes
  world.id = 'world'; panel.id = 'chess-panel'; panel.hidden = true; body.append(head, world, panel);
  if (!slow) head.append = (...nodes) => { StubElement.prototype.append.apply(head, nodes); for (const node of nodes) if (isSheet(node)) setImmediate(() => node.onload()); };
  const workers: (EventTarget & {ended: boolean; url: string; put: number; come(): void})[] = [], heard = new EventTarget(), crew = {comes: true};
  const values = {
    document: Object.assign(page, {head, body}), innerWidth: 1280, innerHeight: 800, requestAnimationFrame: (act: () => void) => setImmediate(act),
    addEventListener: (type: string, act: EventListener, options: AddEventListenerOptions) => { if (options?.signal) listening.push(options.signal); heard.addEventListener(type, act, options); },
    location: {search},
    Worker: class extends EventTarget {
      ended = false; put = 0; url: string; constructor(url: URL) { super(); this.url = `${url}`; workers.push(this); if (crew.comes) setImmediate(() => this.come()); }
      come() { this.dispatchEvent(Object.assign(new Event('message'), {data: {ready: true}})); } postMessage() { this.put++; } terminate() { this.ended = true; }
    }
  };
  for (const [name, value] of Object.entries(values)) { const was = Object.getOwnPropertyDescriptor(globalThis, name); t.after(() => was ? Object.defineProperty(globalThis, name, was) : Reflect.deleteProperty(globalThis, name)); Object.defineProperty(globalThis, name, {configurable: true, writable: true, value}); }
  // What the renderer was left with by the ship, none of it as the island wants it.
  const target = {name: 'the ship\'s own'}, plane = {}, state = {target: target as unknown, viewport: new THREE.Vector4(1, 2, 3, 4), scissor: new THREE.Vector4(5, 6, 7, 8), scissorTest: true}, drawn: Drawn[] = []; let fail: string | null = null; const dead = new Set<string>();
  const may = (what: string) => { if (fail === what) throw new Error(what); };
  // As three has it: what is wrong with a program is known only after something has been drawn with it.
  const programs = new Map<unknown, {programs: Map<string, {diagnostics?: {runnable: boolean}}>}>();
  const wear = (worn: unknown, name: string) => { if (!(worn instanceof THREE.MeshBasicMaterial) && dead.has(worn instanceof THREE.MeshStandardMaterial ? 'carved' : name)) programs.set(worn, {programs: new Map([['whole', {}], ['broken', {diagnostics: {runnable: false}}]])}); };
  let lost = 0;
  const renderer = {
    forceContextLoss() { lost++; },
    properties: {get: (worn: unknown) => programs.get(worn) ?? {}},
    toneMapping: THREE.NoToneMapping, toneMappingExposure: .7, clippingPlanes: [plane], autoClear: false, shadowMap: {enabled: false, type: THREE.BasicShadowMap},
    getRenderTarget: () => state.target, setRenderTarget(next: unknown) { state.target = next; }, getScissorTest: () => state.scissorTest, setScissorTest(on: boolean) { state.scissorTest = on; },
    getViewport: (to: typeof state.viewport) => to.copy(state.viewport), setViewport(x: number | typeof state.viewport, y = 0, z = 0, w = 0) { if (typeof x === 'number') state.viewport.set(x, y, z, w); else state.viewport.copy(x); },
    getScissor: (to: typeof state.scissor) => to.copy(state.scissor), setScissor(to: typeof state.scissor) { state.scissor.copy(to); }, initTexture() {}, compileAsync: async () => { may('compileAsync'); },
    render(scene: Scene, camera: Camera) {
      assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping); assert.equal(state.target, null); may('render');
      const meshes: (Mesh | Points)[] = [], look = (node: Object3D) => { if (!node.visible) return; if ((node instanceof THREE.Mesh || node instanceof THREE.Points) && node.layers.test(camera.layers) && !(node instanceof THREE.InstancedMesh && !node.count)) meshes.push(node); node.children.forEach(look); }; look(scene);
      for (const mesh of meshes) { wear(mesh.material, mesh.name); if (renderer.shadowMap.enabled && mesh instanceof THREE.Mesh && mesh.castShadow && scene.children.some(o => o instanceof THREE.DirectionalLight && o.castShadow)) wear(mesh.customDepthMaterial, 'shadow'); }
      drawn.push({meshes, materials: new Set(meshes.map(({material}) => material))});
    }
  };
  const settings = () => structuredClone({...state, viewport: state.viewport.toArray(), scissor: state.scissor.toArray(), tone: renderer.toneMapping, exposure: renderer.toneMappingExposure, planes: renderer.clippingPlanes.length, own: renderer.clippingPlanes[0] === plane, clear: renderer.autoClear, shadow: {...renderer.shadowMap}});
  const left: Error[] = [], asking = {each() {}}, host = {renderer, tier: 'full', failed: false, get disposed() { asking.each(); return false; }, chess: {leave: (why: Error) => { left.push(why); }}}, sheets = () => head.children.filter(isSheet);
  const open = (closing = new AbortController()) => {
    const said: {world?: Awaited<ReturnType<typeof openChess>>; error?: unknown} = {}, done = from.openChess(THREE, host as unknown as Parameters<typeof openChess>[1], {storage: browser(), reduced: false, signal: closing.signal}).then(made => { said.world = made; worlds.push(made); }, (error: unknown) => { said.error = error; });
    return {closing, said, done, async world() { await done; assert.equal(said.error, undefined); return required(said.world, 'a world'); }};
  };
  return {host, crew, get lost() { return lost; }, body, page, panel, workers, listening, renderer, drawn, left, asking, sheets, settings, open, breaking(what: string | null) { fail = what; }, killing(...names: string[]) { for (const name of names) dead.add(name); }, ids: () => body.children.map(({id}) => id).filter(Boolean)};
}

test('every opening waits for the style sheet, and one that fails is asked for again', async t => {
  const it = cabin(t, {slow: true}), first = it.open(); await settle(); assert.equal(it.sheets().length, 1); first.closing.abort();
  // The second comes while the sheet is still on its way.
  const second = it.open(); await new Promise(done => setTimeout(done, 400)); assert.equal(it.sheets().length, 1, 'asked for once'); assert.deepEqual(second.said, {}, 'nothing is measured without it');
  it.sheets()[0].onerror(); await Promise.all([first.done, second.done]); assert.match(String(first.said.error), /./); assert.match(String(second.said.error), /style sheet/); assert.equal(it.sheets().length, 0); assert.deepEqual(it.ids(), ['world', 'chess-panel']);
  const third = it.open(); await settle(); assert.equal(it.sheets().length, 1); it.sheets()[0].onload(); await third.world();
  const fourth = it.open(); await fourth.world(); assert.equal(it.sheets().length, 1, 'and is kept');
});

test('the warm-up draws one material to a frame, and then everything', async t => {
  const it = cabin(t), world = await it.open().world(); assert.equal(it.drawn.length, 0);
  while (world.warming) { assert.ok(it.drawn.length < 30); world.warm(FRAME); }
  const last = required(it.drawn.pop(), 'a picture'), parts = it.drawn; assert.ok(last.materials.size > 4); assert.ok(last.meshes.filter(mesh => /^(light|dark)-\d$/.test(mesh.name)).length === 12, 'with every carving');
  for (const {materials, meshes} of parts) assert.ok(materials.size <= 1, `${materials.size}: ${meshes.map(({name}) => name).join(' ')}`);
  assert.deepEqual(new Set(parts.flatMap(({materials}) => [...materials])), last.materials, 'and each has had its turn');
  world.draw(FRAME); assert.equal(it.drawn.at(-1)?.meshes.length, last.meshes.length - 3, 'all but the marks, the arrow and the line of attack, afterwards');
});

test('the cabin is drawn again and again while the set is made', async t => {
  const it = cabin(t); let pictures = 0; const frame = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = act => { pictures++; return frame(act); }; const world = await it.open().world(); assert.ok(world);
  // Making it takes 60 ms on a fast machine, and one picture was all there was, after all of that.
  assert.ok(pictures > 3, `${pictures}`);
});

test('whatever goes wrong in a picture, the renderer is left as it was found', async t => {
  const it = cabin(t), found = it.settings(), world = await it.open().world(); assert.deepEqual(it.settings(), found, 'after the shaders');
  world.warm(FRAME); assert.deepEqual(it.settings(), found); world.draw(FRAME); assert.deepEqual(it.settings(), found);
  it.breaking('render'); assert.throws(() => world.draw(FRAME), /render/); assert.deepEqual(it.settings(), found); assert.throws(() => world.warm(FRAME), /render/); assert.deepEqual(it.settings(), found);
  it.breaking('compileAsync'); const other = it.open(); await other.done; assert.match(String(other.said.error), /compileAsync/); assert.deepEqual(it.settings(), found);
});

test('a computer that gives up twice asks for the box to be folded, with the game kept', async t => {
  t.mock.method(console, 'warn', () => {}); const it = cabin(t), {play} = await it.open().world(); assert.equal(it.workers.length, 2, 'both are there before anything is asked'); play.begin({opponent: 'boy', minutes: 0, warnings: false}); play.tap(12); play.tap(28); assert.deepEqual(it.workers.map(({put}) => put), [1, 0]);
  it.workers[0].dispatchEvent(new Event('error', {cancelable: true})); await settle(); assert.equal(it.workers[1].put, 1, 'the other is asked first'); assert.equal(it.left.length, 0);
  it.workers[1].dispatchEvent(new Event('error', {cancelable: true})); await settle(); const [why] = it.left; assert.ok(why instanceof Stopped); assert.equal(why.message, 'The computer can\'t go on just now. Your game is kept.'); assert.equal(it.left.length, 1); assert.equal(play.moves.length, 1); play.dispose(); assert.ok(it.workers.every(({ended}) => ended));
});

test('the box waits for the computer to come, and stays shut if it can\'t', async t => {
  const it = cabin(t); it.crew.comes = false; const first = it.open(); await new Promise(done => setTimeout(done, 300)); assert.deepEqual(first.said, {}); assert.equal(it.workers.length, 1); assert.deepEqual(it.ids(), ['world', 'chess-panel']); it.crew.comes = true; it.workers[0].come(); await first.world();
  it.crew.comes = false; const second = it.open(); await settle(); it.workers.at(-1)?.dispatchEvent(new Event('error', {cancelable: true})); await second.done; assert.match(String(second.said.error), /stopped working/); assert.deepEqual(it.ids().filter(id => id === 'chess-board').length, 1, 'only that of the first');
  const third = it.open(); await settle(); third.closing.abort(); it.workers.at(-1)?.come(); await third.done; assert.ok(it.workers.slice(2).every(({ended}) => ended), 'nobody is left behind');
});

test('what never comes is given up after a while, and asked for again', async t => {
  const it = cabin(t, {slow: true, from: await fresh()}), pass = async (ms: number) => { t.mock.timers.tick(ms); await settle(); }; t.mock.timers.enable({apis: ['setTimeout']});
  const first = it.open(); await settle(); assert.equal(it.sheets().length, 1); await pass(LATEST - 1); assert.deepEqual(first.said, {}); await pass(1); await first.done; assert.match(String(first.said.error), /style sheet never came/); assert.equal(it.sheets().length, 0); const address = () => String(Reflect.get(it.sheets()[0], 'href')); assert.ok(it.workers.every(({ended}) => ended)); assert.deepEqual(it.ids(), ['world', 'chess-panel']);
  // One that was cancelled takes nothing from the next, which has all of the time for itself.
  const second = it.open(); await settle(); assert.notEqual(address(), '/space/chess/chess.css', 'or the browser would wait for the same answer again'); assert.match(address(), /^\/space\/chess\/chess\.css\?/); second.closing.abort(); await pass(LATEST / 2); const third = it.open(); await pass(LATEST / 2); await second.done; assert.equal(it.sheets().length, 1); assert.deepEqual(third.said, {}); t.mock.timers.reset(); it.sheets()[0].onload(); await third.world();
  it.crew.comes = false; t.mock.timers.enable({apis: ['setTimeout']}); const fourth = it.open(); for (let i = 0; i < 400; i++) await pass(1); assert.deepEqual(fourth.said, {}); await pass(LATEST); await fourth.done; assert.match(String(fourth.said.error), /engine never came/);
});

test('an opening that is cancelled lets go of everything at once', async t => {
  const it = cabin(t, {slow: true, from: await fresh()});
  for (let i = 0; i < 4; i++) { const opening = it.open(); await settle(); opening.closing.abort(); await settle(); assert.match(String(opening.said.error), /closed/); assert.equal(it.workers.filter(({ended}) => !ended).length, 0, `${i}, waiting for the style sheet`); }
  assert.equal(it.sheets().length, 1, 'which is still on its way'); it.sheets()[0].onload(); it.crew.comes = false; const opening = it.open(); await new Promise(done => setTimeout(done, 300)); assert.deepEqual(opening.said, {}); opening.closing.abort(); await settle(); assert.match(String(opening.said.error), /closed/); assert.ok(it.workers.every(({ended}) => ended)); assert.deepEqual(it.ids(), ['world', 'chess-panel']);
});

test('?chessFail= breaks one thing at a time, and only with ?check', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const search of ['?chessFail=scene', '?check', '']) assert.equal(chessFault(search), null); assert.equal(chessFault('?check&chessFail=scene'), 'scene');
  const at = (fault: string) => cabin(t, {search: `?check&chess=1&chessFail=${fault}`}), clean = (it: ReturnType<typeof cabin>) => { assert.deepEqual(it.ids(), ['world', 'chess-panel']); assert.ok(it.workers.every(({ended}) => ended)); };
  for (const [fault, why] of [['worker', /needs a Worker/], ['scene', /Asked to fail/]] as const) { const it = at(fault), opening = it.open(); await opening.done; assert.match(String(opening.said.error), why, fault); clean(it); }
  const load = cabin(t, {slow: true, search: '?check&chessFail=load', from: await fresh()}), opening = load.open(); await settle(); assert.match(String(Reflect.get(load.sheets()[0], 'href')), /missing/); load.sheets()[0].onerror(); await opening.done; assert.match(String(opening.said.error), /style sheet/); clean(load);
  for (const [fault, urls] of [['engine', [/fail=stop/, /worker\.js$/]], ['engine-twice', [/fail=stop/, /fail=stop/]], ['search', [/fail=search/, /fail=search/]], ['other', [/worker\.js$/, /worker\.js$/]]] as const) { const it = at(fault); await it.open().world(); for (const [i, url] of urls.entries()) assert.match(it.workers[i].url, url, fault); }
  warn.mock.resetCalls(); const plain = at('texture'), world = await plain.open().world(); assert.equal(warn.mock.callCount(), 3); warmed(world); world.draw(FRAME); const last = required(plain.drawn.at(-1), 'a picture'); assert.ok(!named(last, 'letters')); assert.ok(named(last, 'sea') && named(last, 'dark-6'));
  // The view is lost over dark's first move, and not twice.
  const it = at('context'), seen = await it.open().world(); warmed(seen); seen.draw(FRAME); assert.equal(it.lost, 0); seen.play.begin({opponent: 'boy', minutes: 0, warnings: false}); seen.draw(FRAME); assert.equal(it.lost, 0); seen.play.tap(12); seen.play.tap(28); seen.draw(FRAME); seen.draw(FRAME); assert.equal(it.lost, 1);
});

test('a warm-up that throws leaves every part where the camera can see it', async t => {
  const it = cabin(t), world = await it.open().world(); world.warm(FRAME); let root: Object3D = required(it.drawn[0]?.meshes[0], 'something drawn'); while (root.parent) root = root.parent;
  const unseen = () => { const names: string[] = []; root.traverse(part => { if (part.layers.mask !== 1) names.push(part.name); }); return names; }; assert.deepEqual(unseen(), []);
  let hidden = 0; it.renderer.render = () => { hidden = unseen().length; throw new Error('render'); }; assert.throws(() => world.warm(FRAME), /render/); assert.ok(hidden > 3, 'all but one material were out of sight'); assert.deepEqual(unseen(), []);
});

test('a set given up while it is made leaves nothing behind', async t => {
  const it = cabin(t), whole = await it.open().world(); assert.deepEqual(it.ids(), ['world', 'chess-board', 'chess-keys', 'chess-panel']); assert.equal(it.listening.some(signal => signal.aborted), false);
  whole.dispose(); assert.deepEqual(it.ids(), ['world', 'chess-panel']); assert.ok(it.listening.every(signal => signal.aborted)); assert.equal(it.panel.className, ''); assert.equal(it.panel.inert, false);
  // Of all that was made, textures and materials say when they are let go.
  const kept = new Set<object>(), {Texture, Material} = THREE, let_go = (thing: object) => { kept.delete(thing); };
  const watch = (kind: {prototype: {dispose(): void}}) => { const {dispose} = kind.prototype; t.mock.method(kind.prototype, 'dispose', function(this: object) { let_go(this); Reflect.apply(dispose, this, []); }); };
  watch(Texture); watch(Material as unknown as {prototype: Material});
  t.mock.method(it.renderer, 'initTexture', (texture: object) => { kept.add(texture); });
  for (const wait of [1, 4, 9, 'shaders'] as const) {
    const {closing, done, said} = it.open(); if (wait === 'shaders') it.renderer.compileAsync = async () => { closing.abort(); }; else { let asked = 0; it.asking.each = () => { if (++asked === wait) closing.abort(); }; }
    await done; assert.match(String(said.error), /closed before it had opened/, `after ${wait}`); it.asking.each = () => {}; assert.equal(kept.size, 0); assert.deepEqual(it.ids(), ['world', 'chess-panel']); assert.ok(it.listening.every(signal => signal.aborted)); assert.equal(it.panel.className, '');
  }
});

test('the shared hour and weather light the board, and a pause holds the sea but not a piece on its way', async t => {
  const it = cabin(t), host: {lastCelestial: number | null} = Object.assign(it.host, {lastCelestial: null as number | null}), {play, draw} = await it.open().world(), at = (hour: number) => calendar(0, realTime(0, (135 + hour / 24) * WORLD_DAY));
  const frame = (hour: number, more: Partial<ShipFrame> = {}) => { draw({...FRAME, calendar: at(hour), weather: {...FRAME.weather, cloud: .1, rain: 0}, ...more}); const drawn = required(it.drawn.at(-1), 'a picture').meshes, sea = required(drawn.find(({name}) => name === 'sea'), 'the sea').material, pawns = required(drawn.find(({name}) => name === 'light-1'), 'the pawns');
    assert.ok(sea instanceof THREE.ShaderMaterial && pawns instanceof THREE.InstancedMesh); const {swell, seconds, lanterns, cloudDrift, sunAt} = sea.uniforms; return {sea: [swell.value, seconds.value, cloudDrift.value.x], lanterns: lanterns.value, sun: sunAt.value.toArray().join(), pawns: [...pawns.instanceMatrix.array].join()}; };
  const day = frame(15), later = frame(15, {motionSeconds: 9}), night = frame(22); assert.equal(day.lanterns, 0); assert.equal(night.lanterns, 1); for (const i of [0, 1, 2]) assert.notEqual(day.sea[i], later.sea[i]);
  play.begin({opponent: 'boy', minutes: 0, warnings: false}); play.tap(12); play.tap(28); const going = frame(15, {paused: true}); await new Promise(done => setTimeout(done, 90)); const on = frame(15, {paused: true}); assert.deepEqual(on.sea, going.sea, 'the sea is held'); assert.notEqual(on.pawns, going.pawns, 'the piece goes on');
  // Reduced motion holds the motion clock, and the view says when it keeps the sky at. The hour goes on.
  host.lastCelestial = at(15).total; const [a, b] = [15, 22].map(hour => frame(hour, {reducedMotion: true, motion: false})); assert.deepEqual(a.sea, b.sea); assert.equal(a.sun, b.sun); assert.equal(b.lanterns, 1);
});

const warmed = (world: Awaited<ReturnType<typeof openChess>>) => { let frames = 0; while (world.warming) { assert.ok(frames++ < 40); world.warm(FRAME); } };
const named = (drawn: Drawn, name: string) => drawn.meshes.find(mesh => mesh.name === name);

test('without the shader of the stars, the glows, the letters or the foot shadows there is a game without them', async t => {
  const it = cabin(t); it.killing('stars', 'glows', 'beacons', 'contact', 'arrow'); const world = await it.open().world(); warmed(world); world.draw(FRAME);
  const last = required(it.drawn.at(-1), 'a picture'); for (const name of ['stars', 'glows', 'beacons', 'contact', 'arrow']) assert.ok(!named(last, name), name);
  for (const name of ['sky', 'sea', 'box', 'shores', 'light-1', 'dark-6']) assert.ok(named(last, name), name);
  world.dispose(); assert.deepEqual(it.ids(), ['world', 'chess-panel']);
});

test('without their shaders the sky and the sea are plain, and follow the hour', async t => {
  const it = cabin(t); it.killing('sky', 'sea'); const world = await it.open().world(); warmed(world);
  const at = (hour: number, tier = 'full') => { world.draw({...FRAME, tier, calendar: calendar(0, realTime(0, (135 + hour / 24) * WORLD_DAY)), weather: {...FRAME.weather, cloud: .1, rain: 0}} as unknown as ShipFrame); const last = required(it.drawn.at(-1), 'a picture'); return ['sky', 'sea'].map(name => { const material = named(last, name)?.material; assert.ok(material instanceof THREE.MeshBasicMaterial, name); return material.color.toArray(); }); };
  const [day, night] = [at(12), at(0)]; for (const i of [0, 1]) assert.ok(day[i][2] > night[i][2] * 2, `${day[i].join()} by day and ${night[i].join()} at night`);
  // Stepping down has nothing left to change in them.
  at(12, 'light'); at(12, 'plain');
});

for (const [name, what] of [['carved', 'the board'], ['marks', 'its marks']]) test(`without the shader of ${what} the box won't open`, async t => {
  const it = cabin(t), found = it.settings(); it.killing(name); const world = await it.open().world(); assert.throws(() => { warmed(world); }, /board cannot be drawn/); assert.equal(world.warming, true); assert.deepEqual(it.settings(), found);
});

test('without the shader of the cast shadows they are painted', async t => {
  const it = cabin(t); it.killing('shadow'); const world = await it.open().world(); warmed(world); world.draw(FRAME);
  const lean = () => { const material = named(required(it.drawn.at(-1), 'a picture'), 'contact')?.material; assert.ok(material instanceof THREE.ShaderMaterial); return material.uniforms.lean.value.length(); };
  assert.ok(lean() > 0); world.draw({...FRAME, tier: 'light'} as ShipFrame); world.draw(FRAME); assert.ok(lean() > 0, 'and stay so');
});

test('a board that fails when the tier steps down ends the visit', async t => {
  const it = cabin(t), world = await it.open().world(); warmed(world); world.draw(FRAME); it.killing('carved'); assert.throws(() => { world.draw({...FRAME, tier: 'light'} as ShipFrame); }, /board cannot be drawn/);
});
