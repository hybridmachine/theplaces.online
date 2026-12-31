import {Board, KING, KNIGHT, LIGHT, PAWN, START, moveText, nameOf} from './board.ts';
import type {Move, Square} from './board.ts';
import {FARTHEST, PATIENCE, POINTS, captures, factsOf, falls, isMate, lastLoss, lasts, leadOf, matesIn, mayNet, once} from './facts.ts';
import type {Fact} from './facts.ts';
import {boardOf, taken, victimOf} from './game.ts';
import type {Ending, Game} from './game.ts';
import {attacksIn, type Attack} from './guide.ts';
import {PIECE_NAMES, asDone, inWords} from './notation.ts';
import {listed, sentence} from './reasons.ts';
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
 * How many positions each search may look at. `check` is for the second look at a move about to be told of, and at each of the `lines` that might have
 * been played instead, of which the best has to be better by `margin`. In hundredths of a pawn, a drop of `loss` is worth a word, though what can be
 * proved needs no more than a warning's. A game is `decided` when one side is that far ahead, on both sides of the move. Of that, only what is proved
 * to have been lost is told, after all the rest if light is ahead, and if light is behind only where there is nothing else. `most` is as far ahead as
 * anybody is counted, so that what matters is who was winning. `mate` is the longest that counts as passed over while light stayed
 * far ahead, `fewest` the moves there must be for anything to look back at, and `told` the most that are told.
 */
export const LOOK = {nodes: 28_000, check: 120_000, loss: 150, lines: 3, margin: 100, decided: 700, most: 1000, mate: 2, fewest: 3, told: 3};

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
  /** What light could have taken for good, if that was worth more than what `danger` names. */
  passed: Move | null; isBack: boolean;
  /** Whether light was far ahead all the same, or far behind before it. */
  isAhead: boolean; isBehind: boolean;
  /** The `placement()` of each position there had been, this one too. */
  past: readonly string[];
  /** Whether dark did something else, and took the piece it could have taken with the very next move. */
  isLate: boolean;
  /** How the game was drawn, by this move or by the answer to it. */
  drawn: Drawn | null; isMissed: boolean;
  /** Two that share it are about the same danger, or the same chance. The same move from the same position is the same `slip`. */
  about: string; slip: string;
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

// How many pawns are lost by it, at most.
const costOf = (made: Board, danger: Danger) => danger.kind === 'mate' ? Infinity : POINTS[made.at(lostTo(made, danger))?.kind ?? PAWN];
// The capture that wins the most for good, if that is more than `cost` and the move played can't have won as much. Taking back what has just taken
// something is the plainer thing to tell of, so of that as much will do.
const passedOver = ({board, move}: Scene, cost: number, back: Square | undefined): Move | null => captures(board).filter(take => !same(take, move)).find(take => {
  const least = cost + (victimOf(board, take) === back ? 0 : 1);
  for (let gain = POINTS[taken(board, take) ?? PAWN]; gain >= Math.max(1, least); gain--) if (lasts(board, take, gain)) return !mayNet(board, move, gain);
  return false;
}) ?? null;

// `isBehind` asks for the moves made when light was already hopelessly behind, and only for those.
const casesOf = (game: Game, before: readonly Line[], after: readonly Line[], isBehind = false): Case[] => {
  const {moves, ending} = game, board = Board.fromFen(START), draw = drawOf(ending), cases: Case[] = [], past: string[] = [];
  // When whatever stands on each square came there.
  const since = new Array<number>(64).fill(-1);
  for (const [ply, move] of moves.entries()) {
    past.push(board.placement()); const nth = ply >> 1, best = before[nth], isLast = ply === moves.length - 1, scene = sceneOf(board, move), {made} = scene;
    if (board.turn === LIGHT && best?.moves.length && board.moves().length > 1) {
      const next = before[nth + 1], replied: Move | undefined = moves[ply + 1], drawn = isLast || ply === moves.length - 2 ? draw : null, line = after[nth] ?? null, ended = isLast && !made.moves().length;
      // Light stood no better after its move than it did after dark's answer, which was looked into one move farther.
      const stands = drawn ? 0 : ended ? Infinity : line ? Math.min(-line.score, next?.score ?? Infinity) : best.score, fell = clamp(best.score) - clamp(stands), isMissed = missesMate(scene, best, isLast ? null : line);
      // Of a game that is decided the whole fall counts, as a queen may go without anybody's winning any less.
      const isAhead = stands > LOOK.decided, isDecided = isAhead || best.score < -LOOK.decided, isIdle = isMissed && (best.mate ?? 0) <= LOOK.mate, isWorth = (isDecided ? best.score - stands : fell) >= WARN.loss || isIdle;
      if (isWorth && isBehind === best.score < -LOOK.decided) {
        // What dark did is asked about first, as if it had been expected.
        const did: Line | null = !replied || drawn ? null : next ? {moves: [replied, ...next.moves], score: -next.score, mate: next.mate === null ? null : next.mate < 0 ? 1 - next.mate : -next.mate}
          : ending?.kind === 'checkmate' ? {moves: [replied], score: -best.score, mate: 1} : null;
        const lost = isBehind ? -Infinity : WARN.lost, real = did && dangerOf(board, move, best, did, lost), isDone = !!real && same(real.reply, replied), danger = isDone ? real : drawn || !line ? null : dangerOf(board, move, best, line, lost), on = danger && lostTo(made, danger);
        const back = lastLoss(board).loss?.by, passed = danger && !isMissed ? passedOver(scene, costOf(made, danger), back) : null, isBack = !!passed && victimOf(board, passed) === back;
        const prey = victimOf(board, passed ?? best.moves[0]), about = isMissed ? 'mate' : passed ? `prey ${prey} ${since[prey]}` : danger?.kind === 'mate' ? 'danger' : danger && on !== null ? `lost ${on} ${on === move.to ? ply : since[on]}` : prey >= 0 ? `prey ${prey} ${since[prey]}` : `${ply}`;
        // The search makes less of a piece given for a pawn than there is in it, so one that is proved lost needs no more than a warning does.
        if (danger || isIdle || !isDecided && (fell >= LOOK.loss || isMissed)) {
          const isReal = isDone || !!danger && same(danger.reply, replied);
          cases.push({...scene, board: board.clone(), ply, best, stands, fell, danger, isDone: isReal, came: isReal && danger ? cameOf(scene, danger, moves.slice(ply + 1), ending?.kind === 'checkmate' && ending.winner === 1) : 'yes', isLate: !isReal && !!danger && isLateIn(scene, danger, moves.slice(ply + 1)), replied, drawn, isMissed, about,
            passed, isBack, isAhead, isBehind, past: [...past], slip: `${board.placement()} ${moveText(move)}`});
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
      case 'mate': return danger.within === 1 ? `${did('gave', 'given')} checkmate on ${to}${crown(isDone ? ', where it became' : ', where it would have become')}.` : `${did('went', 'gone')} to ${to}${crown(isDone ? ' and became' : ' and become')}, and you couldn't ${isSo ? 'stop' : 'have stopped'} checkmate.`;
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
  const {board, move, isMissed, passed, isBack} = scene; if (isMissed) return MATE; if (passed) return isBack ? NOT_BACK : CHANCE; if (scene.danger || !passesOver(scene, line, fact)) return null;
  const by = lastLoss(board).loss?.by; return by !== undefined && victimOf(board, line.moves[0]) === by && victimOf(board, move) !== by ? NOT_BACK : CHANCE;
};

// These already say why the move is no mistake. Beside the others, it is worth saying that it isn't one.
const TELLING: readonly Fact['kind'][] = [...GAINS, 'stops-mate', 'saves', 'stops-loss', 'only', 'loses-anyway', 'falls'];
const AGAIN = 'The same position would have come round again, towards a draw.';
const isAgain = ({board, past}: Case, move: Move) => once(board, move, () => past.includes(board.placement()));
// Told as what the swallow would have played, so there is no more to say of a move that has no reason.
const insteadIn = (scene: Case, line: Line, fact: Fact | null) => {
  const {board, danger} = scene, [move] = line.moves, reason = fact && sentence(board, line, fact), isSafe = danger && !(fact && TELLING.includes(fact.kind)) && lasts(board, move, 0) && once(board, move, () => !matesIn(board).length);
  return [`${inWords(board, move).replace(/^Castles/, 'Castle')}.`, isSafe && 'This loses nothing.', reason, isAgain(scene, move) && AGAIN].filter(Boolean).join(' ');
};
const PAST: Record<string, string> = {move: 'moved', take: 'took', castle: 'castled'};
const titleOf = ({board, move}: Scene) => asDone(board, move, 'You').replace(/^You (\w+)/, (_, does: string) => `You ${PAST[does]}`).replace('where it becomes', 'where it became');

// ——— Which are told ———

// How light stands after a move, by a longer look that knows what positions there had been, so that a third standing is a draw here too. A mate that is
// given is far better than one that is still to come.
const GIVEN = 100_000, standing = ({board, past}: Case, move: Move) => once(board, move, () => board.moves().length ? -search(board, {nodes: LOOK.check, history: past}).lines[0].score : board.inCheck() ? GIVEN : 0);
/**
 * The best line there was instead of what was played, by a longer look at each that might be, with how light stands after either. Null if none is better
 * by `margin`. One that only goes back to a position there has been waits until there is no other.
 */
const betterThan = (scene: Case, margin: number): {line: Line; stands: number; stood: number} | null => {
  const {board, move, best, drawn, past} = scene, stood = drawn ? 0 : standing(scene, move), {lines} = search(board, {nodes: LOOK.check, lines: LOOK.lines, history: past.slice(0, -1)}), top = lines.find(({moves: [other]}) => !isAgain(scene, other)) ?? lines[0];
  // What this look already puts far behind its own first choice needs no other. A draw by going round again is no such choice while there is another.
  const near = lines.filter(({score}) => score > top.score - LOOK.loss), all = near.some(({moves: [other]}) => same(other, best.moves[0])) ? near : [...near, best];
  const weighed = all.filter(({moves: [other]}) => !same(other, move)).map(line => ({line, stands: standing(scene, line.moves[0]), stood})).filter(({stands}) => stands - stood >= margin)
    // Two looks at each are less often mistaken than one.
    .sort((a, b) => b.stands + b.line.score - a.stands - a.line.score);
  return weighed.find(({line}) => !isAgain(scene, line.moves[0])) ?? weighed[0] ?? null;
};
const factIn = (board: Board, line: Line): Fact | null => factsOf(board, line)[0] ?? null;

const pointOf = (scene: Case, margin = LOOK.margin): TurningPoint | null => {
  const {board, ply, move, danger, passed} = scene, seen = betterThan(scene, margin); if (!seen) return null;
  const {line, stands, stood} = seen, [better] = line.moves, fact = factIn(board, line), draw = drawnBy(scene), chance = draw ? null : chanceIn(scene, line, fact), led = danger && !passed && ledToOf(scene, danger);
  // An opinion is worth nothing of a game that the longer look finds as good as won or lost either way, or where next to nothing was lost by it.
  const isSure = !!(draw ?? chance ?? led); if (!isSure && (clamp(stands) - clamp(stood) < LOOK.margin || stood > LOOK.decided || stands < -LOOK.decided)) return null;
  const picture = danger && !passed ? pictureOf(scene, danger) : {at: passed ? victimOf(board, passed) : better.to, squares: [], strikes: draw ? [] : attacksIn(fact, better)};
  return {ply, played: move, better, kind: chance === CHANCE || chance === MATE ? 'chance' : 'mistake', title: titleOf(scene), ledTo: draw ?? ([chance, led].filter(Boolean).join(' ') || OPINION), instead: insteadIn(scene, line, fact), sure: isSure, ...picture};
};

// The groups of moves that are about one thing, the first to be told first.
const rankedOf = (cases: readonly Case[]) => {
  const groups = new Map<string, Case[]>(), slips = new Map<string, string>();
  for (const [i, one] of cases.entries()) {
    // A mate that waits to be given is one thing only while it lasts. One that hangs over light is so for as long, or as often as it is given by the same move.
    const about = slips.get(one.slip) ?? (one.about === 'mate' || one.about === 'danger' ? [...groups].find(([key, group]) => key.startsWith(one.about) && (group.at(-1)?.ply === one.ply - 2 || one.about === 'danger' && group.some(({danger}) => danger && same(danger.reply, one.danger?.reply))))?.[0] ?? `${one.about} ${i}` : one.about);
    slips.set(one.slip, about); groups.set(about, [...groups.get(about) ?? [], one]);
  }
  // Of one slip, the move that drew the game is told. Of one danger, the move after which it came to pass, or else the first that let it in. Of one mate,
  // the quickest.
  return [...groups.values()].map(cases => {
    const told = [...cases].sort((a, b) => Number(!!drawnBy(b)) - Number(!!drawnBy(a)) || Number(b.isDone) - Number(a.isDone) || (a.isMissed && b.isMissed ? (a.best.mate ?? 0) - (b.best.mate ?? 0) : 0) || a.ply - b.ply), [first] = told;
    const {board, best, stands, danger, drawn, isMissed, move, made, isAhead, isBehind} = first, isSure = !!drawnBy(first) || isMissed || !!danger || !same(best.moves[0], move) && !!chanceIn(first, best, factIn(board, best));
    // What was given away comes first, then whatever can be proved, by how much it cost. What made no difference waits for all that changed who was
    // winning, and of that the greatest piece comes first.
    const isIdle = isAhead || isBehind, rank = drawn === 'stalemate' && drawnBy(first) ? 0 : isIdle ? 3 : isSure ? 1 : winning(best.score) !== winning(stands) ? 2 : 4, fell = isIdle ? danger && !isMissed ? Math.min(costOf(made, danger), LOOK.most) : 0 : first.fell;
    return {told, rank, fell, ply: first.ply};
  }).sort((a, b) => a.rank - b.rank || b.fell - a.fell || a.ply - b.ply);
};
// Whether a piece, and not only a pawn, was proved to be lost, or a mate let in.
const isPieceLost = ({danger, made}: Case) => !!danger && costOf(made, danger) >= POINTS[KNIGHT];

type Weighing<T> = Generator<() => TurningPoint | null, T, TurningPoint | null>;
/** Hands out one move after another to be weighed, which takes long, and is told what was found of each: the point it makes, or null. */
function* choosing(game: Game, before: readonly Line[], after: readonly Line[]): Weighing<TurningPoint[]> {
  const points: TurningPoint[] = [];
  function* tell(cases: readonly Case[], most: number, margin?: number): Weighing<void> {
    for (const {told} of rankedOf(cases)) { if (points.length === most) return; for (const one of told) { const point = yield () => pointOf(one, margin); if (point) { points.push(point); break; } } }
  }
  const cases = casesOf(game, before, after); yield* tell(cases, LOOK.told);
  // A piece that was thrown away is told of even if there was next to nothing in it, or nothing left to lose, before nothing is told at all.
  if (!points.length) yield* tell(cases.filter(isPieceLost), 1, 1); if (!points.length) yield* tell(casesOf(game, before, after, true), 1);
  return points.sort((a, b) => a.ply - b.ply);
}
/**
 * The three moves at most on which the game turned, in the order they were played. `before` and `after` have the best line before and after each of
 * light's moves. It is done one move at a time: with what has been `weighed` so far, in order, this weighs the next, until there are the `points`.
 */
export const lookOn = (game: Game, before: readonly Line[], after: readonly Line[], weighed: readonly (TurningPoint | null)[]): {weighed: TurningPoint | null} | {points: TurningPoint[]} => {
  const steps = choosing(game, before, after); let step = steps.next();
  for (const point of weighed) { if (step.done) break; step = steps.next(point); }
  return step.done ? {points: step.value} : {weighed: step.value()};
};
/** All of it at once. */
export const turningPoints = (game: Game, before: readonly Line[], after: readonly Line[]): TurningPoint[] => {
  const steps = choosing(game, before, after); let step = steps.next(); while (!step.done) step = steps.next(step.value()); return step.value;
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
 * end looked is said only if a longer look agrees with the first, and the pieces with both. Nor does it say that it saw nothing where a piece was lost that
 * nothing better would have saved.
 */
export const closingOf = ({moves, ending}: Game, before: readonly Line[], after: readonly Line[]): {title: string; text: string} => {
  const isLost = [false, true].some(isBehind => casesOf({moves, ending}, before, after, isBehind).some(isPieceLost)), title = isLost ? 'I didn\'t see one move to point to.' : 'I didn\'t see anything go badly wrong.', by = ending?.kind === 'resigned' ? 'you resigned' : ending?.kind === 'time' ? 'your time ran out' : null; if (ending?.winner !== 1) return {title, text: ''};
  const board = boardOf({moves, ending}), forLight = ({score}: Line) => board.turn === LIGHT ? score : -score, first = (board.turn === LIGHT ? before : after).at(-1), line = by ? search(board, {nodes: LOOK.check, history: [...positionsOf({moves, ending})].at(-1)?.history}).lines[0] : null;
  if (!line || !first || forLight(line) <= -LOOK.loss) return {title: 'I didn\'t see one move that lost it.', text: 'I think it slipped away a little at a time.'};
  return {title, text: isLost || forLight(first) <= -LOOK.loss || isPieceDown(board, line.moves) ? '' : `It didn't look lost to me when ${by}.`};
};
