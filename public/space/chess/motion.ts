// How the pieces get from one position to the next. Pure: given the same moment it always says the same, so nothing has to be kept in step.
import {KING, KNIGHT, type Board, type Kind, type Move, type Side, type Square} from '../../../shared/chess/board.ts';
import {taken} from '../../../shared/chess/game.ts';
import {centreOf, slotOf} from './camera.ts';
import type {PieceAt} from './pieces.ts';

export type Point = readonly [number, number, number];
/** A piece with a number that stays its own while it stands or moves: its square's, or after those its slot's. */
export interface Placed extends PieceAt {id: number}
/** Where a hand let go of a piece. */
export interface Held {readonly at: Point; readonly lift: number}

export interface Track {readonly square: Square; readonly from: Point; readonly lift: number; readonly hop: number; readonly ms: number; readonly was: Kind | null}
/** Pieces on their way. Nothing else may be moved before `until`. */
export interface Moving {
  readonly until: number; readonly since: number; readonly reduced: boolean;
  readonly tracks: readonly Track[]; readonly taken: {readonly side: Side; readonly from: Point} | null;
}

// In ms: along the board, over other pieces, away to a slot, from a hand to the square under it, and back to where it was lifted from. A pawn
// becomes something else once it has arrived.
const GLIDE = 450, LEAP = 600, TAKE = 700, SET_DOWN = 160, RETURN = 280, BECOME = 250, FADE = 150, APART = 90;
// A taken piece goes over everything, a leaping seahorse included. A leap clears the tallest piece, and a glide only the grain of the wood.
const OVER = 2.5, HOP = 1.75, SKIM = .06;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t)), ease = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const mix = (a: Point, b: Point, k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// Taken in passing, a pawn stands beside where the other started.
const prizeAt = (before: Board, {from, to}: Move): Square => before.at(to) ? to : (from & 56) | (to & 7);
// A castling king's rook, from one square to the other.
const rookOf = ({from, to}: Move): [Square, Square] => to > from ? [from + 3, to - 1] : [from - 4, to + 1];
const castles = (before: Board, {from, to}: Move) => before.at(from)?.kind === KING && Math.abs(to - from) === 2;

/** The numbers that change with `move`, as [old, new]. `slot` is where among its side's lost pieces the one taken goes. */
export const renumbered = (before: Board, move: Move, slot: number): [number, number][] => {
  const pairs: [number, number][] = [[move.from, move.to]];
  if (castles(before, move)) pairs.push(rookOf(move));
  if (taken(before, move)) pairs.push([prizeAt(before, move), 64 + (before.turn ? 0 : 1) * 16 + slot]);
  return pairs;
};

/** Sets `move` going. `before` is the board it is made on. With `held`, the piece goes on from the hand instead of from its square. */
export const animate = (before: Board, move: Move, now: number, reduced: boolean, held?: Held): Moving => {
  const {from, to, promotion} = move, piece = before.at(from), prize = taken(before, move), tracks: Track[] = [];
  const leaps = piece?.kind === KNIGHT, ms = reduced ? FADE : held ? SET_DOWN : leaps ? LEAP : GLIDE;
  tracks.push({square: to, from: held?.at ?? centreOf(from), lift: held?.lift ?? 0, hop: held ? 0 : leaps ? HOP : SKIM, ms, was: promotion && piece ? piece.kind : null});
  if (castles(before, move)) {
    // The rook goes over the king, as it would in a hand.
    const [corner, beside] = rookOf(move); tracks.push({square: beside, from: centreOf(corner), lift: 0, hop: HOP, ms: reduced ? FADE : GLIDE, was: null});
  }
  const longest = Math.max(...tracks.map(track => track.ms));
  return {
    since: now, reduced, tracks, until: now + (reduced ? FADE : Math.max(longest + (promotion ? BECOME : 0), prize ? TAKE : 0)),
    taken: prize && piece ? {side: piece.side ? 0 : 1, from: centreOf(prizeAt(before, move))} : null
  };
};
/** When each piece that is on its way comes down, and whether that is into the velvet, one after another so that no two are heard as one. */
export const contactsOf = ({since, tracks, taken, until, reduced}: Moving): {at: number; soft: boolean}[] => {
  // What a pawn becomes is set down in its place.
  const down = tracks.flatMap(({ms, was}) => [{at: since + ms, soft: false}, ...was === null ? [] : [{at: until, soft: false}]]);
  if (taken) down.push({at: since + (reduced ? FADE : TAKE), soft: true});
  let last = -Infinity; return down.map(({at, soft}) => ({at: last = Math.max(at, last + APART), soft}));
};
/** Sends a piece that was let go where it can't stand back to `square`. */
export const settle = (square: Square, held: Held, now: number, reduced: boolean): Moving => {
  const ms = reduced ? FADE : RETURN;
  return {since: now, until: now + ms, reduced, taken: null, tracks: [{square, from: held.at, lift: held.lift, hop: 0, ms, was: null}]};
};

/** Out of sight at one place and then into sight at the other, so that it is never in both. */
const fading = (t: number) => t < .5 ? {there: false, opacity: 1 - 2 * t} : {there: true, opacity: 2 * t - 1};

const travelling = (track: Track, piece: {side: Side; kind: Kind}, since: number, reduced: boolean): PieceAt => {
  const to = centreOf(track.square), t = clamp01(since / track.ms);
  if (reduced) { const {there, opacity} = fading(t); return {side: piece.side, kind: there ? piece.kind : track.was ?? piece.kind, at: there ? to : mix(track.from, to, 0), lift: there ? 0 : track.lift, opacity}; }
  const k = ease(t), at = mix(track.from, to, k), lift = track.lift * (1 - k) + track.hop * Math.sin(Math.PI * t);
  if (track.was === null) return {...piece, at, lift, opacity: 1};
  const {there, opacity} = fading(clamp01((since - track.ms) / BECOME));
  return {side: piece.side, kind: there ? piece.kind : track.was, at, lift, opacity};
};
const carried = (side: Side, kind: Kind, from: Point, to: Point, since: number, reduced: boolean): PieceAt => {
  if (reduced) { const {there, opacity} = fading(clamp01(since / FADE)); return {side, kind, at: mix(from, to, there ? 1 : 0), lift: 0, opacity}; }
  // Straight up, across, and down into the velvet, each beginning before the last is over.
  const t = clamp01(since / TAKE);
  return {side, kind, at: mix(from, to, ease((t - .26) / .5)), lift: OVER * ease(t / .42) * (1 - ease((t - .66) / .34)), opacity: 1};
};

/** Every piece at this moment. `board` and `lost` are as they stand after the move that is under way. */
export const piecesAt = (board: Board, lost: readonly [Kind[], Kind[]], moving: Moving | null, now: number): Placed[] => {
  const pieces: Placed[] = [], going = moving && now < moving.until ? moving : null, since = going ? Math.max(0, now - going.since) : 0;
  for (let square = 0; square < 64; square++) {
    const piece = board.at(square), track = going?.tracks.find(({square: to}) => to === square); if (!piece) continue;
    pieces.push({id: square, ...going && track ? travelling(track, piece, since, going.reduced) : {...piece, at: centreOf(square), lift: 0, opacity: 1}});
  }
  for (const side of [0, 1] as const) for (const [index, kind] of lost[side].entries()) {
    const slot = slotOf(side, index), leaving = going?.taken?.side === side && index === lost[side].length - 1 ? going.taken : null;
    pieces.push({id: 64 + side * 16 + index, ...going && leaving ? carried(side, kind, leaving.from, slot, since, going.reduced) : {side, kind, at: slot, lift: 0, opacity: 1}});
  }
  return pieces;
};
