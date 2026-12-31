import {BISHOP, KING, KNIGHT, PAWN, ROOK} from './board.ts';
import type {Board, Kind, Move, Side, Square} from './board.ts';
import type {Fact} from './facts.ts';
import {attacks, victimOf} from './game.ts';

/** What a quiet move is good for. None of it wins anything, so whoever asks has first to know that the move costs nothing. */

const CROWDED = 8;                           // pieces, other than pawns and kings, below which the middle of the board is no aim
const FEW = 4;                               // and the most with which a king is wanted in the middle
const NEARING = 4;                           // and the most steps a pawn may still have to go to be worth it

const HOMES: Partial<Record<Kind, readonly number[]>> = {[KNIGHT]: [1, 6], [BISHOP]: [2, 5]};
/** Whether a knight or bishop of `side` would be where it started. */
export const isHome = (at: Square, kind: Kind, side: Side) => HOMES[kind]?.includes(side ? at - 56 : at) ?? false;

/** How many squares the piece could go to, whatever that did to its king. */
export const reachOf = (board: Board, at: Square) => {
  const side = board.at(at)?.side;
  let count = 0;
  for (let to = 0; to < 64; to++) if (board.at(to)?.side !== side && attacks(board, at, to)) count++;
  return count;
};

// Whether no enemy pawn is ahead of the pawn, on its file or one beside it, or could take it in passing.
const isPassed = (board: Board, at: Square, side: Side) => {
  for (let square = 0; square < 64; square++) {
    const piece = board.at(square), ahead = side ? square >> 3 < at >> 3 : square >> 3 > at >> 3;
    if (piece?.kind === PAWN && piece.side !== side && ahead && Math.abs((square & 7) - (at & 7)) < 2) return false;
  }
  return board.enPassant === null || !board.moves().some(move => victimOf(board, move) === at);
};

// How many king's steps a square is from the four in the middle.
const fromMiddle = (at: Square) => Math.max(Math.abs((at & 7) - 3.5), Math.abs((at >> 3) - 3.5)) - .5;

// Whether the side has nothing but its king.
const isAlone = ({standing}: Board, side: Side) =>
  standing[side * 16] === standing[side * 16 + 12] && standing[side * 16 + 1] === standing[side * 16 + 13];

/** Whether `side` has no pawn on the file. */
export const isClear = (board: Board, file: number, side: Side) => {
  for (let at = file; at < 64; at += 8) if (board.at(at)?.kind === PAWN && board.at(at)?.side === side) return false;
  return true;
};

/** The aims of the move, most important first. `kind` is what moves, and `now` what it has become. */
export const aimsAt = (before: Board, after: Board, {from, to}: Move, kind: Kind, now: Kind): Fact[] => {
  const facts: Fact[] = [], me = before.turn;
  const men = Array.from(after.codes).filter(code => code & 7 && (code & 7) !== PAWN && (code & 7) !== KING).length;
  if (now === PAWN && isPassed(after, to, me) && (me ? to >> 3 : 7 - (to >> 3)) <= NEARING) facts.push({kind: 'passed-pawn', square: to});
  if (isHome(from, kind, me) && reachOf(after, to) > reachOf(before, from)) facts.push({kind: 'develops', piece: kind, from});
  if (now === PAWN && [27, 28, 35, 36].includes(to) && men >= CROWDED) facts.push({kind: 'centre', square: to});
  if (kind === ROOK && isClear(after, to & 7, me) && !isClear(before, from & 7, me)) facts.push({kind: 'open-file', file: to & 7});
  if (kind === PAWN) {
    for (let at = 0; at < 64; at++) {
      const own = after.at(at);
      if (own?.side !== me || own.kind !== BISHOP || !isHome(at, BISHOP, me)) continue;
      if (!reachOf(before, at) && reachOf(after, at)) facts.push({kind: 'frees', piece: BISHOP, on: at});
    }
  }
  if (kind === KING && men <= FEW && !isAlone(after, me) && fromMiddle(to) < fromMiddle(from)) facts.push({kind: 'king-walks', to});
  return facts;
};
