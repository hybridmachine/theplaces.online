// What the captain's chess set may cost, for check-chess-browser.ts --budgets. Nothing else may be running, neither here nor on the machine.
import type {Page} from 'playwright';
import {BY_BOX, SIZES, answered, atBox, dive, fold, gameOf, headed, move, openBox, panel, press, pressBox, save, settled, tapPiece, wait, type ChessVisitOptions, type Kit, type Ready, type VisitPage} from './chess-visitor.ts';

const LAPTOP = {...SIZES.laptop, light: 'day'} as const, PHONE = {...SIZES.portrait, light: 'day'} as const;
/** Every piece on the board, both glasses running and an answer to give. */
const FULL: Ready = {moves: 'e2e4 e7e5 g1f3 b8c6', minutes: 15, left: [800_000, 700_000]}, CROWDED: Ready = {moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 a7a6', opponent: 'captain', warnings: true};
/** Of forty moves each: of a few dozen games, the one whose look back took the middle time, and the one that took longest. */
const GAMES = {middling: 'd2d4 d7d5 f2f3 c8d7 b1c3 e7e6 e2e4 f8b4 g1e2 d5e4 f3e4 e8f8 a2a3 d8h4 e2g3 b4c3 b2c3 g8f6 f1d3 d7c6 d1e2 f6g4 e1d1 b8d7 c1d2 g4h2 g3f1 a8d8 h1h2 h4e7 d2e3 h7h6 h2h1 d7f6 f1g3 a7a6 h1f1 b7b5 a3a4 b5a4 e3c1 e6e5 c1a3 d8d6 a3d6 c7d6 d4d5 c6d7 e2e1 a6a5 d1d2 f6g4 d2d1 e7g5 f1f3 h6h5 c3c4 h5h4 g3f1 f7f6 e1a5 g5h5 a5b6 f8e7 c4c5 g4f2 d1e2 f2d3 b6d6 e7e8 e2d3 d7g4 f3f2 h4h3 f1g3 h5h4 d6b8 e8f7 b8e5 h3h2',
  longest: 'b1a3 d7d5 h2h3 c7c5 c2c4 b8c6 g1f3 c8e6 e2e3 d5d4 e3d4 c6d4 f3d4 c5d4 b2b3 e6f5 d1f3 e7e6 f3b7 f8e7 b7c6 e8f8 c4c5 a8c8 c6b7 e7c5 a3c4 g8f6 c4e5 c8c7 b7b5 f6d5 f1e2 c5d6 e5c6 d8c8 c1b2 c7c6 b2d4 c6c1 a1c1 c8c1 e2d1 f5c2 b5e2 d5f4 e2g4 f4d3 e1e2 d3e5 g4f4 f7f6 d4a7 c2f5 f2f3 c1b1 f4f5 b1f5 e2e1 e5d3 e1f1 f5f3 d1f3 f8e7 f1e2 d3b4 a2a4 h8f8 e2e3 f8c8 a7b6 d6c5 b6c5 c8c5 d2d4 c5c3 e3f2 c3b3 a4a5 g7g6'};
/** Found among 4,456 questions: a move that takes longest to look over. */
const HARD = {fen: 'rnbq2nr/1p3p1p/5k2/1QpppNp1/p1P5/3P4/PP1KPPPP/R4BNR w - - 0 11', move: 'g2g3'};

/** What ends whatever the swallow is saying. */
const ENOUGH = /That's enough|Thank you/;

/** Runs in the page before anything else: counts what the graphics card is given, whoever gives it. */
function count() {
  const card = window.chessCard = {calls: 0, triangles: 0, holds: {}}, holds: Record<string, number> = card.holds; window.chessCosts = [];
  const {prototype: gl} = WebGL2RenderingContext, drew = (mode: number, points: number, copies = 1) => { card.calls++; if (mode === 4) card.triangles += points / 3 * copies; };
  const {drawElements, drawArrays, drawElementsInstanced, drawArraysInstanced, shaderSource} = gl;
  gl.drawElements = function (mode, points, ...rest) { drew(mode, points); drawElements.call(this, mode, points, ...rest); };
  gl.drawArrays = function (mode, first, points) { drew(mode, points); drawArrays.call(this, mode, first, points); };
  gl.drawElementsInstanced = function (mode, points, type, offset, copies) { drew(mode, points, copies); drawElementsInstanced.call(this, mode, points, type, offset, copies); };
  gl.drawArraysInstanced = function (mode, first, points, copies) { drew(mode, points, copies); drawArraysInstanced.call(this, mode, first, points, copies); };
  const keep = <T>(name: string, make: () => T) => { holds[name] = (holds[name] ?? 0) + 1; return make(); }, drop = (name: string, what: unknown, go: () => void) => { if (what) holds[name]--; go(); };
  const {createBuffer, deleteBuffer, createTexture, deleteTexture, createProgram, deleteProgram, createFramebuffer, deleteFramebuffer, createRenderbuffer, deleteRenderbuffer, createVertexArray, deleteVertexArray} = gl;
  gl.createBuffer = function () { return keep('buffers', () => createBuffer.call(this)); }; gl.deleteBuffer = function (one) { drop('buffers', one, () => { deleteBuffer.call(this, one); }); };
  gl.createTexture = function () { return keep('textures', () => createTexture.call(this)); }; gl.deleteTexture = function (one) { drop('textures', one, () => { deleteTexture.call(this, one); }); };
  gl.createProgram = function () { return keep('programs', () => createProgram.call(this)); }; gl.deleteProgram = function (one) { drop('programs', one, () => { deleteProgram.call(this, one); }); };
  gl.createFramebuffer = function () { return keep('framebuffers', () => createFramebuffer.call(this)); }; gl.deleteFramebuffer = function (one) { drop('framebuffers', one, () => { deleteFramebuffer.call(this, one); }); };
  gl.createRenderbuffer = function () { return keep('renderbuffers', () => createRenderbuffer.call(this)); }; gl.deleteRenderbuffer = function (one) { drop('renderbuffers', one, () => { deleteRenderbuffer.call(this, one); }); };
  gl.createVertexArray = function () { return keep('vertex arrays', () => createVertexArray.call(this)); }; gl.deleteVertexArray = function (one) { drop('vertex arrays', one, () => { deleteVertexArray.call(this, one); }); };
  // A driver keeps what it has made of a shader for the next time. One that differs in a number that changes nothing, it has never seen.
  gl.shaderSource = function (shader, text) { shaderSource.call(this, shader, window.chessCold && /gl_FragColor|pc_fragColor/.test(text) ? text.replace(/void main\(\)\s*\{/, `void main() { if (gl_FragCoord.x < -${(Math.random() * 9e5 + 1e5).toFixed(3)}) discard; `) : text); };
}
/** Runs in the page before anything else: whoever thinks is four times as long about it. */
function slowly() {
  const {postMessage, addEventListener} = Worker.prototype, since = new WeakMap<Worker, number>();
  Worker.prototype.postMessage = function (message: unknown) { since.set(this, performance.now()); postMessage.call(this, message); };
  Worker.prototype.addEventListener = function (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
    if (type !== 'message' || typeof listener !== 'function') { addEventListener.call(this, type, listener, options); return; }
    addEventListener.call(this, type, event => { setTimeout(() => { listener.call(this, event); }, 3 * (performance.now() - (since.get(this) ?? performance.now()))); }, options);
  };
}
/** What each picture costs from now on, by whichever of these draws it. */
const costs = (page: Page, by: 'chess' | 'ship') => page.evaluate(by => {
  const s = window.__space, {chessCard: card, chessCosts: list} = window, counted = <T>(draw: () => T) => { const {calls, triangles} = card, out = draw(); list.push({calls: card.calls - calls, triangles: card.triangles - triangles}); return out; };
  if (by === 'ship') { const {drawAboard} = s; s.drawAboard = frame => counted(() => drawAboard.call(s, frame)); return; }
  const world = window.requireValue(s.chess?.world, 'chess world'), {draw} = world; world.draw = (...frame) => { counted(() => { draw(...frame); }); };
}, by);
const costed = (page: Page) => page.evaluate(() => window.chessCosts.splice(0));
/** Every time from one frame of the page to the next, and how long its script ran without a break. */
const watch = (page: Page) => page.evaluate(() => { const gaps = window.chessGaps = Array<{at: number; gap: number}>(); let last = performance.now(); const step = () => { const now = performance.now(); gaps.push({at: now, gap: now - last}); last = now; requestAnimationFrame(step); }; requestAnimationFrame(step); });
const longest = (page: Page) => page.evaluate(() => { const gaps = window.chessGaps.splice(0).map(({gap}) => gap); return {frames: gaps.length, longest: Math.round(Math.max(...gaps)), over50: gaps.filter(gap => gap > 50).length}; });
/**
 * What a picture takes, the graphics card's part and all, in ms: twenty drawn one after another, over once a pixel of the last can be read back, and the
 * middle one of a dozen such runs. One picture at a time would tell more of how the card saves power between them. The page shows no more than thirty a second.
 */
const pace = (page: Page) => page.evaluate(async () => {
  const s = window.__space, gl = window.requireValue(s.renderer, 'renderer').getContext(), {drawAboard} = s, pixel = new Uint8Array(4), took: number[] = [];
  const frame = await new Promise<Parameters<typeof drawAboard>[0]>(found => { s.drawAboard = frame => { found({...frame}); return drawAboard.call(s, frame); }; }); Reflect.deleteProperty(s, 'drawAboard');
  for (let n = 0; n < 16; n++) { await new Promise(requestAnimationFrame); const since = performance.now(); for (let i = 0; i < 20; i++) s.drawAboard(frame); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); if (n > 3) took.push((performance.now() - since) / 20); } return took.sort((a, b) => a - b)[took.length >> 1];
});
const FULL_MS = 2.1;   // for a picture of the board on full. The ship takes about 1.63, and the owner accepted the difference, which is the sea
const middle = (list: number[]) => +[...list].sort((a, b) => a - b)[list.length >> 1].toFixed(2);
const answeredNow = (page: Page, timeout = 60_000) => page.waitForFunction(() => { const play = window.__space.chess?.world?.play; return !!play?.saying && !play.wondering; }, null, {timeout, polling: 10});

export function budgets(kit: Kit) {
  const {check, come, gone, measured} = kit, before = async (page: VisitPage) => { await page.addInitScript(count); };

  async function opening() {
    const open = async (options: ChessVisitOptions, cold: boolean) => {
      const page = await come({...options, before, game: CROWDED}); await wait(1500);
      await page.evaluate(cold => { window.chessCold = cold; document.addEventListener('click', () => { window.chessPressed ??= performance.now(); }, {capture: true, once: true}); }, cold); await watch(page); await pressBox(page);
      const at = await page.evaluate(async () => { while (window.__space.chessStage !== 'arriving') await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); return performance.now() - window.requireValue(window.chessPressed, 'a press'); });
      const {longest: gap, over50} = await longest(page); await gone(page, 'opening'); return {ms: Math.round(at), gap, over50};
    };
    const rows: Record<string, {ms: number; gap: number; over50: number}[]> = {};
    for (const [name, options, cold] of [['laptop, full', {...LAPTOP, tier: 'full'}, false], ['laptop, full, shaders never seen', {...LAPTOP, tier: 'full'}, true], ['phone, light', {...PHONE, tier: 'light'}, false], ['phone, light, shaders never seen', {...PHONE, tier: 'light'}, true]] as const) { rows[name] = []; for (let n = 0; n < 5; n++) rows[name].push(await open(options, cold)); }
    measured.opening = rows; check(105, 'From the press on the box to the first moving frame is under 1.5 seconds on a laptop, each of ten times, even with shaders the browser has never seen', [...rows['laptop, full'], ...rows['laptop, full, shaders never seen']].every(({ms}) => ms < 1500), rows);
  }

  async function drawing() {
    const worst: Record<string, {calls: number; triangles: number}> = {}; for (const tier of ['full', 'light', 'plain']) {
      const page = await come({...LAPTOP, light: 'night', tier, before, game: FULL}); await openBox(page); await costs(page, 'chess'); await press(page, 'Carry on'); await settled(); await press(page, 'Ask the swallow'); await press(page, 'What should I play?'); await answeredNow(page); await press(page, 'Show me where to look'); await press(page, 'Show me the move'); await wait(2500); await press(page, 'I\'ll choose my own'); await settled();
      await tapPiece(page, 'd1'); await wait(500); await page.keyboard.press('Escape'); await settled(); await move(page, 'f1c4'); await answered(page, 6); await press(page, 'Lower your anchor'); await press(page, 'Lower your anchor'); await headed(page, 'The game is over'); await wait(1500);
      const all = await costed(page), over = {pictures: all.length, calls: Math.max(...all.map(({calls}) => calls)), triangles: Math.round(Math.max(...all.map(({triangles}) => triangles)))}; worst[tier] = over; await gone(page, `draws ${tier}`);
    }
    measured.draws = worst; check(106, 'From the crow\'s nest with all 32 pieces, the glasses, the swallow, its arrow and an anchor, no picture takes more than 80 draws or 200,000 triangles, shadows and all', Object.values(worst).every(({calls, triangles}) => calls > 10 && calls <= 80 && triangles > 50_000 && triangles <= 200_000), worst);
  }

  async function folded() {
    const at = async (without: boolean, tier: string, yaw: number) => { const page = await come({...LAPTOP, still: true, tier, without, ready: false, before, place: {...BY_BOX, yaw}}); await page.waitForFunction(() => window.__space.shipPreview && !window.__space.openingShip, null, {timeout: 60_000}); await wait(2500); await costs(page, 'ship'); await wait(700); const all = await costed(page); await gone(page, 'the folded box'); return {calls: middle(all.map(({calls}) => calls)), triangles: middle(all.map(({triangles}) => triangles))}; };
    const more: Record<string, {calls: number; triangles: number}> = {}; for (const tier of ['full', 'light', 'plain']) for (const [way, yaw] of [['facing it', BY_BOX.yaw], ['turned away', BY_BOX.yaw + Math.PI]] as const) { const on = await at(false, tier, yaw), off = await at(true, tier, yaw); more[`${tier}, ${way}`] = {calls: on.calls - off.calls, triangles: on.triangles - off.triangles}; }
    measured.box = more; check(107, 'The folded box adds one or two draws to the great cabin where it is seen, and none where it isn\'t', Object.entries(more).every(([name, {calls}]) => name.endsWith('away') ? calls <= 0 : calls >= 1 && calls <= 2), more);
  }

  async function stalls() {
    const all: Record<string, unknown> = {}, good: boolean[] = [];
    for (const [name, options] of [['laptop, full', {...LAPTOP, tier: 'full'}], ['phone, light', {...PHONE, tier: 'light'}]] as const) {
      const page = await come({...options, before, game: CROWDED}); await openBox(page); await press(page, 'Carry on'); await wait(1500); const rows: Record<string, Awaited<ReturnType<typeof longest>>> = {}; await watch(page); await wait(1000); rows.waiting = await longest(page);
      for (const what of ['What should I play?', 'What is dark up to?']) { await press(page, 'Ask the swallow'); await settled(); await longest(page); await press(page, what); await answeredNow(page); await wait(300); rows[what] = await longest(page); await press(page, ENOUGH); await settled(); }
      await longest(page); for (const way of ['b2b4', 'a2a4', 'h2h3']) { const {count} = await save(page); await move(page, way); await wait(700); if (await panel(page, 'Play it anyway').isVisible()) await press(page, 'Play it anyway'); await answered(page, count + 2); }
      rows['three moves and their answers'] = await longest(page); all[name] = rows; good.push(Object.values(rows).every(({longest, frames}) => longest <= 50 && frames > 10)); await gone(page, `stalls ${name}`);
    }
    measured.stalls = all; check(108, 'While a hint, a threat, a warning or an answer is thought about, the picture never stands still for more than 50 ms', good.every(Boolean), all);
  }

  async function frames() {
    const rows: Record<string, {ship: number; nest: number; dive: number}> = {}; for (const [name, options] of [['full', {...LAPTOP, tier: 'full'}], ['light', {...LAPTOP, tier: 'light'}], ['plain', {...LAPTOP, tier: 'plain'}], ['light, phone', {...PHONE, tier: 'light'}], ['full, no things to carry', {...LAPTOP, tier: 'full', query: '&mementos=0'}]] as const) {
      const page = await come({...options, game: FULL}), ship: number[] = [], nest: number[] = [], low: number[] = []; await wait(2500); for (let n = 0; n < 3; n++) { ship.push(await pace(page)); await openBox(page); await press(page, 'Carry on'); await wait(900); nest.push(await pace(page)); await dive(page, 'f3'); low.push(await pace(page)); await press(page, 'Rise'); await settled(); await fold(page); await wait(900); }
      rows[name] = {ship: middle(ship), nest: middle(nest), dive: middle(low)}; await gone(page, `frames ${name}`);
    }
    measured.frames = rows; check(109, `A picture of the board, from above or below, takes no more than ${FULL_MS} ms on full, and on the other tiers no longer than one of the ship, with things to carry aboard and without`, Object.entries(rows).every(([name, {ship, nest, dive}]) => { const most = name.startsWith('full') ? FULL_MS : ship; return nest > 0 && dive > 0 && nest <= most && dive <= most; }), rows);
  }

  async function visits() {
    const page = await come({...LAPTOP, tier: 'full', before, game: FULL}), client = await page.context().newCDPSession(page); await client.send('HeapProfiler.enable'); const list: Record<string, number>[] = [];
    const holds = async () => { await wait(800); await client.send('HeapProfiler.collectGarbage'); const {usedSize} = await client.send('Runtime.getHeapUsage'); return page.evaluate(({used, workers}) => { const {info} = window.requireValue(window.__space.renderer, 'renderer'); return {...window.chessCard.holds, 'known geometries': info.memory.geometries, 'known textures': info.memory.textures, 'known programs': info.programs?.length ?? 0, workers, MB: +(used / 1e6).toFixed(1)}; }, {used: usedSize, workers: page.workers().length}); };
    await wait(2000); const none = await holds(); for (let n = 0; n < 11; n++) { await openBox(page); await press(page, 'Carry on'); await settled(); if (n % 2) await dive(page, 'f3'); await fold(page); await atBox(page); list.push(await holds()); } await gone(page, 'ten visits');
    const [, first] = list, last = list[10],   // in the second, a piece was gone down to for the first time
      grew = Object.keys(last).filter(name => name !== 'MB' && last[name] > first[name]); measured.visits = {none, first, last, MB: list.map(({MB}) => MB)};
    check(110, 'Nine more visits to the board leave nothing on the graphics card that the first two didn\'t, no worker, and less than a megabyte a visit of anything else', !grew.length && last.workers === none.workers && last.MB - first.MB < 9, {grew, none, first, last});
  }

  async function answers() {
    const rows: Record<string, Record<string, number>> = {}; for (const slow of [1, 4]) {
      const page = await come({...slow > 1 ? PHONE : LAPTOP, tier: slow > 1 ? 'light' : 'full', still: true, game: CROWDED, before: async page => { if (slow > 1) await page.addInitScript(slowly); }}); await openBox(page); await press(page, 'Carry on'); await settled(); const client = await page.context().newCDPSession(page); await client.send('Emulation.setCPUThrottlingRate', {rate: slow}); const row: Record<string, number> = rows[slow > 1 ? 'four times slower' : 'laptop'] = {};
      
      for (const what of ['What should I play?', 'What is dark up to?']) { await press(page, 'Ask the swallow'); await settled(); const since = Date.now(); await press(page, what); await answeredNow(page); row[what] = Date.now() - since; await press(page, ENOUGH); await settled(); }
      await move(page, 'f3e5'); const since = Date.now(); await panel(page, 'Take it back').waitFor(); row['a warning'] = Date.now() - since; await press(page, 'Take it back'); await settled();
      // The one that is hardest to look over can't come of a game made ready, so it is worked out beside the page's own.
      row['the hardest move to look over'] = Math.round(await page.evaluate(async ({fen, way}) => {
        const [{Board, parseMove}, {search}, {WARN, warningFor}] = await Promise.all([import('/shared/chess/board.js'), import('/shared/chess/search.js'), import('/shared/chess/warnings.js')]), took: number[] = [];
        for (let n = 0; n < 5; n++) { const board = Board.fromFen(fen), move = parseMove(way), since = performance.now(), [before] = search(board, {nodes: WARN.nodes}).lines, after = board.clone(); after.make(move); warningFor(board, move, before, search(after, {nodes: WARN.nodes}).lines[0]); took.push(performance.now() - since); } return took.sort((a, b) => a - b)[2];
      }, {fen: HARD.fen, way: HARD.move})); await gone(page, `answers ${slow}`);
    }
    measured.answers = rows; const under = (row: Record<string, number>, ms: number) => Object.values(row).every(took => took > 0 && took < ms);
    check(111, 'A hint, a threat and a warning come within a second on a laptop and within two on a phone four times slower, the hardest known too', under(rows.laptop, 1000) && under(rows['four times slower'], 2000), rows);
  }

  async function looking() {
    const rows: Record<string, number> = {}; for (const [name, moves] of Object.entries(GAMES)) for (const slow of [1, 4]) {
      const page = await come({...slow > 1 ? PHONE : LAPTOP, tier: slow > 1 ? 'light' : 'full', still: true, game: {moves, resigned: true}, before: async page => { if (slow > 1) await page.addInitScript(slowly); }}); await openBox(page); if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: slow});
      await press(page, 'Look back'); const since = Date.now(); await answeredNow(page, 60_000); rows[`${name}${slow > 1 ? ', four times slower' : ''}`] = +((Date.now() - since) / 1000).toFixed(1); await gone(page, `look back ${name} ${slow}`);
    }
    measured.lookBack = {moves: gameOf(GAMES.middling).moves.length / 2, seconds: rows}; check(112, 'A look back on a middling game of forty moves comes within 10 seconds, and within 20 on a phone four times slower. The longest is measured only (ruling 74)', rows.middling < 10 && rows['middling, four times slower'] < 20, rows);
  }
  return [opening, drawing, folded, stalls, frames, visits, answers, looking];
}
