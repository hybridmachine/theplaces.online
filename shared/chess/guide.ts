import {isHome} from './aims.ts';
import {BISHOP, DARK, KING, KNIGHT, LIGHT, PAWN, QUEEN, ROOK, nameOf} from './board.ts';
import type {Board, Kind, Move, Side, Square} from './board.ts';
import {POINTS, factsOf, greatestSwap, greatestWin, hasPaid, isFree, lastLoss, lasts, matesIn, once, takersOf} from './facts.ts';
import type {Fact} from './facts.ts';
import {attacks, taken, victimOf, whyNot} from './game.ts';
import {RAYS} from './geometry.ts';
import {PIECE_NAMES, asDone} from './notation.ts';
import {COUNTS, cautionFor, listed, named, reasonFor, sayFirst} from './reasons.ts';
import type {Line} from './search.ts';

/**
 * What the swallow says when it is asked. Each thing it claims about the board has been proved there, by `facts.ts` or by
 * the rules themselves. It speaks to light, whose turn it is, and the board is left alone.
 */

/**
 * A move to play, told in three steps. The first gives only the idea, the second the piece and where it could go, and the
 * last the move, with one reason and one thing to keep in mind. `next` is what might follow, for a move with no reason,
 * and `attacks` what to draw for a reason about an attack.
 */
export interface Hint {
  nudge: string;
  look: {square: Square; reach: Square[]; text: string};
  move: {move: Move; reason: string; caution: string | null; next: string[]; attacks: Attack[]};
}
/** From the piece that attacks to what it is after, which for a pin is the piece behind. Both stand there once the move is made. */
export interface Attack {from: Square; on: Square}
/** The most of them that a hint has. */
export const MOST_ATTACKS = 3;
/** `squares` are those the text is about, the one it starts from first. */
export interface Threat {text: string; squares: Square[]}

/** How many positions the search may look at for a hint or a threat. */
export const HINT_NODES = 200_000;

const SQUARES = Array.from({length: 64}, (_, at) => at);
const orList = (names: readonly string[]) => names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
const goalsOf = (board: Board, from: Square) => [...new Set(board.moves().filter(move => move.from === from).map(({to}) => to))];
const kindOn = (board: Board, at: Square): Kind => board.at(at)?.kind ?? PAWN;

// ——— A hint ———

// The knights and bishops of the side to move that stand where they started.
const stillHome = (board: Board) => SQUARES.filter(at => {
  const piece = board.at(at);
  return piece?.side === board.turn && isHome(at, piece.kind, board.turn);
});

// To name one alone would give the move away.
const waitingNudge = (board: Board, from: Square) => {
  const home = stillHome(board);
  return home.length < 2 ? `You still have a ${PIECE_NAMES[kindOn(board, from)]} on its starting square. Where could it do more?`
    : `${sayFirst(listed(home.map(at => named(board, at, 'your'))))} are still on their starting squares. Which could do more elsewhere?`;
};

// The idea behind the fact, without the move, the square it goes to or the piece that makes it.
const nudgeFor = (board: Board, line: Line, fact: Fact | null): string => {
  const [move] = line.moves, inDanger = (at: Square) => hasPaid(board, at) ? 'ready to take' : 'threatening to win';
  const inReturn = (at: Square) => hasPaid(board, at) ? ' in return for what it took' : '';
  switch (fact?.kind) {
    // That a piece hasn't been out yet needs no proof.
    case undefined: return stillHome(board).includes(move.from) ? waitingNudge(board, move.from)
      : 'I have no simple idea to give you here. I can show you which piece I would move.';
    case 'mate': return fact.in === 1 ? 'You can give checkmate right now. Which squares could their king still escape to?'
      : `You can give checkmate within ${COUNTS[fact.in]} moves, however they answer. Start with their king: where could it run?`;
    case 'stops-mate': return 'They are ready to give checkmate on their next move. Find the piece that would do it, and stop it.';
    case 'promotes': return 'One of your pawns is one step from the far side of the board, where it becomes a stronger piece.';
    case 'wins': case 'takes': {
      const {loss} = lastLoss(board);
      if (fact.kind === 'takes' && loss) return `They have just taken your ${PIECE_NAMES[loss.piece]}. Is there something you can take in return?`;
      return isFree(board, line.moves, POINTS[fact.piece]) ? 'Something of theirs can be taken, and you would lose nothing for it.'
        : 'Something of theirs can be taken, and it is worth more than what you may lose.';
    }
    case 'swaps-well': return 'There is a swap here that leaves you better off. Count what each side would take.';
    case 'swaps': return 'You can make an even swap here: something of yours for something of theirs worth the same.';
    case 'trades-ahead': return 'You are ahead, so an even swap helps you. Can you find one?';
    case 'saves': return fact.piece === KING ? 'Your king is attacked. How can you get it out of danger?'
      : `They are ${inDanger(fact.from)} your ${PIECE_NAMES[fact.piece]}${inReturn(fact.from)}. Look for a safe square for it.`;
    case 'stops-loss': return `They are ${inDanger(fact.on)} ${named(board, fact.on, 'your')}${inReturn(fact.on)}. How could you look after it?`;
    case 'fork': return 'One of your moves attacks more than one of their pieces at once, and they can\'t save everything.';
    case 'pin': case 'skewer': return 'Two of their pieces stand in line, one behind the other. Look for a way to attack the one in front.';
    case 'discovers': return `Something of your own stands in the way of ${named(board, fact.by, 'your')}. What could it attack without that?`;
    case 'threatens': return 'One of your moves would threaten to win something of theirs. What could you attack?';
    case 'only': return fact.why === 'legal' ? 'You have only one move here. Can you find it?' : 'Be careful here: every move but one lets them win something.';
    case 'loses-anyway': return 'You lose something whatever you play. What matters most to you?';
    case 'falls': return `Whatever you play, they can give checkmate ${fact.in === 1 ? 'on their next move' : `within ${COUNTS[fact.in]} moves`}.`;
    case 'wins-soon': return 'You can make sure of winning something on your next move. Which of theirs has nowhere safe to go?';
    case 'queens-soon': return 'You can make sure that a pawn becomes a queen on your next move. What does it need first?';
    case 'frees': return `${sayFirst(named(board, fact.on, 'your'))} has nowhere to go yet. What is in its way?`;
    case 'king-walks': return 'With so few pieces left, your king can come out and help. Where is it needed?';
    case 'castles': return 'Your king and one of your rooks are still where they started. There is something they can do together.';
    case 'passed-pawn': return 'Look at your pawns. One of them can get to where no enemy pawn stands in its way.';
    case 'centre': return 'One of your pawns could stand in the middle of the board. Which one?';
    case 'open-file': return 'One of your rooks shares its column with a pawn of your own. Is there a column without one?';
    case 'develops': return waitingNudge(board, move.from);
  }
};

// As many squares as can be read at a glance. More than that are only counted: they are marked on the board.
const FEW = 4;
const goesTo = (goals: readonly Square[]) => goals.length > FEW ? `${goals.length} squares` : orList(goals.map(nameOf));

// The moves after the first, as each side would say it was doing them.
const whatFollows = (board: Board, {moves: [first, ...rest]}: Line): string[] => {
  const after = board.clone();
  after.make(first);
  return rest.slice(0, 4).map((move, i) => {
    const words = asDone(after, move, i % 2 ? 'You' : 'They');
    after.make(move);
    return words;
  });
};

// The squares are the fact's own, so that nothing is drawn but what was proved.
export const attacksIn = (fact: Fact | null, {to}: Move): Attack[] => {
  switch (fact?.kind) {
    case 'pin': case 'skewer': return [{from: fact.by, on: fact.behind}];
    case 'fork': return fact.targets.slice(0, MOST_ATTACKS).map(on => ({from: fact.by, on}));
    case 'discovers': return [{from: fact.by, on: fact.target}];
    case 'threatens': return [{from: to, on: fact.on}];
    default: return [];
  }
};

/** @throws RangeError when there is no move to speak of. */
export const hintFrom = (board: Board, lines: readonly Line[]): Hint => {
  const [line] = lines, move = line?.moves[0];
  if (!move) throw new RangeError('nothing to suggest');
  const {fact, text} = reasonFor(board, line), reach = goalsOf(board, move.from);
  return {
    nudge: nudgeFor(board, line, fact),
    look: {square: move.from, reach, text: `Look at ${named(board, move.from, 'your')}. It can go to ${goesTo(reach)}.`},
    move: {move, reason: text, caution: cautionFor(board, line), next: whatFollows(board, line), attacks: attacksIn(fact, move)}
  };
};

// ——— A threat ———

const NOTHING: Threat = {text: 'I can\'t see anything they\'re threatening just now.', squares: []};
const crownedAs = ({promotion}: Move) => promotion ? ` and become a ${PIECE_NAMES[promotion]}` : '';

/**
 * The most serious thing dark could do if light did nothing: a mate, then the most it could win at once, then an attack on
 * several pieces, then a move that would win something with the next. `lines` are dark's from the position with the turn
 * passed over. In check there is no such position, and the check itself is what matters.
 */
export const threatFrom = (board: Board, lines: readonly Line[]): Threat => {
  if (board.inCheck()) {
    const king = board.kingOf(board.turn), from = board.attackers(king, board.turn ? LIGHT : DARK);
    const text = `Your king is attacked by ${listed(from.map(at => named(board, at, 'their')))}. `;
    return {text: text + (from.length > 1 ? 'Only the king can get out of that, by moving.' : 'That comes before anything else.'), squares: [...from, king]};
  }
  const passed = board.clone(), [line] = lines;
  passed.pass();
  const who = (at: Square) => sayFirst(named(passed, at, 'their')), whoGoes = (at: Square) => kindOn(passed, at) === KING ? `Their king on ${nameOf(at)}` : who(at);
  const [mate] = matesIn(passed);
  if (mate) return {text: `${whoGoes(mate.from)} is ready to give checkmate on ${nameOf(mate.to)}${mate.promotion ? `, where it becomes a ${PIECE_NAMES[mate.promotion]}` : ''}.`, squares: [mate.from, mate.to]};
  // What the line proves is worked out only if it could be the answer, as that takes a while.
  const forced = (line?.mate ? factsOf(passed, line) : []).find((fact): fact is Extract<Fact, {kind: 'mate' | 'falls'}> => fact.kind === 'mate'), first = line?.moves[0];
  if (forced && first && !first.promotion) {
    return {text: `They could force checkmate within ${COUNTS[forced.in]} moves, starting with ${named(passed, first.from, 'their')}${kindOn(passed, first.from) === KING ? ` on ${nameOf(first.from)}` : ''} going to ${nameOf(first.to)}.`, squares: [first.from, first.to]};
  }

  const take = greatestWin(passed) ?? greatestSwap(passed), crowning = passed.moves().find(move => move.promotion === QUEEN && !taken(passed, move) && lasts(passed, move, 1));
  const prize = take ? POINTS[taken(passed, take) ?? PAWN] + (take.promotion ? POINTS[take.promotion] - 1 : 0) : 0;
  if (crowning && prize < POINTS[QUEEN] - 1) return {text: `${who(crowning.from)} could go to ${nameOf(crowning.to)}${crownedAs(crowning)}.`, squares: [crowning.from, crowning.to]};
  if (take) {
    const at = victimOf(passed, take), isAnswered = !take.promotion && once(passed, take, () => takersOf(passed, take.to).length > 0);
    const [taker, prey] = [take.from, at].map(each => kindOn(passed, each));
    // Otherwise what the swap comes to is only as sure as the look ahead was long, so it is left open.
    const back = !isAnswered ? '' : POINTS[taker] < POINTS[prey] ? ` You could take back, but your ${PIECE_NAMES[prey]} is worth more than their ${PIECE_NAMES[taker]}.`
      : ' You could take back, so look carefully at what would follow.';
    return {text: `${whoGoes(take.from)} could take ${named(passed, at, 'your')}${crownedAs(take)}.${back}`, squares: [take.from, at]};
  }
  const facts = line ? factsOf(passed, line) : [], fork = facts.find(fact => fact.kind === 'fork');
  if (fork && first) {
    return {text: `${whoGoes(first.from)} could go to ${nameOf(first.to)} and attack ${listed(fork.targets.map(at => named(passed, at, 'your')))} at once. You couldn't save everything.`,
      squares: [first.from, first.to, ...fork.targets]};
  }
  // What takes them two moves is told as well, as long as the first of them takes nothing itself.
  const next = facts.find(({kind}) => kind === 'wins-soon') ?? facts.find(({kind}) => kind === 'threatens');
  if (next && (next.kind === 'wins-soon' || next.kind === 'threatens') && first && !taken(passed, first) && !first.promotion) {
    const prey = named(passed, next.on, 'your');
    return {text: `${whoGoes(first.from)} could go to ${nameOf(first.to)}${next.kind === 'wins-soon' ? `, and then you couldn't save ${prey}` : ` and attack ${prey}, threatening to win it`}.`, squares: [first.from, first.to, next.on]};
  }
  return NOTHING;
};

// ——— What a piece does ———

const HOW: Record<Kind, string> = {
  [PAWN]: 'A pawn goes one square straight ahead, or two from where it starts, and takes one square diagonally ahead.',
  [KNIGHT]: 'A knight jumps two squares one way and one to the side, over anything in between.',
  [BISHOP]: 'A bishop goes any distance along a diagonal, until something is in its way.',
  [ROOK]: 'A rook goes any distance along a row or a column, until something is in its way.',
  [QUEEN]: 'A queen goes any distance in a straight line, diagonals too, until something is in its way.',
  [KING]: 'A king goes one square in any direction, but never to where it could be taken.'
};

/** The other side's pieces that the one on `square` attacks, the king first, then by worth. */
export const preyOf = (board: Board, square: Square): Square[] => {
  const worth = (at: Square) => kindOn(board, at) === KING ? Infinity : POINTS[kindOn(board, at)], side = board.at(square)?.side;
  return SQUARES.filter(at => board.at(at) && board.at(at)?.side !== side && attacks(board, square, at)).sort((a, b) => worth(b) - worth(a));
};
/** How the piece moves, and what it can do from where it stands: where one of the asker's own can go, or what one of the other side's attacks. */
export const explainPiece = (board: Board, square: Square): string => {
  const piece = board.at(square);
  if (!piece) return `There is nothing on ${nameOf(square)}.`;
  const how = HOW[piece.kind], seen = SQUARES.filter(at => attacks(board, square, at) && board.at(at)?.side !== piece.side);
  if (piece.side === board.turn) {
    const goals = goalsOf(board, square);
    if (goals.length) return `${how} Yours can go to ${goesTo(goals)} just now.`;
    // Something it attacks, or could step to, and yet no move: only the king can be the reason.
    return `${how} Yours can't move just now${seen.length && !board.inCheck() && piece.kind !== PAWN ? ': your king would be open to attack' : ''}.`;
  }
  const prey = preyOf(board, square), names = prey.slice(0, 3).map(at => named(board, at, 'your'));
  if (!prey.length) return `${how} This one is theirs. It attacks nothing of yours just now.`;
  return `${how} This one is theirs, and it attacks ${prey.length > 3 ? `${names.join(', ')} and others` : listed(names)}.`;
};

// ——— Why a move can't be made ———

// The squares from one to another in a straight line, both left out.
const between = (from: Square, to: Square) => RAYS[from].map(ray => ray.slice(0, Math.max(0, ray.indexOf(to)))).find(ray => ray.length) ?? [];
const whose = (board: Board, at: Square) => board.at(at)?.side === board.turn ? 'your' : 'their';

/** The rule or the piece that stops it. The move has to be one that `whyNot` refuses. */
export const explainRefusal = (board: Board, from: Square, to: Square): string => {
  const kind = kindOn(board, from), them: Side = board.turn ? LIGHT : DARK, on = (at: Square) => named(board, at, whose(board, at)), why = whyNot(board, from, to);
  const inTheWay = (path: readonly Square[]) => { const at = path.find(at => board.at(at)); return at === undefined ? '' : `${sayFirst(on(at))} is in the way.`; };
  // What would attack the king if the move were made all the same. What attacks it already comes first.
  const danger = () => {
    const after = board.clone();
    after.make({from, to, promotion: 0});
    const all = after.attackers(after.kingOf(board.turn), them), by = all.find(at => attacks(board, at, board.kingOf(board.turn))) ?? all[0];
    return {isOld: by !== undefined && attacks(board, by, board.kingOf(board.turn)), who: by === undefined ? 'something of theirs' : `their ${PIECE_NAMES[kindOn(after, by)]} on ${nameOf(by)}`};
  };
  switch (why) {
    case null: return 'It can go there.';
    case 'not-yours': return board.at(from) ? `That is their ${PIECE_NAMES[kind]}. You move the light pieces.` : `There is nothing on ${nameOf(from)} to move.`;
    case 'blocked': {
      const path = inTheWay(between(from, to));
      if (kind === PAWN) {
        const at = [...between(from, to), to].find(at => board.at(at)) ?? to;
        if (board.at(at)?.side === them) return `${sayFirst(on(at))} is in the way. A pawn can't take straight ahead, only diagonally.`;
        return (at & 7) === (from & 7) ? inTheWay([at]) : `${sayFirst(on(at))} is already there.`;
      }
      return path ? `${path} Only a knight can jump over others.` : `${sayFirst(on(to))} is already there.`;
    }
    case 'not-how-it-moves': {
      const files = Math.abs((to & 7) - (from & 7)), ahead = ((to >> 3) - (from >> 3)) * (board.turn ? -1 : 1);
      if (kind === PAWN && files === 1 && ahead === 1) return `A pawn goes diagonally only to take something, and there is nothing to take on ${nameOf(to)}.`;
      if (kind === PAWN && !files && ahead === 2) return 'A pawn can go two squares only from where it starts.';
      return `That isn't how it moves. ${HOW[kind]}`;
    }
    case 'in-check': case 'exposes-king': {
      const {isOld, who} = danger();
      if (kind === KING) return `Your king would be attacked there, by ${who}.`;
      // A piece that could stop a check may be holding off something else, which is then the reason.
      return isOld ? `Your king is attacked by ${who}, and this wouldn't stop it.` : `That would leave your king open to ${who}.`;
    }
    // This has to be true of a king or a rook that has moved, and of a rook that was taken on its corner.
    case 'castle-moved': return 'To castle, the king and that rook must have stayed on their starting squares all game. One of them hasn\'t.';
    case 'castle-blocked': return `To castle, the squares between the king and that rook must be empty. ${inTheWay(between(from, to > from ? from + 3 : from - 4))}`;
    case 'castle-in-check': return `You can't castle while your king is attacked. ${sayFirst(on(board.attackers(from, them)[0]))} is attacking it.`;
    case 'castle-through-check': {
      const passed = (from + to) / 2;
      return `When you castle, your king can't pass over an attacked square. ${sayFirst(on(board.attackers(passed, them)[0]))} attacks ${nameOf(passed)}.`;
    }
  }
};

// ——— Words ———

export const TERMS: Record<'check' | 'checkmate' | 'stalemate' | 'castling' | 'en-passant' | 'promotion' | 'pin', string> = {
  check: 'Check means that a king is attacked. It has to be made safe at once: by moving it, by blocking the line, or by taking the attacker.',
  checkmate: 'Checkmate means that a king is attacked and nothing can make it safe. That wins the game.',
  stalemate: 'Stalemate means that a side isn\'t in check but has no move to make. Then nobody wins: the game is a draw.',
  castling: 'Castling moves the king two squares towards a rook, and the rook to its other side, all in one move. Neither may have moved before.',
  'en-passant': 'En passant is French for “in passing”. A pawn that goes two squares can be taken by a pawn beside it, as if it had gone one, but only at once.',
  promotion: 'A pawn that reaches the far side of the board becomes a queen, a rook, a bishop or a knight, as its player likes.',
  pin: 'A piece is pinned when something more valuable stands behind it and would be attacked if it moved. If that is the king, it can\'t leave the line.'
};

// Whether a piece of either side stands between its king and something that would otherwise attack the king along that line.
const isPinned = (board: Board) => ([LIGHT, DARK] as const).some(side => RAYS[board.kingOf(side)].some((ray, direction) => {
  const [front, behind] = ray.map(at => board.at(at)).filter(piece => piece !== null);
  return front?.side === side && behind !== undefined && behind.side !== side && (behind.kind === QUEEN || behind.kind === (direction < 4 ? ROOK : BISHOP));
}));

/** The words that have come up: by the last move, or because of what can be done now. The one that matters most is first. */
export const termsIn = (board: Board, last: Move | null): (keyof typeof TERMS)[] => {
  const moves = board.moves(), checked = board.inCheck(), found: (keyof typeof TERMS)[] = [], before = board.clone();
  let wasPassing = false;
  if (last) try { before.unmake(); wasPassing = isPassing(before, last); } catch { /* A board that remembers nothing can't say. */ }
  if (!moves.length) found.push(checked ? 'checkmate' : 'stalemate');
  if (checked) found.push('check');
  if (last && isCastling(board, last.to, last) || moves.some(move => isCastling(board, move.from, move))) found.push('castling');
  if (wasPassing || moves.some(move => isPassing(board, move))) found.push('en-passant');
  if (last?.promotion || moves.some(({promotion}) => promotion)) found.push('promotion');
  if (isPinned(board)) found.push('pin');
  return found;
};
const isCastling = (board: Board, king: Square, {from, to}: Move) => board.at(king)?.kind === KING && Math.abs(to - from) === 2;
const isPassing = (board: Board, move: Move) => taken(board, move) !== null && !board.at(move.to);

// ——— For somebody new ———

/** Said one at a time before the first move of a first game. */
export const GENTLE_START: readonly string[] = [
  'The aim is to trap the other king: to attack it so that it has no way out. That is called checkmate, and it wins the game.',
  'You play the light pieces, at the near side of the board, and light always moves first. Then you take turns.',
  'Tap one of your pieces, and the board shows you every square where it can go. Then tap one of those.',
  'Ask me about anything, whenever it\'s your turn: what to play, what dark is up to, or what a piece does. If I see that a move would cost you dearly, I\'ll speak up first.'
];
