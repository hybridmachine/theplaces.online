import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {INTERIOR_ART, interiorArtFiles} from '../shared/lakeside-interior-art.js';

const EXPECTED_SLOTS = [
  'plaster', 'floorboards', 'wood', 'porcelain', 'fabric', 'rug', 'hearthstone', 'metal', 'wicker',
  'wallpaper-stripe', 'wallpaper-botanical', 'wallpaper-sprig', 'wallpaper-trellis',
  'explorer-atlas',
];

test('every interior art slot names one distinct opaque WebP file', () => {
  const files = interiorArtFiles();
  assert.equal(files.length, EXPECTED_SLOTS.length);
  assert.deepEqual(files.map(f => f.slot), EXPECTED_SLOTS);
  assert.equal(new Set(files.map(f => f.file)).size, EXPECTED_SLOTS.length);
  for (const f of files) {
    assert.match(f.file, /^[a-z]+(-[a-z]+)*\.webp$/);
    assert.ok(f.width > 0 && f.height > 0 && f.width === f.height);
    assert.equal(f.alpha, false);
  }
  assert.ok(Object.isFrozen(INTERIOR_ART) && Object.isFrozen(INTERIOR_ART.surfaces.wood));
});

const dir = new URL('../public/assets/lakeside-interior-v1/', import.meta.url);
const root = new URL('../', import.meta.url);
test('the committed interior art bundle matches its manifest and budget', () => {
  const manifest = JSON.parse(readFileSync(new URL('export.json', dir), 'utf8'));
  assert.equal(manifest.version, INTERIOR_ART.version);
  assert.equal(manifest.quality, INTERIOR_ART.quality);
  const listed = new Map(manifest.files.map(f => [f.slot, f]));
  let total = 0;
  for (const want of interiorArtFiles()) {
    const got = listed.get(want.slot);
    assert.ok(got, `missing ${want.slot}`);
    assert.deepEqual([got.file, got.width, got.height, got.alpha], [want.file, want.width, want.height, want.alpha]);
    assert.ok(['plate', 'procedural', 'procedural+plate'].includes(got.source), `${want.slot} source ${got.source}`);
    assert.ok(got.source === 'plate' ? got.seed === null : Number.isInteger(got.seed), `${want.slot} seed ${got.seed}`);
    if (got.source === 'procedural+plate') {
      assert.equal(typeof got.plate, 'string', `${want.slot} plate path`);
      const plateBytes = readFileSync(new URL(got.plate, root));
      assert.equal(createHash('sha256').update(plateBytes).digest('hex'), got.plateSha256, `${want.slot} plateSha256`);
    }
    const bytes = readFileSync(new URL(got.file, dir));
    assert.equal(bytes.length, got.bytes);
    const sha = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha, got.sha256);
    assert.equal(INTERIOR_ART.surfaces[want.slot].v, sha.slice(0, 8), `${want.slot} cache tag v must match sha256 prefix`);
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP');
    total += bytes.length;
  }
  assert.equal(INTERIOR_ART.surfaces['explorer-atlas'].lazy, true, 'explorer-atlas is lazy-loaded upstairs');
  assert.ok(total <= INTERIOR_ART.budgetBytes, `${total} bytes exceeds ${INTERIOR_ART.budgetBytes}`);
  const extra = readdirSync(dir).filter(n => n !== 'export.json' && !manifest.files.some(f => f.file === n));
  assert.deepEqual(extra, []);
});
