import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PUZZLES, available, pictureUrl, FULL, SMALL} from '../shared/lakeside-puzzles.js';
import {choose, cropFor, pngSize, replaceFile, sourcePath} from '../scripts/prepare-puzzle-assets.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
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
    assert.equal(entry.sha256, sha256(bytes), file);
    assert.equal(entry.source, sourcePath(id));
    assert.equal(entry.sourceSha256, sha256(readFileSync(new URL(`../${entry.source}`, import.meta.url))), `${file} was made from another ${entry.source}`);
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
  assert.deepEqual(choose(['--grid', '--only', 'cottage'], has), {wanted: ['cottage'], missing: []});
  for (const [args, word] of [[['--gird'], '--gird'], [['cottage'], 'cottage'], [['--only', 'cottage', 'lanterns'], 'lanterns'], [['--only', 'cottage', '--only', 'lanterns'], '--only']])
    assert.throws(() => choose(args, has), new RegExp(`${word} .*not understood`));
});

test('an output is replaced whole, and one that cannot be leaves the old file and nothing else', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'puzzles-')), file = join(dir, 'a.webp');
  try {
    await replaceFile(file, 'first'); await replaceFile(file, 'second');
    assert.equal(readFileSync(file, 'utf8'), 'second');
    await assert.rejects(replaceFile(file, {not: 'bytes'}));
    assert.equal(readFileSync(file, 'utf8'), 'second');
    writeFileSync(join(dir, 'b'), '');
    await assert.rejects(replaceFile(join(dir, 'b', 'c.webp'), 'under a file'));
    assert.deepEqual(readdirSync(dir), ['a.webp', 'b']);
  } finally { rmSync(dir, {recursive: true}); }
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
  assert.throws(() => pngSize(readFileSync(new URL('../public/assets/lakeside-day.png', import.meta.url)).subarray(0, 1_000_000)), /cut short/);
});
