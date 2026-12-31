import {LIGHT, DARK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, nameOf} from './board.ts';
import type {Board, Kind, Move, Side, Square} from './board.ts';
import {boardOf, canEverWin, taken} from './game.ts';
import type {Game} from './game.ts';

export const PIECE_NAMES: Record<Kind, string> =
  {[PAWN]: 'pawn', [KNIGHT]: 'knight', [BISHOP]: 'bishop', [ROOK]: 'rook', [QUEEN]: 'queen', [KING]: 'king'};
const LETTERS: Record<Kind, string> = {[PAWN]: '', [KNIGHT]: 'N', [BISHOP]: 'B', [ROOK]: 'R', [QUEEN]: 'Q', [KING]: 'K'};
const SIDES = ['light', 'dark'] as const;
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

// What a legal move needs saying about it; `board` is the position before it and is left alone.
const read = (board: Board, move: Move) => {
  const {from, to} = move, piece = board.at(from);
  if (!piece) throw new RangeError(`no piece on ${nameOf(from)}`);
  const after = board.clone();
  after.make(move);
  return {
    kind: piece.kind,
    castle: piece.kind === KING && Math.abs(to - from) === 2 ? (to > from ? 'king' : 'queen') : null,
    takes: taken(board, move) !== null,
    // Others of the same kind that could also go there.
    rivals: board.moves()
      .filter(other => other.to === to && other.from !== from && board.at(other.from)?.kind === piece.kind)
      .map(other => other.from),
    check: after.inCheck(),
    mate: after.inCheck() && !after.moves().length
  };
};

/** Standard algebraic notation for a legal move, from the position before it. */
export const inNotation = (board: Board, move: Move): string => {
  const {kind, castle, takes, rivals, check, mate} = read(board, move), suffix = mate ? '#' : check ? '+' : '';
  if (castle) return (castle === 'king' ? 'O-O' : 'O-O-O') + suffix;
  const [file, rank] = nameOf(move.from);
  // Name the file if that settles it, else the rank, else both.
  const which = kind === PAWN ? (takes ? file : '')
    : !rivals.length ? ''
    : rivals.every(other => (other & 7) !== (move.from & 7)) ? file
    : rivals.every(other => other >> 3 !== move.from >> 3) ? rank
    : file + rank;
  const promoted = move.promotion ? `=${LETTERS[move.promotion]}` : '';
  return `${LETTERS[kind]}${which}${takes ? 'x' : ''}${nameOf(move.to)}${promoted}${suffix}`;
};

/** The same move for someone who does not read notation, and for screen readers. */
export const inWords = (board: Board, move: Move): string => {
  const {kind, castle, takes, rivals, check, mate} = read(board, move), suffix = mate ? ', checkmate' : check ? ', check' : '';
  if (castle) return `Castles, ${castle} side${suffix}`;
  const from = rivals.length ? ` from ${nameOf(move.from)}` : '';
  const promoted = move.promotion ? `, becomes a ${PIECE_NAMES[move.promotion]}` : '';
  return `${capital(PIECE_NAMES[kind])}${from} ${takes ? 'takes' : 'to'} ${nameOf(move.to)}${promoted}${suffix}`;
};

/** What somebody does by it, as a sentence: "They take on d5 with a pawn." A piece that is one of several is "a", or "the" with its square if two could go there. */
export const asDone = (board: Board, move: Move, who: 'You' | 'They'): string => {
  const {kind, castle, takes, rivals, check, mate} = read(board, move), end = mate ? ', giving checkmate.' : check ? ', giving check.' : '.';
  if (castle) return `${who} castle on the ${castle}'s side${end}`;
  const alike = Array.from({length: 64}, (_, at) => board.at(at)).filter(piece => piece?.side === board.turn && piece.kind === kind).length;
  const piece = rivals.length ? `the ${PIECE_NAMES[kind]} from ${nameOf(move.from)}` : `${alike > 1 ? 'a' : who === 'You' ? 'your' : 'their'} ${PIECE_NAMES[kind]}`;
  const promoted = move.promotion ? `, where it becomes a ${PIECE_NAMES[move.promotion]}` : '';
  return takes ? `${who} take on ${nameOf(move.to)} with ${piece}${promoted}${end}` : `${who} move ${piece} to ${nameOf(move.to)}${promoted}${end}`;
};

export const describeSquare = (board: Board, square: Square): string => {
  const piece = board.at(square);
  return `${piece ? `${SIDES[piece.side]} ${PIECE_NAMES[piece.kind]}` : 'empty'}, ${nameOf(square)}`;
};

const loser = (winner: Side) => SIDES[winner ? 0 : 1];

/** @throws RangeError when the game has not ended. */
export const describeEnding = (game: Game): string => {
  const ending = game.ending;
  if (!ending) throw new RangeError('the game is not over');
  switch (ending.kind) {
    case 'checkmate':
      return `Checkmate: ${SIDES[ending.winner]} wins. The ${loser(ending.winner)} king is in check and has no way out.`;
    case 'resigned': return `${capital(loser(ending.winner))} resigned, so ${SIDES[ending.winner]} wins.`;
    case 'time': return `${capital(loser(ending.winner))} ran out of time, so ${SIDES[ending.winner]} wins.`;
    case 'stalemate': {
      const stuck = SIDES[boardOf(game).turn];
      return `Stalemate, so the game is a draw. It is ${stuck}'s turn and ${stuck} has no move to make, but the ${stuck} king is not in check.`;
    }
    case 'repetition': return 'The game is a draw: the same position has come up three times, with the same side to move.';
    case 'fifty': return 'The game is a draw: each side has made fifty moves with no piece taken and no pawn moved.';
    case 'material': return 'The game is a draw: neither side has enough pieces left to give checkmate.';
    case 'time-draw': {
      // Only the side that did not run out is unable to win, or `play` would have ended the game on the pieces.
      const late = canEverWin(boardOf(game), LIGHT) ? LIGHT : DARK;
      return `${capital(SIDES[late])} ran out of time, but ${SIDES[late ? LIGHT : DARK]} could never have given checkmate with its pieces, so the game is a draw.`;
    }
  }
};
