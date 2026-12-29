// What is said of the things that lie about. The rest of the description is tested with what it describes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SceneDescriber, sceneText, type DescriptionOptions} from '../public/scene-description.ts';

const now = Date.UTC(2026, 11, 27), world = {world: {epoch: now - 1000}}, LIES = 'A lake stone lies here, with sparks drifting round it.';
const says = (options: DescriptionOptions) => sceneText(world, now, options);

test('the description names a nearby object only when it is drawn', () => {
  assert.ok(says({things: LIES}).description.startsWith(`${LIES} Year `)); assert.doesNotMatch(says({things: ''}).description, /lies here/); assert.equal(says({}).description, says({things: ''}).description);
  assert.ok(says({room: 'kitchen', things: LIES}).description.startsWith(`Inside the cabin, in the kitchen. ${LIES} `), 'after the room');
  assert.match(says({ship: 'On the main deck', things: LIES}).description, /^Aboard the Celestial\. On the main deck\. A lake stone lies here, with sparks drifting round it\. Drag/);
  // Nothing on the floor is seen through the telescope or from over the table.
  for (const away of [{scope: 'open'}, {puzzle: {atTable: true}}]) assert.doesNotMatch(says({...away, things: LIES}).description, /lies here/);
  assert.doesNotMatch(says({things: LIES}).announcement, /lies here/);
});

test('it is told with the frame that draws it, without being announced', () => {
  const told: string[] = [], announced: string[] = [], scene = new SceneDescriber({describe: text => told.push(text), announce: text => announced.push(text)});
  scene.update(world, now, {}); assert.equal(scene.rendered(world, now, {}), false);
  assert.equal(scene.rendered(world, now, {things: LIES}), true); assert.match(told.at(-1) ?? '', /lies here/); assert.equal(scene.rendered(world, now, {things: LIES}), false);
  assert.equal(scene.rendered(world, now, {}), true); assert.doesNotMatch(told.at(-1) ?? '', /lies here/); assert.equal(announced.length, 1);
});
