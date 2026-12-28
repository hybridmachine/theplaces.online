// A file of its own, since a model once shaped stays shaped for as long as the page is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {isShaped} from '../public/space/mementos/models.ts';
import {MEMENTOS_KEY, MementoVisit} from '../public/space/mementos/visit.ts';
import {MEMENTO_IDS} from '../shared/mementos.ts';
import {store} from './jigsaw-page.ts';

test('what is carried is shaped beforehand, one in a frame that has time, so that setting it down takes none', () => {
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['bell', 'rope'], where: {bell: 'bag', rope: 'bag'}}));
  let busy = true; const shaped = () => MEMENTO_IDS.filter(isShaped);
  const visit = new MementoVisit({three: THREE, storage, atlas: new THREE.Texture(), travel: {canGo: () => true, go: () => true, cancel() {}}, tend: () => busy});
  visit.look(null); assert.deepEqual(shaped(), []); busy = false;
  visit.look(null); assert.equal(shaped().length, 1); visit.look(null); visit.look(null); assert.deepEqual(shaped().sort(), ['bell', 'rope'], 'and nothing that is not carried');
});

test('one that can’t be shaped is tried once, and leaves the rest alone', () => {
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['stone', 'boat'], where: {stone: 'bag', boat: 'bag'}}));
  const visit = new MementoVisit({three: THREE, storage, atlas: new THREE.Texture(), travel: {canGo: () => true, go: () => true, cancel() {}}}), tried: string[] = [];
  visit.shape = id => { tried.push(id); throw new Error('a broken model'); };
  assert.doesNotThrow(() => { for (let i = 0; i < 5; i++) visit.look(null); }); assert.deepEqual(tried.sort(), ['boat', 'stone']); assert.equal(visit.absent, false);
});
