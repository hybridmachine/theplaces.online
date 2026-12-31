import {KING, KNIGHT, BISHOP, ROOK, QUEEN, PAWN, nameOf, square} from '../shared/chess/board.ts';
import type {Board, Kind, Move, Side, Square} from '../shared/chess/board.ts';
import type {Fact} from '../shared/chess/facts.ts';
import type {Line} from '../shared/chess/search.ts';

/**
 * Judges what the swallow says by playing the moves out. It shares only the rules of `Board` with the code it judges, and
 * the shapes of what it is given: the count of the pieces, the search and the geometry here are its own. A gain is
 * proved when no reply undoes it.
 */

// What a beginner is taught the pieces are worth, in pawns.
const VALUE: Record<Kind, number> = {[PAWN]: 1, [KNIGHT]: 3, [BISHOP]: 3, [ROOK]: 5, [QUEEN]: 9, [KING]: 0};
const LOST = 1000;
const other = (side: Side): Side => side ? 0 : 1;

/** How many pawns' worth `side` has beyond the other. */
export const lead = (board: Board, side: Side) => {
  let sum = 0;
  for (let at = 0; at < 64; at++) {
    const piece = board.at(at);
    if (piece) sum += piece.side === side ? VALUE[piece.kind] : -VALUE[piece.kind];
  }
  return sum;
};

// The square of the piece a move takes, or -1.
export const victim = (board: Board, {from, to}: Move): Square => {
  if (board.at(to)) return to;
  return board.at(from)?.kind === PAWN && (from - to) % 8 ? (from & 56) + (to & 7) : -1;
};
const prize = (board: Board, move: Move) => {
  const at = victim(board, move), piece = at < 0 ? null : board.at(at);
  return (piece ? VALUE[piece.kind] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);
};

// The lead the side to move can be sure of: every move for `depth` half-moves, then captures and promotions until neither
// side wants more. A side in check looks at every move. A mate is a lead beyond any count. A stalemate undoes a lead, but
// it is no gain to `claimant`, the side said to have one.
const sure = (board: Board, depth: number, low: number, high: number, claimant: Side): number => {
  const moves = board.moves(), checked = board.inCheck();
  if (!moves.length) {
    const drawn = Math.min(0, lead(board, claimant));
    return checked ? -LOST : board.turn === claimant ? drawn : -drawn;
  }
  let best = -LOST;
  const every = depth > 0 || checked;
  if (!every) {
    best = lead(board, board.turn);
    if (best >= high) return best;
  }
  const order = moves.map(move => ({move, takes: prize(board, move)})).filter(({takes}) => every || takes > 0).sort((a, b) => b.takes - a.takes);
  for (const {move} of order) {
    board.make(move);
    const score = -sure(board, Math.max(0, depth - 1), -high, -Math.max(low, best), claimant);
    board.unmake();
    if (score > best) best = score;
    if (best >= high) break;
  }
  return best;
};

/** Whether making `move` leaves the mover at least `gain` better off than now, whatever is played for `depth` half-moves after it. */
export const gains = (board: Board, move: Move, gain: number, depth: number) => {
  const wanted = lead(board, board.turn) + gain;
  board.make(move);
  const answer = -sure(board, depth, -wanted, 1 - wanted, other(board.turn));
  board.unmake();
  return answer >= wanted;
};

export const mates = (board: Board, move: Move) => {
  board.make(move);
  const mate = board.inCheck() && !board.moves().length;
  board.unmake();
  return mate;
};
const checks = (board: Board, move: Move) => {
  board.make(move);
  const check = board.inCheck();
  board.unmake();
  return check;
};

// Whether the side to move can force mate within so many of its own moves. Far off, only checks are tried, which can
// miss a mate but never invent one.
export const canMate = (board: Board, within: number): boolean => {
  const moves = board.moves();
  if (within < 1) return false;
  if (moves.some(move => mates(board, move))) return true;
  return within > 1 && moves.some(move => (within === 2 || checks(board, move)) && mustFall(board, move, within - 1));
};
// Whether every reply to `move` allows mate within so many more moves.
export const mustFall = (board: Board, move: Move, within: number) => {
  board.make(move);
  const replies = board.moves();
  let falls = replies.length > 0 || board.inCheck();
  for (const reply of replies) {
    board.make(reply);
    falls = canMate(board, within);
    board.unmake();
    if (!falls) break;
  }
  board.unmake();
  return falls;
};

const sameMove = (one: Move, two: Move) => one.from === two.from && one.to === two.to && one.promotion === two.promotion;
// The captures of the piece on `at` that leave the taker better off than before.
const profits = (board: Board, at: Square, depth: number) => board.moves().filter(move => victim(board, move) === at && gains(board, move, 1, depth));
/**
 * What the mover wins on that one square, in pawns, if both sides go on taking there and nowhere else, each for as long as it pays. To be ahead by
 * as much as a piece is worth doesn't show that this piece was won: it may have been swapped, and another one lost somewhere else.
 */
export const wonThere = (board: Board, move: Move): number => prize(board, move)
  - tried(board, move, () => Math.max(0, ...board.moves().filter(back => victim(board, back) === move.to).map(back => wonThere(board, back))));
const worthTaken = (board: Board, move: Move) => VALUE[board.at(victim(board, move))?.kind ?? KING];
/** Whether the piece the move takes is won by it, there and then, or at least costs less than it is worth. */
export const isWon = (board: Board, move: Move) => isNoSwap(board, move, worthTaken(board, move)) || wonThere(board, move) >= worthTaken(board, move);
// Whether one of those wins the piece itself. A swap for something as valuable, with the gain made elsewhere, does not.
export const isPrize = (board: Board, at: Square, depth: number) => profits(board, at, depth).some(move => isWon(board, move));
export const isNoSwap = (board: Board, move: Move, worth: number) => VALUE[board.at(move.from)?.kind ?? PAWN] < worth || tried(board, move, () => !board.moves().some(back => victim(board, back) === move.to));

/** Asks `question` of the position with the turn given away, or answers false when in check, where that means nothing. */
export const ifPassed = (board: Board, question: () => boolean) => {
  if (board.inCheck()) return false;
  board.pass();
  const answer = question();
  board.unmake();
  return answer;
};

// The squares from one to another along a rank, file or diagonal, both left out; null when they share none.
const between = (from: Square, to: Square): Square[] | null => {
  const files = (to & 7) - (from & 7), ranks = (to >> 3) - (from >> 3);
  if (from === to || files && ranks && Math.abs(files) !== Math.abs(ranks)) return null;
  const step = Math.sign(files) + 8 * Math.sign(ranks), squares: Square[] = [];
  for (let at = from + step; at !== to; at += step) squares.push(at);
  return squares;
};
const lined = (one: Square, two: Square, three: Square) =>
  Boolean(between(one, three)?.includes(two));
const slides = (board: Board, at: Square, towards: Square) => {
  const kind = board.at(at)?.kind, straight = (at & 7) === (towards & 7) || at >> 3 === towards >> 3;
  return kind === QUEEN || kind === (straight ? ROOK : BISHOP);
};

/** What is on the board before the move and after it, and whose move it is. */
export interface Scene {board: Board; after: Board; move: Move; answer: Move | undefined; me: Side; them: Side; depth: number}

export const sceneOf = (board: Board, [move, answer]: readonly Move[], depth: number): Scene => {
  assertLegal(board, move);
  const after = board.clone();
  after.make(move);
  return {board: board.clone(), after, move, answer, me: board.turn, them: other(board.turn), depth};
};
const assertLegal = (board: Board, move: Move) => {
  if (!board.moves().some(legal => sameMove(legal, move))) throw new Error(`the line opens with an illegal move in ${board.fen()}`);
};

export const isThere = (board: Board, at: Square, side: Side, kind?: Kind) => {
  const piece = board.at(at);
  return piece?.side === side && (kind === undefined || piece.kind === kind);
};
export const bears = (board: Board, by: Square, on: Square) => {
  const piece = board.at(by);
  return Boolean(piece && board.attackers(on, piece.side).includes(by));
};

// They could have won the piece on `at` had the mover done nothing.
export const wasThreatened = ({board, depth}: Scene, at: Square) => ifPassed(board, () => isPrize(board, at, depth));
// Now they can't, and that isn't only because they have a check to answer first.
export const isSafe = ({after, them, depth}: Scene, at: Square) => {
  const captures = after.moves().filter(reply => victim(after, reply) === at);
  return !profits(after, at, depth).length && (!after.inCheck() || after.attackers(at, them).every(by => captures.some(({from}) => from === by)));
};
// The mover could win the piece on `at` were the other side to do nothing.
const threatens = (board: Board, at: Square, depth: number) => ifPassed(board, () => isPrize(board, at, depth));

// Every move that takes the piece in front off the line lets the mover come out ahead.
const heldInFront = ({board, after, me, depth}: Scene, by: Square, front: Square, behind: Square) => {
  const wanted = lead(board, me) + 1, isKing = after.at(behind)?.kind === KING;
  const leaves = after.moves().filter(reply => reply.from === front && !lined(by, reply.to, behind) && !(isKing && reply.to === by));
  // With their king behind there is no leaving. Otherwise a piece that has no such move proves nothing.
  if (!leaves.length) return isKing;
  return leaves.every(reply => {
    after.make(reply);
    const takes = after.moves().some(move => move.from === by && move.to === behind && isWon(after, move) && gains(after, move, 1, depth - 1))
      && sure(after, depth - 1, wanted - 1, wanted, me) >= wanted;
    after.unmake();
    return takes;
  });
};

export const passes = (board: Board, at: Square, side: Side) => {
  for (let square = 0; square < 64; square++) {
    const ahead = side ? (square >> 3) < (at >> 3) : (square >> 3) > (at >> 3);
    if (ahead && Math.abs((square & 7) - (at & 7)) < 2 && isThere(board, square, other(side), PAWN)) return false;
  }
  return !board.moves().some(move => move.to !== at && victim(board, move) === at);
};

// Whether every move lets the other side force mate within so many moves of its own.
export const isLost = (board: Board, within: number) => board.moves().every(move => {
  board.make(move);
  const mate = canMate(board, within);
  board.unmake();
  return mate;
});

// Whether no other move will do: for being legal, or for losing nothing.
const noEqual = ({board, move, depth}: Scene, why: 'legal' | 'safe') => {
  const others = board.moves().filter(other => !sameMove(other, move));
  if (why === 'legal') return !others.length;
  return gains(board, move, 0, depth) && !others.some(other => gains(board, other, 0, depth));
};
const fromMiddle = (at: Square) => Math.min(...[27, 28, 35, 36].map(one => Math.max(Math.abs((one & 7) - (at & 7)), Math.abs((one >> 3) - (at >> 3)))));
const pieces = (board: Board) => Array.from({length: 64}, (_, at) => board.at(at)?.kind).filter(kind => kind && kind !== PAWN && kind !== KING).length;

/** How far the oracle looks by default, in half-moves after the move or capture it is asked about. */
export const DEPTH = 2;

/** Whether the fact is true of the line's first move. */
export const holds = (board: Board, line: Line, fact: Fact, depth = DEPTH): boolean => {
  const scene = sceneOf(board, line.moves, depth), {after, move, me, them} = scene, mover = board.at(move.from);
  const ahead = (gain: number) => gains(scene.board, move, gain, depth);
  switch (fact.kind) {
    case 'mate': return fact.in === 1 ? mates(scene.board, move) : mustFall(scene.board, move, fact.in - 1);
    case 'stops-mate':
      return ifPassed(scene.board, () => canMate(scene.board, 1)) && !canMate(after, 1);
    case 'promotes': return move.promotion === fact.piece && move.to === fact.on && ahead(1);
    case 'wins': case 'takes':
      return isThere(board, fact.on, them, fact.piece) && victim(board, move) === fact.on && ahead(fact.kind === 'takes' ? 1 : realGain(scene))
        && (fact.kind === 'takes' || !hasLost(scene)) && (fact.kind === 'takes' || isNoSwap(scene.board, move, VALUE[fact.piece]) || isForNothing(scene));
    case 'swaps-well': return victim(board, move) >= 0 && ahead(realGain(scene));
    case 'swaps': return isEven(scene) && board.at(victim(board, move))?.kind === fact.piece;
    case 'saves':
      // A king in check may be saved by any piece; anything else saves itself.
      if (fact.piece === KING) return fact.from === board.kingOf(me) && board.inCheck() && ahead(0);
      return fact.from === move.from && mover?.kind === fact.piece && wasThreatened(scene, fact.from) && isSafe(scene, move.to);
    case 'stops-loss':
      return fact.on !== move.from && isThere(board, fact.on, me, fact.piece) && wasThreatened(scene, fact.on) && isSafe(scene, fact.on) && isSafe(scene, move.to);
    case 'fork':
      return fact.by === move.to && new Set(fact.targets).size > 1 && ahead(1) && cannotSaveAll(scene, fact.targets)
        && fact.targets.every(at => isThere(after, at, them) && bears(after, fact.by, at));
    case 'pin': case 'skewer': {
      const front = after.at(fact.front), behind = after.at(fact.behind), path = between(fact.by, fact.behind);
      if (front?.side !== them || behind?.side !== them || !path || !isThere(after, fact.by, me)) return false;
      if (path.some(at => after.at(at) && at !== fact.front) || !path.includes(fact.front) || !slides(after, fact.by, fact.front)) return false;
      const worth = (kind: Kind) => kind === KING ? LOST : VALUE[kind];
      if (fact.kind === 'pin' ? worth(front.kind) >= worth(behind.kind) : worth(front.kind) < worth(behind.kind)) return false;
      return heldInFront(scene, fact.by, fact.front, fact.behind) && ahead(fact.kind === 'pin' ? 0 : 1);
    }
    case 'discovers':
      return fact.by !== move.to && isThere(board, fact.by, me) && isThere(after, fact.target, them) && lined(fact.by, move.from, fact.target)
        && !bears(board, fact.by, fact.target) && bears(after, fact.by, fact.target) && ahead(0)
        && (after.kingOf(them) === fact.target || (after.inCheck() ? ahead(1) : threatens(after, fact.target, depth)));
    case 'only': return noEqual(scene, fact.why);
    case 'loses-anyway': return !board.moves().some(any => gains(scene.board, any, 0, depth));
    case 'falls': return isLost(scene.board, fact.in);
    case 'wins-soon': return isThere(after, fact.on, them, fact.piece) && isDoomed(scene, fact.on);
    case 'queens-soon': return isCrowned(scene, fact.on);
    default: return holdsAim(scene, line, fact);
  }
};

// The mover's lead once these moves have been played and both sides have taken what they can.
const playedOut = ({board, me}: Scene, moves: readonly Move[]) => {
  const end = board.clone();
  for (const move of moves) {
    assertLegal(end, move);
    end.make(move);
  }
  const score = sure(end, 0, -LOST, LOST, me);
  return end.turn === me ? score : -score;
};

type Aim = Extract<Fact, {kind: 'threatens' | 'trades-ahead' | 'castles' | 'develops' | 'centre' | 'open-file' | 'frees' | 'king-walks' | 'passed-pawn'}>;
const HOMES: Partial<Record<Kind, readonly number[]>> = {[KNIGHT]: [1, 6], [BISHOP]: [2, 5]};

const holdsAim = (scene: Scene, line: Line, fact: Aim): boolean => {
  const {board, after, move, me, them, depth} = scene, mover = board.at(move.from);
  // An aim is no reason for a move that loses something, whether to any reply or in the next two moves of the line.
  if (playedOut(scene, line.moves.slice(0, 4)) < lead(board, me) || !gains(board, move, 0, depth)) return false;
  switch (fact.kind) {
    case 'threatens':
      return isThere(after, fact.on, them, fact.piece) && threatens(after, fact.on, depth)
        && !profits(board, fact.on, depth).length && !isPaidFor(scene, fact.on);
    case 'trades-ahead': {
      const taken = board.at(move.to), back = after.moves().filter(reply => reply.to === move.to);
      return lead(board, me) > 0 && taken?.side === them && taken.kind === fact.piece && mover !== null && fact.piece !== PAWN
        && VALUE[mover.kind] === VALUE[taken.kind] && back.length > 0 && !gains(board, move, 1, depth);
    }
    case 'castles': return mover?.kind === KING && Math.abs(move.to - move.from) === 2;
    case 'develops':
      return mover?.kind === fact.piece && move.from === fact.from
        && Boolean(HOMES[fact.piece]?.includes(me ? move.from - 56 : move.from)) && reach(after, move.to, me) > reach(board, move.from, me);
    case 'centre': return fact.square === move.to && [27, 28, 35, 36].includes(fact.square) && isThere(after, fact.square, me, PAWN);
    case 'open-file': return rookFile(scene) === fact.file && !pawnsOn(after, fact.file, me);
    case 'frees':
      return isThere(board, fact.on, me, fact.piece) && fact.on !== move.from && !reach(board, fact.on, me) && reach(after, fact.on, me) > 0;
    case 'king-walks': return mover?.kind === KING && move.to === fact.to && pieces(after) <= 4 && fromMiddle(move.to) < fromMiddle(move.from);
    case 'passed-pawn':
      return isThere(after, fact.square, me, PAWN) && passes(after, fact.square, me)
        && (fact.square === move.to || !passes(board, fact.square, me));
  }
};

// How many squares the piece could move to or take on, whatever that did to its king.
export const reach = (board: Board, at: Square, side: Side) =>
  Array.from({length: 64}, (_, to) => to).filter(to => bears(board, at, to) && board.at(to)?.side !== side).length;

export const NAMES: Record<string, Kind> = {pawn: PAWN, knight: KNIGHT, bishop: BISHOP, rook: ROOK, queen: QUEEN, king: KING};
export const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

const named = (board: Board, side: Side, piece: string, on: string) => isThere(board, square(on), side, NAMES[piece]);
const isMoved = ({after, me, move}: Scene, piece: string) => isThere(after, move.to, me, NAMES[piece]);
const takesOn = ({board, move, them}: Scene, piece: string, on: string) =>
  named(board, them, piece, on) && victim(board, move) === square(on);
export const tried = <T>(board: Board, move: Move, question: () => T): T => {
  board.make(move);
  const answer = question();
  board.unmake();
  return answer;
};

// "their king, their queen on d8 and their rook on a8", as squares; null when one of them isn't there.
const listed = (board: Board, side: Side, list: string): Square[] | null => {
  const found = [...list.matchAll(/(?:their|your) (\w+)(?: on (\w\d))?/g)]
    .map(([, piece, on]) => ({piece, at: piece === 'king' ? board.kingOf(side) : square(on)}));
  return found.every(({piece, at}) => isThere(board, at, side, NAMES[piece])) ? found.map(({at}) => at) : null;
};

// The replies that take the named piece of theirs from one square to another.
const repliesOf = ({after, them}: Scene, piece: string, from: string, to: string) => named(after, them, piece, from)
  ? after.moves().filter(move => move.from === square(from) && move.to === square(to)) : [];

// The replies in which the named piece of theirs takes what stands on `on`.
const takersOf = ({after, them}: Scene, piece: string, from: string, on: string) => named(after, them, piece, from)
  ? after.moves().filter(move => move.from === square(from) && victim(after, move) === square(on)) : [];

// Whether their piece on `at` has just taken something worth no less than itself.
const isPaidFor = (scene: Scene, at: Square) => {
  const past = scene.board.clone(), piece = scene.board.at(at), lost = setBack(scene);
  if (!piece || lost === undefined) return false;
  past.unmake();
  return !isThere(past, at, scene.them) && lost >= VALUE[piece.kind];
};
// How much worse off the last move before this one left the mover, all the pieces counted; undefined when the board
// remembers none.
const setBack = ({board, me}: Scene) => {
  const past = board.clone();
  try { past.unmake(); } catch { return undefined; }
  return lead(past, me) - lead(board, me);
};
// The least that counts as a gain: more than was lost a moment ago. A side that is behind, on a board that
// remembers nothing, may have lost anything.
const realGain = (scene: Scene) => 1 + (setBack(scene) ?? (lead(scene.board, scene.me) < 0 ? LOST : 0));

// Whether the last move before this one took a piece of the mover's. What is taken next is then some return for it, never free.
const hasLost = ({board, me}: Scene) => {
  const past = board.clone(), count = (one: Board) => Array.from({length: 64}, (_, at) => at).filter(at => isThere(one, at, me)).length;
  try { past.unmake(); } catch { return false; }
  return count(past) > count(board);
};
// The scene looked at from far enough ahead to call a swap even or a piece safe. Nearer than this, too many turn out not to be.
// It is slow, so only the sentences that say so ask for it, and `holds` doesn't.
export const further = (scene: Scene): Scene => ({...scene, depth: Math.max(scene.depth, 5)});

// Whether their piece on `at` can be won after this reply, wherever it has gone, by a capture that is itself the gain.
const isLostAfter = (scene: Scene, reply: Move, at: Square, gain: number) => tried(scene.after, reply, () => {
  const {after, board, me, them, depth} = scene, now = reply.from === at ? reply.to : at, piece = after.at(now);
  if (piece?.side !== them) return false;
  const need = lead(board, me) + gain - lead(after, me);
  return after.moves().some(take => victim(after, take) === now && prize(after, take) >= need && gains(after, take, Math.max(1, need), depth) && isWon(after, take));
});
export const cannotSaveAll = (scene: Scene, targets: readonly Square[]) => {
  const replies = scene.after.moves();
  return replies.length > 0 && replies.every(reply => targets.some(at => isLostAfter(scene, reply, at, 1)));
};
export const isDoomed = (scene: Scene, at: Square) => {
  const replies = scene.after.moves(), gain = realGain(scene);
  return victim(scene.board, scene.move) < 0 && replies.length > 0 && replies.every(reply => isLostAfter(scene, reply, at, gain));
};
// Whether the mover's pawn on `at` can become a queen after any reply, and be worth it.
export const isCrowned = (scene: Scene, at: Square) => {
  const {board, after, me, depth} = scene, replies = after.moves(), wanted = lead(board, me) + realGain(scene);
  return isThere(after, at, me, PAWN) && replies.length > 0 && replies.every(reply => tried(after, reply, () =>
    after.moves().some(move => move.from === at && move.promotion === QUEEN && gains(after, move, Math.max(1, wanted - lead(after, me)), depth))));
};
// Whether the move takes something worth just as much as the piece that takes it, and can be taken for it.
export const isSwap = ({board, after, move}: Scene) => {
  const mover = board.at(move.from), taken = board.at(victim(board, move));
  return mover !== null && taken !== null && !move.promotion && VALUE[mover.kind] === VALUE[taken.kind]
    && after.moves().some(reply => victim(after, reply) === move.to);
};
// Whether such a swap comes out level.
const isEven = (scene: Scene) => isSwap(scene) && gains(scene.board, scene.move, 0, scene.depth) && !gains(scene.board, scene.move, 1, scene.depth);

// The gain is there, whatever takes the piece that made it is taken in turn, and so is whatever the line has taken next.
export const costsNothing = ({board, after, move, answer, depth}: Scene, gain: number) => {
  const repaid = (reply: Move) => tried(after, reply, () => after.moves().some(back => victim(after, back) === reply.to));
  return gains(board, move, gain, depth)
    && after.moves().filter(reply => victim(after, reply) === move.to || (answer && sameMove(reply, answer) && victim(after, reply) >= 0)).every(repaid);
};

/** Whether what the move takes is had for nothing: won on its own square, and not paid for anywhere else. */
export const isForNothing = (scene: Scene) => victim(scene.board, scene.move) >= 0 && wonThere(scene.board, scene.move) >= worthTaken(scene.board, scene.move) && costsNothing(scene, worthTaken(scene.board, scene.move));

// The square now held by whatever has just taken the mover's piece on `at`, or -1 when no such thing happened.
const takerOf = ({board, me, them}: Scene, piece: string, at: Square): Square => {
  const past = board.clone();
  try { past.unmake(); } catch { return -1; }
  if (!isThere(past, at, me, NAMES[piece]) || isThere(board, at, me)) return -1;
  return past.moves().filter(move => victim(past, move) === at && isThere(board, move.to, them) && !isThere(past, move.to, them)
    && !isThere(board, move.from, them)).map(({to}) => to)[0] ?? -1;
};

// The named piece in front stands alone between the moved piece and the one behind, and leaving the line loses something.
const holdsInFront = (scene: Scene, piece: string, front: string, on: string, behind: Square) => {
  const {after, move, them} = scene, path = between(move.to, behind);
  return isMoved(scene, piece) && named(after, them, front, on) && path !== null && slides(after, move.to, behind)
    && path.filter(at => after.at(at)).join() === `${square(on)}` && heldInFront(scene, move.to, square(on), behind);
};

const castled = ({board, move}: Scene) => board.at(move.from)?.kind === KING && Math.abs(move.to - move.from) === 2;
// Whether the mover's piece on `at` got there on its last turn by taking something worth no less than itself.
export const hasPaid = ({board, me}: Scene, at: Square) => {
  const past = board.clone(), piece = board.at(at);
  try { past.unmake(); past.unmake(); } catch { return false; }
  return piece !== null && past.moves().some(move => {
    const prey = past.at(victim(past, move));
    return move.to === at && prey !== null && VALUE[prey.kind] >= VALUE[piece.kind] && isThere(past, move.from, me) && !isThere(board, move.from, me)
      && !isThere(past, at, me);
  });
};
const menacing = (board: Board, side: Side, on: Square) => board.turn === side && board.moves().some(move => victim(board, move) === on);
// How many of the three squares in front of the mover's king, or the three beyond those, hold its own pawns.
const shelter = ({after, me}: Scene) => {
  const king = after.kingOf(me), ahead = me ? -8 : 8;
  return [-1, 0, 1].filter(side => [king + ahead, king + 2 * ahead].some(at => isThere(after, at + side, me, PAWN))).length;
};
export const pawnsOn = (board: Board, file: number, side: Side) =>
  Array.from({length: 8}, (_, rank) => file + rank * 8).filter(at => isThere(board, at, side, PAWN)).length;
// The file the mover's rook has gone to, castling included.
const rookFile = ({after, me, move}: Scene) => {
  const at = after.at(move.to)?.kind === KING ? (move.from + move.to) / 2 : move.to;
  return isThere(after, at, me, ROOK) ? at & 7 : -1;
};

/**
 * What each sentence claims, read from its words alone, with the words that vary given to the test in order. A sentence
 * that fits none of these isn't true.
 */
type Claim = [words: string, isSo: (scene: Scene, ...words: string[]) => boolean];

// A piece in danger, and how the move helps it. One that has just taken something worth as much isn't being won.
const DANGERS = [
  {start: 'They were threatening to win your {piece} on {square}', isReturn: false},
  {start: 'They were ready to take your {piece} on {square} in return for what it took', isReturn: true}
].flatMap(({start, isReturn}): Claim[] => {
  const isIt = (scene: Scene, piece: string, on: string) =>
    named(scene.board, scene.me, piece, on) && wasThreatened(scene, square(on)) && wasThreatened(further(scene), square(on)) && hasPaid(scene, square(on)) === isReturn;
  const stays = (scene: Scene, piece: string, on: string) => isIt(scene, piece, on) && named(scene.after, scene.me, piece, on) && isSafe(scene, square(on));
  return [
    [`${start}. This moves it to safety.`, (scene, piece, on) => isIt(scene, piece, on) && square(on) === scene.move.from && isSafe(scene, scene.move.to)],
    [`${start}. After this, they can't take it.`, (scene, piece, on) => stays(scene, piece, on) && !menacing(scene.after, scene.them, square(on))],
    [`${start}. Taking it now would gain them nothing straight away.`, (scene, piece, on) => stays(scene, piece, on) && isSafe(further(scene), square(on))],
    [`${start}, so your {piece} now guards it.`, (scene, piece, on, guard) => stays(scene, piece, on)
      && isMoved(scene, guard) && bears(scene.after, scene.move.to, square(on)) && !bears(scene.board, scene.move.from, square(on))
      && menacing(scene.after, scene.them, square(on)) && scene.board.attackers(square(on), scene.them).every(by => scene.after.attackers(square(on), scene.them).includes(by))]
  ];
});

// Taking the very piece that has just taken one of the mover's.
const takesBack = (scene: Scene, piece: string, on: string) => {
  const taker = takerOf(scene, piece, square(on));
  return taker >= 0 && victim(scene.board, scene.move) === taker;
};
// Taking another piece for the one just lost.
const takesInReturn = (scene: Scene, piece: string, on: string, taken: string, there: string) =>
  takerOf(scene, piece, square(on)) >= 0 && takesOn(scene, taken, there) && gains(scene.board, scene.move, 1, scene.depth)
  && (isNoSwap(scene.board, scene.move, VALUE[NAMES[taken]]) || costsNothing(scene, VALUE[NAMES[taken]]));
// What the move takes is worth more than what was lost a moment ago, and the difference isn't lost again, nor is what takes it.
const isBetter = (scene: Scene, taken: string, lost: string) => scene.board.at(victim(scene.board, scene.move))?.kind === NAMES[taken]
  && VALUE[NAMES[taken]] > VALUE[NAMES[lost]] && gains(scene.board, scene.move, realGain(scene), scene.depth)
  && !scene.after.moves().some(back => victim(scene.after, back) === scene.move.to && gains(scene.after, back, 0, scene.depth));

// Whether the piece that the reply takes is what the mover loses. If it is only swapped, no other may be there to be won.
const isWhatIsLost = ({board, after, move}: Scene, reply: Move) => isWon(after, reply) || !winners(after, prize(board, move) + 1).length;
/** The captures that win what they take, and leave the taker at least so much better off however far this looks. */
export const winners = (board: Board, gain: number) => board.moves().filter(take => victim(board, take) >= 0 && isWon(board, take) && [2, 3, 4, 5].every(depth => gains(board, take, gain, depth)));

const CLAIMS: Claim[] = [
  ['This is checkmate. Their king is attacked and has no way out.', ({board, move}) => mates(board, move)],
  ['However they answer, you can give checkmate on your next move.', ({board, move}) => mustFall(board, move, 1)],
  ['However they answer, you can give checkmate within {count} more moves.', ({board, move}, count) => mustFall(board, move, COUNTS.indexOf(count))],
  ['Their {piece} on {square} was ready to give checkmate on the next move. This stops that.', ({board, after, them}, piece, on) =>
    named(board, them, piece, on) && !canMate(after, 1)
    && ifPassed(board, () => board.moves().some(move => move.from === square(on) && mates(board, move)))],
  ['Your pawn reaches the far side of the board and becomes a {piece}.', ({after, me, move}, piece) =>
    move.promotion > 0 && isThere(after, move.to, me, NAMES[piece])],
  ['This takes their {piece} on {square} for free.', (scene, piece, on) =>
    takesOn(scene, piece, on) && !hasLost(scene) && isForNothing(scene) && gains(scene.board, scene.move, realGain(scene), scene.depth)],
  ['This takes their {piece} on {square}, and you lose nothing in return.', (scene, piece, on) =>
    takesOn(scene, piece, on) && !hasLost(scene) && isForNothing(scene)],
  ['This takes their {piece} on {square}. What you may lose in return is worth less.', (scene, piece, on) =>
    takesOn(scene, piece, on) && !hasLost(scene) && gains(scene.board, scene.move, 1, scene.depth) && isNoSwap(scene.board, scene.move, VALUE[NAMES[piece]])],
  ['This starts a swap that leaves you better off: what you take in all is worth more than what you lose.', scene =>
    victim(scene.board, scene.move) >= 0 && scene.after.moves().some(reply => victim(scene.after, reply) === scene.move.to)
    && gains(scene.board, scene.move, realGain(scene), scene.depth)],
  // The pieces must be worth the same, and the swap must not turn out to be a mistake.
  ['This swaps your {piece} for their {piece}, and each is worth the same.', (scene, mine, piece) => isEven(further(scene))
    && scene.board.at(scene.move.from)?.kind === NAMES[mine] && scene.board.at(victim(scene.board, scene.move))?.kind === NAMES[piece]],
  ['They have just taken your {piece} on {square}, and this takes back.', takesBack],
  ['They have just taken your {piece} on {square}, and this takes back. Their {piece} is worth more than your {piece}.', (scene, piece, on, taken, lost) =>
    takesBack(scene, piece, on) && piece === lost && isBetter(scene, taken, lost)],
  ['They have just taken your {piece} on {square}. This takes their {piece} on {square} in return.', takesInReturn],
  ['They have just taken your {piece} on {square}. This takes their {piece} on {square} in return. Their {piece} is worth more than your {piece}.',
    (scene, piece, on, taken, there, prey, lost) => takesInReturn(scene, piece, on, taken, there) && prey === taken && piece === lost && isBetter(scene, taken, lost)],
  ['Your king is attacked. This gets it out of danger without losing anything.', scene =>
    scene.board.inCheck() && costsNothing(scene, 0) && !setBack(scene)],
  ['Your king is attacked. This gets it out of danger.', scene => scene.board.inCheck() && costsNothing(scene, 0)],
  ...DANGERS,
  ['Your {piece} attacks {list} at once. They can\'t save everything.', (scene, piece, list) => {
    const targets = listed(scene.after, scene.them, list);
    return isMoved(scene, piece) && targets !== null && targets.every(at => bears(scene.after, scene.move.to, at)) && cannotSaveAll(scene, targets);
  }],
  ['Your {piece} attacks their {piece} on {square}, which can\'t move: their king is behind it.', (scene, piece, front, on) =>
    holdsInFront(scene, piece, front, on, scene.after.kingOf(scene.them)) && !scene.after.moves().some(move => move.from === square(on))],
  ['Your {piece} attacks their {piece} on {square}, which can\'t leave that line: their king is behind it.', (scene, piece, front, on) =>
    holdsInFront(scene, piece, front, on, scene.after.kingOf(scene.them))],
  ['Your {piece} attacks their {piece} on {square}. If their {piece} moves away, you can take their {piece} on {square} behind it.',
    (scene, piece, front, on, same, behind, further) => same === front && named(scene.after, scene.them, behind, further) && holdsInFront(scene, piece, front, on, square(further))],
  ['Your {piece} attacks their {piece} on {square}. When their {piece} moves away, you can take their {piece} on {square} behind it.',
    (scene, piece, front, on, same, behind, further) => same === front && named(scene.after, scene.them, behind, further) && holdsInFront(scene, piece, front, on, square(further))],
  ['Your {piece} attacks their king. When their king moves away, you can take their {piece} on {square} behind it.', (scene, piece, behind, on) =>
    named(scene.after, scene.them, behind, on) && holdsInFront(scene, piece, 'king', nameOf(scene.after.kingOf(scene.them)), square(on))],
  ['This uncovers your {piece} on {square}, which now attacks their {piece} on {square}.', ({board, after, move, me, them}, piece, by, target, on) =>
    named(board, me, piece, by) && named(after, me, piece, by) && named(after, them, target, on)
    && lined(square(by), move.from, square(on)) && !bears(board, square(by), square(on)) && bears(after, square(by), square(on))],
  ['This uncovers your {piece} on {square}, which now attacks their king.', ({board, after, move, me, them}, piece, by) =>
    named(board, me, piece, by) && named(after, me, piece, by) && lined(square(by), move.from, after.kingOf(them)) && bears(after, square(by), after.kingOf(them))],
  ['Your {piece} attacks their {piece} on {square}, and threatens to win it.', (scene, piece, target, on) =>
    isMoved(scene, piece) && bears(scene.after, scene.move.to, square(on)) && named(scene.after, scene.them, target, on)
    && threatens(scene.after, square(on), scene.depth) && !isPaidFor(scene, square(on))],
  ['You are ahead, so swapping {piece}s makes your lead count for more.', ({board, after, me, move}, piece) =>
    lead(board, me) > 0 && [move.from, move.to].every(at => board.at(at)?.kind === NAMES[piece]) && after.moves().some(reply => reply.to === move.to)],
  ['You are ahead, so swapping your {piece} for their {piece} makes your lead count for more.', ({board, after, me, move, them}, mine, taken) =>
    lead(board, me) > 0 && named(board, me, mine, nameOf(move.from)) && named(board, them, taken, nameOf(move.to))
    && after.moves().some(reply => reply.to === move.to)],
  ['Castling tucks your king behind its pawns and brings your rook towards the middle.', scene => castled(scene) && shelter(scene) > 1],
  ['Castling takes your king to the side and brings your rook towards the middle.', castled],
  ['No enemy pawn is ahead of your pawn on {square} or beside its path. It needs {count} more {step} to become a queen.', ({after, me}, on, count, step) =>
    named(after, me, 'pawn', on) && passes(after, square(on), me) && (me ? square(on) >> 3 : 7 - (square(on) >> 3)) === COUNTS.indexOf(count)
    && (count === 'one') === (step === 'step')],
  ['This brings your {piece} off its starting square, so it can reach more of the board.', ({board, after, me, move}, piece) =>
    named(board, me, piece, nameOf(move.from)) && Boolean(HOMES[NAMES[piece]]?.includes(me ? move.from - 56 : move.from))
    && reach(after, move.to, me) > reach(board, move.from, me)],
  ['This puts your pawn in the middle of the board, where it guards {square} and {square}.', ({after, me, move}, one, two) =>
    [27, 28, 35, 36].includes(move.to) && isThere(after, move.to, me, PAWN) && one !== two && [one, two].every(on => bears(after, move.to, square(on)))],
  ['This puts your rook on the {file}-file, where no pawns stand in its way.', (scene, file) => {
    const at = 'abcdefgh'.indexOf(file);
    return rookFile(scene) === at && !pawnsOn(scene.after, at, scene.me) && !pawnsOn(scene.after, at, scene.them);
  }],
  ['This puts your rook on the {file}-file, where none of your own pawns is in its way.', (scene, file) =>
    rookFile(scene) === 'abcdefgh'.indexOf(file) && !pawnsOn(scene.after, 'abcdefgh'.indexOf(file), scene.me)],
  ['This is the only move you have.', scene => noEqual(scene, 'legal')],
  ['Any other move lets them win something.', scene => noEqual(scene, 'safe')],
  ['You lose something whatever you play.', ({board, depth}) => !board.moves().some(any => gains(board, any, 0, depth))],
  ['Whatever you play, they can give checkmate on their next move.', ({board}) => isLost(board, 1)],
  ['Whatever you play, they can give checkmate within {count} moves.', ({board}, count) => isLost(board, COUNTS.indexOf(count))],
  ['Their {piece} on {square} can\'t get away. However they answer, you can win it with your next move.', (scene, piece, on) =>
    named(scene.after, scene.them, piece, on) && isDoomed(scene, square(on))],
  ['However they answer, your pawn on {square} can become a queen on your next move.', (scene, on) => isCrowned(scene, square(on))],
  ['This opens the way for your {piece} on {square}, which had nowhere to go before.', ({board, after, me}, piece, on) =>
    named(board, me, piece, on) && named(after, me, piece, on) && !reach(board, square(on), me) && reach(after, square(on), me) > 0],
  ['With so few pieces left, your king can come out and help. This brings it nearer the middle.', ({board, after, me, move}) =>
    isThere(board, move.from, me, KING) && pieces(after) <= 4 && fromMiddle(move.to) < fromMiddle(move.from)],
  // What to keep in mind: one reply, and what it does.
  ['Their {piece} on {square} can answer with checkmate on {square}.', (scene, piece, from, to) =>
    repliesOf(scene, piece, from, to).some(reply => mates(scene.after, reply))],
  ['Their {piece} on {square} can go to {square}, and then you can\'t stop checkmate.', (scene, piece, from, to) =>
    repliesOf(scene, piece, from, to).some(reply => [1, 2, 3].some(within => mustFall(scene.after, reply, within)))],
  // The end of an even swap is no surprise, and told like this it would sound like one. So would a capture that gains nothing.
  ['Their {piece} on {square} can take your {piece} on {square}.', (scene, piece, from, taken, on) =>
    named(scene.after, scene.me, taken, on) && takersOf(scene, piece, from, on).some(reply => !reply.promotion && gains(scene.after, reply, 1, scene.depth) && isWhatIsLost(scene, reply))
    && !(square(on) === scene.move.to && isSwap(scene))],
  ['Their pawn on {square} can take your {piece} on {square} and become a {piece}.', (scene, from, taken, on, made) =>
    named(scene.after, scene.me, taken, on) && takersOf(scene, 'pawn', from, on).some(({promotion}) => promotion === NAMES[made])],
  ['Their pawn on {square} can take your {piece} on {square} and become a {piece}, but you can take back.', (scene, from, taken, on, made) =>
    named(scene.after, scene.me, taken, on) && takersOf(scene, 'pawn', from, on).some(reply => reply.promotion === NAMES[made]
      && tried(scene.after, reply, () => scene.after.moves().some(back => victim(scene.after, back) === reply.to)))],
  ['Their {piece} on {square} can take your {piece} on {square}, but you can take back.', (scene, piece, from, taken, on) =>
    named(scene.after, scene.me, taken, on) && takersOf(scene, piece, from, on).some(reply => !reply.promotion && gains(scene.after, reply, 1, scene.depth) && isWhatIsLost(scene, reply)
      && tried(scene.after, reply, () => scene.after.moves().some(back => victim(scene.after, back) === reply.to)))],
  ['Their pawn on {square} can go to {square} and become a {piece}.', (scene, from, to, made) =>
    repliesOf(scene, 'pawn', from, to).some(({promotion}) => promotion === NAMES[made])],
  ['Their {piece} on {square} can go to {square} and attack {list}.', (scene, piece, from, to, list) =>
    repliesOf(scene, piece, from, to).some(reply => victim(scene.after, reply) < 0 && tried(scene.after, reply, () =>
      Boolean(listed(scene.after, scene.me, list)?.every(at => bears(scene.after, square(to), at)))))],
  ['Their {piece} on {square} can go to {square} and attack {list} at once.', (scene, piece, from, to, list) =>
    repliesOf(scene, piece, from, to).some(reply => victim(scene.after, reply) < 0 && tried(scene.after, reply, () =>
      Boolean(listed(scene.after, scene.me, list)?.every(at => bears(scene.after, square(to), at)))))],
];

const PIECE = '(pawn|knight|bishop|rook|queen|king)', SQUARE = '([a-h][1-8])', ONE = '(?:their|your) \\w+(?: on \\w\\d)?';
const TOKENS: Record<string, string> = {piece: PIECE, square: SQUARE, count: '(\\w+)', step: '(steps?)', file: '([a-h])',
  list: `(${ONE}(?:, ${ONE})*(?: and ${ONE})?)`};

/** What stands in the text for each word in braces, in order, or null when the text says something else. */
export const read = (words: string, text: string): string[] | null => {
  const pattern = words.replace(/[.?]/g, '\\$&').replace(/\{(\w+)\}/g, (_, token: string) => TOKENS[token]);
  return new RegExp(`^${pattern}$`).exec(text)?.slice(1) ?? null;
};

/** Whether everything the sentence says is so, judged from its words, the board and the line's first move. */
export const isTrue = (board: Board, line: Line, text: string, depth = DEPTH): boolean => {
  const scene = sceneOf(board, line.moves, depth);
  return CLAIMS.some(([words, isSo]) => { const found = read(words, text); return found !== null && isSo(scene, ...found); });
};
