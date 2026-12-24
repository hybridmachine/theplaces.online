import {required, hasKey} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {PICTURES, PICTURE_SIZE} from '../shared/lakeside-pictures.ts';
import {INTERIOR_ART, interiorArtFiles} from '../shared/lakeside-interior-art.ts';

const EXPECTED_SLOTS = [
  'plaster', 'floorboards', 'wood', 'porcelain', 'fabric', 'rug', 'hearthstone', 'metal', 'wicker',
  'wallpaper-stripe', 'wallpaper-botanical', 'wallpaper-sprig', 'wallpaper-trellis',
  'wall-art', 'explorer-atlas',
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
  const manifest: {version: number; quality: number; files: import('../types/art.ts').ExportedAsset[]} = JSON.parse(readFileSync(new URL('export.json', dir), 'utf8'));
  assert.equal(manifest.version, INTERIOR_ART.version);
  assert.equal(manifest.quality, INTERIOR_ART.quality);
  const listed = new Map<string, import('../types/art.ts').ExportedAsset>(manifest.files.map(f => [f.slot, f]));
  let total = 0;
  for (const want of interiorArtFiles()) {
    const got = listed.get(want.slot);
    assert.ok(got, `missing ${want.slot}`);
    assert.deepEqual([got.file, got.width, got.height, got.alpha], [want.file, want.width, want.height, want.alpha]);
    assert.ok(['plate', 'collection', 'procedural', 'procedural+plate'].includes(got.source), `${want.slot} source ${got.source}`);
    assert.ok(['plate', 'collection'].includes(got.source) ? got.seed === null : Number.isInteger(got.seed), `${want.slot} seed ${got.seed}`);
    if (got.source === 'procedural+plate') {
      assert.equal(typeof got.plate, 'string', `${want.slot} plate path`);
      const plateBytes = readFileSync(new URL(required(got.plate, 'plate'), root));
      assert.equal(createHash('sha256').update(plateBytes).digest('hex'), got.plateSha256, `${want.slot} plateSha256`);
    }
    const bytes = readFileSync(new URL(got.file, dir));
    assert.equal(bytes.length, got.bytes);
    const sha = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha, got.sha256);
    assert.ok(hasKey(INTERIOR_ART.surfaces, want.slot));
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

test('the 22 wall pictures have verified local sources, distinct assignments and isolated UVs', () => {
  const base = new URL('artwork/lakeside-interior-v1/pictures/', root);
  const {license, sources} = JSON.parse(readFileSync(new URL('sources.json', base), 'utf8'));
  const slot = INTERIOR_ART.surfaces['wall-art'];
  const file = JSON.parse(readFileSync(new URL('export.json', dir), 'utf8')).files.find((f: import('../types/art.ts').ExportedAsset) => f.slot === 'wall-art');
  assert.ok(slot.lazy && slot.clamp && slot.size === PICTURE_SIZE);
  assert.equal(file.quality, slot.quality);
  assert.equal(license, 'CC0');
  const pieces = I.furniture.filter(e => e.kind === 'picture' || e.kind === 'picture-large');
  assert.equal(pieces.length, 22);
  assert.equal(new Set(pieces.map(e => e.room)).size, 11);
  assert.deepEqual(pieces.map(e => e.id).sort(), Object.keys(PICTURES).sort());
  assert.deepEqual(Object.keys(sources).sort(), Object.values(PICTURES).map(c => String(c.object)).sort());
  for (const [i, piece] of pieces.entries()) {
    assert.ok(hasKey(PICTURES, piece.id));
    const {object, uv:[l,b,r,t]} = PICTURES[piece.id], source = sources[object];
    assert.equal(source.record, 'https://www.metmuseum.org/art/collection/search/' + object);
    assert.equal(source.sha256, file.inputs[object]);
    assert.equal(source.sha256, createHash('sha256').update(readFileSync(new URL(object + '.jpg', base))).digest('hex'));
    const margin = 8 / PICTURE_SIZE;
    assert.ok(l >= margin && b >= margin && r <= 1 - margin && t <= 1 - margin && l < r && b < t);
    for (const other of pieces.slice(0, i)) {
      assert.ok(hasKey(PICTURES, other.id));
      const [x,y,u,v] = PICTURES[other.id].uv;
      assert.ok(Math.max(l-u, x-r, b-v, y-t) >= 2 * margin, piece.id);
    }
    for (const other of I.furniture) {
      if (other === piece || other.room !== piece.room || other.wall !== piece.wall || other.line !== piece.line) continue;
      assert.ok(Math.max(required(other.along, 'other.along')[0]-required(piece.along, 'piece.along')[1], required(piece.along, 'piece.along')[0]-required(other.along, 'other.along')[1]) >= .1, piece.id);
    }
  }
});
