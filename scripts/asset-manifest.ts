import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {isRecord} from '../shared/guards.ts';
import type {ExportedAsset} from '../types/art.ts';

function isExport(value: unknown): value is ExportedAsset {
  if (!isRecord(value)) return false;
  const {slot, file, width, height, alpha, source, bytes, sha256, inputs, seed, quality, plate, plateSha256} = value;
  return typeof slot === 'string' && typeof file === 'string' && typeof alpha === 'boolean' &&
    typeof source === 'string' && typeof sha256 === 'string' &&
    typeof width === 'number' && typeof height === 'number' && typeof bytes === 'number' &&
    (seed == null || typeof seed === 'number') && (quality === undefined || typeof quality === 'number') &&
    (plate === undefined || typeof plate === 'string') && (plateSha256 === undefined || typeof plateSha256 === 'string') &&
    (inputs === undefined || (isRecord(inputs) && Object.values(inputs).every(hash => typeof hash === 'string')));
}

/** Preserve existing slots for partial exports, skipping files removed since the last run. */
export async function previousAssets(directory: URL) {
  const entries = new Map<string, ExportedAsset>();
  const file = new URL('export.json', directory);
  if (!existsSync(file)) return entries;
  const manifest: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (!isRecord(manifest) || !Array.isArray(manifest.files) || !manifest.files.every(isExport)) {
    throw new Error('Invalid asset manifest ' + file.href);
  }
  for (const entry of manifest.files) {
    if (existsSync(new URL(entry.file, directory))) entries.set(entry.slot, entry);
  }
  return entries;
}
