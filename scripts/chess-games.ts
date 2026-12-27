import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {Board, START, moveText, parseMove} from '../shared/chess/board.ts';
import {boardOf, newGame, play} from '../shared/chess/game.ts';
import type {Game} from '../shared/chess/game.ts';
import {consider} from '../shared/chess/opponents.ts';
import type {Opponent} from '../shared/chess/opponents.ts';
import {search} from '../shared/chess/search.ts';

/** An outside chess program held to a rating, thinking for a fixed number of positions a move. */
export interface Program {path: string; rating: number; nodes: number}
export type Player = Opponent | Program;
/** Game `number` of a contest. Each pair of games shares an opening, with `first` playing light in the even one. */
export interface Fixture {number: number; first: Player; second: Player}
/** `points` are those of `first`. `ending` is `ahead` or `level` when the game was stopped rather than finished. */
export interface Result {number: number; points: number; ending: string; moves: string}

const DECIDED = 900, DECIDED_FOR = 4, LEVEL = 10, LEVEL_FOR = 10, LEVEL_FROM = 60;

const lots = (seed: number) => () => seed = seed * 48271 % 2147483647;

/** The same few moves for the same number, drawn by lot until they leave neither side more than half a pawn ahead. */
export const openingOf = (number: number): Game => {
  const lot = lots(number * 7919 + 1);
  for (;;) {
    let game = newGame();
    for (let ply = 0; ply < 4; ply++) {
      const moves = boardOf(game).moves();
      game = play(game, moves[lot() % moves.length]);
    }
    if (Math.abs(search(boardOf(game), {nodes: 20_000}).lines[0].score) <= 50) return game;
  }
};

/** The `placement()` of every position of the game before the present one. */
export const historyOf = ({moves}: Game) => {
  const board = Board.fromFen(START);
  return moves.map(move => {
    const placement = board.placement();
    board.make(move);
    return placement;
  });
};

type Answer = {move: ReturnType<typeof parseMove>; score: number};
interface Seat {answer: (game: Game) => Answer | Promise<Answer>; close: () => void}

const seatCrew = (opponent: Opponent, seed: number): Seat =>
  ({answer: game => consider(boardOf(game), opponent, seed, historyOf(game)), close: () => {}});

// Speaks UCI, the usual language of chess programs.
const seatProgram = async ({path, rating, nodes}: Program): Promise<Seat> => {
  const child = spawn(path, {stdio: ['pipe', 'pipe', 'inherit']});
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
  const failed = new Promise<never>((_, reject) => { child.on('error', reject); });
  const say = (text: string) => child.stdin.write(`${text}\n`);
  // Reads up to the line that starts with `word`, showing each on the way.
  const until = async (word: string, each: (line: string) => void = () => {}) => {
    for (;;) {
      const {value, done} = await Promise.race([lines.next(), failed]);
      if (done) throw new Error(`${path} stopped`);
      if (value.startsWith(word)) return value;
      each(value);
    }
  };
  say('uci');
  const options: string[] = [];
  await until('uciok', line => options.push(line));
  if (!options.some(line => line.includes('name UCI_Elo '))) throw new Error(`${path} can't be held to a rating`);
  const [, lowest, highest] = options.join('\n').match(/name UCI_Elo .*min (\d+) max (\d+)/) ?? [];
  if (rating < Number(lowest) || rating > Number(highest)) throw new Error(`${path} can only be rated ${lowest} to ${highest}`);
  for (const [name, value] of [['Threads', 1], ['Hash', 16], ['UCI_LimitStrength', true], ['UCI_Elo', rating]]) say(`setoption name ${name} value ${value}`);
  say('ucinewgame');
  say('isready');
  await until('readyok');
  return {
    answer: async game => {
      let score = 0;
      say(`position startpos moves ${game.moves.map(moveText).join(' ')}`);
      say(`go nodes ${nodes}`);
      const best = await until('bestmove', line => {
        const [, kind, value] = line.match(/ score (cp|mate) (-?\d+)/) ?? [];
        if (kind) score = kind === 'cp' ? Number(value) : value.startsWith('-') || value === '0' ? -30000 : 30000;
      });
      return {move: parseMove(best.split(' ')[1]), score};
    },
    close: () => { say('quit'); }
  };
};

const seat = (player: Player, seed: number) => 'path' in player ? seatProgram(player) : seatCrew(player, seed);

// Being far ahead is no win yet for someone who looks only a few moves ahead, so their games are played out.
const sees = (player: Player) => 'path' in player || player.depth > 10;

/** Plays one game to its end, or until both sides have long agreed how it will end. */
export const playFixture = async ({number, first, second}: Fixture): Promise<Result> => {
  const swapped = number % 2, players = swapped ? [second, first] : [first, second], mayStop = players.every(sees);
  const seats = [await seat(players[0], number), await seat(players[1], number)];
  // What light's lead was at each move, in the opinion of whoever moved.
  const leads: number[] = [];
  const lately = (moves: number, holds: (lead: number) => boolean) => leads.length >= moves * 2 && leads.slice(-moves * 2).every(holds);
  let game = openingOf(number >> 1), light = -1, ending = '';
  while (light < 0) {
    const side = game.moves.length % 2, {move, score} = await seats[side].answer(game);
    leads.push(side ? -score : score);
    game = play(game, move);
    if (game.ending) { ending = game.ending.kind; light = game.ending.winner === null ? .5 : 1 - game.ending.winner; }
    else if (!mayStop) continue;
    else if (lately(DECIDED_FOR, lead => lead > DECIDED)) { ending = 'ahead'; light = 1; }
    else if (lately(DECIDED_FOR, lead => lead < -DECIDED)) { ending = 'ahead'; light = 0; }
    else if (game.moves.length > LEVEL_FROM * 2 && lately(LEVEL_FOR, lead => Math.abs(lead) <= LEVEL)) { ending = 'level'; light = .5; }
  }
  for (const {close} of seats) close();
  return {number, points: swapped ? 1 - light : light, ending, moves: game.moves.map(moveText).join(' ')};
};

/** Positions from the middle of games the opponent plays against itself, each as the game that led there. */
export const middleGames = (opponent: Opponent, games: number): Game[] => Array.from({length: games}, (_, number) => {
  const found: Game[] = [];
  let game = openingOf(number);
  while (!game.ending && game.moves.length < 70) {
    if (game.moves.length >= 16 && game.moves.length % 9 === 0) found.push(game);
    game = play(game, consider(boardOf(game), opponent, number, historyOf(game)).move);
  }
  return found;
}).flat();
