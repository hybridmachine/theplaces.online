import {aimsAt} from './aims.ts';
import {BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK} from './board.ts';
import type {Board, Kind, Move, Packed, Side, Square} from './board.ts';
import {attacks, taken, victimOf} from './game.ts';
import {RAYS} from './geometry.ts';
import type {Line} from './search.ts';

/**
 * Something proved about a move. Squares are those of the position after it, except for a piece that it takes or moves,
 * which is named where it stood.
 *
 * `takes` is a capture straight after a loss, or one that may do no more than win back what was lost, so nobody should
 * call it free. `swaps-well` gains by all that follows it, but not by the piece it takes, and `swaps` gains nothing. `only` is a move with no equal:
 * the only legal one, or the only one that loses nothing. `loses-anyway` is about every move there is, and so is `falls`:
 * each of them lets the other side give mate within so many moves. `wins-soon` is a quiet move after which one piece can
 * be taken next whatever the reply, and `queens-soon` the same of a pawn's last step. `open-file` is a rook's move to a
 * file with no pawns, or none of its own.
 */
export type Fact =
  | {kind: 'mate' | 'falls'; in: number} | {kind: 'wins' | 'takes' | 'promotes'; piece: Kind; on: Square} | {kind: 'saves'; piece: Kind; from: Square}
  | {kind: 'stops-mate'} | {kind: 'stops-loss' | 'wins-soon'; piece: Kind; on: Square} | {kind: 'threatens' | 'frees'; piece: Kind; on: Square}
  | {kind: 'queens-soon'; on: Square} | {kind: 'fork'; by: Square; targets: Square[]} | {kind: 'pin' | 'skewer'; by: Square; front: Square; behind: Square}
  | {kind: 'discovers'; by: Square; target: Square} | {kind: 'develops'; piece: Kind; from: Square}
  | {kind: 'castles'} | {kind: 'centre'; square: Square} | {kind: 'open-file'; file: number}
  | {kind: 'passed-pawn'; square: Square} | {kind: 'trades-ahead'; piece: Kind} | {kind: 'swaps'; piece: Kind}
  | {kind: 'swaps-well'} | {kind: 'only'; why: 'legal' | 'safe'} | {kind: 'loses-anyway'} | {kind: 'king-walks'; to: Square};

/** What each kind of piece is worth in pawns, as a beginner is taught it. */
export const POINTS = [0, 1, 3, 3, 5, 9, 0];
const BEYOND = 1000;                         // a lead no pieces could give: mate
// How many half-moves are tried in full after a move, before only captures are. A gain has to show at every one of these
// depths, so that it doesn't rest on who has the last word.
const PLIES = [2, 3, 4], LONGER = 5;
/** The longest mate looked for, in moves, and how many positions that may take. */
export const FARTHEST = 4, PATIENCE = 20_000;
const CLOSELY = 4;                            // half-moves of the line that a move which wins nothing has to answer for
const THOROUGH = 60_000;                      // positions that may be looked at before giving up on what every other move does
const ENOUGH = 200_000;                       // the same for one swap, or one piece in danger

const otherSide = (side: Side): Side => side ? 0 : 1;

/** How far ahead the side to move is, in pawns. */
export const leadOf = ({codes, turn}: Board) => {
  let sum = 0;
  for (let at = 0; at < 64; at++) sum += codes[at] < 8 ? POINTS[codes[at]] : -POINTS[codes[at] - 8];
  return turn ? -sum : sum;
};

/** Asks about the position once the move is made, and puts the board back. */
export const once = <T>(board: Board, move: Move, ask: () => T): T => {
  board.make(move);
  const answer = ask();
  board.unmake();
  return answer;
};
// The same with the turn given away. A side in check can't, so the answer is then `otherwise`.
const ifPassed = <T>(board: Board, otherwise: T, ask: () => T): T => {
  if (board.inCheck()) return otherwise;
  board.pass();
  const answer = ask();
  board.unmake();
  return answer;
};

// The captures and promotions `settle` is weighing, each call's after its caller's.
const weighed = new Int32Array(4096), MOST_MOVES = 220;
// Positions looked at so far, for whoever wants to stop after so many, and the number at which `settle` gives up.
let looked = 0, limit = Infinity;
const gainOf = ({codes}: Board, move: Packed) => {
  const from = move & 63, to = move >> 6 & 63, promotion = move >> 12;
  // A pawn that changes file onto an empty square takes in passing.
  const prey = codes[to] & 7 || ((codes[from] & 7) === PAWN && (from - to) % 8 ? PAWN : 0);
  return POINTS[prey] + (promotion ? POINTS[promotion] - 1 : 0);
};
// Whether the side to move has only its king and pawns, and so could be left without a move.
const isBare = ({standing, turn}: Board) => {
  for (let half = turn * 16 + 4; half < turn * 16 + 12; half++) if (standing[half]) return false;
  return true;
};

// The lead the side to move can hold on to, given the lead it has: any move at all for so many half-moves, then only
// captures and promotions, which either side may leave alone. `ours` is whether that side is the one a gain is claimed for:
// a stalemate loses it whatever lead it had, but wins it nothing. `start` is where `weighed` is free.
const settle = (board: Board, lead: number, plies: number, low: number, high: number, ours: boolean, start = 0): number => {
  if (looked >= limit) return lead;
  looked++;
  const checked = board.inCheck(), stuck = ours ? Math.min(0, lead) : Math.max(0, lead);
  const isFull = plies > 0 || checked;
  if (!isFull) {
    if (isBare(board) && !board.moves().length) return stuck;
    if (lead >= high) return lead;
  }
  // Only checks answered by checks could go on so long. It is left there, as where it has looked at enough.
  if (start > weighed.length - MOST_MOVES) return lead;
  const loud = board.captures(weighed, start), end = isFull ? board.quiets(weighed, loud, checked) : loud;
  let best = isFull ? -BEYOND : lead, isStuck = isFull;
  for (let next = start; next < end && best < high; next++) {
    // The greatest gain first, as it is likeliest to settle the matter.
    let gain = next < loud ? gainOf(board, weighed[next]) : 0;
    for (let at = next + 1; at < loud; at++) {
      const more = gainOf(board, weighed[at]);
      if (more <= gain) continue;
      gain = more;
      [weighed[next], weighed[at]] = [weighed[at], weighed[next]];
    }
    const move = weighed[next];
    if (!board.legal(move, checked)) continue;
    isStuck = false;
    board.advance(move);
    best = Math.max(best, -settle(board, -lead - gain, Math.max(0, plies - 1), -high, -Math.max(low, best), !ours, end));
    board.unmake();
  }
  if (isStuck) return checked ? -BEYOND : stuck;
  return best;
};

const netsAt = (board: Board, move: Move, gain: number, plies: number) => {
  const wanted = leadOf(board) + gain;
  return once(board, move, () => -settle(board, leadOf(board), plies, -wanted, 1 - wanted, false)) >= wanted;
};
/** Whether the move leaves its side at least `gain` pawns better off than before it, whatever the other side answers. */
export const nets = (board: Board, move: Move, gain: number) => PLIES.every(plies => netsAt(board, move, gain, plies));
/** Whether it seems to as far as any of the depths can tell. When this fails, the move surely gains no such thing. */
export const mayNet = (board: Board, move: Move, gain: number) => PLIES.some(plies => netsAt(board, move, gain, plies));

// Whether something asked at `LONGER` is so. If finding out takes too long, it isn't said.
const surely = (ask: () => boolean, most = ENOUGH) => {
  limit = looked + most;
  const isSo = ask() && looked < limit;
  limit = Infinity;
  return isSo;
};

// The same question about the same number is worked out only once.
const remembered = <T>(ask: (about: number) => T) => {
  const known = new Map<number, T>();
  return (about: number): T => {
    const old = known.get(about);
    if (old !== undefined) return old;
    const answer = ask(about);
    known.set(about, answer);
    return answer;
  };
};

/** The moves that take the piece on `at`. */
export const takersOf = (board: Board, at: Square) => board.moves().filter(move => victimOf(board, move) === at);
const isAnswered = (board: Board, take: Move) => once(board, take, () => takersOf(board, take.to).length > 0);
/**
 * Whether the capture is still worth `least` pawns once both sides have gone on taking on that one square, each for as long as it pays. Being ahead
 * after all that follows doesn't show that this piece was won: it may have been swapped, and another lost somewhere else.
 */
export const winsThere = (board: Board, take: Move, least: number): boolean => {
  const gain = POINTS[taken(board, take) ?? KING] + (take.promotion ? POINTS[take.promotion] - 1 : 0);
  if (gain < least) return false;
  // At worst the taker is lost, and nothing more.
  if (gain - POINTS[take.promotion || board.codes[take.from] & 7] >= least) return true;
  return once(board, take, () => takersOf(board, take.to).every(back => !winsThere(board, back, gain - least + 1)));
};
// Whether the capture is more than a swap: the taker is worth less, or nothing can take it.
const isMore = (board: Board, take: Move) => POINTS[board.codes[take.from] & 7] < POINTS[taken(board, take) ?? PAWN] || !isAnswered(board, take);
/** Whether it wins the piece it takes, there and then. */
export const winsPiece = (board: Board, take: Move) => isMore(board, take) || winsThere(board, take, POINTS[taken(board, take) ?? PAWN]);
/** The same as `nets`, asked at `LONGER` too. */
export const lasts = (board: Board, move: Move, gain: number) => nets(board, move, gain) && surely(() => netsAt(board, move, gain, LONGER));
// Whether the capture wins at least `gain` pawns, and the piece it takes, by the measure of `nets` or `lasts`.
const isWin = (board: Board, take: Move, gain: number, by: typeof nets) =>
  winsPiece(board, take) && by(board, take, isMore(board, take) ? gain : Math.max(gain, POINTS[taken(board, take) ?? PAWN]));
// Whether the side to move could win the piece on `at`.
const canWin = (board: Board, at: Square, by = nets) => takersOf(board, at).some(move => isWin(board, move, 1, by));
/** The captures there are, of the most valuable piece first. */
export const captures = (board: Board) => {
  const worth = (move: Move) => POINTS[taken(board, move) ?? KING];
  // One that can't be answered is the plainest. Then by the least piece that can, and a pawn that lands on the last row as a queen.
  const cost = (move: Move) => (isAnswered(board, move) ? 100 : 0) + POINTS[board.codes[move.from] & 7] * 10 - move.promotion;
  return board.moves().filter(worth).map(move => ({move, worth: worth(move), cost: cost(move)})).sort((a, b) => b.worth - a.worth || a.cost - b.cost).map(({move}) => move);
};
/**
 * The capture by which the side to move would win the most valuable piece it can, if any leaves it more than `owed` pawns better off. Only those
 * that `counts` allows are looked at.
 */
export const greatestWin = (board: Board, owed = 0, counts: (take: Move) => boolean = () => true): Move | null =>
  captures(board).find(take => counts(take) && isWin(board, take, owed + 1, lasts)) ?? null;
/** The capture that only swaps one piece for another, but leaves its side better off by as much as that piece through what follows. */
export const greatestSwap = (board: Board): Move | null => captures(board).find(take => !winsPiece(board, take) && lasts(board, take, POINTS[taken(board, take) ?? PAWN])) ?? null;
// Whether taking it might leave that side better off in any way at all.
const mayWin = (board: Board, at: Square) => takersOf(board, at).some(move => mayNet(board, move, 1));

/** Whether the capture can be answered by one on the same square that loses nothing by it. */
export const canTakeBack = (board: Board, capture: Move) =>
  once(board, capture, () => takersOf(board, capture.to).some(back => nets(board, back, 0)));

/**
 * Whether the move, a capture, costs its side nothing it would notice: neither what took the piece nor whatever the line
 * expects to be taken next is lost without being taken back.
 */
export const isFree = (board: Board, [move, answer]: readonly Move[], worth: number) => winsThere(board, move, worth) && nets(board, move, worth)
  && once(board, move, () => takersOf(board, move.to).every(reply => canTakeBack(board, reply)) && !isCostly(board, answer));
// Whether the reply takes something for good.
const isCostly = (board: Board, reply: Move | undefined) => reply !== undefined && victimOf(board, reply) >= 0 && !canTakeBack(board, reply);

/** Whether the side to move has been mated. */
export const isMate = (board: Board) => board.inCheck() && !board.moves().length;
/** The moves that give mate at once. */
export const matesIn = (board: Board) => board.moves().filter(move => once(board, move, () => isMate(board)));

/**
 * Whether the side to move is mated within so many moves of the other's, whatever it does. `left` counts the positions
 * that may still be looked at, and running out is a no. Checks are tried first, and other moves only near the end.
 */
export const falls = (board: Board, within: number, left: {count: number}): boolean => {
  const replies = board.moves();
  if (!replies.length) return board.inCheck();
  return within > 0 && replies.every(reply => once(board, reply, () => {
    const moves = board.moves();
    if ((left.count -= moves.length) < 0) return false;
    const checks = moves.filter(move => once(board, move, () => board.inCheck()));
    const follow = (move: Move) => once(board, move, () => falls(board, within - 1, left));
    return checks.some(move => once(board, move, () => isMate(board)))
      || within > 1 && (checks.some(follow) || within === 2 && moves.some(move => !checks.includes(move) && follow(move)));
  }));
};

/** The other side's pieces that the one on `by` attacks and would gain by taking, the king first, then by worth. */
export const aimsOf = (board: Board, by: Square): Square[] => {
  const mine = board.at(by), found: Square[] = [];
  if (!mine) return found;
  const them = otherSide(mine.side), worth = (at: Square) => board.kingOf(them) === at ? BEYOND : POINTS[board.codes[at] & 7];
  for (let at = 0; at < 64; at++) {
    if (board.at(at)?.side !== them || !attacks(board, by, at)) continue;
    if (worth(at) > POINTS[mine.kind] || !board.attackers(at, them).length) found.push(at);
  }
  return found.sort((a, b) => worth(b) - worth(a));
};

/** A piece the other side has just taken: what it was, where it stood and where the piece that took it is now. */
export interface Loss {piece: Kind; on: Square; by: Square}
/**
 * How many pawns worse off the other side's last move left the side to move, and the piece it took. When the board
 * doesn't remember that move and the side is behind, the loss counts as beyond anything it could win, so that nothing is
 * called a gain that may only be a return.
 */
export const lastLoss = (board: Board): {points: number; loss: Loss | null} => {
  const past = board.clone(), me = board.turn, now = leadOf(board);
  try { past.unmake(); } catch { return {points: now < 0 ? BEYOND : 0, loss: null}; }
  const squares = Array.from({length: 64}, (_, at) => at), moved = squares.filter(at => past.codes[at] !== board.codes[at]);
  const on = moved.find(at => past.at(at)?.side === me), by = moved.find(at => { const piece = board.at(at); return piece !== null && piece.side !== me; });
  const lost = on === undefined ? null : past.at(on);
  return {points: -leadOf(past) - now, loss: lost && on !== undefined && by !== undefined ? {piece: lost.kind, on, by} : null};
};

/** Whether the mover's piece on `at` got there on its last turn by taking something worth no less, so that losing it would only be the price. */
export const hasPaid = (board: Board, at: Square) => {
  const past = board.clone(), piece = board.at(at);
  try { past.unmake(); } catch { return false; }
  const then = -leadOf(past);
  if (!piece || past.codes[at] !== board.codes[at]) return false;
  try { past.unmake(); } catch { return false; }
  return past.codes[at] !== board.codes[at] && then - leadOf(past) >= POINTS[piece.kind];
};

// Whether the capture or promotion is itself worth at least so much, and wins it.
const isPrize = (board: Board, move: Move, gain: number) => {
  const worth = POINTS[taken(board, move) ?? KING], all = worth + (move.promotion ? POINTS[move.promotion] - 1 : 0), least = Math.max(1, gain);
  return all >= least && nets(board, move, least) && (!worth || isMore(board, move) || winsThere(board, move, worth) && nets(board, move, worth));
};
// What is asked about each of the replies: whether the piece that stood on `at` before it can be won now, or the pawn
// there queened. `wanted` is the lead it has to leave, and `by` the only piece that may take it, if that matters.
const canGet = (board: Board, reply: Move, at: Square, wanted: number, by?: Square) => {
  const isPawn = board.at(at)?.side !== board.turn;
  return once(board, reply, () => gets(board, reply.from === at ? reply.to : at, wanted, isPawn, by));
};
const gets = (board: Board, now: Square, wanted: number, isPawn: boolean, by?: Square) => {
  const gain = wanted - leadOf(board);
  if (isPawn) return board.moves().some(move => move.from === now && move.promotion === QUEEN && isPrize(board, move, gain));
  return takersOf(board, now).some(take => (by === undefined || take.from === by) && isPrize(board, take, gain));
};
// Whether each reply leaves at least one of the pieces on these squares to be got by the very next move.
const cantSave = (board: Board, targets: readonly Square[], wanted: number) => {
  const replies = board.moves();
  return replies.length > 0 && replies.every(reply => targets.some(at => canGet(board, reply, at, wanted)));
};

/**
 * What is true of the line's first move and worth saying, most important first. The board is left alone.
 *
 * Each gain is proved by trying every reply for two, three and four half-moves, and then all the captures. That a swap is
 * even, or a piece in danger or out of it, is tried for five as well. The line has to bear it out too: played to its end, with
 * whatever can still be taken there taken, it must leave the mover ahead by as much as the fact says. So an idea such as
 * a fork counts when it wins at least a pawn both ways. What claims to win nothing, such as castling, has to cost nothing
 * for five half-moves, whatever the reply, but answers only for the start of the line: a pawn that goes ten moves later
 * says nothing about it. A line that ends in the mover being mated has nothing to say for it but that no other move is
 * legal.
 */
export const factsOf = (board: Board, line: Line): Fact[] => {
  const [move, answer] = line.moves, facts: Fact[] = [], before = board.clone();
  if (!move) return facts;
  const after = board.clone();
  after.make(move);
  const {from, to} = move, me = before.turn, them = otherSide(me), mover = before.at(from), piece = after.at(to);
  if (!mover || !piece) return facts;
  const lead = leadOf(before), checked = before.inCheck(), victim = victimOf(before, move), prey = taken(before, move);

  // What so much of the line leaves the mover with, once whatever can still be taken has been.
  const leftBy = (moves: readonly Move[]) => {
    if (line.mate !== null && line.mate < 0) return -BEYOND;
    const last = board.clone();
    for (const each of moves) last.make(each);
    return settle(last, leadOf(last), 0, -BEYOND, BEYOND, last.turn === me) * (last.turn === me ? 1 : -1) - lead;
  };
  const kept = leftBy(line.moves);
  // Looking this far takes a while, so it is asked only once there is something to say.
  let isEven: boolean | undefined;
  const costsNothing = () => isEven ??= leftBy(line.moves.slice(0, CLOSELY)) >= 0 && lasts(before, move, 0);
  const comesOut = remembered((gain: number) => kept >= gain && nets(before, move, gain));
  // What the mover could gain without this move is no credit to it.
  const owes = () => ifPassed(before, true, () => -settle(before, -lead, 2, -lead - 1, -lead, false) < lead + 1);
  // A check only puts a capture off, so a piece isn't safe because of one.
  const isSafe = remembered((at: Square) => !mayWin(after, at)
    && (!after.inCheck() || after.attackers(at, them).every(by => takersOf(after, at).some(reply => reply.from === by))));

  if (isMate(after)) facts.push({kind: 'mate', in: 1});
  else if (line.mate !== null && line.mate > 1 && line.mate <= FARTHEST && falls(after, line.mate - 1, {count: PATIENCE})) {
    facts.push({kind: 'mate', in: line.mate});
  }

  if (ifPassed(before, false, () => matesIn(before).length > 0) && !matesIn(after).length && kept > -BEYOND) facts.push({kind: 'stops-mate'});

  const {points: owed, loss} = lastLoss(before), gains: Fact[] = [], rescues: {fact: Fact; worth: number}[] = [];
  if (move.promotion && comesOut(1)) gains.push({kind: 'promotes', piece: move.promotion, on: to});
  if (prey && comesOut(1)) {
    // Whatever more it wins, what follows a loss is a return for it.
    const isAhead = comesOut(owed + 1), isWon = isMore(before, move) || isFree(before, line.moves, POINTS[prey]);
    if (isWon || loss?.by === victim) gains.push({kind: isAhead && !loss ? 'wins' : 'takes', piece: prey, on: victim});
    else if (isAhead && owes()) gains.push({kind: 'swaps-well'});
  }

  if (checked) {
    if (comesOut(0) && !isCostly(after, answer)) rescues.push({fact: {kind: 'saves', piece: KING, from: before.kingOf(me)}, worth: 0});
  } else if (kept > -BEYOND) {
    const threatened = (at: Square) => ifPassed(before, false, () => canWin(before, at, lasts));
    if (mover.kind !== KING && threatened(from) && isSafe(to)) {
      rescues.push({fact: {kind: 'saves', piece: mover.kind, from}, worth: POINTS[mover.kind]});
    }
    let worst: Square = -1;
    for (let at = 0; at < 64; at++) {
      const own = before.at(at);
      if (own?.side !== me || own.kind === KING || after.codes[at] !== before.codes[at]) continue;
      if (worst >= 0 && POINTS[own.kind] <= POINTS[before.codes[worst] & 7]) continue;
      if (before.attackers(at, them).length && threatened(at) && isSafe(at)) worst = at;
    }
    const spared = worst < 0 ? null : before.at(worst);
    // Giving up the moved piece instead would be no rescue, nor is it one if the danger is only put off.
    if (spared && isSafe(to) && surely(() => !takersOf(after, worst).some(take => netsAt(after, take, 1, LONGER)))) {
      rescues.push({fact: {kind: 'stops-loss', piece: spared.kind, on: worst}, worth: POINTS[spared.kind]});
    }
  }
  // What matters more is said first: a queen out of danger before the pawn it takes on the way.
  const prize = (prey ? POINTS[prey] : 0) + (move.promotion ? POINTS[move.promotion] - 1 : 0);
  rescues.sort((a, b) => b.worth - a.worth);
  facts.push(...rescues.filter(({worth}) => worth > prize).map(({fact}) => fact), ...gains,
    ...rescues.filter(({worth}) => worth <= prize).map(({fact}) => fact));

  // What the piece does where it lands is beside the point if the line has it taken there at once.
  const isTaken = answer !== undefined && victimOf(after, answer) === to, king = after.kingOf(them);
  // Held in front of its own king, it only seems to attack what it may not take.
  const mayTake = (at: Square) => { after.pass(); const may = takersOf(after, at).some(take => take.from === to); after.unmake(); return may; };
  const aims = aimsOf(after, to).filter(at => at === king || mayTake(at)), targets = aims.slice(0, 3);
  // It is a fork only if two of them are worth this piece's while.
  const isPrey = (at: Square) => at === king || (after.inCheck() ? after.moves().some(reply => canGet(after, reply, at, lead + 1, to)) : ifPassed(after, false, () => gets(after, at, lead + 1, false, to)));
  if (targets.length > 1 && comesOut(1) && cantSave(after, targets, lead + 1) && !ifPassed(before, false, () => cantSave(before, targets, lead + 1)) && targets.filter(isPrey).length > 1) {
    facts.push({kind: 'fork', by: to, targets});
  }
  const seen = isTaken ? [] : linesUp(before, after, move, () => comesOut(1) && owes());
  seen.push(...uncovers(before, after, move, () => comesOut(1)));
  if (seen.length && costsNothing()) facts.push(...seen);

  // A threat is an empty one if the piece that makes it can be swapped off at once.
  if (!after.inCheck() && !takersOf(after, to).some(reply => mayNet(after, reply, 0))) {
    const on = aims.find(at => ifPassed(after, false, () => canWin(after, at)) && !mayWin(before, at)), target = on === undefined ? null : after.at(on);
    // To take what has just taken as much would be no more than a return.
    if (on !== undefined && target && !(loss?.by === on && POINTS[target.kind] <= owed) && costsNothing()) facts.push({kind: 'threatens', piece: target.kind, on});
  }
  const choices = before.moves(), others = choices.filter(other => other.from !== from || other.to !== to || other.promotion !== move.promotion);
  // To speak for every other move takes a longer look at each. If that takes too long, the claim is dropped.
  const noneNets = (gain: number) => surely(() => [...PLIES, LONGER].every(plies => others.every(other => looked < limit && !netsAt(before, other, gain, plies))), THOROUGH);
  if (!others.length) facts.push({kind: 'only', why: 'legal'});
  else if (comesOut(0)) { if (noneNets(0) && surely(() => netsAt(before, move, 0, LONGER))) facts.push({kind: 'only', why: 'safe'}); }
  else if (kept > -BEYOND && !mayNet(before, move, 0) && noneNets(0) && surely(() => !netsAt(before, move, 0, LONGER))) facts.push({kind: 'loses-anyway'});
  if (line.mate !== null && line.mate < 0 && -line.mate <= FARTHEST && falls(before, -line.mate, {count: PATIENCE})) {
    facts.push({kind: 'falls', in: -line.mate});
  }

  // They needn't take back at once for it to be a swap, as long as they could.
  const isSwap = () => prey !== null && takersOf(after, to).some(back => nets(after, back, POINTS[prey]));
  if (!prey && !move.promotion && comesOut(owed + 1)) facts.push(...soon(before, after, me, lead + owed + 1));
  if (prey && prey !== PAWN && POINTS[prey] === POINTS[mover.kind] && lead > 1 && isSwap() && !mayNet(before, move, 1) && costsNothing()) {
    facts.push({kind: 'trades-ahead', piece: prey});
  }

  const quiet: Fact[] = [];
  if (mover.kind === KING && Math.abs(to - from) === 2) quiet.push({kind: 'castles'});
  // A pawn that is swapped off in the middle has done something there, and has let out what was behind it. Other pieces haven't.
  const lasting = aimsAt(before, after, move, mover.kind, piece.kind).filter(({kind}) => !isTaken || kind === 'centre' || kind === 'frees');
  if (lasting.length && isSafe(to)) quiet.push(...lasting);
  if (prey && !move.promotion && POINTS[prey] === POINTS[mover.kind] && isSwap() && !mayNet(before, move, 1)
    && surely(() => !netsAt(before, move, 1, LONGER))) {
    quiet.push({kind: 'swaps', piece: prey});
  }
  if (quiet.length && costsNothing()) facts.push(...quiet);
  return facts;
};

// What a quiet move is sure to get next, whatever the reply, that it couldn't have been sure of without it: the most
// valuable piece there is, or a queen.
const soon = (before: Board, after: Board, me: Side, wanted: number): Fact[] => {
  const isNew = (at: Square) => cantSave(after, [at], wanted) && !ifPassed(before, false, () => cantSave(before, [at], wanted));
  const squares = Array.from({length: 64}, (_, at) => at), last = me ? 1 : 6;
  const theirs = squares.filter(at => after.at(at)?.side === otherSide(me) && at !== after.kingOf(otherSide(me)));
  const at = theirs.sort((a, b) => POINTS[after.codes[b] & 7] - POINTS[after.codes[a] & 7]).find(isNew), piece = at === undefined ? null : after.at(at);
  const pawn = squares.find(from => after.at(from)?.side === me && after.at(from)?.kind === PAWN && from >> 3 === last && isNew(from));
  const facts: Fact[] = pawn === undefined ? [] : [{kind: 'queens-soon', on: pawn}];
  if (at !== undefined && piece) facts.push({kind: 'wins-soon', piece: piece.kind, on: at});
  return facts;
};

// Whether every move by which the piece in front leaves the line loses something, because the one behind can then be
// taken. It must have such a move, unless their king is behind it and forbids them all.
const isHeld = (after: Board, by: Square, front: Square, behind: Square, ray: readonly Square[]) => {
  // Taking the piece that holds it is a way off the line too, unless their king is behind, when it stays between them.
  const wanted = 1 - leadOf(after), pinned = (after.codes[behind] & 7) === KING;
  const leaves = after.moves().filter(reply => reply.from === front && !ray.includes(reply.to) && !(pinned && reply.to === by));
  if (!leaves.length) return pinned;
  return leaves.every(reply => once(after, reply, () => after.moves().some(take =>
    take.from === by && take.to === behind && winsPiece(after, take) && nets(after, take, 1)
      && once(after, take, () => -settle(after, leadOf(after), 1, -wanted, 1 - wanted, false)) >= wanted)));
};

// Two of their pieces in line with the moved one, which attacks the nearer.
const linesUp = (before: Board, after: Board, {from, to}: Move, wins: () => boolean): Fact[] => {
  const facts: Fact[] = [], piece = after.at(to), kind = piece?.kind;
  if (!piece || kind !== BISHOP && kind !== ROOK && kind !== QUEEN) return facts;
  const worth = (at: Square) => (after.codes[at] & 7) === KING ? BEYOND : POINTS[after.codes[at] & 7];
  RAYS[to].forEach((ray, direction) => {
    if (direction < 4 ? kind === BISHOP : kind === ROOK) return;
    const [front, behind] = ray.filter(at => after.at(at));
    if (front === undefined || behind === undefined || after.at(front)?.side === piece.side || after.at(behind)?.side === piece.side) return;
    if ((after.codes[front] & 7) === PAWN || (after.codes[behind] & 7) === PAWN || attacks(before, from, front) && ray.includes(from)) return;
    const pins = worth(front) < worth(behind);
    if ((pins || wins()) && isHeld(after, to, front, behind, ray)) facts.push({kind: pins ? 'pin' : 'skewer', by: to, front, behind});
  });
  return facts;
};

// A piece of the mover's that attacks something only now that the moved one has left the line between them.
const uncovers = (before: Board, after: Board, {from, to}: Move, wins: () => boolean): Fact[] => {
  const facts: Fact[] = [], me = before.turn;
  RAYS[from].forEach((ray, direction) => {
    const by = ray.find(at => after.at(at)), piece = by === undefined ? null : after.at(by);
    if (by === undefined || by === to || piece?.side !== me || piece.kind === KING || piece.kind === PAWN || piece.kind === KNIGHT) return;
    // The opposite direction is the next in the list or the one before, or for diagonals the third from it.
    const back = RAYS[from][direction < 4 ? direction ^ 1 : 11 - direction], target = back.find(at => after.at(at));
    if (target === undefined || after.at(target)?.side === me || !attacks(after, by, target)) return;
    const real = after.kingOf(otherSide(me)) === target || (after.inCheck() ? wins() : ifPassed(after, false, () => canWin(after, target)));
    if (real) facts.push({kind: 'discovers', by, target});
  });
  return facts;
};
