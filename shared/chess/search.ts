import {Board, DARK, KING, LIGHT, PAWN, QUEEN, pack, unpack} from './board.ts';
import type {Move, Packed} from './board.ts';
import {WORTH, evaluate} from './evaluate.ts';
import {canEverWin} from './game.ts';
import {countOf} from './geometry.ts';

/** A line of play, scored for the side to move. `mate` is that side's own moves to mate, negative when being mated. */
export interface Line {moves: Move[]; score: number; mate: number | null}
/**
 * When to stop, and how many first moves to answer with. `history` holds the `placement()` of each earlier position in
 * the game, so that a third standing is seen as a draw.
 */
export interface Limits {nodes: number; depth?: number; lines?: number; history?: readonly string[]}

const DEEPEST = 60, PLIES = 128;
// A mate n plies from the root scores MATE - n; anything past MATES is one.
const MATE = 30000, MATES = MATE - PLIES, INFINITE = 32000;
const EXACT = 1, AT_LEAST = 2, AT_MOST = 3;
const WORTHS = [0, WORTH[1], WORTH[2], WORTH[3], WORTH[4], WORTH[5], WORTH[6]];

// Move ordering, best first: the remembered move, sound captures, killers, quiet moves by record, losing captures.
const REMEMBERED = 1 << 30, CAPTURE = 1 << 28, KILLER = 1 << 27, LOSING = -(1 << 28), REPEATED = -(1 << 30);
const RECORD_LIMIT = 1 << 14;

// How many plies less to look at the nth move of a node, by depth * 64 + n.
const LATER = Uint8Array.from({length: (DEEPEST + 4) * 64}, (_, index) => {
  const depth = index >> 6, tried = index & 63;
  return depth < 3 || tried < 3 ? 0 : Math.floor(0.6 + Math.log(depth) * Math.log(tried) / 2.2);
});

class Search {
  nodes = 0;
  stopped = false;
  private board: Board;
  private limit: number;
  // The table remembers one position per slot: its hash, then its move and score, then its bound, depth and evaluation.
  private keys: Float64Array;
  private known: Int32Array;
  private mask: number;
  private moves = new Int32Array(PLIES * 220);
  private ranks = new Int32Array(PLIES * 220);
  private starts = new Int32Array(PLIES);          // each ply's moves follow its parent's in one list
  private killers = new Int32Array(PLIES * 2);
  private replies = new Int32Array(1024);          // the quiet move that last refuted a piece's arrival on a square
  private records = new Int32Array(8192);          // how quiet moves have done, by side, from and to
  private evaluations = new Int32Array(PLIES);
  private path = new Float64Array(PLIES);          // hashes from the root down
  private made = new Int32Array(PLIES);            // the arrival that led to each ply, 0 after a pass
  private best = new Int32Array(PLIES * PLIES);    // the best line from each ply
  private bestEnd = new Int32Array(PLIES);
  private stood = new Map<number, number>();

  constructor(board: Board, nodes: number, history: readonly string[]) {
    this.board = board;
    this.limit = nodes;
    const slots = 1 << Math.min(20, Math.max(10, Math.ceil(Math.log2(nodes + 1))));
    this.keys = new Float64Array(slots);
    this.known = new Int32Array(slots * 2);
    this.mask = slots - 1;
    for (const placement of history) {
      const {hash} = Board.fromFen(placement);
      this.stood.set(hash, (this.stood.get(hash) ?? 0) + 1);
    }
    this.path[0] = board.hash;
  }

  /** The best of the root's moves from `start` on, brought to `start` in the list. */
  root(list: Packed[], start: number, depth: number, guess: number) {
    let width = 20, alpha = -INFINITE, beta = INFINITE;
    if (depth > 4 && Math.abs(guess) < 2000) { alpha = guess - width; beta = guess + width; }
    for (;;) {
      const score = this.rootWithin(list, start, depth, alpha, beta);
      if (this.stopped || (score > alpha && score < beta)) return score;
      width *= 4;
      if (score <= alpha) alpha = width > 1000 ? -INFINITE : score - width;
      else beta = width > 1000 ? INFINITE : score + width;
    }
  }

  private rootWithin(list: Packed[], start: number, depth: number, alpha: number, beta: number) {
    const {board} = this, checked = board.inCheck();
    let best = -INFINITE;
    for (let index = start; index < list.length; index++) {
      const move = list[index];
      this.enter(move, 0);
      const checks = board.inCheck();
      let score = 0;
      if (index > start) {
        const less = checked || checks || depth < 3 || index - start < 3 ? 0 : LATER[depth * 64 + Math.min(63, index - start)] >> 1;
        score = -this.node(depth - 1 - less, -alpha - 1, -alpha, 1, checks, true);
        if (less && score > alpha) score = -this.node(depth - 1, -alpha - 1, -alpha, 1, checks, true);
      }
      if (index === start || score > alpha) score = -this.node(depth - 1, -beta, -alpha, 1, checks, true);
      board.unmake();
      if (this.stopped) return 0;
      if (score <= best) continue;
      best = score;
      if (score <= alpha) continue;
      alpha = score;
      this.extend(0, move);
      list.splice(index, 1);
      list.splice(start, 0, move);
      if (score >= beta) break;
    }
    return best;
  }

  /** The line behind the last score from `root`. */
  line() { return Array.from(this.best.subarray(0, this.bestEnd[0]), unpack); }

  private enter(move: Packed, ply: number) {
    this.made[ply + 1] = this.board.codes[move & 63] << 6 | move >> 6 & 63;
    this.board.advance(move);
    this.path[ply + 1] = this.board.hash;
  }

  // Puts the move in front of the line found one ply down.
  private extend(ply: number, move: Packed) {
    const {best, bestEnd} = this, at = ply * PLIES, below = at + PLIES, end = Math.min(bestEnd[ply + 1], PLIES - 1);
    best[at] = move;
    for (let index = 0; index < end; index++) best[at + index + 1] = best[below + index];
    bestEnd[ply] = end + 1;
  }

  // Whether the game is drawn here. A position that repeats within the search counts at once: whoever gained by going
  // round could have done so the first time.
  private drawn(ply: number, checked: boolean) {
    const {board, path} = this, hash = path[ply], quiet = board.halfmoves;
    for (let earlier = ply - 4, last = Math.max(0, ply - quiet); earlier >= last; earlier -= 2) if (path[earlier] === hash) return true;
    if (this.stood.size && (this.stood.get(hash) ?? 0) >= 2) return true;
    if (quiet >= 100) return !checked || board.moves().length > 0;
    const {standing} = board;
    // Only bare kings and minor pieces can leave neither side able to win.
    if (standing[2] | standing[3] | standing[18] | standing[19] | standing[8] | standing[9] | standing[24] | standing[25]
      | standing[10] | standing[11] | standing[26] | standing[27]) return false;
    return !canEverWin(board, LIGHT) && !canEverWin(board, DARK);
  }

  private node(depth: number, alpha: number, beta: number, ply: number, checked: boolean, mayPass: boolean): number {
    if (checked && ply < 40) depth++;
    if (depth <= 0) return this.settle(alpha, beta, ply, checked);
    this.bestEnd[ply] = 0;
    if (this.nodes >= this.limit) { this.stopped = true; return 0; }
    this.nodes++;
    if (this.drawn(ply, checked)) return 0;
    const {board, evaluations, killers} = this;
    if (ply >= PLIES - 2) return evaluate(board);
    // No line from here can beat a mate already found nearer the root.
    alpha = Math.max(alpha, ply - MATE);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const open = beta - alpha > 1, slot = board.hash & this.mask, seen = this.keys[slot] === this.path[ply] && this.known[slot * 2 + 1] !== 0;
    const packed = seen ? this.known[slot * 2] : 0, facts = seen ? this.known[slot * 2 + 1] : 0;
    const remembered = packed & 0x7fff;
    if (seen && !open && (facts >> 2 & 63) >= depth && board.halfmoves < 90) {
      const score = fromTable(packed >> 16, ply);
      if (decides(facts & 3, score, alpha, beta)) return score;
    }

    const standing = checked ? -INFINITE : seen ? facts >> 16 : evaluate(board);
    evaluations[ply] = standing;
    // What an earlier look found here is a better judge than the evaluation, where it says more.
    let judged = standing;
    if (seen && !checked) {
      const score = fromTable(packed >> 16, ply);
      if (Math.abs(score) < MATES && decides(facts & 3, score, standing, standing)) judged = score;
    }
    const improving = !checked && ply > 1 && standing > evaluations[ply - 2];
    if (!open && !checked && Math.abs(beta) < MATES) {
      if (depth < 8 && judged - 60 * (depth - (improving ? 1 : 0)) >= beta) return judged;
      if (depth < 4 && judged + 200 * depth < alpha) {
        const score = this.settle(alpha, beta, ply, checked);
        if (this.stopped || score <= alpha) return score;
      }
      // If even passing keeps the score up, so will a move, unless having to move is what loses. That never happens
      // with many pieces, so with few the claim is checked, and in pawn endings it isn't made.
      const pieces = mayPass && depth > 2 && judged >= beta ? this.pieces() : 0;
      if (pieces) {
        const left = depth - 4 - (depth >> 2) - Math.min(3, (judged - beta) / 200 | 0);
        this.made[ply + 1] = 0;
        this.starts[ply + 1] = this.starts[ply];
        board.pass();
        this.path[ply + 1] = board.hash;
        const score = -this.node(left, -beta, -beta + 1, ply + 1, false, false);
        board.unmake();
        if (this.stopped) return 0;
        if (score >= beta && (pieces > 2 || this.node(left, beta - 1, beta, ply, false, false) >= beta)) return score >= MATES ? beta : score;
        if (this.stopped) return 0;
      }
    }
    // Without a remembered move the order is poor: look less deeply, and come back with one.
    if (!remembered && depth > 3) depth--;

    const {moves, ranks} = this, start = this.starts[ply];
    let end = this.listCaptures(start, remembered, true), listed = false, best = -INFINITE, bestMove = 0, tried = 0, bound = AT_MOST;
    for (let index = start; ; index++) {
      let move = index < end ? pick(moves, ranks, index, end) : 0;
      if (!listed && (!move || ranks[index] < 0)) {
        // Quiet moves are listed only once the sound captures have failed.
        listed = true;
        end = this.listQuiets(end, remembered, ply, checked);
        move = index < end ? pick(moves, ranks, index, end) : 0;
      }
      const rank = ranks[index];
      if (!move || rank === REPEATED) break;
      if (!board.legal(move, checked)) continue;
      const quiet = this.isQuiet(move);
      this.enter(move, ply);
      this.starts[ply + 1] = end;
      const checks = board.inCheck();
      tried++;
      if (!open && !checked && !checks && best > -MATES) {
        const skip = quiet
          ? (depth < 6 && tried > (improving ? 3 + depth * depth : 2 + (depth * depth >> 1))) || (depth < 7 && standing + 60 + 75 * depth <= alpha)
          : rank < 0 && depth < 5;
        if (skip) { board.unmake(); continue; }
      }
      let score = 0;
      if (tried > 1) {
        let less = 0;
        if (depth > 2 && tried > 3 && !checked && (quiet || rank < 0)) {
          less = LATER[depth * 64 + Math.min(63, tried)];
          if (open) less--;
          if (checks) less--;
          if (!improving) less++;
          if (rank >= KILLER) less--;
          else if (quiet) less -= rank / 6000 | 0;
          less = Math.max(0, Math.min(depth - 2, less));
        }
        score = -this.node(depth - 1 - less, -alpha - 1, -alpha, ply + 1, checks, true);
        if (less && score > alpha) score = -this.node(depth - 1, -alpha - 1, -alpha, ply + 1, checks, true);
      }
      if (tried === 1 || (open && score > alpha)) score = -this.node(depth - 1, -beta, -alpha, ply + 1, checks, true);
      board.unmake();
      if (this.stopped) return 0;
      if (score <= best) continue;
      best = score;
      if (score <= alpha) continue;
      bestMove = move;
      alpha = score;
      bound = EXACT;
      if (open) this.extend(ply, move);
      if (score < beta) continue;
      bound = AT_LEAST;
      if (quiet) {
        if (killers[ply * 2] !== move) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = move; }
        this.replies[this.made[ply]] = move;
        this.credit(start, index, depth);
      }
      break;
    }
    if (!tried) return checked ? ply - MATE : 0;
    this.remember(slot, ply, bestMove || remembered, best, bound, depth, standing);
    return best;
  }

  // How many pieces the mover has besides king and pawns.
  private pieces() {
    const {standing, turn} = this.board, own = turn * 16;
    return countOf(standing[own] & ~standing[own + 2] & ~standing[own + 12], standing[own + 1] & ~standing[own + 3] & ~standing[own + 13]);
  }

  // Looks only at captures and promotions, or at every answer to a check, until the position is quiet enough to judge.
  private settle(alpha: number, beta: number, ply: number, checked: boolean): number {
    this.bestEnd[ply] = 0;
    if (this.nodes >= this.limit) { this.stopped = true; return 0; }
    this.nodes++;
    if (this.drawn(ply, checked)) return 0;
    const {board, moves, ranks} = this;
    if (ply >= PLIES - 2) return evaluate(board);
    const slot = board.hash & this.mask, seen = this.keys[slot] === this.path[ply] && this.known[slot * 2 + 1] !== 0;
    const packed = seen ? this.known[slot * 2] : 0, facts = seen ? this.known[slot * 2 + 1] : 0, open = beta - alpha > 1;
    if (seen && !open && board.halfmoves < 90) {
      const score = fromTable(packed >> 16, ply);
      if (decides(facts & 3, score, alpha, beta)) return score;
    }
    const standing = checked ? -INFINITE : seen ? facts >> 16 : evaluate(board);
    let best = standing, bestMove = 0, bound = AT_MOST, tried = 0;
    if (best >= beta) {
      if (!seen) this.remember(slot, ply, 0, best, AT_LEAST, 0, standing);
      return best;
    }
    if (best > alpha) { alpha = best; bound = EXACT; }
    const start = this.starts[ply];
    let end = this.listCaptures(start, packed & 0x7fff, checked);
    if (checked) end = this.listQuiets(end, packed & 0x7fff, ply, checked);
    for (let index = start; index < end; index++) {
      const move = pick(moves, ranks, index, end);
      if (ranks[index] === REPEATED) break;
      if (!checked) {
        if (ranks[index] < 0) break;
        // Even winning this piece outright would leave the score short.
        const gain = WORTHS[board.codes[move >> 6 & 63] & 7] + (move >> 12 ? 800 : 0);
        if (standing + gain + 180 <= alpha && gain < 900) { best = Math.max(best, standing + gain + 180); continue; }
      }
      if (!board.legal(move, checked)) continue;
      tried++;
      this.enter(move, ply);
      this.starts[ply + 1] = end;
      const score = -this.settle(-beta, -alpha, ply + 1, board.inCheck());
      board.unmake();
      if (this.stopped) return 0;
      if (score <= best) continue;
      best = score;
      if (score <= alpha) continue;
      alpha = score;
      bestMove = move;
      bound = EXACT;
      if (open) this.extend(ply, move);
      if (score >= beta) { bound = AT_LEAST; break; }
    }
    if (checked && !tried) return ply - MATE;
    this.remember(slot, ply, bestMove, best, bound, 0, standing);
    return best;
  }

  private remember(slot: number, ply: number, move: Packed, score: number, bound: number, depth: number, standing: number) {
    const {keys, known} = this, hash = this.path[ply], facts = known[slot * 2 + 1];
    if (keys[slot] === hash && facts && bound !== EXACT && (facts >> 2 & 63) > depth + 3) return;
    const kept = score >= MATES ? score + ply : score <= -MATES ? score - ply : score;
    keys[slot] = hash;
    known[slot * 2] = kept << 16 | move;
    known[slot * 2 + 1] = standing << 16 | depth << 2 | bound;
  }

  private isQuiet(move: Packed) {
    const {codes} = this.board, from = move & 63, to = move >> 6 & 63;
    return move < 4096 && !codes[to] && ((codes[from] & 7) !== PAWN || (from & 7) === (to & 7));
  }

  // Lists and ranks the captures from `start` on. The remembered move leads even if it is quiet, when quiet moves are
  // wanted at all. Returns the end.
  private listCaptures(start: number, remembered: Packed, quietToo: boolean) {
    const {board, moves, ranks} = this, {codes} = board;
    let end = board.captures(moves, start), found = !remembered || !quietToo;
    for (let index = start; index < end; index++) {
      const move = moves[index], taken = codes[move >> 6 & 63] & 7, taker = codes[move & 63] & 7, promotion = move >> 12;
      if (move === remembered) { ranks[index] = REMEMBERED; found = true; continue; }
      const sound = promotion && promotion !== QUEEN ? false : WORTHS[taken] >= WORTHS[taker] && taker !== KING || board.exchange(move, WORTHS) >= 0;
      ranks[index] = (sound ? CAPTURE : LOSING) + taken * 16 + (promotion === QUEEN ? 90 : 0) - taker;
    }
    if (!found) { moves[end] = remembered; ranks[end++] = REMEMBERED; }
    return end;
  }

  private listQuiets(start: number, remembered: Packed, ply: number, checked: boolean) {
    const {moves, ranks, records, killers, board} = this, side = board.turn << 12, end = board.quiets(moves, start, checked);
    const first = killers[ply * 2], second = killers[ply * 2 + 1], reply = this.replies[this.made[ply]];
    for (let index = start; index < end; index++) {
      const move = moves[index];
      ranks[index] = move === remembered ? REPEATED : move === first ? KILLER + 2 : move === second ? KILLER + 1
        : move === reply ? KILLER : records[side | move];
    }
    return end;
  }

  // The quiet move at `index` cut the search short; those tried before it did not.
  private credit(start: number, index: number, depth: number) {
    const {moves, records} = this, side = this.board.turn << 12, change = Math.min(1600, depth * depth * 16);
    for (let at = start; at <= index; at++) {
      if (!this.isQuiet(moves[at])) continue;
      const slot = side | moves[at], signed = at === index ? change : -change;
      records[slot] += signed - (records[slot] * change / RECORD_LIMIT | 0);
    }
  }
}

// Mates are kept as counted from the position itself, and used as counted from the root.
const fromTable = (score: number, ply: number) => score >= MATES ? score - ply : score <= -MATES ? score + ply : score;

// Whether a remembered score is enough, given which side of the truth it may be on.
const decides = (bound: number, score: number, alpha: number, beta: number) =>
  bound === EXACT || (bound === AT_LEAST ? score >= beta : score <= alpha);

// Brings the best move left to `index` and returns it.
const pick = (moves: Int32Array, ranks: Int32Array, index: number, end: number): Packed => {
  let top = index;
  for (let at = index + 1; at < end; at++) if (ranks[at] > ranks[top]) top = at;
  const move = moves[top], rank = ranks[top];
  moves[top] = moves[index];
  ranks[top] = ranks[index];
  moves[index] = move;
  ranks[index] = rank;
  return move;
};

const toLine = (moves: Move[], score: number): Line => {
  const plies = MATE - Math.abs(score);
  return {moves, score: score | 0, mate: plies > PLIES ? null : score > 0 ? (plies + 1) / 2 : -plies / 2};
};

// Each legal move with what it leaves, best first: the order to begin with, and the answer when there are no nodes.
const glance = (board: Board): Line[] => board.moves().map(move => {
  board.make(move);
  const over = !board.moves().length, score = !over ? -evaluate(board) : board.inCheck() ? MATE - 1 : 0;
  board.unmake();
  return toLine([move], score);
}).sort((a, b) => b.score - a.score);

/**
 * The best lines of play in the position, best first, each from a different first move. There is always one when there
 * is a legal move, and none otherwise. The board is left alone, and the same question always gets the same answer.
 *
 * Every position looked at counts towards `nodes`, except for a first glance at each legal move. `depth` in the answer
 * is the last depth completed, 0 when `nodes` ran out before one was.
 * @throws RangeError when `history` holds something that isn't a placement.
 */
export const search = (board: Board, {nodes, depth = DEEPEST, lines = 1, history = []}: Limits) => {
  const glanced = glance(board.clone()), wanted = Math.min(lines, glanced.length);
  let answer = {lines: glanced.slice(0, wanted), depth: 0, nodes: 0};
  if (!wanted) return answer;
  const seeker = new Search(board.clone(), nodes, history), list = glanced.map(line => pack(line.moves[0]));
  for (let level = 1; level <= Math.min(depth, DEEPEST); level++) {
    const found: Line[] = [];
    while (found.length < wanted) {
      const score = seeker.root(list, found.length, level, answer.lines[found.length].score);
      if (seeker.stopped) return {...answer, nodes: seeker.nodes};
      found.push(toLine(seeker.line(), score));
    }
    found.sort((a, b) => b.score - a.score);
    found.forEach((line, index) => { list[index] = pack(line.moves[0]); });
    answer = {lines: found, depth: level, nodes: seeker.nodes};
    // A mate this far inside the depth searched is settled.
    if (found.every(line => line.mate !== null && level > 4 * Math.abs(line.mate))) break;
  }
  return answer;
};
