// Regenerate the immutable boarding template after a study recipe change.
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createShipStudy} from '../public/space/ship/study.ts';
import {hullHalfWidth} from '../public/space/ship/decks.ts';
import {STUDY_FINISHES} from '../public/space/ship/study-archive.ts';

const study=createShipStudy(THREE,hullHalfWidth);
const chunks: Buffer[]=[];
const push=(data: ArrayBufferView)=>chunks.push(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
assert.deepEqual(study.scene.children.map(m=>m.name),STUDY_FINISHES.map(f=>'ship-'+f));
for(const mesh of study.scene.children) {
  assert.ok(mesh instanceof THREE.Mesh);
  const {attributes,index,boundingSphere}: THREE.BufferGeometry=mesh.geometry;
  assert.ok(index && index.array instanceof Uint16Array && index.count%2===0);
  push(new Uint32Array([attributes.position.count,index.count]));
  push(boundingSphere ? new Float64Array([...boundingSphere.center,boundingSphere.radius]) : new Float64Array(4));
  for(const name of ['position','normal','color','uv']) push(attributes[name].array);
  const deltas=index.array.slice();
  for(let i=deltas.length-1;i>0;i--) deltas[i]-=deltas[i-1];
  push(deltas);
}
const bytes=gzipSync(Buffer.concat(chunks),{level:9});
await writeFile(new URL('../public/assets/lakeside-ship-v1/study.bin',import.meta.url),bytes);
console.log('STUDY_INTEGRITY in study-archive.ts', 'sha256-'+createHash('sha256').update(bytes).digest('base64'),bytes.length,'bytes');
study.dispose();
