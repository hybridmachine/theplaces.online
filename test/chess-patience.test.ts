import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PATIENCE} from '../public/space/chess/engine.ts';
import {answer, type Question} from '../public/space/chess/engine-worker.ts';
import {Board, type Move} from '../shared/chess/board.ts';
import {boardOf, resign} from '../shared/chess/game.ts';
import {LOOK, positionsOf, type TurningPoint} from '../shared/chess/look-back.ts';
import {OPPONENTS} from '../shared/chess/opponents.ts';
import type {Line} from '../shared/chess/search.ts';
import {played} from './chess-table.ts';

// Whoever thinks is given up after PATIENCE seconds, so no question may take a slow phone as long. What is counted here is the moves tried on a board,
// in searching and in proving, since that is the same on every machine: about 2.7 million a second on an M1, and a tenth of that on the phone.
const A_SECOND = 270_000;
const {advance} = Board.prototype; let tried = 0; Board.prototype.advance = function (...move) { tried++; return advance.apply(this, move); };
const asked = (question: Question) => { tried = 0; const said = answer({...question, id: 1}); return {said, seconds: tried / A_SECOND}; };

// The first has one of the longest look backs of 250 games: put as one question it took 26 s of the phone.
const GAMES = [
  'g2g4 b7b6 h2h3 d7d5 d2d4 e7e6 h3h4 c8a6 f1g2 g8f6 e2e3 f8d6 b1c3 e8g8 g4g5 f6e8 g1e2 c7c5 c1d2 e8c7 a2a3 c5d4 e2d4 f8e8 g2d5 e6d5 h1g1 b8d7 c3d5 c7d5 d2b4 d7c5 h4h5 d5e3 f2e3 e8e3 e1f2 d8e7 b4c5 d6c5 f2g2 e7g5 d1g4 g5g4 g2h1 e3h3',
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 d2d3 d7d6 c1g5 h7h6 g5h4 g7g5 h4g3 c8g4 c2c3 d8d7 b2b4 c5b6 a2a4 a7a6 b1d2 e8c8 a4a5 b6a7'
];

test('no question takes a slow phone more than half of the time it is given', () => {
  const worst = new Map<string, number>(), ask = (kind: string, question: Question) => { const {said, seconds} = asked(question); worst.set(kind, Math.max(worst.get(kind) ?? 0, seconds)); return said; };
  for (const moves of GAMES) {
    const end = played(moves), game = end.ending ? end : resign(end, 0), before: Line[] = [], after: Line[] = [], weighed: (TurningPoint | null)[] = [];
    for (const {board, history} of positionsOf(game)) { const said = ask('lines', {ask: 'lines', fen: board.fen(), limits: {nodes: LOOK.nodes, history}}); assert.ok('lines' in said); (board.turn ? after : before).push(said.lines[0]); }
    for (;;) { const said = ask('look', {ask: 'look', game, before, after, weighed}); if (!('weighed' in said)) { assert.ok('look' in said); break; } weighed.push(said.weighed); }
    for (let ply = 0; ply < game.moves.length; ply += 12) {
      const then: Move[] = game.moves.slice(0, ply), board = boardOf(game, ply); ask('hint', {ask: 'hint', moves: then}); ask('threat', {ask: 'threat', moves: then}); ask('warn', {ask: 'warn', moves: then, move: game.moves[ply]});
      for (const {id} of OPPONENTS) ask('move', {ask: 'move', fen: board.fen(), opponent: id, seed: ply, history: []});
    }
  }
  // Every kind the worker knows, read from where it says what a question is, so that a new one can't go unmeasured.
  const type = /export type Question = (.*?);\n(?=\/\*\*|export)/s.exec(readFileSync(new URL('../public/space/chess/engine-worker.ts', import.meta.url), 'utf8'))?.[1] ?? '';
  assert.deepEqual([...worst.keys()].sort(), [...type.matchAll(/\{ask: '(\w+)'/g)].map(([, kind]) => kind).sort());
  for (const [kind, seconds] of worst) assert.ok(seconds < PATIENCE / 2, `${kind}: ${seconds.toFixed(1)} s`);
});
