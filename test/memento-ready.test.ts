// A file of its own, since a model once shaped stays shaped for as long as the page is open.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {MEMENTOS_KEY, MementoVisit} from '../public/space/mementos/visit.ts';
import {MEMENTO_IDS, type MementoId} from '../shared/mementos.ts';
import {isRecord} from '../shared/guards.ts';
import {store} from './jigsaw-page.ts';

// models.ts keeps each model by its object's id, and tells nobody. This notes each it keeps: the model, by the id.
const keeping = (t: TestContext) => {
  const kept: Partial<Record<MementoId, object>> = {}, {set} = Map.prototype;
  t.mock.method(Map.prototype, 'set', function (this: Map<unknown, unknown>, key: unknown, value: unknown) { const id = MEMENTO_IDS.find(id => id === key); if (id && isRecord(value) && 'shade' in value && 'body' in value) kept[id] = value; return set.call(this, key, value); });
  return kept;
};

test('what is carried is shaped beforehand, one in a frame that has time, so that setting it down takes none', t => {
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['bell', 'rope'], where: {bell: 'bag', rope: 'bag'}}));
  const kept = keeping(t), shaped = () => Object.keys(kept).sort(), OPEN = {place: 'yard', position: [6, 3], yaw: 0, pitch: 0}; let busy = true;
  const visit = new MementoVisit({three: THREE, storage, travel: {canGo: () => true, go: () => true, cancel() {}}, tend: () => busy});
  visit.look(null); assert.deepEqual(shaped(), []); busy = false;
  visit.look(null); assert.equal(shaped().length, 1); visit.look(null); visit.look(null); assert.deepEqual(shaped(), ['bell', 'rope'], 'and nothing that is not carried');
  const {bell} = kept; assert.ok(bell); let put = 0; visit.shelf('yard', {add: () => { put++; return () => {}; }}); visit.look(OPEN); const before = put;
  assert.ok(visit.setDown('bell', OPEN)); assert.equal(put, before + 1); assert.equal(kept.bell, bell, 'it is not made anew');
});

test('one that can’t be shaped is tried once, and leaves the rest alone', () => {
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['stone', 'boat'], where: {stone: 'bag', boat: 'bag'}}));
  const visit = new MementoVisit({three: THREE, storage, travel: {canGo: () => true, go: () => true, cancel() {}}}), tried: string[] = [];
  visit.shape = id => { tried.push(id); throw new Error('a broken model'); };
  assert.doesNotThrow(() => { for (let i = 0; i < 5; i++) visit.look(null); }); assert.deepEqual(tried.sort(), ['boat', 'stone']); assert.equal(visit.absent, false);
});
