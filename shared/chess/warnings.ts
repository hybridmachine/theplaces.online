import {DARK, KING, LIGHT, PAWN, QUEEN, nameOf, pack} from './board.ts';
import type {Board, Kind, Move, Square} from './board.ts';
import {FARTHEST, PATIENCE, POINTS, aimsOf, captures, factsOf, falls, lasts, leadOf, matesIn, once, takersOf, winsPiece, winsThere} from './facts.ts';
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
 * What has been proved of the other side's reply: that it is mate, or the beginning of one, that it takes something for good, or that more is lost
 * by it than it takes itself. A capture may win the `whole` piece, or as much as is left once it has been taken `back`, or so much that is only
 * known to be more than can be won back.
 */
export type Danger = {reply: Move} & ({kind: 'mate'; within: number} | {kind: 'takes'; end: 'whole' | 'back' | 'vague'} | {kind: 'opens'}
  | {kind: 'fork'; targets: Square[]} | {kind: 'dooms'; on: Square});

/** `dangerOf` in words, for somebody who can still think better of it. */
export const warningFor = (board: Board, move: Move, before: Line, after: Line): Warning | null => {
  const danger = dangerOf(board, move, before, after); return danger && inWords(sceneOf(board, move), danger);
};
/**
 * What `move` lets the other side do, or null if it is nothing serious, or nothing that can be proved. `before` is the best line there is,
 * and `after` the other side's best once `move` is made. Below `lost` there is nothing left to lose.
 */
export const dangerOf = (board: Board, move: Move, before: Line, after: Line, lost = WARN.lost): Danger | null => {
  const scene = sceneOf(board, move), {made} = scene;
  const [first] = after.moves;
  // With one move to make, or nothing left to lose, a warning helps nobody.
  if (!first || board.moves().length < 2 || before.mate !== null && before.mate < 0 || before.score < lost) return null;
  const say = {...scene, leaves: ledgerOf(made)};

  const mates = matesIn(made), within = mates.length ? 1 : after.mate ?? 0;
  if (mates.length || within > 1 && within <= FARTHEST && once(made, first, () => falls(made, within - 1, {count: PATIENCE}))) {
    if (falls(board, within, {count: PATIENCE})) return null;
    const reply = mates.find(mate => sameMove(mate, first)) ?? mates[0] ?? first;
    return {kind: 'mate', reply, within};
  }

  // A win that is only missed is no loss, so a mate counts for no more than the pieces.
  const best = before.mate === null ? before.score : leadOf(board) * 100;
  if (after.mate !== null && after.mate < 0 || best + after.score < WARN.loss) return null;
  const prize = taken(board, move), won = (prize ? POINTS[prize] : 0) + (move.promotion ? POINTS[move.promotion] - 1 : 0);
  // How light would stand after a reply. One other than the expected one may be a mistake of its own, and no danger at all.
  const stood = new Map<number, number>([[pack(first), -after.score]]);
  const stands = (reply: Move) => {
    const key = pack(reply), score = stood.get(key) ?? once(made, reply, () => search(made, {nodes: WARN.check}).lines[0]?.score ?? -Infinity); stood.set(key, score); return score;
  };
  const hurts = (reply: Move) => best - stands(reply) >= WARN.harm;
  const worth = (take: Move) => POINTS[taken(made, take) ?? KING], takings = captures(made).filter(take => worth(take) > POINTS[PAWN]), found = new Map<number, boolean>();
  // Whether a capture wins what it takes, and leaves light worse off by enough. What it comes to is asked first, as that often settles the rest.
  const isLoss = (take: Move) => {
    let is = found.get(pack(take)); if (is !== undefined) return is;
    is = winsPiece(made, take); if (is && worth(take) >= won + LEAST) outcome(say, take);
    is &&= say.leaves(take, won + LEAST) && hurts(take); found.set(pack(take), is); return is;
  };
  // The greatest loss is the one told, or a queen would go while the swallow spoke of a knight. Of two as great, the one that can be put in pieces is
  // the plainer, and then the reply that is expected. Taking back as much as was taken is only the other half of a swap, and more goes elsewhere.
  const top = takings.find(isLoss), isBig = top !== undefined && worth(top) >= won + LEAST;
  const equals = top ? takings.filter(take => worth(take) === worth(top)).sort((a, b) => Number(sameMove(b, first)) - Number(sameMove(a, first))) : [];
  const isEnough = say.leaves(first, won + LEAST), plain = isBig ? equals.find(take => isLoss(take) && outcome(say, take) !== null) : undefined;
  const greatest = plain ?? (isBig || isEnough ? equals.find(isLoss) : undefined);
  // What a reply begins is told if more is lost by it. With a queen gone, or no more than that attacked, there is no need to look.
  const least = greatest ? worth(greatest) : 0, isMore = (other: Danger) => POINTS[kindOn(made, lostTo(made, other))] > least;
  const mayBe = (reply: Move) => least < POINTS[QUEEN] && (!greatest || !taken(made, reply) || POINTS[kindOn(made, lostOf(made, once(made, reply, () => aimsOf(made, reply.to))))] > least);
  const begun = isEnough && mayBe(first) ? begins(say, after) : null; if (begun && isMore(begun)) return begun;
  if (plain) return {kind: 'takes', reply: plain, end: outcome(say, plain) ?? 'vague'};
  if (!greatest && isEnough && !won && taken(made, first) === PAWN && !first.promotion) return {kind: 'opens', reply: first};
  // Then another that gives check on the way to something. What a quieter one begins isn't looked for: a search would be needed to show that it comes to
  // anything, and in some 1,900 moves tried there was never one that had more to tell.
  if (least < POINTS[QUEEN]) for (const reply of made.moves()) {
    if (taken(made, reply) || reply.promotion || !once(made, reply, () => made.inCheck()) || !lasts(made, reply, won + LEAST)) continue;
    const other = begins(say, {...after, mate: null, moves: [reply]}); if (other && isMore(other) && hurts(reply)) return other;
  }
  // What is only swapped may be named if no more is said of it than that worse follows.
  const vague = greatest ?? (isEnough && taken(made, first) ? first : null); return vague && {kind: 'takes', reply: vague, end: 'vague'};
};

/** The move, and the board before it and after it. */
export interface Scene {board: Board; made: Board; move: Move}
export const sceneOf = (board: Board, move: Move): Scene => { const made = board.clone(); made.make(move); return {board, made, move}; };
/** `leaves` is `lasts` for the replies to the move. */
interface Case extends Scene {leaves: (take: Move, gain: number) => boolean}
// What has been proved of a reply isn't worked out again for as much or less, nor what has failed for as much or more.
const ledgerOf = (made: Board) => {
  const known = new Map<number, {most: number; over: number}>();
  return (take: Move, gain: number) => {
    const key = pack(take), so = known.get(key) ?? {most: -Infinity, over: Infinity}; known.set(key, so); if (gain <= so.most) return true; if (gain >= so.over) return false;
    const is = lasts(made, take, gain); if (is) so.most = gain; else so.over = gain; return is;
  };
};
/** Before the move it is about, so what has yet to be done is named and nothing else. */
const titleFor = ({board, move}: Scene) => {
  const prize = taken(board, move), mover = kindOn(board, move.from);
  return `Look again before you ${isCastling(board, move) ? 'castle' : prize ? `take that ${PIECE_NAMES[prize]}` : `move ${mover === KING ? 'your' : 'that'} ${PIECE_NAMES[mover]}`}.`;
};
export const who = (made: Board, at: Square) => sayFirst(named(made, at, 'their'));
export const crowned = ({promotion}: Move, words: string) => promotion ? `${words} a ${PIECE_NAMES[promotion]}` : '';

const mateIn = (say: Scene, reply: Move, within: number): Warning => {
  const {made, move} = say, king = made.kingOf(made.turn ? LIGHT : DARK), to = nameOf(reply.to);
  return {
    kind: 'mate', in: within, reply, title: titleFor(say),
    text: within === 1 ? `${who(made, reply.from)} could then give checkmate on ${to}${crowned(reply, ', where it becomes')}.` : `${who(made, reply.from)} could then go to ${to}${crowned(reply, ' and become')}, and you couldn't stop checkmate.`,
    at: reply.to, squares: [king === move.to ? move.from : king], strikes: [{from: reply.from, on: reply.to}]
  };
};

// Where what stands on a square after the move is before it. The rook comes along when light castles.
const cameFrom = ({board, move}: Scene, at: Square): Square => at === move.to ? move.from : !isCastling(board, move) || at !== (move.from + move.to) / 2 ? at : move.to > move.from ? move.to + 1 : move.to - 2;
// Light's piece on a square, by the time dark replies. The one that is about to move doesn't stand there yet, so its square would mislead.
export const mine = (scene: Scene, at: Square) => {
  const {made, move} = scene, kind = kindOn(made, at), name = PIECE_NAMES[kind]; if (cameFrom(scene, at) === at || kind === KING) return named(made, at, 'your');
  if (move.promotion) return `your new ${name}`; if (at !== move.to) return `your castled ${name}`;
  let count = 0; for (let on = 0; on < 64; on++) if (made.codes[on] === made.codes[at]) count++;
  return count > 1 ? `the ${name} you moved` : `your ${name}`;
};
// After "take that pawn", "it" would be the pawn.
export const itOr = (say: Scene, at: Square) => at === say.move.to && !taken(say.board, say.move) ? 'it' : mine(say, at);

// One capture wins that much: of the piece that has moved, or of another.
const takes = (say: Scene, take: Move, end: 'whole' | 'back' | 'vague'): Warning => {
  const {board, made, move} = say, at = victimOf(made, take), piece = kindOn(made, at), isMover = at === move.to;
  const guards = isMover && board.at(move.to) ? [...new Set(takersOf(made, at).map(({from}) => from))].sort((a, b) => a - b) : [];
  const names = guards.map(from => named(made, from, 'their').replace(/^their (?!king)/, 'the '));
  const how = guards.length ? `It's guarded by ${names.length > MOST_ATTACKS ? `${names.slice(0, MOST_ATTACKS).join(', ')} and others` : listed(names)}.`
    : `${who(made, take.from)} could then take ${itOr(say, at)}${crowned(take, ' and become')}.`;
  return {
    kind: 'loses', piece, reply: take, title: titleFor(say), text: `${how} ${costs(say, take, end)}`,
    at, squares: isMover || cameFrom(say, at) === at ? [] : [cameFrom(say, at)], strikes: (guards.length ? guards.slice(0, MOST_ATTACKS) : [take.from]).map(from => ({from, on: at}))
  };
};

// What to say and draw for a reply that leads to more than it takes itself.
const start = (say: Scene, reply: Move, piece: Kind, end: string, on: readonly Square[]): Warning => {
  const {made} = say, prey = victimOf(made, reply);
  return {
    kind: 'loses', piece, reply, title: titleFor(say), text: `${who(made, reply.from)} could then ${prey >= 0 ? `take ${itOr(say, prey)}` : `go to ${nameOf(reply.to)}`}${end}`,
    at: reply.to, squares: on.map(at => cameFrom(say, at)), strikes: [{from: reply.from, on: reply.to}, ...on.map(at => ({from: reply.to, on: at}))].slice(0, MOST_ATTACKS)
  };
};
// Of several pieces attacked at once the best can be saved, unless it is the king that must be.
const lostOf = (made: Board, targets: readonly Square[]): Square => {
  const others = targets.filter(at => kindOn(made, at) !== KING).sort((a, b) => POINTS[kindOn(made, b)] - POINTS[kindOn(made, a)]); return others[others.length === targets.length ? 1 : 0] ?? -1;
};
/** Where the piece stands that is lost, once the move is made. For a mate that is the king. */
export const lostTo = (made: Board, danger: Danger): Square => danger.kind === 'mate' ? made.kingOf(made.turn ? LIGHT : DARK) : danger.kind === 'fork' ? lostOf(made, danger.targets) : danger.kind === 'dooms' ? danger.on : victimOf(made, danger.reply);
/** What to point out on the board for it, as the board stands before the move. */
export const pictureOf = (scene: Scene, danger: Danger): {at: Square; squares: Square[]; strikes: Attack[]} => {
  const {at, squares, strikes} = inWords(scene, danger); return {at, squares, strikes};
};
const inWords = (say: Scene, danger: Danger): Warning => {
  const {made} = say, {reply} = danger, piece = kindOn(made, lostTo(made, danger));
  switch (danger.kind) {
    case 'mate': return mateIn(say, reply, danger.within);
    case 'takes': return takes(say, reply, danger.end);
    case 'opens': return start(say, reply, PAWN, '. You\'d lose more than a pawn.', []);
    case 'fork': return start(say, reply, piece, ` and attack ${listed(danger.targets.map(at => mine(say, at)))} at once. You couldn't save everything.`, danger.targets);
    case 'dooms': return start(say, reply, piece, `, and you couldn't save ${mine(say, danger.on)}.`, [danger.on]);
  }
};
// Where no one capture wins that much, but the reply leads to more.
const begins = ({made}: Case, line: Line): Danger | null => {
  const [reply] = line.moves; if (reply.promotion) return null;
  for (const fact of factsOf(made, line)) {
    if (fact.kind === 'fork') return {kind: 'fork', reply, targets: fact.targets};
    if (fact.kind === 'wins-soon' && !taken(made, reply) && fact.piece !== PAWN) return {kind: 'dooms', reply, on: fact.on};
  }
  return null;
};

// What the capture comes to, or null if that isn't certain.
const outcome = ({made, leaves}: Case, take: Move): 'whole' | 'back' | null => {
  const taker = kindOn(made, take.from), worth = POINTS[taken(made, take) ?? PAWN];
  // The piece named has to be lost on its own square, and not only paid for by what follows elsewhere.
  // A pawn won back doesn't change that, nor does the loss of the pawn that took it by becoming a queen.
  if (winsThere(made, take, worth - (take.promotion ? 1 : 0)) && leaves(take, worth - 1)) return 'whole';
  const isBack = once(made, take, () => takersOf(made, take.to).length > 0);
  return !isBack || take.promotion || taker === KING || POINTS[taker] >= worth || !leaves(take, worth - POINTS[taker]) ? null : 'back';
};
const costs = ({board, made, move}: Scene, take: Move, end: 'whole' | 'back' | 'vague') => {
  const prize = taken(board, move), lost = `a ${PIECE_NAMES[taken(made, take) ?? PAWN]}`, won = prize ? `a ${PIECE_NAMES[prize]} and ` : '';
  return end === 'vague' ? 'You\'d lose more than you could win back.' : end === 'whole' ? `You'd ${prize ? `win ${won}` : ''}lose ${lost}.` : `Even if you took back, you'd have given ${lost} for ${won}a ${PIECE_NAMES[kindOn(made, take.from)]}.`;
};
