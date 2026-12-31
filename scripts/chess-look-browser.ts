// How the captain's chess set lies in windows of many sizes, how it moves, and how well it can be read, for check-chess-browser.ts --layouts, --motion and --captures.
import {writeFile} from 'node:fs/promises';
import {eyes, shot, type VisitPage} from './puzzle-visitor.ts';
import {SIZES, answered, card, dive, each, headed, inside, move, openBox, panel, press, pressBox, reaches, save, settled, spots, stage, turn, wait, type ChessVisitOptions, type Kit, type Ready} from './chess-visitor.ts';
import {boardClip} from './chess-saving-browser.ts';
import {readable} from './chess-readable-browser.ts';

const WINDOWS: Record<string, ChessVisitOptions> = {...SIZES, 'wide laptop': {width: 1440, height: 900}, 'large screen': {width: 1920, height: 1080}, tablet: {width: 768, height: 1024, touch: true, density: 2}, 'small tablet': {width: 600, height: 960, touch: true, density: 1}, 'narrow phone on its side': {width: 640, height: 360, touch: true, density: 2}, 'short phone': {width: 375, height: 667, touch: true, density: 2}, 'small phone': {width: 320, height: 568, touch: true, density: 2}, 'small phone on its side': {width: 568, height: 320, touch: true, density: 2}};
export const CROWDED = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 a7a6', SQUARES = [...'abcdefgh'].flatMap(file => [...'12345678'].map(rank => file + rank));
const timed: Ready = {moves: 'e2e4 e7e5 g1f3 b8c6', minutes: 10, left: [600_000, 500_000]}, PAWN = 'h2h4 g7g5 h4g5 g8f6 g5g6 a7a6 g6h7 f6g8';

/** What is wrong with how the buttons and the card lie now, in words. A button may be below the edge of a card that scrolls: those are `below`. */
const laid = async (page: VisitPage) => {
  const at = await spots(page, SQUARES); return page.evaluate(({at, names}) => {
    const wrong: string[] = [], below: string[] = [], small: string[] = [], card = document.querySelector('.chess-card'), frame = card?.getBoundingClientRect();
    const all = [...document.querySelectorAll('button')].filter(node => node.checkVisibility({visibilityProperty: true}) && node.getBoundingClientRect().width && !node.closest('dialog')).map(node => ({name: node.getAttribute('aria-label') ?? node.textContent?.trim() ?? '', box: node.getBoundingClientRect(), inCard: !!card?.contains(node), foot: !!node.closest('.chess-buttons'), node}));
    // The last row stays in sight on a phone on its side, and the rest of the card goes behind it.
    const foot = Math.min(...all.filter(({foot}) => foot).map(({box}) => box.top));
    const seen = all.filter(({name, box, inCard, foot: isLast}) => { const out = inCard && frame && (box.bottom > frame.bottom + 1 || box.top < frame.top - 1 || !isLast && box.bottom > foot + 1); if (out) below.push(name); return !out; });
    for (const [i, {name, box: a, node}] of seen.entries()) {
      if (a.left < -.5 || a.top < -.5 || a.right > innerWidth + .5 || a.bottom > innerHeight + .5) wrong.push(`${name} is off the page`); if (node.scrollWidth > node.clientWidth + 1) wrong.push(`${name} is cut`); if (Math.min(a.width, a.height) < 40 && node.closest('#chess-panel')) small.push(`${name} ${Math.round(a.width)}x${Math.round(a.height)}`);
      for (const {name: other, box: b} of seen.slice(i + 1)) if (a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5) wrong.push(`${name} lies over ${other}`);
    }
    if (frame && (frame.left < -.5 || frame.right > innerWidth + .5 || frame.bottom > innerHeight + .5)) wrong.push('the card is off the page');
    for (const [i, {x, y}] of at.entries()) { const over = document.elementFromPoint(x, y); if (!over || !(over.closest('.chess-room') ?? over).contains(document.querySelector('#chess-board')) || over.closest('.chess-card, button')) wrong.push(`${names[i]} is covered by ${over?.closest('.chess-card') ? 'the card' : over?.tagName ?? 'nothing'}`); }
    return {wrong, below, small};
  }, {at, names: SQUARES});
};
/** The width and depth of a near square and of a far one, in px. */
const sizes = async (page: VisitPage) => { const [a1, h1, a8, h8, a2, a7] = await spots(page, ['a1', 'h1', 'a8', 'h8', 'a2', 'a7']); return {near: [(h1.x - a1.x) / 7, a1.y - a2.y].map(Math.round), far: [(h8.x - a8.x) / 7, a7.y - a8.y].map(Math.round)}; };

export function layouts(kit: Kit) {
  const {check, come, gone, measured} = kit, problems: Record<string, unknown> = {}, scrolls: Record<string, string[]> = {}, squares: Record<string, unknown> = {}, states = new Set<string>();
  async function everywhere() {
    const run = async (size: string, options: ChessVisitOptions) => {
      const note = async (page: VisitPage, state: string) => { states.add(state); await wait(600); const {wrong, below, small} = await laid(page); if (wrong.length || small.length) problems[`${size}, ${state}`] = [...wrong, ...small]; if (below.length) scrolls[`${size}, ${state}`] = below; };
      const base = {...options, still: true};
      const setup = await come(base); await openBox(setup); await note(setup, 'setting up'); const begin = await panel(setup, 'Begin').evaluate(node => { const {top, bottom} = node.getBoundingClientRect(), card = node.closest('.chess-card')?.getBoundingClientRect(); return top >= 0 && bottom <= Math.min(innerHeight, card?.bottom ?? innerHeight) + 1; }); if (!begin) scrolls[`${size}, Begin`] = ['Begin'];
      await press(setup, 'I\'m new to chess'); await note(setup, 'the gentle start'); await gone(setup, `layout ${size}`);
      const plays = await come({...base, game: timed}); await openBox(plays); await note(plays, 'a game waits'); await press(plays, 'Carry on'); await note(plays, 'their move'); const withClock = await sizes(plays);
      await press(plays, 'Moves so far'); await note(plays, 'the moves'); await press(plays, 'Moves so far'); await press(plays, 'Ask the swallow'); await note(plays, 'what to ask'); await press(plays, 'What should I play?'); await plays.waitForFunction(() => window.__space.chess?.world?.play.saying && !window.__space.chess.world.play.wondering, null, {timeout: 20_000}); await press(plays, 'Show me where to look'); await press(plays, 'Show me the move'); await note(plays, 'a hint'); await press(plays, 'I\'ll choose my own');
      await press(plays, 'New game'); await note(plays, 'put away?'); await press(plays, 'Keep it'); await press(plays, 'Lower your anchor'); await note(plays, 'lower your anchor?'); await press(plays, 'Lower your anchor'); await note(plays, 'over'); await gone(plays, `layout ${size}`);
      const warns = await come({...base, game: {moves: timed.moves, warnings: true}}); await openBox(warns); await press(warns, 'Carry on'); await settled(); const without = await sizes(warns); await move(warns, 'f3e5'); await panel(warns, 'Take it back').waitFor(); await note(warns, 'a warning'); await gone(warns, `layout ${size}`);
      const pawn = await come({...base, game: {moves: PAWN}}); await openBox(pawn); await press(pawn, 'Carry on'); await settled(); await move(pawn, 'h7g8'); await headed(pawn, 'What will your pawn become?'); await note(pawn, 'a pawn become'); await gone(pawn, `layout ${size}`);
      // A private light study has a button of its own for its way out, in the row with the page's.
      const lit = await come({...base, light: 'day', game: timed}); await openBox(lit); await note(lit, 'a light study, a game waits'); await press(lit, 'Carry on'); await note(lit, 'a light study, their move'); await press(lit, 'Ask the swallow'); await note(lit, 'a light study, what to ask'); await press(lit, 'Never mind');
      await press(lit, 'New game'); await press(lit, 'Put it away'); await headed(lit, 'Set up a game'); await note(lit, 'a light study, setting up'); const there = await lit.locator('#return-live').isVisible(); if (!there) problems[`${size}, a light study`] = ['Return to live isn\'t there']; await gone(lit, `layout ${size}`);
      squares[size] = {timed: withClock, untimed: without};
    };
    await each(Object.entries(WINDOWS), ([size, options]) => run(size, options));
    measured.squares = squares; measured.scrolls = scrolls;
    check(95, `In ${Object.keys(squares).length} sizes of window and ${states.size} states of the game, ${[...states].filter(name => name.startsWith('a light study')).length} of them with a light study on, no button lies over another or off the page, none is cut or smaller than 40 px, and nothing covers a square`, !Object.keys(problems).length, problems);
    check(96, 'Begin is in sight without scrolling in every one of them', !Object.keys(scrolls).some(name => name.endsWith(', Begin')), scrolls);
    const of = (size: string) => squares[size] as Record<'timed' | 'untimed', Awaited<ReturnType<typeof sizes>>>, phone = of('portrait'), lying = of('landscape');
    check(97, 'On a phone the near squares are at least 30 px wide held upright and 42 on its side, and the clocks don\'t make the upright ones smaller', phone.timed.near[0] >= 30 && phone.timed.near[0] >= phone.untimed.near[0] && lying.timed.near[0] >= 42 && lying.untimed.near[0] >= 42, squares);
  }
  async function turned() {
    const page = await come({...SIZES.portrait, game: {moves: CROWDED}}); await openBox(page); await press(page, 'Carry on'); await settled(); await page.setViewportSize({width: 844, height: 390}); await wait(900); const lying = await laid(page); await turn(page, 'b2b4'); await page.setViewportSize({width: 390, height: 844}); await wait(900); const upright = await laid(page); await turn(page, 'a2a4');
    check(98, 'When a phone is turned in the middle of a game the board fits itself to the window again, and can be played on', !lying.wrong.length && !upright.wrong.length && (await save(page)).count === 16, {lying, upright}); await gone(page, 'turned');
  }
  return [everywhere, turned];
}

export function motion(kit: Kit) {
  const {check, come, gone, browser, dir, measured} = kit;
  const timeIn = async (page: VisitPage) => { await reaches(page, 'arriving'); const since = Date.now(); await inside(page); return Date.now() - since; };
  async function arrival() {
    const eye = await eyes(browser), page = await come({...SIZES.laptop, tier: 'light', light: 'day', game: {moves: CROWDED}}); await pressBox(page); await page.mouse.move(640, 5); await reaches(page, 'arriving'); const since = Date.now(), frames: Buffer[] = []; while (await stage(page) === 'arriving') { frames.push(await page.screenshot()); await wait(180); } const took = Date.now() - since; await wait(300);
    const steps = await Promise.all(frames.slice(1).map(async (frame, i) => (await eye.compare(frames[i], frame, {coarse: 4})).mean)); await press(page, 'Fold the box'); await reaches(page, 'leaving'); const left = Date.now(); await reaches(page, null); const back = Date.now() - left;
    check(99, 'Going in takes about four seconds and coming back about one, and the view is moving all the way in', took > 3400 && took < 4900 && back > 700 && back < 1900 && steps.length > 6 && steps.every(mean => mean > .4), {took, back, steps}); measured.arrival = {took, back, frames: frames.length};
    for (const [i, frame] of frames.entries()) await writeFile(`${dir}/arrival-${String(i).padStart(2, '0')}.png`, frame); await eye.close(); await gone(page, 'arrival');
    const skips = await come({...SIZES.portrait, game: {moves: CROWDED}}); await pressBox(skips); await reaches(skips, 'arriving'); await wait(500); const from = Date.now(); await skips.touchscreen.tap(195, 300); await inside(skips); const hurried = Date.now() - from; await wait(500); const untouched = await skips.evaluate(() => window.__space.chess?.world?.play.selected ?? null) === null && /Your game is waiting/.test(await card(skips)); await gone(skips, 'skipped');
    check(100, 'A tap skips the way in, and does nothing else', hurried < 1000 && untouched, {hurried, untouched});
  }
  async function reduced() {
    const eye = await eyes(browser), page = await come({...SIZES.laptop, tier: 'light', light: 'rain', still: true, game: {moves: CROWDED}}); await pressBox(page); const took = await timeIn(page); await press(page, 'Carry on'); await page.mouse.move(640, 5); await wait(700); const view = {x: 0, y: 90, width: 880, height: 630}, one = await shot(page, view); await wait(1500); const still = await eye.compare(one, await shot(page, view));
    await move(page, 'b2b4'); await wait(120); const clip = await boardClip(page), at = await shot(page, clip); await wait(600); const settledAt = await eye.compare(at, await shot(page, clip)); await answered(page, 14); await dive(page, 'e4'); const beside = await stage(page) === 'inside' && await panel(page, 'Rise').isVisible(); await press(page, 'Rise'); await press(page, 'Fold the box'); const from = Date.now(); await reaches(page, null); const out = Date.now() - from;
    check(101, 'With reduced motion the way in and out is a short cross-fade, the sea, the rain and the lights hold still, and a piece is at once where it was sent', took < 900 && out < 900 && still.far < .0005 && settledAt.far < .004 && beside, {took, out, still, settledAt}); await eye.close(); await gone(page, 'reduced motion');
    const moves = await come({...SIZES.laptop, tier: 'light', light: 'day', game: {moves: 'e2e4 e7e5'}}), look = await eyes(browser); await openBox(moves); await press(moves, 'Carry on'); await moves.mouse.move(640, 5); await settled(); await move(moves, 'd1h5'); const path = await boardClip(moves), seen: Buffer[] = []; for (let i = 0; i < 5; i++) { seen.push(await shot(moves, path)); await wait(40); } const glides = (await Promise.all(seen.slice(1).map(async (b, i) => (await look.compare(seen[i], b)).far))).filter(far => far > .002).length; check(102, 'Otherwise a piece glides to its square', glides >= 2, {glides}); await look.close(); await gone(moves, 'gliding');
  }
  return [arrival, reduced];
}

const LIGHTS = ['day', 'dusk', 'night', 'rain'] as const;
export function captures(kit: Kit) {
  const {come, gone, dir} = kit, keep = async (page: VisitPage, name: string) => { if (!page.touch) await page.mouse.move(640, 5); await wait(900); await page.screenshot({path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 82}); };
  const crowds = (Object.keys(SIZES) as (keyof typeof SIZES)[]).map(size => {
    const run = async () => {
      for (const light of LIGHTS) { const page = await come({...SIZES[size], tier: 'full', light, still: true, game: {moves: CROWDED, ...light === 'dusk' && {minutes: 10 as const, left: [412_000, 388_000] as [number, number]}}}); await openBox(page); await press(page, 'Carry on'); await keep(page, `${size}-${light}-board`); await gone(page, `capture ${size} ${light}`); }
    }; Object.defineProperty(run, 'name', {value: `crowd-${size}`}); return run;
  });
  async function moments() {
    const seat = await come({...SIZES.laptop, tier: 'full', light: 'day', still: true, game: {moves: CROWDED}}); await keep(seat, 'laptop-day-box'); await gone(seat, 'capture');
    const page = await come({...SIZES.laptop, tier: 'full', light: 'day', still: true, game: {moves: CROWDED, warnings: true}}); await openBox(page); await keep(page, 'laptop-day-waiting'); await press(page, 'Carry on'); await press(page, 'Ask the swallow'); await press(page, 'What should I play?'); await page.waitForFunction(() => window.__space.chess?.world?.play.saying && !window.__space.chess.world.play.wondering, null, {timeout: 20_000}); await press(page, 'Show me where to look'); await press(page, 'Show me the move'); await keep(page, 'laptop-day-hint'); await press(page, 'I\'ll choose my own'); await settled();
    await move(page, 'f3e5'); await panel(page, 'Take it back').waitFor(); await keep(page, 'laptop-day-warning'); await press(page, 'Take it back'); await settled(); await dive(page, 'e4'); await keep(page, 'laptop-day-dive'); await gone(page, 'capture');
    const night = await come({...SIZES.laptop, tier: 'full', light: 'night', still: true, game: {moves: CROWDED}}); await openBox(night); await press(night, 'Carry on'); await dive(night, 'f3'); await keep(night, 'laptop-night-dive'); await gone(night, 'capture');
    const phone = await come({...SIZES.portrait, tier: 'full', light: 'day', still: true}); await openBox(phone); await keep(phone, 'portrait-day-setup'); await gone(phone, 'capture'); const hint = await come({...SIZES.portrait, tier: 'full', light: 'day', still: true, game: {moves: CROWDED}}); await openBox(hint); await press(hint, 'Carry on'); await press(hint, 'Ask the swallow'); await press(hint, 'What is dark up to?'); await hint.waitForFunction(() => window.__space.chess?.world?.play.saying && !window.__space.chess.world.play.wondering, null, {timeout: 20_000}); await keep(hint, 'portrait-day-threat'); await gone(hint, 'capture');
    const over = await come({...SIZES.laptop, tier: 'full', light: 'dusk', still: true, game: {moves: 'f2f3 e7e5 g2g4 d8h4'}}); await openBox(over); await keep(over, 'laptop-dusk-mate'); await gone(over, 'capture');
  }
  return [...crowds, moments, ...readable(kit)];
}
