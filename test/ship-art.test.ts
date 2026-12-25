import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SHIP_ART,shipArtPath,shipCell} from '../shared/lakeside-ship-art.ts';
import {loadShipArt} from '../public/space/ship/art.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {STORM_REPLY} from '../public/space/ship/landmarks.ts';
import {toThree} from '../public/space/geometry.ts';

test('the ship art is bounded, reproducible and inset from the edges of each plate',async()=>{
  const base=new URL('../public'+SHIP_ART.root,import.meta.url);
  const manifest=JSON.parse(await readFile(new URL('export.json',base),'utf8'));
  assert.deepEqual(manifest.cells,SHIP_ART.cells);
  assert.equal(manifest.seed,SHIP_ART.seed);
  assert.equal(manifest.license,'MIT');
  for(const tier of ['full','plain']){
    let total=0,resident=0;
    for(const slot of Object.keys(SHIP_ART.cells)){
      const file=required(shipArtPath(slot,tier).split('/').pop(), 'file'), entry=manifest.files[file.split('.')[0]];
      const data=await readFile(new URL(file,base));
      assert.equal(data.toString('ascii',8,12),'WEBP');
      if(data.toString('ascii',12,16)==='VP8X') {
        assert.equal(data.readUIntLE(24,3)+1,entry.width);
        assert.equal(data.readUIntLE(27,3)+1,entry.height);
      } else {
        assert.equal(data.readUInt16LE(26)&0x3fff,entry.width);
        assert.equal(data.readUInt16LE(28)&0x3fff,entry.height);
      }
      assert.equal(createHash('sha256').update(data).digest('hex'),entry.sha256);
      assert.equal(data.length,entry.bytes);
      total+=data.length;
      resident+=entry.width*entry.height*4*4/3;
    }
    assert.ok(total<SHIP_ART.budget);
    assert.ok(resident<(tier==='full'?80:32)*1024*1024);
  }
  for(const cells of [SHIP_ART.cells.fittings,SHIP_ART.cells.papers])for(const [i,name] of cells.entries()){
    for(const u of [0,1])for(const v of [0,1]){
      const [x,y]=shipCell(name,u,v);
      for(const t of [x-i%2*.5,1-y-Math.floor(i/2)*.5]){
        assert.ok(t>=32/2048 && t<=.5-32/2048);
      }
    }
  }
});

test('art loss is isolated per texture, and the one owner releases surviving sheets',async()=>{
  let released=0;
  class TextureLoader extends THREE.TextureLoader {
    override async loadAsync(file: string) {
      if(file.includes('papers'))throw new Error('missing sheet');
      const texture=new THREE.Texture();
      texture.addEventListener('dispose',()=>{released++;});
      return texture;
    }
  }
  const art=await loadShipArt({...THREE,TextureLoader},'plain');
  assert.equal(art.papers,undefined);
  assert.equal(required(art.surfaces, 'art.surfaces').wrapS,THREE.RepeatWrapping);
  assert.equal(required(art.surfaces, 'art.surfaces').wrapT,THREE.RepeatWrapping);
  assert.ok(art.fittings);
  art.dispose();art.dispose();
  assert.equal(released,2);
});

test('shutters operate independently, and the signal, lamp and glass follow their private values even on flat fallback',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const mesh=(id: string)=>meshOf(decks.scene.children.find((m: THREE.Object3D)=>m.userData.shipPart===id));
  const blocked=(i: number)=>new THREE.Raycaster(new THREE.Vector3(.32,-.95,1.92-.96*i),new THREE.Vector3(-1,0,0))
    .intersectObjects(decks.scene.children).length>0;
  const update=(actions: Partial<ReturnType<typeof import('../shared/ship-actions.ts').shipActions>>)=>{
    decks.update({actions});
    decks.scene.updateMatrixWorld();
  };
  const home=mesh('weight').position.x;
  // The lantern and seated eyes must see the painted reply through real,
  // different lights. The shade, cushions and mullions must stay clear.
  const sightline=(eye: readonly number[])=>{
    const origin=new THREE.Vector3(...toThree(eye));
    const direction=new THREE.Vector3(...toThree(STORM_REPLY)).sub(origin).normalize();
    const hit=new THREE.Raycaster(origin,direction).intersectObjects(decks.scene.children)[0];
    return hit?.object.userData.shipPart;
  };
  const seat=[.8,.44,-1.2],signal=[1.22,1.06,-1.15];
  update({shutters:[0,1,1,0,1],lamp:1,glass:true});
  assert.deepEqual([0,1,2,3,4].map(blocked),[true,false,false,true,false]);
  assert.equal(sightline(signal),undefined);
  assert.equal(sightline(seat),'shutter3');
  const intensity=mesh('wick').geometry.attributes.color.getX(0);
  assert.ok(intensity>1);
  assert.ok(mesh('shade').rotation.y<0);
  assert.ok(mesh('weight').position.x<home);
  decks.fallBack();
  update({shutters:[1,0,0,1,1],lamp:0,glass:false});
  assert.deepEqual([0,1,2,3,4].map(blocked),[false,true,true,false,false]);
  assert.ok(mesh('wick').geometry.attributes.color.getX(0)<.1);
  assert.equal(Math.abs(mesh('shade').rotation.y),0);
  assert.equal(mesh('weight').position.x,home);
  update({shutters:[1,1,1,1,0]});
  assert.equal(sightline(seat),undefined);
  assert.equal(sightline(signal),'shutter4');
});

test('a tier drop replaces each full texture once and cannot revive a disposed visit',async()=>{
  let smallRequests=0;
  class TextureLoader extends THREE.TextureLoader {
    override async loadAsync(src: string) {
      if(src.includes('-small')){
        smallRequests++;
        if(src.includes('papers')) throw Error('missing small sheet');
      }
      return new THREE.Texture({src} as HTMLImageElement);
    }
  }
  const art=await loadShipArt({...THREE,TextureLoader});
  const wood=required(art.surfaces, 'wood');
  let releases=0;
  wood.addEventListener('dispose',()=>releases++);
  await Promise.all([art.reduce(),art.reduce()]);
  assert.equal(smallRequests,3);
  assert.equal(releases,1);
  assert.equal(wood,art.surfaces);
  assert.equal(wood.image.src,shipArtPath('surfaces','light'));
  assert.equal(wood.wrapS,THREE.RepeatWrapping);
  assert.equal(required(art.papers, 'art.papers').image.src,shipArtPath('papers','full'));
  art.dispose();
  assert.equal(releases,2);
  const second=await loadShipArt({...THREE,TextureLoader});
  const pending=second.reduce();
  second.dispose();
  await pending;
  assert.equal(required(second.surfaces, 'second.surfaces').image.src,shipArtPath('surfaces','full'));
});
