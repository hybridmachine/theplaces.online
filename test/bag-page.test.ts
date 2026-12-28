// The buttons for what is in reach, and the bag. See bag-stub.ts for the visitor.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {BagPage} from '../public/bag-page.ts';
import type {Box, Page} from '../public/space/mementos/look-down.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {required} from '../shared/guards.ts';
import {settled} from './page-stub.ts';
import {BY_STONE, OPEN, STONE, at, otherTab, roomy, visitor} from './bag-stub.ts';

const quietWarnings = (t: TestContext) => { const warnings: unknown[][] = []; t.mock.method(console, 'warn', (...args: unknown[]) => warnings.push(args)); return warnings; };
type Visitor = ReturnType<typeof visitor>;
/** With the stone taken from home and set down on the open grass, before them. */
const awayFromHome = (options = {}) => {
  const it = visitor(options); it.start(BagPage); it.take.press(); it.frame(500);
  it.view.state = OPEN; it.frame(500); assert.ok(it.visit.setDown('stone', OPEN)); it.frame(); it.frame(500); return it;
};
/** With the bag open where they stand. */
const lookIn = (it: Visitor) => { it.button.focus(); it.button.press(); it.frame(500); assert.equal(it.dialog.open, true); };

test('the offer reads as buttons', () => {
  const home = visitor(); home.start(BagPage);
  assert.deepEqual(home.shown(), ['Pick up the lake stone'], 'at home it leads nowhere');
  const it = awayFromHome();
  assert.deepEqual(it.shown(), ['Go to the water\'s edge', 'Pick up the lake stone', 'Bag']);
  const row = it.$('offer-go').parentNode; assert.deepEqual(row?.children.map(n => n.id), ['offer-go', 'offer-take'], 'Go comes first');
  it.travel.closed = true; it.frame(); assert.deepEqual(it.shown(), ['Pick up the lake stone', 'Bag'], 'a place that is off is not offered');
});

test('the bag button waits for the first find, then stays', () => {
  const it = visitor(); it.start(BagPage); assert.equal(it.button.hidden, true);
  it.take.press(); it.frame();
  assert.deepEqual(it.told, ['The lake stone is in your bag.']); assert.deepEqual(it.heard, ['take']);
  assert.deepEqual(it.shown(), ['Bag']); assert.equal(it.visit.belongings.where.stone, 'bag');
  it.view.state = OPEN; it.frame(500); it.visit.setDown('stone', OPEN); it.frame(); assert.ok(it.shown().includes('Bag'), 'with nothing in it');
  const later = visitor({storage: it.storage, state: OPEN}); later.start(BagPage); assert.ok(later.shown().includes('Bag'), 'and on the next visit');
  it.visit.restart(); it.frame(); assert.equal(it.button.hidden, true, 'until the map is started again');
});

test('more than one thing is spoken of as such', () => {
  const it = visitor(); it.start(BagPage);
  Object.defineProperty(it.visit, 'offer', {configurable: true, value: {id: 'glasses', name: 'reading glasses', goTo: null}}); it.visit.take = () => true;
  it.frame(500); it.take.press(); assert.deepEqual(it.told, ['The reading glasses are in your bag.']);
});

test('while a place is made ready, Go reads Cancel', () => {
  const it = awayFromHome(); it.go.focus();
  it.go.press(); it.frame(); assert.deepEqual(it.shown(), ['Cancel', 'Pick up the lake stone', 'Bag']);
  it.frame(500); it.go.press(); it.frame(); assert.deepEqual(it.asked, ['go', 'cancel']);
  assert.deepEqual(it.shown(), ['Go to the water\'s edge', 'Pick up the lake stone', 'Bag']); assert.equal(it.focus(), 'offer-go'); assert.deepEqual(it.told, ['The lake stone is in your bag.']); assert.equal(it.said(), '');
  // Turning away offers it no longer, and it can still be called off.
  it.frame(500); it.go.press(); it.view.state = {...OPEN, yaw: Math.PI}; it.frame(); assert.deepEqual(it.shown(), ['Cancel', 'Bag']);
  // Nor has anything to be pressed while the view fades, or while the ship opens, which has its own Cancel.
  for (const state of ['leaving', 'boarding'] as const) { it.travel.state = state; it.view.state = OPEN; it.view.atLarge = false; it.frame(); assert.deepEqual(it.shown(), []); }
});

test('one that comes to be ready at once never flashes Cancel', () => {
  const it = awayFromHome(); it.go.press(); assert.equal(it.go.textContent, 'Go to the water\'s edge');
  it.travel.state = 'leaving'; it.view.atLarge = false; it.frame(); assert.deepEqual(it.shown(), []);
});

test('a focused button that goes hands focus to Walking help', () => {
  const it = visitor(); it.start(BagPage); it.take.focus(); it.take.press(); it.frame(); assert.equal(it.focus(), 'walk-help-button', 'taken');
  const away = awayFromHome(); away.go.focus(); away.view.state = {...OPEN, yaw: Math.PI}; away.frame(); assert.equal(away.focus(), 'walk-help-button', 'walked off');
  away.button.focus(); away.view.atLarge = false; away.frame(); assert.equal(away.focus(), 'walk-help-button', 'the bag’s own');
  // The painting has no walking help.
  const it2 = awayFromHome(); it2.take.focus(); it2.$('walk-help-button').hidden = true; it2.view.mementos = null; it2.frame(); assert.equal(it2.focus(), 'about-button');
});

test('arriving is said once, and only of a journey that was made', () => {
  const it = awayFromHome(); it.go.press(); it.frame(); it.travel.state = 'leaving'; it.view.atLarge = false; it.frame();
  it.view.state = {...BY_STONE, position: [...STONE.arrive.position], yaw: STONE.arrive.yaw}; it.frame(); assert.equal(it.said(), '', 'not before the view has come back');
  it.travel.state = null; it.view.atLarge = true; it.frame(); assert.equal(it.said(), 'At the water\'s edge.');
  it.$('visit-said').textContent = ''; it.frame(); it.frame(5000); assert.equal(it.said(), '');
  // Without a fade it is all over within the frame.
  const cut = awayFromHome(); cut.go.press(); cut.travel.state = null; cut.view.state = {...BY_STONE, position: [...STONE.arrive.position]}; cut.frame(); assert.equal(cut.said(), 'At the water\'s edge.');
  // Another place may count its metres from nearly the same spot.
  const inside = awayFromHome(); inside.view.state = {...OPEN, place: 'cabin', position: [...STONE.arrive.position]}; inside.go.press(); inside.travel.state = null; inside.view.state = {...BY_STONE, position: [...STONE.arrive.position]}; inside.frame(); assert.equal(inside.said(), 'At the water\'s edge.');
  // Walking away calls it off, and says nothing.
  const off = awayFromHome(); off.go.press(); off.frame(); off.travel.state = null; off.view.state = {...OPEN, position: [6, 3.02]}; off.frame(); assert.equal(off.said(), '');
});

test('a closed way is told once, and not under a panel', () => {
  const it = awayFromHome(), CLOSED = 'The way there is closed just now.'; it.go.press(); it.frame(500); it.told.length = 0;
  lookIn(it); it.travel.state = null; it.travel.failed = true; it.frame(); assert.deepEqual(it.told, []);
  it.dialog.close(); it.frame(); it.frame(); assert.deepEqual(it.told, [CLOSED]); assert.equal(it.said(), '');
});

test('the bag says what a thing is, where it leads and what the button does', async () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500);
  lookIn(it); assert.equal(it.focus(), 'bag-heading', 'nothing that a second Enter would press');
  const [row] = it.rows(); assert.deepEqual(row.text, ['Lake stone', 'Goes to the water\'s edge.']); assert.equal(row.does, 'Set it down here'); assert.equal(row.off, false);
  assert.match(row.button.getAttribute('aria-labelledby') ?? '', /name/); assert.ok(it.$('bag-list').querySelector('svg'));
  row.button.focus(); row.button.press(); await settled(); it.frame();
  assert.equal(it.dialog.open, false); assert.deepEqual(it.heard, ['take', 'set']); assert.equal(typeof it.visit.belongings.where.stone, 'object');
  assert.equal(it.said(), 'You set the lake stone down.'); assert.equal(it.focus(), 'bag-button');
  it.frame(500); lookIn(it); assert.equal(it.rows().length, 0); assert.equal(it.$('bag-empty').hidden, false); assert.equal(it.$('bag-empty').textContent, 'Your bag is empty.');
});

test('set down is disabled with its reason', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it);
  const stand = (place: 'stair' | 'full') => { it.visit.place = () => place; it.frame(500); };
  for (const [place, why] of [['full', 'There\'s no room to set anything down here.'], ['stair', 'Find level ground first.']] as const) {
    stand(place); const [row] = it.rows(); assert.equal(row.off, true); assert.equal(row.why, why); assert.equal(row.text.at(-1), why, 'and it is there to be seen');
    row.button.press(); assert.equal(it.visit.belongings.where.stone, 'bag'); assert.equal(it.dialog.open, true);
  }
  Reflect.deleteProperty(it.visit, 'place'); it.frame(500); const [row] = it.rows(); assert.equal(row.off, false); assert.equal(row.why, ''); assert.equal(row.text.length, 2);
});

test('near its home the row says Put it back', async () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.frame(500); lookIn(it);
  const [row] = it.rows(); assert.equal(row.does, 'Put it back'); row.button.press(); await settled(); it.frame();
  assert.equal(it.visit.belongings.where.stone, 'home'); assert.equal(it.dialog.open, false); assert.equal(it.said(), 'You put the lake stone back.'); assert.equal(it.focus(), 'bag-button'); assert.deepEqual(it.heard, ['take', 'set']);
});

test('one that can’t be set down after all leaves the bag open, as it now is', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it);
  // Another tab has set it down, and this one has not heard.
  const other = otherTab(it.storage).standing(OPEN); assert.ok(other.setDown('stone', OPEN));
  it.rows()[0].button.press(); assert.equal(it.dialog.open, true); assert.equal(it.rows().length, 0); assert.equal(it.$('bag-empty').hidden, false); assert.deepEqual(it.heard, ['take']);
  assert.deepEqual(it.visit.belongings.where.stone, other.belongings.where.stone, 'and there is still only one');
});

/** What the visit is asked to show, from the open bag. */
const shownBy = (it: Visitor) => { const asked: {id: string; page: Page; shown: string[]}[] = []; it.visit.show = (id, page) => { asked.push({id, page, shown: it.shown()}); }; return asked; };

test('what is set down is shown once the bag has closed, clear of the page as it will be with its buttons up', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it); const asked = shownBy(it);
  const lay = (id: string, left: number, top: number, width: number, height: number) => { it.$(id).box = {left, top, width, height}; };
  lay('offer-go', 266, 719, 160, 44); lay('offer-take', 434, 719, 187, 44); lay('bag-button', 1011, 717, 77, 44); lay('ship-button', 5, 5, 5, 5); lay('notes-button', 1168, 36, 89, 44); lay('bag-heading', 600, 300, 100, 30);
  let open = true; const {show} = it.visit; it.visit.show = (id, page) => { open = it.dialog.open; show(id, page); };
  it.rows()[0].button.press(); assert.equal(open, false); assert.equal(asked.length, 1); const [{id, page}] = asked; assert.equal(id, 'stone'); assert.deepEqual([page.width, page.height], [1280, 800]);
  const covers = (left: number, right: number, top: number, bottom: number) => page.covered.some(b => b.left === left && b.right === right && b.top === top && b.bottom === bottom);
  assert.ok(covers(266, 426, 719, 800) && covers(434, 621, 719, 800), 'Go and Pick up, and all below them'); assert.ok(covers(1011, 1088, 717, 800), 'the tools'); assert.ok(covers(1168, 1257, 0, 80), 'the top, and all above it');
  assert.equal(page.covered.some(b => b.left === 5 || b.left === 600), false, 'nothing that isn’t there');
  assert.deepEqual(it.shown(), ['Bag'], 'they come up with the next frame, as ever'); it.frame(); assert.deepEqual(it.shown(), ['Go to the water\'s edge', 'Pick up the lake stone', 'Bag']);
});

test('by the bottle the page is measured with Step aboard and without, since that goes by where they look', () => {
  const tops = (bottleAt: [number, number, number] | null, showing: boolean) => {
    const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.view.bottleAt = bottleAt; it.frame(500); lookIn(it); const asked = shownBy(it), ship = it.$('ship-button'), scope = it.$('scope-button');
    ship.hidden = !showing; scope.hidden = false; ship.box = {left: 266, top: 600, width: 100, height: 44};
    // The telescope's button moves up into its place.
    Object.defineProperty(scope, 'box', {get: () => ({left: 266, top: ship.hidden ? 600 : 660, width: 180, height: 44})});
    it.rows()[0].button.press(); assert.equal(ship.hidden, !showing, 'it is left as it was');
    const {covered, instead} = asked[0].page, of = (list: readonly Box[]) => list.filter(b => b.left === 266).map(b => `${b.right} ${b.top}`).sort();
    return [of(covered), instead && [instead.seeing, of(instead.covered)]];
  };
  for (const showing of [true, false]) assert.deepEqual(tops([1, 2, 3], showing), [['446 600'], [[1, 2, 3], ['366 600', '446 660']]]);
  assert.deepEqual(tops(null, false), [['446 600'], null]);
});

test('what is put back is shown too, and what isn’t set down is not', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.frame(500); lookIn(it); const asked = shownBy(it);
  it.visit.setDown = () => false; it.rows()[0].button.press(); assert.equal(asked.length, 0); Reflect.deleteProperty(it.visit, 'setDown'); it.frame(500);
  it.rows()[0].button.press(); assert.deepEqual(asked.map(a => a.id), ['stone']);
});

test('a page that can’t be measured sets it down all the same', t => {
  const warnings = quietWarnings(t), it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it); const asked = shownBy(it);
  it.document.createRange = () => { throw new Error('no ranges'); }; it.rows()[0].button.press(); it.frame();
  assert.equal(asked.length, 0); assert.equal(warnings.length, 1); assert.equal(typeof it.visit.belongings.where.stone, 'object'); assert.equal(it.said(), 'You set the lake stone down.');
  assert.deepEqual(it.shown(), ['Go to the water\'s edge', 'Pick up the lake stone', 'Bag'], 'and the bag is still there');
});

// ——— Presses ———

test('an offer that changes under the pointer is not pressed', () => {
  const it = visitor(); it.start(BagPage); it.view.state = {...OPEN, position: [30, 3]}; it.frame(); it.view.state = BY_STONE; it.frame();
  it.frame(300); it.take.press(); assert.equal(it.visit.belongings.where.stone, 'home', 'too soon');
  it.take.click(); assert.equal(it.visit.belongings.where.stone, 'home', 'by key or by a screen reader too');
  it.frame(101); it.take.press(); assert.equal(it.visit.belongings.where.stone, 'bag');
});

test('a second press of Go is no press of Cancel', () => {
  for (const gap of [30, 200, 390]) {
    const it = awayFromHome(); it.go.press(); it.frame(gap); it.go.press(); assert.deepEqual(it.asked, ['go'], `${gap} ms`); assert.equal(it.travel.state, 'preparing');
  }
  // And the other way about, Cancel is not at once Go again.
  const it = awayFromHome(); it.go.press(); it.frame(500); it.go.press(); it.frame(); it.go.press(); assert.deepEqual(it.asked, ['go', 'cancel']);
  // A key held down presses it once.
  const held = awayFromHome(); held.go.key('Enter'); held.frame(500); for (let i = 0; i < 5; i++) { held.go.key('Enter', {repeat: true}); held.frame(500); } assert.deepEqual(held.asked, ['go']);
});

test('a touch presses only the button it began on, as it then read', () => {
  const it = awayFromHome();
  it.go.fire('pointerdown'); it.take.fire('pointerup'); it.take.click({detail: 1}); assert.equal(typeof it.visit.belongings.where.stone, 'object', 'from one to the other');
  it.$('world').fire('pointerdown'); it.go.fire('pointerup'); it.go.click({detail: 1}); assert.deepEqual(it.asked, [], 'from the view');
  // Held down for a good while, as another thing comes in reach.
  it.take.fire('pointerdown'); Object.defineProperty(it.visit, 'offer', {configurable: true, value: {id: 'brush', name: 'paintbrush', goTo: null}}); it.frame(); it.frame(900);
  assert.equal(it.take.textContent, 'Pick up the paintbrush'); let took = ''; it.visit.take = id => { took = id; return true; };
  it.take.fire('pointerup'); it.take.click({detail: 1}); assert.equal(took, ''); it.take.press(); assert.equal(took, 'brush', 'the next one does');
});

test('the second press of a pair goes no further than the first', () => {
  const it = visitor(), world: string[] = []; it.start(BagPage); it.$('world').addEventListener('pointerdown', () => world.push('walk')); it.$('ship-button').addEventListener('click', () => world.push('board'));
  it.take.box = {left: 100, top: 100, width: 90, height: 44}; it.take.press({x: 120, y: 120}); it.frame(33);
  it.$('world').press({x: 121, y: 121}); it.$('ship-button').press({x: 121, y: 121}); assert.deepEqual(world, []);
  it.$('world').press({x: 300, y: 121}); assert.deepEqual(world, ['walk'], 'elsewhere it is a press of its own'); it.frame(400); it.$('world').press({x: 121, y: 121}); assert.equal(world.length, 2);
});

test('no row of the bag is pressed as it comes', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = at('brush'); it.frame(500); it.take.press(); it.view.state = OPEN; it.frame(500);
  it.button.press(); it.rows()[0].button.press(); assert.equal(it.dialog.open, true, 'it has only just opened'); it.frame(500);
  assert.deepEqual(it.rows().map(r => r.text[0]), ['Lake stone', 'Paintbrush'], 'as they were found');
  // The first goes, in another tab, and the second comes up to where it was.
  const other = otherTab(it.storage).standing(OPEN); assert.ok(other.setDown('stone', OPEN)); it.visit.storageChanged(MEMENTOS_KEY); it.frame();
  const [row] = it.rows(); assert.equal(row.text[0], 'Paintbrush'); row.button.press(); assert.equal(it.visit.belongings.where.brush, 'bag'); it.frame(500); row.button.press(); assert.notEqual(it.visit.belongings.where.brush, 'bag');
});

test('someone who never touched it with a key or a pointer is not kept waiting', () => {
  const it = visitor(); it.start(BagPage); it.$('world').key(' '); it.frame(60000); it.take.click(); assert.equal(it.visit.belongings.where.stone, 'bag', 'after Space on the view');
  it.view.state = OPEN; it.frame(500); it.button.click(); it.frame(500); assert.equal(it.focus(), 'bag-heading'); it.$('bag-heading').key('Enter'); it.frame(5000);
  it.rows()[0].button.click(); assert.equal(typeof it.visit.belongings.where.stone, 'object', 'after Enter on the heading');
});

// ——— What closes it ———

test('the bag closes by itself where there is none', async () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.frame(500); lookIn(it);
  it.view.atLarge = false; it.frame(); await settled(); assert.equal(it.dialog.open, false); assert.equal(it.focus(), 'walk-help-button');
  it.view.atLarge = true; it.frame(); it.frame(500); lookIn(it);
  it.view.mementos = null; it.frame(); await settled(); assert.equal(it.dialog.open, false); assert.deepEqual(it.shown(), []); assert.equal(it.focus(), 'walk-help-button');
});

test('a second tab empties it while it is open', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it); it.rows()[0].button.focus();
  const other = otherTab(it.storage).standing(OPEN); assert.ok(other.setDown('stone', OPEN)); it.visit.storageChanged(MEMENTOS_KEY); it.frame();
  assert.equal(it.dialog.open, true); assert.equal(it.rows().length, 0); assert.equal(it.$('bag-empty').hidden, false); assert.equal(it.focus(), 'bag-heading');
});

test('it doesn’t open over another panel, nor where there is none', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.frame(500);
  it.$('notes-dialog').showModal(); it.button.click(); assert.equal(it.dialog.open, false); it.$('notes-dialog').close();
  it.frame(500); it.view.atLarge = false; it.button.click(); assert.equal(it.dialog.open, false);
});

test('one that throws goes whole, with one warning, and leaves the record', async t => {
  const warnings = quietWarnings(t), it = visitor(); it.start(BagPage); it.take.press(); it.frame(500); lookIn(it); const kept = it.storage.getItem(MEMENTOS_KEY);
  Object.defineProperty(it.view, 'travel', {get() { throw new Error('a broken page'); }}); it.frame(); it.frame(); await settled();
  assert.deepEqual(it.shown(), []); assert.equal(it.dialog.open, false); assert.equal(warnings.length, 1); assert.equal(it.storage.getItem(MEMENTOS_KEY), kept); assert.equal(it.focus(), 'walk-help-button');
});

test('nothing of it hints at what has not been found, or uses its code name', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it); const all = it.document.html;
  const words = [all.textContent, ...all.querySelectorAll('[id]').flatMap(n => [...n.attributes.values()])].join(' ');
  assert.doesNotMatch(words, /memento|keepsake/i); assert.doesNotMatch(it.dialog.textContent, /\d|twelve| of /i); assert.equal(it.rows().length, 1);
  assert.ok(roomy(OPEN));
});

test('aboard the ship’s own buttons cover the view too, as high as the caption will have lifted them', () => {
  const it = visitor(); it.start(BagPage); it.take.press(); it.view.state = OPEN; it.frame(500); lookIn(it); const asked = shownBy(it), ship = it.$('ship-actions'), footer = required(it.document.querySelector('.scene-footer'), 'footer');
  // While the bag is open they are out of the way, but come back as they were.
  ship.hidden = true; ship.innerHTML = '<div class="ship-tools"><div role="status">A tune, tapped on wood.</div><div class="ship-buttons"><button type="button">Ring the watch bell</button></div></div>';
  required(ship.querySelector('[role=status]'), 'what is said').box = {left: 500, top: 590, width: 200, height: 30}; required(ship.querySelector('button'), 'button').box = {left: 510, top: 630, width: 170, height: 44};
  // The two buttons that come up make a row of their own, 51 high. The panel is lifted by as much, but only once that has been drawn.
  Object.defineProperty(footer, 'box', {get: () => ({left: 0, top: 0, width: 1280, height: it.take.hidden ? 100 : 151})});
  it.rows()[0].button.press(); const {covered} = asked[0].page, of = (left: number) => covered.filter(b => b.left === left).map(b => [b.right, b.top, b.bottom]);
  assert.deepEqual([of(500), of(510), ship.hidden], [[[700, 539, 800]], [[680, 579, 800]], true]);
});
