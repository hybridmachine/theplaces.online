// A part of the page that is loaded late: asked for again when its file didn't come, and never when the part itself is broken.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {part} from '../public/page-part.ts';

const settled = () => new Promise(resolve => { setImmediate(resolve); });
function setUp(t: TestContext, {lost = 0, broken = false} = {}) {
  const seen = {asked: 0, made: 0, synced: 0, warned: 0}; let now = 0, wanted = true;
  t.mock.method(console, 'warn', () => { seen.warned++; });
  const sync = part(() => wanted, () => ++seen.asked <= lost ? Promise.reject(new Error('offline')) : Promise.resolve('module'), module => {
    assert.equal(module, 'module'); seen.made++;
    if (broken) throw new Error('a broken part');
    return {sync() { seen.synced++; }};
  }, () => now);
  return {seen, want(it: boolean) { wanted = it; }, async frames(seconds: number) { for (let i = 0; i < seconds * 4; i++) { now += 250; sync(); await settled(); } }};
}

test('it is loaded once it is wanted, and then told of every frame', async t => {
  const {seen, want, frames} = setUp(t);
  want(false); await frames(1); assert.equal(seen.asked, 0);
  want(true); await frames(1); assert.deepEqual(seen, {asked: 1, made: 1, synced: 3, warned: 0});
});

test('a file that doesn’t come is asked for again after 2, 4, 8 and 16 s, and then no more', async t => {
  const {seen, frames} = setUp(t, {lost: 9}), asked: number[] = [];
  for (const seconds of [1, 2, 4, 8, 16, 60]) { await frames(seconds); asked.push(seen.asked); }
  assert.deepEqual(asked, [1, 2, 3, 4, 5, 5]); assert.deepEqual([seen.made, seen.warned], [0, 5]);
});

test('one request that failed costs only the wait', async t => {
  const {seen, frames} = setUp(t, {lost: 1});
  await frames(4); assert.deepEqual([seen.asked, seen.made, seen.warned], [2, 1, 1]); assert.ok(seen.synced);
});

test('a part that throws as it is made is not made again', async t => {
  const {seen, frames} = setUp(t, {broken: true});
  await frames(60); assert.deepEqual(seen, {asked: 1, made: 1, synced: 0, warned: 1});
});
