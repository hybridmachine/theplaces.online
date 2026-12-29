// What the view says about itself, pinned word for word through SpaceView.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SpaceView} from '../public/space/space-view.ts';

const view = (facts: object) => Object.assign(Object.create(SpaceView.prototype), {state: {place: 'yard'}, live: [], oakInside: null,
  oakTreeArt: null, oakFailed: false, treehouse: false, interior: {}, insideFailed: false, ...facts});
const inOak = (surface: string | undefined, live: string[] = [], oakInside: object | null = null, position = [0, 0]) =>
  view({state: {place: 'treehouse', surface, position}, live, oakInside}).oakDescription;

test('the oak names the stair or room stood in', () => {
  assert.equal(inOak(undefined), '');
  assert.equal(inOak('A'), 'Inside the Old Oak, on the curved stair between the Great Fork and the Upper Gallery. ');
  assert.equal(inOak('C'), 'Inside the Old Oak, on stair C. ');
  assert.equal(inOak('02'), 'Inside the Old Oak, in the Great Fork. ');
  assert.equal(inOak('nowhere'), 'Inside the Old Oak, in the nowhere. ');
  assert.equal(inOak('02', [], {printDescription: ({surface}: {surface: string}) => `Print ${surface}. `}), 'Inside the Old Oak, in the Great Fork. Print 02. ');
  assert.equal(view({state: {place: 'yard', surface: 'landing'}}).oakDescription, 'On the Old Oak landing. ');
  assert.equal(view({state: {place: 'yard', surface: 'stair'}}).oakDescription, 'On the curved stair of the Old Oak. ');
  assert.equal(view({}).oakDescription, '');
});

test('the oak says what the first live window shows', () => {
  const after = (surface: string, live: string[], oakInside: object | null = null, position?: number[]) => inOak(surface, live, oakInside, position).replace(/^Inside the Old Oak, in the [^.]+\. /, '');
  const all = ['oak-green', 'oak-knothole', 'oak-lake', 'oak-water', 'oak-lookout', 'oak-nest', 'oak-canopy'];
  const words = ['Leaves fill the little window. ', 'The slit looks across the grass. ', 'Tall arches frame the lake beyond the table, beside the stair. ',
    'The south window looks over the lake. ', 'A window faces the cottage. ', 'A low window looks onto the nesting branch. ',
    'Tall arched windows rise beside the stair under a canopy of oak ribs. '];
  words.forEach((said, i) => assert.equal(after('02', all.slice(i)), said));
  assert.equal(after('21', ['oak-canopy']), words[6]);
  assert.equal(after('02', ['oak-lake'], {skipped: ['table']}), 'Tall arches frame the lake beside the stair. ');
  assert.equal(after('23', ['oak-canopy'], null, [-13, 9]), 'The deck opens to the sky above the yard. ');
  assert.equal(after('23', ['oak-canopy']), '', 'off the deck');
  assert.equal(after('08', ['oak-canopy']), '');
});

test('the walking hint follows the place and the pointer', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  t.after(() => previous ? Object.defineProperty(globalThis, 'matchMedia', previous) : Reflect.deleteProperty(globalThis, 'matchMedia'));
  let touch = false;
  Object.defineProperty(globalThis, 'matchMedia', {configurable: true, value: () => ({matches: touch})});
  const {walkHint} = await import('../public/space/walk-keys.ts'), keys = await walkHint();
  const floor = 'Tap the floor to walk. Drag to look around.', path = 'Tap the path to walk. Drag to look around.';
  const at = (place: string, facts: object = {}) => view({state: {place}, ...facts}).walkHint();
  const oak = ' Walk onto a stair to climb or descend. Walk forward at the entrance door to go outside.';
  const oakTouch = ' Tap a tread to climb or descend. Tap the entrance door to go outside.';
  const ship = ' Follow the blue handrail down to the great cabin. Select a nearby object or its named action. Back or Escape leaves a close view. Return to Sky Room is always available.';
  const shut = ' The Old Oak door is closed. Follow the stair back down to the garden.';

  assert.equal(await at('ship'), keys + ship);
  assert.equal(await at('treehouse'), keys + oak);
  assert.equal(await at('treehouse', {oakTreeArt: {}}), keys + ' Click a tree print or face it and press Enter to read it.' + oak);
  assert.equal(await at('yard', {oakFailed: true, treehouse: true}), keys + shut);
  assert.equal(await at('cabin', {oakFailed: true}), keys + ' Face the front door and walk forward to leave.');
  assert.equal(await at('yard', {treehouse: true}), keys + ' Walk up the curved stair behind the Old Oak. Face a door and walk forward to enter.');
  assert.equal(await at('yard', {interior: null}), keys);
  assert.equal(await at('yard', {insideFailed: true}), keys);
  assert.equal(await at('yard'), keys + ' Face the front door and walk forward to enter.');

  touch = true;
  assert.equal(await at('ship'), floor + ship);
  assert.equal(await at('treehouse'), floor + oakTouch);
  assert.equal(await at('treehouse', {oakTreeArt: {}}), floor + ' Tap a tree print to read it.' + oakTouch);
  assert.equal(await at('yard', {oakFailed: true}), path + shut);
  assert.equal(await at('yard', {treehouse: true}), path + ' Tap a tread to climb the Old Oak or a door to enter.');
  assert.equal(await at('yard', {interior: null}), path);
  assert.equal(await at('yard'), path + ' Tap the front door to enter.');
  assert.equal(await at('cabin'), floor + ' Tap the front door to leave.');
});
