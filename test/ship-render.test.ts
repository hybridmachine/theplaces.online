import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks, deckBuffers, hullHalfWidth} from '../public/space/ship/decks.ts';
import {toThree} from '../public/space/geometry.ts';
import {deckHeight, FLIGHTS, GUARD, OPENINGS, STEPS, DESTINATIONS, ACTIONS} from '../shared/ship-plan.ts';
import {shipEye} from '../shared/ship-walk.ts';

function build(t: import('node:test').TestContext){
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  decks.scene.updateMatrixWorld();
  return decks;
}

const vector=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
function first(decks: ReturnType<typeof createDecks>,eye: readonly number[],dir: readonly number[]) {
  const ray=new THREE.Raycaster(vector(eye),vector(dir).normalize());
  return ray.intersectObjects(decks.scene.children,false)[0];
}
function aim(decks: ReturnType<typeof createDecks>,pose: import('../shared/ship-walk.ts').ShipPose,allVisible: boolean=false) {
  const camera=new THREE.PerspectiveCamera(68,1.5,.04,120);
  camera.rotation.set(pose.pitch,-pose.yaw,0,'YXZ');
  camera.position.copy(vector(shipEye(pose)));
  camera.updateMatrixWorld();
  decks.update({pose,camera,allVisible});
  return camera;
}

// Two hits at the same depth can trade places as the view moves. Aim off
// triangle diagonals and test the first exposed face, including both finishes.
function singleFace(decks: ReturnType<typeof createDecks>,point: readonly number[],offset: readonly number[],label: string) {
  const target=vector(point), delta=vector(offset);
  const eye=target.clone().add(delta);
  const ray=new THREE.Raycaster(eye,target.clone().sub(eye).normalize());
  const [front,next]=ray.intersectObjects(decks.scene.children,false);
  assert.ok(front && front.point.distanceTo(target)<1e-5,label+' missing face');
  assert.ok(!next || next.distance-front.distance>1e-5,label+' competing faces');
  return front;
}

test('each finished jamb, header and hatch sill has one visible lining from either approach',t=>{
  const decks=build(t);
  const openings=OPENINGS.filter(o=>o.kind==='door'||o.kind==='serving');
  assert.equal(openings.length,12);
  for(const o of openings) {
    const {s0:a,s1:b,p0:p,p1:q,h,height}=o, cross=b-a<q-p;
    const axes=(u: number,v: number,z: number)=>cross?[u,v,z]:[v,u,z];
    const centre=cross?(a+b)/2:(p+q)/2, lo=cross?p:a, hi=cross?q:b;
    for(const side of [-1,1]) {
      // Start between the hatch and the teapot on the galley side.
      const along=o.kind==='serving' && side===1 ? .30 : side*.64;
      for(const edge of [-1,1]) {
        const v=edge<0?lo:hi;
        for(const z of [.123,.416,.804,height-.53,height-.14]) {
          const hit=singleFace(decks,axes(centre+.013,v,h+z),axes(along,-edge*.38,.06),o.id+' jamb '+z);
          assert.ok(!(hit.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.map,o.id+' exposed wall boards');
        }
      }
      const v=lo+.43*(hi-lo);
      singleFace(decks,axes(centre-.014,v,h+height),axes(along,.02,-.43),o.id+' header');
      if(o.kind==='serving') singleFace(decks,axes(centre+.011,v,h),axes(along,.03,.48),'sill');
    }
  }
});

test('step edges, risers and the underside of each grating have unambiguous depth',t=>{
  const decks=build(t);
  for(const {s,before,after} of STEPS) {
    const inset=.005*Math.sign(after-before);
    singleFace(decks,[s+inset,-1.21,Math.max(before,after)+.003],[.14,.17,.45],'step cap');
  }
  for(const f of FLIGHTS) {
    const d=Math.sign(f.s1-f.s0), p=f.p0+.42;
    for(const t of f.treads) {
      const nose=d>0?t.s1:t.s0;
      singleFace(decks,[nose,p,t.h-.038],[d*.16,.03,.11],f.id+' tread edge');
      singleFace(decks,[nose,p,t.h-.102],[d*.16,.03,.11],f.id+' riser');
    }
  }
  for(const o of OPENINGS.filter(o=>o.kind==='grating')) {
    const s=o.s0+(o.s1-o.s0)/Math.ceil((o.s1-o.s0)/.17);
    const p=o.p0+(o.p1-o.p0)/Math.ceil((o.p1-o.p0)/.17);
    singleFace(decks,[s+.004,p-.003,o.h-.095],[.14,.23,-.56],o.id);
  }
});

test('companionways have open frames, two fitted stringers and a recessed underside',t=>{
  const decks=build(t);
  for(const f of FLIGHTS) {
    const d=Math.sign(f.s1-f.s0), floor=deckHeight(f.bottom,f.s1), centre=(f.p0+f.p1)/2;
    const rake=(x: number)=>f.treads[0].h-.075-x*f.rise/f.going;
    for(const x of [.37,1.1,1.83]) {
      const s=f.s0+d*x;
      singleFace(decks,[s,centre,rake(x)-.045],[.012,.02,-.25],f.id+' underside');
      for(const side of [-1,1]) {
        const edge=side<0?f.p0:f.p1;
        const through=first(decks,[s,edge+side*.045,floor+.29],[0,-side,0]);
        assert.ok(!through || through.distance>f.p1-f.p0+.09,f.id+' closed side');
        singleFace(decks,[s,edge-side*.065,rake(x)-.17],[.01,0,-.21],f.id+' beam');
        singleFace(decks,[s,edge-side*.018,rake(x)-.11],[d*.16,side*.09,-.113],f.id+' inlay');
      }
    }
    const back=first(decks,[f.s0-d*.09,centre,floor+.61],[d,0,0]);
    assert.ok(!back || back.distance>1.5,f.id+' closed back');
    for(const side of [-1,1]) {
      const edge=side<0?f.p0:f.p1;
      const post=f.s0+d*.063;
      for(const z of [floor+.003,floor+.115,rake(.063)-.173]) {
        singleFace(decks,[post,edge-side*.034,z],[0,side*.07,0],f.id+' post');
      }
      singleFace(decks,[f.s0+d*.32,edge-side*.04,floor+1.31],[0,side*.08,0],f.id+' knee');
      const foot=f.s0+d*(rake(0)-floor-.17)*f.going/f.rise;
      singleFace(decks,[foot-d*.012,edge-side*.06,floor],[0,0,.005],f.id+' foot');
      for(const t of f.treads) {
        const s=(t.s0+t.s1)/2;
        singleFace(decks,[s,edge-side*.018,t.h-.081],[0,side*.065,0],f.id+' tread bearing '+s+' '+side);
      }
    }
  }
});

test('each descending grip clears the deck posts, waist rail and lip on both sides',t=>{
  const decks=build(t);
  for(const f of FLIGHTS) {
    const d=Math.sign(f.s1-f.s0),top=deckHeight(f.top,f.s0);
    for(const side of [-1,1]) {
      const edge=side<0?f.p0:f.p1;
      // These stations include the old waist-rail crossing, first upright
      // and deck edge. A vertical probe beside the grip must reach the tread.
      for(const u of [.405,.765,1.02,1.53,2.295]) {
        const s=f.s0+d*u, h=deckHeight(f.id,s), label=f.id+' '+side+' at '+u;
        singleFace(decks,[s,edge-side*.031,h+.89],[0,0,.15],label+' handrail');
        const gap=first(decks,[s,edge-side*.005,top+1.1],[0,0,-1]);
        assert.equal(gap?.object.userData.shipSurface,f.id,label+' obstructed gap');
        const guard=first(decks,[s,edge+side*GUARD/2,top+1.1],[0,0,-1]);
        assert.ok(guard && guard.point.y>top+.94,label+' missing deck rail');
      }
      // Probe just above the tread and just below the grip. Each spindle
      // must reach both ends, including the downhill side of the joint.
      for(let i=2;i<f.treads.length-1;i+=2) {
        const tread=f.treads[i],s=(tread.s0+tread.s1)/2+d*.009;
        for(const z of [tread.h+.003,deckHeight(f.id,s)+.832]) {
          singleFace(decks,[s,edge-side*.046,z],[0,-side*.1,0],f.id+' spindle '+i);
        }
      }
    }
  }
});

test('ship deck and companionway picks agree with all 48 finished tread heights and clear widths', t=>{
  const decks=build(t);
  for(const f of FLIGHTS) for (const tread of f.treads) {
    const s=(tread.s0+tread.s1)/2;
    for(const p of [f.p0+.055,(f.p0+f.p1)/2,f.p1-.055]){
      const eye=[s,p,deckHeight(f.id,s)+1.6];
      const hit=first(decks,eye,[0,0,-1]);
      assert.equal(hit?.object.userData.shipSurface,f.id);
      assert.ok(Math.abs(hit.point.y-tread.h)<1e-5);
      const above=first(decks,eye,[0,0,1]);
      assert.ok(!above || above.distance>=.5, f.id+' blocked overhead');
    }
  }
  for(const pose of DESTINATIONS) {
    const hit=first(decks,shipEye(pose),[0,0,-1]);
    assert.equal(hit?.object.userData.shipSurface,pose.surface,pose.name);
  }
});

test('open grilles, five stern lights and serving hatch give real sight lines while the well stays sealed',t=>{
  const decks=build(t);
  for(const o of OPENINGS.filter(o=>o.kind==='grating')){
    const hit=first(decks,[o.s0+.08,o.p0+.08,o.h+.5],[0,0,-1]);
    assert.ok(hit && hit.point.y<o.h-.2);
    const bar=first(decks,[o.s0,o.p0+.06,o.h+.5],[0,0,-1]);
    assert.equal(bar.object.userData.shipSurface,o.surface);
  }
  for(const p of [-1.92,-.96,0,.96,1.92]) assert.equal(first(decks,[.46,p,-.95],[-1,0,0]),undefined);
  for(const s of [1,-1]){
    const p=first(decks,[23+s*.55,3.06,-1.05],[-s,0,0]);
    assert.ok(!p || p.distance>1.2);
  }
  const lens=first(decks,[35,0,-4],[0,0,-1]);
  assert.ok(lens && lens.point.y< -4.9 && !lens.object.userData.shipSurface);
  for (const sign of [-1,1]) {
    const h=first(decks,[36.1,0,-4.14],[0,sign,0]);
    assert.ok(Math.abs(h.distance-hullHalfWidth(36.1,-4.14))<.01);
  }
});

test('visibility traverses portals both ways, keeps both landings and agrees with all-visible picks',t=>{
  const decks=build(t);
  const passes: [import('../shared/ship-walk.ts').ShipPose | undefined, string][]=[
    [ACTIONS.find(a=>a.id==='serve'),'08'],
    [{surface:'living',position:[22.6,3],yaw:Math.PI/2,pitch:-.1},'09'],
    [{surface:'weather',position:[20.55,2],yaw:Math.PI/2,pitch:-1.18},'08'],
    [{surface:'living',position:[20,-2.65],yaw:-Math.PI/2,pitch:-1.17},'12'],
  ] as const;
  for (const [pose,id] of passes){
    aim(decks,required(pose, 'pose'));
    assert.ok(decks.visible.includes(id),id);
  }
  for (const o of OPENINGS.filter(o=>o.kind==='stair')){
    aim(decks,{surface:o.id,position:[(o.s0+o.s1)/2,(o.p0+o.p1)/2],yaw:0,pitch:-.4});
    for(const id of [o.from,o.to]) assert.ok(decks.visible.includes(id),id);
  }
  let culled=0;
  for(const candidate of [...DESTINATIONS,...passes.map(p=>p[0])]) {
    const pose=required(candidate,'ship pose');
    const camera=aim(decks,required(pose, 'pose'));
    // Compare the same hardware settings. Inactive tracings and samples
    // stay put away even when the room visibility filter is disabled.
    const fitted=decks.scene.children.filter((m: THREE.Object3D)=>!m.userData.hidden);
    culled+=fitted.filter((m: THREE.Object3D)=>!m.visible).length;
    for(const x of [-.7,0,.7]) for (const y of [-.55,0,.55]){
      const ray=new THREE.Raycaster();
      ray.setFromCamera({x,y} as import('three').Vector2,camera);
      // Raycaster can hit invisible meshes. A nearest surface must always be drawn.
      const hit=ray.intersectObjects(fitted,false)[0];
      assert.ok(!hit||hit.object.visible,('name' in pose ? String(pose.name) : pose.surface)+' '+hit?.object.name);
    }
  }
  assert.ok(culled>0);
  aim(decks,DESTINATIONS[0],true);
  assert.ok(decks.scene.children.every((m: THREE.Object3D)=>m.visible===!m.userData.hidden));
});

test('ship room batches retain vertex lighting, flat fallback and release geometry, map and both material sets',t=>{
  const decks=build(t),objects=decks.scene.children.map(meshOf);
  const disposed=new Set();
  const observe=(o: THREE.Material | THREE.Texture | THREE.BufferGeometry)=>o.addEventListener('dispose',()=>disposed.add(o));
  const textured=required(objects.find(o=>o.material.map)?.material.map,'deck texture');
  observe(textured);
  const materials=new Set<THREE.Material>(objects.map(o=>o.material));
  for (const m of materials) observe(m);
  for(const mesh of objects) {
    const g=mesh.geometry;
    observe(g);
    for(const a of ['light','spill','normal','uv','color']) {
      assert.equal(g.attributes[a].count,g.attributes.position.count);
      assert.ok(g.attributes[a].array.every(Number.isFinite));
    }
  }
  const count=objects.length;
  decks.fallBack(); decks.fallBack();
  assert.ok(!decks.lit);
  assert.equal(disposed.size,materials.size);
  const flat=new Set<THREE.Material>(objects.map(o=>o.material));
  for(const m of flat) observe(m);
  decks.dispose();
  assert.equal(disposed.size,materials.size+flat.size+1+count);
  assert.equal(decks.scene.children.length,0);
});

test('two visits can share a deck template without carrying over any hardware changes',t=>{
  const buffers=deckBuffers();
  const first=createDecks(THREE,{buffers}),second=createDecks(THREE,{buffers});
  t.after(()=>{ first.dispose(); second.dispose(); });
  const part=(decks: ReturnType<typeof createDecks>,id: string)=>meshOf(decks.scene.children.find((m: THREE.Object3D)=>m.userData.shipPart===id));
  const chain=part(second,'bowChain');
  const initial=chain.geometry.drawRange.count;
  const fish=part(second,'bowFish').geometry.attributes.position;
  const rest=fish.array.slice();
  first.update({motionSeconds:3,actions:{anchor:1,crates:[1,1,1],stencil:2}});
  assert.notEqual(part(first,'bowChain').geometry.drawRange.count,initial);
  assert.equal(chain.geometry.drawRange.count,initial);
  assert.notDeepEqual(part(first,'bowFish').geometry.attributes.position.array,rest);
  assert.deepEqual(fish.array,rest);
  for(const b of buffers) {
    const mesh=meshOf(first.scene.getObjectByName('ship/'+b.key));
    const other=meshOf(second.scene.getObjectByName('ship/'+b.key));
    if(b.part && b.part!=='detail') {
      for(const name of ['position','color','uv'] as const) {
        assert.notEqual(mesh.geometry.attributes[name].array,b[name],b.key);
        assert.notEqual(mesh.geometry.attributes[name].array,other.geometry.attributes[name].array,b.key);
      }
    } else assert.equal(mesh.geometry.attributes.position.array,b.position);
  }
});

test('a raised shutter remains pickable over the stern even when the cabin is hidden',t=>{
  const decks=build(t),pose={surface:'weather',position:[.95,1.9],yaw:-Math.PI/2,pitch:-.801563};
  const camera=aim(decks,pose);
  decks.scene.updateMatrixWorld();
  const ray=new THREE.Raycaster();
  ray.setFromCamera({x:0,y:0} as import('three').Vector2,camera);
  const hit=ray.intersectObjects(decks.scene.children.filter((m: THREE.Object3D)=>m.visible),false)[0];
  assert.equal(hit.object.userData.shipPart,'shutter4');
  aim(decks,pose,true);
  assert.equal(ray.intersectObjects(decks.scene.children.filter((m: THREE.Object3D)=>m.visible),false)[0].object,hit.object);
});
