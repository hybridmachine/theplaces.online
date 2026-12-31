import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LIGHT, DARK} from '../shared/chess/board.ts';
import {MINUTES, MAX_GAP, startClock, tick, run, give, clockText} from '../shared/chess/clock.ts';
import type {Clock} from '../shared/chess/clock.ts';

const ticks = (clock: Clock, from: number, ms: number) => {
  for (let now = from + 100; now <= from + ms; now += 100) clock = tick(clock, now);
  return clock;
};

test('a clock starts stopped with both sides full', () => {
  assert.deepEqual(MINUTES, [0, 10, 15, 30]);
  const clock = startClock(10, 500);
  assert.deepEqual(clock, {left: [600000, 600000], side: null, at: 500});
  assert.deepEqual(tick(clock, 900).left, [600000, 600000]);
});

test('an untimed clock never runs out', () => {
  const clock = ticks(run(startClock(0, 0), LIGHT, 0), 0, 5000);
  assert.deepEqual(clock.left, [Infinity, Infinity]);
});

test('sleep isn\'t charged', () => {
  const clock = run(startClock(10, 0), LIGHT, 0);
  const woken = tick(clock, 8 * 60 * 60 * 1000);
  assert.deepEqual(woken.left, [600000 - MAX_GAP, 600000]);
  assert.equal(tick(woken, woken.at + 100).left[LIGHT], 600000 - MAX_GAP - 100);
});

test('a moment out of order is charged once', () => {
  const clock = tick(run(startClock(10, 0), LIGHT, 0), 500), early = tick(clock, 200);
  assert.deepEqual(early, clock); assert.equal(tick(early, 600).left[LIGHT], 600000 - 600);
});

test('the clock hands over', () => {
  const start = startClock(10, 0), light = ticks(run(start, LIGHT, 0), 0, 5000);
  assert.deepEqual(light.left, [595000, 600000]);
  const dark = ticks(run(light, DARK, 5000), 5000, 3000);
  assert.deepEqual(dark.left, [595000, 597000]);
  const stopped = run(dark, null, 8050);
  assert.deepEqual(stopped.left, [595000, 596950]); // the last 50 ms are charged on stopping
  assert.deepEqual(tick(stopped, 9000).left, stopped.left);
  assert.deepEqual(run(stopped, LIGHT, 20000).left, stopped.left);
  assert.deepEqual(start, {left: [600000, 600000], side: null, at: 0});
});

test('time can run out but not below nothing, and can be handed back', () => {
  let clock = run({left: [300, 600000], side: null, at: 0}, LIGHT, 0);
  clock = tick(clock, 1000);
  assert.equal(clock.left[LIGHT], 0);
  const handed = give(clock, LIGHT, 2000);
  assert.deepEqual(handed.left, [2000, 600000]);
  assert.equal(clock.left[LIGHT], 0);
  assert.deepEqual(give(clock, DARK, 500).left, [0, 600500]);
});

test('time reads in minutes and seconds, rounded up', () => {
  assert.equal(clockText(600000), '10:00');
  assert.equal(clockText(599000), '9:59');
  assert.equal(clockText(7001), '0:08');
  assert.equal(clockText(1), '0:01');
  assert.equal(clockText(0), '0:00');
});
