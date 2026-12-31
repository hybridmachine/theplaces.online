import test from 'node:test';
import assert from 'node:assert/strict';
import {square} from '../shared/chess/board.ts';
import {pack, type Kept} from '../shared/chess/record.ts';
import {createEngine, type EngineWorker} from '../public/space/chess/engine.ts';
import {CHESS_KEY} from '../public/space/chess/memory.ts';
import {browser, kept, settled, stored, table, text} from './chess-table.ts';

const UNTIMED = {opponent: 'cook', minutes: 0, warnings: false} as const, TIMED = {...UNTIMED, minutes: 10} as const, TEN = 600_000;
const left = (t: ReturnType<typeof table>) => t.play.kept?.left;

test('a game runs from setup to mate', async () => {
  const t = table({replies: 'e7e5 b8c6 g8f6'}); assert.equal(t.play.phase, 'setup'); assert.equal(t.play.kept, null);
  t.play.begin(UNTIMED); assert.equal(t.play.phase, 'yours');
  t.tap('e2', 'e4'); await t.wait(4000); t.move('d1h5'); await t.wait(4000); t.tap('f1', 'c4'); await t.wait(4000); t.move('h5f7'); await t.wait(4000);
  assert.deepEqual(t.phases, ['yours', 'thinking', 'yours', 'thinking', 'yours', 'thinking', 'yours', 'over']);
  assert.deepEqual(t.said, [
    'You play light against the cook. Your move.', 'You: Pawn to e4', 'The cook: Pawn to e5', 'You: Queen to h5', 'The cook: Knight to c6', 'You: Bishop to c4', 'The cook: Knight to f6',
    'You: Queen takes f7. Checkmate: light wins. The dark king is in check and has no way out.'
  ]);
  assert.deepEqual(t.cues, ['move', 'move', 'move', 'move', 'move', 'move', 'capture', 'bell']);
  assert.deepEqual(t.play.lost, [[], [1]]); assert.deepEqual(t.play.told.at(-1), {words: 'Queen takes f7, checkmate', notation: 'Qxf7#'});
  assert.equal(stored(t.storage).game.ending?.kind, 'checkmate'); assert.equal(t.crew.waiting, false, 'nobody is asked for a move after that');
});

test('a check is said once, by whoever gives it', async () => {
  const t = table({replies: 'e7e5 d8h4'}); t.play.begin(UNTIMED); t.move('e2e4'); await t.wait(4000); t.move('f2f4'); await t.wait(4000);
  assert.deepEqual(t.said.filter(line => /check/i.test(line)), ['The cook: Queen to h4, check']);
});

test('nothing moves out of turn', async () => {
  const t = table({replies: 'e7e5', slow: true}); t.play.begin(UNTIMED); t.move('e2e4'); assert.equal(t.play.phase, 'thinking');
  t.tap('e7', 'e5', 'd2', 'd4', 'g1', 'f3'); t.move('e7e5'); t.move('d2d4'); t.play.promote(5); assert.equal(t.moves, 'e2e4'); assert.equal(t.play.selected, null);
  t.tap('d2'); assert.equal(t.play.selected, null); t.crew.answer(); await t.wait(4000);
  assert.equal(t.moves, 'e2e4 e7e5'); assert.equal(t.play.selected, square('d2'), 'the piece tapped meanwhile is chosen');
  t.tap('d4'); t.tap('b1', null); t.crew.answer('e5d4'); await t.wait(4000); assert.equal(t.play.selected, null, 'the last tap decides');
  // The knight is taken while its owner waits to move it.
  const u = table({storage: browser(kept('e2e4 e7e5 g1f3 d7d6 f3e5')), slow: true}); u.play.carryOn(); u.tap('e5'); u.crew.answer('d6e5'); await u.wait(4000); assert.equal(u.moves.slice(-4), 'd6e5'); assert.equal(u.play.selected, null);
});

test('taps choose, let go and choose again', () => {
  const t = table(); t.play.begin(UNTIMED); t.tap('g1'); assert.equal(t.play.selected, square('g1')); assert.equal(t.play.ways(t.play.selected).length, 2);
  t.tap('b1'); assert.equal(t.play.selected, square('b1')); t.tap('b1'); assert.equal(t.play.selected, null); t.tap('b1', 'e7'); assert.equal(t.play.selected, null); t.tap('b1', 'b4'); assert.equal(t.play.selected, null); assert.equal(t.moves, '');
});

test('a quick reply waits until one second has passed', async () => {
  for (const random of [() => 0, () => .999]) {
    const t = table({replies: 'd8d5', storage: browser(kept('e2e4 d7d5')), random}); t.play.carryOn(); t.move('e4d5'); await t.wait(950); assert.equal(t.play.phase, 'thinking'); await t.wait(3000); assert.equal(t.moves, 'e2e4 d7d5 e4d5 d8d5');
  }
});

test('slow hardware costs the computer nothing', async () => {
  const t = table({slow: true}); t.play.begin(TIMED); t.move('e2e4');
  // At no moment is it charged more, and so nothing saved on the way is either.
  let least = Infinity; await t.wait(29_000, () => { least = Math.min(least, left(t)?.[1] ?? 0); }); assert.equal(least, TEN - 4000);
  t.play.hold('hidden', true); assert.deepEqual(stored(t.storage).left, [TEN, TEN]); t.play.hold('hidden', false); assert.equal(left(t)?.[1], TEN - 4000);
  await t.wait(1000); t.crew.answer('e7e5'); await t.wait(50); assert.equal(t.play.phase, 'yours'); assert.deepEqual(left(t), [TEN, TEN - 4000]); assert.deepEqual(stored(t.storage).left, [TEN, TEN - 4000]);
  t.move('g1f3'); await t.wait(1500); assert.deepEqual(left(t), [TEN, TEN - 5500], 'the next reply is charged afresh');
});

test('a reply that is begun again costs the computer only once', async () => {
  const storage = browser(); let t = table({storage, slow: true}); t.play.begin(TIMED); t.move('e2e4'); t.crew.answer('e7e5'); await t.wait(4000); assert.equal(t.play.phase, 'yours'); t.move('g1f3'); const [, dark] = stored(storage).left ?? []; assert.ok(dark && dark < TEN);
  for (let i = 0; i < 20; i++) {
    await t.wait(3000); if (i % 3 === 0) { t.play.leave(); assert.equal(left(t)?.[1], dark, 'nor does it show as spent while the game waits'); t.play.carryOn(); } else { if (i % 3 === 1) t.play.hold('hidden', true); t.play.dispose(); t = table({storage, slow: true}); t.play.carryOn(); }
    assert.equal(t.play.phase, 'thinking'); assert.equal(stored(storage).left?.[1], dark); assert.equal(left(t)?.[1], dark);
  }
  t.crew.answer('b8c6'); await t.wait(4000); assert.equal(t.play.phase, 'yours'); const [, after = 0] = stored(storage).left ?? []; assert.ok(after < dark && after >= dark - 4000);
  // Where nothing can be kept, folding the box is no different.
  const u = table({storage: null, slow: true}); u.play.begin(TIMED); u.move('e2e4'); for (let i = 0; i < 5; i++) { await u.wait(3000); u.play.leave(); u.play.carryOn(); } assert.equal(left(u)?.[1], TEN);
  // Its time can still run out, and a finished game is kept as it was seen to end.
  const late = table({slow: true, storage: browser(kept('e2e4', {minutes: 10, left: [TEN, 900]}))}); late.play.carryOn(); await late.wait(2000); assert.equal(stored(late.storage).left?.[1], 0);
});

test('nothing is moved while the clock is held', async () => {
  for (const setup of [TIMED, UNTIMED]) {
    const t = table({slow: true}); t.play.begin(setup); t.play.hold('page', true); t.move('e2e4'); t.tap('d2', 'd4'); assert.equal(t.moves, ''); assert.equal(t.play.phase, 'yours');
    t.play.hold('hidden', true); t.play.hold('page', false); t.move('e2e4'); assert.equal(t.moves, '', 'by anything at all'); t.play.hold('hidden', false); t.move('e2e4'); assert.equal(t.moves, 'e2e4');
  }
  const t = table({slow: true, storage: browser(kept('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6'))}); t.play.carryOn(); t.move('b7a8'); t.play.hold('page', true); t.play.promote(5); assert.equal(t.play.phase, 'promoting'); assert.equal(t.play.moves.length, 8); t.play.hold('page', false); t.play.promote(5); assert.equal(t.play.moves.length, 9);
});

test('the clock runs for the game and stops for the page', async () => {
  const t = table({replies: 'h7h6', storage: browser(kept('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6', {minutes: 10, left: [TEN, TEN]}))}); t.play.carryOn(); await t.wait(1000); assert.equal(left(t)?.[0], TEN - 1000);
  t.move('b7a8'); assert.equal(t.play.phase, 'promoting'); assert.deepEqual(t.play.promoting, {from: square('b7'), to: square('a8')}); await t.wait(1000); assert.equal(left(t)?.[0], TEN - 2000, 'choosing costs time');
  t.play.hold('page', true); await t.wait(3000); t.play.hold('hidden', true); await t.wait(3000); t.play.hold('page', false); await t.wait(3000); assert.equal(left(t)?.[0], TEN - 2000);
  t.play.hold('hidden', false); await t.wait(500); assert.equal(left(t)?.[0], TEN - 2500);
  t.play.promote(2); assert.equal(text(t.play.moves.slice(-1)), 'b7a8n'); t.play.hold('page', true); await t.wait(8000); assert.equal(t.play.phase, 'thinking', 'nor does anything move behind a panel'); assert.equal(left(t)?.[1], TEN);
  t.play.hold('page', false); await t.wait(100); assert.equal(t.play.phase, 'yours');
  // Asleep, no frame is drawn. Only a second of it counts.
  t.sleep(8 * 3600_000); await t.wait(50); assert.ok((left(t)?.[0] ?? 0) > TEN - 4000);
  t.play.leave(); const [mine, theirs] = left(t) ?? []; await t.wait(9000); assert.deepEqual(left(t), [mine, theirs]);
});

test('running out ends the game', async () => {
  const mine = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [900, TEN]}))}); mine.play.carryOn(); mine.tap('g1'); await mine.wait(2000);
  assert.equal(mine.play.phase, 'over'); assert.deepEqual(mine.play.kept?.game.ending, {kind: 'time', winner: 1}); assert.deepEqual(mine.cues, ['bell']); assert.equal(mine.play.selected, null); assert.equal(mine.said.filter(line => /ran out/.test(line)).length, 1);
  assert.equal(stored(mine.storage).game.ending?.kind, 'time'); mine.move('g1f3'); mine.play.resign(); assert.equal(mine.moves, 'e2e4 e7e5');
  const theirs = table({slow: true, storage: browser(kept('e2e4', {minutes: 10, left: [TEN, 900]}))}); theirs.play.carryOn(); await theirs.wait(2000);
  assert.deepEqual(theirs.play.kept?.game.ending, {kind: 'time', winner: 0}); assert.equal(theirs.crew.waiting, false); assert.equal(theirs.play.canTakeBack, false);
  // A move that comes after the last moment, before a frame has shown that it was.
  const late = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [900, TEN]}))}); late.play.carryOn(); late.sleep(950); late.move('g1f3'); assert.equal(late.play.phase, 'over'); assert.equal(late.moves, 'e2e4 e7e5'); assert.match(late.said.at(-1) ?? '', /Light ran out/, 'and it is said at once');
});

test('a lone king wins nothing', async () => {
  // Light has taken everything but the king, which has just been given check.
  const game = 'e2e4 b7b5 f1b5 h7h5 b5d7 e8d7 d1h5 c8b7 h5h8 d7e8 h8g8 d8d4 g8g7 e8d8 g7f7 e7e6 f7e6 d4e4 e6e4 b7a6 e4a8 a6c4 a8b8 d8e7 b8a7 c4d3 a7c7 e7f6 c2d3 f8e7 c7e7';
  const t = table({replies: 'f6e7', storage: browser(kept(game, {minutes: 10, left: [500, TEN]}))}); t.play.carryOn(); await t.wait(5000); assert.equal(t.moves, `${game} f6e7`);
  assert.deepEqual(t.play.kept?.game.ending, {kind: 'time-draw', winner: null}); assert.match(t.said.at(-1) ?? '', /Light ran out of time, but dark could never/); assert.deepEqual(left(t)?.[0], 0);
});

test('taking back while it thinks', async () => {
  const t = table({replies: 'e7e5', slow: true}); t.play.begin(UNTIMED); assert.equal(t.play.canTakeBack, false); t.move('e2e4'); t.crew.answer(); await t.wait(4000); t.move('d1h5'); t.tap('a2'); t.play.takeBack();
  assert.equal(t.crew.cancelled, 1); assert.equal(t.moves, 'e2e4 e7e5', 'only the move it was thinking about'); assert.equal(t.play.phase, 'yours'); assert.equal(t.play.selected, null); assert.equal(t.play.told.length, 2);
  await t.wait(5000); assert.equal(t.moves, 'e2e4 e7e5'); assert.equal(text(stored(t.storage).game.moves), 'e2e4 e7e5');
  t.play.takeBack(); assert.equal(t.moves, ''); assert.equal(t.play.canTakeBack, false); t.play.takeBack(); assert.equal(t.said.filter(line => line === 'Taken back. Your move.').length, 2);
  // An answer already in, but still held back for a moment, goes too.
  t.move('d2d4'); t.crew.answer('d7d5'); await t.wait(100); t.play.takeBack(); await t.wait(5000); assert.equal(t.moves, '');
  t.move('d2d4'); t.crew.answer('d7d5'); t.play.takeBack(); await t.wait(5000); assert.equal(t.moves, '', 'and one that comes in at that very moment');
  // After checkmate too, but never against a clock or after resigning.
  const mate = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7', over = table({storage: browser(kept(mate))}); assert.equal(over.play.phase, 'over'); assert.equal(over.play.canTakeBack, true);
  over.play.takeBack(); assert.equal(over.moves, mate.slice(0, -5)); assert.equal(over.play.phase, 'yours'); assert.deepEqual(over.play.lost, [[], []]); over.play.resign(); assert.equal(over.play.canTakeBack, false); over.play.takeBack(); assert.equal(over.play.phase, 'over');
  const timed = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [TEN, TEN]}))}); timed.play.carryOn(); assert.equal(timed.play.canTakeBack, false); timed.play.takeBack(); assert.equal(timed.moves, 'e2e4 e7e5');
});

test('coming back mid-reply starts the reply again', async () => {
  const first = table({slow: true}); first.play.begin({...UNTIMED, opponent: 'boy'}); first.move('e2e4'); await first.wait(700); first.play.leave(); assert.equal(first.play.phase, 'setup'); assert.equal(first.crew.waiting, false);
  first.crew.answer(); await first.wait(5000); assert.equal(first.moves, 'e2e4', 'nothing moves while it is folded away');
  first.play.carryOn(); assert.equal(first.play.phase, 'thinking'); first.crew.answer(); await first.wait(4000);
  // And after a reload, in the middle of the search.
  const page = table({slow: true, storage: browser(kept('e2e4', {opponent: 'boy', seed: first.play.kept?.seed}))}); page.play.carryOn(); page.crew.answer(); await page.wait(4000);
  const [asked, again] = first.crew.asked; assert.deepEqual(again, asked); assert.deepEqual(page.crew.asked[0], asked); assert.equal(first.play.moves.length, 2); assert.equal(page.moves, first.moves);
});

test('another tab\'s game is taken up', async () => {
  const storage = browser(kept('e2e4 e7e5')), here = table({storage, slow: true}), there = table({storage, slow: true}); here.play.carryOn(); there.play.carryOn();
  here.move('g1f3'); there.play.lookAgain(); assert.equal(there.moves, 'e2e4 e7e5 g1f3'); assert.equal(there.play.phase, 'thinking');
  there.crew.answer('b8c6'); await there.wait(4000); there.move('f1b5'); here.crew.answer('g8f6'); await here.wait(4000);
  assert.equal(here.moves, 'e2e4 e7e5 g1f3 b8c6 f1b5', 'the late reply is dropped'); assert.equal(here.said.filter(line => /another tab/.test(line)).length, 1); assert.match(here.play.notice ?? '', /another tab/); assert.equal(here.play.phase, 'thinking');
  assert.equal(text(stored(storage).game.moves), here.moves);
  // Told of it by the browser, while the search is still going on.
  there.crew.answer('a7a6'); await there.wait(4000); here.play.lookAgain(); assert.equal(here.moves, there.moves); assert.equal(here.play.phase, 'yours'); await here.wait(5000); assert.equal(here.moves, there.moves);
  const changes = here.changes; here.play.lookAgain(); assert.equal(here.changes, changes, 'the same game is no news');
  // A read that fails, or storage that has been cleared, takes nothing away.
  storage.removeItem(CHESS_KEY); here.play.lookAgain(); assert.equal(here.moves, there.moves); here.move('b5a4'); assert.equal(here.play.moves.length, 7); assert.equal(here.play.notice, null);
});

test('what another tab changed in the same game holds here too', async () => {
  const start: Partial<Kept> = {minutes: 10, left: [TEN, TEN]}, two = (over = {}) => { const storage = browser(kept('e2e4 e7e5', {...start, ...over})), here = table({storage, slow: true}), there = table({storage, slow: true}); here.play.carryOn(); there.play.carryOn(); return {storage, here, there}; };
  for (const on of [true, false]) {
    const {storage, here, there} = two({warnings: !on}); here.play.setWarnings(on); const {changes} = there; there.play.lookAgain(); assert.equal(there.play.kept?.warnings, on); assert.equal(there.changes, changes + 1, 'it is shown');
    there.play.hold('hidden', true); there.play.leave(); assert.equal(stored(storage).warnings, on); here.play.lookAgain(); assert.equal(here.play.kept?.warnings, on);
  }
  const {storage, here, there} = two(); there.play.hold('hidden', true); await here.wait(180_000); here.play.hold('hidden', true); assert.deepEqual(stored(storage).left, [TEN - 180_000, TEN]);
  there.play.lookAgain(); assert.deepEqual(left(there), [TEN - 180_000, TEN]); there.play.hold('hidden', false); there.move('g1f3'); assert.deepEqual(stored(storage).left, [TEN - 180_000, TEN], 'time that was spent is not given back');
  // Nor is what this one has spent, by a tab that has spent less.
  await here.wait(50); storage.setItem(CHESS_KEY, JSON.stringify(pack(kept('e2e4 e7e5 g1f3', {...start, intro: false}), 2))); there.play.lookAgain(); assert.deepEqual(left(there), [TEN - 180_000, TEN]); assert.equal(there.play.phase, 'thinking');
});

test('time that has run out here ends no game that went further elsewhere', async () => {
  // Another tab has moved on, and this one hears of it only once its own clock has nothing left.
  const further = () => pack(kept('e2e4 e7e5 g1f3', {minutes: 10, left: [TEN, TEN]}), 9), asleep = () => {
    const storage = browser(kept('e2e4 e7e5', {minutes: 10, left: [50, TEN]})), t = table({storage, slow: true}); t.play.carryOn(); storage.setItem(CHESS_KEY, JSON.stringify(further())); t.sleep(60); return t;
  };
  for (const [name, act] of Object.entries<(t: ReturnType<typeof table>) => void>({
    'it is told': t => t.play.lookAgain(), 'a frame': t => t.play.frame(t.time), 'a tap': t => t.tap('g1'), 'a move': t => t.move('d2d4'), 'Lower your anchor': t => t.play.resign(), 'New game': t => t.play.begin(TIMED),
    'the page hidden': t => t.play.hold('hidden', true), 'the page shown': t => { t.play.hold('page', true); t.play.hold('page', false); }, 'the box folded': t => t.play.leave(), 'folded and opened': t => { t.play.leave(); t.play.carryOn(); }, 'the page closed': t => t.play.dispose()
  })) {
    const t = asleep(); act(t); const now = stored(t.storage); assert.equal(text(now.game.moves), 'e2e4 e7e5 g1f3', name); assert.equal(now.game.ending, null, name); assert.deepEqual(now.left, [TEN, TEN], name);
    if (name !== 'the page closed') assert.equal(t.moves, 'e2e4 e7e5 g1f3', name); assert.deepEqual(t.said.filter(line => /ran out|resigned/.test(line)), [], name); assert.ok(t.said.filter(line => /another tab/.test(line)).length <= 1, name);
  }
  const t = asleep(); t.play.lookAgain(); assert.equal(t.play.phase, 'thinking'); t.crew.answer('b8c6'); await t.wait(4000); assert.equal(text(stored(t.storage).game.moves), 'e2e4 e7e5 g1f3 b8c6');
});

test('storage that fails to answer never costs a game', () => {
  // The other tab is known to have gone further, but what it wrote can't be read just then.
  const storage = browser(kept('e2e4 e7e5')); let reads = Infinity; const flaky = {...storage, getItem(key: string) { if (reads-- <= 0) throw new Error('busy'); return storage.getItem(key); }}, t = table({storage: flaky, slow: true}); t.play.carryOn();
  storage.setItem(CHESS_KEY, JSON.stringify(pack(kept('e2e4 e7e5 b1c3 b8c6'), 9))); reads = 1; t.move('g1f3'); assert.equal(t.moves, 'e2e4 e7e5 g1f3'); reads = 0; t.play.lookAgain(); assert.equal(t.moves, 'e2e4 e7e5 g1f3'); t.play.leave(); t.play.carryOn(); assert.equal(t.moves, 'e2e4 e7e5 g1f3');
});

test('a game begun in another tab waits here, and is not begun on', () => {
  const storage = browser(), here = table({storage}), there = table({storage}); there.play.begin(TIMED); there.move('e2e4'); here.play.lookAgain(); assert.equal(here.play.phase, 'setup'); assert.equal(here.moves, 'e2e4'); assert.equal(here.play.notice, null);
  // Begin was pressed here on what was there before.
  const shared = browser(kept('e2e4 e7e5')), late = table({storage: shared}); shared.setItem(CHESS_KEY, JSON.stringify(pack(kept('e2e4 e7e5 g1f3 b8c6'), 9)));
  late.play.begin(TIMED); assert.equal(late.play.phase, 'setup'); assert.equal(late.moves, 'e2e4 e7e5 g1f3 b8c6'); assert.match(late.play.notice ?? '', /another tab/);
});

test('a new game begun in another tab isn\'t told as the old one gone on', () => {
  const NEW = 'A new game was begun in another tab. Here it is.', ON = 'This game has gone on in another tab. Here is how it stands.', newer = (moves: string, seed: number) => JSON.stringify(pack(kept(moves, {seed}), 9));
  // Told by the browser, found on making a move, and found on carrying on. Whether the new one has been played on yet makes no difference.
  for (const [name, act] of Object.entries<(t: ReturnType<typeof table>) => void>({
    'it is told': t => t.play.lookAgain(), 'a move': t => t.move('g1f3'), 'folded and opened': t => { t.play.leave(); t.play.carryOn(); }
  })) for (const [moves, seed, notice] of [['', 77, NEW], ['d2d4 d7d5', 77, NEW], ['e2e4 e7e5 b1c3 b8c6', 77, NEW], ['e2e4 e7e5 b1c3 b8c6', 1234, ON]] as const) {
    const storage = browser(kept('e2e4 e7e5')), t = table({storage, slow: true}); t.play.carryOn(); storage.setItem(CHESS_KEY, newer(moves, seed)); act(t);
    assert.equal(t.moves, moves, name); assert.equal(t.play.notice, notice, `${name}, ${moves}`); assert.equal(t.said.join(' ').split('another tab').length, 2, `${name}: said once`); assert.ok(t.said.some(line => line.includes(notice)));
  }
  // The new game goes on there in its turn.
  const storage = browser(kept('e2e4 e7e5')), t = table({storage, slow: true}); t.play.carryOn(); storage.setItem(CHESS_KEY, newer('', 77)); t.play.lookAgain(); storage.setItem(CHESS_KEY, JSON.stringify(pack(kept('d2d4', {seed: 77}), 10))); t.play.lookAgain(); assert.equal(t.play.notice, ON);
});

test('a finished game stays', () => {
  const storage = browser(kept('e2e4 e7e5')), t = table({storage}); t.play.carryOn(); t.play.resign(); assert.equal(t.play.phase, 'over'); assert.match(t.said.at(-1) ?? '', /Light resigned/);
  t.play.leave(); t.play.carryOn(); assert.equal(t.play.phase, 'over'); assert.equal(t.moves, 'e2e4 e7e5'); const again = table({storage}); assert.equal(again.play.phase, 'over'); assert.equal(again.moves, 'e2e4 e7e5'); assert.deepEqual(again.said, []);
  assert.deepEqual(again.play.suggested, UNTIMED); again.play.begin({...UNTIMED, opponent: 'captain'}); assert.equal(again.play.phase, 'yours'); assert.equal(again.moves, ''); assert.equal(stored(storage).opponent, 'captain'); assert.equal(again.play.suggested.opponent, 'captain');
  assert.deepEqual(table().play.suggested, {opponent: 'boy', minutes: 0, warnings: false}); const gentle = table(); gentle.play.begin(UNTIMED, {gentle: true}); assert.equal(gentle.play.kept?.intro, true);
});

test('a browser that keeps nothing says so once', async () => {
  const blocked = {getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); }};
  const full = {...browser(), setItem() { throw new Error('full'); }};
  for (const storage of [null, blocked, full]) {
    const t = table({storage, replies: 'e7e5 b8c6'}); t.play.begin(UNTIMED); assert.match(t.play.notice ?? '', /isn't keeping/); t.move('e2e4'); assert.equal(t.play.notice, null); await t.wait(4000); t.move('g1f3'); await t.wait(4000); t.play.hold('hidden', true); t.play.hold('hidden', false); t.play.leave(); t.play.carryOn();
    assert.equal(t.moves, 'e2e4 e7e5 g1f3 b8c6'); assert.equal(t.said.filter(line => /isn't keeping/.test(line)).length, 1);
  }
});

test('an engine that fails twice', async () => {
  let put = 0; const spawn = (): EngineWorker => { const worker = Object.assign(new EventTarget(), {postMessage() { put++; queueMicrotask(() => worker.dispatchEvent(new Event('error', {cancelable: true}))); }, terminate() {}}); return worker; };
  const t = table({engine: createEngine(spawn)}); t.play.begin(TIMED); t.move('e2e4'); for (let i = 0; i < 5; i++) await settled(); await t.wait(6000);
  assert.equal(put, 2); assert.equal(t.failures.length, 1); assert.equal(t.play.phase, 'setup'); assert.equal(text(stored(t.storage).game.moves), 'e2e4'); assert.equal(left(t)?.[0], TEN);
  t.play.carryOn(); assert.equal(t.play.phase, 'thinking', 'and it can be tried again');
  // Nor is an illegal move played, whatever sent it.
  const u = table({replies: 'e7e4'}); u.play.begin(UNTIMED); u.move('e2e4'); await u.wait(4000); assert.equal(u.failures.length, 1); assert.equal(u.moves, 'e2e4');
});

test('a pawn asks what to become, and may be put back', () => {
  const t = table({storage: browser(kept('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6'))}); t.play.carryOn(); t.tap('b7', 'a8'); assert.equal(t.play.phase, 'promoting'); t.play.promote(1); t.play.promote(6); t.move('g1f3'); assert.equal(t.play.phase, 'promoting');
  t.tap('c4'); assert.equal(t.play.phase, 'yours'); assert.equal(t.play.promoting, null); assert.equal(t.play.moves.length, 8); t.move('b7a8'); t.play.promote(5); t.play.promote(5); assert.equal(t.play.moves.length, 9); assert.equal(t.play.told.at(-1)?.notation, 'bxa8=Q');
});

test('what is shown is told of only when it changes', async () => {
  const t = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [TEN, TEN]}))}); t.play.carryOn(); const before = t.changes; await t.wait(5000); assert.ok(t.changes - before <= 6, `${t.changes - before} changes in 5 s`);
  const calm = table({storage: browser(kept('e2e4 e7e5'))}); calm.play.carryOn(); const still = calm.changes; await calm.wait(5000); assert.equal(calm.changes, still); assert.deepEqual(calm.play.kept?.left, null);
});

test('it lets go of everything, and saves first', async () => {
  const t = table({slow: true}); t.play.begin(TIMED); await t.wait(700); t.move('e2e4'); await t.wait(700); const changes = t.changes; t.play.dispose();
  assert.equal(t.crew.disposed, 1); assert.equal(t.crew.waiting, false); assert.deepEqual(stored(t.storage).left, [TEN - 700, TEN], 'and the reply that was not made costs nothing');
  t.crew.answer('e7e5'); await t.wait(5000); t.play.begin(UNTIMED); t.play.carryOn(); t.tap('e2'); t.play.takeBack(); t.play.resign(); t.play.hold('hidden', true); t.play.leave(); t.play.lookAgain(); t.play.dispose();
  assert.equal(t.changes, changes); assert.equal(t.moves, 'e2e4'); assert.equal(t.crew.disposed, 1); assert.deepEqual(t.failures, []);
});

test('your last minute is said once when it begins, and not for dark', async () => {
  const LAST = 'You have a minute left.', timed = (left: [number, number], moves = 'e2e4 e7e5', more: object = {}) => { const it = table({storage: browser(kept(moves, {minutes: 10, left})), slow: true, ...more}); it.play.carryOn(); it.said.length = 0; return it; }, times = (it: ReturnType<typeof table>) => it.said.join(' ').split(LAST).length - 1;
  const it = timed([61_000, 600_000]); await it.wait(900); assert.equal(times(it), 0); await it.wait(6000); assert.deepEqual(it.said, [LAST]); assert.equal(it.play.notice, null, 'and nowhere on the page'); await it.wait(20_000); assert.equal(times(it), 1);
  // Nor again after a reload in that minute, or after taking a move back.
  it.play.hold('hidden', true); const again = table({storage: it.storage, slow: true}); again.play.carryOn(); await again.wait(9000); assert.equal(times(again), 0); again.move('g1f3'); again.crew.answer(); await again.wait(9000); again.play.takeBack(); await again.wait(9000); assert.equal(times(again), 0);
  const dark = timed([600_000, 60_500], 'e2e4'); await dark.wait(4000); assert.ok((dark.play.kept?.left?.[1] ?? 0) < 60_500); assert.equal(times(dark), 0);
  const later = timed([50_000, 60_000]); await later.wait(9000); assert.equal(times(later), 0, 'it had begun long before'); const none = table({storage: browser(kept('e2e4 e7e5')), slow: true}); none.play.carryOn(); await none.wait(5000); assert.equal(times(none), 0);
});
test('nor is it lost when the box is folded or the page reloaded while it waits, nor said where nobody hears it', async () => {
  const LAST = 'You have a minute left.', timed = (left: number) => { const it = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [left, 600_000]})), slow: true}); it.play.carryOn(); it.said.length = 0; return it; };
  // Just begun, and waiting for something else to be read out.
  const waiting = async () => { const it = timed(60_300); it.play.spoken(); await it.wait(400); it.play.spoken(); await it.wait(200); assert.deepEqual(it.said, []); return it; };
  const folded = await waiting(); folded.play.leave(); await folded.wait(5000); assert.doesNotMatch(folded.said.join(' '), /minute/, 'not in the cabin'); folded.said.length = 0; folded.play.carryOn(); assert.deepEqual(folded.said, [`Your move. ${LAST}`]); await folded.wait(20_000); assert.equal(folded.said.length, 1);
  const {storage, play} = await waiting(); play.hold('hidden', true); const reloaded = table({storage, slow: true}); reloaded.play.carryOn(); assert.deepEqual(reloaded.said, [`Your move. ${LAST}`]); await reloaded.wait(20_000); assert.equal(reloaded.said.length, 1);
  // Behind an open dialog it isn't heard, and the first words after that are those of the page.
  const it = await waiting(); it.play.hold('page', true); await it.wait(20_000); assert.deepEqual(it.said, []); it.play.hold('page', false); await it.wait(2900); assert.deepEqual(it.said, []); await it.wait(300); assert.deepEqual(it.said, [LAST]); await it.wait(20_000); assert.equal(it.said.length, 1);
  // It is as good to know while dark thinks.
  const dark = table({storage: browser(kept('e2e4', {minutes: 10, left: [59_000, 600_000]})), replies: 'e7e5', slow: true}); dark.play.carryOn(); assert.deepEqual(dark.said, [`The cook is thinking. ${LAST}`]);
});
test('and it never cuts a move short', async () => {
  const LAST = 'You have a minute left.', timed = (left: number) => { const it = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [left, 600_000]})), slow: true}); it.play.carryOn(); it.said.length = 0; return it; };
  // It begins just as the move is made, with no frame between.
  const it = timed(60_100); it.sleep(300); it.move('g1f3'); assert.deepEqual(it.said, ['You: Knight to f3. You have a minute left.']);
  // It begins just after dark's move has been read out, and waits for the end of that.
  const next = timed(62_000); next.move('g1f3'); next.crew.answer(); while (next.play.phase === 'thinking') await next.wait(50); assert.match(next.said.at(-1) ?? '', /^The cook: /); const {length} = next.said, left = next.play.kept?.left?.[0] ?? 0; assert.ok(left > 60_000);
  await next.wait(left - 60_000 + 100); assert.equal(next.said.length, length); await next.wait(4000); assert.deepEqual(next.said.slice(length), [LAST]);
  // What else is read out, as the square the marker has come to, is let finish as well, but not for ever.
  const busy = timed(60_100); for (let i = 0; i < 30; i++) { busy.play.spoken(); await busy.wait(200); if (i === 12) assert.deepEqual(busy.said, []); } for (let i = 0; i < 60; i++) { busy.play.spoken(); await busy.wait(200); } assert.deepEqual(busy.said, [LAST]);
  // With the game over there is nothing to be said of it.
  const over = timed(60_100); over.play.spoken(); await over.wait(300); over.play.resign(); await over.wait(5000); assert.doesNotMatch(over.said.join(' '), /minute/);
});
