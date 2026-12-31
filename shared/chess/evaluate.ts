import {PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING} from './board.ts';
import type {Board, Kind} from './board.ts';
import {KING_SET, KNIGHT_SET, PAWN_SET, RAYS, countOf, half, lowest, sets} from './geometry.ts';

/** What each kind of piece is worth, in hundredths of a pawn. */
export const WORTH: Record<Kind, number> = {1: 100, 2: 320, 3: 330, 4: 500, 5: 900, 6: 0};

// A middle-game and an endgame score in one number, so that both are added at once.
const pair = (middle: number, end: number) => middle * 65536 + end;
const endOf = (both: number) => both << 16 >> 16;
const middleOf = (both: number) => both - endOf(both) >> 16;

// Bonuses by square, for the side that owns the piece: files a to d, mirrored for e to h, from its own first rank up.
const PLACES: readonly (readonly [middle: string, end: string])[] = [
  ['', ''],
  [`  0   0   0   0
     -8   4  -2 -16
     -8  -2   2   2
    -10  -4   8  20
     -4   4  10  24
      6  14  26  32
     50  60  60  65
      0   0   0   0`,
   `  0   0   0   0
      6   6   4   4
      2   4   0   0
      8   6   0  -4
     18  14   6   0
     40  36  26  20
     80  76  66  60
      0   0   0   0`],
  [`-70 -22 -24 -16
    -26 -22  -8   0
    -20  -4   8  14
    -10   6  16  20
     -6  12  24  32
    -16  14  32  40
    -34 -16  20  20
   -110 -50 -35 -25`,
   `-40 -34 -18 -12
    -30 -14 -10  -2
    -20  -6   2  14
    -12   2  14  22
    -12   4  16  22
    -20  -6  10  14
    -28 -14 -10   4
    -60 -34 -22 -16`],
  [`-16  -4 -14 -12
      0  14   8   4
      0  12  12  10
     -4   6   8  20
     -6   6  14  24
     -4  12  18  16
    -20   0  -4  -6
    -24 -14 -30 -26`,
   `-16  -8 -10  -4
    -10  -8  -2   0
     -6   0   6   8
     -4   2   8  12
     -2   6   8  12
      0   2   6   6
     -6  -2   2   0
    -12 -10  -8  -6`],
  [`-10  -6   4  12
    -30 -10  -8  -2
    -26 -12  -8  -6
    -22 -12  -8   0
    -14  -6   4  10
     -4   8  14  18
     14  16  28  34
     16  16  14  20`,
   ` -4  -2   0  -4
     -6  -4   0   0
     -2   0  -2  -4
      4   4   6   2
      6   6   8   4
      8   8   6   6
     12  12   8   4
     12  10  12  10`],
  [` -8 -12  -8   6
    -14  -6   6   4
     -8   0  -2  -2
     -6  -8  -6  -6
     -8  -8  -6  -8
     -2  -4   0   2
     -8 -26  -4  -8
      0   6  10  10`,
   `-30 -26 -22 -26
    -24 -20 -16 -10
    -14  -6   4   4
     -6   8  12  24
      2  16  22  32
      0  12  24  30
      0  18  24  32
      2  12  16  18`],
  [` 18  34   4 -12
     16  10 -14 -32
    -14 -18 -30 -44
    -34 -30 -42 -56
    -44 -40 -50 -60
    -40 -36 -46 -56
    -36 -32 -42 -52
    -40 -36 -42 -50`,
   `-52 -34 -22 -26
    -28 -12   0   4
    -18  -2  12  18
    -14   6  22  28
     -4  20  30  32
      2  26  32  30
    -10  16  20  20
    -60 -26 -16 -14`]
];
const MATERIAL = [0, pair(82, 112), pair(335, 315), pair(350, 330), pair(470, 540), pair(985, 980), 0];

// Everything a piece is worth for standing where it does, by its cell code and square, negative for dark.
const STANDING = new Int32Array(960);
PLACES.forEach((tables, kind) => {
  if (!kind) return;
  const [middle, end] = tables.map(table => table.trim().split(/\s+/).map(Number));
  for (let at = 0; at < 64; at++) {
    const file = at & 7, index = (at >> 3) * 4 + Math.min(file, 7 - file), both = MATERIAL[kind] + pair(middle[index], end[index]);
    STANDING[kind * 64 + at] = both;
    STANDING[(8 + kind) * 64 + (at ^ 56)] = -both;
  }
});

const squares = Array.from({length: 64}, (_, at) => at);
const where = (fits: (from: number, to: number) => boolean) => sets(squares.map(from => squares.filter(to => fits(from, to))));
const fileOf = (at: number) => at & 7, rankOf = (at: number) => at >> 3;
// The rank as that side counts it, 0 being its own first.
const rise = (side: 0 | 1, at: number) => side ? 7 - (at >> 3) : at >> 3;
const apart = (a: number, b: number) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
const APART = Uint8Array.from({length: 4096}, (_, index) => apart(index >> 6, index & 63));
const FILE_SET = where((from, to) => fileOf(from) === fileOf(to));
const BESIDE_SET = where((from, to) => Math.abs(fileOf(from) - fileOf(to)) === 1);
// By side: the squares ahead on the pawn's own file, and those from which an enemy pawn could stop or take it.
const AHEAD_SET = [where((from, to) => fileOf(from) === fileOf(to) && to > from), where((from, to) => fileOf(from) === fileOf(to) && to < from)];
const AHEAD_BESIDE_SET = [where((from, to) => Math.abs(fileOf(from) - fileOf(to)) === 1 && rankOf(to) > rankOf(from)),
  where((from, to) => Math.abs(fileOf(from) - fileOf(to)) === 1 && rankOf(to) < rankOf(from))];
// The king's own square, those around it and the three beyond them on the enemy's side.
const RING_SET = [1, -1].map(forward => where((from, to) => apart(from, to) <= 1
  || (Math.abs(fileOf(from) - fileOf(to)) <= 1 && rankOf(to) - rankOf(from) === 2 * forward)));
const DARK_SQUARES = 0xaa55aa55 | 0;   // in either half of a set

const mobility = (most: number, value: (moves: number) => readonly [number, number]) =>
  Int32Array.from({length: most + 1}, (_, moves) => pair(...value(moves)));
const root = (moves: number, usual: number, scale: number) => Math.round((Math.sqrt(moves) - Math.sqrt(usual)) * scale);
const MOBILITY = [new Int32Array(0), new Int32Array(0),
  mobility(8, moves => [root(moves, 4, 20), root(moves, 4, 20)]),
  mobility(13, moves => [root(moves, 5, 20), root(moves, 5, 22)]),
  mobility(14, moves => [root(moves, 6, 14), root(moves, 6, 28)]),
  mobility(27, moves => [root(moves, 10, 9), root(moves, 10, 18)])];

// By rank from the pawn's own side.
const PASSED = [0, pair(2, 12), pair(4, 18), pair(10, 34), pair(32, 62), pair(66, 110), pair(110, 170), 0];
const LINKED = [0, pair(4, 2), pair(8, 6), pair(12, 10), pair(22, 24), pair(46, 50), pair(70, 80), 0];
const ISOLATED = pair(-12, -14), DOUBLED = pair(-8, -20), BACKWARD = pair(-9, -9), BLOCKED_PASSER = pair(-6, -22), FREE_PASSER = pair(4, 14);
const BISHOPS = pair(28, 48), OPEN_FILE = pair(28, 12), HALF_OPEN = pair(12, 8), BEHIND = pair(4, 16), KNIGHT_OUTPOST = pair(22, 14), BISHOP_OUTPOST = pair(11, 7);
const BAD_BISHOP = pair(-3, -6), PAWN_THREAT = pair(48, 36), MINOR_THREAT = pair(30, 26), LOOSE = pair(14, 18), TEMPO = 14;
// How hard each kind leans on a square by the king, and how much of the middle game each keeps on the board.
const HITS = [0, 0, 3, 3, 4, 5], PHASES = [0, 0, 1, 1, 2, 4], WHOLE = 24;

// Squares each side attacks: halves by side * 2, then by pawns alone, then by minor pieces.
const attacked = new Int32Array(4), byPawns = new Int32Array(4), byMinors = new Int32Array(4);
const danger = new Int32Array(2);

const pawnAttacks = (standing: ArrayLike<number>) => {
  const light0 = standing[2], light1 = standing[3], dark0 = standing[18], dark1 = standing[19];
  const toLeft0 = light0 & 0xfefefefe, toLeft1 = light1 & 0xfefefefe, toRight0 = light0 & 0x7f7f7f7f, toRight1 = light1 & 0x7f7f7f7f;
  byPawns[0] = toLeft0 << 7 | toRight0 << 9;
  byPawns[1] = toLeft1 << 7 | toLeft0 >>> 25 | toRight1 << 9 | toRight0 >>> 23;
  const downLeft0 = dark0 & 0xfefefefe, downLeft1 = dark1 & 0xfefefefe, downRight0 = dark0 & 0x7f7f7f7f, downRight1 = dark1 & 0x7f7f7f7f;
  byPawns[2] = downLeft0 >>> 9 | downLeft1 << 23 | downRight0 >>> 7 | downRight1 << 25;
  byPawns[3] = downLeft1 >>> 9 | downRight1 >>> 7;
};

/** The pawns of one side, with what its pieces and both kings do for or against its passed pawns. */
const pawns = (board: Board, side: 0 | 1) => {
  const {codes, standing} = board, own = side * 16, enemy = own ^ 16, forward = side ? -8 : 8;
  const own0 = standing[own + 2], own1 = standing[own + 3], their0 = standing[enemy + 2], their1 = standing[enemy + 3];
  const king = board.kingOf(side), theirKing = board.kingOf(side ? 0 : 1);
  let score = 0;
  for (let upper = 0; upper < 2; upper++) {
    for (let set = upper ? own1 : own0; set; set &= set - 1) {
      const at = lowest(set) + upper * 32, low = at * 2, high = low + 1, rank = rise(side, at), front = at + forward;
      const beside0 = BESIDE_SET[low] & own0, beside1 = BESIDE_SET[high] & own1, ahead = AHEAD_SET[side], cone = AHEAD_BESIDE_SET[side];
      const doubled = (ahead[low] & own0 | ahead[high] & own1) !== 0;
      if (doubled) score += DOUBLED;
      const row0 = 255 << (at & 56), linked = half(at, 0) ? beside0 & row0 : beside1 & row0;
      const held = PAWN_SET[side ^ 1][low] & own0 | PAWN_SET[side ^ 1][high] & own1;
      if (linked || held) score += LINKED[rank];
      else if (!(beside0 | beside1)) score += ISOLATED;
      // Backward: every neighbour has gone past, and an enemy pawn guards the square in front.
      else if (!(beside0 & ~cone[low] | beside1 & ~cone[high]) && byPawns[(side ^ 1) * 2 + (front >> 5)] >>> front & 1) score += BACKWARD;
      if (doubled || (ahead[low] | cone[low]) & their0 || (ahead[high] | cone[high]) & their1) continue;
      score += PASSED[rank];
      if (rank < 3) continue;
      const steps = rank - 2;
      score += pair(0, steps * (APART[theirKing * 64 + front] * 5 - APART[king * 64 + front] * 3));
      if (codes[front]) score += BLOCKED_PASSER;
      else if (!(attacked[(side ^ 1) * 2 + (front >> 5)] >>> front & 1)) score += FREE_PASSER * steps;
      // Against bare pawns a passer that outruns the king is as good as a queen.
      const theirPieces = standing[enemy] & ~their0 & ~standing[enemy + 12] | standing[enemy + 1] & ~their1 & ~standing[enemy + 13];
      if (!theirPieces) {
        const goal = (at & 7) + (side ? 0 : 56), left = 7 - rank;
        if (APART[theirKing * 64 + goal] - (board.turn === side ? 0 : 1) > left && !(ahead[low] & standing[own] | ahead[high] & standing[own + 1])) score += pair(0, 450);
      }
    }
  }
  return score;
};

/** The pieces of one side: where they reach, what they threaten there, and how they bear on the enemy king. */
const pieces = (board: Board, side: 0 | 1) => {
  const {codes, standing} = board, own = side * 16, enemy = own ^ 16, us = side * 2, them = us ^ 2;
  const pawn0 = standing[own + 2], pawn1 = standing[own + 3], theirPawn0 = standing[enemy + 2], theirPawn1 = standing[enemy + 3];
  const theirKing = board.kingOf(side ? 0 : 1), ring0 = RING_SET[side ^ 1][theirKing * 2], ring1 = RING_SET[side ^ 1][theirKing * 2 + 1];
  const room0 = ~(pawn0 | standing[own + 12] | byPawns[them]), room1 = ~(pawn1 | standing[own + 13] | byPawns[them + 1]);
  let score = 0, reach0 = byPawns[us], reach1 = byPawns[us + 1], minor0 = 0, minor1 = 0, hits = 0, attackers = 0;
  for (let upper = 0; upper < 2; upper++) {
    for (let set = standing[own + upper] & ~standing[own + 2 + upper] & ~standing[own + 12 + upper]; set; set &= set - 1) {
      const at = lowest(set) + upper * 32, kind = codes[at] & 7, low = at * 2, high = low + 1;
      let to0 = 0, to1 = 0;
      if (kind === KNIGHT) { to0 = KNIGHT_SET[low]; to1 = KNIGHT_SET[high]; }
      else {
        const rays = RAYS[at];
        for (let direction = kind === BISHOP ? 4 : 0, last = kind === ROOK ? 4 : 8; direction < last; direction++) {
          const ray = rays[direction];
          for (let index = 0; index < ray.length; index++) {
            const to = ray[index];
            if (to < 32) to0 |= 1 << to; else to1 |= 1 << to;
            if (codes[to]) break;
          }
        }
      }
      reach0 |= to0;
      reach1 |= to1;
      score += MOBILITY[kind][countOf(to0 & room0, to1 & room1)];
      const near = countOf(to0 & ring0, to1 & ring1);
      if (near) { attackers++; hits += near * HITS[kind]; }
      if (kind === KNIGHT || kind === BISHOP) {
        minor0 |= to0;
        minor1 |= to1;
        const rank = rise(side, at), cone = AHEAD_BESIDE_SET[side];
        if (rank > 2 && rank < 6 && (byPawns[us + upper] >>> at & 1) && !(cone[low] & theirPawn0 | cone[high] & theirPawn1)) {
          score += kind === KNIGHT ? KNIGHT_OUTPOST : BISHOP_OUTPOST;
        }
        if (kind === BISHOP) {
          const shade = (at ^ at >> 3) & 1 ? ~DARK_SQUARES : DARK_SQUARES;
          score += BAD_BISHOP * countOf(pawn0 & shade, pawn1 & shade);
        }
      } else if (kind === ROOK) {
        const file0 = FILE_SET[low], file1 = FILE_SET[high];
        if (!(file0 & pawn0 | file1 & pawn1)) score += file0 & theirPawn0 | file1 & theirPawn1 ? HALF_OPEN : OPEN_FILE;
        else if (AHEAD_SET[side][low] & pawn0 | AHEAD_SET[side][high] & pawn1) score += BEHIND;
      }
    }
  }
  attacked[us] = reach0;
  attacked[us + 1] = reach1;
  byMinors[us] = minor0;
  byMinors[us + 1] = minor1;
  danger[side ^ 1] = attackers > 1 ? hits : hits >> 1;
  return score;
};

/** What one side threatens to take, once both sides' attacks are known. */
const threats = (standing: ArrayLike<number>, side: 0 | 1) => {
  const us = side * 2, them = us ^ 2, enemy = side * 16 ^ 16, theirKing0 = standing[enemy + 12], theirKing1 = standing[enemy + 13];
  const piece0 = standing[enemy] & ~standing[enemy + 2] & ~theirKing0, piece1 = standing[enemy + 1] & ~standing[enemy + 3] & ~theirKing1;
  const heavy0 = standing[enemy + 8] | standing[enemy + 10], heavy1 = standing[enemy + 9] | standing[enemy + 11];
  return PAWN_THREAT * countOf(piece0 & byPawns[us], piece1 & byPawns[us + 1])
    + MINOR_THREAT * countOf(heavy0 & byMinors[us], heavy1 & byMinors[us + 1])
    + LOOSE * countOf(standing[enemy] & ~theirKing0 & attacked[us] & ~attacked[them], standing[enemy + 1] & ~theirKing1 & attacked[us + 1] & ~attacked[them + 1]);
};

/** The cover in front of a king and the pieces bearing on it, for the middle game. */
const shelter = (board: Board, side: 0 | 1) => {
  const {standing} = board, own = side * 16, enemy = own ^ 16, king = board.kingOf(side), rank = rise(side, king);
  const middle = Math.min(6, Math.max(1, king & 7));
  let cost = 0;
  for (let file = middle - 1; file <= middle + 1; file++) {
    const base = (king & 56) + file, ahead = AHEAD_SET[side];
    const cover = nearestAhead(ahead, base, side, standing[own + 2], standing[own + 3]);
    const storm = nearestAhead(ahead, base, side, standing[enemy + 2], standing[enemy + 3]);
    const gap = cover < 0 ? 8 : rise(side, cover) - rank, charge = storm < 0 ? 8 : rise(side, storm) - rank;
    cost += gap === 1 ? 0 : gap === 2 ? 8 : gap === 3 ? 18 : 26;
    if (gap === 8 && storm < 0) cost += 14;
    if (charge < 4) cost += gap < charge && charge - gap === 1 ? 3 : (4 - charge) * 9;
  }
  const queen = standing[enemy + 10] | standing[enemy + 11], hits = danger[side] + (cost >> 3);
  const attack = danger[side] ? Math.min(hits * hits >> (queen ? 3 : 5), 500) : 0;
  return pair(-cost - attack, -(attack >> 3));
};
const nearestAhead = (ahead: Int32Array, from: number, side: 0 | 1, set0: number, set1: number) => {
  const near0 = ahead[from * 2] & set0, near1 = ahead[from * 2 + 1] & set1;
  if (side) return near1 ? 63 - Math.clz32(near1) : near0 ? 31 - Math.clz32(near0) : -1;
  return near0 ? lowest(near0) : near1 ? 32 + lowest(near1) : -1;
};

const kinds = new Int32Array(16);

// How much of an endgame lead can be turned into a win, in sixteenths. `side` is ahead.
const winnable = (side: 0 | 1, standing: ArrayLike<number>) => {
  const own = side * 8, enemy = own ^ 8;
  const force = (base: number) => kinds[base + KNIGHT] * 3 + kinds[base + BISHOP] * 3 + kinds[base + ROOK] * 5 + kinds[base + QUEEN] * 9;
  const ours = force(own), theirs = force(enemy);
  if (!kinds[own + PAWN]) {
    // Without pawns it takes a rook's advantage, and two knights alone can't force mate.
    if (ours - theirs < 4) return ours < 5 ? 0 : 2;
    if (ours === 6 && kinds[own + KNIGHT] === 2 && !kinds[enemy + PAWN]) return 0;
  } else if (ours === 3 && theirs === 3 && kinds[own + BISHOP] && kinds[enemy + BISHOP]) {
    const onDark = (base: number) => ((standing[base * 2 + 6] | standing[base * 2 + 7]) & DARK_SQUARES) !== 0;
    if (onDark(own) !== onDark(enemy)) return 8;
  }
  return 16;
};

// Drives a lone king to the edge, or to a corner the bishop reaches when there is only a bishop and knight.
const drive = (board: Board, side: 0 | 1) => {
  const own = side * 8, king = board.kingOf(side), prey = board.kingOf(side ? 0 : 1), file = prey & 7, rank = prey >> 3;
  let edge = Math.max(3 - file, file - 4) + Math.max(3 - rank, rank - 4);
  if (kinds[own + BISHOP] === 1 && kinds[own + KNIGHT] === 1 && !kinds[own + ROOK] && !kinds[own + QUEEN] && !kinds[own + PAWN]) {
    const dark = (board.standing[own * 2 + 6] | board.standing[own * 2 + 7]) & DARK_SQUARES;
    edge = 2 * (7 - (dark ? Math.min(file + rank, 14 - file - rank) : Math.min(7 - file + rank, file + 7 - rank)));
  }
  return edge * 12 + (14 - Math.abs((king & 7) - file) - Math.abs((king >> 3) - rank)) * 6;
};

/** How the position stands in hundredths of a pawn, for the side to move, without looking ahead. */
export const evaluate = (board: Board): number => {
  const {codes, standing} = board;
  let both = 0, phase = 0;
  kinds.fill(0);
  for (let upper = 0; upper < 2; upper++) {
    for (let set = standing[upper] | standing[16 + upper]; set; set &= set - 1) {
      const at = lowest(set) + upper * 32, cell = codes[at];
      both += STANDING[cell * 64 + at];
      kinds[cell]++;
    }
  }
  for (let kind = KNIGHT; kind < KING; kind++) phase += PHASES[kind] * (kinds[kind] + kinds[8 + kind]);
  if (phase > WHOLE) phase = WHOLE;
  pawnAttacks(standing);
  for (const side of [0, 1] as const) {
    const king = board.kingOf(side) * 2;
    const own = pieces(board, side) + (kinds[side * 8 + BISHOP] > 1 ? BISHOPS : 0);
    attacked[side * 2] |= KING_SET[king];
    attacked[side * 2 + 1] |= KING_SET[king + 1];
    both += side ? -own : own;
  }
  both += pawns(board, 0) - pawns(board, 1) + threats(standing, 0) - threats(standing, 1) + shelter(board, 0) - shelter(board, 1);
  const middle = middleOf(both);
  let end = endOf(both);
  const ahead = end < 0 ? 1 : 0, scale = winnable(ahead, standing), behind = ahead ? 0 : 16;
  end = Math.trunc(end * scale / 16);
  const alone = standing[behind] === standing[behind + 12] && standing[behind + 1] === standing[behind + 13];
  if (alone && scale === 16 && phase >= 2) end += ahead ? -drive(board, 1) : drive(board, 0);
  const score = Math.trunc((middle * phase + end * (WHOLE - phase)) / WHOLE);
  return (board.turn ? -score : score) + (scale ? TEMPO : 0) | 0;
};
