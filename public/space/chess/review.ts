// The look back at a finished game: the search that goes over it, one position at a time, and then the board as it stood before each of the moves
// that mattered. Nothing here is saved, and nothing changes the game.
import {LIGHT, DARK, moveText, type Board, type Kind, type Move} from '../../../shared/chess/board.ts';
import {boardOf, lost, type Game} from '../../../shared/chess/game.ts';
import {LOOK, positionsOf, type TurningPoint} from '../../../shared/chess/look-back.ts';
import type {Line} from '../../../shared/chess/search.ts';
import type {Engine} from './engine.ts';
import type {Look, Weighed} from './engine-worker.ts';
import {speech, type Saying} from './saying.ts';

/** What can be read of the look back. While it is `looking` there is nothing to step through yet. */
export interface Review {readonly points: readonly TurningPoint[]; readonly at: number; readonly looking: boolean}
/** The game as it stood before one of the moves. */
export interface Stood {readonly board: Board; readonly moves: readonly Move[]; readonly lost: readonly [Kind[], Kind[]]; readonly saying: Saying}

export interface ReviewOptions {
  engine: Pick<Engine, 'lines' | 'look' | 'cancel'>;
  /** It has found what there is to show. */
  found(): void;
  failed(error: unknown): void;
}
const COUNTS = ['none', 'one', 'two', 'three'], END = 'Looking back';

export class ChessReview {
  readonly #options: ReviewOptions;
  // What belongs to one game, kept so that nothing is searched twice if the look back is opened again.
  #game: Game | null = null; #before: Line[] = []; #after: Line[] = []; #weighed: Weighed['weighed'][] = []; #positions: Iterator<{board: Board; history: string[]}> | null = null; #asking: {board: Board; history: string[]} | null = null;
  #points: readonly TurningPoint[] | null = null; #stood: readonly Stood[] = []; #end: Saying | null = null;
  #open = false; #at = 0; #run = 0; #held = false; #wake: (() => void) | null = null;

  constructor(options: ReviewOptions) { this.#options = options; }

  get state(): Review | null { return this.#open ? {points: this.#points ?? [], at: this.#at, looking: !this.#points} : null; }
  /** The position that is being shown, or null for the end of the game. */
  get stood(): Stood | null { return this.#open ? this.#stood[this.#at] ?? null : null; }
  get saying(): Saying | null { return this.stood?.saying ?? (this.#open ? this.#end : null); }

  /** Opens it, and looks the game over first if that hasn't been done. Resolves once there is something to show, or it was closed. */
  async open(game: Game) {
    if (this.#game !== game) { this.#game = game; this.#before = []; this.#after = []; this.#weighed = []; this.#positions = positionsOf(game); this.#asking = this.#points = this.#end = null; this.#stood = []; }
    this.#open = true; this.#at = 0; if (this.#points) return;
    const run = ++this.#run, {engine, found, failed} = this.#options, isOver = () => run !== this.#run;
    try {
      for (;;) {
        if (this.#held) await this.#free(); if (isOver()) return;
        this.#asking ??= this.#positions?.next().value ?? null; const asking = this.#asking; if (!asking) break;
        const [line] = await engine.lines(asking.board.fen(), {nodes: LOOK.nodes, history: asking.history}); if (isOver()) return;
        if (!line?.moves.length) throw new RangeError('nothing was found where there was a move to make');
        (asking.board.turn === DARK ? this.#after : this.#before).push(line); this.#asking = null;
      }
      let said: Look | Weighed;
      do {
        if (this.#held) await this.#free(); if (isOver()) return;
        said = await engine.look(game, this.#before, this.#after, this.#weighed); if (isOver()) return;
        if ('weighed' in said) { if (said.weighed) standing(game, said.weighed, 0, 1); this.#weighed.push(said.weighed); }
      } while ('weighed' in said);
      const {points, end} = said, stood = points.map((point, i) => standing(game, point, i, points.length)); if (this.#held) await this.#free(); if (isOver()) return;
      this.#stood = stood; this.#end = end && speech(end.title, end.text, {label: END}); this.#points = points; found();
    } catch (error) { if (!isOver()) { this.close(); failed(error); } }
  }
  step(by: 1 | -1) { if (this.#points?.[this.#at + by]) this.#at += by; }
  /** Closes it, and ends the search if there still is one. */
  close() {
    const isLooking = this.#open && !this.#points; this.#open = false; this.#run++; this.#wake?.(); if (isLooking) this.#options.engine.cancel();
  }
  /** Asks nothing more until it is let go on. */
  hold(held: boolean) { this.#held = held; if (!held) this.#wake?.(); }
  #free() { return new Promise<void>(resolve => { this.#wake = () => { this.#wake = null; resolve(); }; }); }
}

/** @throws RangeError when the point is not one of the game's own. */
const standing = (game: Game, {ply, played, better, title, ledTo, instead, at, squares, strikes}: TurningPoint, i: number, count: number): Stood => {
  const board = boardOf(game, ply), text = moveText(better), made = game.moves[ply], moves = game.moves.slice(0, ply), then: Game = {moves, ending: null};
  if (board.turn !== LIGHT || !made || moveText(made) !== moveText(played) || !board.moves().some(move => moveText(move) === text)) throw new RangeError(`no such moment in this game: ${ply}, ${text}`);
  const label = `${count > 1 ? `${COUNTS[i + 1][0].toUpperCase()}${COUNTS[i + 1].slice(1)} of ${COUNTS[count]}` : END}, at move ${(ply >> 1) + 1}`;
  return {board, moves, lost: [lost(then, LIGHT), lost(then, DARK)], saying: speech(title, ledTo, {label, better: instead, made: played, ring: at, squares: [...squares], at, arrow: better, attacks: strikes})};
};
