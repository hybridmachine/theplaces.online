import test from 'node:test';
import assert from 'node:assert/strict';
import {isRecord} from '../shared/guards.ts';
import {Board, START, moveText, parseMove} from '../shared/chess/board.ts';
import {Cancelled, createEngine, pauseFor, type EngineWorker} from '../public/space/chess/engine.ts';
import {answer} from '../public/space/chess/engine-worker.ts';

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

test('the engine recovers once', async () => {
  const {made, engine} = crew(dies, replies()); assert.equal(made.length, 0, 'nothing is started before it is needed');
  assert.deepEqual(await engine.chooseMove(START, 'cook', 7, ['a']), E4); assert.equal(made.length, 2); assert.ok(made[0].ended);
  assert.deepEqual({...made[1].heard[0], id: 0}, {...made[0].heard[0], id: 0}, 'the same question again');
  const twice = crew(dies, dies, replies()); await assert.rejects(twice.engine.chooseMove(START, 'cook', 7, []), (error: unknown) => error instanceof Error && !(error instanceof Cancelled)); assert.equal(twice.made.length, 2);
  assert.deepEqual(await twice.engine.chooseMove(START, 'cook', 7, []), E4, 'and it can be asked again');
});

test('a worker that cannot even start counts as dead', async () => {
  let tries = 0; const engine = createEngine(() => { tries++; throw new Error('no workers here'); });
  await assert.rejects(engine.lines(START, {nodes: 1}), /no workers here/); assert.equal(tries, 2);
});

test('cancel rejects with Cancelled, and a late message is ignored', async () => {
  const {made, engine} = crew(silent, silent); engine.cancel();
  const first = engine.chooseMove(START, 'captain', 1, []); engine.cancel(); await assert.rejects(first, Cancelled); assert.ok(made[0].ended, 'it stops working');
  const second = engine.chooseMove(START, 'captain', 1, []); made[0].say({id: made[0].heard[0].id, move: D4}); made[1].say({id: made[0].heard[0].id, move: D4}); made[1].say('nonsense');
  made[1].say({id: made[1].heard[0].id, move: E4}); assert.deepEqual(await second, E4); made[1].say({id: made[1].heard[0].id, move: D4}); made[0].die(); assert.equal(made.length, 2);
});

test('there is one question at a time', async () => {
  const {made, engine} = crew(silent, replies()), first = engine.chooseMove(START, 'boy', 1, []), second = engine.chooseMove(START, 'boy', 2, []);
  await assert.rejects(first, Cancelled); assert.deepEqual(await second, E4); assert.equal(made.length, 2);
  assert.deepEqual(await engine.chooseMove(START, 'boy', 3, []), E4); assert.equal(made.length, 2, 'a worker that is doing well is kept');
});

test('a question the engine refuses is refused at once, and an answer that makes no sense is not passed on', async () => {
  const refuses = crew((q, w) => w.say({id: q.id, error: 'the game is over'})); await assert.rejects(refuses.engine.chooseMove(START, 'boy', 1, []), /the game is over/); assert.equal(refuses.made.length, 1);
  const muddled = crew((q, w) => w.say({id: q.id, move: {from: 'e2'}}), (q, w) => w.say({id: q.id, lines: [{}]})); await assert.rejects(muddled.engine.chooseMove(START, 'boy', 1, []), /answer/); assert.equal(muddled.made.length, 2);
});

test('nothing is left running', async () => {
  const {made, engine} = crew(silent), asked = engine.lines(START, {nodes: 10}); engine.dispose(); await assert.rejects(asked, Cancelled); assert.ok(made[0].ended);
  await assert.rejects(engine.lines(START, {nodes: 10}), Cancelled); assert.equal(made.length, 1);
});

test('the worker answers both questions, from the shared rules', () => {
  const move = answer({id: 4, ask: 'move', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', opponent: 'captain', seed: 3, history: []}); assert.ok('move' in move); assert.equal(moveText(move.move), 'a1a8'); assert.equal(move.id, 4);
  const lines = answer({id: 5, ask: 'lines', fen: START, limits: {nodes: 300, lines: 3}}); assert.ok('lines' in lines); assert.equal(lines.lines.length, 3);
  assert.deepEqual(answer({id: 6, ask: 'move', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', opponent: 'boy', seed: 3, history: []}), {id: 6, error: 'the game is over'});
});

test('a reply waits as someone thinking would, less when there is little to think about', () => {
  const start = Board.fromFen(START), all = [0, .25, .5, .75, .999].map(lot => pauseFor(start, null, D4, lot));
  assert.ok(all.every(ms => ms >= 1000 && ms <= 4000)); assert.ok(all[4] - all[0] > 600, 'and not always as long');
  // Taking straight back, and having only one move.
  const back = Board.fromFen('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2'), forced = Board.fromFen('7k/8/8/8/8/8/8/K5R1 b - - 0 1'), took = parseMove('e4d5');
  for (const lot of [0, .999]) for (const quick of [pauseFor(back, took, parseMove('d8d5'), lot), pauseFor(forced, null, parseMove('h8h7'), lot)]) assert.ok(quick >= 1000 && quick < 1500, String(quick));
  assert.ok(pauseFor(back, took, parseMove('g8f6'), .999) > 2000); assert.ok(pauseFor(start, took, D4, .999) > 2000, 'going to the same square takes nothing if nothing is there');
});
