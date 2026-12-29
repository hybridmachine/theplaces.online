// What the swallow says, whatever it was asked or is showing.
import type {Move, Square} from '../../../shared/chess/board.ts';
import type {Attack} from '../../../shared/chess/guide.ts';

/** About the board as it stands. */
export interface Saying {
  readonly label: string; readonly title: string; readonly text: string;
  /** One thing to keep in mind about the move, and what might follow one that has no reason. */
  readonly caution: string | null; readonly next: readonly string[];
  /** In a look back, what would have been better, and the move that was made from here instead. */
  readonly better: string | null; readonly made: Move | null;
  /** The piece it is about, the other squares it speaks of, and the square to look at first. */
  readonly ring: Square | null; readonly squares: Square[]; readonly at: Square | null;
  readonly arrow: Move | null; readonly attacks: readonly Attack[]; readonly step: 1 | 2 | 3 | null; readonly intro: boolean;
}
export const speech = (title: string, text: string, more: Partial<Saying> = {}): Saying =>
  ({label: 'The swallow', title, text, caution: null, next: [], better: null, made: null, ring: null, squares: [], at: null, arrow: null, attacks: [], step: null, intro: false, ...more});
