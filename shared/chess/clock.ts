import {LIGHT, DARK} from './board.ts';
import type {Side} from './board.ts';

/** Time left for light and dark in milliseconds, the side being charged, and when it was last charged. */
export interface Clock {readonly left: readonly [number, number]; readonly side: Side | null; readonly at: number}
/** The time controls on offer, in minutes a side. 0 is untimed. */
export const MINUTES = [0, 10, 15, 30] as const;
/** The most one tick charges, so that a sleeping device costs nobody their game. */
export const MAX_GAP = 1000;

/** A stopped clock; `now` is any steadily rising count of milliseconds. Untimed sides have `Infinity` left. */
export const startClock = (minutes: number, now: number): Clock => {
  const each = minutes ? minutes * 60000 : Infinity;
  return {left: [each, each], side: null, at: now};
};

const adjusted = (left: Clock['left'], side: Side, change: number): Clock['left'] => {
  const time = Math.max(0, left[side] + change);
  return side === LIGHT ? [time, left[DARK]] : [left[LIGHT], time];
};

/** Charges the running side for the time since the last charge, at most `MAX_GAP`. A moment before that one charges nothing, then or later. */
export const tick = ({left, side, at}: Clock, now: number): Clock => {
  const gap = Math.min(Math.max(now - at, 0), MAX_GAP);
  return {left: side === null ? left : adjusted(left, side, -gap), side, at: Math.max(at, now)};
};

/** Charges up to `now`, then runs `side`'s clock, or neither for null. */
export const run = (clock: Clock, side: Side | null, now: number): Clock => ({...tick(clock, now), side});

/** Hands `ms` back to `side`. */
export const give = (clock: Clock, side: Side, ms: number): Clock => ({...clock, left: adjusted(clock.left, side, ms)});

/** Minutes and seconds, rounded up, so that `0:00` means out of time. */
export const clockText = (ms: number): string => {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
