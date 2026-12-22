import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildDecks,deckBuffers} from '../public/space/ship/decks.js';
import {DECK_INTEGRITY,loadDecks} from '../public/space/ship/deck-archive.js';
import {cargoMaskPixels} from '../public/space/ship/cargo.js';

async function cached(t) {
  const file=await readFile(new URL('../public/assets/lakeside-ship-v1/decks.bin',import.meta.url));
  assert.equal('sha256-'+createHash('sha256').update(file).digest('base64'),DECK_INTEGRITY);
  t.mock.method(globalThis,'fetch',async (url,{integrity})=>{
    assert.equal(integrity,DECK_INTEGRITY);
    assert.ok(url.startsWith('/assets/lakeside-ship-v1/decks.bin?v='));
    return new Response(file,{headers:{'Content-Length':file.length}});
  });
  const loaded=await loadDecks();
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
    assert.deepEqual(batch,expected[i],batch.key+' – run node scripts/prepare-ship-decks.mjs');
    const g=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(batch.position,3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const {min,max}=g.boundingBox;
    assert.deepEqual(bounds,[...min,...max,g.boundingSphere.radius]);
  }
  assert.deepEqual(buffers.find(b=>b.mask).mask,cargoMaskPixels());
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
  let geometry=0,masks=0;
  class BufferGeometry extends THREE.BufferGeometry {
    dispose() { super.dispose(); geometry++; }
  }
  class DataTexture extends THREE.DataTexture {
    dispose() { super.dispose(); masks++; }
  }
  const steps=buildDecks({...THREE,BufferGeometry,DataTexture},{buffers,art:{surfaces:new THREE.Texture()}});
  steps.next();
  steps.next();
  steps.return();
  assert.ok(geometry>0 && geometry<buffers.length);
  assert.equal(masks,1);
});
