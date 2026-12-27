/** 0 is light, 1 is dark. */
export type Side = 0 | 1;
export const LIGHT = 0, DARK = 1;
export type Kind = 1 | 2 | 3 | 4 | 5 | 6;
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
/** 0–63 by rank from light's side: a1 = 0, h1 = 7, h8 = 63. */
export type Square = number;
export interface Move {from: Square; to: Square; promotion: 0 | 2 | 3 | 4 | 5}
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
const moveOf = (from: Square, to: Square, promotion: Move['promotion']): Move =>
  made[from | to << 6 | promotion << 12] ??= Object.freeze({from, to, promotion});

// Directions 0–3 run along ranks and files, 4–7 along diagonals.
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const onBoard = (file: number, rank: number) => file >= 0 && file < 8 && rank >= 0 && rank < 8;
const steps = (offsets: readonly number[][]) => Array.from({length: 64}, (_, from) => offsets
  .map(([df, dr]) => [(from & 7) + df, (from >> 3) + dr]).filter(([f, r]) => onBoard(f, r)).map(([f, r]) => f + r * 8));
const KNIGHT_STEPS = steps([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]);
const KING_STEPS = steps(DIRECTIONS);
const PAWN_TAKES = [steps([[-1, 1], [1, 1]]), steps([[-1, -1], [1, -1]])];
const RAYS = Array.from({length: 64}, (_, from) => DIRECTIONS.map(([df, dr]) => {
  const ray: Square[] = [];
  for (let f = (from & 7) + df, r = (from >> 3) + dr; onBoard(f, r); f += df, r += dr) ray.push(f + r * 8);
  return ray;
}));
// ALIGNED[a * 64 + b]: a and b share a rank, file or diagonal.
const ALIGNED = new Uint8Array(4096);
RAYS.forEach((rays, from) => rays.forEach(ray => ray.forEach(to => { ALIGNED[from * 64 + to] = 1; })));

// Castling rights are bits in the order of 'KQkq'; CASTLE_KEEP is what survives a move from or to a square.
const CASTLES = [{king: 4, rook: 7}, {king: 4, rook: 0}, {king: 60, rook: 63}, {king: 60, rook: 56}];
const CASTLE_KEEP = Uint8Array.from({length: 64}, (_, at) =>
  CASTLES.reduce((keep, {king, rook}, bit) => at === king || at === rook ? keep & ~(1 << bit) : keep, 15));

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

/** A mutable position. Its rules are the only rules: the engine and the guide read the same board. */
export class Board {
  private cells = new Uint8Array(64);
  private kings = [0, 0];
  private side: Side = LIGHT;
  private rights = 0;
  private target = -1;      // the square passed over by the last double pawn step, as FEN writes it
  private takeable = -1;    // the same square, only while the capture there is legal
  private quiet = 0;
  private number = 1;
  private low = 0;
  private high = 0;
  private past: number[] = [];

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
        board.cells[rank * 8 + file++] = code(side, kind);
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
    board.rehash();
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
    copy.kings = this.kings.slice();
    copy.past = this.past.slice();
    return copy;
  }

  at(at: Square) { return PIECES[this.cells[at]] ?? null; }

  /** The squares of every piece of `by` that bears on `at`, pinned ones included, in ascending order. */
  attackers(at: Square, by: Side): Square[] {
    const found: Square[] = [];
    this.bears(at, by, found);
    return found.sort((a, b) => a - b);
  }

  inCheck(side: Side = this.side) { return this.bears(this.kings[side], otherSide(side)); }

  // Whether `by` attacks the square. With `found`, collects every attacker instead of stopping at the first.
  private bears(at: Square, by: Side, found?: Square[]) {
    const cells = this.cells, base = by * 8;
    let any = false;
    for (const from of PAWN_TAKES[by ^ 1][at]) if (cells[from] === base + PAWN) { if (!found) return true; found.push(from); any = true; }
    for (const from of KNIGHT_STEPS[at]) if (cells[from] === base + KNIGHT) { if (!found) return true; found.push(from); any = true; }
    for (const from of KING_STEPS[at]) if (cells[from] === base + KING) { if (!found) return true; found.push(from); any = true; }
    const rays = RAYS[at];
    for (let direction = 0; direction < 8; direction++) {
      const slider = base + (direction < 4 ? ROOK : BISHOP);
      for (const from of rays[direction]) {
        const cell = cells[from];
        if (!cell) continue;
        if (cell === slider || cell === base + QUEEN) { if (!found) return true; found.push(from); any = true; }
        break;
      }
    }
    return any;
  }

  // Whether the mover's king is safe after from–to, trying it on the cells alone. `taken` is the en passant victim.
  private safe(from: Square, to: Square, taken = -1) {
    const cells = this.cells, moving = cells[from], held = cells[to], side = this.side;
    const victim = taken < 0 ? 0 : cells[taken];
    cells[from] = 0;
    cells[to] = moving;
    if (taken >= 0) cells[taken] = 0;
    const exposed = this.bears((moving & 7) === KING ? to : this.kings[side], otherSide(side));
    cells[from] = moving;
    cells[to] = held;
    if (taken >= 0) cells[taken] = victim;
    return !exposed;
  }

  private canTake(at: Square) {
    if (at < 0) return false;
    const pawn = code(this.side, PAWN), taken = at + (this.side ? 8 : -8);
    return PAWN_TAKES[this.side ^ 1][at].some(from => this.cells[from] === pawn && this.safe(from, at, taken));
  }

  /** Legal moves only. The list is the caller's; the moves in it are shared and frozen. */
  moves(): Move[] {
    const list: Move[] = [], cells = this.cells, side = this.side, king = this.kings[side], checked = this.inCheck();
    // Out of check, only the king, a piece in line with it or an en passant capture can leave the king exposed.
    const add = (from: Square, to: Square) => {
      if ((checked || from === king || ALIGNED[king * 64 + from]) && !this.safe(from, to)) return;
      list.push(moveOf(from, to, 0));
    };
    const advance = (from: Square, to: Square) => {
      if ((checked || ALIGNED[king * 64 + from]) && !this.safe(from, to)) return;
      if (to >= 8 && to < 56) list.push(moveOf(from, to, 0));
      else for (let p = 4; p > 0; p--) list.push(moveOf(from, to, PROMOTIONS[p]));
    };
    const ahead = side ? -8 : 8, second = side ? 6 : 1;
    for (let from = 0; from < 64; from++) {
      const cell = cells[from];
      if (!cell || cell >> 3 !== side) continue;
      const kind = cell & 7;
      if (kind === PAWN) {
        const one = from + ahead;
        if (!cells[one]) {
          advance(from, one);
          if (from >> 3 === second && !cells[one + ahead]) advance(from, one + ahead);
        }
        for (const to of PAWN_TAKES[side][from]) {
          if (cells[to]) { if (cells[to] >> 3 !== side) advance(from, to); }
          else if (to === this.target && this.safe(from, to, to - ahead)) list.push(moveOf(from, to, 0));
        }
      } else if (kind === KNIGHT || kind === KING) {
        for (const to of (kind === KING ? KING_STEPS : KNIGHT_STEPS)[from]) if (!cells[to] || cells[to] >> 3 !== side) add(from, to);
      } else {
        const rays = RAYS[from];
        for (let direction = kind === BISHOP ? 4 : 0, end = kind === ROOK ? 4 : 8; direction < end; direction++) {
          for (const to of rays[direction]) {
            const held = cells[to];
            if (!held || held >> 3 !== side) add(from, to);
            if (held) break;
          }
        }
      }
    }
    if (!checked) this.addCastles(list);
    return list;
  }

  private addCastles(list: Move[]) {
    const cells = this.cells, enemy = otherSide(this.side);
    for (let bit = this.side * 2, end = bit + 2; bit < end; bit++) {
      if (!(this.rights & 1 << bit)) continue;
      const {king, rook} = CASTLES[bit], step = rook > king ? 1 : -1;
      let clear = true;
      for (let at = king + step; at !== rook; at += step) if (cells[at]) clear = false;
      if (clear && !this.bears(king + step, enemy) && !this.bears(king + 2 * step, enemy)) list.push(moveOf(king, king + 2 * step, 0));
    }
  }

  /** Plays a legal move; an illegal one corrupts the board. */
  make({from, to, promotion}: Move) {
    const cells = this.cells, side = this.side, moving = cells[from], kind = moving & 7;
    const passing = kind === PAWN && to === this.target, taken = passing ? to + (side ? 8 : -8) : to, captured = cells[taken];
    this.past.push(from | to << 6 | promotion << 12, moving, captured, this.rights, this.target, this.takeable, this.quiet, this.low, this.high);
    if (captured) { this.toggle(captured, taken); cells[taken] = 0; }
    this.shift(from, to, moving, promotion ? code(side, promotion) : moving);
    if (kind === KING) {
      this.kings[side] = to;
      if (to - from === 2 || from - to === 2) {
        const corner = to > from ? from + 3 : from - 4, beside = (from + to) / 2;
        this.shift(corner, beside, cells[corner], cells[corner]);
      }
    }
    const rights = this.rights & CASTLE_KEEP[from] & CASTLE_KEEP[to];
    this.low ^= CASTLE_LOW[this.rights] ^ CASTLE_LOW[rights] ^ TURN_LOW;
    this.high ^= CASTLE_HIGH[this.rights] ^ CASTLE_HIGH[rights] ^ TURN_HIGH;
    this.rights = rights;
    this.hashFile(this.takeable);
    this.side = otherSide(side);
    this.number += side;
    this.quiet = kind === PAWN || captured ? 0 : this.quiet + 1;
    this.target = kind === PAWN && (to - from === 16 || from - to === 16) ? (from + to) / 2 : -1;
    this.takeable = this.canTake(this.target) ? this.target : -1;
    this.hashFile(this.takeable);
  }

  /** @throws RangeError when no move has been made. */
  unmake() {
    const past = this.past;
    if (!past.length) throw new RangeError('no move to take back');
    const at = past.length - 9, move = past[at], moving = past[at + 1], captured = past[at + 2];
    const from = move & 63, to = move >> 6 & 63, cells = this.cells, side = otherSide(this.side), kind = moving & 7;
    this.side = side;
    this.number -= side;
    this.rights = past[at + 3];
    this.target = past[at + 4];
    this.takeable = past[at + 5];
    this.quiet = past[at + 6];
    this.low = past[at + 7];
    this.high = past[at + 8];
    past.length = at;
    cells[from] = moving;
    cells[to] = 0;
    cells[kind === PAWN && to === this.target ? to + (side ? 8 : -8) : to] = captured;
    if (kind === KING) {
      this.kings[side] = from;
      if (to - from === 2 || from - to === 2) {
        const corner = to > from ? from + 3 : from - 4, beside = (from + to) / 2;
        cells[corner] = cells[beside];
        cells[beside] = 0;
      }
    }
  }

  private shift(from: Square, to: Square, moving: number, arriving: number) {
    this.toggle(moving, from);
    this.toggle(arriving, to);
    this.cells[from] = 0;
    this.cells[to] = arriving;
  }

  private toggle(cell: number, at: Square) {
    this.low ^= PIECE_LOW[cell * 64 + at];
    this.high ^= PIECE_HIGH[cell * 64 + at];
  }

  private hashFile(at: number) {
    if (at < 0) return;
    this.low ^= FILE_LOW[at & 7];
    this.high ^= FILE_HIGH[at & 7];
  }

  private rehash() {
    this.low = CASTLE_LOW[this.rights] ^ (this.side ? TURN_LOW : 0);
    this.high = CASTLE_HIGH[this.rights] ^ (this.side ? TURN_HIGH : 0);
    this.cells.forEach((cell, at) => { if (cell) this.toggle(cell, at); });
    this.hashFile(this.takeable);
  }
}
