// Which presses count. Someone who has a screen reader or their voice press a button sends a click and nothing before it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {PressGuard} from '../public/press-guard.ts';
import {page} from './page-stub.ts';

const setUp = () => {
  const it = page(), go = it.$('offer-go'), take = it.$('offer-take'), world = it.$('world'), pressed: string[] = [], guard = new PressGuard(it.root, () => it.document.time);
  go.hidden = take.hidden = false; go.textContent = 'Go'; take.textContent = 'Pick up'; guard.watch(it.root.querySelector('#offer'), 'both');
  for (const button of [go, take]) button.addEventListener('click', () => pressed.push(button.id));
  const pass = (ms: number) => { it.document.time += ms; }; pass(1000);
  return {...it, go, take, world, pressed, pass};
};
type Page = ReturnType<typeof setUp>;

/** What may have gone before, a while ago, that led to no press. */
const BEFORE: Record<string, (it: Page) => void> = {
  'Space on the view': it => it.world.key(' '),
  'Enter on the view': it => it.world.key('Enter'),
  'Enter on a heading': it => it.$('bag-heading').key('Enter'),
  'Space on another button, that the page stopped': it => { it.go.fire('keydown', {key: ' '}); it.go.fire('keyup', {key: ' '}); },
  'Space held as the window goes': it => { it.go.fire('keydown', {key: ' '}); },
  'Enter held as focus goes': it => { it.go.fire('keydown', {key: 'Enter'}); },
  'a drag over the view': it => { it.world.fire('pointerdown'); it.world.fire('pointerup', {x: 900}); },
  'a drag from a button to the view': it => { it.go.fire('pointerdown'); it.world.fire('pointerup'); },
  'a touch the browser took for a scroll': it => { it.go.fire('pointerdown'); it.go.fire('pointercancel'); },
  'a touch lifted off the page': it => { it.go.fire('pointerdown'); },
};
for (const [name, before] of Object.entries(BEFORE)) test(`a press by a screen reader or by voice counts after ${name}`, () => {
  // Some send a click that counts itself as the first of a pointer's.
  for (const detail of [0, 1]) { const it = setUp(); before(it); it.pass(401); it.take.click({detail}); assert.deepEqual(it.pressed, ['offer-take'], `detail ${detail}`); }
});

test('a held key or finger still presses only what it began on, as it then read', () => {
  const it = setUp(); it.go.fire('keydown', {key: ' '}); it.pass(3000); it.go.textContent = 'Cancel'; it.go.fire('keyup', {key: ' '}); it.go.click(); assert.deepEqual(it.pressed, [], 'Space');
  it.pass(1000); it.go.fire('pointerdown'); it.pass(3000); it.go.textContent = 'Go'; it.go.fire('pointerup'); it.go.click({detail: 1}); assert.deepEqual(it.pressed, [], 'a finger');
  it.pass(1000); it.go.fire('pointerdown'); it.pass(3000); it.take.fire('pointerup'); it.take.click({detail: 1}); assert.deepEqual(it.pressed, [], 'from one button to the next');
  it.pass(1000); it.go.key(' '); it.pass(1000); it.go.key('Enter'); it.pass(1000); it.go.press(); assert.deepEqual(it.pressed, ['offer-go', 'offer-go', 'offer-go']);
});

test('another finger’s end is not this one’s', () => {
  const it = setUp(); it.go.fire('pointerdown', {pointer: 1}); it.world.fire('pointercancel', {pointer: 2}); it.pass(500); it.take.fire('pointerup', {pointer: 1}); it.take.click({detail: 1}); assert.deepEqual(it.pressed, []);
});
