import {Board, START, LIGHT, DARK, PAWN, KNIGHT, BISHOP, QUEEN, KING, moveText} from './board.ts';
import type {Kind, Move, Side, Square} from './board.ts';

export type Ending = {kind: 'checkmate' | 'resigned' | 'time'; winner: Side}
  | {kind: 'stalemate' | 'repetition' | 'fifty' | 'material' | 'time-draw'; winner: null};
/** A game from `START`. It never changes: each function here returns a new one. */
export interface Game {readonly moves: readonly Move[]; readonly ending: Ending | null}

export const newGame = (): Game => ({moves: [], ending: null});

/** The position after `ply` half-moves, all of them by default. The board is the caller's. */
export const boardOf = (game: Game, ply = game.moves.length): Board => {
  const board = Board.fromFen(START);
  for (const move of game.moves.slice(0, ply)) board.make(move);
  return board;
};

const otherSide = (side: Side): Side => side ? LIGHT : DARK;

/** The kind of piece the legal move takes, en passant included. The board is the one before the move. */
export const taken = (board: Board, {from, to}: Move): Kind | null => {
  const held = board.at(to);
  if (held) return held.kind;
  return board.at(from)?.kind === PAWN && (from & 7) !== (to & 7) ? PAWN : null;
};

/** The square of the piece the move takes, or -1. En passant takes one that isn't where the pawn lands. */
export const victimOf = (board: Board, move: Move): Square =>
  !taken(board, move) ? -1 : board.at(move.to) ? move.to : move.to + (board.turn ? 8 : -8);

/** Whether the piece on `by` attacks the square. */
export const attacks = (board: Board, by: Square, on: Square) => {
  const piece = board.at(by);
  return piece !== null && board.attackers(on, piece.side).includes(by);
};

/** Whether any run of legal moves could leave `side` giving checkmate with the pieces on the board. */
export const canEverWin = (board: Board, side: Side): boolean => {
  const own: Kind[] = [], theirs: Kind[] = [], ownColours = new Set<number>(), theirColours = new Set<number>();
  for (let at = 0; at < 64; at++) {
    const piece = board.at(at);
    if (!piece || piece.kind === KING) continue;
    (piece.side === side ? own : theirs).push(piece.kind);
    if (piece.kind === BISHOP) (piece.side === side ? ownColours : theirColours).add(((at & 7) + (at >> 3)) & 1);
  }
  if (!own.length) return false;
  if (own.length === 1 && own[0] === KNIGHT && theirs.every(kind => kind === QUEEN)) return false;
  // Bishops of one colour can't attack the squares straight beside the king. Two of those lie next to each square by which a check can come, and the
  // other king can't reach both. So one has to be blocked, and a rook or queen that blocks it can also take or stop whatever gives the check.
  if (own.some(kind => kind !== BISHOP) || ownColours.size > 1) return true;
  return theirs.some(kind => kind === PAWN || kind === KNIGHT) || [...theirColours].some(colour => !ownColours.has(colour));
};

// `times` is how often the position has now stood. Mate comes first: it beats both counting draws.
const endingOf = (board: Board, times: number): Ending | null => {
  if (!board.moves().length) {
    return board.inCheck() ? {kind: 'checkmate', winner: otherSide(board.turn)} : {kind: 'stalemate', winner: null};
  }
  if (!canEverWin(board, LIGHT) && !canEverWin(board, DARK)) return {kind: 'material', winner: null};
  if (board.halfmoves >= 100) return {kind: 'fifty', winner: null};
  return times >= 3 ? {kind: 'repetition', winner: null} : null;
};

const unfinished = (game: Game) => {
  if (game.ending) throw new RangeError('the game is over');
};

const legal = (board: Board, move: Move): Move => {
  const found = board.moves().find(way => way.from === move.from && way.to === move.to && way.promotion === move.promotion);
  if (!found) throw new RangeError(`not a legal move: ${moveText(move)}`);
  return found;
};

/** @throws RangeError when the move is not legal or the game is over. */
export const play = (game: Game, move: Move): Game => {
  unfinished(game);
  const board = Board.fromFen(START), stood = [board.hash];
  for (const made of game.moves) {
    board.make(made);
    stood.push(board.hash);
  }
  const found = legal(board, move);
  board.make(found);
  const times = 1 + stood.filter(hash => hash === board.hash).length;
  return {moves: [...game.moves, found], ending: endingOf(board, times)};
};

/**
 * A whole game at once, as `play` would make it move by move. It goes through the game a single time, where `play` starts over for each.
 * @throws RangeError at the first move that is not legal or that follows the end.
 */
export const playAll = (moves: readonly Move[]): Game => {
  const board = Board.fromFen(START), stood = [board.hash], made: Move[] = [];
  let ending: Ending | null = null;
  for (const move of moves) {
    unfinished({moves: made, ending});
    const found = legal(board, move);
    board.make(found);
    stood.push(board.hash);
    made.push(found);
    ending = endingOf(board, stood.filter(hash => hash === board.hash).length);
  }
  return {moves: made, ending};
};

/** False before any move, and once the game was resigned or a clock ran out. */
export const canTakeBack = ({moves, ending}: Game) =>
  moves.length > 0 && ending?.kind !== 'resigned' && ending?.kind !== 'time' && ending?.kind !== 'time-draw';

/**
 * The game as it stood at the latest earlier position with light to move, reopened if it had ended.
 * @throws RangeError when `canTakeBack` is false.
 */
export const takeBack = (game: Game): Game => {
  if (!canTakeBack(game)) throw new RangeError('nothing to take back');
  const last = game.moves.length - 1;
  return {moves: game.moves.slice(0, last - last % 2), ending: null};
};

/** @throws RangeError when the game is over. */
export const resign = (game: Game, side: Side): Game => {
  unfinished(game);
  return {moves: game.moves, ending: {kind: 'resigned', winner: otherSide(side)}};
};

/**
 * `side` has run out of time: a loss, or a draw when the other side could never give mate.
 * @throws RangeError when the game is over.
 */
export const runOut = (game: Game, side: Side): Game => {
  unfinished(game);
  const other = otherSide(side);
  const ending: Ending = canEverWin(boardOf(game), other) ? {kind: 'time', winner: other} : {kind: 'time-draw', winner: null};
  return {moves: game.moves, ending};
};

/** The pieces `side` has had taken, in the order it lost them. A promoted pawn counts as what it became. */
export const lost = (game: Game, side: Side): Kind[] => {
  const board = Board.fromFen(START), gone: Kind[] = [];
  for (const move of game.moves) {
    const kind = board.turn === side ? null : taken(board, move);
    if (kind) gone.push(kind);
    board.make(move);
  }
  return gone;
};

export type Why = 'not-yours' | 'blocked' | 'not-how-it-moves' | 'in-check' | 'exposes-king'
  | 'castle-moved' | 'castle-blocked' | 'castle-in-check' | 'castle-through-check';

const HOMES = [4, 60];

const whyNotCastle = (board: Board, king: Square, to: Square): Why => {
  const side = board.turn, enemy = otherSide(side), short = to > king;
  if (!board.castling.includes('KQkq'[side * 2 + (short ? 0 : 1)])) return 'castle-moved';
  const step = short ? 1 : -1, rook = short ? king + 3 : king - 4;
  for (let at = king + step; at !== rook; at += step) if (board.at(at)) return 'castle-blocked';
  if (board.inCheck()) return 'castle-in-check';
  // With the path clear and the passed square safe, only the landing square is left.
  return board.attackers(king + step, enemy).length ? 'castle-through-check' : 'exposes-king';
};

// Whether the piece on `from` moves like that, whatever it does to its king: null when it does.
const shapeFault = (board: Board, from: Square, to: Square, kind: Kind): 'blocked' | 'not-how-it-moves' | null => {
  const files = (to & 7) - (from & 7), ranks = (to >> 3) - (from >> 3);
  const across = Math.abs(files), along = Math.abs(ranks), held = board.at(to);
  const own = held?.side === board.turn;
  if (!across && !along) return 'not-how-it-moves';
  if (kind === PAWN) {
    const forward = board.turn ? -1 : 1;
    if (across === 1 && ranks === forward) {
      if (own) return 'blocked';
      return held || to === board.enPassant ? null : 'not-how-it-moves';
    }
    const double = ranks === 2 * forward && from >> 3 === (board.turn ? 6 : 1);
    if (across || (ranks !== forward && !double)) return 'not-how-it-moves';
    return held || (double && board.at(from + 8 * forward)) ? 'blocked' : null;
  }
  const straight = !across || !along, diagonal = across === along;
  const fits = kind === KNIGHT ? across * along === 2
    : kind === KING ? across <= 1 && along <= 1
    : kind === BISHOP ? diagonal
    : kind === QUEEN ? straight || diagonal
    : straight;
  if (!fits) return 'not-how-it-moves';
  if (kind !== KNIGHT) {
    const step = Math.sign(files) + 8 * Math.sign(ranks);
    for (let at = from + step; at !== to; at += step) if (board.at(at)) return 'blocked';
  }
  return own ? 'blocked' : null;
};

/** Why the side to move may not move from `from` to `to`, or null when it may. */
export const whyNot = (board: Board, from: Square, to: Square): Why | null => {
  const piece = board.at(from);
  if (piece?.side !== board.turn) return 'not-yours';
  if (board.moves().some(move => move.from === from && move.to === to)) return null;
  if (piece.kind === KING && from === HOMES[board.turn] && Math.abs(to - from) === 2) return whyNotCastle(board, from, to);
  return shapeFault(board, from, to, piece.kind) ?? (board.inCheck() ? 'in-check' : 'exposes-king');
};
