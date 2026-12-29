import {Board, KING, KNIGHT, LIGHT, PAWN, START, nameOf} from './board.ts';
import type {Move, Square} from './board.ts';
import {FARTHEST, PATIENCE, POINTS, factsOf, falls, isMate, lastLoss, lasts, leadOf, matesIn, mayNet, once} from './facts.ts';
import type {Fact} from './facts.ts';
import {boardOf, taken, victimOf} from './game.ts';
import type {Ending, Game} from './game.ts';
import {attacksIn, type Attack} from './guide.ts';
import {PIECE_NAMES, asDone, inWords} from './notation.ts';
import {NO_REASON, listed, sentence} from './reasons.ts';
import {search, type Line} from './search.ts';
import {WARN, crowned, dangerOf, itOr, lostTo, mine, pictureOf, sceneOf, who, type Danger, type Scene} from './warnings.ts';

/**
 * The moves on which a finished game turned, and what is said of each. As with the warnings, the searches only decide what is worth a word. What a
 * move led to is read from the game where dark did it, and is told as something dark could have done where it didn't. Both have been proved on the
 * board, by the same measures as the swallow's reasons. What can't be proved is told as an opinion.
 */

/**
 * `ply` is how many half-moves came before it. A `chance` is a win that was passed over, and a `mistake` made things worse. `sure` is false for an
 * opinion. `at` is the square it is about, `squares` are the others it speaks of, and `strikes` what to draw. All are as the board stood before the
 * move.
 */
export interface TurningPoint {
  ply: number; played: Move; better: Move; kind: 'mistake' | 'chance'; title: string; ledTo: string; instead: string;
  sure: boolean; at: Square; squares: Square[]; strikes: Attack[];
}

/**
 * How many positions each search may look at. `check` is for the second look at a move about to be told of, whose better one has to be better by
 * `margin`. In hundredths of a pawn, a drop of `loss` is worth a word, though what can be proved needs no more than a warning's. A game is `decided`
 * when one side is that far ahead, on both sides of the move. `most` is as far ahead as anybody is counted, so that what matters is who was winning.
 * `mate` is the longest that counts as passed over while light stayed far ahead, `fewest` the moves there must be for anything to look back at, and
 * `told` the most that are told.
 */
export const LOOK = {nodes: 40_000, check: 150_000, loss: 150, margin: 100, decided: 700, most: 1000, mate: 2, fewest: 3, told: 3};

const same = (a: Move, b: Move | undefined) => a.from === b?.from && a.to === b.to && a.promotion === b.promotion;
const clamp = (score: number) => Math.max(-LOOK.most, Math.min(LOOK.most, score));
const winning = (score: number) => score >= LOOK.loss ? 1 : score <= -LOOK.loss ? -1 : 0;
/** Whether there is enough of the game to look back at. */
export const canLookBack = ({moves, ending}: Game) => ending !== null && moves.length + 1 >> 1 >= LOOK.fewest;

/** Every position of the game that can be searched, with the `placement()` of each before it. Those with light to move are `before` a move, and the others `after` one. */
export function* positionsOf({moves}: Game): Generator<{board: Board; history: string[]}> {
  const board = Board.fromFen(START), history: string[] = [];
  for (let ply = 0; ply <= moves.length; ply++) {
    if (board.moves().length) yield {board: board.clone(), history: [...history]};
    if (ply < moves.length) { history.push(board.placement()); board.make(moves[ply]); }
  }
}

// ——— What each move did ———

type Drawn = 'stalemate' | 'repetition' | 'fifty' | 'material';
const DRAWS: readonly Drawn[] = ['stalemate', 'repetition', 'fifty', 'material'];
const drawOf = (ending: Ending | null): Drawn | null => DRAWS.find(kind => kind === ending?.kind) ?? null;

type Came = 'yes' | 'no' | 'ended';
/** A move of light's that may be worth a word. `best` is the best line there was, and `fell` how far light's standing fell, as it counts here. */
interface Case extends Scene {
  ply: number; best: Line; stands: number; fell: number;
  /** What dark could do next, and whether dark did. `replied` is what it did, if the game went on. */
  danger: Danger | null; isDone: boolean; replied: Move | undefined;
  /** Whether what dark's reply began came to pass: it did, or dark let it go, or the game ended first. */
  came: Came;
  /** Whether dark did something else, and took the piece it could have taken with the very next move. */
  isLate: boolean;
  /** How the game was drawn, by this move or by the answer to it. */
  drawn: Drawn | null; isMissed: boolean;
  /** Two that share it are about the same danger, or the same chance. */
  about: string;
}

// `rest` begins with what dark did instead.
const isLateIn = ({made}: Scene, danger: Danger, rest: readonly Move[]) => {
  const at = victimOf(made, danger.reply), [other, mine, next] = rest; if (danger.kind !== 'takes' || !next) return false;
  const board = made.clone(); if (victimOf(board, other) === at) return false; board.make(other); board.make(mine); return victimOf(board, next) === (mine.from === at ? mine.to : at);
};

// Whether the best line is a mate that the move passed over. One that is only a move or two slower hasn't been.
const missesMate = ({board, made}: Scene, best: Line, after: Line | null) => {
  const {mate, moves: [move]} = best; if (mate === null || mate < 1 || mate > FARTHEST || !once(board, move, () => falls(board, mate - 1, {count: PATIENCE}))) return false;
  return !isMate(made) && !(after?.mate && after.mate < 0 && -after.mate <= Math.max(LOOK.mate, mate - 1));
};

// A capture or a mate has happened once it is made. What takes a move or two more has to be looked for in the rest of the game, or the words would
// tell of a piece that was never taken.
const cameOf = ({made}: Scene, danger: Danger, rest: readonly Move[], isMated: boolean): Came => {
  if (danger.kind === 'takes' || danger.kind === 'mate' && danger.within === 1) return 'yes';
  const most = danger.kind === 'mate' ? 2 * danger.within + 1 : danger.kind === 'opens' ? 6 : 5, seen = rest.slice(0, most), otherwise = rest.length < most ? 'ended' : 'no';
  if (danger.kind === 'mate') return isMated && rest.length <= most ? 'yes' : otherwise;
  // Light's lead is counted once it has answered, unless the game went no farther.
  const board = made.clone(), stood = -leadOf(made); let hunted = danger.kind === 'fork' ? danger.targets : danger.kind === 'dooms' ? [danger.on] : [];
  for (const [i, next] of seen.entries()) {
    const prey = victimOf(board, next); if (i && board.turn !== LIGHT && hunted.includes(prey)) return 'yes';
    hunted = hunted.map(at => at === next.from ? next.to : at); board.make(next);
    if (danger.kind === 'opens' && (board.turn !== LIGHT || i === rest.length - 1) && stood - (board.turn === LIGHT ? leadOf(board) : -leadOf(board)) > POINTS[PAWN]) return 'yes';
  }
  return otherwise;
};

const casesOf = (game: Game, before: readonly Line[], after: readonly Line[]): Case[] => {
  const {moves, ending} = game, board = Board.fromFen(START), draw = drawOf(ending), cases: Case[] = [];
  // When whatever stands on each square came there.
  const since = new Array<number>(64).fill(-1);
  for (const [ply, move] of moves.entries()) {
    const nth = ply >> 1, best = before[nth], isLast = ply === moves.length - 1, scene = sceneOf(board, move), {made} = scene;
    if (board.turn === LIGHT && best?.moves.length && board.moves().length > 1) {
      const next = before[nth + 1], replied: Move | undefined = moves[ply + 1], drawn = isLast || ply === moves.length - 2 ? draw : null, line = after[nth] ?? null, ended = isLast && !made.moves().length;
      // Light stood no better after its move than it did after dark's answer, which was looked into one move farther.
      const stands = drawn ? 0 : ended ? Infinity : line ? Math.min(-line.score, next?.score ?? Infinity) : best.score, fell = clamp(best.score) - clamp(stands), isMissed = missesMate(scene, best, isLast ? null : line);
      const isDecided = stands > LOOK.decided || best.score < -LOOK.decided, isWorth = fell >= WARN.loss && !isDecided || isMissed && (best.mate ?? 0) <= LOOK.mate;
      if (isWorth) {
        // What dark did is asked about first, as if it had been expected.
        const did: Line | null = !replied || drawn ? null : next ? {moves: [replied, ...next.moves], score: -next.score, mate: next.mate === null ? null : next.mate < 0 ? 1 - next.mate : -next.mate}
          : ending?.kind === 'checkmate' ? {moves: [replied], score: -best.score, mate: 1} : null;
        const real = did && dangerOf(board, move, best, did), isDone = !!real && same(real.reply, replied), danger = isDone ? real : drawn || !line ? null : dangerOf(board, move, best, line), on = danger && lostTo(made, danger);
        const prey = victimOf(board, best.moves[0]), about = isMissed ? 'mate' : danger?.kind === 'mate' ? 'danger' : danger && on !== null ? `lost ${on} ${on === move.to ? ply : since[on]}` : prey >= 0 ? `prey ${prey} ${since[prey]}` : `${ply}`;
        // The search makes less of a piece given for a pawn than there is in it, so one that is proved lost needs no more than a warning does.
        if (fell >= LOOK.loss || danger || isMissed) {
          const isReal = isDone || !!danger && same(danger.reply, replied);
          cases.push({...scene, board: board.clone(), ply, best, stands, fell, danger, isDone: isReal, came: isReal && danger ? cameOf(scene, danger, moves.slice(ply + 1), ending?.kind === 'checkmate' && ending.winner === 1) : 'yes', isLate: !isReal && !!danger && isLateIn(scene, danger, moves.slice(ply + 1)), replied, drawn, isMissed, about});
        }
      }
    }
    since[move.to] = ply; if (board.at(move.from)?.kind === KING && Math.abs(move.to - move.from) === 2) since[(move.from + move.to) / 2] = ply;
    board.make(move);
  }
  return cases;
};

// ——— What is said ———

// "It" is the piece that has moved, and a piece that isn't where it was is named by what it is.
const ledToOf = (scene: Case, danger: Danger): string => {
  const {made, isDone, came} = scene, isSo = isDone && came === 'yes', {reply} = danger, by = who(made, reply.from), to = nameOf(reply.to), prey = victimOf(made, reply), did = (past: string, could: string) => `${by} ${isDone ? past : `could have ${could}`}`;
  const crown = (words: string) => crowned(reply, words), goes = prey >= 0 ? did('took', 'taken') + ` ${itOr(scene, prey)}` : did('went', 'gone') + ` to ${to}`;
  const words = (): string => {
    switch (danger.kind) {
      case 'mate': return danger.within === 1 ? `${did('gave', 'given')} checkmate on ${to}${crown(', where it became')}.` : `${did('went', 'gone')} to ${to}${crown(isDone ? ' and became' : ' and become')}, and you couldn't ${isSo ? 'stop' : 'have stopped'} checkmate.`;
      case 'fork': return `${goes} and attacked ${listed(danger.targets.map(at => mine(scene, at)))} at once. You couldn't ${isSo ? 'save' : 'have saved'} everything.`;
      case 'dooms': return `${goes}, and you couldn't ${isSo ? 'save' : 'have saved'} ${mine(scene, danger.on)}.`;
      case 'opens': return `${goes}. ${isSo ? 'You couldn\'t help losing' : 'You\'d have lost'} more than a pawn.`;
      case 'takes': return `${goes}${crown(isDone ? ' and became' : ' and become')}. ${costs(scene, danger.end, reply)}`;
    }
  };
  return isSo ? words() : `${words()} ${!isDone ? insteadOf(scene, danger) : came === 'no' ? 'But dark let it go.' : 'The game ended first.'}`;
};
const costs = ({board, made, move, isDone}: Case, end: 'whole' | 'back' | 'vague', take: Move) => {
  const prize = taken(board, move), lost = `a ${PIECE_NAMES[taken(made, take) ?? PAWN]}`, won = prize ? `a ${PIECE_NAMES[prize]} and ` : '';
  if (end === 'vague') return `${isDone ? 'You lost' : 'You\'d have lost'} more than you could win back.`;
  if (end === 'whole') return `${isDone ? 'You' : 'You\'d have'} ${prize ? `won ${won}` : ''}lost ${lost}.`;
  const taker = made.at(take.from)?.kind ?? PAWN, back = prize === taker ? `two ${PIECE_NAMES[taker]}s` : `${won}a ${PIECE_NAMES[taker]}`;
  return `${isDone ? 'You could take back, but you\'d still' : 'Even if you\'d taken back, you\'d'} have given ${lost} for ${back}.`;
};
// What dark did, where it didn't do what it could have.
const insteadOf = (scene: Case, {reply}: Danger) => {
  const {made, replied, isLate} = scene, first = isLate ? 'first' : 'instead'; if (!replied) return 'The game ended first.';
  const prey = victimOf(made, replied); if (prey < 0 || replied.from === reply.from && replied.to === reply.to) return `But dark played something else${isLate ? ' first' : ''}.`;
  return `But dark took ${mine(scene, prey)}${prey === victimOf(made, reply) ? ` with the ${PIECE_NAMES[made.at(replied.from)?.kind ?? PAWN]}` : ''} ${first}.`;
};

const DRAWN: Record<Exclude<Drawn, 'stalemate'>, string> = {
  repetition: 'brought up the same position for the third time', material: 'left neither side enough pieces to give checkmate', fifty: 'made it fifty moves each with no piece taken and no pawn moved'
};
const drawnBy = ({drawn, replied}: Case) => !drawn ? null : drawn !== 'stalemate' ? `${replied ? 'Dark\'s answer' : 'That'} ${DRAWN[drawn]}, so the game was drawn.`
  : replied ? null : 'That left them with no move to make, though their king wasn\'t attacked. This is stalemate, so the game was drawn.';

const MATE = 'That let a checkmate go by.', CHANCE = 'That let a chance go by.', NOT_BACK = 'You didn\'t take back.';
/** Said of a move that cost something, when nothing could be proved of what that was. */
export const OPINION = 'I wouldn\'t have played this, but I can\'t give you a simple reason.';
const GAINS: readonly Fact['kind'][] = ['mate', 'promotes', 'wins', 'takes', 'swaps-well', 'fork', 'wins-soon', 'queens-soon'];
// Whether the better move wins more, for good, than the one that was played can have won.
const passesOver = ({board, move}: Scene, {moves: [better]}: Line, fact: Fact | null) => fact !== null && GAINS.includes(fact.kind) && [1, 2, 3, 4, 5, 6, 7, 8, 9].some(gain => lasts(board, better, gain) && !mayNet(board, move, gain));
const chanceIn = (scene: Case, line: Line, fact: Fact | null) => {
  const {board, move, isMissed} = scene; if (isMissed) return MATE; if (scene.danger || !passesOver(scene, line, fact)) return null;
  const by = lastLoss(board).loss?.by; return by !== undefined && victimOf(board, line.moves[0]) === by && victimOf(board, move) !== by ? NOT_BACK : CHANCE;
};

// These already say why the move is no mistake. Beside the others, it is worth saying that it isn't one.
const TELLING: readonly Fact['kind'][] = [...GAINS, 'stops-mate', 'saves', 'stops-loss', 'only', 'loses-anyway', 'falls'];
const insteadIn = ({board, danger}: Case, line: Line, fact: Fact | null) => {
  const [move] = line.moves, reason = fact && sentence(board, line, fact), isSafe = danger && !(fact && TELLING.includes(fact.kind)) && lasts(board, move, 0) && once(board, move, () => !matesIn(board).length);
  return `${inWords(board, move).replace(/^Castles/, 'Castle')}. ${isSafe ? `This loses nothing.${reason ? ` ${reason}` : ''}` : reason ?? NO_REASON}`;
};
const PAST: Record<string, string> = {move: 'moved', take: 'took', castle: 'castled'};
const titleOf = ({board, move}: Scene) => asDone(board, move, 'You').replace(/^You (\w+)/, (_, does: string) => `You ${PAST[does]}`).replace('where it becomes', 'where it became');

// ——— Which are told ———

// How light stands after a move, by a longer look.
const standing = (board: Board, move: Move) => once(board, move, () => board.moves().length ? -search(board, {nodes: LOOK.check}).lines[0].score : board.inCheck() ? Infinity : 0);
/** The best line that is surely better than what was played, with how light stands after each, or null if a longer look finds none. */
const betterThan = ({board, move, best, drawn}: Case): {line: Line; stands: number; stood: number} | null => {
  const stood = drawn ? 0 : standing(board, move), found = (line: Line) => { const stands = same(line.moves[0], move) ? -Infinity : standing(board, line.moves[0]); return stands - stood >= LOOK.margin ? {line, stands, stood} : null; };
  const first = found(best); if (first) return first;
  for (const line of search(board, {nodes: LOOK.check, lines: 3}).lines) { const other = found(line); if (other) return other; }
  return null;
};
const factIn = (board: Board, line: Line): Fact | null => factsOf(board, line)[0] ?? null;

const pointOf = (scene: Case): TurningPoint | null => {
  const {board, ply, move, danger} = scene, seen = betterThan(scene); if (!seen) return null;
  const {line, stands, stood} = seen, [better] = line.moves, fact = factIn(board, line), draw = drawnBy(scene), chance = draw ? null : chanceIn(scene, line, fact), led = danger && ledToOf(scene, danger);
  // An opinion is worth nothing of a game that the longer look finds as good as won, or where next to nothing was lost by it.
  const isSure = !!(draw ?? chance ?? led); if (!isSure && (clamp(stands) - clamp(stood) < LOOK.margin || stood > LOOK.decided)) return null;
  const picture = danger ? pictureOf(scene, danger) : {at: better.to, squares: [], strikes: draw ? [] : attacksIn(fact, better)};
  return {ply, played: move, better, kind: chance === CHANCE || chance === MATE ? 'chance' : 'mistake', title: titleOf(scene), ledTo: draw ?? ([chance, led].filter(Boolean).join(' ') || OPINION), instead: insteadIn(scene, line, fact), sure: isSure, ...picture};
};

/** The three moves at most on which the game turned, in the order they were played. `before` and `after` have the best line before and after each of light's moves. */
export const turningPoints = (game: Game, before: readonly Line[], after: readonly Line[]): TurningPoint[] => {
  const groups = new Map<string, Case[]>();
  for (const [i, one] of casesOf(game, before, after).entries()) {
    // A mate that hangs over light for several moves, or waits to be given, is one thing only while it lasts.
    const about = one.about === 'mate' || one.about === 'danger' ? [...groups.keys()].find(key => key.startsWith(one.about) && groups.get(key)?.at(-1)?.ply === one.ply - 2) ?? `${one.about} ${i}` : one.about;
    groups.set(about, [...groups.get(about) ?? [], one]);
  }
  // Of one danger, the move after which it came to pass is told, or else the first that let it in. Of one mate, the quickest.
  const ranked = [...groups.values()].map(cases => {
    const told = [...cases].sort((a, b) => Number(b.isDone) - Number(a.isDone) || (a.isMissed && b.isMissed ? (a.best.mate ?? 0) - (b.best.mate ?? 0) : 0) || a.ply - b.ply), [first] = told;
    const {board, best, stands, fell, danger, drawn, isMissed, move} = first, isSure = !!drawnBy(first) || isMissed || !!danger || !same(best.moves[0], move) && !!chanceIn(first, best, factIn(board, best));
    // What was given away comes first, then whatever can be proved, by how much it cost. A mate that made no difference waits for all that changed who was winning.
    const rank = drawn === 'stalemate' ? 0 : isMissed && stands > LOOK.decided ? 3 : isSure ? 1 : winning(best.score) !== winning(stands) ? 2 : 4;
    return {told, rank, fell, ply: first.ply};
  }).sort((a, b) => a.rank - b.rank || b.fell - a.fell || a.ply - b.ply);
  const points: TurningPoint[] = [];
  for (const {told} of ranked) {
    if (points.length === LOOK.told) break;
    for (const one of told) { const point = pointOf(one); if (point) { points.push(point); break; } }
  }
  return points.sort((a, b) => a.ply - b.ply);
};

// Whether light has given a piece for less than it is worth in pawns, once the captures that the line begins with have been made. No search is asked
// what that is worth: a beginner would call it lost.
const isPieceDown = (board: Board, moves: readonly Move[]) => {
  const quiet = board.clone(); for (const move of moves) { if (!quiet.inCheck() && victimOf(quiet, move) < 0 && !move.promotion) break; quiet.make(move); }
  let pieces = 0; for (let at = 0; at < 64; at++) { const piece = quiet.at(at); if (piece && piece.kind !== PAWN) pieces += piece.side === LIGHT ? POINTS[piece.kind] : -POINTS[piece.kind]; }
  return pieces <= -POINTS[KNIGHT] && (quiet.turn === LIGHT ? leadOf(quiet) : -leadOf(quiet)) < 0;
};

/**
 * What to say of a game in which no such move was found. A search can't prove that nothing went wrong, so this only tells what the swallow saw. How the
 * end looked is said only if a longer look agrees with the first, and the pieces with both.
 */
export const closingOf = ({moves, ending}: Game, before: readonly Line[], after: readonly Line[]): {title: string; text: string} => {
  const title = 'I didn\'t see anything go badly wrong.', by = ending?.kind === 'resigned' ? 'you resigned' : ending?.kind === 'time' ? 'your time ran out' : null; if (ending?.winner !== 1) return {title, text: ''};
  const board = boardOf({moves, ending}), forLight = ({score}: Line) => board.turn === LIGHT ? score : -score, first = (board.turn === LIGHT ? before : after).at(-1), line = by ? search(board, {nodes: LOOK.check}).lines[0] : null;
  if (!line || !first || forLight(line) <= -LOOK.loss) return {title: 'I didn\'t see one move that lost it.', text: 'I think it slipped away a little at a time.'};
  return {title, text: forLight(first) <= -LOOK.loss || isPieceDown(board, line.moves) ? '' : `It didn't look lost to me when ${by}.`};
};
