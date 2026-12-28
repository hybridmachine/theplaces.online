import {BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, pack} from './board.ts';
import type {Board, Kind, Move, Packed, Side, Square} from './board.ts';
import {taken} from './game.ts';
import {RAYS} from './geometry.ts';
import type {Line} from './search.ts';

/**
 * Something proved about a move. Squares are those of the position after it, except for a piece that it takes or moves,
 * which is named where it stood.
 *
 * `takes` is a capture that may do no more than win back what was just lost, so nobody should call it a gain. `only` is
 * a move with no equal: the only legal one, the only one that loses nothing, or, when all of them lose something, one that
 * loses no more than any other. `swaps-well` is a capture that gains by all that follows it, but not by the piece it takes.
 * `wins-soon` is a quiet move after which something falls whatever the reply. `corners` is
 * a check with few answers. `open-file` is a rook's move to a file with no pawns, or none of its own.
 */
export type Fact =
  | {kind: 'mate'; in: number} | {kind: 'wins' | 'takes' | 'promotes'; piece: Kind; on: Square} | {kind: 'saves'; piece: Kind; from: Square}
  | {kind: 'stops-mate'} | {kind: 'stops-loss'; piece: Kind; on: Square} | {kind: 'threatens'; piece: Kind; on: Square}
  | {kind: 'fork'; by: Square; targets: Square[]} | {kind: 'pin' | 'skewer'; by: Square; front: Square; behind: Square}
  | {kind: 'discovers'; by: Square; target: Square} | {kind: 'develops'; piece: Kind; from: Square}
  | {kind: 'castles'} | {kind: 'centre'; square: Square} | {kind: 'open-file'; file: number}
  | {kind: 'passed-pawn'; square: Square} | {kind: 'trades-ahead'; piece: Kind}
  | {kind: 'only'; why: 'legal' | 'safe' | 'least'} | {kind: 'swaps-well'} | {kind: 'wins-soon'} | {kind: 'corners'; replies: number} | {kind: 'frees'; piece: Kind; on: Square}
  | {kind: 'room'; piece: Kind; from: Square} | {kind: 'king-walks'; to: Square};

/** What each kind of piece is worth in pawns, as a beginner is taught it. */
export const POINTS = [0, 1, 3, 3, 5, 9, 0];
const BEYOND = 1000;                         // a lead no pieces could give: mate
// How many half-moves are tried in full after a move, before only captures are. A gain has to show at both depths, so
// that it doesn't rest on who has the last word.
const PLIES = [2, 3], LONGER = 4;
const MOST = 12;                             // the greatest loss that is still weighed against others
/** The longest mate looked for, in moves, and how many positions that may take. */
export const FARTHEST = 4, PATIENCE = 20_000;
const THOROUGH = 60_000;                      // positions that may be looked at before giving up on what every other move does
const CROWDED = 8;                           // pieces, other than pawns and kings, below which the middle of the board is no aim
const FEW = 4;                               // and the most with which a king is wanted in the middle
const NEARING = 4;                           // and the most steps a pawn may still have to go to be worth it
const CORNERED = 3;                          // the most answers to a check that leave little choice
const ROOMIER = 4;                           // how many more squares are worth a mention, if they are twice as many

const otherSide = (side: Side): Side => side ? 0 : 1;

/** How far ahead the side to move is, in pawns. */
export const leadOf = ({codes, turn}: Board) => {
  let sum = 0;
  for (let at = 0; at < 64; at++) sum += codes[at] < 8 ? POINTS[codes[at]] : -POINTS[codes[at] - 8];
  return turn ? -sum : sum;
};

/** The square of the piece the move takes, or -1. En passant takes one that isn't where the pawn lands. */
export const victimOf = (board: Board, move: Move): Square =>
  !taken(board, move) ? -1 : board.at(move.to) ? move.to : move.to + (board.turn ? 8 : -8);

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
const weighed = new Int32Array(4096);
// Positions looked at so far, for whoever wants to stop after so many.
let looked = 0;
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
  looked++;
  const checked = board.inCheck(), stuck = ours ? Math.min(0, lead) : Math.max(0, lead);
  let best = -BEYOND, end = start;
  if (plies || checked) {
    const all = board.moves();
    if (!all.length) return checked ? -BEYOND : stuck;
    for (const move of all) weighed[end++] = pack(move);
  } else {
    if (isBare(board) && !board.moves().length) return stuck;
    if (lead >= high) return lead;
    best = lead;
    end = board.captures(weighed, start);
  }
  for (let next = start; next < end && best < high; next++) {
    // The greatest gain first, as it is likeliest to settle the matter.
    let top = next;
    for (let at = next + 1; at < end; at++) if (gainOf(board, weighed[at]) > gainOf(board, weighed[top])) top = at;
    const move = weighed[top], gain = gainOf(board, move);
    weighed[top] = weighed[next];
    weighed[next] = move;
    if (!board.legal(move, checked)) continue;
    board.advance(move);
    best = Math.max(best, -settle(board, -lead - gain, Math.max(0, plies - 1), -high, -Math.max(low, best), !ours, end));
    board.unmake();
  }
  return best;
};

const netsAt = (board: Board, move: Move, gain: number, plies: number) => {
  const wanted = leadOf(board) + gain;
  return once(board, move, () => -settle(board, leadOf(board), plies, -wanted, 1 - wanted, false)) >= wanted;
};
/** Whether the move leaves its side at least `gain` pawns better off than before it, whatever the other side answers. */
export const nets = (board: Board, move: Move, gain: number) => PLIES.every(plies => netsAt(board, move, gain, plies));
// Whether it seems to as far as either depth can tell. When this fails, the move surely gains no such thing.
const mayNet = (board: Board, move: Move, gain: number) => PLIES.some(plies => netsAt(board, move, gain, plies));

/** The moves that take the piece on `at`. */
export const takersOf = (board: Board, at: Square) => board.moves().filter(move => victimOf(board, move) === at);
// Whether the capture is more than a swap: the taker is worth less, or nothing can take it. Otherwise what is gained may
// be some other piece, and to say that this one was won would mislead.
const isMore = (board: Board, take: Move) => POINTS[board.codes[take.from] & 7] < POINTS[taken(board, take) ?? PAWN]
  || once(board, take, () => !takersOf(board, take.to).length);
// Whether the side to move could win the piece on `at`.
const canWin = (board: Board, at: Square) => takersOf(board, at).some(move =>
  nets(board, move, 1) && (isMore(board, move) || nets(board, move, POINTS[taken(board, move) ?? PAWN])));
// Whether taking it might leave that side better off in any way at all.
const mayWin = (board: Board, at: Square) => takersOf(board, at).some(move => mayNet(board, move, 1));

/** Whether the capture can be answered by one on the same square that loses nothing by it. */
export const canTakeBack = (board: Board, capture: Move) =>
  once(board, capture, () => takersOf(board, capture.to).some(back => nets(board, back, 0)));

/**
 * Whether the move, a capture, costs its side nothing it would notice: neither what took the piece nor whatever the line
 * expects to be taken next is lost without being taken back.
 */
export const isFree = (board: Board, [move, answer]: readonly Move[], worth: number) => nets(board, move, worth)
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

/** Whether the piece on `by` attacks the square. */
export const attacks = (board: Board, by: Square, on: Square) => {
  const piece = board.at(by);
  return piece !== null && board.attackers(on, piece.side).includes(by);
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

/** The piece the other side has just taken where the move goes, if the board remembers how it got here. */
export const justLost = (board: Board, {to}: Move): Kind | null | undefined => {
  const past = board.clone();
  try { past.unmake(); } catch { return undefined; }
  const piece = past.at(to);
  return piece?.side === board.turn ? piece.kind : null;
};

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

const HOMES: Partial<Record<Kind, readonly number[]>> = {[KNIGHT]: [1, 6], [BISHOP]: [2, 5]};

/**
 * What is true of the line's first move and worth saying, most important first. The board is left alone.
 *
 * Each gain is proved by trying every reply, every answer to that, and then all the captures. The line has to bear it
 * out too: played to its end, with whatever can still be taken there taken, it must leave the mover ahead by as much as
 * the fact says. So an idea such as a fork counts when it wins at least a pawn both ways, and an aim such as castling
 * when it costs nothing. A line that ends in the mover being mated has nothing to say for it but that no other move is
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

  const last = board.clone();
  for (const each of line.moves) last.make(each);
  const settled = settle(last, leadOf(last), 0, -BEYOND, BEYOND, last.turn === me) * (last.turn === me ? 1 : -1);
  const kept = line.mate !== null && line.mate < 0 ? -BEYOND : settled - lead;
  const comesOut = (gain: number) => kept >= gain && nets(before, move, gain);
  // What the mover could gain without this move is no credit to it.
  const owes = () => ifPassed(before, true, () => -settle(before, -lead, 2, -lead - 1, -lead, false) < lead + 1);
  // A check only puts a capture off, so a piece isn't safe because of one.
  const isSafe = (at: Square) => !mayWin(after, at)
    && (!after.inCheck() || after.attackers(at, them).every(by => takersOf(after, at).some(reply => reply.from === by)));

  if (isMate(after)) facts.push({kind: 'mate', in: 1});
  else if (line.mate !== null && line.mate > 1 && line.mate <= FARTHEST && falls(after, line.mate - 1, {count: PATIENCE})) {
    facts.push({kind: 'mate', in: line.mate});
  }

  if (ifPassed(before, false, () => matesIn(before).length > 0) && !matesIn(after).length && kept > -BEYOND) facts.push({kind: 'stops-mate'});

  if (move.promotion && comesOut(1)) facts.push({kind: 'promotes', piece: move.promotion, on: to});
  if (prey && comesOut(1)) {
    // A board without a past can't say what was just lost, so being behind counts against it.
    const lost = justLost(before, move), owed = lost === undefined ? lead < 0 : lost !== null && !nets(before, move, POINTS[lost] + 1);
    const isWon = owed && lost || isMore(before, move) || isFree(before, line.moves, POINTS[prey]);
    if (isWon) facts.push({kind: owed ? 'takes' : 'wins', piece: prey, on: victim});
    else if (owes()) facts.push({kind: 'swaps-well'});
  }

  if (checked) {
    if (comesOut(0) && !isCostly(after, answer)) facts.push({kind: 'saves', piece: KING, from: before.kingOf(me)});
  } else if (kept > -BEYOND) {
    const threatened = (at: Square) => ifPassed(before, false, () => canWin(before, at));
    if (mover.kind !== KING && threatened(from) && isSafe(to)) facts.push({kind: 'saves', piece: mover.kind, from});
    let worst: Square = -1;
    for (let at = 0; at < 64; at++) {
      const own = before.at(at);
      if (own?.side !== me || own.kind === KING || after.codes[at] !== before.codes[at]) continue;
      if (worst >= 0 && POINTS[own.kind] <= POINTS[before.codes[worst] & 7]) continue;
      if (before.attackers(at, them).length && threatened(at) && isSafe(at)) worst = at;
    }
    const spared = worst < 0 ? null : before.at(worst);
    // Giving up the moved piece instead would be no rescue.
    if (spared && isSafe(to)) facts.push({kind: 'stops-loss', piece: spared.kind, on: worst});
  }

  // What the piece does where it lands is beside the point if the line has it taken there at once.
  const isTaken = answer !== undefined && victimOf(after, answer) === to, aims = aimsOf(after, to);
  if (aims.length > 1 && comesOut(1) && owes()) facts.push({kind: 'fork', by: to, targets: aims.slice(0, 3)});
  if (comesOut(0)) {
    if (!isTaken) facts.push(...linesUp(before, after, move, () => comesOut(1) && owes()));
    facts.push(...uncovers(before, after, move, () => comesOut(1)));
  }

  // A threat is an empty one if the piece that makes it can be swapped off at once.
  if (comesOut(0) && !after.inCheck() && !takersOf(after, to).some(reply => mayNet(after, reply, 0))) {
    const on = aims.find(at => ifPassed(after, false, () => canWin(after, at)) && !mayWin(before, at)), target = on === undefined ? null : after.at(on);
    if (on !== undefined && target) facts.push({kind: 'threatens', piece: target.kind, on});
  }
  const choices = before.moves(), others = choices.filter(other => other.from !== from || other.to !== to || other.promotion !== move.promotion);
  // To speak for every other move takes a longer look at each. If that takes too long, the claim is dropped.
  const noneNets = (gain: number) => {
    const stop = looked + THOROUGH;
    return [...PLIES, LONGER].every(plies => others.every(other => looked < stop && !netsAt(before, other, gain, plies)));
  };
  if (!others.length) facts.push({kind: 'only', why: 'legal'});
  else if (comesOut(0)) { if (noneNets(0) && netsAt(before, move, 0, LONGER)) facts.push({kind: 'only', why: 'safe'}); }
  else if (kept > -BEYOND && !mayNet(before, move, 0)) {
    let loss = 1;
    while (loss < MOST && !nets(before, move, -loss)) loss++;
    if (loss < MOST && noneNets(1 - loss) && !mayNet(before, move, 1 - loss)) facts.push({kind: 'only', why: 'least'});
  }
  if (!prey && !move.promotion && comesOut(1) && owes()) facts.push({kind: 'wins-soon'});
  if (prey && prey !== PAWN && POINTS[prey] === POINTS[mover.kind] && lead > 1 && comesOut(0) && !mayNet(before, move, 1)
    && (answer ? answer.to === to : takersOf(after, to).length > 0)) facts.push({kind: 'trades-ahead', piece: prey});

  if (after.inCheck() && !isTaken && comesOut(0)) {
    const replies = after.moves().length;
    if (replies && replies <= CORNERED) facts.push({kind: 'corners', replies});
  }

  if (kept < 0) return facts;
  if (mover.kind === KING && Math.abs(to - from) === 2) facts.push({kind: 'castles'});
  if (isSafe(to) && !isTaken) facts.push(...aimsAt(before, after, move, mover.kind, piece.kind));
  return facts;
};

// What a quiet move is good for. None of it wins anything.
const aimsAt = (before: Board, after: Board, {from, to}: Move, kind: Kind, now: Kind): Fact[] => {
  const facts: Fact[] = [], me = before.turn, room = reachOf(after, to), had = reachOf(before, from);
  const isHome = (at: Square, piece: Kind) => HOMES[piece]?.includes(me ? at - 56 : at);
  const men = Array.from(after.codes).filter(code => code & 7 && (code & 7) !== PAWN && (code & 7) !== KING).length;
  if (now === PAWN && isPassed(after, to, me) && (me ? to >> 3 : 7 - (to >> 3)) <= NEARING) facts.push({kind: 'passed-pawn', square: to});
  if (isHome(from, kind) && room > had) facts.push({kind: 'develops', piece: kind, from});
  if (now === PAWN && [27, 28, 35, 36].includes(to) && men >= CROWDED) facts.push({kind: 'centre', square: to});
  if (now === ROOK && isClear(after, to & 7, me) && !isClear(before, from & 7, me)) facts.push({kind: 'open-file', file: to & 7});
  if (kind === PAWN) {
    for (let at = 0; at < 64; at++) {
      const own = after.at(at);
      if (own?.side !== me || own.kind !== BISHOP || !isHome(at, BISHOP)) continue;
      if (!reachOf(before, at) && reachOf(after, at)) facts.push({kind: 'frees', piece: BISHOP, on: at});
    }
  }
  if (kind === KING && men <= FEW && !isAlone(after, me) && fromMiddle(to) < fromMiddle(from)) facts.push({kind: 'king-walks', to});
  if ((kind === KNIGHT || kind === BISHOP || kind === ROOK) && room >= had * 2 && room >= had + ROOMIER) facts.push({kind: 'room', piece: kind, from});
  return facts;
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

// Whether every move by which the piece in front leaves the line loses something, because the one behind can then be
// taken. It must have such a move, unless their king is behind it and forbids them all.
const isHeld = (after: Board, by: Square, front: Square, behind: Square, ray: readonly Square[]) => {
  // Taking the piece that holds it is a way off the line too, unless their king is behind, when it stays between them.
  const wanted = 1 - leadOf(after), pinned = (after.codes[behind] & 7) === KING;
  const leaves = after.moves().filter(reply => reply.from === front && !ray.includes(reply.to) && !(pinned && reply.to === by));
  if (!leaves.length) return pinned;
  return leaves.every(reply => once(after, reply, () => after.moves().some(take =>
    take.from === by && take.to === behind && nets(after, take, 1) && once(after, take, () => -settle(after, leadOf(after), 1, -wanted, 1 - wanted, false)) >= wanted)));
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
