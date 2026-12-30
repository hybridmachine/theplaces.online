// What is heard, said and seen over the captain's chess board, for check-chess-browser.ts --page: the sounds, the words against the picture, the sandglasses and the anchors.
import type {Page} from 'playwright';
import {eyes, shot, type VisitPage} from './puzzle-visitor.ts';
import {SIZES, answered, atBox, dive, each, fold, headed, heard, inside, move, openBox, press, pressBox, save, settled, sky, sounds, spot, tap, turn, wait, words, type Kit} from './chess-visitor.ts';

const timed = {moves: 'e2e4 e7e5 g1f3 b8c6', minutes: 10 as const, left: [600_000, 500_000] as [number, number]};
const STORM = {cloud: .76, rain: .97};
/** Keeps hold of the chess scene as it is drawn, so that things in it can be taken away and the picture read again. */
const hold = (page: Page) => page.evaluate(async () => {
  const {Object3D, Mesh, ShaderMaterial} = await import('/assets/vendor/three-0.170.0.module.js'), was = Object3D.prototype.onBeforeRender, world = window.requireValue(window.__space.chess?.world, 'chess world'), {draw} = world;
  window.chessNumber = (part, name) => { const node = window.chessScene?.getObjectByName(part), material: unknown = node instanceof Mesh ? node.material : null; return material instanceof ShaderMaterial ? material.uniforms[name] ?? null : null; };
  Object3D.prototype.onBeforeRender = function (...all) { if (this.name === 'chess') { window.chessScene = this; const rain = window.chessDry && window.chessNumber?.('sea', 'rain'); if (rain) rain.value = 0; } was.apply(this, all); };
  world.draw = (frame, eye) => { window.chessAgain = () => { draw(frame, eye); }; draw(frame, eye); };
});
type Part = 'lanterns' | 'swallow' | 'light-glass' | 'dark-glass' | 'stars' | 'rain' | 'moon';
/** How many pixels of the picture change when each of these is taken out of it, leaving aside what lies under the card and the buttons, and at which of these points of the window. */
const drawn = (page: Page, parts: readonly Part[], points: readonly {x: number; y: number}[] = []) => page.evaluate(({parts, points}) => {
  const gl = window.requireValue(window.__space.renderer, 'renderer').getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, k = W / innerWidth, scene = window.requireValue(window.chessScene, 'chess scene'), free = new Uint8Array(W * H).fill(1);
  const covers = [...document.querySelectorAll('.chess-card, .chess-pills > *, .tools .tool, .topbar > *, .chess-whole, .live-status > *')].filter(node => node.checkVisibility({visibilityProperty: true})).map(node => node.getBoundingClientRect());
  for (const {left, right, top, bottom} of covers) for (let y = Math.max(0, Math.floor(H - bottom * k)); y < Math.min(H, H - top * k); y++) for (let x = Math.max(0, Math.floor(left * k)); x < Math.min(W, right * k); x++) free[y * W + x] = 0;
  const shoot = () => { window.chessAgain?.(); const pixels = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels); return pixels; }, whole = shoot();
  return Object.fromEntries(parts.map(part => {
    const all: {layers: {disableAll(): void; enable(n: number): void}}[] = []; let put = () => { /* nothing to put back */ };
    if (part === 'rain') { window.chessDry = true; put = () => { window.chessDry = false; }; }
    else if (part === 'moon') { const node = scene.getObjectByName('sky'); if (node) { const was = node.onBeforeRender; node.onBeforeRender = (...with_) => { was.apply(node, with_); const shown = window.chessNumber?.('sky', 'moonShown'); if (shown) shown.value = 0; }; put = () => { node.onBeforeRender = was; }; } }
    else for (const name of part === 'lanterns' ? ['lanterns', 'glows'] : [part]) scene.getObjectByName(name)?.traverse(node => { all.push(node); });
    for (const {layers} of all) layers.disableAll(); const bare = shoot(); for (const {layers} of all) layers.enable(0); put();
    const far = (i: number) => Math.abs(bare[i * 4] - whole[i * 4]) + Math.abs(bare[i * 4 + 1] - whole[i * 4 + 1]) + Math.abs(bare[i * 4 + 2] - whole[i * 4 + 2]); let count = 0; for (let i = 0; i < W * H; i++) if (free[i] && far(i) > 12) count++;
    return [part, {count, covered: points.flatMap(({x, y}, n) => { const at = Math.floor(H - y * k) * W + Math.floor(x * k); return at >= 0 && at < W * H && far(at) > 12 ? [n] : []; })}];
  }));
}, {parts, points});
const PARTS: readonly Part[] = ['lanterns', 'rain', 'swallow', 'light-glass', 'dark-glass', 'stars', 'moon'];
const CLAIMS: readonly (readonly [string, RegExp, readonly Part[], number])[] = [['lanterns', /Lanterns burn/, ['lanterns'], 30], ['rain', /Rain makes rings/, ['rain'], 30], ['swallow', /The swallow (sits|hovers)/, ['swallow'], 30], ['glasses', /sandglass/, ['light-glass', 'dark-glass'], 30], ['stars', /Stars are out/, ['stars'], 4], ['moon', /The moon is up/, ['moon'], 30]];

export function senses(kit: Kit) {
  const {check, come, gone, browser} = kit;

  async function sounding() {
    const page = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'}}), named = async () => sounds(await heard(page)).map(({name}) => name); await openBox(page); await press(page, 'Carry on'); await settled(); await turn(page, 'a2a3'); const silent = await named(); await press(page, 'Take back'); await wait(700);
    await page.click('#sound-button'); await page.waitForFunction(() => document.querySelector('#sound-button')?.getAttribute('aria-pressed') === 'true'); await wait(1200); await heard(page); await page.focus('#chess-board'); await move(page, 'b1c3', 'keys'); await wait(900); const moved = await named(); await answered(page, 8); await wait(400); await named();
    await press(page, 'Take back'); await wait(900); await named(); await press(page, 'Ask the swallow'); await press(page, 'What is dark up to?'); await page.waitForFunction(() => window.__space.chess?.world?.play.saying && !window.__space.chess.world.play.wondering); await wait(500); const spoke = await named(); await press(page, 'Thank you'); await settled(); await move(page, 'h5f7'); await headed(page, 'The game is over'); await wait(1500); const mate = await named();
    check(73, 'With sound on a move knocks, the swallow chirps, and a mate by a capture knocks, thuds and rings in that order. With sound off nothing sounds', !silent.length && moved.join() === 'knock' && spoke.join() === 'chirp' && mate[0] === 'knock' && mate[1] === 'velvet' && mate[2] === 'bell' && mate.length <= 4, {silent, moved, spoke, mate}); await gone(page, 'sounds');

    const late = await come({...SIZES.laptop, still: true, game: {...timed, left: [66_500, 500_000]}}); await late.click('#sound-button'); await openBox(late); await press(late, 'Carry on'); await wait(1500); await heard(late); await wait(2500); const early = sounds(await heard(late)); await late.waitForFunction(() => (window.__space.chess?.world?.play.kept?.left?.[0] ?? 99_999) < 59_800, null, {timeout: 20_000}); await heard(late); await wait(3000); const falls = sounds(await heard(late)).filter(({name}) => name === 'sand');
    await late.click('#about-button'); await wait(120); await heard(late); await wait(1500); const read = sounds(await heard(late)); await late.keyboard.press('Escape'); await wait(300); await late.click('#pause-button'); await wait(100); await heard(late); await wait(900); const still = sounds(await heard(late)).filter(({name}) => name === 'sand').length; await late.click('#pause-button');
    await late.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => true}); document.dispatchEvent(new Event('visibilitychange')); }); await wait(120); await heard(late); await wait(1200); const hidden = sounds(await heard(late)).length;
    check(74, 'Sand is heard falling only in the last minute, and stops at once with a panel open or the page hidden, as the clock does. The page\'s pause stops neither', !early.length && falls.length >= 8 && falls.length <= 14 && !read.length && !hidden && still > 0, {early: early.length, falls: falls.length, read: read.length, paused: still, hidden}); await gone(late, 'the last minute');
  }

  async function worded() {
    const rows: Record<string, unknown>[] = [], wrong: unknown[] = [];
    await each(([['laptop', SIZES.laptop], ['portrait', SIZES.portrait], ['landscape', SIZES.landscape]] as const), async ([size, options]) => {
      const page = await come({...options, still: true, game: timed}); await openBox(page); await press(page, 'Carry on'); await hold(page); await wait(400);
      const look = async (view: string) => {
        await wait(800); const lit = await page.evaluate(() => { const burning = window.chessNumber?.('sea', 'lanterns')?.value; return typeof burning === 'number' ? burning : null; }), said = await page.evaluate(() => window.__space.chess?.world?.describe() ?? ''), seen = await drawn(page, PARTS), row: Record<string, unknown> = {size, view}; if (lit === null) wrong.push({size, view, name: 'nothing tells whether the lanterns are lit'});
        for (const [name, pattern, parts, least] of CLAIMS) { const count = Math.min(...parts.map(part => seen[part].count)), claimed = pattern.test(said); row[name] = `${count}${claimed ? ' said' : ''}`; // By day the lanterns hang there unlit, and nobody says they burn.
          const burns = name !== 'lanterns' || (lit ?? 0) > .05; if (claimed && (count < least || !burns) || !claimed && burns && view.startsWith('whole') && count > 600 && name !== 'moon') wrong.push({size, view, name, count, claimed, lit}); } rows.push(row);
      };
      await look('whole board, as it is'); await page.evaluate(() => { const world = window.requireValue(window.__space.chess?.world, 'world'); window.chessDraw = world.draw; });
      for (const [name, hour, weather, day] of [['a clear day', 12, {}, 135], ['a rainy night', 23, STORM, 135], ['a clear night', 23, {}, 135], ['a moonlit night', 22, {}, 256]] as const) {
        await page.evaluate(() => { const world = window.__space.chess?.world; if (world && window.chessDraw) world.draw = window.chessDraw; }); await sky(page, hour, weather, day); await look(`whole board, ${name}`);
        for (const square of ['e4', 'h8']) { if (!await page.evaluate(square => { const {board} = window.requireValue(window.__space.chess?.world, 'world').play; return !!board.at(square.charCodeAt(0) - 97 + (Number(square[1]) - 1) * 8); }, square)) continue; await dive(page, square); await look(`beside ${square}, ${name}`); await page.focus('#chess-board'); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft'); await look(`beside ${square} and round, ${name}`); await press(page, 'Rise'); await wait(700); }
      }
      await gone(page, `words, ${size}`);
    });
    kit.measured.words = rows; const said = (name: string) => rows.filter(row => String(row[name]).endsWith('said')).length, most = CLAIMS.map(([name]) => name).filter(name => !said(name));
    check(75, 'Lanterns, rain, the swallow, the sandglasses, the stars and the moon are spoken of only where they can be seen, and always over the whole board', !wrong.length && !most.length, {wrong, neverSaid: most});
    const failed: Record<string, unknown> = {}; for (const [name, mark, lacks] of [['the sky', 'chess-sky', /The moon is up/], ['the stars', 'chess-stars', /Stars are out/], ['the sea', 'chess-sea', /Rain/]] as const) {
      const page = await come({...SIZES.laptop, still: true, game: timed, before: page => page.addInitScript(mark => { const gl = WebGL2RenderingContext.prototype, {shaderSource} = gl; gl.shaderSource = function (shader, text) { shaderSource.call(this, shader, text.includes(`SHADER_NAME ${mark}\n`) ? `${text}\n#error broken` : text); }; }, mark)}); await openBox(page); await press(page, 'Carry on'); await sky(page, name === 'the sea' ? 23 : 22, name === 'the sea' ? STORM : {}, name === 'the sea' ? 135 : 256); await wait(900);
      if (name !== 'the sea') { await dive(page, 'e4'); await wait(300); } const told = await page.evaluate(() => window.__space.chess?.world?.describe() ?? ''); await page.screenshot({path: `${kit.dir}/failed-${name.slice(4)}.png`}); if (name !== 'the sea') await press(page, 'Rise'); await wait(700); await turn(page, 'f1c4'); failed[name] = !lacks.test(told) && (await save(page)).count === 6 && page.warnings.some(text => /cannot be drawn|shader|Shader/i.test(text)) || {told, warnings: page.warnings}; await gone(page, `without ${name}`, new RegExp(`Shader Error[^]*Material Name: ${mark}\\b|useProgram: program not valid|^Part of the chess world cannot be drawn`));
    }
    check(76, 'If the sky, the stars or the sea can\'t be drawn, play goes on without, and neither the moon, the stars nor the rain is spoken of', Object.values(failed).every(v => v === true), failed);
  }

  async function glasses() {
    const covered: unknown[] = [], there: Record<string, unknown> = {}, board = [...'abcdefgh'].flatMap(file => [...'12345678'].map(rank => file + rank));
    await each(Object.entries(SIZES), async ([size, options]) => {
      const page = await come({...options, still: true, game: timed}); await openBox(page); await press(page, 'Carry on'); await hold(page); await page.focus('#chess-board');
      for (let turned = 0; turned < 4; turned++) {
        await wait(700); const points = await page.evaluate(async squares => {
          const {centreOf, onScreen, slotOf} = await import('/space/chess/camera.js'), {eye} = window.requireValue(window.__space.chess?.world, 'world'), {left, top, width, height} = window.requireValue(document.querySelector('.chess-room'), 'room').getBoundingClientRect();
          const on = (at: readonly number[]) => { const [a, b] = onScreen(eye, width / height, [at[0], at[1], at[2]]); return {x: left + (a + 1) / 2 * width, y: top + (1 - b) / 2 * height}; };
          return [...squares.map(name => on(centreOf(name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8))), ...[0, 1].flatMap(side => [0, 3, 7, 11, 14].map(n => on(slotOf(side === 0 ? 0 : 1, n))))];
        }, board);
        const seen = await drawn(page, ['light-glass', 'dark-glass'], points), least = Math.min(seen['light-glass'].count, seen['dark-glass'].count); if (seen['light-glass'].covered.length || seen['dark-glass'].covered.length || least < 100) covered.push({size, turned, least, over: [...seen['light-glass'].covered, ...seen['dark-glass'].covered].map(n => board[n] ?? `slot ${n - 64}`)});
        for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowLeft');
      }
      await gone(page, `glasses, ${size}`);
      const plain = await come({...options, still: true, game: {moves: timed.moves}}); await openBox(plain); await press(plain, 'Carry on'); await hold(plain); await wait(400); const none = await drawn(plain, ['light-glass', 'dark-glass']); there[size] = none['light-glass'].count + none['dark-glass'].count; await gone(plain, `no glasses, ${size}`);
    });
    check(77, 'A timed game has two sandglasses, which stand clear of every square and every lost piece from all four sides. An untimed game has none', !covered.length && Object.values(there).every(count => count === 0), {covered, there});
    const page = await come({...SIZES.laptop, still: true, game: timed}); await openBox(page); await press(page, 'Carry on'); await settled(); await tap(page, 'd2'); const chosen = await page.evaluate(() => window.__space.chess?.world?.play.selected); await settled();
    const at = await page.evaluate(async () => { const {GLASS, BOX, onScreen} = await import('/space/chess/camera.js'), {eye} = window.requireValue(window.__space.chess?.world, 'world'), {left, top, width, height} = window.requireValue(document.querySelector('.chess-room'), 'room').getBoundingClientRect(), [a, b] = onScreen(eye, width / height, [-GLASS.aside, .5, -BOX.z - GLASS.out]); return {x: left + (a + 1) / 2 * width, y: top + (1 - b) / 2 * height}; }); await page.mouse.click(at.x, at.y); await wait(300); const let1 = await page.evaluate(() => window.__space.chess?.world?.play.selected); await gone(page, 'through a glass');
    const broken = await come({...SIZES.laptop, still: true, game: timed, before: page => page.route(/chess\/sandglasses\.js/, async route => { const answer = await route.fetch(), text = await answer.text(); await route.fulfill({response: answer, body: text.replace(/(export function\* sandglassesInSteps\([^)]*\)\s*\{)/, '$1 throw new Error("broken");')}); })}); await openBox(broken); await press(broken, 'Carry on'); await wait(900); const figures = await broken.locator('.chess-clocks').innerText(), told = await broken.evaluate(() => window.__space.chess?.world?.describe() ?? ''); await turn(broken, 'f1c4'); const played = (await save(broken)).count, warned = broken.warnings.some(text => /sandglasses/.test(text)); await gone(broken, 'broken sandglasses', /^The sandglasses could not be made\. Error: broken/);
    check(78, 'A tap goes through a glass. Without them the figures still tell the time, and nothing speaks of glasses', chosen === 11 && let1 === null && /You (10:00|9:5\d)\s+Dark 8:20/.test(figures) && !/sandglass/.test(told) && played === 6 && warned, {chosen, let1, figures, told, played, warned});
  }

  async function anchors() {
    const eye = await eyes(browser), found: Record<string, unknown> = {}, about = async (page: VisitPage, square: string) => { const {x, y} = await spot(page, square, true); return {x: x - 15, y: y - 16, width: 30, height: 34}; };
    const king = async (page: VisitPage, square: string) => { await page.mouse.move(640, 5); return shot(page, await about(page, square)); }, apart = async (a: Buffer, b: Buffer) => +(await eye.compare(a, b)).far.toFixed(3), down = (far: number) => far > .12, same = (far: number) => far < .02;
    const open = async (game: Parameters<typeof come>[0]) => { const page = await come({...SIZES.laptop, light: 'day', ...game}); await openBox(page); await wait(700); return page; };
    // Given up before their eyes, then opened again, looked back at, and set up anew.
    const SLIPS = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 b1c3 f6h5 g1f3 d7d6 e1g1 c8g4', page = await open({tier: 'light', still: true, game: {moves: SLIPS}}); await press(page, 'Carry on'); await wait(500); const up = [await king(page, 'g1'), await king(page, 'e8')];
    await press(page, 'Lower your anchor'); await press(page, 'Lower your anchor'); await headed(page, 'The game is over'); await wait(1500); const after = [await king(page, 'g1'), await king(page, 'e8')], gave = [await apart(up[0], after[0]), await apart(up[1], after[1])]; found['given up'] = down(gave[0]) && same(gave[1]) || gave;
    await press(page, 'Look back'); await page.waitForFunction(() => !window.__space.chess?.world?.play.review?.looking, null, {timeout: 60_000}); await wait(500); const back = await page.evaluate(() => window.__space.chess?.world?.describe() ?? ''); found['in a look back'] = !/lowered his anchor/.test(back) || back; await page.keyboard.press('Escape'); await fold(page); await page.reload(); await atBox(page); await pressBox(page); await inside(page); await wait(400); await settled();
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-light="day"]')?.click()); await wait(900); const again = await apart(after[0], await king(page, 'g1')); found['after a reload'] = same(again) || again; await press(page, 'Set up again'); await press(page, 'Begin'); await headed(page, 'Your move'); await wait(800); found['a new game'] = !/anchor/.test(await page.evaluate(() => window.__space.chess?.world?.describe() ?? '')) || 'still down'; await gone(page, 'given up');
    const mate = await open({game: {moves: 'f2f3 e7e5 g2g4 d8h4'}, tier: 'light', still: true}), lost = [await king(mate, 'e1'), await king(mate, 'e8')]; await press(mate, 'Take back'); await wait(1200); const taken = [await apart(lost[0], await king(mate, 'e1')), await apart(lost[1], await king(mate, 'e8'))]; found['mate taken back'] = down(taken[0]) || taken; await gone(mate, 'mate and anchors');
    const draw = await open({game: {moves: 'e2e4 e7e5 e1e2 g8f6 e2e1 f6g8 e1e2 g8f6 e2e1 f6g8'}, tier: 'light'}); await press(draw, 'Carry on'); await settled(); const both = [await king(draw, 'e8')]; await move(draw, 'e1e2', 'drag'); await headed(draw, 'The game is over'); await wait(2600); const dark = await apart(both[0], await king(draw, 'e8')), told = await words(draw), light = await king(draw, 'e2'); await press(draw, 'Take back'); await wait(1500); await move(draw, 'e1e2', 'drag'); await headed(draw, 'The game is over'); await wait(200); const early = await apart(light, await king(draw, 'e2')); await wait(2400); const late = await apart(light, await king(draw, 'e2')); found['a draw'] = down(dark) && /Both kings|dark king/.test(told) || {dark, told}; found['before their eyes'] = early > .05 && same(late) || {early, late}; await gone(draw, 'draw and anchors');
    const time = await open({game: {...timed, left: [1800, 500_000]}, tier: 'light', still: true}); await press(time, 'Carry on'); await wait(500); const ran = await king(time, 'e1'); await headed(time, 'The game is over'); await wait(1200); const out = await apart(ran, await king(time, 'e1')); found.time = down(out) || out; await gone(time, 'time and anchors');
    check(79, 'Whoever loses lowers the anchor on their king, both in a draw, after a mate, a resignation, a draw or running out of time. It is down at once when the game is opened again, and up in a look back, after taking back and in a new game', Object.values(found).every(v => v === true), found); await eye.close();
  }
  return [sounding, worded, glasses, anchors];
}
