# The Captain's Chess Set Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real chess against five opponents, inside a folding box in the Celestial's great cabin, with a swallow that teaches when asked and a game that waits for you.

**Architecture:** Pure rules, engine and guide live in `shared/chess/`. A lazily loaded `public/space/chess/` holds the 3D world, a DOM-free game controller, the panels and one background worker. `SpaceView` gains one small visit object that draws the chess world in place of the ship. The page gains one small module.

**Tech Stack:** Strict TypeScript, vendored three.js 0.170, a module worker, `localStorage`, `node:test`, Playwright for browser checks.

**Spec:** [The captain's chess set](../specs/2026-12-27-captains-chess-design.md). Read it with this plan. The spec wins on behaviour. Its four pictures are the approved look.

## Global Constraints

- Node.js 24 or newer. No runtime dependencies, no new packages, no WebAssembly, no change to the security policy.
- Source uses relative `.ts` imports, erasable syntax only (no enums), no unchecked casts. Worker URLs use the published `.js` path. New modules stay under 500 lines.
- `shared/` may not import from `public/`, `src/`, `node:` or `three`, or touch `window` or `document`.
- The server stays GET/HEAD only. Nothing about a game leaves the browser. No language model.
- No inline `style` attributes in markup. Setting `element.style` from a script is fine.
- No score, rating, win count, streak, praise or blame anywhere.
- The swallow says only what a test has proved about the board. It never speaks unasked, except in the gentle start or with warnings on.
- Nothing chess-related is requested until the box is opened.
- Exact copy: **Open the chess set**, **Begin**, **I'm new to chess**, **Carry on**, **New game**, **Take back**, **Lower your anchor**, **Dive**, **Rise**, **Fold the box**, **Ask the swallow**, **Play it**, **Take it back**, **Play it anyway**, **Look back**, **Set up again**, "Put this game away for good?", "The chess set won't open just now."
- Until Task 17 the feature is on only with `?chess=1`. `?ship=0` also turns it off.
- Use a throwaway database for every server: `A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start`.
- Work in a worktree on a new branch from `main`. The main checkout holds other people's uncommitted files; take only this plan, the spec and the four `captains-chess` pictures from it.

## Review Focus

1. **A tap lands while a piece is gliding or the computer is thinking, or a double tap wobbles.** No move is made twice, none is made for the other side, and a double tap dives without moving anything. Pinned in Task 6.
2. **A laptop sleeps with a timed game open.** The hours asleep are not charged. Pinned in Task 2.
3. **The captain plays a 10-minute game on a slow phone.** It doesn't lose on time because the phone is slow. Pinned in Task 8.
4. **A phone rotates, or a call interrupts, while a piece is held.** The piece goes back to its square, the board refits, and the clock stops while hidden. Pinned in Task 6.
5. **A second tab plays on while this tab's computer is thinking.** This tab takes up the newer game and drops the late reply. Pinned in Task 8.

## Decisions made in this plan

The spec left these to the builder.

- One mutable `Board` serves the rules, engine and guide, so there is one set of rules to prove.
- Every search starts with empty tables. The same position, limits and seed always give the same move, even after a worker restarts.
- Searches are cancelled by ending the worker and starting another.
- The computer's clock is charged real time, but at most 4 seconds a move. Slow hardware therefore costs it nothing.
- Target ratings, evenly spread: ship's boy 800, cook 1050, carpenter 1300, naturalist 1550, captain 1800.
- During play a transparent, focusable `#chess-board` covers the canvas and takes all pointer and key input. The page's walking and looking code needs no chess cases.

## Files

| File | Responsibility |
| --- | --- |
| `shared/chess/board.ts` | Position, FEN, attacks, legal moves, make and unmake |
| `shared/chess/game.ts` | A game as a list of moves: endings, take-back, why a move is illegal |
| `shared/chess/notation.ts` | Moves and squares in words and in standard notation |
| `shared/chess/clock.ts` | Two clocks. Pure |
| `shared/chess/evaluate.ts`, `search.ts` | What a position is worth, and the search |
| `shared/chess/opponents.ts` | The five opponents and how each chooses |
| `shared/chess/record.ts` | The saved game, written and checked |
| `shared/chess/facts.ts`, `reasons.ts` | Proved facts about a move, and their sentences |
| `shared/chess/guide.ts` | Hints, answers and the gentle start |
| `shared/chess/warnings.ts`, `look-back.ts` | Serious mistakes, and turning points |
| `shared/lakeside-chess.ts` | Where the box lies and its measurements |
| `public/space/chess/index.ts` | `openChess`: loads, warms, draws and disposes of the world |
| `public/space/chess/scene.ts`, `pieces.ts` | The island and the carved pieces |
| `public/space/chess/camera.ts` | Crow's nest, dive and arrival poses. Pure |
| `public/space/chess/motion.ts` | Glides, leaps and captures. Pure |
| `public/space/chess/input.ts`, `keys.ts` | Pointer and keyboard to intentions |
| `public/space/chess/play.ts` | `ChessPlay`: the game in progress. No DOM, no three.js |
| `public/space/chess/engine.ts`, `engine-worker.ts` | The worker and its client |
| `public/space/chess/memory.ts` | `ChessMemory` |
| `public/space/chess/panel.ts`, `swallow-panel.ts`, `chess.css` | Setup, buttons, move list, the swallow's words |
| `public/space/chess/swallow.ts` | The carved bird |
| `public/space/chess/weather.ts` | Sun, lanterns, swell and rain from the shared world |
| `public/space/ship/chess-box.ts` | The folded box in the cabin |
| `public/space/chess-visit.ts` | `ChessVisit`: opening, arriving, inside, leaving |
| `public/chess-page.ts` | The page's button, focus and footer |
| `public/dev/chess-study.html`, `chess-study.ts` | The world on its own, for building and judging |
| `scripts/chess-match.ts` | Opponents against each other and against an outside engine |
| `scripts/check-chess-browser.ts` | Browser checks and captures |

---

### Task 1: The rules

**Files:** Create `shared/chess/board.ts`. Test `test/chess-board.test.ts`. Bring this plan, the spec and its four pictures onto the branch.

**Interfaces — Produces:**

```ts
export type Side = 0 | 1;  export const LIGHT = 0, DARK = 1;
export type Kind = 1 | 2 | 3 | 4 | 5 | 6;  export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export type Square = number;                       // 0–63, a1 = 0, h1 = 7, h8 = 63
export interface Move {from: Square; to: Square; promotion: 0 | 2 | 3 | 4 | 5}
export const START: string;                        // the standard FEN
export const square: (name: string) => Square;     // 'e4' → 28; throws RangeError
export const nameOf: (square: Square) => string;
export const parseMove: (text: string) => Move;    // 'e2e4', 'e7e8q'; throws RangeError
export const moveText: (move: Move) => string;
export class Board {
  static fromFen(fen: string): Board;              // throws RangeError: not 8×8, no single king each, side not to move in check
  fen(): string; clone(): Board;
  readonly turn: Side; readonly halfmoves: number; readonly enPassant: Square | null;
  readonly castling: string;                       // as in FEN
  at(square: Square): {side: Side; kind: Kind} | null;
  moves(): Move[];                                 // legal only
  make(move: Move): void; unmake(): void;          // make expects a legal move
  inCheck(side?: Side): boolean;
  attackers(square: Square, by: Side): Square[];
  placement(): string;                             // identity for repetition; names en passant only when that capture is legal
}
```

Keep an incremental hash inside the class for the search. Piece storage and move lists are the builder's choice, but `moves` and `make` are the engine's inner loop: avoid allocation where it is easy to.

- [ ] **Step 1: Write the failing tests:**
  - `every position is counted`, counting leaf positions to a depth:

    | Position | Depth | Count |
    | --- | --- | --- |
    | `START` | 4 | 197281 |
    | `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1` | 3 | 97862 |
    | `8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1` | 4 | 43238 |
    | `r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1` | 3 | 9467 |
    | `rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8` | 3 | 62379 |
    | `r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10` | 3 | 89890 |

  - `castling passes only through safe squares`: `4k3/8/8/8/8/5r2/8/4K2R w K - 0 1` has no `e1g1`; `1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1` has `e1c1`.
  - `en passant can't uncover the king`: `8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1` has no `e5d6`.
  - `unmake restores everything`: along 200 seeded random games, `fen()` and `placement()` after make then unmake are unchanged, and `Board.fromFen(b.fen()).placement() === b.placement()`.
  - `placement ignores an en passant nobody can take`: after `e2e4` from `START`, `placement()` equals that of the same FEN with `-` for en passant.
  - `broken positions are refused`: nine ranks, two light kings, no dark king, and the waiting side in check each throw `RangeError`.
- [ ] **Step 2:** Run `node --test test/chess-board.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `Board`.
- [ ] **Step 4:** Run `node --test test/chess-board.test.ts && npm run check`. Expected: PASS, in under 10 seconds.
- [ ] **Step 5:** Commit `Add the rules of chess`, with the documents.

---

### Task 2: A game, its words and its clocks

**Files:** Create `shared/chess/game.ts`, `notation.ts`, `clock.ts`. Test `test/chess-game.test.ts`, `test/chess-clock.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**

```ts
// game.ts. A Game never changes; each function returns a new one.
export type Ending = {kind: 'checkmate' | 'resigned' | 'time'; winner: Side}
  | {kind: 'stalemate' | 'repetition' | 'fifty' | 'material' | 'time-draw'; winner: null};
export interface Game {readonly moves: readonly Move[]; readonly ending: Ending | null}
export const newGame: () => Game;
export const boardOf: (game: Game, ply?: number) => Board;       // replayed from START
export const play: (game: Game, move: Move) => Game;             // throws RangeError if illegal or over
export const takeBack: (game: Game) => Game;                     // to the latest earlier position with LIGHT to move
export const canTakeBack: (game: Game) => boolean;               // false before light has moved, or once resigned or timed out
export const resign: (game: Game, side: Side) => Game;
export const runOut: (game: Game, side: Side) => Game;           // 'time', or 'time-draw' if the other side can never win
export const canEverWin: (board: Board, side: Side) => boolean;
export const lost: (game: Game, side: Side) => Kind[];           // that side's captured pieces, in order
export type Why = 'not-yours' | 'blocked' | 'not-how-it-moves' | 'in-check' | 'exposes-king'
  | 'castle-moved' | 'castle-blocked' | 'castle-in-check' | 'castle-through-check';
export const whyNot: (board: Board, from: Square, to: Square) => Why | null;   // null when legal
// notation.ts
export const PIECE_NAMES: Record<Kind, string>;                  // 'pawn' … 'king'
export const inNotation: (board: Board, move: Move) => string;   // 'Nf3', 'exd6', 'O-O', 'e8=Q+', 'Qh4#'
export const inWords: (board: Board, move: Move) => string;      // 'Knight to f3', 'Pawn takes d6', 'Castles, king side'
export const describeSquare: (board: Board, square: Square) => string;   // 'light knight, f3', 'empty, e5'
export const describeEnding: (game: Game) => string;             // one or two sentences
// clock.ts. Milliseconds. `now` is any steadily rising clock.
export interface Clock {readonly left: readonly [number, number]; readonly side: Side | null; readonly at: number}
export const MINUTES = [0, 10, 15, 30] as const;                 // 0 is untimed
export const startClock: (minutes: number, now: number) => Clock;
export const tick: (clock: Clock, now: number) => Clock;         // charges the running side, at most MAX_GAP
export const run: (clock: Clock, side: Side | null, now: number) => Clock;   // ticks first; null stops both
export const give: (clock: Clock, side: Side, ms: number) => Clock;          // time handed back
export const MAX_GAP = 1000;
export const clockText: (ms: number) => string;                  // '9:59', and '0:08' rounded up, so 0:00 means out
```

`canEverWin` is false for a bare king; for one knight or one bishop against a bare king; for one knight against only king and queens; and when both sides have only bishops, all on one colour of square. Otherwise it is true. Neither side able to win is `material`. Checkmate is tested before `fifty` (100 half-moves) and `repetition` (third time).

- [ ] **Step 1: Write the failing tests:**
  - `every ending is recognised`: `f2f3 e7e5 g2g4 d8h4` is checkmate, winner `DARK`. `7k/5Q2/6K1/8/8/8/8/8 b - - 0 1` has no legal move and no check. Knights out and back twice is `repetition` on the third occurrence, not the second. A mate on the hundredth half-move is checkmate.
  - `running out of time against a lone king is a draw`, and against a lone rook is a loss.
  - `taking back returns your move`: after `e2e4 e7e5` it leaves none; after `e2e4 e7e5 g1f3` it leaves two (the reply hadn't come); after the mate above it leaves `f2f3 e7e5` with `ending` null; after light gives mate it removes one move. After resigning, `canTakeBack` is false.
  - `why a move is refused`: one position for each `Why`, including the two castling FENs from Task 1.
  - `moves read correctly`: both rooks able to reach d1 gives `Rad1`; en passant gives `exd6`; promotion with check gives `e8=Q+`; and the words quoted above.
  - `lost pieces are counted`, including one taken en passant and a promoted queen, which counts as a queen.
  - `sleep isn't charged` (Review Focus 2): with light running, `tick` eight hours later takes exactly `MAX_GAP`.
  - `the clock hands over`: light runs 5 s in 100 ms ticks, then dark runs; light's time stops. `run(…, null, …)` charges neither.
- [ ] **Step 2:** Run `node --test test/chess-game.test.ts test/chess-clock.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** Run the same command and `npm run check`. Expected: PASS.
- [ ] **Step 5:** Commit `Add complete chess games, notation and clocks`.

---

### Task 3: The engine

**Files:** Create `shared/chess/evaluate.ts`, `search.ts`. Test `test/chess-search.test.ts`.

**Interfaces — Consumes:** `Board`. **Produces:**

```ts
export const WORTH: Record<Kind, number>;          // pawn 100, knight 320, bishop 330, rook 500, queen 900, king 0
export const evaluate: (board: Board) => number;   // hundredths of a pawn, for the side to move
export interface Line {moves: Move[]; score: number; mate: number | null}   // for the side to move. mate: moves to mate, negative when being mated
export interface Limits {nodes: number; depth?: number; lines?: number; history?: readonly string[]}   // history: earlier placements
export const search: (board: Board, limits: Limits) => {lines: Line[]; depth: number; nodes: number};
```

Use iterative deepening alpha-beta with a transposition table, quiescence on captures and promotions, null move (not in pawn endings), late-move reductions, and killer and history ordering. Evaluation blends middle game and endgame: material, piece-square tables, mobility, pawn structure, passed pawns, king shelter, bishop pair. Write the tables ourselves; don't copy another engine's. `search` works on a clone, allocates its tables per call, counts quiescence nodes and returns the last completed depth's lines.

- [ ] **Step 1: Write the failing tests:**
  - `it finds mates`: `6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1` gives `a1a8`, mate 1. `kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1` gives `a1a6`, mate 2.
  - `it takes a free queen`: `4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1` gives `c3d5`.
  - `it avoids a draw when winning and takes one when losing`, using `history`.
  - `every move in every line is legal`: 200 seeded positions, 5,000 nodes, three lines each.
  - `the same question gets the same answer`: two calls `deepEqual`.
  - `limits hold`: `nodes` is exceeded by at most 1%, and `depth: 1` completes one depth.
  - `both sides are judged alike`: `evaluate` of a position equals that of its colour-flipped mirror, for 100 positions.
- [ ] **Step 2:** Run `node --test test/chess-search.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Then log nodes per second on the reference laptop from a 1,000,000-node search of the second position in Task 1.
- [ ] **Step 4:** Run the test and `npm run check`. Expected: PASS.
- [ ] **Step 5:** Commit `Add a chess engine`, with the measured speed in the message.

---

### Task 4: Five opponents, and proof of their strength

**This is the gate. If it fails, stop and tell the owner before Task 5.**

**Files:** Create `shared/chess/opponents.ts`, `scripts/chess-match.ts`. Test `test/chess-opponents.test.ts`. Modify the spec (results).

**Interfaces — Consumes:** `search`, `Board`. **Produces:**

```ts
export type OpponentId = 'boy' | 'cook' | 'carpenter' | 'naturalist' | 'captain';
export interface Opponent {id: OpponentId; name: string; label: string; nodes: number; depth: number;
  miss: number; greed: number; spread: number}
export const OPPONENTS: readonly Opponent[];       // weakest first; names and labels from the spec's table
export const chooseMove: (board: Board, opponent: Opponent, seed: number, history: readonly string[]) => Move;
```

How a choice is made: search with several lines, add `greed` to captures, then pick among moves within `spread` of the best, favouring better ones. With chance `miss`, it looks one move ahead without checking the reply, which is how it overlooks a threat. Random numbers come from `seed` and the number of moves played, so a resumed game continues identically. The captain has `miss` and `greed` 0, and a `spread` of 10 for the first eight half-moves only, so his openings vary.

Starting values, to be tuned: boy depth 1, miss .45, greed 40, spread 120. Cook depth 2, .2, 60, 70. Carpenter depth 3, .06, 10, 35. Naturalist 120,000 nodes, .01, 0, 15. Captain 1,200,000 nodes.

- [ ] **Step 1: Write the failing tests:** every choice is legal over 50 seeded games per opponent (cap the captain at 5,000 nodes here); the same seed repeats a game and different seeds differ; the captain takes the free queen and the mate in one from Task 3; over 200 seeds the boy misses the free queen sometimes but not usually; no opponent resigns or offers a draw.
- [ ] **Step 2:** Run `node --test test/chess-opponents.test.ts`. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Write `scripts/chess-match.ts`, playing in `worker_threads`, each seeded opening once with each colour:
  - `node scripts/chess-match.ts --ladder --games 100`: each neighbouring pair. Prints points, percentage and error margin.
  - `node scripts/chess-match.ts --against <path-to-engine> --rating 1800 --opponent captain --games 200`: speaks UCI and sets `UCI_LimitStrength` and `UCI_Elo`.
  - `--seconds`: median and 95th percentile time per move.
- [ ] **Step 6:** Run the ladder. Expected: each opponent takes at least 75 of 100 points from the one below. Tune until it does.
- [ ] **Step 7:** Measure against Stockfish as a separate program on the developer's machine, never added to the repository. It isn't installed here: **ask the owner before installing it.** Play the captain at 1600, 1800 and 2000, and the naturalist at 1400 and 1600. Stockfish can't be set much below 1320, so work out the lower three from the ladder and say that these are estimates. Its scale is for engines, not club players; say that too.
- [ ] **Step 8:** Check reply time: with Chrome slowed four times, the captain's 95th percentile must be at most 8 seconds, and everyone else's at most 4. If it is higher, lower `nodes` for every device and repeat Steps 6 and 7.
- [ ] **Step 9:** Record all results in the spec under "The opponents". **Pass:** captain at 1600 or more, and the ladder separated. **Otherwise stop and tell the owner.**
- [ ] **Step 10:** Run `npm test && npm run check`. Commit `Add five chess opponents and measure them`.

---

### Task 5: The board and pieces

**Files:** Create `public/space/chess/scene.ts`, `pieces.ts`, `camera.ts`, `public/dev/chess-study.html`, `chess-study.ts`. Test `test/chess-scene.test.ts`, `test/chess-camera.test.ts`.

**Interfaces — Consumes:** `Board`. **Produces:**

```ts
// One square is 1 unit. The board's centre is the origin, y is up, light sits at +z: a1 is at [-3.5, 0, 3.5]. The hinge is z = 0.
// camera.ts (pure)
export interface Eye {position: [number, number, number]; target: [number, number, number]; fov: number}
export interface Nest {turn: number; tilt: number; zoom: number}   // tilt up to straight down
export const HOME: Nest;
export const nestEye: (nest: Nest, aspect: number) => Eye;         // the whole board and both slots always fit at zoom 1
export const clampNest: (nest: Nest) => Nest;
export const diveEye: (square: Square, kind: Kind, look: {yaw: number; pitch: number}) => Eye;
export const blocking: (eye: Eye, board: Board) => Square[];
export const between: (a: Eye, b: Eye, t: number) => Eye;          // eased, never below the water or through a piece
export const centreOf: (square: Square) => [number, number, number];
export const slotOf: (side: Side, index: number) => [number, number, number];   // 16 per side; light's losses at +x
// pieces.ts
export const HEIGHTS: Record<Kind, number>;
export function createPieces(THREE, {textures}): {group; place(squares: readonly PieceAt[]): void; triangles: number; dispose(): void};
export interface PieceAt {side: Side; kind: Kind; at: [number, number, number]; lift: number; opacity: number}
// scene.ts
export function createIsland(THREE, {tier, textures}): {scene; mark(marks: Marks): void; resize(tier: string): void; dispose(): void};
export interface Marks {from: Square | null; quiet: Square[]; captures: Square[]; last: [Square, Square] | null; check: Square | null; cursor: Square | null}
```

Pieces are instanced, one mesh per kind and side, with at most 80 draw calls and 200,000 triangles in all. Port the shapes from the approved mockup pictures: anchor king, compass-rose queen, furled-sail bishop, seahorse knight, striped-lighthouse rook, roped bollard pawn. Paint textures in code from fixed seeds. A missing texture leaves plain honey wood and indigo.

- [ ] **Step 1: Write the failing tests:**
  - `the whole board fits`: at 1280 × 800, 390 × 844 and 844 × 390 all four corners of the board and both slot rows project inside the viewport.
  - `every head can be seen`: with real piece meshes and rays from `nestEye(HOME)`, at least 60% of each piece's head is unhidden. Positions: `START`; `r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4` (the knight on c6 behind the bishop on c5); and the last position in Task 1's table. Each head is at least 12 CSS px across at 390 × 844.
  - `a dive looks at its piece` on all 64 squares, for any `look`, and `blocking(eye, board)` lists the pieces to hide because they would fill the lens.
  - `the corners are right`: h1 is a light square, `centreOf(0)` is `[-3.5, 0, 3.5]`, and dark's queen stands on her own colour.
  - `the budget holds`: 32 pieces plus the island stay within the two limits.
  - `the sides differ without colour`: each kind's light and dark geometry or markings differ.
- [ ] **Step 2:** Run both files. Expected: FAIL. **Step 3:** Implement the camera, then the pieces, then the island. Tune `HEIGHTS`, widths and `HOME` until the head test passes.
- [ ] **Step 4:** Make the dev page show any FEN (`?fen=`), orbit, dive and all three tiers. Compare with the approved pictures at 1280 × 800 and 390 × 844 for each crowded position. No console errors.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Carve the captain's board and pieces`.

---

### Task 6: Playing by hand

**Files:** Create `public/space/chess/input.ts`, `keys.ts`, `motion.ts`, `engine.ts`, `engine-worker.ts`. Modify the dev page. Test `test/chess-input.test.ts`, `test/chess-motion.test.ts`, `test/chess-engine.test.ts`.

**Interfaces — Consumes:** Tasks 1–5. **Produces:**

```ts
// input.ts and keys.ts both call `on`, and hold no game state.
export interface Intentions {tap(square: Square | null): void; dive(square: Square): void; lift(square: Square): boolean;   // false: not yours
  drag(point: {x: number; y: number}): void; drop(square: Square | null): void; cancel(): void;
  turn(dx: number, dy: number): void; zoom(factor: number): void; cursor(square: Square): void}
export class BoardInput {constructor(element: HTMLElement, options: {pick(x: number, y: number): Square | null; on: Intentions}); cancel(): void; dispose(): void}
export class BoardKeys {constructor(element: HTMLElement, options: {on: Intentions; speak(square: Square): void}); dispose(): void}
// motion.ts (pure)
export interface Moving {readonly until: number}
export const animate: (before: Board, move: Move, now: number, reduced: boolean) => Moving;
export const piecesAt: (board: Board, lost: readonly [Kind[], Kind[]], moving: Moving | null, now: number) => PieceAt[];
// engine.ts
export interface Engine {chooseMove(fen: string, opponent: OpponentId, seed: number, history: string[]): Promise<Move>;
  lines(fen: string, limits: Limits): Promise<Line[]>; cancel(): void; dispose(): void}   // one question at a time; cancel rejects it with Cancelled
export class Cancelled extends Error {}
export function createEngine(spawn?: () => Worker): Engine;        // restarts a dead worker once, repeats the question, then rejects
```

A press within 6 px (touch 10 px) and 350 ms is a tap; further is a drag. Dragging one of your pieces lifts it, and dragging anywhere else turns the view. Two presses on one piece within 350 ms are a dive. Glides take 450 ms, a seahorse's leap 600 ms, and a capture's lift to its slot 700 ms. With reduced motion each is a 150 ms fade.

- [ ] **Step 1: Write the failing tests:**
  - `a tap selects and a second tap elsewhere moves`; `a drag drops on a square`; dropping off the board or on an illegal square returns the piece.
  - `a wobbling double tap only dives` (Review Focus 1): two presses, each moving 4 px, call `tap` at most once, `dive` once, and never `lift` or `drop`.
  - `a second finger pinches`, putting down whatever was held.
  - `an interruption puts the piece back` (Review Focus 4): `pointercancel`, `blur`, hiding the page and `resize` while holding each call `cancel` once and never `drop`.
  - `keys reach every square`: arrows move the cursor as seen on screen after the view is turned, Enter picks up and puts down, Escape lets go, and handled keys don't reach `window`.
  - `pieces end where the board says`: for castling, en passant, promotion and a capture, `piecesAt` after `until` equals the plain board, and lost pieces are in their slots. At every instant there are 32 pieces or fewer, none twice.
  - `the engine recovers once`: a fake worker that dies answers on the second try; dying twice rejects. `cancel` rejects with `Cancelled`, and a late message is ignored.
- [ ] **Step 2:** Run the three files. Expected: FAIL. **Step 3:** Implement. The worker imports only `shared/chess/`.
- [ ] **Step 4:** On the dev page, wire a plain game against any opponent (`?opponent=cook`), with no clocks or saving.
- [ ] **Step 5:** Play a full game by mouse, one by emulated touch and one by keyboard. During the captain's search, no task on the page's main thread exceeds 50 ms.
- [ ] **Step 6:** Run `npm test && npm run check`. Commit `Play chess on the captain's board`.
- [ ] **Step 7: The owner tries it.** Give the owner the link and three questions: can you always tell the pieces apart, does moving feel right, and are the opponents' mistakes believable? Settle the answers before Task 7.

---

### Task 7: Keeping the game

**Files:** Create `shared/chess/record.ts`, `public/space/chess/memory.ts`. Modify `public/field-notes.ts:251`. Test `test/chess-record.test.ts`, `test/chess-memory.test.ts`, `test/chess-saved.test.ts`, `test/field-notes.test.ts`.

**Interfaces — Consumes:** Task 2. **Produces:**

```ts
// record.ts
export interface Setup {opponent: OpponentId; minutes: 0 | 10 | 15 | 30; warnings: boolean}
export interface Kept extends Setup {game: Game; left: [number, number] | null; seed: number; intro: boolean}   // intro: the gentle start isn't finished
// Stored: {version: 1, rev, opponent, minutes, warnings, moves: 'e2e4 e7e5', left, seed, intro, over: 'resigned' | 'time' | null, by: 0 | 1 | null, waiting: boolean}
// `waiting` is only for the cabin: begun and not over. unpack ignores it.
export const pack: (kept: Kept, rev: number) => unknown;
export const unpack: (value: unknown) => {kept: Kept; rev: number} | null;      // replays every move; other endings are worked out, never read
export const VERSION = 1;
// memory.ts
export const CHESS_KEY = 'a-view:chess:celestial';                 // unreadable text goes to `${CHESS_KEY}:unreadable`
export class ChessMemory {
  constructor(options: {storage: BrowserStorage | null | undefined});
  load(): Kept | null; save(kept: Kept): 'saved' | 'newer' | 'unavailable';
  readonly available: boolean; readonly locked: boolean;           // locked: a later version owns the record
}
```

Follow `public/space/jigsaw/memory.ts`. Compare the moves as well as the revision, since storage lags between tabs.

- [ ] **Step 1: Write the failing tests:**
  - `a game comes back exactly`: untimed, timed, resigned, timed out, checkmated and not yet begun, each `deepEqual`. A 200-move game is under 4 KB.
  - `a damaged record is refused`: an illegal move, a move after mate, an unknown opponent, 12 minutes, negative time, clocks in an untimed game, a fractional seed, and broken text. The original text ends up at the second key.
  - `a later version is left alone`: `locked` is true, `load` returns null, and `save` returns `'unavailable'` and writes nothing.
  - `a newer tab wins`, and so does a different game at the same revision.
  - `failing storage is survived`: `setItem` throws, `save` returns `'unavailable'`, and the game is still held in memory.
  - `test/chess-saved.test.ts`: six literal version 1 records and the games they must produce. Comment at the top: never change these to suit new code.
  - In `field-notes.test.ts`: the message includes "Puzzles and chess are kept separately.", and forgetting a visit leaves both chess keys.
- [ ] **Step 2:** Run the four files. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run them and `npm run check`. Expected: PASS.
- [ ] **Step 5:** Commit `Remember the chess game in the visitor's browser`.

---

### Task 8: A whole game

**Files:** Create `public/space/chess/play.ts`, `panel.ts`, `chess.css`. Modify `public/index.html` (`<section id="chess-panel" aria-label="Chess" hidden></section>` after `#puzzle-table`), the dev page. Test `test/chess-play.test.ts`, `test/chess-panel.test.ts`.

**Interfaces — Consumes:** Tasks 2, 4, 6, 7. **Produces:**

```ts
export type Phase = 'setup' | 'yours' | 'checking' | 'warned' | 'promoting' | 'thinking' | 'over' | 'review';
export class ChessPlay {
  constructor(options: {engine: Engine; memory: ChessMemory; now(): number; random(): number;
    changed(): void; announce(text: string): void; cue(name: ChessCue): void; failed(error: unknown): void});
  readonly phase: Phase; readonly kept: Kept | null; readonly selected: Square | null; readonly suggested: Setup;
  begin(setup: Setup, options?: {gentle?: boolean}): void; carryOn(): void;
  tap(square: Square | null): void; tryMove(from: Square, to: Square): void; promote(kind: Kind): void;
  takeBack(): void; resign(): void; hold(reason: string, held: boolean): void;    // 'hidden' | 'page' | 'away' stop the clock
  frame(now: number): void; leave(): void; dispose(): void;
}
export type ChessCue = 'move' | 'capture' | 'chirp' | 'bell' | 'sand' | 'open' | 'fold';
export function chessPanel(root: HTMLElement, play: ChessPlay, actions: {leave(): void; dive(): void; rise(): void}): {update(): void; back(): boolean; dispose(): void};
```

A quick reply waits until one second has passed. `suggested` is the last choice, or the boy, untimed, without warnings. **New game** asks only when the game is unfinished and has at least one move. The move list shows words with notation beside them.

- [ ] **Step 1: Write the failing tests** with a fake engine and clock:
  - `a game runs from setup to mate`, with the phases in order and each move, check, capture and ending announced once.
  - `nothing moves out of turn` (Review Focus 1): taps on both sides' pieces while `'thinking'` play nothing. A light piece tapped then is selected when the turn comes back.
  - `slow hardware costs the computer nothing` (Review Focus 3): a reply after 30 s takes exactly 4,000 ms from dark's clock.
  - `the clock runs for the game and stops for the page`: it runs in `'promoting'`; `hold` with any reason stops it; two reasons need two releases.
  - `running out ends the game` for either side, and a lone king wins nothing.
  - `taking back while it thinks` cancels the search and removes one move. It works after checkmate. It is absent when timed and after resigning.
  - `coming back mid-reply starts the reply again` with the same seed, and gives the same move.
  - `another tab's game is taken up` (Review Focus 5): storage changes during the search; the late reply is dropped, the newer game is shown, and one line says so.
  - `a finished game stays` on the board after `leave` and `carryOn`, until a new one begins.
  - `a browser that keeps nothing` says so once, not after every move.
  - `an engine that fails twice` saves the game and calls `failed` once.
  - Panel: every button in Global Constraints appears in the right phase and no other; an untimed game's markup contains no clock and not the word "time"; `back()` closes the topmost thing, then returns false.
- [ ] **Step 2:** Run both files. Expected: FAIL. **Step 3:** Implement `play.ts`, then the panel to match the approved pictures. All buttons are at least 44 px. At 390 × 844 the panel never covers a square.
- [ ] **Step 4:** On the dev page: play timed and untimed games, reload in the middle of each, take back, promote, resign, run out of time.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Play whole games of chess and come back to them`.

---

### Task 9: The box in the great cabin

**Files:** Create `shared/lakeside-chess.ts`, `public/space/ship/chess-box.ts`. Modify `public/space/view-settings.ts` (`chessSwitch`, on only for `?chess=1`), `public/space/ship/actions.ts` (`targets`, `cues`), `ship-panel.ts` (`labels`), `room-view.ts`. Test `test/chess-box.test.ts`, `test/ship-actions.test.ts`.

**Interfaces — Produces:**

```ts
// lakeside-chess.ts, in the ship's [station, port, height] frame, metres
export const CHESS_BOX: {centre: [number, number, number]; scale: number; reach: 2.15};   // port −.25; scale: metres per square
export const boxToShip: (point: readonly [number, number, number]) => [number, number, number];   // chess units to the ship. Rank 1 faces the cabin
// chess-box.ts
export function createChessBox(THREE, {art}): {group; set(state: {open: number; waiting: boolean}): void; dispose(): void};   // open 0–1
```

The clear cushion is port −.70 to .60 and station .16 to .84. The cushion is domed: take its height from the bench in `joinery.ts` and stand the box on a level tray. Folded, it is one leaf deep with rank 1's edge toward the cabin. A waiting game leaves it ajar by 4° with a light pawn's head showing. The cabin reads only the record's `waiting` flag, so it needs none of the chess code. Saved controls and the deck archives don't change.

- [ ] **Step 1: Write the failing tests:** the tray and the opened box stay inside the clear cushion and don't meet the pillows, blanket or shutters; the box adds at most two draw calls; a pick through the box gives `chess` and one on bare cushion gives `seat`; `nearby` offers `chess` within reach, and never with the switch off; **Sit at the windows** still works; `node scripts/check-ship-depth.ts` finds no new coplanar faces.
- [ ] **Step 2:** Run `node --test test/chess-box.test.ts test/ship-actions.test.ts`. Expected: FAIL. **Step 3:** Implement. Put `chess` before `seat` in `targets`. The label is **Open the chess set**. Selecting it calls a new `openChess` option of `createShipActions` and leaves the ship's mode at `walking`.
- [ ] **Step 4:** Look at it by day and lamplight, standing and seated, on the full and light tiers.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Set the captain's chess box on the window seat`.

---

### Task 10: Falling in, and coming back

**Files:** Create `public/space/chess/index.ts`, `public/space/chess-visit.ts`, `public/chess-page.ts`. Modify `public/space/space-view.ts` (near `captureKind`, `finishShip`, the `drawShip` call, `step`, `dispose`, `loseContext`), `public/app.ts` (beside `syncShip`; the Escape handler), `eslint.config.mjs`. Test `test/chess-visit.test.ts`, `test/space-view.test.ts`.

**Interfaces — Consumes:** Tasks 5–9. **Produces:**

```ts
// chess/index.ts
export async function openChess(THREE, host: ShipHost, options: {storage; reduced: boolean; signal: AbortSignal}): Promise<ChessWorld>;
export interface ChessWorld {play: ChessPlay; warm(frame: ShipFrame): void; draw(frame: ShipFrame, eye?: Eye): void;
  resize(): void; back(): boolean; describe(): string; dispose(): void}
// chess-visit.ts
export type Stage = 'preparing' | 'arriving' | 'inside' | 'leaving';
export class ChessVisit {constructor(host: ShipHost, options: {changed(): void}); readonly stage: Stage | null; readonly covers: boolean;   // covers: the ship isn't drawn
  open(): Promise<void>; skip(): void; leave(error?: unknown): void; draw(frame: ShipFrame): void; dispose(): void}
export const arrivalEye: (t: number, from: Eye, aspect: number) => {place: 'cabin' | 'deck'; eye: Eye};   // the cut is at t = .45
// SpaceView: `chess: ChessVisit | null`, `chessError: boolean`
```

`space-view.ts` has two lines left under its lint cap of 1340 and `app.ts` about 35 under 500, so they get only calls. Leave both caps alone. (The first stood at 1375 until main's journeys were merged, and is 1340 again.) Arrival is 4,000 ms, leaving 1,200 ms, and with reduced motion each is one 350 ms cross-fade. Draw the existing sky with the chess camera, as `telescope.ts` does.

- [ ] **Step 1: Write the failing tests:**
  - `the cut can't be seen`: at `t = .45` the board's corners, projected from the cabin through `boxToShip` and from the deck, agree within half a pixel at 1280 × 800 and 390 × 844.
  - `any key or tap skips the arrival`, and doesn't also play a move or leave.
  - `playing changes no pose`: the walking pose, place record and ship controls are `deepEqual` before and after. A reload while inside restores the ship at that pose, with the box ajar.
  - `the page knows it's inside`: `captureKind` is null in every stage; walking keys and `tapBottle` do nothing; `drawShip` isn't called while `covers`; Escape goes to `back()`, then `leave()`, and never leaves the ship.
  - `leaving while it loads` cancels it. The late world is disposed of and nothing opens.
  - `a failure leaves you in the cabin`: a rejected import, no `Worker`, a scene that throws and a locked record each set `chessError`, keep the ship, and allow another try.
  - `a lost 3D view` disposes of the visit with the game already saved.
- [ ] **Step 2:** Run both files. Expected: FAIL. **Step 3:** Implement `ChessVisit`, then the calls in `SpaceView`, then the page: body class `at-chess` hides the ship's panel and **Return to Sky Room** and keeps sound, pause, fullscreen, About and Field notes. An open page panel calls `play.hold('page', true)`. Focus moves to the board, and returns to **Open the chess set**.
- [ ] **Step 4:** With `?chess=1`, board the ship, open the box, play, fold it and walk away; repeat at 390 × 844 and with reduced motion. Ten visits leave `renderer.info.memory` unchanged after the first.
- [ ] **Step 5:** Run `npm test && npm run check` and `node scripts/check-ship-browser.ts --study`. Commit `Fall into the captain's chess set and come back`.

---

### Task 11: Facts and reasons

**The most important test in the feature is here.**

**Files:** Create `shared/chess/facts.ts`, `reasons.ts`. Test `test/chess-reasons.test.ts`, `test/chess-oracle.ts` (helper).

**Interfaces — Consumes:** `Board`, `Line`, notation. **Produces:**

```ts
export type Fact =
  | {kind: 'mate'; in: number} | {kind: 'wins'; piece: Kind; on: Square} | {kind: 'saves'; piece: Kind; from: Square}
  | {kind: 'stops-mate'} | {kind: 'stops-loss'; piece: Kind; on: Square}
  | {kind: 'fork'; by: Square; targets: Square[]} | {kind: 'pin' | 'skewer'; by: Square; front: Square; behind: Square}
  | {kind: 'discovers'; by: Square; target: Square} | {kind: 'develops'; piece: Kind; from: Square}
  | {kind: 'castles'} | {kind: 'centre'; square: Square} | {kind: 'open-file'; file: number}
  | {kind: 'passed-pawn'; square: Square} | {kind: 'trades-ahead'; piece: Kind};
export const factsOf: (board: Board, line: Line) => Fact[];        // most important first, about line.moves[0]
export const sentence: (board: Board, line: Line, fact: Fact) => string;
export const reasonFor: (board: Board, line: Line) => {fact: Fact | null; text: string};
export const cautionFor: (board: Board, line: Line) => string | null;   // one true thing about the likely reply
```

With no fact, `text` is "This is the move I'd choose, but I can't give you a simple reason." An idea such as a fork counts only if the line also comes out well for it.

- [ ] **Step 1: Write the oracle** in `test/chess-oracle.ts`: `holds(board, line, fact): boolean`. It uses only `Board` and its own small full-width search, and must not import `facts.ts`, `reasons.ts`, `search.ts` or `evaluate.ts`.
- [ ] **Step 2: Write the failing tests:**
  - `every sentence is true`: 400 seeded positions from opponents' games, spread over openings, middle games and endings, three lines each. Every fact passes the oracle, and every piece and square named in the sentence is really there. Print any failure as FEN, line and sentence.
  - `each reason is found` in a hand-made position for every `kind`, with its exact sentence.
  - `near misses are silent`: a fork whose piece is simply taken, a pin of a piece that isn't worth less than what's behind it, a "free" piece that is defended, and a trade when behind.
  - `words are plain`: no sentence exceeds 25 words, or uses "fork", "pin", "skewer", "develop" or "passed pawn" without explaining it.
- [ ] **Step 3:** Run `node --test test/chess-reasons.test.ts`. Expected: FAIL. **Step 4:** Implement. When the oracle disagrees, fix the fact or narrow it; never loosen the oracle without a position that proves it wrong.
- [ ] **Step 5:** Report how often the best move has a reason. Under 70%, add or widen reasons before going on.
- [ ] **Step 6:** Run `npm test && npm run check`. Commit `Give true reasons for chess moves`.

---

### Task 12: The swallow

**Files:** Create `shared/chess/guide.ts`, `public/space/chess/swallow.ts`, `swallow-panel.ts`. Modify `play.ts`, `panel.ts`, `index.ts`, `chess.css`. Test `test/chess-guide.test.ts`, `test/chess-swallow.test.ts`.

**Interfaces — Consumes:** Task 11, `whyNot`, `Engine`. **Produces:**

```ts
// guide.ts
export interface Hint {nudge: string; look: {square: Square; reach: Square[]; text: string}; move: {move: Move; reason: string; caution: string | null; next: string[]}}
export const hintFrom: (board: Board, lines: readonly Line[]) => Hint;
export const explainPiece: (board: Board, square: Square) => string;
export const explainRefusal: (board: Board, from: Square, to: Square) => string;
export const threatFrom: (board: Board, lines: readonly Line[]) => {text: string; squares: Square[]};   // lines for dark, as if light passed
export const TERMS: Record<'check' | 'checkmate' | 'stalemate' | 'castling' | 'en-passant' | 'promotion' | 'pin', string>;
export const termsIn: (board: Board, last: Move | null) => (keyof typeof TERMS)[];
export const GENTLE_START: readonly string[];                      // four steps, in the spec's order
export const HINT_NODES = 200_000;
// ChessPlay gains
ask(what: 'hint' | 'threat' | {piece: Square} | {refused: [Square, Square]} | {term: keyof typeof TERMS}): Promise<void>;
nextStep(): void; playHint(): void; hush(): void;
readonly saying: {text: string; squares: Square[]; arrow: Move | null; step: 1 | 2 | 3 | null; intro: boolean} | null;
```

`threatFrom` can't ask what dark would do if light is in check; it then explains the check instead. The gentle start is `begin({opponent: 'boy', minutes: 0, warnings: true}, {gentle: true})`.

- [ ] **Step 1: Write the failing tests:**
  - `a hint comes in three steps`, and the nudge names neither the move nor its square. **Play it** plays exactly the move shown.
  - `a late answer is dropped`: moving, taking back or leaving before the search ends shows nothing.
  - `it is silent until asked`: a whole game with warnings off never sets `saying`.
  - `every refusal has its own sentence`, true of the position, for each `Why`.
  - `threats are real`: over 200 positions, each named threat passes Task 11's oracle; a quiet position says there isn't one.
  - `the gentle start teaches the aim`: four steps in order; each can be skipped, and so can all; a reload in the middle resumes it; choosing it sets the boy, no clock and warnings on; an ordinary **Begin** never shows it.
  - `a failed search` says it can't see clearly just now, and play goes on.
  - The panel's text is ordinary readable text in a `role="status"` region, and focus stays where it was.
- [ ] **Step 2:** Run both files. Expected: FAIL. **Step 3:** Implement the guide, then `ChessPlay`, then the panel and bird to match `2026-12-27-captains-chess-guide.jpg`. The bird perches on the rim and flies to the square it is talking about. With reduced motion it simply appears there.
- [ ] **Step 4:** Time a nudge. Expected: within 1 second on the laptop and 2 seconds with Chrome slowed four times. Lower `HINT_NODES` if not, and rerun Task 11's report.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Let the swallow teach`.
- [ ] **Step 6: The owner tries it,** as a newcomer and as themselves. Settle the wording before Task 13.

---

### Task 13: Warnings

**Files:** Create `shared/chess/warnings.ts`. Modify `play.ts`, `swallow-panel.ts`. Test `test/chess-warnings.test.ts`.

**Interfaces — Produces:**

```ts
export type Warning = {kind: 'mate'; in: number; reply: Move; text: string} | {kind: 'loses'; piece: Kind; reply: Move; text: string};
export const warningFor: (board: Board, move: Move, before: Line, after: Line) => Warning | null;   // after: dark's best line once move is made
export const WARN = {nodes: 60_000, loss: 280, lost: -700, wait: 1000};   // two searches; hundredths of a pawn; ms
// ChessPlay gains
readonly warning: Warning | null; answerWarning(choice: 'back' | 'anyway'): void; setWarnings(on: boolean): void;
```

- [ ] **Step 1: Write the failing tests:**
  - `it sees a mate coming`: after `f2f3 e7e5`, `g2g4` warns with mate in 1 and reply `d8h4`. `it sees a queen lost`: after `e2e4 e7e5 d1h5 b8c6`, `h5f7` warns with reply `e8f7`.
  - `it lets good moves pass`: `e2e4` at the start, an even queen trade, a sound sacrifice that mates, and any move when already below `WARN.lost`.
  - `it warns once per move`: **Play it anyway** plays it; choosing the same move after **Take it back** warns again; a different move is judged afresh.
  - `it never holds up the game`: no answer in 1,000 ms plays the move and shows nothing later.
  - `every warning is true`: over 300 seeded positions and moves, Task 11's oracle confirms the mate or the loss.
  - `reading a warning costs time and checking doesn't`: in a timed game the clock runs in `'warned'`, and time spent in `'checking'` is given back.
  - Focus moves to the warning and back to the board. A reload while warned restores the position before the move.
- [ ] **Step 2:** Run `node --test test/chess-warnings.test.ts`. Expected: FAIL. **Step 3:** Implement to match `2026-12-27-captains-chess-warning.jpg`.
- [ ] **Step 4:** Play five games against the boy with warnings on. List every warning in the pull request, and tune `WARN.loss` if any was a nuisance.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Warn before serious mistakes when asked to`.

---

### Task 14: The look back

**Files:** Create `shared/chess/look-back.ts`. Modify `play.ts`, `panel.ts`. Test `test/chess-look-back.test.ts`.

**Interfaces — Produces:**

```ts
export interface TurningPoint {ply: number; played: Move; better: Move; kind: 'mistake' | 'chance'; ledTo: string; instead: string}
export const turningPoints: (game: Game, before: readonly Line[], after: readonly Line[]) => TurningPoint[];   // at most 3, in game order
export const LOOK = {nodes: 40_000, loss: 150, decided: 700, fewest: 3};
// ChessPlay gains
lookBack(): Promise<void>; readonly review: {points: TurningPoint[]; at: number; looking: boolean} | null; reviewStep(by: 1 | -1): void; closeReview(): void;
```

Judge only light's moves, before and after each. Skip a position already beyond `decided` both ways. A `chance` is a missed win; a `mistake` made things worse.

- [ ] **Step 1: Write the failing tests:** a game with one lost queen gives that one point; a game with five mistakes gives the largest three in game order; a clean win gives none and the sentence "Nothing went badly wrong."; a missed mate is a `chance`; a game under three light moves has no **Look back**; resigned and timed-out games do; every `ledTo` and `instead` passes the oracle; leaving or taking back mid-search cancels it; closing returns to the final position.
- [ ] **Step 2:** Run `node --test test/chess-look-back.test.ts`. Expected: FAIL. **Step 3:** Implement. Ask the engine one position at a time, so it can be cancelled and shows a quiet line meanwhile.
- [ ] **Step 4:** Time it on a 40-move game. Expected: 10 seconds on the laptop and 20 with Chrome slowed four times.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Look back at a game's turning points`.

---

### Task 15: Light, weather, sound and words

**Files:** Create `public/space/chess/weather.ts`. Modify `scene.ts`, `index.ts`, `public/sound.ts`, `public/scene-description.ts`, `public/app.ts` (`sceneOptions`, cues). Test `test/chess-weather.test.ts`, `test/sound.test.ts`, `test/chess-description.test.ts`.

**Interfaces — Produces:** `chessLight(calendar, weather, study) → {sun, sky, lanterns, swell, rain}` (numbers 0–1 and colours, pure); `Ambience.chessCue(name: ChessCue)`; `chess: string | null` among the options of `sceneText`, from `ChessWorld.describe()`.

- [ ] **Step 1: Write the failing tests:** over every hour and each weather, the painted light and dark squares, and light and dark pieces, stay at least 3:1 apart in luminance, and the darkest square stays readable; lanterns light at dusk; a private light study applies; pause freezes swell but not a moving piece; reduced motion holds the sea still. Cues are silent when sound is off or the page hidden, and `sand` plays only in a timed game's last minute. The description names whose turn it is, the last move and check, and claims lanterns, rain or the swallow only when drawn.
- [ ] **Step 2:** Run the three files. Expected: FAIL. **Step 3:** Implement. Full tier has one sun and one shadow map; other tiers have painted contact shadows. Sample `foliageMotion`'s wind for the swell. Rain rings fall on the water only.
- [ ] **Step 4:** Play a game with a screen reader and the keyboard alone, without looking. Look at day, dusk, night and rain. Listen to each cue.
- [ ] **Step 5:** Run `npm test && npm run check`. Commit `Light, sound and describe the chess world`.

---

### Task 16: Check everything in a browser

**Files:** Create `scripts/check-chess-browser.ts`, `docs/chess-validation/README.md` and captures. Modify `.gitignore`. Fix whatever it finds.

- [ ] **Step 1:** Write the suite on port 4190 with `CHESS_VALIDATION_DIR`, `SKY_PREVIEW_URL` and `BROWSER_EXECUTABLE`, numbered and grouped like `check-puzzle-browser.ts`: `--games --saving --swallow --page --failures --layouts --motion --requests --budgets --captures`. `--budgets` runs alone.
- [ ] **Step 2:** Cover every line under "In a browser" in the spec, and every row of its failure table, using `?check&chessFail=load|worker|engine|scene|texture|search|context`.
- [ ] **Step 3:** Assert the budgets:

  | What | Limit |
  | --- | --- |
  | Requests before the box is opened | none |
  | Everything downloaded for chess | under 1 MB |
  | Button to first moving frame | under 1.5 s on the laptop |
  | Crow's nest, 32 pieces | 80 draw calls, 200,000 triangles |
  | The folded box | 2 draw calls |
  | Longest stall while the engine thinks | 50 ms |
  | Frame time | no worse than the ship's on the same tier |
  | GPU memory after ten visits | no growth |

- [ ] **Step 4:** Run it, and `check-ship-browser.ts` with `--public`, `--study`, `--actions`, `--trips` and `--frames`, `check-space-browser.ts` and `check-puzzle-browser.ts`. All pass, or each failure is recorded with its cause. Investigate a miss before changing a limit.
- [ ] **Step 5:** Capture the crowded positions by day, dusk, night and rain on a laptop and on portrait and landscape phones. Compare with the approved pictures.
- [ ] **Step 6:** Commit `Check the chess set in a browser`.

---

### Task 17: People, documents and release

**Files:** Modify `public/space/view-settings.ts`, `README.md`, `ARTWORK.md`, `CLAUDE.md`, the spec (**As built**), `docs/chess-validation/README.md`.

- [ ] **Step 1:** Ask the owner to arrange two people: one who has never played and one who plays regularly. Each finishes a game. The newcomer should be able to say one thing they learned. Record what they say, and fix what gets in the way.
- [ ] **Step 2: Write the failing test** in `test/space-view.test.ts`: the box is there with no parameters; `?chess=0` and `?ship=0` remove it and request nothing; `?chess=1` still works. Run it. Expected: FAIL.
- [ ] **Step 3:** Change `chessSwitch` to `get('chess') !== '0'`. Run it. Expected: PASS.
- [ ] **Step 4:** Update the documents. Add **As built** with measured strength, times and known limits, including anything not tried on a real phone.
- [ ] **Step 5:** Run `npm test`, `npm run check`, `npm run docs` and the whole chess suite. Commit `Open the captain's chess set to everyone`.

## Pull requests

One for each step in the spec's order of work, merged in turn: Tasks 1–4, 5–6, 7–8, 9–10, 11–12, 13–14, 15, 16–17. All but the last are hidden behind `?chess=1`. The owner's checkpoints are after Tasks 4 (only if it fails), 6 and 12, and in Task 17.
