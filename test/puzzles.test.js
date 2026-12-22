import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PUZZLES, available, pictureUrl, FULL, SMALL} from '../shared/lakeside-puzzles.js';
import {choose, cropFor, pngSize} from '../scripts/prepare-puzzle-assets.mjs';

const dir = new URL('../public/assets/lakeside-puzzles-v1/', import.meta.url);
const files = JSON.parse(readFileSync(new URL('export.json', dir), 'utf8')).files;

test('puzzle ids and seeds are unique', () => {
  for (const key of ['id', 'seed']) assert.equal(new Set(PUZZLES.map(p => p[key])).size, PUZZLES.length, key);
  assert.deepEqual(available(), PUZZLES.filter(p => p.ready));
});

test('every ready puzzle has both pictures, at their sizes and within budget', () => {
  assert.ok(available().length);
  for (const {id} of available()) for (const [small, [width, height], limit] of [[false, FULL, 700_000], [true, SMALL, 160_000]]) {
    const file = `${id}${small ? '-small' : ''}.webp`, bytes = readFileSync(new URL(file, dir));
    const entry = files.find(f => f.file === file);
    assert.equal(pictureUrl(id, small), `/assets/lakeside-puzzles-v1/${file}?v=1`);
    assert.deepEqual([entry.width, entry.height], [width, height], file);
    const frame = bytes.indexOf('VP8 '); // the lossy picture chunk, which may follow a colour profile
    assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP', file);
    assert.ok(frame > 0, file);
    assert.deepEqual([bytes.readUInt16LE(frame + 14), bytes.readUInt16LE(frame + 16)], [width, height], file);
    assert.ok(bytes.length <= limit, `${file}: ${bytes.length}`);
    assert.equal(entry.bytes, bytes.length, file);
    assert.equal(entry.sha256, createHash('sha256').update(bytes).digest('hex'), file);
  }
});

test('the frames hang apart on the study wall', () => {
  let end = 14.5;
  for (const {id, wall: [from, to]} of [...PUZZLES].sort((a, b) => a.wall[0] - b.wall[0])) {
    assert.ok(from >= end && to > from && to <= 18, id);
    end = to;
  }
});

test('the export takes the sources it has and refuses one named but missing', () => {
  const has = id => id === 'cottage';
  assert.deepEqual(choose([], has), {wanted: ['cottage'], missing: ['sealed-sea', 'lanterns']});
  assert.deepEqual(choose(['--only', 'cottage'], has), {wanted: ['cottage'], missing: []});
  assert.throws(() => choose(['--only', 'lanterns'], has), /lanterns.*missing/);
  for (const args of [['--only'], ['--only', 'attic']]) assert.throws(() => choose(args, has), /--only takes/);
});

test('a source is cropped about its centre, and refused if small or far from 16:9', () => {
  assert.deepEqual(cropFor(...FULL), [0, 0, ...FULL]);
  for (const [width, height] of [[1920, 1080], [2048, 1152], [1688, 941], [1672, 949]]) {
    const [x, y, w, h] = cropFor(width, height);
    assert.ok(Math.abs(w / h - FULL[0] / FULL[1]) < 1e-9);
    assert.ok(x >= 0 && y >= 0 && Math.abs(2 * x + w - width) < 1e-9 && Math.abs(2 * y + h - height) < 1e-9);
    assert.ok(w === width || h === height);
  }
  for (const [width, height] of [[1671, 941], [1672, 940]]) assert.throws(() => cropFor(width, height), /smaller/);
  for (const [width, height] of [[1700, 941], [1672, 960]]) assert.throws(() => cropFor(width, height), /16:9/);
  assert.deepEqual(pngSize(readFileSync(new URL('../public/assets/lakeside-day.png', import.meta.url))), FULL);
  assert.throws(() => pngSize(Buffer.from('not a picture, whatever its name says')), /PNG/);
});
