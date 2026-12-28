import test from 'node:test';
import assert from 'node:assert/strict';
import {smallDrawing} from '../public/bag-drawings.ts';
import {MEMENTO_IDS} from '../shared/mementos.ts';

test('each object has a drawing of its own, that the site’s policy lets through', () => {
  const all = MEMENTO_IDS.map(smallDrawing);
  assert.equal(new Set(all).size, MEMENTO_IDS.length);
  for (const [i, svg] of all.entries()) {
    assert.match(svg, /^<svg [^>]*viewBox="0 0 48 48"[^>]*aria-hidden="true"[^>]*>.*<\/svg>$/s, MEMENTO_IDS[i]);
    assert.doesNotMatch(svg, /style|<image|href|url\(|NaN|undefined/, MEMENTO_IDS[i]);
    // The page's own ink and washes, and lines that are still there at 36 pixels.
    assert.ok(svg.includes('#2f4038'), MEMENTO_IDS[i]);
    for (const [, wide] of svg.matchAll(/stroke-width="([\d.]+)"/g)) assert.ok(Number(wide) * 36 / 48 >= .9, `${MEMENTO_IDS[i]}: ${wide}`);
    // Nothing runs off the edge.
    for (const [, n] of svg.replace(/<svg[^>]*>/, '').matchAll(/[MLCQ ](\d+(?:\.\d+)?)/g)) assert.ok(Number(n) <= 47, `${MEMENTO_IDS[i]}: ${n}`);
  }
});
