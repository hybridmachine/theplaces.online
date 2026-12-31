// The game that waits, for check-chess-browser.ts --saving: a reload, the clocks, damaged and later records, two tabs and a browser that keeps nothing.
import {boxToShip, BOX, CHESS_KEY} from '../shared/lakeside-chess.ts';
import {required} from '../shared/guards.ts';
import {AT_DESK, KEY as PUZZLES, PLACE, atDesk, changed, clearPieces, drag, eyes, mostly, record as puzzle, savedPuzzle, shot, sit, where, type VisitPage} from './puzzle-visitor.ts';
import {OPEN, SIZES, answered, atBox, buttons, card, choose, dive, fold, headed, heading, heard, kept, move, openBox, pose, press, pressBox, reaches, record, save, saved, spoken, spots, study, toasted, turn, wait, wise, words, type Kit} from './chess-visitor.ts';

const CUT = 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 g1f3 g8f6 d2d4 c7c6 f1c4 c8f5';   // each side has lost a pawn
/** The part of the window that holds the squares and the slots beside them. */
export const boardClip = async (page: VisitPage) => { const at = await spots(page, ['a1', 'h1', 'a8', 'h8']), across = (at[1].x - at[0].x) / 7, x = at[0].x - across * 1.7, y = at[2].y - 24; return {x, y, width: at[1].x - at[0].x + across * 3.4, height: at[0].y - y + 14}; };
/** The clocks as they can be read, in seconds. */
const clocks = async (page: VisitPage) => (await page.locator('.chess-clocks b').allTextContents()).map(text => text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0));
const hide = (page: VisitPage, hidden: boolean) => page.evaluate(hidden => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => hidden}); Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => hidden ? 'hidden' : 'visible'}); document.dispatchEvent(new Event('visibilitychange')); }, hidden);

export function saving(kit: Kit) {
  const {check, come, gone, browser} = kit;

  async function reloading() {
    const eye = await eyes(browser), page = await come({...SIZES.laptop, still: true, light: 'day', game: {moves: CUT, minutes: 15, left: [700_000, 800_000], opponent: 'carpenter'}}), from = await pose(page);
    await openBox(page); const waits = [await heading(page), await card(page)]; await press(page, 'Carry on'); await turn(page, 'e1g1'); await page.mouse.move(640, 5); await wait(900);
    const clip = await boardClip(page), before = await shot(page, clip), figures = await clocks(page); await page.reload(); await atBox(page); await study(page, 'day'); const was = await save(page), stood = await pose(page);
    await openBox(page); await press(page, 'Carry on'); await page.mouse.move(640, 5); await wait(700); const [after, again] = [await clocks(page), await save(page)], picture = await eye.compare(before, await shot(page, clip));
    check(29, 'After a reload they stand in the great cabin again, and every piece, lost piece and clock is as it was', from === stood && picture.far < .004 && was.moves === again.moves && was.count === 14 && figures.every((left, i) => left - after[i] >= 0 && left - after[i] <= 3), {picture, figures, after, moves: was.moves, from, stood});
    check(30, 'A game that waits says so, against whom, and can be carried on or given up for a new one', waits[0] === 'Against the carpenter' && /Your game is waiting/.test(waits[1]) && /Carry on\s+New game/.test(waits[1]), waits); await gone(page, 'reload');

    // The box on the window seat, by itself.
    const boxed: Buffer[] = []; for (const game of [undefined, {moves: 'f2f3 e7e5 g2g4 d8h4'}, {moves: 'e2e4 e7e5'}]) {
      const seen = await come({...SIZES.laptop, still: true, light: 'day', game, query: '&mementos=0'}); await wait(900);
      const {x, z, bottom} = BOX, corners = [[-x, bottom, -z], [x, bottom, -z], [-x, bottom, z], [x, bottom, z], [0, 2.5, 0]] as const, clip = await seen.evaluate(points => {
        const {camera} = window.requireValue(window.__space.shipPreview, 'ship'), all = points.map(([s, p, h]) => { const v = camera.position.clone().set(s, h, -p).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
        return {x: Math.min(...xs) - 6, y: Math.min(...ys) - 10, width: Math.max(...xs) - Math.min(...xs) + 12, height: Math.max(...ys) - Math.min(...ys) + 16};
      }, corners.map(corner => boxToShip([...corner])));
      boxed.push(await shot(seen, clip)); await gone(seen, 'box in the cabin');
    }
    const [none, over, waiting] = boxed, shut = await eye.compare(none, over), ajar = await eye.compare(none, waiting);
    check(31, 'In the cabin the box is shut, or ajar with something light showing while a game waits', shut.mean < 1 && ajar.mean > 3 && ajar.far > .04, {shut, ajar}); await eye.close();
  }

  async function midThought() {
    const page = await come({...SIZES.portrait, game: {moves: 'e2e4 e7e5', minutes: 10, left: [500_000, 400_000]}}); await openBox(page); await press(page, 'Carry on'); await move(page, 'g1f3'); await headed(page, /is thinking/); await wait(300);
    await page.reload(); await atBox(page); const was = await save(page); await openBox(page); await press(page, 'Carry on'); const thinking = await heading(page); await answered(page, 4); const now = await save(page);
    check(32, 'Left while the computer was thinking, it thinks again when they return, and has lost no time by it', was.count === 3 && was.left?.[1] === 400_000 && thinking === 'The cook is thinking…' && now.count === 4 && 400_000 - (now.left?.[1] ?? 0) <= 4000, {was: was.left, now: now.left, thinking}); await gone(page, 'mid thought');
  }

  async function ticking() {
    const page = await come({...SIZES.laptop, game: {moves: 'h2h4 g7g5 h4g5 g8f6 g5g6 a7a6 g6h7 f6g8', minutes: 10, left: [590_000, 580_000]}}), went: Record<string, number> = {}; await openBox(page); await press(page, 'Carry on');
    const during = async (what: string, start: () => Promise<unknown>, end: () => Promise<unknown>) => { const [before] = await clocks(page); await start(); await wait(2600); await end(); await wait(450); went[what] = before - (await clocks(page))[0]; };   // read before and after, since what ran on unseen shows only then
    const hush = () => page.keyboard.press('Escape');
    await during('nothing', () => wait(1), () => wait(1));
    await during('the page hidden', () => hide(page, true), () => hide(page, false));
    await during('About open', () => page.click('#about-button'), hush); await during('Field notes open', () => page.click('#notes-button'), hush);
    await during('beside a piece', () => dive(page, 'e2'), () => press(page, 'Rise')); await during('the swallow asked', () => press(page, 'Ask the swallow'), () => press(page, 'Never mind'));
    await during('asked whether to resign', () => press(page, 'Lower your anchor'), () => press(page, 'Play on')); await wait(1500);
    await during('a pawn waiting to become something', () => move(page, 'h7g8'), hush);
    const stops = ['the page hidden', 'About open', 'Field notes open'];
    check(33, 'The clock stops while the page is hidden or one of its panels is open, and runs on for all that belongs to the game', Object.entries(went).every(([what, gone]) => stops.includes(what) ? gone <= 1 : gone >= 3), went);
    const [left] = await clocks(page); await page.close({runBeforeUnload: true}).catch(() => {}); await wait(600);
    const other = await page.context().newPage(); await other.goto(`${kit.base}/robots.txt`); const stored = await other.evaluate(key => localStorage.getItem(key), CHESS_KEY), [light] = required(stored && JSON.parse(stored), 'a record').left as number[];
    check(34, 'Closing the page keeps the clock as it stood', Math.abs(light / 1000 - left) <= 2, {left, light}); await gone(page, 'closing the page');
  }

  async function records() {
    const damaged: Record<string, unknown> = {}; for (const [name, text] of [['cut short', record({moves: CUT}).slice(0, 60)], ['a move that isn\'t allowed', record({moves: 'e2e4 e7e5'}).replace('e7e5', 'e7e2')], ['no record at all', '"hello"']] as const) {
      const page = await come({...SIZES.laptop, still: true, game: text}); await openBox(page); const first = await heading(page); await press(page, 'Begin'); await headed(page, 'Your move'); await turn(page, 'e2e4');
      const aside = await page.evaluate(key => localStorage.getItem(`${key}:unreadable`), CHESS_KEY); damaged[name] = first === 'Set up a game' && aside === text && (await save(page)).count === 2 || {first, aside}; await gone(page, `damaged: ${name}`);
    }
    check(35, 'A record that can\'t be read is set aside whole, and a new game can be begun and kept', Object.values(damaged).every(v => v === true), damaged);
    const text = JSON.stringify({...JSON.parse(record({moves: 'e2e4 e7e5'})) as object, version: 2, more: 'of a later kind'}), page = await come({...SIZES.laptop, game: text}); await pressBox(page); const told = await toasted(page, 'The chess set won\'t open just now.'); await reaches(page, null);
    check(36, 'A record of a later version is left alone, and the chess set stays shut', told && await kept(page) === text && await page.locator(OPEN).isVisible(), {told}); await gone(page, 'a later record', /^The chess set is unavailable\. Error: The game kept here is from a later version/);

    const blocked: Record<string, unknown> = {}; for (const [name, breaks] of [['nothing can be kept', () => { Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); }; }], ['nothing can be read', () => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('No', 'SecurityError'); }; }]] as const) {
      const page = await come({...SIZES.laptop, still: true}); await page.evaluate(breaks); await openBox(page); await press(page, 'Begin'); await wait(500); const said = await card(page); await move(page, 'e2e4'); await answered(page, 2); await move(page, 'd2d4'); await answered(page, 4);
      const lines = spoken(await heard(page)).filter(line => /isn't keeping the game/.test(line)); blocked[name] = /This browser isn't keeping the game, so it lasts only for this visit\./.test(said) && lines.length === 1 && await heading(page) === 'Your move' || {said, lines}; await gone(page, `storage: ${name}`);
    }
    check(37, 'Where the browser keeps nothing, the game works for this visit, and one quiet line says so', Object.values(blocked).every(v => v === true), blocked);
  }

  async function twoTabs() {
    const first = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5'}}), second = await come({...SIZES.laptop, still: true, context: first.context()}), NOTE = 'This game has gone on in another tab. Here is how it stands.';
    for (const page of [first, second]) { await openBox(page); await press(page, 'Carry on'); }
    await turn(first, 'g1f3'); await wait(700); const now = await save(first), told = await card(second), shown = await second.evaluate(() => window.__space.chess?.world?.play.moves.length); await turn(second, 'd2d4'); await wait(700); const then = await save(second), back = await card(first);
    await Promise.all([move(first, 'b1c3'), move(second, 'c2c3')]); await wait(6500); const last = await save(first), boards = await Promise.all([first, second].map(page => page.evaluate(() => window.__space.chess?.world?.play.told.map(({notation}) => notation).join(' '))));
    check(38, 'With the game open in two tabs, each takes up what the other has played and says so. None writes over the newer game, even when both move at once', told.includes(NOTE) && shown === 4 && then.moves.startsWith(`${now.moves} d2d4 `) && back.includes(NOTE) && last.moves.startsWith(then.moves) && last.count === 8 && boards[0] === boards[1], {told, moves: last.moves, boards});
    await fold(first); await wait(400); const folded = await saved(second); await turn(second, wise((await save(second)).game)); check(39, 'Folding the box in one tab leaves the other playing', folded?.count === 8 && (await save(second)).count === 10); await gone(first, 'the first of two tabs'); await gone(second, 'the second of two tabs');
  }

  async function puttingAway() {
    const page = await come({...SIZES.portrait, still: true, game: {moves: 'e2e4 e7e5', opponent: 'naturalist', minutes: 0}}); await openBox(page); await press(page, 'New game'); const asks = [await heading(page), ...await buttons(page)]; await press(page, 'Keep it'); const kept1 = await heading(page);
    await press(page, 'New game'); await press(page, 'Put it away'); const form = await heading(page), still = (await save(page)).count; await press(page, 'Not now'); const back = await heading(page);
    await press(page, 'New game'); await press(page, 'Put it away'); await choose(page, /^The cook/); await choose(page, /^15 min/); await choose(page, /^Also before/); await press(page, 'Begin'); await headed(page, 'Your move'); const now = await save(page);
    check(40, 'A new game over one that isn\'t finished asks once, and the old one is kept until the new one begins', asks[0] === 'Put this game away for good?' && asks.includes('Keep it') && asks.includes('Put it away') && kept1 === 'Against the naturalist' && form === 'Set up a game' && still === 2 && back === 'Against the naturalist' && now.count === 0, {asks, kept1, form, still, back});
    check(41, 'It is played with the opponent, the clock and the warnings that were chosen', now.opponent === 'cook' && now.minutes === 15 && now.warnings && (await clocks(page)).every(left => left > 890) && /against the cook/.test(await words(page).then(async text => /cook/.test(text) ? text : (await wait(1500), words(page)))), now);
    await turn(page, 'e2e4'); const text = await kept(page); await page.click('#notes-button'); const says = await page.innerText('#visit-storage'), button = page.locator('#forget-visits'); await button.click(); await wait(300); const sure = page.locator('#notes-dialog button:visible').filter({hasText: /^(Yes|Forget)/}); if (await sure.count()) await sure.first().click(); await wait(500);
    check(42, 'Forget visit memory leaves the game alone, and says so', /chess/.test(says) && JSON.parse(await kept(page) ?? '{}').moves === JSON.parse(text ?? '{}').moves, {says}); await gone(page, 'putting away');
  }

  /** Three quarters of a jigsaw done, and left out on the desk. */
  const halfMade = (page: VisitPage) => page.addInitScript(([open, key, text]) => { if (localStorage.getItem('check:puzzle')) return; localStorage.setItem('check:puzzle', '1'); localStorage.setItem(open, JSON.stringify({version: 1, open: 'cottage'})); localStorage.setItem(key, text); }, [PUZZLES, `${PUZZLES}:cottage`, puzzle('cottage', mostly())] as const);
  async function withPuzzle() {
    const page = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5'}, before: halfMade}), puzzles = () => page.evaluate(key => JSON.stringify(Object.entries(localStorage).filter(([name]) => name.startsWith(key)).sort()), PUZZLES), before = await puzzles();
    await openBox(page); await press(page, 'Carry on'); await turn(page, 'g1f3'); await fold(page); const untouched = await puzzles() === before, game = await kept(page), count = (await saved(page))?.count; let moved: number[] = [], piece = -1;
    if (untouched) {   // then to the desk, in the same browser
      await page.addInitScript(([key, place]) => { localStorage.setItem(key, place); }, [PLACE, JSON.stringify(AT_DESK)] as const); await page.reload(); await atDesk(page); await sit(page); await wait(600);
      const was = await savedPuzzle(page, 'cottage'); [piece] = await clearPieces(page); const [x, y] = await where(page, piece); await drag(page, [x, y], [x + 30, y - 20]); await wait(900); moved = changed(was.state, (await savedPuzzle(page, 'cottage')).state);
    }
    check(114, 'A half-made puzzle and a game of chess are kept side by side: playing leaves every piece where it lay, and going on with the puzzle leaves the game as it was', untouched && count === 4 && moved.length === 1 && moved[0] === piece && await kept(page) === game, {untouched, count, moved, piece, before: game, after: await kept(page)}); await gone(page, 'with a half-made puzzle');
  }
  return [reloading, midThought, ticking, records, twoTabs, puttingAway, withPuzzle];
}
