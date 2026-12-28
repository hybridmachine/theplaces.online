// Reads what the swallow says besides its reasons: nudges, threats, what a piece does and why a move can't be made. Each sentence is judged
// from its words and the board, with the rules of `Board` and the oracle's own sums, never with the code that wrote it.
import {BISHOP, KING, KNIGHT, LIGHT, PAWN, QUEEN, ROOK, nameOf, square} from '../shared/chess/board.ts';
import type {Board, Kind, Move, Square} from '../shared/chess/board.ts';
import type {Fact} from '../shared/chess/facts.ts';
import type {Line} from '../shared/chess/search.ts';
import {
  COUNTS, NAMES, bears, canMate, cannotSaveAll, costsNothing, further, gains, hasPaid, ifPassed, isCrowned, isDoomed, isLost, isNoSwap, isPrize, isSafe, isSwap, isThere, lead,
  mates, mustFall, passes, pawnsOn, reach, read, sceneOf, tried, victim, wasThreatened, type Scene
} from './chess-oracle.ts';

const SQUARES = Array.from({length: 64}, (_, at) => at);
const all = (text: string) => [...text.matchAll(/\b[a-h][1-8]\b/g)].map(([on]) => square(on));

// ——— Nudges ———

type Nudge = [words: string, isSo: (scene: Scene, words: string[], fact: Fact | null) => boolean];
const isHome = (at: Square, kind: Kind) => kind === KNIGHT ? at === 1 || at === 6 : kind === BISHOP && (at === 2 || at === 5);
// A piece of that kind, wherever it is, that they could win now and at no later glance.
const inDanger = (scene: Scene, piece: string, isReturn: boolean, is = (_: Square) => true) => SQUARES.some(at => is(at) && isThere(scene.board, at, scene.me, NAMES[piece])
  && wasThreatened(scene, at) && wasThreatened(further(scene), at) && hasPaid(scene, at) === isReturn);
const lineBehind = (fact: Fact | null) => fact !== null && (fact.kind === 'pin' || fact.kind === 'skewer');
const lostLately = ({board, me}: Scene, piece: string) => {
  const past = board.clone(); past.unmake();
  return SQUARES.filter(at => isThere(past, at, me, NAMES[piece])).length > SQUARES.filter(at => isThere(board, at, me, NAMES[piece])).length;
};
const NUDGES: Nudge[] = [
  ['You can give checkmate right now. Which squares could their king still escape to?', ({board}) => canMate(board, 1)],
  ['You can give checkmate within {count} moves, however they answer. Start with their king: where could it run?', ({board, move}, [count]) => mustFall(board, move, COUNTS.indexOf(count) - 1)],
  ['They are ready to give checkmate on their next move. Find the piece that would do it, and stop it.', ({board}) => ifPassed(board, () => canMate(board, 1))],
  ['One of your pawns is one step from the far side of the board, where it becomes a stronger piece.', ({board}) => board.moves().some(move => move.promotion > 0 && board.at(move.from)?.kind === PAWN)],
  ['They have just taken your {piece}. Is there something you can take in return?', (scene, [piece]) => lostLately(scene, piece) && victim(scene.board, scene.move) >= 0 && gains(scene.board, scene.move, 1, scene.depth)],
  ['Something of theirs can be taken, and you would lose nothing for it.', scene => victim(scene.board, scene.move) >= 0 && costsNothing(scene, 1)],
  ['Something of theirs can be taken, and it is worth more than what you may lose.', ({board, move, depth}) => victim(board, move) >= 0 && gains(board, move, 1, depth) && isNoSwap(board, move, 9)],
  ['There is a swap here that leaves you better off. Count what each side would take.', ({board, move, depth}) => victim(board, move) >= 0 && gains(board, move, 1, depth)],
  ['You can make an even swap here: something of yours for something of theirs worth the same.', scene => isSwap(scene)],
  ['You are ahead, so an even swap helps you. Can you find one?', scene => lead(scene.board, scene.me) > 0 && isSwap(scene)],
  ['Your king is attacked. How can you get it out of danger?', ({board}) => board.inCheck()],
  ['They are threatening to win your {piece}. Look for a safe square for it.', (scene, [piece]) => inDanger(scene, piece, false, at => at === scene.move.from) && isSafe(scene, scene.move.to)],
  ['They are ready to take your {piece} in return for what it took. Look for a safe square for it.', (scene, [piece]) => inDanger(scene, piece, true, at => at === scene.move.from) && isSafe(scene, scene.move.to)],
  ['They are threatening to win your {piece} on {square}. How could you look after it?', (scene, [piece, on]) => inDanger(scene, piece, false, at => at === square(on)) && isSafe(scene, square(on))],
  ['They are ready to take your {piece} on {square} in return for what it took. How could you look after it?', (scene, [piece, on]) => inDanger(scene, piece, true, at => at === square(on)) && isSafe(scene, square(on))],
  ['One of your moves attacks more than one of their pieces at once, and they can\'t save everything.', (scene, _, fact) => fact?.kind === 'fork' && fact.targets.length > 1
    && fact.targets.every(at => isThere(scene.after, at, scene.them) && bears(scene.after, scene.move.to, at)) && cannotSaveAll(scene, fact.targets)],
  ['Two of their pieces stand in line, one behind the other. Look for a way to attack the one in front.', (scene, _, fact) => lineBehind(fact) && fact !== null && 'front' in fact && 'behind' in fact
    && isThere(scene.board, fact.front, scene.them) && isThere(scene.board, fact.behind, scene.them)],
  ['Something of your own stands in the way of your {piece} on {square}. What could it attack without that?', ({board, after, me, them, move}, [piece, by]) => isThere(board, square(by), me, NAMES[piece]) && square(by) !== move.from
    && SQUARES.some(at => isThere(after, at, them) && bears(after, square(by), at) && !bears(board, square(by), at))],
  ['One of your moves would threaten to win something of theirs. What could you attack?', (scene, _, fact) => fact?.kind === 'threatens' && ifPassed(scene.after, () => isPrize(scene.after, fact.on, scene.depth))],
  ['You have only one move here. Can you find it?', ({board}) => board.moves().length === 1],
  ['Be careful here: every move but one lets them win something.', ({board, depth}) => board.moves().filter(move => gains(board, move, 0, depth)).length === 1],
  ['You lose something whatever you play. What matters most to you?', ({board, depth}) => !board.moves().some(move => gains(board, move, 0, depth))],
  ['Whatever you play, they can give checkmate on their next move.', ({board}) => isLost(board, 1)],
  ['Whatever you play, they can give checkmate within {count} moves.', ({board}, [count]) => isLost(board, COUNTS.indexOf(count))],
  ['You can make sure of winning something on your next move. Which of theirs has nowhere safe to go?', (scene, _, fact) => fact?.kind === 'wins-soon' && isDoomed(scene, fact.on)],
  ['You can make sure that a pawn becomes a queen on your next move. What does it need first?', (scene, _, fact) => fact?.kind === 'queens-soon' && isCrowned(scene, fact.on)],
  ['Your {piece} on {square} has nowhere to go yet. What is in its way?', ({board, me, move}, [piece, on]) => isThere(board, square(on), me, NAMES[piece]) && square(on) !== move.from && !reach(board, square(on), me)],
  ['With so few pieces left, your king can come out and help. Where is it needed?', ({board, me}) => SQUARES.filter(at => { const piece = board.at(at); return piece && piece.kind !== PAWN && piece.kind !== KING; }).length <= 5
    && board.moves().some(({from}) => from === board.kingOf(me))],
  ['Your king and one of your rooks are still where they started. There is something they can do together.', ({board, me}) => board.moves().some(({from, to}) => from === board.kingOf(me) && Math.abs(from - to) === 2)],
  ['Look at your pawns. One of them can get to where no enemy pawn stands in its way.', ({after, me, move}) => isThere(after, move.to, me, PAWN) && passes(after, move.to, me)],
  ['One of your pawns could stand in the middle of the board. Which one?', ({after, me, move}) => [27, 28, 35, 36].includes(move.to) && isThere(after, move.to, me, PAWN)],
  ['One of your rooks shares its column with a pawn of your own. Is there a column without one?', ({board, after, me, move}) => isThere(board, move.from, me, ROOK) && pawnsOn(board, move.from & 7, me) > 0 && !pawnsOn(after, move.to & 7, me)],
  ['You still have a {piece} on its starting square. Where could it do more?', ({board, me}, [piece]) => SQUARES.filter(at => isThere(board, at, me, NAMES[piece]) && isHome(me ? at - 56 : at, NAMES[piece])).length === 1],
  ['I have no simple idea to give you here. I can show you which piece I would move.', (_, __, fact) => fact === null]
];
// Which of the knights and bishops haven't been brought out, as a list.
const stillHome = ({board, me}: Scene, text: string) => {
  const found = /^(Your .+) are still on their starting squares\. Which could do more elsewhere\?$/.exec(text)?.[1]; if (!found) return false;
  const named = [...found.matchAll(/your (\w+) on (\w\d)/gi)].map(([, piece, on]) => ({kind: NAMES[piece], at: square(on)}));
  return named.length > 1 && named.every(({kind, at}) => isThere(board, at, me, kind) && isHome(me ? at - 56 : at, kind));
};
export const isTrueNudge = (board: Board, line: Line, fact: Fact | null, text: string, depth: number) => {
  const scene = sceneOf(board, line.moves, depth);
  return stillHome(scene, text) || NUDGES.some(([words, isSo]) => { const found = read(words, text); return found !== null && isSo(scene, found, fact); });
};

// ——— Threats, with light to move ———

// Whether dark could take what stands there and come out ahead by it, however far this looks.
const isThreatened = (passed: Board, at: Square) => [2, 3, 4, 5].every(depth => isPrize(passed, at, depth));
/** What dark could win at once, by the oracle's own reckoning. */
export const threatened = (board: Board) => {
  if (board.inCheck()) return [];
  const passed = board.clone(); passed.pass();
  return SQUARES.filter(at => isThere(passed, at, LIGHT) && passed.at(at)?.kind !== KING && isThreatened(passed, at));
};
export const canMateNow = (board: Board) => ifPassed(board, () => canMate(board, 1));
type Threat = [words: string, isSo: (passed: Board, words: string[]) => boolean];
const goes = (board: Board, piece: string, from: string, to: string, kind?: string): Move[] => board.at(square(from))?.kind !== NAMES[piece] ? []
  : board.moves().filter(move => move.from === square(from) && move.to === square(to) && move.promotion === (kind ? NAMES[kind] : 0));
const wins = (board: Board, piece: string, from: string, prey: string, on: string, kind?: string) => isThere(board, square(on), LIGHT, NAMES[prey]) && isThreatened(board, square(on))
  && board.moves().some(move => move.from === square(from) && board.at(move.from)?.kind === NAMES[piece] && victim(board, move) === square(on) && move.promotion === (kind ? NAMES[kind] : 0) && [2, 5].every(depth => gains(board, move, 1, depth)));
const worthOf = (piece: string) => [0, 1, 3, 3, 5, 9, 0][NAMES[piece]];
const takenBack = (board: Board, from: string, on: string) => board.moves().some(move => move.from === square(from) && victim(board, move) === square(on) && tried(board, move, () => board.moves().some(back => victim(board, back) === move.to)));
const THREATS: Threat[] = [
  ['Their {piece} on {square} is ready to give checkmate on {square}.', (board, [piece, from, to]) => goes(board, piece, from, to).some(move => mates(board, move))],
  ['Their pawn on {square} is ready to give checkmate on {square}, where it becomes a {piece}.', (board, [from, to, kind]) => goes(board, 'pawn', from, to, kind).some(move => mates(board, move))],
  ['They could force checkmate within {count} moves, starting with their {piece} on {square} going to {square}.', (board, [count, piece, from, to]) => goes(board, piece, from, to).some(move => mustFall(board, move, COUNTS.indexOf(count) - 1))],
  ['Their {piece} on {square} could take your {piece} on {square}.', (board, [piece, from, prey, on]) => wins(board, piece, from, prey, on)],
  ['Their {piece} on {square} could take your {piece} on {square}. You could take back, but your {piece} is worth more than their {piece}.', (board, [piece, from, prey, on, same, by]) => wins(board, piece, from, prey, on)
    && same === prey && by === piece && takenBack(board, from, on) && worthOf(piece) < worthOf(prey)],
  ['Their {piece} on {square} could take your {piece} on {square}. You could take back, so look carefully at what would follow.', (board, [piece, from, prey, on]) => wins(board, piece, from, prey, on)
    && worthOf(piece) >= worthOf(prey) && takenBack(board, from, on)],
  ['Their {piece} on {square} could go to {square} and attack your {piece} on {square}, threatening to win it.', (board, [piece, from, to, prey, on]) => goes(board, piece, from, to).some(move => victim(board, move) < 0 && isThere(board, square(on), LIGHT, NAMES[prey])
    && [2, 4].every(depth => gains(board, move, 0, depth)) && tried(board, move, () => bears(board, move.to, square(on)) && ifPassed(board, () => isPrize(board, square(on), 2) && isPrize(board, square(on), 4))))],
  ['Their {piece} on {square} could go to {square}, and then you couldn\'t save your {piece} on {square}.', (board, [piece, from, to, prey, on]) => isThere(board, square(on), LIGHT, NAMES[prey]) && goes(board, piece, from, to).some(move => isDoomed(sceneOf(board, [move], 2), square(on)))],
  ['Their pawn on {square} could take your {piece} on {square} and become a {piece}.', (board, [from, prey, on, kind]) => wins(board, 'pawn', from, prey, on, kind)],
  ['Their pawn on {square} could go to {square} and become a {piece}.', (board, [from, to, kind]) => goes(board, 'pawn', from, to, kind).some(move => [2, 5].every(depth => gains(board, move, 1, depth)))],
  ['Their {piece} on {square} could go to {square} and attack {list} at once. You couldn\'t save everything.', (board, [piece, from, to, list]) => goes(board, piece, from, to).some(move => {
    const scene = sceneOf(board, [move], 2), targets = [...list.matchAll(/your (\w+)(?: on (\w\d))?/g)].map(([, name, on]) => on ? isThere(board, square(on), LIGHT, NAMES[name]) ? square(on) : -1 : board.kingOf(LIGHT));
    return targets.length > 1 && targets.every(at => at >= 0 && bears(scene.after, move.to, at)) && cannotSaveAll(scene, targets);
  })]
];
export const isTrueThreat = (board: Board, text: string): boolean => {
  if (board.inCheck()) {
    const king = board.kingOf(LIGHT), from = board.attackers(king, 1);
    return /^Your king is attacked by their /.test(text) && all(text).join() === from.join() && [...text.matchAll(/their (\w+) on (\w\d)/g)].every(([, name, on]) => isThere(board, square(on), 1, NAMES[name]))
      && (from.length > 1 ? / Only the king can get out of that, by moving\.$/ : / That comes before anything else\.$/).test(text) && (from.length < 2 || board.moves().every(move => move.from === king));
  }
  const passed = board.clone(); passed.pass();
  return THREATS.some(([words, isSo]) => { const found = read(words, text); return found !== null && isSo(passed, found); });
};

// ——— What a piece does ———

const HOW: Record<string, string> = {
  pawn: 'A pawn goes one square straight ahead, or two from where it starts, and takes one square diagonally ahead.',
  knight: 'A knight jumps two squares one way and one to the side, over anything in between.', bishop: 'A bishop goes any distance along a diagonal, until something is in its way.',
  rook: 'A rook goes any distance along a row or a column, until something is in its way.', queen: 'A queen goes any distance in a straight line, diagonals too, until something is in its way.',
  king: 'A king goes one square in any direction, but never to where it could be taken.'
};
export const isTruePiece = (board: Board, at: Square, text: string): boolean => {
  const piece = board.at(at); if (!piece) return text === `There is nothing on ${nameOf(at)}.`;
  const name = Object.keys(NAMES).find(key => NAMES[key] === piece.kind) ?? '', how = HOW[name]; if (!text.startsWith(`${how} `)) return false;
  const rest = text.slice(how.length + 1), seen = SQUARES.filter(to => board.at(to)?.side === (piece.side ? 0 : 1) && bears(board, at, to));
  if (piece.side !== board.turn) {
    if (rest === 'This one is theirs. It attacks nothing of yours just now.') return !seen.length;
    const listed = /^This one is theirs, and it attacks (.+)\.$/.exec(rest)?.[1]; if (!listed) return false;
    const more = /and others$/.test(listed), named = [...listed.matchAll(/your (\w+)(?: on (\w\d))?/g)].map(([, kind, on]) => ({kind, at: on ? square(on) : board.kingOf(LIGHT)}));
    return named.every(({kind, at}) => seen.includes(at) && board.at(at)?.kind === NAMES[kind]) && (more ? named.length < seen.length : named.length === seen.length);
  }
  const moves = board.moves().filter(({from}) => from === at), goals = [...new Set(moves.map(({to}) => to))];
  if (rest === 'Yours can\'t move just now.') return !goals.length;
  if (rest === 'Yours can\'t move just now: your king would be open to attack.') return !goals.length && !board.inCheck() && reach(board, at, piece.side) > 0;
  const count = /^Yours can go to (\d+) squares just now/.exec(rest)?.[1];
  if (count) return Number(count) === goals.length;
  return /^Yours can go to /.test(rest) && all(rest).sort((a, b) => a - b).join() === goals.sort((a, b) => a - b).join();
};

// ——— Why a move can't be made ———

type Refusal = [words: string, isSo: (board: Board, from: Square, to: Square, words: string[]) => boolean];
const moved = (board: Board, from: Square, to: Square) => { const after = board.clone(); after.make({from, to, promotion: 0}); return after; };
const holds = (board: Board, piece: string, on: string, side?: 0 | 1) => board.at(square(on))?.kind === NAMES[piece] && (side === undefined || board.at(square(on))?.side === side);
const strictly = (from: Square, to: Square) => { const files = (to & 7) - (from & 7), ranks = (to >> 3) - (from >> 3), step = Math.sign(files) + 8 * Math.sign(ranks), found: Square[] = []; for (let at = from + step; at !== to && found.length < 8; at += step) found.push(at); return found; };
const inTheWay = (board: Board, from: Square, to: Square, piece: string, on: string, side: 0 | 1) => holds(board, piece, on, side) && strictly(from, to).includes(square(on));
// Set on an empty board, could the piece get there?
const couldReach = (board: Board, from: Square, to: Square) => {
  const files = Math.abs((to & 7) - (from & 7)), ranks = Math.abs((to >> 3) - (from >> 3));
  switch (board.at(from)?.kind) {
    case KNIGHT: return files * ranks === 2;
    case BISHOP: return files === ranks;
    case ROOK: return !files || !ranks;
    case QUEEN: return !files || !ranks || files === ranks;
    case KING: return Math.max(files, ranks) === 1;
    default: return to - from === 8 && !files || to - from === 16 && from >> 3 === 1;
  }
};
const REFUSALS: Refusal[] = [
  ['There is nothing on {square} to move.', (board, from, _, [on]) => square(on) === from && !board.at(from)],
  ['That is their {piece}. You move the light pieces.', (board, from, _, [piece]) => holds(board, piece, nameOf(from), 1)],
  ['Your {piece} on {square} is already there.', (board, _, to, [piece, on]) => square(on) === to && holds(board, piece, on, LIGHT)],
  ['Their {piece} on {square} is in the way. A pawn can\'t take straight ahead, only diagonally.', (board, from, to, [piece, on]) => board.at(from)?.kind === PAWN && (from & 7) === (to & 7) && holds(board, piece, on, 1)
    && (square(on) === to || strictly(from, to).includes(square(on)))],
  ['Your {piece} on {square} is in the way.', (board, from, to, [piece, on]) => board.at(from)?.kind === PAWN && (inTheWay(board, from, to, piece, on, LIGHT) || square(on) === to && holds(board, piece, on, LIGHT))],
  // There is only one king, so it needs no square.
  ['Your king is already there.', (board, _, to) => board.kingOf(LIGHT) === to], ['Your king is in the way.', (board, from, to) => board.at(from)?.kind === PAWN && [from + 8, to].includes(board.kingOf(LIGHT))],
  ['Your king is in the way. Only a knight can jump over others.', (board, from, to) => couldReach(board, from, to) && strictly(from, to).includes(board.kingOf(LIGHT))],
  ['Their king is in the way. Only a knight can jump over others.', (board, from, to) => board.at(from)?.kind !== KNIGHT && couldReach(board, from, to) && strictly(from, to).includes(board.kingOf(1))],
  ['Their king is in the way. A pawn can\'t take straight ahead, only diagonally.', (board, from, to) => board.at(from)?.kind === PAWN && (from & 7) === (to & 7) && [from + 8, to].includes(board.kingOf(1))],
  ...(['Your', 'Their'] as const).map((whose, side): Refusal => [`${whose} {piece} on {square} is in the way. Only a knight can jump over others.`, (board, from, to, [piece, on]) =>
    board.at(from)?.kind !== KNIGHT && couldReach(board, from, to) && inTheWay(board, from, to, piece, on, side ? 1 : 0)]),
  ['A pawn goes diagonally only to take something, and there is nothing to take on {square}.', (board, from, to, [on]) => square(on) === to && board.at(from)?.kind === PAWN && Math.abs((from & 7) - (to & 7)) === 1 && to >> 3 === (from >> 3) + 1 && !board.at(to)],
  ['A pawn can go two squares only from where it starts.', (board, from, to) => board.at(from)?.kind === PAWN && to - from === 16 && from >> 3 !== 1],
  ...Object.values(HOW).map((how): Refusal => [`That isn't how it moves. ${how}`, (board, from, to) => how === HOW[Object.keys(NAMES).find(key => NAMES[key] === board.at(from)?.kind) ?? ''] && !couldReach(board, from, to)]),
  ['Your king would be attacked there, by their {piece} on {square}.', (board, from, to, [piece, on]) => board.at(from)?.kind === KING && holds(board, piece, on, 1) && moved(board, from, to).attackers(to, 1).includes(square(on))],
  ['Your king is attacked by their {piece} on {square}, and this wouldn\'t stop it.', (board, from, to, [piece, on]) => board.inCheck() && holds(board, piece, on, 1) && board.attackers(board.kingOf(LIGHT), 1).includes(square(on))
    && moved(board, from, to).attackers(board.kingOf(LIGHT), 1).includes(square(on))],
  ['That would leave your king open to their {piece} on {square}.', (board, from, to, [piece, on]) => holds(board, piece, on, 1) && !board.attackers(board.kingOf(LIGHT), 1).includes(square(on)) && moved(board, from, to).attackers(board.kingOf(LIGHT), 1).includes(square(on))],
  // True of a king or a rook that has moved, and of a rook that was taken on its corner.
  ['To castle, the king and that rook must have stayed on their starting squares all game. One of them hasn\'t.', (board, from, to) => board.at(from)?.kind === KING && !board.castling.includes(to > from ? 'K' : 'Q')],
  ...(['Your', 'Their'] as const).map((whose, side): Refusal => [`To castle, the squares between the king and that rook must be empty. ${whose} {piece} on {square} is in the way.`, (board, from, to, [piece, on]) =>
    board.at(from)?.kind === KING && holds(board, piece, on, side ? 1 : 0) && strictly(from, to > from ? 7 : 0).includes(square(on))]),
  ['You can\'t castle while your king is attacked. Their {piece} on {square} is attacking it.', (board, _, __, [piece, on]) => holds(board, piece, on, 1) && board.attackers(board.kingOf(LIGHT), 1).includes(square(on))],
  ['When you castle, your king can\'t pass over an attacked square. Their {piece} on {square} attacks {square}.', (board, from, to, [piece, on, passed]) => holds(board, piece, on, 1) && square(passed) === (from + to) / 2 && bears(board, square(on), square(passed))]
];
export const isTrueRefusal = (board: Board, from: Square, to: Square, text: string) =>
  REFUSALS.some(([words, isSo]) => { const found = read(words, text); return found !== null && isSo(board, from, to, found); });
