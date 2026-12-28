import test from 'node:test';
import assert from 'node:assert/strict';
import {Board, moveText, parseMove, square, type Kind, type Move} from '../shared/chess/board.ts';
import {boardOf, lost, newGame, play, type Game} from '../shared/chess/game.ts';
import {centreOf, slotOf} from '../public/space/chess/camera.ts';
import {animate, piecesAt, renumbered, settle, type Moving, type Placed} from '../public/space/chess/motion.ts';

const after = (line: string): Game => line.split(' ').filter(Boolean).reduce((game, move) => play(game, parseMove(move)), newGame());
const losses = (game: Game): [Kind[], Kind[]] => [lost(game, 0), lost(game, 1)];
const byId = (pieces: readonly Placed[]) => [...pieces].sort((a, b) => a.id - b.id);
/** The board standing still, worked out here from nothing but the rules. */
const plain = (game: Game) => {
  const board = boardOf(game), pieces: object[] = [];
  for (let at = 0; at < 64; at++) { const piece = board.at(at); if (piece) pieces.push({...piece, id: at, at: centreOf(at), lift: 0, opacity: 1}); }
  for (const side of [0, 1] as const) lost(game, side).forEach((kind, i) => pieces.push({side, kind, id: 64 + side * 16 + i, at: slotOf(side, i), lift: 0, opacity: 1}));
  return pieces;
};
const GAMES: Record<string, [line: string, move: string, ms: number]> = {
  'a glide': ['', 'e2e4', 450], 'a leap': ['', 'g1f3', 600], 'a capture': ['e2e4 d7d5', 'e4d5', 700], 'a capture by a seahorse': ['b1c3 d7d5', 'c3d5', 700],
  'castling': ['e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'e1g1', 450], 'castling long, by dark': ['e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 g1f3 c8g4 f1e2 b8c6 e1g1', 'e8c8', 450],
  'en passant': ['e2e4 a7a6 e4e5 d7d5', 'e5d6', 700], 'promotion': ['a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6', 'b7a8n', 700], 'promotion without a capture': ['a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 a8a2 h2h3 b8c6', 'b7b8q', 700]
};
const sideCounts = (pieces: readonly Placed[]) => pieces.reduce((n, {side}) => { n[side]++; return n; }, [0, 0]);

test('pieces end where the board says', () => {
  for (const [name, [line, text, ms]] of Object.entries(GAMES)) for (const reduced of [false, true]) {
    const game = after(line), before = boardOf(game), move: Move = parseMove(text), next = play(game, move), board = boardOf(next);
    const fen = before.fen(), moving = animate(before, move, 1000, reduced); assert.equal(before.fen(), fen, 'the board is only read');
    if (reduced) assert.equal(moving.until, 1150, name); else assert.equal(moving.until, 1000 + ms, name);
    assert.deepEqual(byId(piecesAt(board, losses(next), moving, moving.until)), plain(next), `${name} at the end`);
    assert.deepEqual(piecesAt(board, losses(next), moving, moving.until + 5000), piecesAt(board, losses(next), null, 0), `${name} later`);
    // At the first instant everything is still where it was, a piece about to be taken included.
    const places = (pieces: readonly {side: number; kind: number; at: readonly number[]}[]) => pieces.map(p => `${p.side}${p.kind} ${p.at.map(v => v.toFixed(3))}`).sort();
    assert.deepEqual(places(piecesAt(board, losses(next), moving, 1000)), places(piecesAt(before, losses(game), null, 0)), `${name} at the start`);
    let last: readonly Placed[] = piecesAt(board, losses(next), moving, 990);
    for (let now = 990; now <= moving.until + 10; now += 5) {
      const pieces = piecesAt(board, losses(next), moving, now), where = `${name}${reduced ? ', reduced' : ''} at ${now - 1000}`;
      assert.equal(pieces.length, 32, where); assert.equal(new Set(pieces.map(p => p.id)).size, 32, `${where}: one twice`); assert.deepEqual(sideCounts(pieces), [16, 16], where);
      for (const p of pieces) {
        assert.ok(p.opacity >= 0 && p.opacity <= 1 && p.lift >= 0 && [...p.at, p.lift].every(Number.isFinite), where);
        const was = last.find(q => q.id === p.id); assert.ok(was);
        const gone = Math.hypot(p.at[0] - was.at[0], p.at[1] + p.lift - was.at[1] - was.lift, p.at[2] - was.at[2]);
        // Nothing jumps, unless it can't be seen.
        assert.ok(gone < .35 || reduced && p.opacity < .15 && was.opacity < .15, `${where}: ${p.id} jumps ${gone}`);
      }
      last = pieces;
    }
  }
});

test('a taken piece is clear of the square before the one that takes it arrives, and is laid in its slot from above', () => {
  for (const [name, [line, text]] of Object.entries(GAMES)) {
    const game = after(line), move = parseMove(text), next = play(game, move), board = boardOf(next), moving = animate(boardOf(game), move, 0, false);
    for (let now = 0; now <= moving.until; now += 5) {
      const pieces = piecesAt(board, losses(next), moving, now).filter(p => p.opacity > 0);
      for (const [i, a] of pieces.entries()) for (const b of pieces.slice(0, i)) {
        const apart = Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]), over = Math.abs(a.at[1] + a.lift - b.at[1] - b.lift);
        assert.ok(apart > .42 || over > .5, `${name} at ${now}: ${a.id} is in ${b.id}, ${apart.toFixed(2)} apart and ${over.toFixed(2)} over`);
      }
    }
  }
});

test('a piece let go by hand goes on from the hand', () => {
  const game = after('e2e4 d7d5'), move = parseMove('e4d5'), next = play(game, move), held = {at: [-.3, 0, -.8] as const, lift: .3};
  const moving = animate(boardOf(game), move, 0, false, held), pawn = (now: number) => piecesAt(boardOf(next), losses(next), moving, now).find(p => p.id === square('d5'));
  assert.deepEqual([pawn(0)?.at, pawn(0)?.lift], [[-.3, 0, -.8], .3]); assert.deepEqual(pawn(300)?.at, centreOf(square('d5')), 'it hasn\'t far to go');
  // One that may not stand there goes home, and the board is as it was.
  const board = boardOf(game), back: Moving = settle(square('e4'), held, 0, false), start = piecesAt(board, losses(game), back, 0).find(p => p.id === square('e4'));
  assert.deepEqual([start?.at, start?.lift], [[-.3, 0, -.8], .3]); assert.deepEqual(byId(piecesAt(board, losses(game), back, back.until)), plain(game));
});

test('any position can be drawn, whatever has been lost', () => {
  const board = Board.fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), fifteen: Kind[] = [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5];
  const pieces = piecesAt(board, [fifteen, fifteen], null, 0); assert.equal(pieces.length, 32); assert.equal(new Set(pieces.map(p => String(p.at))).size, 32); assert.equal(moveText(parseMove('e1e2')), 'e1e2');
});

test('every piece can be followed to its new number', () => {
  for (const [name, [line, text]] of Object.entries(GAMES)) {
    const game = after(line), before = boardOf(game), move = parseMove(text), next = play(game, move), side = before.turn ? 0 : 1, numbers = new Map(renumbered(before, move, lost(next, side).length - 1));
    const men = (of: Game) => piecesAt(boardOf(of), losses(of), null, 0).map(({id, side: whose, kind}) => ({id, side: whose, kind: move.promotion && id % 64 === move[of === game ? 'from' : 'to'] ? 0 : kind}));
    assert.deepEqual(men(game).map(man => ({...man, id: numbers.get(man.id) ?? man.id})).sort((a, b) => a.id - b.id), men(next).sort((a, b) => a.id - b.id), name);
  }
});
