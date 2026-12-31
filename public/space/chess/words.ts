// The chess world in words, for whoever can't see it: how the game stands, and then what is really drawn round it. It is there to be read when it is
// asked for. Each move is read out by the board itself, so nothing here is, and nothing in it changes with every second.
import {DARK, LIGHT, nameOf} from '../../../shared/chess/board.ts';
import {PIECE_NAMES, describeEnding} from '../../../shared/chess/notation.ts';
import {LAST_MINUTE, inPassing, nameOfOpponent, type ChessPlay} from './play.ts';

/** What can be seen just now. Anything that failed, or that is out of the picture, isn't. */
export interface Seen {
  readonly glasses: boolean;
  /** Whether a king who has lowered his anchor has it down by now. */
  readonly anchors: boolean;
  readonly swallow: boolean; readonly lanterns: boolean; readonly rain: boolean; readonly stars: boolean; readonly moon: boolean;
}
export type Told = Pick<ChessPlay, 'phase' | 'kept' | 'board' | 'told' | 'running' | 'promoting' | 'trying' | 'saying' | 'review' | 'waiting'>;

export function chessWords(play: Told, seen: Seen): string {
  const {phase, kept, board, told, saying} = play, rival = kept ? inPassing(nameOfOpponent(kept.opponent)) : '', Rival = rival.slice(0, 1).toUpperCase() + rival.slice(1), said: string[] = [];
  const last = (which = 'last move') => { const move = told.at(-1); if (move) said.push(`The ${which} was ${told.length % 2 ? 'yours' : `${rival}'s`}: ${move.words}.`); };
  if (phase === 'setup' || !kept) {
    said.push('The captain\'s chess set is opened out on a small sea.');
    if (play.waiting) { said.push(`A game against ${rival} waits to be carried on.`); last(); } else said.push('No game has begun.');
  } else if (phase === 'review') {
    const {looking, points} = play.review ?? {looking: true, points: []};
    said.push(looking ? `A game against ${rival} has ended. The swallow is looking the game over.` : `Looking back at a game against ${rival} that has ended${points.length > 1 && saying ? `: ${saying.label}` : ''}.`);
    if (!looking) said.push(points.length ? 'The board shows how it stood before that move was made.' : 'The board shows how it ended.', ...saying ? [`The swallow says: ${saying.title}`] : []);
    last(points.length ? 'move before it' : undefined);
  } else if (kept.game.ending) {
    const {winner} = kept.game.ending; said.push(`The game against ${rival} is over. ${describeEnding(kept.game)}`);
    if (seen.anchors) said.push(winner === null ? 'Both kings have lowered their anchors.' : `The ${winner === LIGHT ? 'dark' : 'light'} king has lowered his anchor.`);
    last();
  } else {
    const {trying} = play, piece = trying && board.at(trying.from), move = trying && piece ? `${PIECE_NAMES[piece.kind]} from ${nameOf(trying.from)} to ${nameOf(trying.to)}` : '', check = board.inCheck();
    said.push(`You play light against ${rival}.`);
    if (phase === 'promoting') said.push('Your pawn has reached the far side, and you are to say what it becomes.');
    else if (phase === 'checking') said.push(`The swallow is looking over your move, ${move}.`);
    else if (phase === 'warned') said.push(`Your move, ${warned(play)}, waits while the swallow has a word to say about it.`);
    else said.push(board.turn === DARK ? `${Rival} is to move${check ? ', and the dark king is in check' : ''}.` : `It is your move${check ? ', and your king is in check' : ''}.`);
    last();
  }
  if (kept?.left && phase !== 'setup') said.push(...clocks(play, kept.left, seen.glasses));
  if (seen.swallow) said.push(saying && saying.at !== null ? `The swallow hovers by ${nameOf(saying.at)}.` : 'The swallow sits on the rim of the box.');
  if (seen.lanterns) said.push('Lanterns burn along the rim.');
  if (seen.rain) said.push('Rain makes rings on the water.');
  if (seen.stars) said.push('Stars are out over the sea.');
  if (seen.moon) said.push('The moon is up.');
  return said.join(' ');
}
/** The move that has been warned of is only known by the arrow drawn for it. */
const warned = ({board, saying}: Told) => { const move = saying?.arrow, piece = move && board.at(move.from); return move && piece ? `${PIECE_NAMES[piece.kind]} from ${nameOf(move.from)} to ${nameOf(move.to)}` : 'which isn\'t made yet'; };
/** Whose time runs, without the figures. They stand beside the board, and here they would never be still. */
const clocks = ({running, phase}: Told, left: readonly [number, number], glasses: boolean): string[] => {
  const said = glasses ? `A sandglass stands beyond the box for each side, and the sand is ${running === null ? 'still' : `falling in ${running === LIGHT ? 'yours' : 'dark\'s'}`}.`
    : phase === 'over' || phase === 'review' ? 'The game was timed.' : `The game is timed, and ${running === null ? 'neither clock' : running === LIGHT ? 'your clock' : 'dark\'s clock'} is running.`;
  return phase === 'over' || phase === 'review' ? [said] : [said, ...left[LIGHT] <= LAST_MINUTE ? ['You have less than a minute left.'] : [], ...left[DARK] <= LAST_MINUTE ? ['Dark has less than a minute left.'] : []];
};
