import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {assemble} from '../public/space/ship/index.ts';

test('boarding measures active assembly time separately from delays between tasks',async t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  function* build() {
    for(let i=0;i<4;i++) { now+=2.5; yield; }
    now++;
    return 'ready';
  }
  const metrics: Record<string,number>={};
  assert.equal(await assemble(build(),()=>{now+=100;return true;},metrics),'ready');
  assert.equal(metrics.slices,3);
  assert.equal(metrics.build,11);
  assert.equal(metrics.maxSlice,5);
});

test('cancel between tasks unwinds a partially built visit',async t=>{
  let live=true,released=0;
  t.mock.method(performance,'now',()=>live?0:5);
  function* build() {
    try {
      live=false;
      yield;
      assert.fail('cancelled construction resumed');
    } finally { released++; }
  }
  assert.equal(await assemble(build(),()=>live,{}),null);
  assert.equal(released,1);
});

test('a late shader diagnostic only drops the owner of a failed program',async t=>{
  const {SpaceView}=await import('../public/space/space-view.ts');
  const program={cacheKey:'basic,interior-light-1-ship-receivers'};
  const owner=new THREE.MeshBasicMaterial(),programs=new Map([[program.cacheKey,program]]);
  const renderer={info:{programs:[program]},properties:{get:(m: object)=>m===owner?{programs}:{}}};
  const group=(material: THREE.Material)=>({
    lit:true,scene:new THREE.Mesh(new THREE.BufferGeometry(),material),
    fallBack(){this.lit=false;}
  });
  const cabin=group(new THREE.MeshBasicMaterial()),decks=group(owner),rig=group(new THREE.MeshBasicMaterial());
  const view={lightChecked:false,inside:cabin,renderer,aboard:true,checkLight:SpaceView.prototype.checkLight};
  t.mock.method(console,'warn',()=>{});
  view.checkLight();
  assert.equal(view.lightChecked,true);
  Object.assign(program,{diagnostics:{runnable:false}});
  view.checkLight();
  view.checkLight(decks);
  view.checkLight(rig);
  assert.deepEqual([cabin.lit,decks.lit,rig.lit],[true,false,true]);
});
