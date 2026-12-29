// The Map button, and the panel it opens, as the page keeps them.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {MapButton, type MapView} from '../public/map-button.ts';
import {Explorer} from '../public/space/map/explorer.ts';
import {page, settled} from './page-stub.ts';
import {store} from './jigsaw-page.ts';

const YARD = {place: 'yard', position: [0, -3], yaw: 0, pitch: 0};
const setUp = () => {
  const it = page(), told: string[] = [], explorer = new Explorer({storage: store()}); explorer.note(YARD);
  const view: {-readonly [K in keyof MapView]: MapView[K]} = {explorer, state: YARD, atLarge: true, tellExplorer(tell) { if (view.explorer) tell(view.explorer); }};
  let painter: MapView = view;
  it.$('walk-help-button').hidden = false;
  const map = new MapButton({root: it.root, view: () => painter, toast: text => told.push(text), open: id => it.$(id.slice(1)).showModal()});
  return {...it, map, view, told, swap: (to: MapView) => { painter = to; }, button: it.$('map-button'), dialog: it.$('map-dialog')};
};
const quietWarnings = (t: TestContext) => { const warnings: unknown[][] = []; t.mock.method(console, 'warn', (...args: unknown[]) => warnings.push(args)); return warnings; };

test('the button is there whenever the visitor is at large with a map', () => {
  const {map, view, button, swap} = setUp();
  assert.equal(button.hidden, true, 'before anything has been drawn');
  map.sync(); assert.equal(button.hidden, false);
  view.atLarge = false; map.sync(); assert.equal(button.hidden, true);
  view.atLarge = true; map.sync(); assert.equal(button.hidden, false);
  view.explorer = null; map.sync(); assert.equal(button.hidden, true);
  swap({}); assert.doesNotThrow(() => map.sync(), 'the painting has none of it');
});

test('its focus goes to Walking help, or to the name of the page over the painting', () => {
  const {map, view, button, document, $} = setUp(); map.sync();
  button.focus(); assert.equal(document.activeElement.id, 'map-button');
  view.atLarge = false; map.sync(); assert.equal(document.activeElement.id, 'walk-help-button');
  view.atLarge = true; map.sync(); button.focus(); $('walk-help-button').hidden = true; view.atLarge = false; map.sync();
  assert.equal(document.activeElement.id, 'about-button');
});

test('pressing it opens the visitor’s own page, and it closes by itself in a doorway', async () => {
  const {map, view, button, dialog, document, $} = setUp(); map.sync();
  button.focus(); button.press(); await settled();
  assert.equal(dialog.open, true); assert.match($('map-words').textContent, /You are in the yard\.$/); assert.equal(document.activeElement.id, 'map-tab-yard');
  view.atLarge = false; map.sync(); await settled();
  assert.equal(dialog.open, false); assert.equal(document.activeElement.id, 'walk-help-button');
});

test('one that won’t draw says so, closes, and can be tried again', async t => {
  const warnings = quietWarnings(t), {map, view, button, dialog, told} = setUp(); map.sync();
  const {explorer} = view; view.explorer = Object.create(Explorer.prototype); button.press(); await settled();
  assert.deepEqual(told, ['The map won\'t open just now.']); assert.equal(dialog.open, false); assert.equal(warnings.length, 1);
  view.explorer = explorer; button.press({at: 2000}); await settled(); assert.equal(dialog.open, true);
});
