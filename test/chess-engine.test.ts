import test from 'node:test';
import assert from 'node:assert/strict';
import {isRecord} from '../shared/guards.ts';
import {Board, START, moveText, parseMove, square} from '../shared/chess/board.ts';
import {Cancelled, PATIENCE, createEngine, pauseFor, type EngineWorker} from '../public/space/chess/engine.ts';
import {answer} from '../public/space/chess/engine-worker.ts';
import {positionsOf, turningPoints, type TurningPoint} from '../shared/chess/look-back.ts';
import type {Line} from '../shared/chess/search.ts';

/** A worker whose script is given here. `heard` is every question it was asked. */
class FakeWorker extends EventTarget implements EngineWorker {
  readonly heard: Record<string, unknown>[] = []; ended = false;
  private readonly script: (question: Record<string, unknown>, worker: FakeWorker) => void;
  constructor(script: (question: Record<string, unknown>, worker: FakeWorker) => void) { super(); this.script = script; }
  postMessage(question: unknown) { assert.ok(isRecord(question)); this.heard.push(question); queueMicrotask(() => this.script(question, this)); }
  terminate() { this.ended = true; }
  say(data: unknown) { this.dispatchEvent(Object.assign(new Event('message'), {data})); }
  die() { this.dispatchEvent(new Event('error', {cancelable: true})); }
}
const E4 = parseMove('e2e4'), D4 = parseMove('d2d4'), replies = (move = E4) => (q: Record<string, unknown>, w: FakeWorker) => w.say({id: q.id, move}), dies = (_: unknown, w: FakeWorker) => w.die(), silent = () => {};
const crew = (...scripts: ((q: Record<string, unknown>, w: FakeWorker) => void)[]) => { const made: FakeWorker[] = [], engine = createEngine(() => { const w = new FakeWorker(scripts[made.length] ?? silent); made.push(w); return w; }); return {made, engine}; };

/** Whoever was sent for has come aboard. */
const aboard = async (...made: FakeWorker[]) => { for (const worker of made) worker.say({ready: true}); await settled(); };
const settled = () => new Promise<void>(resolve => { setImmediate(resolve); });

test('the engine recovers once', async () => {
  const {made, engine} = crew(dies, replies()); assert.equal(made.length, 0, 'nothing is started before it is needed');
  assert.deepEqual(await engine.chooseMove(START, 'cook', 7, ['a']), E4); assert.ok(made[0].ended); assert.equal(made[0].heard.length, 1);
  assert.deepEqual({...made[1].heard[0], id: 0}, {...made[0].heard[0], id: 0}, 'the same question again'); engine.dispose();
  const twice = crew(dies, dies, replies()); await assert.rejects(twice.engine.chooseMove(START, 'cook', 7, []), (error: unknown) => error instanceof Error && !(error instanceof Cancelled)); assert.deepEqual(twice.made.filter(({heard}) => heard.length).length, 2);
  assert.deepEqual(await twice.engine.chooseMove(START, 'cook', 7, []), E4, 'and it can be asked again'); twice.engine.dispose();
});

test('a worker that cannot even start counts as dead', async () => {
  let tries = 0; const engine = createEngine(() => { tries++; throw new Error('no workers here'); });
  await assert.rejects(engine.lines(START, {nodes: 1}), /no workers here/); assert.equal(tries, 2); await assert.rejects(engine.ready(), /no workers here/);
});

test('one is there from the opening on, and another in reserve once the first has come', async () => {
  const {made, engine} = crew(replies()); let isReady = false; const ready = engine.ready().then(() => { isReady = true; }); await settled(); assert.equal(made.length, 1); assert.equal(isReady, false);
  await aboard(made[0]); await ready; assert.equal(made.length, 2); await aboard(made[1]); assert.deepEqual(await engine.chooseMove(START, 'boy', 1, []), E4); assert.deepEqual(made.map(({heard}) => heard.length), [1, 0]); engine.dispose(); assert.ok(made.every(({ended}) => ended));
  // If its code can't be had, the box had better stay shut. And whoever gives up opening it waits for nobody.
  const none = crew(); const never = none.engine.ready(); none.made[0].die(); await assert.rejects(never, /stopped working/); assert.equal(none.made.length, 1); none.engine.dispose();
  const left = crew(), gone = left.engine.ready(); left.engine.dispose(); await assert.rejects(gone, Cancelled); assert.ok(left.made[0].ended);
});

test('without a connection it goes on after a question is withdrawn, again and again, and after one stops', async () => {
  // Only the two that came with the opening can ever be had.
  const made: FakeWorker[] = [], script = (q: Record<string, unknown>, w: FakeWorker) => { if (q.opponent !== 'captain') w.say({id: q.id, move: E4}); };
  const engine = createEngine(() => { const w = new FakeWorker(script); made.push(w); if (made.length > 2) queueMicrotask(() => w.die()); return w; }), withdrawn = async () => { const asked = engine.chooseMove(START, 'captain', 1, []); engine.cancel(); await assert.rejects(asked, Cancelled); };
  const ready = engine.ready(); await aboard(made[0]); await ready; await aboard(made[1]);
  await withdrawn(); assert.deepEqual(await engine.chooseMove(START, 'boy', 1, []), E4); await withdrawn(); assert.deepEqual(made.map(({heard}) => heard.length), [1, 2]); assert.ok(made.every(({ended}) => !ended));
  // Both are still at work on what nobody wants now, so the next question waits for whoever is done first. One withdrawn while it waits is never put.
  await withdrawn(); const waits = engine.chooseMove(START, 'boy', 2, []); await settled(); assert.deepEqual(made.slice(0, 2).map(({heard}) => heard.length), [1, 2]); made[1].say({id: made[1].heard[1].id, move: D4}); assert.deepEqual(await waits, E4); assert.equal(made[1].heard.length, 3);
  made[0].say({id: made[0].heard[0].id, move: D4});
  // One dies over a question, and the other takes it up. What is sent for in its place never comes.
  const asked = engine.chooseMove(START, 'captain', 3, []); await settled(); assert.equal(made[0].heard.length, 2); made[0].die(); await settled(); assert.equal(made[1].heard.at(-1)?.seed, 3); made[1].say({id: made[1].heard.at(-1)?.id, move: D4}); assert.deepEqual(await asked, D4);
  await withdrawn(); assert.ok(made.length > 2); assert.ok(made.slice(2).every(({ended, heard}) => ended && !heard.length)); const last = engine.chooseMove(START, 'boy', 4, []); await settled(); made[1].say({id: made[1].heard.at(-1)?.id, move: D4}); assert.deepEqual(await last, E4); engine.dispose();
});

test('dark doesn\'t wait for two who are busy with what nobody wants, if another can be had', async () => {
  const {made, engine} = crew(silent, silent, replies(), silent), ready = engine.ready(); await aboard(made[0]); await ready; await aboard(made[1]);
  const withdrawn = async () => { const asked = engine.hint([]); engine.cancel(); await assert.rejects(asked, Cancelled); }; await withdrawn(); await withdrawn(); assert.equal(made.length, 2, 'nobody is sent for before there is a question');
  const asked = engine.chooseMove(START, 'boy', 1, []); assert.equal(made.length, 3); assert.equal(made[2].heard.length, 0); assert.ok(made.every(({ended}) => !ended), 'nobody leaves before the other is there'); await aboard(made[2]); assert.deepEqual(await asked, E4);
  assert.deepEqual(made.map(({ended}) => ended), [true, false, false], 'and then there are two again'); assert.deepEqual(await engine.chooseMove(START, 'boy', 2, []), E4); assert.equal(made.length, 3); engine.dispose();
  // If one of the two is done first, the one that comes isn't needed. Nor are more than one sent for.
  const it = crew(silent, replies(), silent), {engine: other} = it, there = other.ready(); await aboard(it.made[0]); await there; await aboard(it.made[1]); const first = other.hint([]); other.cancel(); const second = other.hint([]); other.cancel(); await Promise.all([assert.rejects(first, Cancelled), assert.rejects(second, Cancelled)]);
  const one = other.chooseMove(START, 'boy', 1, []), two = other.chooseMove(START, 'boy', 2, []); assert.equal(it.made.length, 3); await assert.rejects(one, Cancelled); it.made[1].say({id: it.made[1].heard[0].id, error: 'late'}); assert.deepEqual(await two, E4); it.made[0].say({id: it.made[0].heard[0].id, error: 'late'}); await aboard(it.made[2]); assert.deepEqual(it.made.map(({ended}) => ended), [false, false, true]); other.dispose();
});

test('one that never answers is given up', async t => {
  t.mock.timers.enable({apis: ['setInterval']}); const pass = async (seconds: number) => { for (let i = 0; i < seconds; i++) { t.mock.timers.tick(1000); await settled(); } };
  const {made, engine} = crew(silent, silent, replies()), ready = engine.ready(); await aboard(made[0]); await ready; await aboard(made[1]); let why: unknown = null; engine.hint([]).catch((error: unknown) => { why = error; });
  await pass(PATIENCE - 1); assert.equal(made[0].ended, false); await pass(1); assert.equal(made[0].ended, true); assert.equal(made[1].heard.length, 1, 'the other is asked'); await pass(PATIENCE - 1); assert.equal(why, null); await pass(1); assert.match(String(why), /never answered/); assert.ok(made[1].ended);
  assert.deepEqual(await engine.chooseMove(START, 'boy', 1, []), E4); await pass(PATIENCE * 2); assert.equal(made[2].ended, false, 'nobody is hurried who has nothing to do'); engine.dispose();
  // Nor does one that was forgotten hold up the next question for ever.
  const both = crew(silent, silent, replies()); for (let i = 0; i < 2; i++) { const asked = both.engine.threat([]); both.engine.cancel(); await assert.rejects(asked, Cancelled); } const waits = both.engine.chooseMove(START, 'boy', 1, []); await pass(PATIENCE); assert.deepEqual(await waits, E4); both.engine.dispose();
});

test('no question waits longer than two of them may take, whatever it waited for', async t => {
  t.mock.timers.enable({apis: ['setInterval']}); const pass = async (seconds: number) => { for (let i = 0; i < seconds; i++) { t.mock.timers.tick(1000); await settled(); } };
  // One is busy with what nobody wants, and the other is on its way for ever.
  const {made, engine} = crew(), ready = engine.ready(); await aboard(made[0]); await ready; const first = engine.hint([]); engine.cancel(); await assert.rejects(first, Cancelled);
  let why: unknown = null; engine.threat([]).catch((error: unknown) => { why = error; }); await pass(PATIENCE * 2 - 1); assert.equal(why, null); await pass(1); assert.match(String(why), /never answered/);
  // The next has all of the time for itself.
  let next: unknown = null; engine.threat([]).catch((error: unknown) => { next = error; }); await pass(PATIENCE); assert.equal(next, null); engine.dispose(); await settled(); assert.match(String(next), /withdrawn/);
});

test('cancel rejects with Cancelled, and a late message is ignored', async () => {
  const {made, engine} = crew(silent, silent); engine.cancel();
  const first = engine.chooseMove(START, 'captain', 1, []); engine.cancel(); await assert.rejects(first, Cancelled);
  const second = engine.chooseMove(START, 'captain', 1, []); assert.equal(made[1].heard.length, 1, 'the other is asked at once'); made[0].say({id: made[0].heard[0].id, move: D4}); made[1].say({id: made[0].heard[0].id, move: D4}); made[1].say('nonsense');
  made[1].say({id: made[1].heard[0].id, move: E4}); assert.deepEqual(await second, E4); made[1].say({id: made[1].heard[0].id, move: D4}); made[0].die(); assert.equal(made[1].ended, false); engine.dispose();
});

test('there is one question at a time', async () => {
  const {made, engine} = crew(silent, replies()), first = engine.chooseMove(START, 'boy', 1, []), second = engine.chooseMove(START, 'boy', 2, []);
  await assert.rejects(first, Cancelled); assert.deepEqual(await second, E4); assert.equal(made.length, 2);
  assert.deepEqual(await engine.chooseMove(START, 'boy', 3, []), E4); assert.equal(made.length, 2, 'a worker that is doing well is kept'); engine.dispose();
});

test('a question the engine refuses is refused at once, and an answer that makes no sense is not passed on', async () => {
  const refuses = crew((q, w) => w.say({id: q.id, error: 'the game is over'})); await assert.rejects(refuses.engine.chooseMove(START, 'boy', 1, []), /the game is over/); assert.equal(refuses.made.filter(({heard}) => heard.length).length, 1);
  const muddled = crew((q, w) => w.say({id: q.id, move: {from: 'e2'}}), (q, w) => w.say({id: q.id, lines: [{}]})); await assert.rejects(muddled.engine.chooseMove(START, 'boy', 1, []), /answer/); assert.equal(muddled.made.filter(({heard}) => heard.length).length, 2);
});

test('nothing is left running', async () => {
  const {made, engine} = crew(silent), asked = engine.lines(START, {nodes: 10}); engine.dispose(); await assert.rejects(asked, Cancelled); assert.ok(made.every(({ended}) => ended)); const {length} = made;
  await assert.rejects(engine.lines(START, {nodes: 10}), Cancelled); assert.equal(made.length, length);
});

test('the worker answers both questions, from the shared rules', () => {
  const move = answer({id: 4, ask: 'move', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', opponent: 'captain', seed: 3, history: []}); assert.ok('move' in move); assert.equal(moveText(move.move), 'a1a8'); assert.equal(move.id, 4);
  const lines = answer({id: 5, ask: 'lines', fen: START, limits: {nodes: 300, lines: 3}}); assert.ok('lines' in lines); assert.equal(lines.lines.length, 3);
  assert.deepEqual(answer({id: 6, ask: 'move', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', opponent: 'boy', seed: 3, history: []}), {id: 6, error: 'the game is over'});
});

test('a search that fails for the swallow is told as one, and the opponent\'s goes on', () => {
  for (const question of [{ask: 'hint', moves: []}, {ask: 'threat', moves: []}, {ask: 'warn', moves: [], move: E4}, {ask: 'lines', fen: START, limits: {nodes: 10}}] as const) assert.deepEqual(answer({id: 3, ...question}, true), {id: 3, error: 'Asked to fail.'});
  assert.ok('move' in answer({id: 3, ask: 'move', fen: START, opponent: 'boy', seed: 1, history: []}, true));
});

test('a reply waits as someone thinking would, less when there is little to think about', () => {
  const start = Board.fromFen(START), all = [0, .25, .5, .75, .999].map(lot => pauseFor(start, null, D4, lot));
  assert.ok(all.every(ms => ms >= 1000 && ms <= 4000)); assert.ok(all[4] - all[0] > 600, 'and not always as long');
  // Taking straight back, and having only one move.
  const back = Board.fromFen('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2'), forced = Board.fromFen('7k/8/8/8/8/8/8/K5R1 b - - 0 1'), took = parseMove('e4d5');
  for (const lot of [0, .999]) for (const quick of [pauseFor(back, took, parseMove('d8d5'), lot), pauseFor(forced, null, parseMove('h8h7'), lot)]) assert.ok(quick >= 1000 && quick < 1500, String(quick));
  assert.ok(pauseFor(back, took, parseMove('g8f6'), .999) > 2000); assert.ok(pauseFor(start, took, D4, .999) > 2000, 'going to the same square takes nothing if nothing is there');
});

const game = (moves: string) => moves.split(' ').map(parseMove);
test('the worker thinks of a hint and of a threat, and knows how the game got there', () => {
  // Without the moves, taking back can't be told from taking for nothing.
  const hint = answer({id: 7, ask: 'hint', moves: game('e2e4 d7d5 a2a3 d5e4')}); assert.ok('hint' in hint, JSON.stringify(hint)); assert.equal(hint.id, 7);
  assert.doesNotMatch(hint.hint.nudge + hint.hint.move.reason, /for free/);
  const back = answer({id: 8, ask: 'hint', moves: game('e2e4 e7e5 g1f3 b8c6 b1c3 f8b4 a2a3 b4c3')}); assert.ok('hint' in back); assert.equal(back.hint.move.reason, 'They have just taken your knight on c3, and this takes back.');
  assert.equal(back.hint.nudge, 'They have just taken your knight. Is there something you can take in return?');
  const threat = answer({id: 9, ask: 'threat', moves: game('e2e4 e7e5 d1h5 g8f6')}); assert.deepEqual(threat, {id: 9, threat: {text: 'Their knight on f6 could take your queen on h5.', squares: [square('f6'), square('h5')]}});
  const checked = answer({id: 10, ask: 'threat', moves: game('e2e4 e7e5 f2f4 d8h4')}); assert.ok('threat' in checked); assert.match(checked.threat.text, /^Your king is attacked by their queen on h4\./);
  assert.deepEqual(answer({id: 11, ask: 'hint', moves: game('f2f3 e7e5 g2g4 d8h4')}), {id: 11, error: 'nothing to suggest'});
});

test('a hint or a threat that makes no sense is not passed on', async () => {
  const hint = {nudge: 'Look.', look: {square: 12, reach: [20, 28], text: 'Look at your pawn on e2.'}, move: {move: E4, reason: 'It is a pawn.', caution: null, next: [], attacks: [{from: 28, on: 35}]}}, threat = {text: 'Nothing.', squares: []};
  const says = (data: object) => (q: Record<string, unknown>, w: FakeWorker) => w.say({id: q.id, ...data});
  const {engine, made} = crew((q, w) => says(q.ask === 'hint' ? {hint} : {threat})(q, w)); assert.deepEqual(await engine.hint([D4]), hint); assert.deepEqual(await engine.threat([D4]), threat); assert.deepEqual(made[0].heard.map(({ask, moves}) => [ask, moves]), [['hint', [D4]], ['threat', [D4]]]);
  for (const wrong of [{...hint, nudge: 3}, {...hint, look: {...hint.look, square: 64}}, {...hint, look: {...hint.look, reach: ['e4']}}, {...hint, move: {...hint.move, move: 'e2e4'}}, {...hint, move: {...hint.move, caution: 1}}, {...hint, move: {...hint.move, next: [4]}}, {...hint, move: {...hint.move, attacks: undefined}}, {...hint, move: {...hint.move, attacks: [{from: 28, on: 64}]}}, {...hint, move: {...hint.move, attacks: Array(4).fill({from: 28, on: 35})}}, {nudge: 'Look.'}, null])
    await assert.rejects(crew(says({hint: wrong}), says({hint: wrong})).engine.hint([]), /made no sense/);
  for (const wrong of [{text: 'Boo.'}, {text: 'Boo.', squares: [-1]}, {squares: []}]) await assert.rejects(crew(says({threat: wrong}), says({threat: wrong})).engine.threat([]), /made no sense/);
});

test('the worker looks a finished game over, and only what makes sense is passed on', async () => {
  const moves = game('e2e4 e7e5 d1h5 b8c6 h5f7 e8f7 g1f3 g8f6'), ended = {moves, ending: {kind: 'resigned' as const, winner: 1 as const}}, before: Line[] = [], after: Line[] = [];
  for (const {board, history} of positionsOf(ended)) { const said = answer({id: 1, ask: 'lines', fen: board.fen(), limits: {nodes: 5000, history}}); assert.ok('lines' in said); (board.turn ? after : before).push(said.lines[0]); }
  // One move is weighed to a question, and the last tells what came of them all.
  const weighed: (TurningPoint | null)[] = [], ask = () => answer({id: 2, ask: 'look', game: ended, before, after, weighed: structuredClone(weighed)}); let said = ask(); while ('weighed' in said) { weighed.push(said.weighed); said = ask(); }
  assert.ok('look' in said, JSON.stringify(said)); const {look} = said, [point] = look.points; assert.deepEqual(look.points, weighed.filter(Boolean)); assert.deepEqual(look.points, turningPoints(ended, before, after)); assert.equal(look.points.length, 1); assert.equal(point.ply, 4); assert.equal(point.ledTo, 'Their king took your queen. You won a pawn and lost a queen.');
  const says = (data: object) => (q: Record<string, unknown>, w: FakeWorker) => w.say({id: q.id, ...data});
  const {engine, made} = crew(says({look})); assert.deepEqual(await engine.look(ended, before, after, weighed), look); assert.deepEqual(made[0].heard.map(({ask, weighed}) => [ask, weighed]), [['look', weighed]]);
  for (const one of [point, null]) assert.deepEqual(await crew(says({weighed: one})).engine.look(ended, before, after, []), {weighed: one});
  for (const wrong of [undefined, {}, {...point, ply: 3}, [point]]) await assert.rejects(crew(says({weighed: wrong}), says({weighed: wrong})).engine.look(ended, before, after, []), /made no sense/);
  // What to say when there is nothing to show comes only then.
  assert.equal(look.end, null); const short = {moves: game('e2e4 e7e5 g1f3 b8c6'), ending: ended.ending}, even = {score: 0, mate: null, moves: []}, none = answer({id: 3, ask: 'look', game: short, before: [even, even, even], after: [even, even], weighed: []});
  assert.ok('look' in none, JSON.stringify(none)); assert.deepEqual(none.look, {points: [], end: {title: 'I didn\'t see anything go badly wrong.', text: 'It didn\'t look lost to me when you resigned.'}}); assert.deepEqual(await crew(says({look: none.look})).engine.look(short, [], [], []), none.look);
  const {end} = look, one = (wrong: object) => ({points: [{...point, ...wrong}], end});
  for (const wrong of [null, {points: []}, {points: {}, end}, {points: Array(4).fill(point), end}, {points: [], end: {title: 'Nothing.'}}, {points: [], end}, {points: [point], end: {title: 'Nothing.', text: ''}}, one({ply: 3}), one({ply: -2}), one({ply: '4'}), one({played: 'h5f7'}), one({better: null}), one({kind: 'blunder'}), one({title: 4}), one({ledTo: undefined}), one({instead: null}), one({sure: 1}), one({at: 64}), one({squares: [-1]}), one({strikes: Array(4).fill({from: 28, on: 35})})])
    await assert.rejects(crew(says({look: wrong}), says({look: wrong})).engine.look(ended, before, after, []), /made no sense/, JSON.stringify(wrong));
});

test('the worker looks a move over', () => {
  const look = (moves: string, move: string) => { const said = answer({id: 1, ask: 'warn', moves: moves ? game(moves) : [], move: parseMove(move)}); assert.ok('warning' in said, JSON.stringify(said)); return said.warning; };
  const mate = look('f2f3 e7e5', 'g2g4'); assert.ok(mate?.kind === 'mate' && mate.in === 1); assert.equal(moveText(mate.reply), 'd8h4');
  assert.equal(look('', 'e2e4'), null); assert.equal(look('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6', 'h5f7'), null, 'the best there is');
});

test('a warning that makes no sense is not passed on, and none at all is an answer', async () => {
  const says = (data: object) => (q: Record<string, unknown>, w: FakeWorker) => w.say({id: q.id, ...data});
  const loses = {kind: 'loses', piece: 5, reply: E4, title: 'Look.', text: 'Look again.', at: 28, squares: [], strikes: [{from: 28, on: 35}]}, mate = {...loses, kind: 'mate', in: 2};
  for (const warning of [loses, mate, null]) { const {engine, made} = crew(says({warning})); assert.deepEqual(await engine.warn([D4], E4), warning); assert.deepEqual(made[0].heard.map(({ask, moves, move}) => [ask, moves, move]), [['warn', [D4], E4]]); }
  for (const warning of [undefined, {}, {...loses, kind: 'odd'}, {...loses, piece: 0}, {...loses, piece: 6}, {...mate, in: 0}, {...mate, in: 'two'}, {...loses, reply: 'e2e4'}, {...loses, text: 4}, {...loses, title: undefined}, {...loses, at: 64}, {...loses, squares: [-1]}, {...loses, strikes: Array(4).fill({from: 28, on: 35})}])
    await assert.rejects(crew(says({warning}), says({warning})).engine.warn([], E4), /made no sense/);
});
