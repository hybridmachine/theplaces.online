import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {crc32, deflateSync} from 'node:zlib';
import {PUZZLES, available, pictureUrl, FULL, SMALL} from '../shared/lakeside-puzzles.ts';
import {choose, cropFor, clearHalves, pngSize, replaceFile, sourcePath} from '../scripts/prepare-puzzle-assets.ts';

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const dir = new URL('../public/assets/lakeside-puzzles-v1/', import.meta.url);
const files: (import('../types/art.ts').ExportedAsset & {sourceSha256: string})[] = JSON.parse(readFileSync(new URL('export.json', dir), 'utf8')).files;

test('puzzle ids and seeds are unique', () => {
  for (const key of ['id', 'seed'] as const) assert.equal(new Set(PUZZLES.map(p => p[key])).size, PUZZLES.length, key);
  assert.deepEqual(available(), PUZZLES.filter(p => p.ready));
});

// A saved puzzle holds only where its pieces are, and the seed is what shapes them. With another seed someone's joined pieces
// would no longer fit, and without `ready` a puzzle they have begun would be gone from the desk. New puzzles are added below these.
test('the puzzles people may have begun keep their seeds and stay on the desk', () => {
  const released = {cottage: 1041, 'sealed-sea': 2087, lanterns: 3119};
  for (const [id, seed] of Object.entries(released)) { const puzzle = PUZZLES.find(p => p.id === id); assert.equal(puzzle?.seed, seed, id); assert.equal(puzzle.ready, true, id); }
});

test('every ready puzzle has both pictures, at their sizes and within budget', () => {
  assert.ok(available().length);
  for (const {id} of available()) for (const [small, [width, height], limit] of [[false, FULL, 700_000], [true, SMALL, 160_000]] as const) {
    const file = `${id}${small ? '-small' : ''}.webp`, bytes = readFileSync(new URL(file, dir));
    const entry = files.find(f => f.file === file);
    assert.ok(entry, file);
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
  const has = (id: string) => id === 'cottage';
  assert.deepEqual(choose([], has), {wanted: ['cottage'], missing: ['sealed-sea', 'lanterns']});
  assert.deepEqual(choose(['--only', 'cottage'], has), {wanted: ['cottage'], missing: []});
  assert.throws(() => choose(['--only', 'lanterns'], has), /lanterns.*missing/);
  for (const args of [['--only'], ['--only', 'attic']]) assert.throws(() => choose([...args], has), /--only takes/);
  assert.deepEqual(choose(['--grid', '--only', 'cottage'], has), {wanted: ['cottage'], missing: []});
  for (const [args, word] of [[['--gird'], '--gird'], [['cottage'], 'cottage'], [['--only', 'cottage', 'lanterns'], 'lanterns'], [['--only', 'cottage', '--only', 'lanterns'], '--only']] as const)
    assert.throws(() => choose([...args], has), new RegExp(`${word} .*not understood`));
});

test('an output is replaced whole: a write or a move that fails leaves the old file and nothing else', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'puzzles-')), file = join(dir, 'a.webp'), read = () => readFileSync(file, 'utf8');
  try {
    await replaceFile(file, 'first'); await replaceFile(file, 'second');
    assert.equal(read(), 'second'); assert.deepEqual(readdirSync(dir), ['a.webp']);
    // Half of it is on the disk when the write fails.
    let seen; await assert.rejects(replaceFile(file, (async function* () { yield 'half'; yield 'more'; seen = [read(), readdirSync(dir).length]; throw new Error('disk full'); })()), /disk full/);
    assert.deepEqual(seen, ['second', 2], 'written beside the old one'); assert.equal(read(), 'second'); assert.deepEqual(readdirSync(dir), ['a.webp']);
    // All of it is, and it cannot be moved into place.
    const move = t.mock.method(fs, 'rename', async (from: import('node:fs').PathLike) => { seen = readFileSync(from, 'utf8'); throw new Error('not permitted'); }); syncBuiltinESMExports();
    try { await assert.rejects(replaceFile(file, 'third'), /not permitted/); } finally { move.mock.restore(); syncBuiltinESMExports(); }
    assert.equal(seen, 'third'); assert.equal(read(), 'second'); assert.deepEqual(readdirSync(dir), ['a.webp']);
    mkdirSync(join(dir, 'b')); writeFileSync(join(dir, 'b', 'inside'), ''); await assert.rejects(replaceFile(join(dir, 'b'), 'over a folder'));
    assert.deepEqual(readdirSync(dir, {recursive: true}).sort(), ['a.webp', 'b', join('b', 'inside')]);
  } finally { rmSync(dir, {recursive: true}); }
});

test('what a killed export left behind is cleared by the next, but not what one still running has', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'puzzles-')), gone = 2 ** 30, mine = `a.webp.${process.pid}.tmp`;   // no system numbers its processes so high
  try {
    for (const name of ['a.webp', `a.webp.${gone}.tmp`, `export.json.${gone}.tmp`, mine, 'notes.tmp', `b.png.${gone}.tmp`]) writeFileSync(join(dir, name), name);
    await clearHalves(dir); assert.deepEqual(readdirSync(dir).sort(), ['a.webp', mine, `b.png.${gone}.tmp`, 'notes.tmp'].sort());
    await clearHalves(join(dir, 'not there yet'));
  } finally { rmSync(dir, {recursive: true}); }
});

test('a source is cropped about its centre, and refused if small or far from 16:9', () => {
  assert.deepEqual(cropFor(...FULL as [number, number]), [0, 0, ...FULL]);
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

// A browser draws what it can of a damaged picture, leaves the rest black, and says nothing.
test('a damaged source is refused', () => {
  const good = readFileSync(new URL('../public/assets/lakeside-day.png', import.meta.url)), end = good.subarray(-12), middle = good.length >> 1;
  assert.throws(() => pngSize(good.subarray(0, 1_000_000)), /cut short/);
  assert.throws(() => pngSize(good.subarray(0, 20)), /cut short/); assert.throws(() => pngSize(good.subarray(0, -12)), /cut short/);
  for (const length of [1, 64, 20_000]) assert.throws(() => pngSize(Buffer.from(good).fill(0, middle, middle + length)), /damaged/, `${length} bytes zeroed`);
  assert.throws(() => pngSize(Buffer.concat([good.subarray(0, 1_500_000), end])), /cut short|damaged/, 'cut short, with an end put on');
  // The same made with care, so that every chunk is right in itself.
  const chunk = (type: string, data: Buffer) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4); return b; };
  const png = (data: Buffer[], {width = 5, height = 3, depth = 8, colour = 2, interlace = 0} = {}) => { const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([depth, colour, 0, 0, interlace], 8);
    return Buffer.concat([good.subarray(0, 8), chunk('IHDR', head), ...data.map(d => chunk('IDAT', d)), chunk('IEND', Buffer.alloc(0))]); };
  const rows = (length: number) => deflateSync(Buffer.alloc(length)), all = rows(48);
  assert.deepEqual(pngSize(png([all])), [5, 3]); assert.deepEqual(pngSize(png([all.subarray(0, 4), all.subarray(4)])), [5, 3], 'in several chunks');
  assert.throws(() => pngSize(png([all.subarray(0, 6)])), /damaged/, 'its later chunks gone'); assert.throws(() => pngSize(png([])), /damaged/);
  assert.throws(() => pngSize(png([rows(47)])), /damaged/, 'a row not finished'); assert.throws(() => pngSize(png([rows(4800)])), /damaged/);
  assert.deepEqual(pngSize(png([rows(6)], {depth: 1, colour: 0})), [5, 3], 'under a byte to a pixel');
  // Interlaced, 5 × 3 comes in passes of 1 × 1, 1 × 1, none, 1 × 1, 3 × 1, 2 × 2 and 5 × 1, three bytes to a pixel and one to a row.
  assert.deepEqual(pngSize(png([rows(4 + 4 + 4 + 10 + 14 + 16)], {interlace: 1})), [5, 3], 'interlaced');
  for (const {id} of PUZZLES) assert.ok(pngSize(readFileSync(new URL(`../${sourcePath(id)}`, import.meta.url))), id);
});
