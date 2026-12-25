// Run after editing deck recipes. The cache preserves original winding,
// vertex-light weights, picking order and the stencil lantern's exact mask.
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {deckBuffers} from '../public/space/ship/decks.ts';
import {cargoMaskPixels} from '../public/space/ship/cargo.ts';

const batches=[],chunks=[];
for(const {index,position,normal,color,uv,light,...id} of deckBuffers()) {
  const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(position,3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  if (!geometry.boundingBox || !geometry.boundingSphere) throw new Error('No deck bounds');
  const {min,max}=geometry.boundingBox;
  batches.push({...id,vertices:position.length/3,indices:index.length,
    bounds:[...min,...max,geometry.boundingSphere.radius]});
  // Neighbouring faces share a regular index pattern. Unsigned overflow
  // reverses exactly on decode. Keep each float array aligned.
  for(let i=index.length-1;i>0;i--) index[i]-=index[i-1];
  chunks.push(Buffer.from(index.buffer),Buffer.alloc(index.byteLength%4));
  for(const values of [position,normal,color,uv,light]) chunks.push(Buffer.from(values.buffer));
}
const header=Buffer.from(JSON.stringify(batches));
const size=Buffer.alloc(4);
size.writeUInt32LE(header.length);
const archive=gzipSync(Buffer.concat([size,header,Buffer.alloc((4-header.length%4)%4),...chunks,cargoMaskPixels()]),{level:9});
await writeFile(new URL('../public/assets/lakeside-ship-v1/decks.bin',import.meta.url),archive);
console.log(archive.length,'bytes. Set DECK_INTEGRITY in deck-archive.ts to sha256-'+createHash('sha256').update(archive).digest('base64'));
