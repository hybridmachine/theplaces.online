import {DARK, KING, LIGHT, PAWN, QUEEN, nameOf} from './board.ts';
import type {Board, Square} from './board.ts';
import {
  FARTHEST, PATIENCE, POINTS, aimsOf, attacks, canTakeBack, factsOf, falls, isClear, isFree, isMate, justLost, matesIn, once, reachOf, takersOf,
  victimOf
} from './facts.ts';
import type {Fact} from './facts.ts';
import {PIECE_NAMES} from './notation.ts';
import type {Line} from './search.ts';

const NONE = 'This is the move I\'d choose, but I can\'t give you a simple reason.';
const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen'];

const pieceOn = (board: Board, at: Square) => {
  const piece = board.at(at);
  if (!piece) throw new RangeError(`no piece on ${nameOf(at)}`);
  return PIECE_NAMES[piece.kind];
};
// "their knight on f6". There is only one king, so it needs no square.
const named = (board: Board, at: Square, whose: 'your' | 'their') =>
  `${whose} ${pieceOn(board, at)}${board.at(at)?.kind === KING ? '' : ` on ${nameOf(at)}`}`;
const listed = (names: readonly string[]) =>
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
      const lost = fact.kind === 'takes' ? justLost(board, move) : null, prey = named(board, fact.on, 'their');
      if (lost) return `They have just taken your ${PIECE_NAMES[lost]} on ${nameOf(move.to)}, and this takes back.`;
      if (!isFree(before, line.moves, POINTS[fact.piece])) return `This takes ${prey}. What you may lose in return is worth less.`;
      return fact.kind === 'wins' ? `This takes ${prey} for free.` : `This takes ${prey}, and you lose nothing in return.`;
    }
    case 'swaps-well': return 'This starts a swap that leaves you better off: what you take in all is worth more than what you lose.';
    case 'saves': return fact.piece === KING ? 'Your king is attacked. This gets it out of danger without losing anything.'
      : `They were threatening to win ${named(board, fact.from, 'your')}. This moves it to safety.`;
    case 'stops-loss': return `They were threatening to win ${named(board, fact.on, 'your')}` + (
      attacks(after, move.to, fact.on) ? `, so your ${moved} now guards it.`
      : takersOf(after, fact.on).length ? '. Taking it now would gain them nothing.' : '. After this, they can\'t take it.');
    case 'fork': return `Your ${moved} attacks ${listed(fact.targets.map(theirs))} at once. They can't save everything.`;
    case 'pin': case 'skewer': {
      const opening = `Your ${moved} attacks ${theirs(fact.front)}`;
      if (after.at(fact.behind)?.kind !== KING) return `${opening}. ${fact.kind === 'pin' ? 'If' : 'When'} it moves away, you can take ${theirs(fact.behind)} behind it.`;
      return `${opening}, which can't ${after.moves().some(({from}) => from === fact.front) ? 'leave that line' : 'move'}: their king is behind it.`;
    }
    case 'discovers': return `This uncovers ${named(after, fact.by, 'your')}, which now attacks ${theirs(fact.target)}.`;
    case 'threatens': return `Your ${moved} attacks ${theirs(fact.on)}, and threatens to win it.`;
    case 'trades-ahead': {
      const mine = pieceOn(board, move.from), other = PIECE_NAMES[fact.piece];
      return `You are ahead, so swapping ${mine === other ? `${mine}s` : `your ${mine} for their ${other}`} makes your lead count for more.`;
    }
    case 'only': return fact.why === 'legal' ? 'This is the only move you have.'
      : fact.why === 'safe' ? 'Every other move would lose something.' : 'You lose something whatever you play, and no other move loses less.';
    case 'wins-soon': return 'However they answer, you can win something with your next move.';
    case 'corners': return `This attacks their king and leaves them only ${COUNTS[fact.replies]} ${fact.replies === 1 ? 'move' : 'moves'}.`;
    case 'frees': return `This opens the way for ${named(after, fact.on, 'your')}, which had nowhere to go before.`;
    case 'king-walks': return 'With so few pieces left, your king can come out and help. This brings it nearer the middle.';
    case 'room': return `This gives your ${PIECE_NAMES[fact.piece]} more room. `
      + `It reached ${squares(reachOf(board, move.from))}, and now it reaches ${squares(reachOf(after, move.to))}.`;
    case 'castles': return isSheltered(after, move.to) ? 'Castling tucks your king behind its pawns and brings your rook towards the middle.'
      : 'Castling takes your king away from the middle and brings your rook towards it.';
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

const squares = (count: number) => `${COUNTS[count]} ${count === 1 ? 'square' : 'squares'}`;
const sayFirst = (text: string) => text[0].toUpperCase() + text.slice(1);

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
  return fact ? {fact, text: sentence(board, line, fact)} : {fact: null, text: NONE};
};

/**
 * One thing to keep in mind about the reply the line expects: a mate, a capture, a new queen or an attack. Null when the
 * line has no reply, when the reply does none of these, or when the mover is about to give mate anyway.
 */
export const cautionFor = (board: Board, line: Line): string | null => {
  const [move, reply] = line.moves;
  if (!reply || line.mate !== null && line.mate > 0) return null;
  const after = board.clone();
  after.make(move);
  const who = sayFirst(named(after, reply.from, 'their').replace(/^their king$/, `their king on ${nameOf(reply.from)}`)), to = nameOf(reply.to);
  if (once(after, reply, () => isMate(after))) return `${who} can answer with checkmate on ${to}.`;
  if (line.mate !== null && -line.mate <= FARTHEST && once(after, reply, () => falls(after, -(line.mate ?? 0) - 1, {count: PATIENCE}))) {
    return `${who} can go to ${to}, and then you can't stop checkmate.`;
  }
  const victim = victimOf(after, reply);
  if (victim >= 0) {
    return `${who} can take ${named(after, victim, 'your')}${canTakeBack(after, reply) ? ', but you can take back' : ''}.`;
  }
  if (reply.promotion === QUEEN) return `${who} can go to ${to} and become a queen.`;
  const seen = (at: Square) => attacks(after, reply.from, at), known = new Set(Array.from({length: 64}, (_, at) => at).filter(seen));
  return once(after, reply, () => {
    const targets = aimsOf(after, reply.to).filter(at => !known.has(at)).slice(0, 3).map(at => named(after, at, 'your'));
    return targets.length ? `${who} can go to ${to} and attack ${listed(targets)}${targets.length > 1 ? ' at once' : ''}.` : null;
  });
};
