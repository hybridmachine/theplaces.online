import {createHash} from 'node:crypto';
import {appendFileSync, existsSync, readFileSync, readdirSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {Worker, isMainThread, parentPort} from 'node:worker_threads';
import {boardOf} from '../shared/chess/game.ts';
import {OPPONENTS, chooseMove} from '../shared/chess/opponents.ts';
import type {Opponent} from '../shared/chess/opponents.ts';
import {historyOf, middleGames, playFixture} from './chess-games.ts';
import type {Fixture, Player, Result} from './chess-games.ts';
import {estimate, gap, tally} from './chess-rating.ts';

const HELP = `Plays the chess opponents against each other or against an outside program.

  node scripts/chess-match.ts --ladder --games 100
      Each opponent against the one below it.
  node scripts/chess-match.ts --against <path> --rating 1600,1800,2000 --opponent captain --games 100
      One opponent against a UCI program held to each rating by UCI_LimitStrength and UCI_Elo, then one estimate
      from them all. The program has one thread, 16 MB of hash and a fixed number of positions a move.
  node scripts/chess-match.ts --seconds
      The median and 95th percentile time each opponent takes over positions from the middle of games. Run it alone.

  --games <n>          games in each pairing or at each rating, 100 unless given; for --seconds, games to take positions from
  --opponent <id>      ${OPPONENTS.map(({id}) => id).join(', ')}; with --ladder, only this one against the one below
  --program-nodes <n>  positions the outside program looks at for each move, 50000 unless given
  --scale <x>          multiplies our opponents' own node limits, for quick trials
  --workers <n>        games at once, 6 unless given
  --log <file>         keeps each finished game, and carries on from there when run again

Each opening is four random half-moves that leave the sides within half a pawn, played once with each colour.
Margins are 95%. No game depends on how fast the machine is, or on what else it is doing.

To save time a game stops as won once both sides' own scores have put the same side more than 9 pawns ahead for 4 moves
each, and as drawn once both have been within 0.1 of level for 10 moves each after move 60. Games with the ship's boy,
the cook or the carpenter are always played out, since being ahead is not yet winning for them.`;

interface Contest {name: string; first: Player; second: Player; level: number | null}

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const count = (text: string, name: string) => {
  const value = Number(text);
  return Number.isInteger(value) && value > 0 ? value : fail(`--${name} needs a whole number above 0`);
};

// What the results depend on. A log made with anything else is not carried on.
const fingerprint = (contests: readonly Contest[]) => {
  const hash = createHash('sha256').update(JSON.stringify(contests)), rules = new URL('../shared/chess/', import.meta.url);
  for (const file of readdirSync(rules).sort()) hash.update(readFileSync(new URL(file, rules)));
  return hash.update(readFileSync(new URL('chess-games.ts', import.meta.url))).digest('hex').slice(0, 16);
};

const percent = (share: number) => `${(share * 100).toFixed(1)}%`;
const report = ({name}: Contest, results: readonly number[]) => {
  const {games, points, share, margin} = tally(results);
  return `${name}: ${points} of ${games}, ${percent(share)} ±${(margin * 100).toFixed(1)}, ${share > 0 && share < 1 ? `${Math.round(gap(share))} points of rating` : 'a clean sweep'}`;
};

const playAll = async (contests: readonly Contest[], games: number, workers: number, log: string | undefined) => {
  const mark = fingerprint(contests), results = contests.map(() => new Map<number, number>());
  if (log && existsSync(log)) {
    const [head, ...lines] = readFileSync(log, 'utf8').trimEnd().split('\n');
    if (head !== mark) fail(`${log} was made with other settings or other code; use a new file`);
    for (const line of lines) {
      const [contest, number, points] = line.split(' ').map(Number);
      if (number < games) results[contest].set(number, points);
    }
    console.log(`Carrying on from ${lines.length} games`);
  } else if (log) appendFileSync(log, `${mark}\n`);

  // Every contest advances together, so an interrupted run says something about each.
  const waiting = Array.from({length: games}, (_, number) => contests.map((_, contest) => ({contest, number})))
    .flat().filter(({contest, number}) => !results[contest].has(number));
  let played = 0;
  await Promise.all(Array.from({length: Math.min(workers, waiting.length)}, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    let contest = 0;
    const next = () => {
      const job = waiting.shift();
      if (!job) { void worker.terminate(); resolve(); return; }
      ({contest} = job);
      const {first, second} = contests[contest];
      worker.postMessage({number: job.number, first, second} satisfies Fixture);
    };
    worker.on('error', reject);
    worker.on('message', ({number, points, ending, moves}: Result) => {
      results[contest].set(number, points);
      if (log) appendFileSync(log, `${contest} ${number} ${points} ${ending} ${moves}\n`);
      if (++played % 10 === 0) console.log(`${new Date().toTimeString().slice(0, 8)} ${report(contests[contest], [...results[contest].values()])}`);
      next();
    });
    next();
  })));

  console.log('');
  const all = contests.map((contest, index) => ({contest, results: [...results[index].values()]}));
  for (const {contest, results: points} of all) console.log(report(contest, points));
  const levels = all.flatMap(({contest: {level}, results: points}) => level === null ? [] : [{level, results: points}]);
  if (levels.length) {
    const {rating, margin} = estimate(levels);
    console.log(`Estimated rating ${Math.round(rating)} ±${Math.round(margin)}`);
  }
};

const timeAll = (opponents: readonly Opponent[], games: number) => {
  const positions = middleGames(OPPONENTS[2], games);
  console.log(`${positions.length} positions`);
  for (const opponent of opponents) {
    const times = positions.map((game, seed) => {
      const board = boardOf(game), history = historyOf(game), start = performance.now();
      chooseMove(board, opponent, seed, history);
      return performance.now() - start;
    }).sort((a, b) => a - b);
    const at = (share: number) => `${(times[Math.ceil(times.length * share) - 1] / 1000).toFixed(3)} s`;
    console.log(`${opponent.name}: median ${at(.5)}, 95th percentile ${at(.95)}`);
  }
};

const main = async () => {
  const {values} = parseArgs({options: {
    ladder: {type: 'boolean'}, against: {type: 'string'}, seconds: {type: 'boolean'}, help: {type: 'boolean'},
    rating: {type: 'string', default: '1800'}, opponent: {type: 'string'}, games: {type: 'string', default: '100'},
    'program-nodes': {type: 'string', default: '50000'}, scale: {type: 'string', default: '1'}, workers: {type: 'string', default: '6'}, log: {type: 'string'}
  }});
  const games = count(values.games, 'games'), scale = Number(values.scale);
  if (!(scale > 0)) fail('--scale needs a number above 0');
  const crew = OPPONENTS.map(opponent => ({...opponent, nodes: Math.round(opponent.nodes * scale)}));
  const chosen = values.opponent === undefined ? crew : crew.filter(({id}) => id === values.opponent);
  if (!chosen.length) fail(`no opponent is called ${values.opponent}`);

  if (values.help) { console.log(HELP); return; }
  if (values.seconds) { timeAll(chosen, games); return; }
  const contests: Contest[] = [];
  if (values.ladder) {
    for (const first of chosen) {
      const below = crew[crew.indexOf(first) - 1];
      if (below) contests.push({name: `${first.name} v ${below.name.toLowerCase()}`, first, second: below, level: null});
    }
  } else if (values.against) {
    if (chosen.length > 1) fail('--against needs an --opponent');
    const path = values.against, nodes = count(values['program-nodes'], 'program-nodes');
    for (const text of values.rating.split(',')) {
      const rating = count(text, 'rating');
      contests.push({name: `${chosen[0].name} v ${rating}`, first: chosen[0], second: {path, rating, nodes}, level: rating});
    }
  }
  if (!contests.length) fail(HELP);
  await playAll(contests, games, count(values.workers, 'workers'), values.log);
};

if (isMainThread) await main();
else parentPort?.on('message', (fixture: Fixture) => { void playFixture(fixture).then(result => parentPort?.postMessage(result)); });
