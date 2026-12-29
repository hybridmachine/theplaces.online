import {DARK, KING, LIGHT, PAWN, nameOf} from './board.ts';
import type {Board, Kind, Move, Square} from './board.ts';
import {FARTHEST, PATIENCE, POINTS, factsOf, falls, greatestWin, lasts, leadOf, matesIn, once, takersOf, type Fact} from './facts.ts';
import {taken, victimOf} from './game.ts';
import {MOST_ATTACKS, type Attack} from './guide.ts';
import {PIECE_NAMES} from './notation.ts';
import {listed, named, sayFirst} from './reasons.ts';
import type {Line} from './search.ts';

/**
 * What the swallow says before a serious mistake counts, to somebody who asked for that. The searches only decide whether a move is worth a word.
 * What is said has been proved on the board, by the same measures as its reasons, and says no more than that. A loss that can't be proved is
 * passed over in silence.
 */
export type Warning = ({kind: 'mate'; in: number} | {kind: 'loses'; piece: Kind}) & {
  reply: Move; title: string; text: string;
  /** The square it is about, the others it speaks of, and what to draw for what the other side would do. All are as the board stands before the move. */
  at: Square; squares: Square[]; strikes: Attack[];
};

/**
 * How many positions each of the two searches may look at, how long the move waits, in ms, and two scores in hundredths of a pawn: the loss worth
 * a word, and what light must still have for anything to be. `loss` is low because the search makes less of a piece given for a pawn than there
 * is in it, and because `LEAST` has to be proved as well.
 */
export const WARN = {nodes: 25_000, loss: 100, lost: -700, wait: 1000};
// The least that has to be proved lost, in pawns: a knight for a pawn, or a rook for a knight.
const LEAST = 2;

const kindOn = (board: Board, at: Square): Kind => board.at(at)?.kind ?? PAWN;
const isCastling = (board: Board, {from, to}: Move) => kindOn(board, from) === KING && Math.abs(to - from) === 2;

/**
 * What `move` would let the other side do, or null if it is nothing serious, or nothing that can be proved. `before` is the best line there is,
 * and `after` the other side's best once `move` is made.
 */
export const warningFor = (board: Board, move: Move, before: Line, after: Line): Warning | null => {
  const made = board.clone(); made.make(move);
  const [first] = after.moves;
  // With one move to make, or nothing left to lose, a warning helps nobody.
  if (!first || board.moves().length < 2 || before.mate !== null && before.mate < 0 || before.score < WARN.lost) return null;
  const say = {board, made, move};

  const mates = matesIn(made), within = mates.length ? 1 : after.mate ?? 0;
  if (mates.length || within > 1 && within <= FARTHEST && once(made, first, () => falls(made, within - 1, {count: PATIENCE}))) {
    if (falls(board, within, {count: PATIENCE})) return null;
    const reply = mates.find(mate => mate.from === first.from && mate.to === first.to && mate.promotion === first.promotion) ?? mates[0] ?? first;
    return mateIn(say, reply, within);
  }

  // A win that is only missed is no loss, so a mate counts for no more than the pieces.
  const best = before.mate === null ? before.score : leadOf(board) * 100;
  if (after.mate !== null && after.mate < 0 || best + after.score < WARN.loss) return null;
  const prize = taken(board, move), won = (prize ? POINTS[prize] : 0) + (move.promotion ? POINTS[move.promotion] - 1 : 0);
  // Taking back as much as was taken is only the other half of a swap. If more goes than that, it goes elsewhere.
  const take = greatestWin(made, won + LEAST - 1, take => POINTS[taken(made, take) ?? KING] >= won + LEAST);
  if (take) return takes(say, take, won);
  return first.promotion || !lasts(made, first, won + LEAST) ? null : begins(say, first, factsOf(made, after), won);
};

interface Case {board: Board; made: Board; move: Move}
/** Before the move it is about, so what has yet to be done is named and nothing else. */
const titleFor = ({board, move}: Case) => {
  const prize = taken(board, move), mover = kindOn(board, move.from);
  return `Look again before you ${isCastling(board, move) ? 'castle' : prize ? `take that ${PIECE_NAMES[prize]}` : `move ${mover === KING ? 'your' : 'that'} ${PIECE_NAMES[mover]}`}.`;
};
const who = (made: Board, at: Square) => sayFirst(named(made, at, 'their'));
const crowned = ({promotion}: Move, words: string) => promotion ? `${words} a ${PIECE_NAMES[promotion]}` : '';

const mateIn = (say: Case, reply: Move, within: number): Warning => {
  const {made, move} = say, king = made.kingOf(made.turn ? LIGHT : DARK), to = nameOf(reply.to);
  return {
    kind: 'mate', in: within, reply, title: titleFor(say),
    text: within === 1 ? `${who(made, reply.from)} could then give checkmate on ${to}${crowned(reply, ', where it becomes')}.` : `${who(made, reply.from)} could then go to ${to}, and you couldn't stop checkmate.`,
    at: reply.to, squares: [king === move.to ? move.from : king], strikes: [{from: reply.from, on: reply.to}]
  };
};

// One capture wins that much: of the piece that has moved, or of another.
const takes = (say: Case, take: Move, won: number): Warning => {
  const {board, made, move} = say, at = victimOf(made, take), piece = kindOn(made, at), prize = taken(board, move), isMover = at === move.to;
  const guards = isMover && board.at(move.to) ? [...new Set(takersOf(made, at).map(({from}) => from))].sort((a, b) => a - b) : [];
  const names = guards.map(from => named(made, from, 'their').replace(/^their (?!king)/, 'the '));
  const how = guards.length ? `It's guarded by ${names.length > MOST_ATTACKS ? `${names.slice(0, MOST_ATTACKS).join(', ')} and others` : listed(names)}.`
    : `${who(made, take.from)} could then take ${isMover ? 'it' : named(made, at, 'your')}${crowned(take, ' and become')}.`;
  return {
    kind: 'loses', piece, reply: take, title: titleFor(say), text: `${how} ${outcome(say, take, piece, prize)}`,
    at, squares: [], strikes: (guards.length ? guards.slice(0, MOST_ATTACKS) : [take.from]).map(from => ({from, on: at}))
  };
};

// Where no one capture wins that much, but the likely reply leads to more.
const begins = ({board, made, move}: Case, reply: Move, facts: readonly Fact[], won: number): Warning | null => {
  // The piece that is about to move doesn't stand there yet.
  const mine = (at: Square) => at === move.to && kindOn(made, at) !== KING ? `that ${PIECE_NAMES[kindOn(made, at)]}` : named(made, at, 'your');
  const prey = victimOf(made, reply), does = `${who(made, reply.from)} could then ${prey >= 0 ? `take ${prey === move.to ? 'it' : mine(prey)}` : `go to ${nameOf(reply.to)}`}`;
  const shown = (piece: Kind, text: string, on: readonly Square[]): Warning => ({
    kind: 'loses', piece, reply, title: titleFor({board, made, move}), text, at: reply.to, squares: on.map(at => at === move.to ? move.from : at),
    strikes: [{from: reply.from, on: reply.to}, ...on.map(at => ({from: reply.to, on: at}))].slice(0, MOST_ATTACKS)
  });
  for (const fact of facts) {
    if (fact.kind === 'fork') return shown(kindOn(made, fact.targets.find(at => kindOn(made, at) !== KING) ?? fact.targets[0]), `${does} and attack ${listed(fact.targets.map(mine))} at once. You couldn't save everything.`, fact.targets);
    if (fact.kind === 'wins-soon' && prey < 0 && fact.piece !== PAWN) return shown(fact.piece, `${does}, and you couldn't save ${mine(fact.on)}.`, [fact.on]);
  }
  return prey >= 0 && prey !== move.to && !won && kindOn(made, prey) === PAWN ? shown(PAWN, `${does}. You'd lose more than a pawn.`, []) : null;
};

// What it comes to, in pieces, as far as that is certain.
const outcome = ({made}: Case, take: Move, piece: Kind, prize: Kind | null) => {
  const lost = `a ${PIECE_NAMES[piece]}`, win = prize ? `win a ${PIECE_NAMES[prize]} and ` : '';
  if (lasts(made, take, POINTS[piece])) return `You'd ${win}lose ${lost}.`;
  const taker = kindOn(made, take.from), isBack = once(made, take, () => takersOf(made, take.to).length > 0);
  if (isBack && !take.promotion && taker !== KING && lasts(made, take, POINTS[piece] - POINTS[taker])) {
    return `Even if you took back, you'd have given ${lost} for ${prize ? `a ${PIECE_NAMES[prize]} and ` : ''}a ${PIECE_NAMES[taker]}.`;
  }
  return 'You\'d lose more than you could win back.';
};
