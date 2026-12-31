import {Board, KING, LIGHT, START, moveText, nameOf, square, type Move, type Square} from '../shared/chess/board.ts';
import type {Game} from '../shared/chess/game.ts';
import type {TurningPoint} from '../shared/chess/look-back.ts';
import {search} from '../shared/chess/search.ts';
import {isTrueWarning} from './chess-guide-oracle.ts';
import {NAMES, canMate, gains, isThere, isTrue, lead, mustFall, victim} from './chess-oracle.ts';

/**
 * Judges a look back by its words, the game and the pieces. What dark did is read from the game itself. What it won, or could have, is put to the
 * judge of the warnings in the words of a warning, since a warning claims the same before the move as this does after it. None of the code that
 * chose the words is used here, and what no pattern fits isn't true.
 */

const DEPTHS = [2, 3, 4, 5], sameWay = (a: Move, b: Move | undefined) => !!b && moveText(a) === moveText(b);
const nameAt = (board: Board, at: Square) => Object.keys(NAMES).find(name => NAMES[name] === board.at(at)?.kind) ?? '';
const boardAt = (game: Game, ply: number) => { const board = Board.fromFen(START); for (const move of game.moves.slice(0, ply)) board.make(move); return board; };
const after = (board: Board, move: Move) => { const made = board.clone(); made.make(move); return made; };
/** How light stands once it has made the move, in hundredths of a pawn, by a longer look than the look back takes. */
const known = new Map<string, number>(), standing = (made: Board, nodes: number) => {
  // A mate that is given is better than one that is still to come.
  if (!made.moves().length) return made.inCheck() ? 31_000 : 0;
  const key = `${nodes} ${made.fen()}`, stands = known.get(key) ?? -search(made, {nodes}).lines[0].score; known.set(key, stands); return stands;
};
/** Whether one move is so much better than the other. */
export const isBetter = (board: Board, better: Move, played: Move, isDrawn = false, nodes = 300_000, by = 50) => standing(after(board, better), nodes) - (isDrawn ? 0 : standing(after(board, played), nodes)) >= by;

// What the move was, in the words of the title.
const isDone = (board: Board, move: Move, title: string) => {
  const made = after(board, move), prey = victim(board, move), end = !made.inCheck() ? '' : made.moves().length ? ', giving check' : ', giving checkmate';
  if (board.at(move.from)?.kind === KING && Math.abs(move.to - move.from) === 2) return title === `You castled on the ${move.to > move.from ? 'king' : 'queen'}'s side${end}.`;
  const named = prey < 0 ? /^You moved (a|your|the) (\w+)(?: from (\w\d))? to (\w\d)(.*)\.$/.exec(title) : /^You took on (\w\d) with (a|your|the) (\w+)(?: from (\w\d))?(.*)\.$/.exec(title); if (!named) return false;
  const [which, piece, from, to, rest] = prey < 0 ? named.slice(1) : [named[2], named[3], named[4], named[1], named[5]];
  const alike = Array.from({length: 64}, (_, at) => at).filter(at => isThere(board, at, LIGHT, NAMES[piece])), rivals = alike.filter(at => at !== move.from && board.moves().some(way => way.from === at && way.to === move.to));
  return nameAt(board, move.from) === piece && nameOf(move.to) === to && (from ? square(from) === move.from : !rivals.length) && (which === 'your') === (alike.length === 1 && !from) && rest === (move.promotion ? `, where it became a ${nameAt(made, move.to)}` : '') + end;
};
// The better move, as the list of moves would have it.
const isNamed = (board: Board, move: Move, words: string) => {
  if (board.at(move.from)?.kind === KING && Math.abs(move.to - move.from) === 2) return new RegExp(`^Castle, ${move.to > move.from ? 'king' : 'queen'} side(, check|, checkmate)?$`).test(words);
  const [, piece, from, how, to, kind, check] = /^(\w+)(?: from (\w\d))? (to|takes) (\w\d)(?:, becomes a (\w+))?(, check|, checkmate)?$/.exec(words) ?? [], made = after(board, move), prey = victim(board, move); if (!piece) return false;
  return nameAt(board, move.from) === piece.toLowerCase() && (from ? square(from) === move.from : board.moves().every(way => way.to !== move.to || way.from === move.from || board.at(way.from)?.kind !== board.at(move.from)?.kind)) && (how === 'takes') === prey >= 0 && nameOf(move.to) === to
    && (kind ? NAMES[kind] : 0) === move.promotion && check === (!made.inCheck() ? undefined : made.moves().length ? ', check' : ', checkmate');
};

const LISTED = '(?:it|your new \\w+|your castled rook|the \\w+ you moved|your \\w+(?: on \\w\\d)?)';
// What happened, or could have, and the same as a warning would put it.
const DONE: [RegExp, string][] = [
  [new RegExp(`^(Their .+?) took (${LISTED})( and became a \\w+)?\\. `), '$1 could then take $2$3. '], [new RegExp(`^(Their .+?) took (${LISTED}) and attacked `), '$1 could then take $2 and attack '], [new RegExp(`^(Their .+?) took (${LISTED}), and `), '$1 could then take $2, and '],
  [/^(Their .+?) gave checkmate on (\w\d)(, where it became a \w+)?\./, '$1 could then give checkmate on $2$3.'], [/^(Their .+?) went to (\w\d) and attacked /, '$1 could then go to $2 and attack '],
  [/^(Their .+?) went to (\w\d)( and became a \w+)?, and/, '$1 could then go to $2$3, and'], [/ and became a /, ' and become a '], [/, where it became a /, ', where it becomes a '],
  [/ You lost (a \w+|more than you could win back)\.$/, ' You\'d lose $1.'], [/ You won (a \w+) and lost (a \w+)\.$/, ' You\'d win $1 and lose $2.'], [/ You could take back, but you'd still have given /, ' Even if you took back, you\'d have given '], [/ You couldn't help losing more than a pawn\.$/, ' You\'d lose more than a pawn.']
], COULD: [RegExp, string][] = [
  [/^(Their .+?) could have taken /, '$1 could then take '], [/^(Their .+?) could have given /, '$1 could then give '], [/, where it would have become a /, ', where it becomes a '], [/^(Their .+?) could have gone /, '$1 could then go '], [/ and attacked /, ' and attack '], [/ and become a /, ' and become a '],
  [/ You'd have lost /, ' You\'d lose '], [/ You'd have won (a \w+) and lost /, ' You\'d win $1 and lose '], [/ Even if you'd taken back, /, ' Even if you took back, '], [/ You couldn't have saved everything\.$/, ' You couldn\'t save everything.'], [/, and you couldn't have (?:(sav)ed|(stop)ped) /, ', and you couldn\'t $1$2e ']
];
const put = (text: string, into: [RegExp, string][]) => into.reduce((words, [from, to]) => words.replace(from, to), text).replace('couldn\'t stope ', 'couldn\'t stop ').replace(/ for two (\w+)s\.$/, ' for a $1 and a $1.');

// Whether what dark began was carried through, by what became of each piece in the rest of the game, or null if it ended too soon to tell.
const cameTrue = (game: Game, ply: number, text: string): boolean | null => {
  const board = boardAt(game, ply), pieces = Array.from({length: 64}, (_, at) => ({at, kind: nameAt(board, at), isLight: isThere(board, at, LIGHT)})).filter(({kind}) => kind), played = game.moves[ply], step = (move: Move) => {
    const prey = victim(board, move), gone = pieces.filter(({at}) => at === prey && prey >= 0), mover = pieces.find(({at}) => at === move.from), isCastling = mover?.kind === 'king' && Math.abs(move.to - move.from) === 2;
    for (const piece of gone) piece.at = -1; if (mover) mover.at = move.to; const rook = isCastling && pieces.find(({at}) => at === (move.to > move.from ? move.to + 1 : move.to - 2)); if (rook) rook.at = (move.from + move.to) / 2;
    board.make(move); return gone[0];
  };
  const isMate = / checkmate\./.test(text), end = game.moves.length - 1; step(played);
  if (isMate) { const isGiven = game.ending?.kind === 'checkmate' && game.ending.winner === 1; if (isGiven && end - ply <= 9) return true; return end - ply <= 9 && !isGiven ? null : false; }
  const said = /(?:and attacked (.*) at once|n't (?:have saved|save) (.*?)\.)/.exec(text), list = (said?.[1] ?? said?.[2] ?? '').replace(/ everything$/, ''), before = lead(board, LIGHT);
  const named = list.split(/, | and /).flatMap(words => { const on = / on (\w\d)$/.exec(words)?.[1], kind = /(\w+)(?: on \w\d| you moved)?$/.exec(words)?.[1] ?? ''; return words === 'it' || / you moved$|new /.test(words) ? pieces.filter(({at}) => at === played.to) : pieces.filter(one => one.isLight && one.kind === kind && (on ? one.at === square(on) : one.at >= 0)); });
  for (let i = ply + 1; i <= Math.min(end, ply + (list ? 5 : 6)); i++) { const gone = step(game.moves[i]); if (list ? i > ply + 1 && gone?.isLight && named.includes(gone) : (board.turn !== LIGHT || i === end) && before - lead(board, LIGHT) > 1) return true; }
  return end >= ply + (list ? 5 : 6) ? false : null;
};

// Whether dark's reply comes to what is said of it. `real` is what dark did play, or nothing if the game ended first.
const isLedTo = (game: Game, board: Board, {ply, played, at, squares, strikes}: TurningPoint, text: string, real: Move | undefined): boolean => {
  const made = after(board, played), prize = victim(board, played), mover = nameAt(board, played.from), castled = mover === 'king' && Math.abs(played.to - played.from) === 2;
  const title = `Look again before you ${castled ? 'castle' : prize >= 0 ? `take that ${nameAt(board, prize)}` : `move ${mover === 'king' ? 'your' : 'that'} ${mover}`}.`;
  const holds = (reply: Move, words: string) => {
    const prey = victim(made, reply), piece = made.at(prey)?.kind, about = {reply, title, text: words, at, squares, strikes};
    return isTrueWarning(board, played, /checkmate/.test(words) ? {kind: 'mate', in: 1, ...about} : {kind: 'loses', piece: piece ?? 1, ...about});
  };
  if (!/ could have /.test(text)) {
    if (!real) return false; const [, begun, how] = /^(.*?) (But dark let it go|The game ended first)\.$/.exec(text) ?? [], isBegun = / checkmate\.| at once\. |, and you couldn't|more than a pawn/.test(text) && !/ gave checkmate/.test(text);
    // What takes more than the one move is told as a thing that happened only if it did.
    if (isBegun) { const came = cameTrue(game, ply, text); if (how ? came !== (how === 'The game ended first' ? null : false) : came !== true) return false; } else if (how) return false;
    return holds(real, how ? put(put(begun, DONE), COULD) : put(text, DONE));
  }
  const said = /^(.*?\.) (But dark (?:played something else(?: first)?|took (.+?)(?: with the (\w+))? (?:instead|first))|The game ended first)\.$/.exec(text); if (!said) return false;
  const [, claim, how, prey, by] = said, words = put(claim, COULD);
  // It has to say what dark did instead, and dark must not have done the very thing.
  if (!made.moves().some(reply => !sameWay(reply, real) && holds(reply, words))) return false;
  if (!real) return how === 'The game ended first';
  // `first` says that what was in danger was taken all the same, a move later.
  const [, mine, next] = game.moves.slice(ply + 1), hung = made.moves().filter(reply => holds(reply, words)).map(reply => victim(made, reply)), isTaking = /You'd have (?:lost|won) |Even if /.test(claim) && !/more than a pawn/.test(claim);
  const isLater = !!next && isTaking && hung.some(at => at !== victim(made, real) && victim(after(after(made, real), mine), next) === (mine.from === at ? mine.to : at)); if (/ first$/.test(how) !== isLater) return false;
  const taken = victim(made, real); if (/something else/.test(how)) return taken < 0 || made.moves().some(reply => holds(reply, words) && reply.from === real.from && reply.to === real.to);
  const on = / on (\w\d)$/.exec(prey ?? '')?.[1], piece = /^(?:your new|your|the) (\w+)/.exec(prey ?? '')?.[1] ?? ''; if (taken < 0 || nameAt(made, taken) !== piece || (on ? square(on) !== taken : taken !== played.to)) return false;
  return by ? nameAt(made, real.from) === by && taken === at : taken !== at || !made.moves().some(reply => holds(reply, words) && victim(made, reply) === taken);
};

// How a game was drawn, by light's move or by the answer to it.
const DRAWS: Record<string, string> = {
  'That left them with no move to make, though their king wasn\'t attacked. This is stalemate, so the game was drawn.': 'stalemate',
  'brought up the same position for the third time, so the game was drawn.': 'repetition', 'left neither side enough pieces to give checkmate, so the game was drawn.': 'material',
  'made it fifty moves each with no piece taken and no pawn moved, so the game was drawn.': 'fifty'
};
const isDrawn = (game: Game, ply: number, text: string) => {
  const last = game.moves.length - 1, [, who, rest] = /^(That|Dark's answer) (.*)$/.exec(text) ?? []; if (DRAWS[text] === 'stalemate') { const board = boardAt(game, ply + 1); return ply === last && game.ending?.kind === 'stalemate' && !board.moves().length && !board.inCheck(); }
  return !!rest && DRAWS[rest] !== undefined && game.ending?.kind === DRAWS[rest] && ply === (who === 'That' ? last : last - 1);
};

const CHANCE = 'That let a chance go by.', MATE = 'That let a checkmate go by.', NOT_BACK = 'You didn\'t take back.', OPINION = 'I wouldn\'t have played this, but I can\'t give you a simple reason.';
const surely = (board: Board, move: Move, gain: number) => DEPTHS.every(depth => gains(board, move, gain, depth));
const isPassedBy = (game: Game, board: Board, {ply, played, better}: TurningPoint, text: string) => {
  if (text === MATE) return [0, 1, 2, 3].some(within => (within ? mustFall(board, better, within) : after(board, better).inCheck() && !after(board, better).moves().length) && !(within ? mustFall(board, played, within) : false)) && after(board, played).moves().length > 0;
  // More of dark's could have been won for good than was, however far this looks.
  const isMissed = Array.from({length: 9}, (_, i) => i + 1).some(gain => surely(board, better, gain) && !surely(board, played, gain)); if (text === CHANCE) return isMissed;
  // What has just taken something of light's was there to be taken, and still is.
  const past = boardAt(game, ply - 1), last = game.moves[ply - 1]; if (!last || victim(past, last) < 0 || victim(board, played) === last.to) return false;
  return board.moves().some(take => victim(board, take) === last.to && Array.from({length: 9}, (_, i) => i + 1).some(gain => surely(board, take, gain) && !surely(board, played, gain)));
};

// Said of a move that goes back to a position there has been before, and of no other.
const AGAIN = 'The same position would have come round again, towards a draw.';
const isAgain = (game: Game, ply: number, move: Move) => { const there = after(boardAt(game, ply), move).placement(); return game.moves.slice(0, ply + 1).some((_, i) => boardAt(game, i).placement() === there); };
const isWorth = (board: Board, move: Move, text: string) => {
  const [, words, rest = ''] = /^((?:[^.])+)\.(?: (.*))?$/.exec(text) ?? []; if (!words || !isNamed(board, move, words)) return false;
  const made = after(board, move), answer = made.moves().length ? search(made, {nodes: 20_000}).lines[0].moves : [], line = {moves: [move, ...answer], score: 0, mate: null};
  const isSafe = () => surely(board, move, 0) && !canMate(made, 2), reason = rest.replace(/^This loses nothing\. ?/, ''); if (reason !== rest && !isSafe()) return false;
  return !reason || isTrue(board, line, reason);
};

// ——— What is left out ———

const WORTH: Record<string, number> = {pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0}, worthAt = (board: Board, at: Square) => at < 0 ? 0 : WORTH[nameAt(board, at)] ?? 0;
/** Whether light could have taken something for good, by which it gains more than `most` pawns, or as much by taking back on `last`, and that the move it made can't have gained. */
const isPassed = (board: Board, played: Move, most: number, last: Square) => board.moves().some(take => !sameWay(take, played)
  && Array.from({length: 9}, (_, i) => i + 1).filter(gain => gain <= worthAt(board, victim(board, take)) && (gain > most || gain === most && victim(board, take) === last)).some(gain => DEPTHS.every(depth => !gains(board, played, gain, depth)) && surely(board, take, gain)));
// Where dark has just taken something, or -1.
const lastPrize = (game: Game, ply: number): Square => { const last = ply ? game.moves[ply - 1] : undefined; return last && victim(boardAt(game, ply - 1), last) >= 0 ? last.to : -1; };
// The most that the words can mean was lost, in pawns.
const toldOf = (board: Board, played: Move, text: string) => {
  if (/checkmate/.test(text)) return Infinity; if (/more than a pawn/.test(text)) return 2;
  const said = /(?:lost|have given) a (\w+)/.exec(text)?.[1]; if (said) return WORTH[said];
  const named = (/attacked (.*) at once/.exec(text) ?? /n't (?:have saved|save) (.*?)\./.exec(text) ?? /(?:took|taken) (.*?)(?: and became.*| and become.*)?\. /.exec(text))?.[1] ?? '';
  return Math.max(0, ...named.split(/, | and /).map(words => /^(?:it|the \w+ you moved)$/.test(words) ? worthAt(board, played.from) : WORTH[/^your (?:new |castled )?(\w+)/.exec(words)?.[1] ?? ''] ?? 0));
};
/** How light stands at best, by a longer look, counting nothing beyond thirty pawns. */
const atBest = (board: Board, move: Move) => Math.max(-3000, Math.min(3000, standing(after(board, move), 300_000)));
/** The move that is far better than the one offered, if a longer look finds one. When light is winning by ten pawns with either there is nothing in it. */
const farBetter = (board: Board, better: Move) => {
  const offered = atBest(board, better); if (offered >= 1000) return null;
  return search(board, {nodes: 300_000, lines: 2}).lines.map(({moves: [move]}) => move).find(move => !sameWay(move, better) && atBest(board, move) - offered >= 300) ?? null;
};
/** The first move by which light gave away a piece for good, though it needn't have, unless it was winning by force all the same. */
export const thrownAway = (game: Game): string | null => {
  const board = Board.fromFen(START);
  for (const [ply, move] of game.moves.entries()) {
    const real = game.moves[ply + 1];
    if (board.turn === LIGHT && real) {
      const made = after(board, move), piece = worthAt(made, victim(made, real)), won = worthAt(board, victim(board, move));
      if (piece >= 3 && surely(made, real, won + 2) && standing(made, 100_000) < 20_000 && board.moves().some(other => !sameWay(other, move) && surely(board, other, 0) && isBetter(board, other, move, false, 100_000, 100))) return `${ply}: ${moveText(move)} lost a ${nameAt(made, victim(made, real))}`;
    }
    board.make(move);
  }
  return null;
};

/** What is wrong with a point, or nothing. */
export const faultOf = (game: Game, point: TurningPoint): string | null => {
  const {ply, played, better, title, ledTo, instead, kind, sure} = point, board = boardAt(game, ply), real = game.moves[ply + 1];
  if (board.turn !== LIGHT || !sameWay(played, game.moves[ply])) return 'that was not played there';
  if (!isDone(board, played, title)) return `the title: ${title}`;
  if (!board.moves().some(way => sameWay(way, better)) || sameWay(better, played)) return 'the better move is none';
  const isBack = isAgain(game, ply, better); if (instead.endsWith(AGAIN) !== isBack) return isBack ? 'it goes back to where it was, and that isn\'t said' : 'it goes back to nothing';
  if (!isWorth(board, better, instead.replace(AGAIN, '').trimEnd())) return `instead: ${instead}`;
  // A game that was drawn there and then stands at nothing, whatever is on the board.
  // One look may be mistaken either way, so it takes two to say that it isn't.
  const isDraw = game.ending?.winner === null && game.ending.kind !== 'time-draw' && ply >= game.moves.length - 2; if (!isBetter(board, better, played, isDraw) && !isBetter(board, better, played, isDraw, 600_000)) return `${moveText(better)} is no better`;
  const far = farBetter(board, better); if (far) return `${moveText(far)} is far better than ${moveText(better)}`;
  if (sure === (ledTo === OPINION)) return 'an opinion told as a fact, or a fact as an opinion';
  if (ledTo === OPINION) return null;
  if (isDrawn(game, ply, ledTo)) return kind === 'mistake' ? null : 'a win given away is a mistake';
  const passed = [MATE, CHANCE, NOT_BACK].find(words => ledTo.startsWith(words)), rest = passed ? ledTo.slice(passed.length + 1) : ledTo;
  if (passed && !isPassedBy(game, board, point, passed)) return `no such chance: ${passed}`;
  if (!passed && isPassed(board, played, toldOf(board, played, rest), lastPrize(game, ply))) return `more was passed over than it tells: ${rest}`;
  if ((kind === 'chance') !== (passed === MATE || passed === CHANCE)) return `not a ${kind}`;
  return rest ? isLedTo(game, board, point, rest, real) ? null : `it led to: ${rest}` : passed ? null : 'nothing is said';
};

// The square the point is about, if its piece hasn't moved since the other point.
const isSameDanger = (game: Game, one: TurningPoint, two: TurningPoint) => one.sure && two.sure && one.kind === 'mistake' && two.kind === 'mistake' && one.at === two.at
  && game.moves.slice(one.ply + 1, two.ply + 1).every(({from, to}) => from !== one.at && to !== one.at);
/** What is wrong with the whole of it: more than three, out of order, the same danger twice, or a stalemate that isn't told. */
export const faultsOf = (game: Game, points: readonly TurningPoint[]): string[] => {
  const faults = points.flatMap(point => { const fault = faultOf(game, point); return fault ? [`${point.ply}: ${fault}`] : []; });
  if (points.length > 3) faults.push('more than three'); if (points.some(({ply}, i) => i > 0 && ply <= points[i - 1].ply)) faults.push('out of order');
  const slip = ({ply, played}: TurningPoint) => `${boardAt(game, ply).placement()} ${moveText(played)}`; if (new Set(points.map(slip)).size < points.length) faults.push('the same slip twice');
  points.forEach((one, i) => points.slice(i + 1).forEach(two => { if (isSameDanger(game, one, two)) faults.push(`${one.ply} and ${two.ply} are the same danger`); }));
  const last = game.moves.length - 1; if (game.ending?.kind === 'stalemate' && last % 2 === 0 && lead(boardAt(game, last), LIGHT) >= 3 && points.at(-1)?.ply !== last) faults.push('the stalemate is not told');
  return faults;
};
// The pieces and the pawns light has beyond dark, in pawns, once neither side cares to take anything more. Whoever is to move may leave a capture alone.
interface Beyond {pieces: number; pawns: number}
const beyond = (board: Board): Beyond => {
  let pawns = 0; for (let at = 0; at < 64; at++) { const piece = board.at(at); if (piece?.kind === NAMES.pawn) pawns += piece.side === LIGHT ? 1 : -1; } return {pieces: lead(board, LIGHT) - pawns, pawns};
};
const settled = (board: Board, low = -1000, high = 1000): Beyond => {
  const side = board.turn === LIGHT ? 1 : -1, worth = ({pieces, pawns}: Beyond) => side * (pieces + pawns); let best = beyond(board);
  for (const move of board.moves()) {
    if (worth(best) >= high) break; if (victim(board, move) < 0 && !move.promotion) continue;
    const one = settled(after(board, move), -high, -Math.max(low, worth(best))); if (worth(one) > worth(best)) best = one;
  }
  return best;
};
/** Whether light has lost a piece for less than it is worth in pawns. */
const isPieceDown = (board: Board) => { const {pieces, pawns} = settled(board); return pieces <= -3 && pieces + pawns < 0; };
/**
 * Whether what is said when there is nothing to show is so. It may only tell what the swallow saw, since no search can prove that nothing went wrong. That
 * the end didn't look lost is not left to a search either: the pieces have to bear it out.
 */
export const isTrueEnd = (game: Game, {title, text}: {title: string; text: string}) => {
  const {ending, moves} = game, board = boardAt(game, moves.length), by = ending?.kind === 'resigned' ? 'you resigned' : ending?.kind === 'time' ? 'your time ran out' : null;
  const isSeen = title === 'I didn\'t see anything go badly wrong.', isSome = title === 'I didn\'t see one move to point to.'; if (!isSeen && !isSome && title !== 'I didn\'t see one move that lost it.') return false;
  if (isSeen && thrownAway(game)) return false; if (ending?.winner !== 1) return (isSeen || isSome) && !text;
  const score = board.moves().length ? search(board, {nodes: 300_000}).lines[0].score * (board.turn ? -1 : 1) : -30_000;
  if (isSome) return !!by && !text; if (!isSeen) return text === 'I think it slipped away a little at a time.' && score < -100;
  return !!by && score > -200 && (!text || text === `It didn't look lost to me when ${by}.` && !isPieceDown(board));
};
