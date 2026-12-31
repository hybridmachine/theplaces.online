// The world inside the captain's chess box, for a visitor aboard the Celestial. Loaded only when the box is opened. It draws with the view's own
// renderer, whose settings it puts back after each picture, so that the cabin never shows that it has been away.
import type {Mesh, Points} from 'three';
import {blankLight, chessLight, windOver} from '../../../shared/chess-light.ts';
import {integratedWind} from '../../../shared/wind.ts';
import type {BrowserStorage} from '../../visit-memory.ts';
import {Stopped} from '../chess-visit.ts';
import {assemble} from '../ship/index.ts';
import {inTime, type ShipFrame, type ShipHost, type ShipMetrics} from '../ship-transition.ts';
import {chessFault} from '../view-settings.ts';
import type {Eye} from './camera.ts';
import {createEngine, workersThat} from './engine.ts';
import {paintInSteps} from './finish.ts';
import {CHESS_KEY, ChessMemory} from './memory.ts';
import {carveInSteps} from './pieces.ts';
import {ChessPlay} from './play.ts';
import {broken} from './programs.ts';
import {islandInSteps, type Marks} from './scene.ts';
import {sandglassesInSteps, type Sandglasses} from './sandglasses.ts';
import {createEar, type Hear} from './sounds.ts';
import {swallowInSteps, type Swallow} from './swallow.ts';
import {chessTable, type Shot} from './table.ts';
import {BoardView} from './view.ts';
import {createShine} from './weather.ts';
import {chessWords} from './words.ts';

type Three = typeof import('three');
export interface ChessMetrics extends ShipMetrics {compiled?: number; warmed?: number; uploads?: number[]}
export interface ChessWorld {
  play: ChessPlay; metrics: ChessMetrics;
  /** Where the player is looking from. */
  readonly eye: Eye;
  /** Draws a part where it won't be seen, since the graphics card prepares much of what it needs only then. Asked again until `warming` is false. */
  warm(frame: ShipFrame): void;
  readonly warming?: boolean;
  /** `eye` is for the way in and out. Without it, it is the player's own. */
  draw(frame: ShipFrame, eye?: Shot): void;
  resize(): void;
  /** Whether the board and what is written beside it can be seen and used. */
  use(on: boolean): void;
  /** Gives the keyboard to the board. */
  focus(): void;
  /** Steps back from whatever is open or held. False if the box may be folded. */
  back(): boolean;
  /** Who is to be told when a sound is to be heard. Until somebody is, there are none. */
  hear(hear: Hear): void;
  /** The game and what was in the last picture, in words. */
  describe(): string;
  dispose(): void;
}

const KEYS = 'Keys: arrows move the marker, Enter picks up and puts down, Escape lets go, rises or folds the box, D dives, Shift and arrows turn, plus and minus zoom, 0 shows the whole board.';
const UNABLE = 'The computer can\'t go on just now. Your game is kept.';
// The sea is timed from here and not from the start of the world, or its waves would move in jerks: a shader counts only so finely.
const START = 40;
// Every kind of mark at once, for the warm-up. The first piece picked up would otherwise wait for them.
const MARKS: Marks = {from: 0, quiet: [1], captures: [2], last: [3, 4], check: 5, cursor: 6, told: [7], reach: [8]};

/** Throws if there could be no game: with nobody to think for the opponent, or a game kept by a later version, which must be left alone. */
export function canOpenChess(memory: Pick<ChessMemory, 'locked'>) {
  if (typeof Worker === 'undefined') throw new Error('Chess needs a Worker for the opponent.');
  if (memory.locked) throw new Error('The game kept here is from a later version.');
}

/** What is written beside the board has its own style sheet, which has to be there before anything is measured. */
let sheet: {link: HTMLLinkElement; coming: Promise<void>} | null = null, late = 0;
/** Every opening waits for the same one, which may still be on its way for an opening that was given up. One that fails, or never comes, is asked for again,
 * under another name if it is late, or the browser would only wait for the first. */
const dressed = async (fault: string | null, signal: AbortSignal) => {
  const forget = (link: HTMLLinkElement) => { link.remove(); if (sheet?.link === link) sheet = null; };
  sheet ??= (() => {
    const link = Object.assign(document.createElement('link'), {rel: 'stylesheet', href: `/space/chess/${fault === 'load' ? 'missing' : 'chess'}.css${late ? `?again=${late}` : ''}`});
    const coming = new Promise<void>((resolve, reject) => { link.onload = () => resolve(); link.onerror = () => { forget(link); reject(new Error('The chess style sheet could not be loaded.')); }; });
    document.head.append(link); return {link, coming};
  })();
  const {link, coming} = sheet; try { await inTime(coming, 'The chess style sheet', signal); } catch (error) { if (!signal.aborted && sheet?.link === link) { forget(link); late++; } throw error; }
};
const breath = () => new Promise(resolve => { setTimeout(resolve, 0); });
const nextFrame = () => new Promise(requestAnimationFrame);
// How long the work may go on, in ms, before the cabin is drawn again. Yielding is not enough for that: the browser comes back to the work first.
const STRETCH = 10;
const rests = () => {
  let drawn = performance.now();
  return async () => { if (performance.now() - drawn < STRETCH) await breath(); else { await nextFrame(); drawn = performance.now(); } };
};

export async function openChess(THREE: Three, host: ShipHost, {storage, reduced, signal}: {storage: BrowserStorage | null | undefined; reduced: boolean; signal: AbortSignal}): Promise<ChessWorld> {
  const memory = new ChessMemory({storage}), made: {dispose(): void}[] = [], metrics: ChessMetrics = {started: performance.now()};
  const release = () => { for (const part of made.splice(0).reverse()) try { part.dispose(); } catch (error) { console.warn('Part of the chess set could not be put away.', error); } };
  const live = () => !signal.aborted && !host.failed && !host.disposed, check = () => { if (!live()) throw new Error('The box was closed before it had opened.'); };
  let fault = chessFault(); if (fault === 'worker') Reflect.deleteProperty(globalThis, 'Worker');
  canOpenChess(memory);
  const {renderer} = host, viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  /** Does something with the renderer as the island needs it, and leaves it as it was found whatever happens. */
  const asIsland = <T>(tier: string, act: () => T): T => {
    const {toneMapping, toneMappingExposure, clippingPlanes, autoClear, shadowMap} = renderer, {enabled, type} = shadowMap, target = renderer.getRenderTarget(), scissorTest = renderer.getScissorTest();
    renderer.getViewport(viewport); renderer.getScissor(scissor);
    try {
      renderer.setRenderTarget(null); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.setScissorTest(false);
      Object.assign(renderer, {toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1, clippingPlanes: [], autoClear: true}); Object.assign(shadowMap, {enabled: tier === 'full', type: THREE.PCFSoftShadowMap});
      return act();
    } finally {
      Object.assign(renderer, {toneMapping, toneMappingExposure, clippingPlanes, autoClear}); Object.assign(shadowMap, {enabled, type});
      renderer.setRenderTarget(target); renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(scissorTest);
    }
  };

  try {
    // Whoever is to think comes aboard while the rest is made, since nobody can be sent for later without a connection.
    const engine = createEngine(workersThat(fault)); made.push(engine); const manned = inTime(engine.ready(), 'The chess engine', signal); manned.catch(() => {});
    await dressed(fault, signal); check();
    // ——— The world, a little at a time ———
    let {tier} = host; const shine = createShine(THREE), light = blankLight(), over = {cloud: 0, rain: 0, wind: 0};
    const parts = await assemble(function* () {
      const textures = yield* paintInSteps(THREE, fault === 'texture'); made.push(textures);
      const island = yield* islandInSteps(THREE, {tier, textures, shine}); made.push(island); if (fault === 'scene') throw new Error('Asked to fail.');
      const pieces = yield* carveInSteps(THREE, {textures, shine}); made.push(pieces); island.scene.add(pieces.group);
      // The swallow's words need no bird.
      let swallow: Swallow | null = null;
      try { swallow = yield* swallowInSteps(THREE, {textures, shine}); made.push(swallow); island.scene.add(swallow.group); } catch (error) { console.warn('The swallow could not be carved.', error); }
      // Nor do the clocks need sand.
      let glasses: Sandglasses | null = null;
      try { glasses = yield* sandglassesInSteps(THREE, island); made.push(glasses); island.scene.add(glasses.group); } catch (error) { console.warn('The sandglasses could not be made.', error); }
      return {textures, island, pieces, swallow, glasses};
    }(), live, metrics, rests());
    check(); if (!parts) throw new Error('The chess set was not finished.');
    await manned; check();
    const {textures, island, pieces, swallow, glasses} = parts, uploads: number[] = metrics.uploads = [];
    for (const texture of [textures.wood, textures.water, textures.letters]) if (texture) { const since = performance.now(); renderer.initTexture(texture); uploads.push(performance.now() - since); await breath(); check(); }

    // ——— The board, not yet to be seen ———
    const listening = new AbortController(), on = {signal: listening.signal}; made.push({dispose() { listening.abort(); }});
    const make = (tag: string, props: object, attributes: Record<string, string> = {}) => { const node = Object.assign(document.createElement(tag), props); for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value); return node; };
    const surface = make('div', {id: 'chess-board', tabIndex: 0, hidden: true}, {role: 'application', 'aria-label': 'Chess board', 'aria-describedby': 'chess-keys'}), spoken = make('p', {className: 'sr-only'}, {role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true'});
    const root = document.querySelector<HTMLElement>('#chess-panel'), world = document.querySelector('#world'); if (!root || !world) throw new Error('The page has no room for the chess set.');
    world.after(surface, make('p', {id: 'chess-keys', className: 'sr-only', textContent: KEYS, hidden: true}), spoken);
    made.push({dispose() { surface.remove(); document.querySelector('#chess-keys')?.remove(); spoken.remove(); root.className = ''; root.inert = false; }});
    root.className = 'visiting waiting'; root.inert = true;

    const now = () => performance.now(), say = (text: string) => { spoken.textContent = text; }, view = new BoardView({reduced}), ear = createEar(); let heard: Hear = () => {};
    const play: ChessPlay = new ChessPlay({
      engine, memory, now, random: Math.random, changed: () => table.follow(), announce: say, cue: name => { ear.cue(name, now()); },
      unanswered(error) { console.warn('The swallow could not answer.', error); },
      failed(error) { console.warn('The chess engine stopped.', error); host.chess?.leave(new Stopped(UNABLE)); }
    });
    made.push(play);
    const table = chessTable(THREE, {play, view, surface, panel: root, island, pieces, swallow, glasses, now, say, leave: () => host.chess?.leave(), changed: () => host.shipChanged?.()}); made.push(table);
    const hidden = () => play.hold('hidden', document.hidden);
    document.addEventListener('visibilitychange', hidden, on); addEventListener('pageshow', hidden, on); hidden();
    // Kept whole for the Back button, the page only stops its clocks, which saves the game as well.
    addEventListener('pagehide', ({persisted}) => { if (persisted) play.hold('hidden', true); }, on);
    addEventListener('storage', event => { if (event.key === CHESS_KEY || event.key === null) play.lookAgain(); }, on);
    // The page's button for leaving a light study goes when it is pressed, and the keyboard would be left nowhere.
    document.querySelector('#return-live')?.addEventListener('click', () => { table.focus(); }, on);
    const resize = () => table.fit(innerWidth, innerHeight);
    addEventListener('resize', resize, on); resize(); table.refresh();

    // ——— Its shaders, which the graphics card gets ready behind the scenes where it can ———
    const compiling = now(); pieces.place([]); table.camera.updateMatrixWorld();
    await nextFrame(); check();
    await asIsland(tier, () => renderer.compileAsync(island.scene, table.camera)); check();
    metrics.compiled = now() - compiling;

    const shapes: (Mesh | Points)[] = []; island.scene.traverse(shape => { if (shape instanceof THREE.Mesh || shape instanceof THREE.Points) shapes.push(shape); });
    // One material to a frame, since the graphics card may only now make its program ready, and then everything together.
    const materials = [...new Set(shapes.map(({material}) => material))], cold = materials.map(material => [material]);
    let first: number | null = null, warming = true;
    let mends = 0;
    /** Does without what can't be drawn, if anything can't, and says so. Throws if there could be no game then. */
    const mend = () => {
      const lost = broken(THREE, renderer, island.scene); if (!lost.size) return false;
      if (mends++ > 4) throw new Error('The chess set cannot be drawn.');
      console.warn('Part of the chess world cannot be drawn.'); island.without(lost); return true;
    };
    const draw = (frame: ShipFrame, shot?: Shot) => {
      const stepped = frame.tier !== tier; if (stepped) { ({tier} = frame); island.resize(tier); }
      // The calendar and the weather are those of a private light study while one is chosen, and stand still while the view is paused. The wind is
      // taken from the motion clock, which reduced motion holds, and so is the time that the sky is shown at.
      const {calendar, weather: {cloud, rain}, motionSeconds} = frame; Object.assign(over, {cloud, rain, wind: windOver(motionSeconds)});
      island.light(chessLight(calendar, over, {worldMs: host.lastCelestial ?? calendar.total, into: light}), integratedWind(motionSeconds));
      view.reduced = frame.reducedMotion; first ??= frame.motionSeconds;
      asIsland(tier, () => table.draw(renderer, START + frame.motionSeconds - first!, shot));
      if (fault === 'context' && play.phase === 'thinking') { fault = null; renderer.forceContextLoss(); }
      ear.frame({now: now(), moving: table.hand.moving, left: play.kept?.left ?? null, running: play.running}, heard);
      // Another tier has some shaders of its own.
      if (stepped && !warming) mend();
    };
    return {
      play, metrics, get warming() { return warming; }, get eye() { return view.eye(now()); }, draw, resize,
      warm(frame) {
        const since = now(), some = cold.shift(), others = some ? shapes.filter(({material}) => !some.includes(material)) : []; island.mark(MARKS); if (swallow) swallow.warming = true;
        // Out of the camera's sight and not hidden, since drawing decides for itself which pieces and marks are there to be seen.
        try { for (const {layers} of others) layers.disableAll(); draw(frame); } finally { for (const {layers} of others) layers.enable(0); if (swallow) swallow.warming = false; }
        // Whatever took the place of a shader is drawn once out of sight as well.
        if (!some && !mend()) { warming = false; table.refresh(); }
        metrics.warmed = Math.max(metrics.warmed ?? 0, now() - since); metrics.ready = now() - (metrics.started ?? since);
      },
      use(on) { root.className = on ? 'visiting' : 'visiting waiting'; root.inert = !on; surface.hidden = !on; if (on) resize(); else if (surface.contains(document.activeElement)) surface.blur(); },
      focus: table.focus, back: table.back,
      hear(hear) { heard = hear; }, describe: () => chessWords(play, table.seen),
      dispose: release
    };
  } catch (error) { release(); throw error; }
}
