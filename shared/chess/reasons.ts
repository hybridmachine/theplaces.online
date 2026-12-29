import {isClear} from './aims.ts';
import {DARK, KING, LIGHT, PAWN, nameOf} from './board.ts';
import type {Board, Move, Square} from './board.ts';
import {
  FARTHEST, PATIENCE, POINTS, aimsOf, canTakeBack, factsOf, falls, greatestWin, hasPaid, isFree, isMate, lastLoss, matesIn, mayNet, nets, once, takersOf, winsPiece
} from './facts.ts';
import type {Fact} from './facts.ts';
import {attacks, victimOf} from './game.ts';
import {PIECE_NAMES} from './notation.ts';
import type {Line} from './search.ts';

/** Said when nothing about the move could be proved. */
export const NO_REASON = 'This is the move I\'d choose, but I can\'t give you a simple reason.';
export const COUNTS = ['no', 'one', 'two', 'three', 'four'];

const pieceOn = (board: Board, at: Square) => {
  const piece = board.at(at);
  if (!piece) throw new RangeError(`no piece on ${nameOf(at)}`);
  return PIECE_NAMES[piece.kind];
};
// "their knight on f6". There is only one king, so it needs no square.
export const named = (board: Board, at: Square, whose: 'your' | 'their') =>
  `${whose} ${pieceOn(board, at)}${board.at(at)?.kind === KING ? '' : ` on ${nameOf(at)}`}`;
export const listed = (names: readonly string[]) =>
  names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The fact in plain words, said to the side to move. It must be one that `factsOf` gave for the same board and line. */
export const sentence = (board: Board, line: Line, fact: Fact): string => {
  const [move] = line.moves, before = board.clone(), after = board.clone();
  after.make(move);
  const moved = pieceOn(after, move.to), theirs = (at: Square) => named(after, at, 'their');
  switch (fact.kind) {
    case 'mate': return fact.in === 1 ? 'This is checkmate. Their king is attacked and has no way out.'
      : `However they answer, you can give checkmate ${fact.in === 2 ? 'on your next move' : `within ${COUNTS[fact.in - 1]} more moves`}.`;
    case 'stops-mate': {
      before.pass();
      const [threat] = matesIn(before);
      return `${sayFirst(named(before, threat.from, 'their'))} was ready to give checkmate on the next move. This stops that.`;
    }
    case 'promotes': return `Your pawn reaches the far side of the board and becomes a ${PIECE_NAMES[fact.piece]}.`;
    case 'wins': case 'takes': {
      const {points, loss} = lastLoss(board), prey = named(board, fact.on, 'their');
      if (fact.kind === 'takes' && loss) {
        const gone = `They have just taken your ${PIECE_NAMES[loss.piece]} on ${nameOf(loss.on)}`;
        const back = loss.by === fact.on ? `${gone}, and this takes back.` : `${gone}. This takes ${prey} in return.`;
        // A queen for a pawn is worth pointing out, if that much is kept and it isn't for a queen as well.
        if (POINTS[fact.piece] <= POINTS[loss.piece] || !nets(before, move, points + 1)) return back;
        if (once(before, move, () => takersOf(before, move.to).some(reply => mayNet(before, reply, 0)))) return back;
        return `${back} Their ${PIECE_NAMES[fact.piece]} is worth more than your ${PIECE_NAMES[loss.piece]}.`;
      }
      if (!isFree(before, line.moves, POINTS[fact.piece])) return `This takes ${prey}. What you may lose in return is worth less.`;
      return fact.kind === 'wins' ? `This takes ${prey} for free.` : `This takes ${prey}, and you lose nothing in return.`;
    }
    case 'swaps-well': return 'This starts a swap that leaves you better off: what you take in all is worth more than what you lose.';
    case 'swaps': return `This swaps your ${pieceOn(board, move.from)} for their ${PIECE_NAMES[fact.piece]}, and each is worth the same.`;
    case 'saves': return fact.piece === KING
      // Just after a loss it would sound as if there had been none.
      ? `Your king is attacked. This gets it out of danger${lastLoss(board).points ? '' : ' without losing anything'}.`
      : `${dangerTo(board, fact.from)}. This moves it to safety.`;
    case 'stops-loss': {
      const {on} = fact, danger = dangerTo(board, on), them = after.turn;
      if (!takersOf(after, on).length) return `${danger}. After this, they can't take it.`;
      // Guarding it is what helps only if that is new and everything that attacked it still does.
      const isGuard = attacks(after, move.to, on) && !attacks(before, move.from, on) && before.attackers(on, them).every(by => after.attackers(on, them).includes(by));
      return danger + (isGuard ? `, so your ${moved} now guards it.` : '. Taking it now would gain them nothing straight away.');
    }
    case 'fork': return `Your ${moved} attacks ${listed(fact.targets.map(theirs))} at once. They can't save everything.`;
    case 'pin': case 'skewer': {
      const opening = `Your ${moved} attacks ${theirs(fact.front)}`;
      if (after.at(fact.behind)?.kind !== KING) return `${opening}. ${fact.kind === 'pin' ? 'If' : 'When'} their ${pieceOn(after, fact.front)} moves away, you can take ${theirs(fact.behind)} behind it.`;
      return `${opening}, which can't ${after.moves().some(({from}) => from === fact.front) ? 'leave that line' : 'move'}: their king is behind it.`;
    }
    case 'discovers': return `This uncovers ${named(after, fact.by, 'your')}, which now attacks ${theirs(fact.target)}.`;
    case 'threatens': return `Your ${moved} attacks ${theirs(fact.on)}, and threatens to win it.`;
    case 'trades-ahead': {
      const mine = pieceOn(board, move.from), other = PIECE_NAMES[fact.piece];
      return `You are ahead, so swapping ${mine === other ? `${mine}s` : `your ${mine} for their ${other}`} makes your lead count for more.`;
    }
    case 'only': return fact.why === 'legal' ? 'This is the only move you have.'
      : 'Any other move lets them win something.';
    case 'loses-anyway': return 'You lose something whatever you play.';
    case 'falls': return `Whatever you play, they can give checkmate ${fact.in === 1 ? 'on their next move' : `within ${COUNTS[fact.in]} moves`}.`;
    case 'wins-soon': return `${sayFirst(theirs(fact.on))} can't get away. However they answer, you can win it with your next move.`;
    case 'queens-soon': return `However they answer, ${named(after, fact.on, 'your')} can become a queen on your next move.`;
    case 'frees': return `This opens the way for ${named(after, fact.on, 'your')}, which had nowhere to go before.`;
    case 'king-walks': return 'With so few pieces left, your king can come out and help. This brings it nearer the middle.';
    case 'castles': return isSheltered(after, move.to) ? 'Castling tucks your king behind its pawns and brings your rook towards the middle.'
      : 'Castling takes your king to the side and brings your rook towards the middle.';
    case 'passed-pawn': {
      const steps = board.turn ? fact.square >> 3 : 7 - (fact.square >> 3);
      return `No enemy pawn is ahead of ${named(after, fact.square, 'your')} or beside its path. `
        + `It needs ${COUNTS[steps]} more ${steps === 1 ? 'step' : 'steps'} to become a queen.`;
    }
    case 'develops': return `This brings your ${PIECE_NAMES[fact.piece]} off its starting square, so it can reach more of the board.`;
    case 'centre': {
      const ahead = board.turn ? -8 : 8;
      return `This puts your pawn in the middle of the board, where it guards ${nameOf(fact.square + ahead - 1)} and ${nameOf(fact.square + ahead + 1)}.`;
    }
    case 'open-file': return `This puts your rook on the ${'abcdefgh'[fact.file]}-file, where `
      + (isClear(after, fact.file, board.turn ? LIGHT : DARK) ? 'no pawns stand in its way.' : 'none of your own pawns is in its way.');
  }
};

const dangerTo = (board: Board, at: Square) => hasPaid(board, at) ? `They were ready to take ${named(board, at, 'your')} in return for what it took`
  : `They were threatening to win ${named(board, at, 'your')}`;
const worthOn = (board: Board, at: Square) => POINTS[board.at(at)?.kind ?? KING];
export const sayFirst = (text: string) => text[0].toUpperCase() + text.slice(1);

// At least two of the files at and beside the castled king have one of its own pawns on the first two squares ahead.
const isSheltered = (board: Board, king: Square) => {
  const side = board.at(king)?.side, ahead = side ? -8 : 8;
  return [-1, 0, 1].filter(aside => [king + ahead + aside, king + 2 * ahead + aside].some(at => {
    const piece = board.at(at);
    return piece?.kind === PAWN && piece.side === side;
  })).length > 1;
};

/** The best reason for the line's first move, or an honest admission that there is none. */
export const reasonFor = (board: Board, line: Line): {fact: Fact | null; text: string} => {
  const [fact] = factsOf(board, line);
  return fact ? {fact, text: sentence(board, line, fact)} : {fact: null, text: NO_REASON};
};

/**
 * One thing to keep in mind about what the other side can do next: the reply the line expects if that is a mate, a capture
 * that wins something or a new queen, then whatever else the move leaves to be won, then an attack by the reply. Null when
 * there is none of these, when the line has no reply or only completes an even swap, or when the mover is about to give
 * mate anyway. A capture that gains them nothing isn't mentioned: it would only sound alarming.
 */
export const cautionFor = (board: Board, line: Line): string | null => {
  const [move, reply] = line.moves;
  if (!reply || line.mate !== null && line.mate > 0) return null;
  const after = board.clone();
  after.make(move);
  // Here a king's square matters, as it says how far it has to go.
  const whoIs = (at: Square) => sayFirst(named(after, at, 'their').replace(/^their king$/, `their king on ${nameOf(at)}`));
  const who = whoIs(reply.from), to = nameOf(reply.to);
  if (once(after, reply, () => isMate(after))) return `${who} can answer with checkmate on ${to}.`;
  if (line.mate !== null && -line.mate <= FARTHEST && once(after, reply, () => falls(after, -(line.mate ?? 0) - 1, {count: PATIENCE}))) {
    return `${who} can go to ${to}, and then you can't stop checkmate.`;
  }
  const victim = victimOf(after, reply), crowned = reply.promotion ? ` and become a ${PIECE_NAMES[reply.promotion]}` : '';
  const warned = (take: Move, by: string, more = '') =>
    `${by} can take ${named(after, victimOf(after, take), 'your')}${more}${canTakeBack(after, take) ? ', but you can take back' : ''}.`;
  const prey = victimOf(board, move), prize = prey < 0 ? 0 : worthOn(board, prey), isEven = prize > 0 && !move.promotion && prize === worthOn(board, move.from);
  if (victim >= 0) {
    // The other half of an even swap is no surprise, and told on its own it would sound like one.
    if (victim === move.to && isEven && !crowned) return null;
    if (crowned || winsPiece(after, reply) && nets(after, reply, 1)) return warned(reply, who, crowned);
  } else if (crowned) return `${who} can go to ${to}${crowned}.`;
  // What the move has just taken isn't lost again unless more than that is.
  // Nor is the mover, where it took its own worth: that is the same even swap, whatever reply the line expects.
  const loss = greatestWin(after, prize, take => !isEven || !!take.promotion || victimOf(after, take) !== move.to);
  if (loss) return warned(loss, whoIs(loss.from), loss.promotion ? ` and become a ${PIECE_NAMES[loss.promotion]}` : '');
  // What is only swapped is told if nothing is won outright.
  if (victim >= 0) return nets(after, reply, 1) ? warned(reply, who) : null;
  const seen = (at: Square) => attacks(after, reply.from, at), known = new Set(Array.from({length: 64}, (_, at) => at).filter(seen));
  return once(after, reply, () => {
    const targets = aimsOf(after, reply.to).filter(at => !known.has(at)).slice(0, 3).map(at => named(after, at, 'your'));
    return targets.length ? `${who} can go to ${to} and attack ${listed(targets)}${targets.length > 1 ? ' at once' : ''}.` : null;
  });
};
