import test from 'node:test';
import assert from 'node:assert/strict';
import {HeldKeys} from '../public/held-keys.ts';

const down = (code: string, more: object = {}) => ({type: 'keydown', code, key: code, repeat: false, ...more}), up = (code: string) => ({...down(code), type: 'keyup'});
test('a key pressed while the box was there asks for nothing once it has gone, whatever else is pressed meanwhile', () => {
  const held = new HeldKeys(); assert.equal(held.mine(down('Escape'), true), false); assert.equal(held.mine(down('Escape', {repeat: true}), true), false, 'the box may still want it');
  // Escape gave up the opening, and is still down. Another key is tapped: before, that alone let the held Escape leave the ship.
  assert.equal(held.mine(down('KeyW'), false), false); assert.equal(held.mine(up('KeyW'), false), false); assert.equal(held.mine(down('Escape', {repeat: true}), false), true); assert.equal(held.mine(down('KeyW', {repeat: true}), false), false);
  held.mine(up('Escape'), false); assert.equal(held.mine(down('Escape'), false), false, 'pressed afresh it is anybody\'s'); assert.equal(held.mine(down('Escape', {repeat: true}), false), false);
});

test('several keys are each remembered, and Shift doesn\'t hide one', () => {
  const held = new HeldKeys(); held.mine(down('KeyW'), true); held.mine(down('Enter'), true); held.mine(up('KeyW'), false); assert.equal(held.mine(down('KeyW', {key: 'W', repeat: true}), false), false); assert.equal(held.mine(down('Enter', {repeat: true}), false), true);
  // A key without a place on the keyboard is known by its name. One whose release was never heard is forgotten when it is pressed again.
  held.mine(down('', {key: 'Escape'}), true); assert.equal(held.mine(down('', {key: 'Escape', repeat: true}), false), true); held.mine(down('', {key: 'Escape'}), false); assert.equal(held.mine(down('', {key: 'Escape', repeat: true}), false), false);
});
