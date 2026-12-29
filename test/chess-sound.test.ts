// What is heard at the chess board. Apart from sound.test.ts, which is at its length limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {audioHarness, endedEvent} from './audio-harness.ts';
import {Board, parseMove, START} from '../shared/chess/board.ts';
import {boardOf} from '../shared/chess/game.ts';
import {animate, contactsOf} from '../public/space/chess/motion.ts';
import {createEar, type ChessSound} from '../public/space/chess/sounds.ts';
import {browser, kept, played, table} from './chess-table.ts';

const CUES = ['move', 'capture', 'chirp', 'bell', 'sand'] as const;
test('the sounds of the board are silent when sound is off or the page is hidden', async () => {
  for (const name of CUES) {
    const {audio, context, setHidden} = audioHarness();
    audio.chessCue(name); assert.equal(audio.context, null, 'nor is anything made ready');
    await audio.toggle(); audio.chessCue(name); assert.ok(audio.puzzleNodes.size > 0, name);
    for (const voice of [...audio.puzzleNodes]) endedEvent(voice.osc.onended); assert.equal(audio.puzzleNodes.size, 0, 'and is over by itself');
    context.currentTime = 9; setHidden(true); audio.chessCue(name); assert.equal(audio.puzzleNodes.size, 0, 'hidden');
    setHidden(false); audio.chessCue(name); assert.ok(audio.puzzleNodes.size > 0); setHidden(true); await audio.visibility(); assert.equal(audio.puzzleNodes.size, 0, 'and what is still sounding stops');
    setHidden(false); await audio.visibility(); await audio.toggle(); audio.chessCue(name); assert.equal(audio.puzzleNodes.size, 0, 'muted');
  }
});

test('they never pile up, and are none louder than a piece of a jigsaw', async () => {
  const {audio, context} = audioHarness(), {createGain} = context, peaks: number[] = [];
  context.createGain = () => { const node = createGain(); node.gain.linearRampToValueAtTime = (value?: number) => { peaks.push(value ?? 0); }; return node; };
  await audio.toggle(); const loudest = (play: () => void) => { peaks.length = 0; play(); return Math.max(...peaks); }, join = loudest(() => audio.puzzleCue('join')), clear = () => { for (const voice of [...audio.puzzleNodes]) audio.hush(voice); };
  for (const name of CUES) { clear(); context.currentTime += 5; const peak = loudest(() => audio.chessCue(name)); assert.ok(peak > 0 && peak <= join, `${name}: ${peak}`); }
  clear(); audio.chessCue('move'); const {size} = audio.puzzleNodes; audio.hold(); assert.ok(size > 0); assert.equal(audio.puzzleNodes.size, size, 'they sound in a paused view');
  for (const name of CUES) for (let i = 0; i < 100; i++) audio.chessCue(name); assert.ok(audio.puzzleNodes.size <= 24);
  clear(); for (const broken of ['createGain', 'createOscillator', 'createBufferSource'] as const) { Object.assign(context, {[broken]() { throw new Error('no more nodes'); }}); for (const name of CUES) assert.doesNotThrow(() => audio.chessCue(name)); }
});

/** How many bursts of sand are sounding. */
const sandIn = ({sand, puzzleNodes}: ReturnType<typeof audioHarness>['audio']) => sand.filter(voice => puzzleNodes.has(voice)).length;
test('the sand is short sounds one after another, few at a time, and stops when it is told to', async () => {
  const {audio, context} = audioHarness(); await audio.toggle(); const lengths: number[] = [], froms = new Set<number>(), source = context.createBufferSource;
  context.createBufferSource = () => Object.assign(source(), {start(_at: number, from: number, length: number) { lengths.push(length); froms.add(from); }});
  for (let i = 0; i < 40; i++) { audio.chessCue('sand'); context.currentTime += .02; } assert.ok(sandIn(audio) > 0 && sandIn(audio) <= 6, `${sandIn(audio)}`); assert.ok(lengths.every(length => length < .6)); assert.ok(froms.size > 1, 'no two are quite the same');
  audio.chessCue('move'); const others = audio.puzzleNodes.size - sandIn(audio); audio.chessCue('still'); assert.equal(sandIn(audio), 0); assert.equal(audio.puzzleNodes.size, others, 'and nothing else does');
  audio.chessCue('sand'); await audio.toggle(); await audio.toggle(); assert.equal(sandIn(audio), 0); audio.chessCue('sand'); assert.equal(sandIn(audio), 2);
});

const set = (line: string, move: string, reduced = false, held = false) => animate(boardOf(played(line)), parseMove(move), 1000, reduced, held ? {at: [0, 0, 0], lift: .3} : undefined);
const heard = (...args: Parameters<typeof set>) => contactsOf(set(...args)).map(({at, soft}) => `${soft ? 'soft ' : ''}${at - 1000}`);
test('a piece is heard when it comes down, and not as it sets out', () => {
  assert.deepEqual(heard('', 'e2e4'), ['450']); assert.deepEqual(heard('', 'g1f3'), ['600']); assert.deepEqual(heard('', 'e2e4', false, true), ['160'], 'one put down by hand');
  assert.deepEqual(heard('e2e4 d7d5', 'e4d5'), ['450', 'soft 700'], 'then the taken one, laid in the velvet');
  assert.deepEqual(heard('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'e1g1'), ['450', '540'], 'both of those that castle');
  assert.deepEqual(heard('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 a8a2 h2h3 b8c6', 'b7b8q'), ['450', '700'], 'and what a pawn becomes');
  for (const [line, move] of [['', 'e2e4'], ['e2e4 d7d5', 'e4d5'], ['e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'e1g1']] as const) { const times = contactsOf(set(line, move, true)).map(({at}) => at - 1000); assert.ok(times.every((at, i) => at <= 300 && (!i || at - times[i - 1] >= 90)), `${times.join()}: apart under reduced motion too`); }
});

/** A game with somebody listening, and the pieces moved as the hand moves them. */
function room(moves: string, over: object = {}, options: object = {}) {
  const it = table({storage: browser(kept(moves, over)), cue: name => ear.cue(name, it.time), ...options}), ear = createEar(), found: [ChessSound, number][] = []; let since = 0, moving: ReturnType<typeof animate> | null = null;
  const frame = () => ear.frame({now: it.time, moving, left: it.play.kept?.left ?? null, running: it.play.running}, name => { found.push([name, it.time - since]); });
  /** What has been heard since this was last asked, and with `timed` how long after the last move. */
  const names = (timed = false) => found.splice(0).map(([name, after]) => timed ? `${name} ${after}` : name);
  return {it, ear, frame, names, move(text: string) { const before = it.play.board, move = parseMove(text); it.move(text); moving = animate(before, move, since = it.time, false); frame(); }, put() { moving = null; }, async wait(ms: number) { await it.wait(ms, frame); }};
}
test('a move, a reply, a chirp, a take-back and the end each have their sound', async () => {
  const r = room('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'); r.it.play.carryOn(); r.frame(); assert.deepEqual(r.names(), []);
  r.move('h5f7'); await r.wait(1500); assert.deepEqual(r.names(true), ['move 450', 'capture 700', 'bell 850'], 'the bell waits for the pieces'); r.put(); r.it.play.takeBack(); r.frame(); assert.deepEqual(r.names(), ['move']);
  r.move('h5f7'); await r.wait(500); assert.deepEqual(r.names(), ['move']); r.put(); r.it.play.takeBack(); await r.wait(1000); assert.deepEqual(r.names(), ['move'], 'nothing rings for an end that was taken back');
  void r.it.play.ask({piece: 12}); r.frame(); assert.deepEqual(r.names(), ['chirp']); r.it.play.resign(); r.frame(); assert.deepEqual(r.names(), ['bell']);
  const over = room('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'); await over.wait(500); assert.deepEqual(over.names(), [], 'a finished game that is opened again is quiet');
  // Nobody was looking when it happened.
  const away = room(''); away.it.play.carryOn(); away.ear.cue('move', away.it.time); away.it.play.hold('hidden', true); await away.it.wait(4000); away.frame(); assert.deepEqual(away.names(), []);
  assert.equal(Board.fromFen(START).turn, 0);
});

test('sand is heard only in the last minute of a timed game, while a clock runs, and stops with it', async () => {
  const r = room('e2e4 e7e5', {minutes: 10, left: [62_000, 600_000]}, {slow: true}); r.it.play.carryOn(); await r.wait(1500); assert.deepEqual(r.names(), []);
  await r.wait(3000); const sand = r.names(); assert.ok(sand.length > 6 && sand.length < 14, `${sand.length} in some two and a half seconds`); assert.ok(sand.every(name => name === 'sand'));
  r.it.play.hold('hidden', true); r.frame(); assert.deepEqual(r.names(), ['still']); await r.wait(1000); assert.deepEqual(r.names(), []); r.it.play.hold('hidden', false); r.frame(); assert.deepEqual(r.names(), ['sand']);
  r.move('g1f3'); assert.deepEqual(r.names(), ['still'], 'dark has time enough'); await r.wait(1000); assert.deepEqual(r.names(), ['move']);
  const calm = room('e2e4 e7e5'); calm.it.play.carryOn(); await calm.wait(3000); assert.deepEqual(calm.names(), []);
  const last = room('e2e4 e7e5', {minutes: 10, left: [900, 600_000]}); last.it.play.carryOn(); await last.wait(2000); const end = last.names(); assert.deepEqual([end.filter(name => name === 'still').length, end.at(-1) === 'sand', end.includes('bell')], [1, false, true]);
});
