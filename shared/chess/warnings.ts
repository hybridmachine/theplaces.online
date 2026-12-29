import {DARK, KING, LIGHT, PAWN, nameOf, pack} from './board.ts';
import type {Board, Kind, Move, Square} from './board.ts';
import {FARTHEST, PATIENCE, POINTS, aimsOf, factsOf, falls, greatestWin, lasts, leadOf, matesIn, once, takersOf, winsPiece, winsThere} from './facts.ts';
import {taken, victimOf} from './game.ts';
import {MOST_ATTACKS, type Attack} from './guide.ts';
import {PIECE_NAMES} from './notation.ts';
import {listed, named, sayFirst} from './reasons.ts';
import {search, type Line} from './search.ts';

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
 * How many positions each of the two searches may look at, how long the move waits, in ms, and some scores in hundredths of a pawn: `loss` is worth
 * a word, and light must still have `lost` for anything to be. `loss` is low because the search makes less of a piece given for a pawn than there
 * is in it, and because `LEAST` has to be proved as well. A reply other than the expected one is weighed by a search of `check` positions, and has
 * to do at least so much `harm`.
 */
export const WARN = {nodes: 25_000, check: 6000, loss: 100, harm: 50, lost: -700, wait: 1000};
// The least that has to be proved lost, in pawns: a knight for a pawn, or a rook for a knight.
const LEAST = 2;

const kindOn = (board: Board, at: Square): Kind => board.at(at)?.kind ?? PAWN;
const sameMove = (a: Move, b: Move) => a.from === b.from && a.to === b.to && a.promotion === b.promotion;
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
    const reply = mates.find(mate => sameMove(mate, first)) ?? mates[0] ?? first;
    return mateIn(say, reply, within);
  }

  // A win that is only missed is no loss, so a mate counts for no more than the pieces.
  const best = before.mate === null ? before.score : leadOf(board) * 100;
  if (after.mate !== null && after.mate < 0 || best + after.score < WARN.loss) return null;
  const prize = taken(board, move), won = (prize ? POINTS[prize] : 0) + (move.promotion ? POINTS[move.promotion] - 1 : 0);
  // Taking back as much as was taken is only the other half of a swap. If more goes than that, it goes elsewhere.
  const isBig = (take: Move) => POINTS[taken(made, take) ?? KING] >= won + LEAST, isPlain = (take: Move) => isBig(take) && outcome(say, take) !== null;
  // How light would stand after a reply. One other than the expected one may be a mistake of its own, and no danger at all.
  const stood = new Map<number, number>([[pack(first), -after.score]]);
  const stands = (reply: Move) => {
    const key = pack(reply), score = stood.get(key) ?? once(made, reply, () => search(made, {nodes: WARN.check}).lines[0]?.score ?? -Infinity); stood.set(key, score); return score;
  };
  const hurts = (reply: Move) => best - stands(reply) >= WARN.harm;
  const wins = (counts: (take: Move) => boolean) => greatestWin(made, won + LEAST - 1, counts), isEnough = lasts(made, first, won + LEAST);
  // The reply that is expected is told if it wins a piece outright, then another that does, unless the expected one leads to a greater loss.
  if (isEnough && isPlain(first) && winsPiece(made, first)) return takes(say, first);
  const plain = wins(take => isPlain(take) && hurts(take)), begun = isEnough ? begins(say, after) : null;
  if (plain && !(begun?.kind === 'loses' && POINTS[begun.piece] > POINTS[taken(made, plain) ?? KING])) return takes(say, plain);
  if (begun) return begun;
  if (isEnough && !won && taken(made, first) === PAWN && !first.promotion) return opens(say, first);
  // Then another that attacks two things at once, or gives check on the way to something.
  for (const reply of made.moves()) {
    if (taken(made, reply) || reply.promotion || !once(made, reply, () => made.inCheck() || aimsOf(made, reply.to).length > 1) || !lasts(made, reply, won + LEAST)) continue;
    const other = begins(say, {...after, mate: null, moves: [reply]}); if (other && hurts(reply)) return other;
  }
  // What is only swapped may be named if no more is said of it than that worse follows.
  const vague = wins(take => isBig(take) && hurts(take)) ?? (isEnough && taken(made, first) ? first : null); return vague && takes(say, vague, VAGUE);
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
    text: within === 1 ? `${who(made, reply.from)} could then give checkmate on ${to}${crowned(reply, ', where it becomes')}.` : `${who(made, reply.from)} could then go to ${to}${crowned(reply, ' and become')}, and you couldn't stop checkmate.`,
    at: reply.to, squares: [king === move.to ? move.from : king], strikes: [{from: reply.from, on: reply.to}]
  };
};

// Light's piece on a square, by the time dark replies. The one that is about to move doesn't stand there yet, so its square would mislead.
const mine = ({made, move}: Case, at: Square) => {
  const kind = kindOn(made, at), name = PIECE_NAMES[kind]; if (at !== move.to || kind === KING) return named(made, at, 'your');
  if (move.promotion) return `your new ${name}`;
  let count = 0; for (let on = 0; on < 64; on++) if (made.codes[on] === made.codes[at]) count++;
  return count > 1 ? `the ${name} you moved` : `your ${name}`;
};
// After "take that pawn", "it" would be the pawn.
const itOr = (say: Case, at: Square) => at === say.move.to && !taken(say.board, say.move) ? 'it' : mine(say, at);

const VAGUE = 'You\'d lose more than you could win back.';
// One capture wins that much: of the piece that has moved, or of another.
const takes = (say: Case, take: Move, end = outcome(say, take) ?? VAGUE): Warning => {
  const {board, made, move} = say, at = victimOf(made, take), piece = kindOn(made, at), isMover = at === move.to;
  const guards = isMover && board.at(move.to) ? [...new Set(takersOf(made, at).map(({from}) => from))].sort((a, b) => a - b) : [];
  const names = guards.map(from => named(made, from, 'their').replace(/^their (?!king)/, 'the '));
  const how = guards.length ? `It's guarded by ${names.length > MOST_ATTACKS ? `${names.slice(0, MOST_ATTACKS).join(', ')} and others` : listed(names)}.`
    : `${who(made, take.from)} could then take ${itOr(say, at)}${crowned(take, ' and become')}.`;
  return {
    kind: 'loses', piece, reply: take, title: titleFor(say), text: `${how} ${end}`,
    at, squares: [], strikes: (guards.length ? guards.slice(0, MOST_ATTACKS) : [take.from]).map(from => ({from, on: at}))
  };
};

// What to say and draw for a reply that leads to more than it takes itself.
const start = (say: Case, reply: Move, piece: Kind, end: string, on: readonly Square[]): Warning => {
  const {made, move} = say, prey = victimOf(made, reply);
  return {
    kind: 'loses', piece, reply, title: titleFor(say), text: `${who(made, reply.from)} could then ${prey >= 0 ? `take ${itOr(say, prey)}` : `go to ${nameOf(reply.to)}`}${end}`,
    at: reply.to, squares: on.map(at => at === move.to ? move.from : at), strikes: [{from: reply.from, on: reply.to}, ...on.map(at => ({from: reply.to, on: at}))].slice(0, MOST_ATTACKS)
  };
};
const opens = (say: Case, reply: Move) => start(say, reply, PAWN, '. You\'d lose more than a pawn.', []);
// Where no one capture wins that much, but the reply leads to more.
const begins = (say: Case, line: Line): Warning | null => {
  const {made} = say, [reply] = line.moves; if (reply.promotion) return null;
  for (const fact of factsOf(made, line)) {
    if (fact.kind === 'fork') return start(say, reply, kindOn(made, fact.targets.find(at => kindOn(made, at) !== KING) ?? fact.targets[0]), ` and attack ${listed(fact.targets.map(at => mine(say, at)))} at once. You couldn't save everything.`, fact.targets);
    if (fact.kind === 'wins-soon' && !taken(made, reply) && fact.piece !== PAWN) return start(say, reply, fact.piece, `, and you couldn't save ${mine(say, fact.on)}.`, [fact.on]);
  }
  return null;
};

// What the capture comes to, in pieces, or null if that isn't certain.
const outcome = ({board, made, move}: Case, take: Move): string | null => {
  const piece = taken(made, take) ?? PAWN, prize = taken(board, move), taker = kindOn(made, take.from), worth = POINTS[piece], lost = `a ${PIECE_NAMES[piece]}`;
  // The piece named has to be lost on its own square, and not only paid for by what follows elsewhere.
  if (winsThere(made, take, worth) && lasts(made, take, worth)) return `You'd ${prize ? `win a ${PIECE_NAMES[prize]} and ` : ''}lose ${lost}.`;
  const isBack = once(made, take, () => takersOf(made, take.to).length > 0);
  if (!isBack || take.promotion || taker === KING || POINTS[taker] >= worth || !lasts(made, take, worth - POINTS[taker])) return null;
  return `Even if you took back, you'd have given ${lost} for ${prize ? `a ${PIECE_NAMES[prize]} and ` : ''}a ${PIECE_NAMES[taker]}.`;
};
