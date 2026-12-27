import test from 'node:test';
import assert from 'node:assert/strict';
import {AREAS, PAGES, nothingExplored, type Explored} from '../shared/explored.ts';
import {mapPlan, type MapPlan} from '../shared/map-plan.ts';
import {pageSvg, pageWords, standingWords, turnWords, widthWithin, type Marker} from '../public/space/map/drawing.ts';
import {cabin, oak, ship} from './standing-poses.ts';

const only = (...areas: string[]): Explored => ({reset: 0, areas: new Set(areas)});
const all = only(...AREAS.keys());
const you = (label: string, yaw = 0): Marker => ({at: [3, 1], kind: 'you', yaw, label});
const plan = (page: MapPlan['page'], explored = all) => mapPlan(page, explored);
const written = (svg: string) => [...svg.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map(([, text]) => text.replaceAll(/<\/tspan>\s*<tspan[^>]*>/g, ' ').replaceAll(/<[^>]+>/g, ''));

test('a page has no inline styles or scripts', () => {
  for (const {id} of PAGES) for (const explored of [all, nothingExplored]) {
    const svg = pageSvg(plan(id, explored), [you('here'), {at: [1, 1], kind: 'left', id: 'stone', label: 'Lake stone'}]);
    assert.doesNotMatch(svg, /\sstyle=|<style|<script|\son\w+=|javascript:/i, id);
    assert.match(svg, /^<svg [^>]*>.*<\/svg>$/s);
    assert.equal(svg.match(/<svg/g)?.length, 1);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, id);
  }
});

test('a page can be made to fit a height, with the blank paper round it', () => {
  for (const {id} of PAGES) for (const height of [340, 450, 700]) {
    const drawn = Number(/ height="(\d+)"/.exec(pageSvg(plan(id), [], Math.floor(widthWithin(plan(id), height))))?.[1]);
    assert.ok(drawn <= height && drawn > height - 60, `${id} is ${drawn} high in ${height}`);
  }
});

test('names are escaped', () => {
  const page = plan('oak-lower', only('oak:02'));
  const odd = {...page, areas: page.areas.map(a => ({...a, name: 'Fork & <b>'}))};
  const svg = pageSvg(odd, [{at: [0, -4], kind: 'left', id: '"><i>', label: 'Stone & <script>'}]);
  assert.match(svg, /&amp;/); assert.match(svg, /&lt;b&gt;/);
  assert.doesNotMatch(svg, /<b>|<script|<i>|& /);
});

test('the words name what is explored and nothing else', () => {
  assert.equal(pageWords(plan('oak-lower', only('oak:02', 'oak:05')), [you('in the Workshop')]), 'Explored here: Great Fork, Workshop. You are in the Workshop.');
  assert.equal(pageWords(plan('oak-lower', only('oak:02')), []), 'Explored here: Great Fork.');
  // Walking a passage or a stair names nothing, on the page or in words.
  const passage = plan('oak-lower', only('oak:05@8.9,-4', 'oak:A'));
  assert.equal(pageWords(passage, []), 'Explored here: a way through, with no name.');
  assert.deepEqual(written(pageSvg(passage, [])), []);
  for (const {id} of PAGES) for (const area of AREAS.values()) {
    if (!area.pages.includes(id) || id === 'yard') continue;
    const said = pageWords(plan(id, only(area.id)), []) + written(pageSvg(plan(id, only(area.id)), [])).join();
    for (const other of AREAS.values()) if (other.name && other.id !== area.id && !area.name?.toLowerCase().includes(other.name.toLowerCase())) {
      assert.ok(!said.toLowerCase().includes(other.name.toLowerCase()), `${area.id} says ${other.name}`);
    }
  }
});

test('the yard names what can be seen in it, not itself', () => {
  const page = plan('yard', only('yard')), svg = pageSvg(page, [you('in the yard')]);
  assert.deepEqual(written(svg).sort(), ['Stillwater', 'The Old Oak', 'The cottage']);
  assert.equal(pageWords(page, [you('in the yard')]), 'In sight from the start: Stillwater, The Old Oak, The cottage. You are in the yard.');
});

test('things left lying about are drawn and told', () => {
  const left: Marker = {at: [1, -4], kind: 'left', id: 'stone', label: 'Lake stone'}, page = plan('oak-lower', only('oak:02'));
  assert.match(pageSvg(page, [left]), /data-id="stone"/);
  assert.doesNotMatch(pageSvg(page, []), /data-id/);
  assert.equal(pageWords(page, [left]), 'Explored here: Great Fork. Left here: Lake stone.');
});

test('the visitor’s marker points the way they face', () => {
  const page = plan('cottage-down', only('cabin:living'));
  assert.match(pageSvg(page, [you('here', Math.PI / 2)]), /rotate\(90\)/);
  assert.match(pageSvg(page, [you('here', 0)]), /rotate\(0\)/);
});

test('no line is thinner than a pixel, on the narrowest page or the widest', () => {
  for (const width of [340, 720]) for (const {id} of PAGES) {
    const svg = pageSvg(plan(id), [you('here')], width);
    for (const [, thick] of svg.matchAll(/stroke-width="([^"]+)"/g)) assert.ok(Number(thick) >= 1, `${id} ${thick}`);
    assert.match(svg, new RegExp(`viewBox="0 0 ${width} `));
  }
});

test('every name finds a place on a phone and on a laptop', () => {
  for (const width of [340, 720]) for (const {id} of PAGES) {
    const page = plan(id), names = page.areas.flatMap(a => a.label && a.name ? [a.name] : []);
    if (id !== 'yard') assert.deepEqual(written(pageSvg(page, [], width)).sort(), names.sort(), `${id} at ${width}`);
  }
});

test('where the visitor is, in words', () => {
  assert.equal(standingWords({position: [0, 0]}), 'in the yard');
  assert.equal(standingWords(cabin(0, 3, 3)), 'in the living room');
  assert.equal(standingWords(oak('02', 4, -4)), 'in the Great Fork');
  assert.equal(standingWords(oak('A', 6, 0)), 'on the stairs');
  assert.equal(standingWords(oak('05', 9.5, -3.2)), 'in a passage');
  assert.equal(standingWords(oak('24', 0, 9)), 'on the High Bridge');
  assert.equal(standingWords(ship('lookout', 14, 0)), 'at the Mainmast lookout');
  assert.equal(standingWords({place: 'cabin', floor: 0, position: [99, 99]}), 'between rooms');
  // Two landings share their ground, and the three turns of the stair do, so the turn is always told.
  assert.equal(standingWords(oak('30:0', 1.7, 0)), 'on the first turn of the stair');
  assert.equal(standingWords(oak('30:2', 1.7, 0)), 'on the third turn of the stair');
  assert.equal(standingWords(oak('knothole', 0, -3)), 'in the Knothole, one turn down');
  assert.equal(standingWords(oak('keeper', 0, -3)), 'on the Keeper’s Landing, two turns down');
  assert.equal(standingWords(oak('31', 0, -3)), 'on the Root Landing, three turns down');
});

test('the Heartwood’s marker says which turn', () => {
  assert.equal(turnWords(oak('30:1', 1.7, 0)), 'second turn');
  assert.equal(turnWords(oak('02', 4, -4)), undefined);
  const page = plan('oak-heartwood'), svg = pageSvg(page, [{at: [1.7, 0], kind: 'you', yaw: 0, label: 'on the second turn of the stair', note: 'second turn'}]);
  assert.ok(written(svg).includes('second turn'));
});

test('the lines from names to their rooms never cross, at any width', () => {
  const side = ([ax, ay]: number[], [bx, by]: number[], [cx, cy]: number[]) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  for (const {id} of PAGES) for (let width = 288; width <= 724; width += 12) {
    const svg = pageSvg(plan(id), [], width), lines = [...svg.matchAll(/<path d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)"/g)].map(m => [[Number(m[1]), Number(m[2])], [Number(m[3]), Number(m[4])]]);
    for (const [i, [a, b]] of lines.entries()) for (const [c, d] of lines.slice(i + 1))
      assert.ok(side(a, b, c) === side(a, b, d) || side(c, d, a) === side(c, d, b), `${id} at ${width}`);
  }
});

test('on a phone 390 pixels wide or more every name has a place, at every width', () => {
  // The panel leaves the page 344 of them. One pixel can decide it, so none is skipped.
  for (const id of ['oak-lower', 'oak-galleries', 'oak-canopy'] as const) for (let width = 340; width <= 384; width++) {
    const page = plan(id), names = written(pageSvg(page, [], width)).sort();
    assert.deepEqual(names, page.areas.flatMap(a => a.name && a.label ? [a.name] : []).sort(), `${id} at ${width}`);
  }
});
