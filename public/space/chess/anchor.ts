// When the kings lower their anchors: whoever has lost does, and in a draw both.
import {DARK, LIGHT} from '../../../shared/chess/board.ts';
import type {ChessPlay} from './play.ts';

// In ms, for one to go down.
const LOWER = 950;
const UP = [0, 0] as const;
/**
 * Says how far each king has lowered his, from 0 to 1, when asked once a frame. One whose game ends before the player's eyes takes a moment over
 * it, once the last piece has come to rest at `rests`. It is down from the start in a finished game that is opened again, and up at once when the
 * end is taken back or a moment before it is looked back at.
 */
export function mooring() {
  let seed: number | undefined, over = false, since = -Infinity;
  return ({kept, moves}: Pick<ChessPlay, 'kept' | 'moves'>, now: number, {reduced, rests}: {reduced: boolean; rests: number}): readonly [number, number] => {
    const ending = kept?.game.ending ?? null;
    if (kept?.seed !== seed) { seed = kept?.seed; since = -Infinity; } else if (ending && !over) since = Math.max(now, rests);
    over = ending !== null; if (!kept || !ending || moves.length < kept.game.moves.length) return UP;
    const down = reduced ? 1 : Math.min(1, Math.max(0, (now - since) / LOWER)), {winner} = ending;
    return [winner === LIGHT ? 0 : down, winner === DARK ? 0 : down];
  };
}
