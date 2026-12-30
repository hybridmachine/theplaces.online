// When the board is heard. `ChessPlay` says what has happened as it happens, but a piece is heard when it comes down and the bell once all of them
// have. Sand is heard for as long as the last minute runs. How any of it sounds, and whether it may, is for the page (Ambience.chessCue).
import type {Side} from '../../../shared/chess/board.ts';
import {contactsOf, type Moving} from './motion.ts';
import {LAST_MINUTE, type ChessCue} from './play.ts';

/** 'move' is a piece set down on wood and 'capture' one laid in the velvet. 'still' ends the sand at once. */
export type ChessSound = 'move' | 'capture' | 'chirp' | 'bell' | 'sand' | 'still';
export type Hear = (sound: ChessSound) => void;
export interface Moment {readonly now: number; readonly moving: Moving | null; readonly left: readonly [number, number] | null; readonly running: Side | null}

// In ms: how long after the last piece the bell is, how often a few more grains are heard, and how late a sound may be before it is left out.
const REST = 150, GRAINS = 250, LATE = 500;

export function createEar() {
  const happened: {cue: ChessCue; at: number}[] = []; let due: {sound: ChessSound; at: number}[] = [], sand: number | null = null;
  return {
    /** Something has happened. It is looked into in the next frame, which knows which pieces it has set going. */
    cue(cue: ChessCue, at: number) { happened.push({cue, at}); },
    /** Once a frame, after the game and the hand have had theirs. */
    frame({now, moving, left, running}: Moment, hear: Hear) {
      for (const {cue, at} of happened.splice(0)) {
        if (cue === 'chirp') { due.push({sound: cue, at}); continue; }
        if (cue === 'bell') { due.push({sound: cue, at: moving && moving.until > at ? moving.until + REST : at}); continue; }
        // A move that is taken back sets nothing going: the pieces simply stand where they stood, and what they were still to be heard doing isn't.
        const contacts = moving && moving.until > at ? contactsOf(moving) : []; if (!contacts.length) due = [{sound: 'move', at}];
        for (const {at, soft} of contacts) due.push({sound: soft ? 'capture' : 'move', at});
      }
      const ready = due.filter(({at}) => at <= now); due = due.filter(({at}) => at > now);
      for (const {sound, at} of ready) if (now - at <= LATE) hear(sound);
      if (running === null || !left || left[running] > LAST_MINUTE) { if (sand !== null) hear('still'); sand = null; }
      else if (sand === null || now - sand >= GRAINS) { hear('sand'); sand = now; }
    }
  };
}
