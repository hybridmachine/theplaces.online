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
const victim = (board: Board, {from, to}: Move): Square => {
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
const gains = (board: Board, move: Move, gain: number, depth: number) => {
  const wanted = lead(board, board.turn) + gain;
  board.make(move);
  const answer = -sure(board, depth, -wanted, 1 - wanted, other(board.turn));
  board.unmake();
  return answer >= wanted;
};

const mates = (board: Board, move: Move) => {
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
const canMate = (board: Board, within: number): boolean => {
  const moves = board.moves();
  if (within < 1) return false;
  if (moves.some(move => mates(board, move))) return true;
  return within > 1 && moves.some(move => (within === 2 || checks(board, move)) && mustFall(board, move, within - 1));
};
// Whether every reply to `move` allows mate within so many more moves.
const mustFall = (board: Board, move: Move, within: number) => {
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
const profits = (board: Board, at: Square, depth: number) =>
  board.moves().filter(move => victim(board, move) === at && gains(board, move, 1, depth));
// Whether one of those wins the piece itself. A swap for something as valuable, with the gain made elsewhere, does not.
const isPrize = (board: Board, at: Square, depth: number) => profits(board, at, depth).some(move => {
  const worth = VALUE[board.at(at)?.kind ?? PAWN];
  return isNoSwap(board, move, worth) || gains(board, move, worth, depth);
});
const isNoSwap = (board: Board, move: Move, worth: number) =>
  VALUE[board.at(move.from)?.kind ?? PAWN] < worth || tried(board, move, () => !board.moves().some(back => victim(board, back) === move.to));

/** Asks `question` of the position with the turn given away, or answers false when in check, where that means nothing. */
const ifPassed = (board: Board, question: () => boolean) => {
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
interface Scene {board: Board; after: Board; move: Move; answer: Move | undefined; me: Side; them: Side; depth: number}

const sceneOf = (board: Board, [move, answer]: readonly Move[], depth: number): Scene => {
  assertLegal(board, move);
  const after = board.clone();
  after.make(move);
  return {board: board.clone(), after, move, answer, me: board.turn, them: other(board.turn), depth};
};
const assertLegal = (board: Board, move: Move) => {
  if (!board.moves().some(legal => sameMove(legal, move))) throw new Error(`the line opens with an illegal move in ${board.fen()}`);
};

const isThere = (board: Board, at: Square, side: Side, kind?: Kind) => {
  const piece = board.at(at);
  return piece?.side === side && (kind === undefined || piece.kind === kind);
};
const bears = (board: Board, by: Square, on: Square) => {
  const piece = board.at(by);
  return Boolean(piece && board.attackers(on, piece.side).includes(by));
};

// They could have won the piece on `at` had the mover done nothing.
const wasThreatened = ({board, depth}: Scene, at: Square) => ifPassed(board, () => isPrize(board, at, depth));
// Now they can't, and that isn't only because they have a check to answer first.
const isSafe = ({after, them, depth}: Scene, at: Square) => {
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
    const takes = after.moves().some(move => move.from === by && move.to === behind && gains(after, move, 1, depth - 1))
      && sure(after, depth - 1, wanted - 1, wanted, me) >= wanted;
    after.unmake();
    return takes;
  });
};

const passes = (board: Board, at: Square, side: Side) => {
  for (let square = 0; square < 64; square++) {
    const ahead = side ? (square >> 3) < (at >> 3) : (square >> 3) > (at >> 3);
    if (ahead && Math.abs((square & 7) - (at & 7)) < 2 && isThere(board, square, other(side), PAWN)) return false;
  }
  return !board.moves().some(move => move.to !== at && victim(board, move) === at);
};

// Whether no other move does as well: for being legal, for losing nothing, or for losing no more than this one.
const noEqual = ({board, move, depth}: Scene, why: 'legal' | 'safe' | 'least') => {
  const others = board.moves().filter(other => !sameMove(other, move));
  if (why === 'legal') return !others.length;
  if (why === 'safe') return gains(board, move, 0, depth) && !others.some(other => gains(board, other, 0, depth));
  let loss = 0;
  while (loss < 40 && !gains(board, move, -loss, depth)) loss++;
  return loss > 0 && loss < 40 && !others.some(other => gains(board, other, 1 - loss, depth));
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
      return isThere(board, fact.on, them, fact.piece) && victim(board, move) === fact.on && ahead(1)
        && (fact.kind === 'takes' || isNoSwap(scene.board, move, VALUE[fact.piece]) || costsNothing(scene, VALUE[fact.piece]));
    case 'swaps-well': return victim(board, move) >= 0 && ahead(1);
    case 'saves':
      // A king in check may be saved by any piece; anything else saves itself.
      if (fact.piece === KING) return fact.from === board.kingOf(me) && board.inCheck() && ahead(0);
      return fact.from === move.from && mover?.kind === fact.piece && wasThreatened(scene, fact.from) && isSafe(scene, move.to);
    case 'stops-loss':
      return fact.on !== move.from && isThere(board, fact.on, me, fact.piece) && wasThreatened(scene, fact.on) && isSafe(scene, fact.on) && isSafe(scene, move.to);
    case 'fork':
      return fact.by === move.to && new Set(fact.targets).size > 1 && ahead(1)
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
    case 'wins-soon': return ahead(1);
    case 'corners': return after.inCheck() && after.moves().length === fact.replies && ahead(0);
    default: return holdsAim(scene, line, fact);
  }
};

// The mover's lead once the whole line has been played and both sides have taken what they can.
const playedOut = ({board, me}: Scene, line: Line) => {
  const end = board.clone();
  for (const move of line.moves) {
    assertLegal(end, move);
    end.make(move);
  }
  const score = sure(end, 0, -LOST, LOST, me);
  return end.turn === me ? score : -score;
};

type Aim = Extract<Fact, {kind: 'threatens' | 'trades-ahead' | 'castles' | 'develops' | 'centre' | 'open-file' | 'frees' | 'king-walks' | 'room' | 'passed-pawn'}>;
const HOMES: Partial<Record<Kind, readonly number[]>> = {[KNIGHT]: [1, 6], [BISHOP]: [2, 5]};

const holdsAim = (scene: Scene, line: Line, fact: Aim): boolean => {
  const {board, after, move, me, them, depth} = scene, mover = board.at(move.from);
  // An aim is no reason for a move that ends in losing something.
  if (playedOut(scene, line) < lead(board, me)) return false;
  switch (fact.kind) {
    case 'threatens':
      return isThere(after, fact.on, them, fact.piece) && threatens(after, fact.on, depth)
        && !profits(board, fact.on, depth).length;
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
    case 'room': return mover?.kind === fact.piece && move.from === fact.from && reach(after, move.to, me) > reach(board, move.from, me);
    case 'passed-pawn':
      return isThere(after, fact.square, me, PAWN) && passes(after, fact.square, me)
        && (fact.square === move.to || !passes(board, fact.square, me));
  }
};

// How many squares the piece could move to or take on, whatever that did to its king.
const reach = (board: Board, at: Square, side: Side) =>
  Array.from({length: 64}, (_, to) => to).filter(to => bears(board, at, to) && board.at(to)?.side !== side).length;

const NAMES: Record<string, Kind> = {pawn: PAWN, knight: KNIGHT, bishop: BISHOP, rook: ROOK, queen: QUEEN, king: KING};
const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen'];

const named = (board: Board, side: Side, piece: string, on: string) => isThere(board, square(on), side, NAMES[piece]);
const isMoved = ({after, me, move}: Scene, piece: string) => isThere(after, move.to, me, NAMES[piece]);
const takesOn = ({board, move, them}: Scene, piece: string, on: string) =>
  named(board, them, piece, on) && victim(board, move) === square(on);
const tried = <T>(board: Board, move: Move, question: () => T): T => {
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

// The gain is there, whatever takes the piece that made it is taken in turn, and so is whatever the line has taken next.
const costsNothing = ({board, after, move, answer, depth}: Scene, gain: number) => {
  const repaid = (reply: Move) => tried(after, reply, () => after.moves().some(back => victim(after, back) === reply.to));
  return gains(board, move, gain, depth)
    && after.moves().filter(reply => victim(after, reply) === move.to || (answer && sameMove(reply, answer) && victim(after, reply) >= 0)).every(repaid);
};

// What the last move before this one took from the mover on `at`, when the board remembers one.
const justLost = ({board, me}: Scene, at: Square, piece: string) => {
  const past = board.clone();
  try { past.unmake(); } catch { return false; }
  return isThere(past, at, me, NAMES[piece]) && !isThere(board, at, me);
};

// The named piece in front stands alone between the moved piece and the one behind, and leaving the line loses something.
const holdsInFront = (scene: Scene, piece: string, front: string, on: string, behind: Square) => {
  const {after, move, them} = scene, path = between(move.to, behind);
  return isMoved(scene, piece) && named(after, them, front, on) && path !== null && slides(after, move.to, behind)
    && path.filter(at => after.at(at)).join() === `${square(on)}` && heldInFront(scene, move.to, square(on), behind);
};

const castled = ({board, move}: Scene) => board.at(move.from)?.kind === KING && Math.abs(move.to - move.from) === 2;
// How many of the three squares in front of the mover's king, or the three beyond those, hold its own pawns.
const shelter = ({after, me}: Scene) => {
  const king = after.kingOf(me), ahead = me ? -8 : 8;
  return [-1, 0, 1].filter(side => [king + ahead, king + 2 * ahead].some(at => isThere(after, at + side, me, PAWN))).length;
};
const pawnsOn = (board: Board, file: number, side: Side) =>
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
    takesOn(scene, piece, on) && costsNothing(scene, VALUE[NAMES[piece]])],
  ['This takes their {piece} on {square}, and you lose nothing in return.', (scene, piece, on) =>
    takesOn(scene, piece, on) && costsNothing(scene, VALUE[NAMES[piece]])],
  ['This takes their {piece} on {square}. What you may lose in return is worth less.', (scene, piece, on) =>
    takesOn(scene, piece, on) && gains(scene.board, scene.move, 1, scene.depth) && isNoSwap(scene.board, scene.move, VALUE[NAMES[piece]])],
  ['This starts a swap that leaves you better off: what you take in all is worth more than what you lose.', ({board, after, move, depth}) =>
    victim(board, move) >= 0 && after.moves().some(reply => victim(after, reply) === move.to) && gains(board, move, 1, depth)],
  ['They have just taken your {piece} on {square}, and this takes back.', (scene, piece, on) =>
    victim(scene.board, scene.move) === square(on) && justLost(scene, square(on), piece)],
  ['They were threatening to win your {piece} on {square}. This moves it to safety.', (scene, piece, on) =>
    named(scene.board, scene.me, piece, on) && square(on) === scene.move.from && wasThreatened(scene, square(on)) && isSafe(scene, scene.move.to)],
  ['Your king is attacked. This gets it out of danger without losing anything.', scene => scene.board.inCheck() && costsNothing(scene, 0)],
  ['They were threatening to win your {piece} on {square}. After this, they can\'t take it.', (scene, piece, on) =>
    named(scene.after, scene.me, piece, on) && wasThreatened(scene, square(on)) && isSafe(scene, square(on))
    && !scene.after.moves().some(reply => victim(scene.after, reply) === square(on))],
  ['They were threatening to win your {piece} on {square}. Taking it now would gain them nothing.', (scene, piece, on) =>
    named(scene.after, scene.me, piece, on) && wasThreatened(scene, square(on)) && isSafe(scene, square(on))],
  ['They were threatening to win your {piece} on {square}, so your {piece} now guards it.', (scene, piece, on, guard) =>
    named(scene.after, scene.me, piece, on) && wasThreatened(scene, square(on)) && isSafe(scene, square(on))
    && isMoved(scene, guard) && bears(scene.after, scene.move.to, square(on))],
  ['Your {piece} attacks {list} at once. They can\'t save everything.', (scene, piece, list) =>
    isMoved(scene, piece) && Boolean(listed(scene.after, scene.them, list)?.every(at => bears(scene.after, scene.move.to, at)))
    && gains(scene.board, scene.move, 1, scene.depth)],
  ['Your {piece} attacks their {piece} on {square}, which can\'t move: their king is behind it.', (scene, piece, front, on) =>
    holdsInFront(scene, piece, front, on, scene.after.kingOf(scene.them)) && !scene.after.moves().some(move => move.from === square(on))],
  ['Your {piece} attacks their {piece} on {square}, which can\'t leave that line: their king is behind it.', (scene, piece, front, on) =>
    holdsInFront(scene, piece, front, on, scene.after.kingOf(scene.them))],
  ['Your {piece} attacks their {piece} on {square}. If it moves away, you can take their {piece} on {square} behind it.',
    (scene, piece, front, on, behind, further) => named(scene.after, scene.them, behind, further) && holdsInFront(scene, piece, front, on, square(further))],
  ['Your {piece} attacks their {piece} on {square}. When it moves away, you can take their {piece} on {square} behind it.',
    (scene, piece, front, on, behind, further) => named(scene.after, scene.them, behind, further) && holdsInFront(scene, piece, front, on, square(further))],
  ['Your {piece} attacks their king. When it moves away, you can take their {piece} on {square} behind it.', (scene, piece, behind, on) =>
    named(scene.after, scene.them, behind, on) && holdsInFront(scene, piece, 'king', nameOf(scene.after.kingOf(scene.them)), square(on))],
  ['This uncovers your {piece} on {square}, which now attacks their {piece} on {square}.', ({board, after, move, me, them}, piece, by, target, on) =>
    named(board, me, piece, by) && named(after, me, piece, by) && named(after, them, target, on)
    && lined(square(by), move.from, square(on)) && !bears(board, square(by), square(on)) && bears(after, square(by), square(on))],
  ['This uncovers your {piece} on {square}, which now attacks their king.', ({board, after, move, me, them}, piece, by) =>
    named(board, me, piece, by) && named(after, me, piece, by) && lined(square(by), move.from, after.kingOf(them)) && bears(after, square(by), after.kingOf(them))],
  ['Your {piece} attacks their {piece} on {square}, and threatens to win it.', (scene, piece, target, on) =>
    isMoved(scene, piece) && bears(scene.after, scene.move.to, square(on)) && named(scene.after, scene.them, target, on)
    && threatens(scene.after, square(on), scene.depth)],
  ['You are ahead, so swapping {piece}s makes your lead count for more.', ({board, after, me, move}, piece) =>
    lead(board, me) > 0 && [move.from, move.to].every(at => board.at(at)?.kind === NAMES[piece]) && after.moves().some(reply => reply.to === move.to)],
  ['You are ahead, so swapping your {piece} for their {piece} makes your lead count for more.', ({board, after, me, move, them}, mine, taken) =>
    lead(board, me) > 0 && named(board, me, mine, nameOf(move.from)) && named(board, them, taken, nameOf(move.to))
    && after.moves().some(reply => reply.to === move.to)],
  ['Castling tucks your king behind its pawns and brings your rook towards the middle.', scene => castled(scene) && shelter(scene) > 1],
  ['Castling takes your king away from the middle and brings your rook towards it.', castled],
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
  ['This attacks their king and leaves them only {count} {moves}.', ({after}, count, word) =>
    after.inCheck() && after.moves().length === COUNTS.indexOf(count) && (count === 'one') === (word === 'move')],
  ['This is the only move you have.', scene => noEqual(scene, 'legal')],
  ['Every other move would lose something.', scene => noEqual(scene, 'safe')],
  ['You lose something whatever you play, and no other move loses less.', scene => noEqual(scene, 'least')],
  ['However they answer, you can win something with your next move.', ({board, move, depth}) => gains(board, move, 1, depth)],
  ['This opens the way for your {piece} on {square}, which had nowhere to go before.', ({board, after, me}, piece, on) =>
    named(board, me, piece, on) && named(after, me, piece, on) && !reach(board, square(on), me) && reach(after, square(on), me) > 0],
  ['With so few pieces left, your king can come out and help. This brings it nearer the middle.', ({board, after, me, move}) =>
    isThere(board, move.from, me, KING) && pieces(after) <= 4 && fromMiddle(move.to) < fromMiddle(move.from)],
  ['This gives your {piece} more room. It reached {count} {squares}, and now it reaches {count} {squares}.', ({board, after, me, move}, piece, had, one, has, two) =>
    isThere(after, move.to, me, NAMES[piece]) && had === COUNTS[reach(board, move.from, me)] && has === COUNTS[reach(after, move.to, me)]
    && (had === 'one') === (one === 'square') && (has === 'one') === (two === 'square') && reach(after, move.to, me) > reach(board, move.from, me)],
  // What to keep in mind: one reply, and what it does.
  ['Their {piece} on {square} can answer with checkmate on {square}.', (scene, piece, from, to) =>
    repliesOf(scene, piece, from, to).some(reply => mates(scene.after, reply))],
  ['Their {piece} on {square} can go to {square}, and then you can\'t stop checkmate.', (scene, piece, from, to) =>
    repliesOf(scene, piece, from, to).some(reply => [1, 2, 3].some(within => mustFall(scene.after, reply, within)))],
  ['Their {piece} on {square} can take your {piece} on {square}.', (scene, piece, from, taken, on) =>
    named(scene.after, scene.me, taken, on) && takersOf(scene, piece, from, on).length > 0],
  ['Their {piece} on {square} can take your {piece} on {square}, but you can take back.', (scene, piece, from, taken, on) =>
    named(scene.after, scene.me, taken, on) && takersOf(scene, piece, from, on).some(reply =>
      tried(scene.after, reply, () => scene.after.moves().some(back => victim(scene.after, back) === reply.to)))],
  ['Their pawn on {square} can go to {square} and become a queen.', (scene, from, to) =>
    repliesOf(scene, 'pawn', from, to).some(reply => reply.promotion === QUEEN)],
  ['Their {piece} on {square} can go to {square} and attack {list}.', (scene, piece, from, to, list) =>
    repliesOf(scene, piece, from, to).some(reply => tried(scene.after, reply, () =>
      Boolean(listed(scene.after, scene.me, list)?.every(at => bears(scene.after, square(to), at)))))],
  ['Their {piece} on {square} can go to {square} and attack {list} at once.', (scene, piece, from, to, list) =>
    repliesOf(scene, piece, from, to).some(reply => tried(scene.after, reply, () =>
      Boolean(listed(scene.after, scene.me, list)?.every(at => bears(scene.after, square(to), at)))))],
];

const PIECE = '(pawn|knight|bishop|rook|queen|king)', SQUARE = '([a-h][1-8])', ONE = '(?:their|your) \\w+(?: on \\w\\d)?';
const TOKENS: Record<string, string> = {piece: PIECE, square: SQUARE, count: '(\\w+)', step: '(steps?)', squares: '(squares?)', moves: '(moves?)', file: '([a-h])',
  list: `(${ONE}(?:, ${ONE})*(?: and ${ONE})?)`};

/** Whether everything the sentence says is so, judged from its words, the board and the line's first move. */
export const isTrue = (board: Board, line: Line, text: string, depth = DEPTH): boolean => {
  const scene = sceneOf(board, line.moves, depth);
  return CLAIMS.some(([words, isSo]) => {
    const pattern = words.replace(/[.?]/g, '\\$&').replace(/\{(\w+)\}/g, (_, token: string) => TOKENS[token]);
    const found = new RegExp(`^${pattern}$`).exec(text);
    return found !== null && isSo(scene, ...found.slice(1));
  });
};
