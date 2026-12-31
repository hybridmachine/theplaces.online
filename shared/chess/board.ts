import {ALIGNED, BETWEEN_SET, DIAGONAL_SET, KING_SET, KNIGHT_SET, PAWN_SET, RAYS, STRAIGHT_SET, half, lowest} from './geometry.ts';

/** 0 is light, 1 is dark. */
export type Side = 0 | 1;
export const LIGHT = 0, DARK = 1;
export type Kind = 1 | 2 | 3 | 4 | 5 | 6;
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
/** 0–63 by rank from light's side: a1 = 0, h1 = 7, h8 = 63. */
export type Square = number;
export interface Move {from: Square; to: Square; promotion: 0 | 2 | 3 | 4 | 5}
/** A move in one number, `from | to << 6 | promotion << 12`, for the engine. No move is 0. */
export type Packed = number;
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh', LETTERS = 'pnbrqk';

/** @throws RangeError when the name is not a square such as 'e4'. */
export const square = (name: string): Square => {
  if (!/^[a-h][1-8]$/.test(name)) throw new RangeError(`not a square: ${name}`);
  return FILES.indexOf(name[0]) + (Number(name[1]) - 1) * 8;
};
export const nameOf = (at: Square) => `${FILES[at & 7]}${(at >> 3) + 1}`;

const PROMOTIONS = [0, 2, 3, 4, 5] as const;
/** @throws RangeError when the text is not two squares and an optional promotion letter. */
export const parseMove = (text: string): Move => {
  const parts = /^([a-h][1-8])([a-h][1-8])([nbrq]?)$/.exec(text);
  if (!parts) throw new RangeError(`not a move: ${text}`);
  return {from: square(parts[1]), to: square(parts[2]), promotion: parts[3] ? PROMOTIONS['nbrq'.indexOf(parts[3]) + 1] : 0};
};
export const moveText = ({from, to, promotion}: Move) => nameOf(from) + nameOf(to) + (promotion ? LETTERS[promotion - 1] : '');

// A cell holds 0 when empty, else its kind, plus 8 for dark.
const code = (side: Side, kind: number) => side * 8 + kind;
const PIECES: ({readonly side: Side; readonly kind: Kind} | null)[] = Array.from({length: 15}, () => null);
for (const side of [LIGHT, DARK] as const) {
  for (const kind of [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] as const) PIECES[code(side, kind)] = Object.freeze({side, kind});
}
const otherSide = (side: Side): Side => side ? LIGHT : DARK;

// Each move is made once and shared, so listing moves allocates only the list.
const made: (Move | undefined)[] = [];
export const pack = ({from, to, promotion}: Move): Packed => from | to << 6 | promotion << 12;
/** The shared, frozen move that `moves` would list. */
export const unpack = (move: Packed): Move =>
  made[move] ??= Object.freeze({from: move & 63, to: move >> 6 & 63, promotion: PROMOTIONS[Math.max(0, (move >> 12) - 1)]});

// Castling rights are bits in the order of 'KQkq'; CASTLE_KEEP is what survives a move from or to a square.
const CASTLES = [{king: 4, rook: 7}, {king: 4, rook: 0}, {king: 60, rook: 63}, {king: 60, rook: 56}];
const CASTLE_KEEP = Uint8Array.from({length: 64}, (_, at) =>
  CASTLES.reduce((keep, {king, rook}, bit) => at === king || at === rook ? keep & ~(1 << bit) : keep, 15));

// What `moves` and `exchange` work in. Neither is ever re-entered.
const listed = new Int32Array(256), gains = new Int32Array(33);
const RECORD = 9;   // numbers kept for each move made

// Zobrist words from a fixed seed (mulberry32), so equal positions hash alike in every thread.
let seed = 0x43484553;
const word = () => {
  seed = seed + 0x6d2b79f5 >>> 0;
  let t = Math.imul(seed ^ seed >>> 15, seed | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return t ^ t >>> 14;
};
const words = (length: number) => Int32Array.from({length}, word);
// Indexed by cell code * 64 + square, by castling rights and by en passant file.
const PIECE_LOW = words(960), PIECE_HIGH = words(960), CASTLE_LOW = words(16), CASTLE_HIGH = words(16),
  FILE_LOW = words(8), FILE_HIGH = words(8), TURN_LOW = word(), TURN_HIGH = word();

const open = (from: Square, to: Square, full0: number, full1: number) => {
  const at = (from * 64 + to) * 2;
  return !(BETWEEN_SET[at] & full0 | BETWEEN_SET[at + 1] & full1);
};
// The first slider of the set, which holds only squares in line with `at`, that has nothing between, or -1.
const nearest = (at: Square, full0: number, full1: number, set0: number, set1: number): Square => {
  for (; set0; set0 &= set0 - 1) if (open(at, lowest(set0), full0, full1)) return lowest(set0);
  for (; set1; set1 &= set1 - 1) if (open(at, 32 + lowest(set1), full0, full1)) return 32 + lowest(set1);
  return -1;
};
const promote = (out: Int32Array, end: number, from: Square, to: Square) => {
  for (let kind = QUEEN; kind >= KNIGHT; kind--) out[end++] = from | to << 6 | kind << 12;
  return end;
};

/** A mutable position. Its rules are the only rules: the engine and the guide read the same board. */
export class Board {
  private cells = new Uint8Array(64);
  // The same pieces as sets (see geometry.ts): halves at code * 2 and code * 2 + 1, with all of a side's at its kind 0.
  private sets = new Int32Array(32);
  private kings = [0, 0];
  private side: Side = LIGHT;
  private rights = 0;
  private target = -1;      // the square passed over by the last double pawn step, as FEN writes it
  private takeable = -1;    // the same square, only while the capture there is legal
  private quiet = 0;
  private number = 1;
  private low = 0;
  private high = 0;
  private past = new Int32Array(RECORD * 32);
  private top = 0;

  private constructor() {}

  /**
   * Reads FEN; the two counters may be omitted. Castling rights and an en passant square that the pieces cannot
   * support are dropped.
   * @throws RangeError when the text is malformed, a side has not exactly one king, a pawn stands on an end rank,
   * or the side not to move is in check.
   */
  static fromFen(fen: string): Board {
    const fields = fen.trim().split(/\s+/), board = new Board();
    const bad = (why: string) => new RangeError(`${why}: ${fen}`);
    const [placed, turn, castling, passed, quiet = '0', number = '1'] = fields;
    if (fields.length < 4 || fields.length > 6) throw bad('wrong number of fields');
    const ranks = placed.split('/');
    if (ranks.length !== 8) throw bad('not eight ranks');
    const kings = [0, 0];
    ranks.forEach((row, index) => {
      const rank = 7 - index;
      let file = 0;
      for (const letter of row) {
        if (/[1-8]/.test(letter)) { file += Number(letter); continue; }
        const kind = LETTERS.indexOf(letter.toLowerCase()) + 1, side = letter === letter.toLowerCase() ? DARK : LIGHT;
        if (!kind || file > 7) throw bad('bad rank');
        if (kind === PAWN && (rank === 0 || rank === 7)) throw bad('a pawn on an end rank');
        if (kind === KING) { kings[side]++; board.kings[side] = rank * 8 + file; }
        board.put(code(side, kind), rank * 8 + file++);
      }
      if (file !== 8) throw bad('bad rank');
    });
    if (kings[LIGHT] !== 1 || kings[DARK] !== 1) throw bad('each side needs one king');
    if (turn !== 'w' && turn !== 'b') throw bad('bad turn');
    board.side = turn === 'w' ? LIGHT : DARK;
    if (!/^(-|(?=.)K?Q?k?q?)$/.test(castling)) throw bad('bad castling');
    CASTLES.forEach(({king, rook}, bit) => {
      const side = bit < 2 ? LIGHT : DARK;
      if (castling.includes('KQkq'[bit]) && board.cells[king] === code(side, KING) && board.cells[rook] === code(side, ROOK)) board.rights |= 1 << bit;
    });
    if (!/^\d+$/.test(quiet) || !/^\d+$/.test(number)) throw bad('bad move counter');
    board.quiet = Number(quiet);
    board.number = Number(number);
    if (board.inCheck(otherSide(board.side))) throw bad('the side not to move is in check');
    if (passed !== '-') {
      if (!(board.side ? /^[a-h]3$/ : /^[a-h]6$/).test(passed)) throw bad('bad en passant square');
      const at = square(passed), ahead = board.side ? 8 : -8;
      if (!board.cells[at] && !board.cells[at - ahead] && board.cells[at + ahead] === code(otherSide(board.side), PAWN)) board.target = at;
    }
    board.takeable = board.canTake(board.target) ? board.target : -1;
    board.sealHash();
    return board;
  }

  get turn(): Side { return this.side; }
  /** Half-moves since the last capture or pawn move. */
  get halfmoves() { return this.quiet; }
  get enPassant(): Square | null { return this.target < 0 ? null : this.target; }
  get castling() { return [...'KQkq'].filter((_, bit) => this.rights & 1 << bit).join('') || '-'; }
  /**
   * A 53-bit Zobrist hash of what `placement()` names, kept up to date by `make` and `unmake`. Boards with equal
   * placements have equal hashes; `hash >>> 0` gives 32 well-mixed bits for a table index.
   */
  get hash() { return (this.high & 0x1fffff) * 0x100000000 + (this.low >>> 0); }

  /** What stands on each square: 0 when empty, else its kind, plus 8 for dark. It follows the board as moves are made. */
  get codes(): ArrayLike<number> { return this.cells; }
  /** Where each piece stands, as sets of squares: halves at `code * 2` and `code * 2 + 1`, all of a side's at code 0 or 8. */
  get standing(): ArrayLike<number> { return this.sets; }

  kingOf(side: Side): Square { return this.kings[side]; }

  fen() { return `${this.describe(this.target)} ${this.quiet} ${this.number}`; }
  /** The position's identity for repetition: FEN without counters, naming en passant only when that capture is legal. */
  placement() { return this.describe(this.takeable); }

  private describe(passed: number) {
    const ranks = Array.from({length: 8}, (_, index) => {
      let row = '', empty = 0;
      for (let at = (7 - index) * 8, end = at + 8; at < end; at++) {
        const cell = this.cells[at];
        if (!cell) { empty++; continue; }
        const letter = LETTERS[(cell & 7) - 1];
        row += (empty || '') + (cell < 8 ? letter.toUpperCase() : letter);
        empty = 0;
      }
      return row + (empty || '');
    });
    return `${ranks.join('/')} ${this.side ? 'b' : 'w'} ${this.castling} ${passed < 0 ? '-' : nameOf(passed)}`;
  }

  /** A copy with its own history, so it can be unmade as far as the original. */
  clone(): Board {
    const copy = new Board();
    Object.assign(copy, this);
    copy.cells = this.cells.slice();
    copy.sets = this.sets.slice();
    copy.kings = this.kings.slice();
    copy.past = this.past.slice();
    return copy;
  }

  at(at: Square) { return PIECES[this.cells[at]] ?? null; }

  /** The squares of every piece of `by` that bears on `at`, pinned ones included, in ascending order. */
  attackers(at: Square, by: Side): Square[] {
    const found: Square[] = [], sets = this.sets, full0 = sets[0] | sets[16], full1 = sets[1] | sets[17];
    let left0 = sets[by * 16], left1 = sets[by * 16 + 1];
    for (;;) {
      const from = this.least(at, by, full0, full1, left0, left1);
      if (from < 0) return found.sort((a, b) => a - b);
      found.push(from);
      left0 &= ~half(from, 0);
      left1 &= ~half(from, 1);
    }
  }

  inCheck(side: Side = this.side) { return this.bears(this.kings[side], otherSide(side)); }

  private bears(at: Square, by: Side) {
    const sets = this.sets;
    return this.least(at, by, sets[0] | sets[16], sets[1] | sets[17], -1, -1) >= 0;
  }

  // The least valuable piece of `by` that attacks the square, or -1. The squares in `full` block; only the pieces in
  // `among` count, so a caller can try a move or a capture without making it.
  private least(at: Square, by: Side, full0: number, full1: number, among0: number, among1: number): Square {
    const sets = this.sets, base = by * 16, low = at * 2, high = low + 1, pawns = PAWN_SET[by ^ 1];
    let set0 = pawns[low] & sets[base + 2] & among0, set1 = pawns[high] & sets[base + 3] & among1;
    if (set0) return lowest(set0);
    if (set1) return 32 + lowest(set1);
    set0 = KNIGHT_SET[low] & sets[base + 4] & among0;
    set1 = KNIGHT_SET[high] & sets[base + 5] & among1;
    if (set0) return lowest(set0);
    if (set1) return 32 + lowest(set1);
    const line0 = STRAIGHT_SET[low] & among0, line1 = STRAIGHT_SET[high] & among1;
    const slant0 = DIAGONAL_SET[low] & among0, slant1 = DIAGONAL_SET[high] & among1;
    let from = nearest(at, full0, full1, slant0 & sets[base + 6], slant1 & sets[base + 7]);
    if (from >= 0) return from;
    from = nearest(at, full0, full1, line0 & sets[base + 8], line1 & sets[base + 9]);
    if (from >= 0) return from;
    from = nearest(at, full0, full1, (line0 | slant0) & sets[base + 10], (line1 | slant1) & sets[base + 11]);
    if (from >= 0) return from;
    set0 = KING_SET[low] & sets[base + 12] & among0;
    set1 = KING_SET[high] & sets[base + 13] & among1;
    return set0 ? lowest(set0) : set1 ? 32 + lowest(set1) : -1;
  }

  // Whether the mover's king is safe after from–to. `taken` is the en passant victim.
  private safe(from: Square, to: Square, taken = -1) {
    const sets = this.sets, side = this.side, enemy = otherSide(side), king = from === this.kings[side] ? to : this.kings[side];
    let gone0 = half(to, 0), gone1 = half(to, 1);
    const full0 = (sets[0] | sets[16]) & ~half(from, 0) | gone0, full1 = (sets[1] | sets[17]) & ~half(from, 1) | gone1;
    if (taken < 0) return this.least(king, enemy, full0, full1, ~gone0, ~gone1) < 0;
    gone0 = half(taken, 0);
    gone1 = half(taken, 1);
    return this.least(king, enemy, full0 & ~gone0, full1 & ~gone1, ~gone0, ~gone1) < 0;
  }

  private canTake(at: Square) {
    if (at < 0) return false;
    const pawns = this.side * 16 + 2, takers = PAWN_SET[this.side ^ 1], taken = at + (this.side ? 8 : -8);
    for (const upper of [0, 1] as const) {
      for (let set = takers[at * 2 + upper] & this.sets[pawns + upper]; set; set &= set - 1) {
        if (this.safe(lowest(set) + upper * 32, at, taken)) return true;
      }
    }
    return false;
  }

  /** Legal moves only. The list is the caller's; the moves in it are shared and frozen. */
  moves(): Move[] {
    const checked = this.inCheck(), list: Move[] = [];
    const end = this.quiets(listed, this.captures(listed, 0), checked);
    for (let index = 0; index < end; index++) if (this.legal(listed[index], checked)) list.push(unpack(listed[index]));
    return list;
  }

  /**
   * Whether a move from `captures` or `quiets` leaves its own king safe. `checked` is `inCheck()`, which the caller has
   * to hand.
   */
  legal(move: Packed, checked: boolean) {
    const from = move & 63, to = move >> 6 & 63, king = this.kings[this.side];
    if (to === this.target && (this.cells[from] & 7) === PAWN) return this.safe(from, to, to + (this.side ? 8 : -8));
    // Out of check, only the king or a piece in line with it can leave the king exposed.
    return !(checked || from === king || ALIGNED[king * 64 + from]) || this.safe(from, to);
  }

  /** Writes the captures and promotions into `out` from `end` on, not all of them legal. Returns the new end. */
  captures(out: Int32Array, end: number) {
    const sets = this.sets, cells = this.cells, side = this.side, own = side * 16, enemy = own ^ 16;
    const theirs0 = sets[enemy], theirs1 = sets[enemy + 1], full0 = sets[0] | sets[16], full1 = sets[1] | sets[17];
    const passed0 = this.target < 0 ? 0 : half(this.target, 0), passed1 = this.target < 0 ? 0 : half(this.target, 1);
    const ahead = side ? -8 : 8, seventh = side ? 1 : 6;
    for (let upper = 0; upper < 2; upper++) {
      for (let mine = sets[own + upper]; mine; mine &= mine - 1) {
        const from = lowest(mine) + upper * 32, kind = cells[from] & 7, low = from * 2, high = low + 1;
        if (kind === PAWN) {
          const last = from >> 3 === seventh, takes = PAWN_SET[side];
          if (last && !cells[from + ahead]) end = promote(out, end, from, from + ahead);
          for (let to0 = takes[low] & (theirs0 | passed0); to0; to0 &= to0 - 1) {
            if (last) end = promote(out, end, from, lowest(to0)); else out[end++] = from | lowest(to0) << 6;
          }
          for (let to1 = takes[high] & (theirs1 | passed1); to1; to1 &= to1 - 1) {
            if (last) end = promote(out, end, from, 32 + lowest(to1)); else out[end++] = from | 32 + lowest(to1) << 6;
          }
          continue;
        }
        const slides = kind !== KNIGHT && kind !== KING;
        let to0 = theirs0, to1 = theirs1;
        if (kind === KNIGHT) { to0 &= KNIGHT_SET[low]; to1 &= KNIGHT_SET[high]; }
        else if (kind === KING) { to0 &= KING_SET[low]; to1 &= KING_SET[high]; }
        else {
          to0 &= (kind === BISHOP ? 0 : STRAIGHT_SET[low]) | (kind === ROOK ? 0 : DIAGONAL_SET[low]);
          to1 &= (kind === BISHOP ? 0 : STRAIGHT_SET[high]) | (kind === ROOK ? 0 : DIAGONAL_SET[high]);
        }
        for (; to0; to0 &= to0 - 1) {
          const to = lowest(to0);
          if (!slides || open(from, to, full0, full1)) out[end++] = from | to << 6;
        }
        for (; to1; to1 &= to1 - 1) {
          const to = 32 + lowest(to1);
          if (!slides || open(from, to, full0, full1)) out[end++] = from | to << 6;
        }
      }
    }
    return end;
  }

  /** Writes the moves that `captures` leaves out into `out` from `end` on, not all of them legal. Returns the new end. */
  quiets(out: Int32Array, end: number, checked: boolean) {
    const sets = this.sets, cells = this.cells, side = this.side, own = side * 16;
    const free0 = ~(sets[0] | sets[16]), free1 = ~(sets[1] | sets[17]), ahead = side ? -8 : 8, second = side ? 6 : 1, seventh = side ? 1 : 6;
    for (let upper = 0; upper < 2; upper++) {
      for (let mine = sets[own + upper]; mine; mine &= mine - 1) {
        const from = lowest(mine) + upper * 32, kind = cells[from] & 7;
        if (kind === PAWN) {
          const one = from + ahead, rank = from >> 3;
          if (cells[one] || rank === seventh) continue;
          out[end++] = from | one << 6;
          if (rank === second && !cells[one + ahead]) out[end++] = from | one + ahead << 6;
        } else if (kind === KNIGHT || kind === KING) {
          const table = kind === KING ? KING_SET : KNIGHT_SET;
          for (let to = table[from * 2] & free0; to; to &= to - 1) out[end++] = from | lowest(to) << 6;
          for (let to = table[from * 2 + 1] & free1; to; to &= to - 1) out[end++] = from | 32 + lowest(to) << 6;
        } else {
          const rays = RAYS[from];
          for (let direction = kind === BISHOP ? 4 : 0, last = kind === ROOK ? 4 : 8; direction < last; direction++) {
            const ray = rays[direction];
            for (let index = 0; index < ray.length && !cells[ray[index]]; index++) out[end++] = from | ray[index] << 6;
          }
        }
      }
    }
    return checked ? end : this.castles(out, end);
  }

  private castles(out: Int32Array, end: number) {
    const cells = this.cells, enemy = otherSide(this.side);
    for (let bit = this.side * 2, last = bit + 2; bit < last; bit++) {
      if (!(this.rights & 1 << bit)) continue;
      const {king, rook} = CASTLES[bit], step = rook > king ? 1 : -1;
      let clear = true;
      for (let at = king + step; at !== rook; at += step) if (cells[at]) clear = false;
      if (clear && !this.bears(king + step, enemy) && !this.bears(king + 2 * step, enemy)) out[end++] = king | king + 2 * step << 6;
    }
    return end;
  }

  /**
   * What the mover gains in `worth` (by kind) once both sides have taken all they care to on the move's square. Pins
   * are overlooked. Below zero, the move loses material there.
   */
  exchange(move: Packed, worth: ArrayLike<number>) {
    const cells = this.cells, sets = this.sets, from = move & 63, to = move >> 6 & 63, promotion = move >> 12;
    const passing = to === this.target && (cells[from] & 7) === PAWN, taken = passing ? to + (this.side ? 8 : -8) : to;
    let left0 = (sets[0] | sets[16]) & ~half(from, 0) & ~half(taken, 0), left1 = (sets[1] | sets[17]) & ~half(from, 1) & ~half(taken, 1);
    let at = worth[promotion || cells[from] & 7], by = otherSide(this.side), depth = 0;
    gains[0] = worth[cells[taken] & 7] + (promotion ? worth[promotion] - worth[PAWN] : 0);
    for (;;) {
      const next = this.least(to, by, left0, left1, left0, left1);
      if (next < 0) break;
      left0 &= ~half(next, 0);
      left1 &= ~half(next, 1);
      const kind = cells[next] & 7;
      by = otherSide(by);
      if (kind === KING && this.least(to, by, left0, left1, left0, left1) >= 0) break;
      depth++;
      gains[depth] = at - gains[depth - 1];
      at = worth[kind];
    }
    for (; depth > 0; depth--) gains[depth - 1] = Math.min(gains[depth - 1], -gains[depth]);
    return gains[0];
  }

  /** Plays a legal move; an illegal one corrupts the board. */
  make(move: Move) { this.advance(pack(move)); }

  /** `make` for a packed move. */
  advance(move: Packed) {
    const from = move & 63, to = move >> 6 & 63, promotion = move >> 12;
    const cells = this.cells, side = this.side, moving = cells[from], kind = moving & 7;
    const passing = kind === PAWN && to === this.target, taken = passing ? to + (side ? 8 : -8) : to, captured = cells[taken];
    this.record(move, moving, captured);
    if (captured) this.lift(captured, taken);
    this.lift(moving, from);
    this.put(promotion ? side * 8 + promotion : moving, to);
    if (kind === KING) {
      this.kings[side] = to;
      if (to - from === 2 || from - to === 2) {
        const corner = to > from ? from + 3 : from - 4, rook = cells[corner];
        this.lift(rook, corner);
        this.put(rook, (from + to) / 2);
      }
    }
    const rights = this.rights & CASTLE_KEEP[from] & CASTLE_KEEP[to];
    this.low ^= CASTLE_LOW[this.rights] ^ CASTLE_LOW[rights];
    this.high ^= CASTLE_HIGH[this.rights] ^ CASTLE_HIGH[rights];
    this.rights = rights;
    this.quiet = kind === PAWN || captured ? 0 : this.quiet + 1;
    this.passTurn(kind === PAWN && (to - from === 16 || from - to === 16) ? (from + to) / 2 : -1);
  }

  /**
   * Gives the other side the move, for the engine to ask what it threatens. Not a move in chess, and not to be used in
   * check. The halfmove count starts again, as nothing repeats across a pass. `unmake` takes it back.
   */
  pass() {
    this.record(0, 0, 0);
    this.quiet = 0;
    this.passTurn(-1);
  }

  private record(move: Packed, moving: number, captured: number) {
    let past = this.past;
    const top = this.top;
    if (top + RECORD > past.length) {
      const old = past;
      past = this.past = new Int32Array(old.length * 2);
      past.set(old);
    }
    past[top] = move;
    past[top + 1] = moving;
    past[top + 2] = captured;
    past[top + 3] = this.rights;
    past[top + 4] = this.target;
    past[top + 5] = this.takeable;
    past[top + 6] = this.quiet;
    past[top + 7] = this.low;
    past[top + 8] = this.high;
    this.top = top + RECORD;
  }

  private passTurn(target: number) {
    const side = this.side;
    this.hashFile(this.takeable);
    this.low ^= TURN_LOW;
    this.high ^= TURN_HIGH;
    this.side = otherSide(side);
    this.number += side;
    this.target = target;
    this.takeable = this.canTake(target) ? target : -1;
    this.hashFile(this.takeable);
  }

  /** @throws RangeError when no move has been made. */
  unmake() {
    const past = this.past;
    if (!this.top) throw new RangeError('no move to take back');
    const at = this.top -= RECORD, move = past[at], moving = past[at + 1], captured = past[at + 2];
    const from = move & 63, to = move >> 6 & 63, cells = this.cells, side = otherSide(this.side), kind = moving & 7;
    this.side = side;
    this.number -= side;
    this.rights = past[at + 3];
    this.target = past[at + 4];
    this.takeable = past[at + 5];
    this.quiet = past[at + 6];
    if (moving) {
      this.lift(cells[to], to);
      this.put(moving, from);
      if (captured) this.put(captured, kind === PAWN && to === this.target ? to + (side ? 8 : -8) : to);
      if (kind === KING) {
        this.kings[side] = from;
        if (to - from === 2 || from - to === 2) {
          const corner = to > from ? from + 3 : from - 4, beside = (from + to) / 2, rook = cells[beside];
          this.lift(rook, beside);
          this.put(rook, corner);
        }
      }
    }
    this.low = past[at + 7];
    this.high = past[at + 8];
  }

  private put(cell: number, at: Square) {
    this.cells[at] = cell;
    this.toggle(cell, at);
  }

  private lift(cell: number, at: Square) {
    this.cells[at] = 0;
    this.toggle(cell, at);
  }

  private toggle(cell: number, at: Square) {
    const bit = 1 << at, upper = at >> 5;
    this.sets[cell * 2 + upper] ^= bit;
    this.sets[(cell & 8) * 2 + upper] ^= bit;
    this.low ^= PIECE_LOW[cell * 64 + at];
    this.high ^= PIECE_HIGH[cell * 64 + at];
  }

  private hashFile(at: number) {
    if (at < 0) return;
    this.low ^= FILE_LOW[at & 7];
    this.high ^= FILE_HIGH[at & 7];
  }

  private sealHash() {
    this.low ^= CASTLE_LOW[this.rights] ^ (this.side ? TURN_LOW : 0);
    this.high ^= CASTLE_HIGH[this.rights] ^ (this.side ? TURN_HIGH : 0);
    this.hashFile(this.takeable);
  }
}
