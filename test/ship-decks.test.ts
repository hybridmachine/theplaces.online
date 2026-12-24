import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildDecks,deckBuffers} from '../public/space/ship/decks.ts';
import {DECK_INTEGRITY,loadDecks} from '../public/space/ship/deck-archive.ts';
import {cargoMaskPixels} from '../public/space/ship/cargo.ts';

async function cached(t: import('node:test').TestContext) {
  const file=await readFile(new URL('../public/assets/lakeside-ship-v1/decks.bin',import.meta.url));
  assert.equal('sha256-'+createHash('sha256').update(file).digest('base64'),DECK_INTEGRITY);
  t.mock.method(globalThis,'fetch',async (url: string,{integrity}: {integrity:string})=>{
    assert.equal(integrity,DECK_INTEGRITY);
    assert.ok(url.startsWith('/assets/lakeside-ship-v1/decks.bin?v='));
    return new Response(file,{headers:{'Content-Length':String(file.length)}});
  });
  const loaded=required(await loadDecks(), 'loaded');
  assert.equal(loaded.bytes,file.length);
  return loaded.buffers;
}

test('deck archive matches every authored batch, pick index, vertex, bound and stencil',async t=>{
  const buffers=await cached(t),expected=deckBuffers();
  assert.equal(buffers.length,expected.length);
  const storage=buffers[0].index.buffer;
  for(const [i,b] of buffers.entries()) {
    const {bounds,mask,...batch}=b;
    for(const value of Object.values(batch)) if(ArrayBuffer.isView(value)) assert.equal(value.buffer,storage);
    assert.deepEqual(batch,expected[i],batch.key+' – run node scripts/prepare-ship-decks.ts');
    const g=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(batch.position,3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const {min,max}=required(g.boundingBox, 'bounds');
    assert.deepEqual(bounds,[...min,...max,required(g.boundingSphere, 'g.boundingSphere').radius]);
  }
  assert.deepEqual(required(buffers.find(b=>b.mask), 'mask batch').mask,cargoMaskPixels());
});

test('an absent or corrupt archive signals a procedural fallback',async t=>{
  for(const response of [new Response(null,{status:404}),new Response('damaged')]) {
    const mock=t.mock.method(globalThis,'fetch',async()=>response);
    assert.equal(await loadDecks(),null);
    mock.mock.restore();
  }
});

test('cancelling a partial deck build releases the installed batches and stencil',async t=>{
  const buffers=await cached(t);
  const geometry=t.mock.method(THREE.BufferGeometry.prototype, 'dispose');
  const masks=t.mock.method(THREE.DataTexture.prototype, 'dispose');
  const steps=buildDecks(THREE,{buffers,art:{surfaces:new THREE.Texture()}});
  let count=0;
  for (const _batch of steps) if (++count===2) break;
  assert.ok(geometry.mock.callCount()>0 && geometry.mock.callCount()<buffers.length);
  assert.equal(masks.mock.callCount(),1);
});
