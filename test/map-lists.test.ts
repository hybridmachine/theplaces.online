// What lies about and what is carried, on the map and in the lists under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BagPage} from '../public/bag-page.ts';
import {MapButton} from '../public/map-button.ts';
import {Explorer, EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {untouched, type Where} from '../shared/mementos.ts';
import {store} from './jigsaw-page.ts';
import {settled} from './page-stub.ts';
import {OPEN, visitor} from './bag-stub.ts';

const spot = (place: string, position: number[], rest = {}) => ({place, position, yaw: 0, ...rest});
const ON_CROWN = spot('treehouse', [-12.5, -2], {surface: '28'}), AT_TABLE = spot('cabin', [10, 8], {floor: 0});
/** Someone with things already found, and rooms already seen. */
const withMap = async ({where = {}, found = Object.keys(where), areas = ['yard'], objects = true}: {where?: Record<string, Where | object>; found?: string[]; areas?: string[]; objects?: boolean} = {}) => {
  const storage = store({[MEMENTOS_KEY]: JSON.stringify({version: 1, found, where: Object.fromEntries(Object.entries(where).filter(([, at]) => at !== 'home'))}), [EXPLORED_KEY]: JSON.stringify({version: 1, reset: 0, areas})});
  const it = visitor({storage, state: OPEN}), explorer = new Explorer({storage}); explorer.note(OPEN); it.start(BagPage);
  const view = Object.assign(it.view, {explorer, tellExplorer(tell: (map: Explorer) => void) { tell(explorer); }}); if (!objects) view.mementos = null;
  const map = new MapButton({root: it.root, view: () => view, toast: text => it.told.push(text), open: id => it.$(id.slice(1)).showModal()});
  const press = async () => { map.sync(); it.$('map-button').press(); await settled(); };
  await press();
  const list = (id: string) => it.$(id).hidden || it.$(id).parentNode?.hidden ? null : it.$(id).children.map(n => n.textContent);
  return {...it, view, map, explorer, press, dialogText: () => it.$('map-dialog').querySelectorAll('h3, li, button, p').filter(n => n.reachable || n.closest('#map-sheet')).map(n => n.textContent).join(' '), bagList: () => list('map-bag'), leftList: () => list('map-left'), marks: () => it.$('map-picture').querySelectorAll('[data-kind=left]').map(n => n.getAttribute('data-id')),
    ringed: () => it.$('map-picture').querySelectorAll('[data-ringed]').map(n => n.getAttribute('data-id')), dots: () => it.$('map-tabs').querySelectorAll('.map-gold').map(n => n.closest('[role=tab]')?.id)};
};

test('the lists say what is carried and what was left where', async () => {
  const it = await withMap({where: {stone: ON_CROWN, brush: 'bag', bell: AT_TABLE, seeds: spot('yard', [5, 2])}, areas: ['yard', 'oak:28', 'cabin:dining']});
  assert.deepEqual(it.bagList(), ['Paintbrush. Goes to the painting\'s view.']);
  assert.deepEqual(it.leftList(), ['Lake stone, up at the Crown. Goes to the water\'s edge.', 'Handbell, in the dining room. Goes to the Great Fork.', 'Seed packet, in the yard. Goes to the kitchen garden.']);
  assert.deepEqual(it.marks(), ['seeds']); assert.deepEqual(it.dots(), ['map-tab-yard', 'map-tab-cottage-down', 'map-tab-oak-crown']);
  assert.match(it.$('map-words').textContent, /Left here: seed packet\./);
  assert.match(it.$('map-tab-oak-crown').textContent, /something left here/);
});

test('there is no list with nothing in it, and nothing is said of what has not been found', async () => {
  const none = await withMap(); assert.equal(none.bagList(), null); assert.equal(none.leftList(), null); assert.deepEqual(none.marks(), []); assert.doesNotMatch(none.dialogText(), /bag|left things|found/i);
  const off = await withMap({objects: false, where: {stone: 'bag'}}); assert.equal(off.bagList(), null);
  const one = await withMap({where: {stone: 'bag'}}); assert.equal(one.leftList(), null); assert.doesNotMatch(one.dialogText(), /\d/);
});

test('choosing one turns to its page and rings it, and goes nowhere', async () => {
  const it = await withMap({where: {stone: ON_CROWN, seeds: spot('yard', [5, 2])}, areas: ['yard', 'oak:28']}), lines = () => it.$('map-left').querySelectorAll('button');
  lines()[0].press(); assert.equal(it.$('map-tab-oak-crown').getAttribute('aria-selected'), 'true'); assert.deepEqual(it.ringed(), ['stone']); assert.equal(it.focus(), 'map-tab-oak-crown');
  assert.deepEqual(it.asked, []); assert.deepEqual(it.view.state, OPEN); assert.equal(it.$('map-dialog').open, true);
  lines()[1].press(); assert.deepEqual(it.ringed(), ['seeds']); it.$('map-tab-yard').press(); assert.deepEqual(it.ringed(), [], 'turning a page by hand puts the ring away');
});

test('a place not explored is neither named nor drawn', async () => {
  const it = await withMap({where: {stone: ON_CROWN, bell: spot('treehouse', [9.5, -2], {surface: '05'})}, areas: ['yard', 'oak:02']});
  assert.deepEqual(it.leftList(), ['Lake stone. Goes to the water\'s edge.', 'Handbell. Goes to the Great Fork.']); assert.equal(it.$('map-left').querySelectorAll('button').length, 0, 'there is no page to turn to');
  it.$('map-tab-oak-lower').press(); assert.deepEqual(it.marks(), []); assert.deepEqual(it.dots(), []); assert.doesNotMatch(it.dialogText(), /Crown|passage|Workshop/i);
});

test('one that was put back is drawn at home, and not among what was left', async () => {
  const it = await withMap({found: ['stone'], where: {}}); assert.deepEqual(it.marks(), ['stone']); assert.equal(it.leftList(), null); assert.deepEqual(it.dots(), []);
  assert.match(it.$('map-words').textContent, /Back in place: lake stone\./); assert.doesNotMatch(it.$('map-words').textContent, /Left here/);
});

test('it follows a change made while it is open', async () => {
  const it = await withMap({where: {stone: 'bag'}}); assert.equal(it.bagList()?.length, 1);
  it.visit.look(OPEN); assert.ok(it.visit.setDown('stone', OPEN)); it.map.sync(); assert.equal(it.bagList(), null); assert.equal(it.leftList()?.length, 1); assert.deepEqual(it.marks(), ['stone']);
  it.view.mementos = null; it.map.sync(); assert.equal(it.leftList(), null); assert.deepEqual(it.marks(), []);
});

const restart = (it: Awaited<ReturnType<typeof withMap>>) => { it.$('map-restart').press(); const asked = it.$('map-question').textContent; it.$('map-clear').press(); return asked; };
test('Start the map again puts everything back, and says so', async () => {
  const it = await withMap({where: {stone: ON_CROWN, brush: 'bag'}, areas: ['yard', 'oak:28', 'cabin:dining']});
  assert.equal(restart(it), 'Clear your map and put everything back where you found it?');
  assert.equal(it.visit.everFound, false); assert.deepEqual([...it.explorer.explored.areas], ['yard']); assert.equal(it.bagList(), null); assert.equal(it.leftList(), null);
  assert.equal(it.$('map-said').textContent, 'Your map is clear, and everything is back where you found it.'); assert.equal(it.focus(), 'map-restart');
  it.$('map-dialog').close(); it.frame(500); assert.deepEqual(it.shown(), [], 'and there is no bag until the next find');
});
test('until something is found, it says nothing of things to put back, before or after', async () => {
  const it = await withMap({areas: ['yard', 'oak:28']}), record = it.storage.getItem(MEMENTOS_KEY); assert.ok(!it.visit.absent);
  assert.equal(restart(it), 'Clear your map?'); assert.equal(it.$('map-said').textContent, 'Your map is clear.'); assert.deepEqual([...it.explorer.explored.areas], ['yard']);
  assert.equal(it.$('map-question').textContent, 'Clear your map?'); assert.deepEqual(it.visit.belongings, untouched); assert.ok(record);
  const full = await withMap(); full.storage.setItem = () => { throw new Error('full'); }; restart(full);
  assert.equal(full.$('map-said').textContent, 'Your map is clear. This browser isn\'t keeping that. It lasts for this visit.');
});
test('one found and put back at home is enough for the longer question, and clearing makes it the short one again', async () => {
  const it = await withMap({found: ['stone'], where: {}});
  assert.equal(restart(it), 'Clear your map and put everything back where you found it?'); assert.equal(it.$('map-said').textContent, 'Your map is clear, and everything is back where you found it.');
  assert.equal(restart(it), 'Clear your map?'); assert.equal(it.$('map-said').textContent, 'Your map is clear.');
});
test('without the objects it clears the map alone', async () => {
  const it = await withMap({where: {stone: ON_CROWN}, areas: ['yard', 'oak:28'], objects: false}), record = it.storage.getItem(MEMENTOS_KEY);
  assert.equal(restart(it), 'Clear your map?'); assert.equal(it.storage.getItem(MEMENTOS_KEY), record); assert.deepEqual([...it.explorer.explored.areas], ['yard']); assert.equal(it.$('map-said').textContent, 'Your map is clear.');
});
test('the question changes with what it would do', async () => {
  const it = await withMap({where: {stone: 'bag'}}); it.$('map-restart').press(); assert.match(it.$('map-question').textContent, /everything back/);
  it.view.mementos = null; it.map.sync(); assert.equal(it.$('map-question').textContent, 'Clear your map?');
  // The first find, in another tab, while the question is there.
  const other = await withMap(); other.$('map-restart').press(); assert.equal(other.$('map-question').textContent, 'Clear your map?');
  other.storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['stone'], where: {stone: 'bag'}})); other.visit.storageChanged(MEMENTOS_KEY); other.map.sync(); assert.match(other.$('map-question').textContent, /everything back/);
});

test('it doesn’t come up over a panel opened meanwhile', async () => {
  const it = await withMap(); it.$('map-dialog').close(); await settled();
  it.map.sync(); it.$('map-button').press(); it.$('map-dialog').close(); await settled(); it.$('notes-dialog').showModal();
  it.$('map-button').click(); await settled(); assert.equal(it.$('map-dialog').open, false); assert.equal(it.$('notes-dialog').open, true);
});

test('a visit that throws takes its lists with it, and the map stays', async t => {
  t.mock.method(console, 'warn', () => {}); const it = await withMap({where: {stone: 'bag'}});
  it.visit.found = () => { throw new Error('broken'); };
  it.map.sync(); assert.equal(it.view.mementos, null); assert.equal(it.$('map-dialog').open, true); assert.equal(it.bagList(), null); assert.deepEqual(it.told, []);
});

test('it says that things are back only if they are', async t => {
  t.mock.method(console, 'warn', () => {}); const it = await withMap({where: {stone: 'bag'}});
  it.visit.restart = () => { throw new Error('broken'); }; restart(it); assert.equal(it.$('map-said').textContent, 'Your map is clear.');
});

test('it doesn’t say that it will last when the browser won’t keep it', async () => {
  const it = await withMap({where: {stone: 'bag'}}); it.storage.setItem = () => { throw new Error('full'); };
  restart(it); assert.equal(it.visit.everFound, false); assert.match(it.storage.getItem(MEMENTOS_KEY) ?? '', /"stone":"bag"/, 'the record has it still');
  assert.equal(it.$('map-said').textContent, 'Your map is clear, and everything is back where you found it. This browser isn\'t keeping that. It lasts for this visit.');
  const alone = await withMap({objects: false}); alone.storage.setItem = () => { throw new Error('full'); }; restart(alone);
  assert.equal(alone.$('map-said').textContent, 'Your map is clear. This browser isn\'t keeping that. It lasts for this visit.');
});
