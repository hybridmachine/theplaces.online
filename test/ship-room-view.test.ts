import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {shipDrawRanges} from '../public/space/ship/draw-ranges.ts';
import {belowSkylight,doorwayPlanes,withoutBottle} from '../public/space/ship/room-view.ts';
import {createLandmarks,SIGHTS,sightAngle} from '../public/space/ship/landmarks.ts';
import {toThree} from '../public/space/geometry.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {shipEyeToCabin,shipYawToCabin} from '../shared/lakeside-ship.ts';
import {ACTIONS} from '../shared/ship-plan.ts';
import {shipEye} from '../shared/ship-walk.ts';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {stubArt} from './stub-art.ts';

test('the three lookout marks aim through the masked bottle at the actual Sky Room pieces',t=>{
  const openings=viewOpenings(interior,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside=buildInterior(THREE,{interior,art:stubArt(),openings});
  inside.buildRest();
  inside.scene.updateMatrixWorld();
  const group=required(inside.scene.getObjectByName('furniture-sky-room'), 'group');
  const mask=withoutBottle(THREE,group), landmarks=createLandmarks(THREE,group);
  const atlas=new THREE.Texture();
  t.after(()=>{landmarks.dispose();mask.dispose();inside.dispose();atlas.dispose();});
  const eye=shipEye(required(ACTIONS.find(a=>a.id==='descend'), 'ACTIONS entry'));
  const camera=new THREE.PerspectiveCamera(68,1,.012,120);
  camera.position.set(...toThree(shipEyeToCabin(eye)));
  const ray=new THREE.Raycaster();
  const cast=()=>ray.intersectObject(inside.scene,true)[0];
  const sights={globe:'sky-floor-globe',eye:'telescope',wave:'sky-storm-painting'};
  for(const map of [null,atlas]) {
    if(map) inside.setExplorerAtlas(map);
    assert.equal(landmarks.storm,!!map);
    for(const [mark,id] of Object.entries(sights)) {
      if(!map && mark==='wave') continue;
      const {yaw,pitch}=sightAngle(eye,mark);
      camera.rotation.set(pitch,-shipYawToCabin(yaw),0,'YXZ');
      camera.zoom=map?3:1;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      ray.setFromCamera({x:0,y:0} as import('three').Vector2,camera);
      const target=new THREE.Vector3(...toThree(shipEyeToCabin(SIGHTS[mark])));
      assert.ok(ray.ray.distanceToPoint(target)<1e-5,mark);
      mask.draw(()=>{
        // Identify the original piece by vertex range. The mapped pass adds
        // turnings to the same batch, including a hinge over the telescope.
        const base=cast();
        assert.ok(group.userData.pieces.get(id).some(({mesh,first,count}: {mesh:string;first:number;count:number})=>
          group.getObjectByName(mesh)===base.object && required(base.face, 'base.face').a>=first && required(base.face, 'base.face').a<first+count),id);
        const hit=landmarks.draw(cast);
        assert.equal(hit.object,base.object,id);
        assert.ok(hit.point.distanceTo(base.point)<.025,id);
        if(mark==='wave') assert.ok(required(hit.uv, 'hit.uv').distanceTo(new THREE.Vector2(754/2048,1-443/2048))<1e-5);
      });
    }
  }
});

for (const indexed of [true,false]) test('exclude only miniature triangles, indexed = '+indexed, () => {
  const group = new THREE.Group(), ranges: {mesh:string;first:number;count:number}[] = [];
  group.userData.pieces = new Map([['sky-ship-bottle',ranges]]);
  for (const name of ['mixed','empty']) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(27),3));
    if (indexed) g.setIndex([8,7,6, 4,3,5, 0,1,2]);
    const mesh = new THREE.Mesh(g);
    mesh.name = name;
    group.add(mesh);
    ranges.push({mesh:name,first:name==='mixed'?3:0,count:name==='mixed'?3:9});
  }
  const [mixed,empty] = group.children, before = (mixed as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry, original = before.index;
  const mask = withoutBottle(THREE,group);
  assert.throws(() => mask.draw(() => {
    assert.equal((mixed as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.attributes.position,before.attributes.position);
    assert.deepEqual([...required((mixed as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.index, 'fixture').array],indexed?[8,7,6,0,1,2]:[0,1,2,6,7,8]);
    assert.equal(required((empty as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.index, 'fixture').count,0);
    throw new Error('interrupt');
  }), /interrupt/);
  mask.dispose();
  assert.equal((mixed as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry,before);
  assert.equal((mixed as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.index,original);
  assert.equal(before.attributes.position.count,9);
  ranges[0].count = 7;
  assert.throws(() => withoutBottle(THREE,group),RangeError);
});

test('actual Sky Room keeps pedestal, bell jar and ordinary ray hits after a failed draw', () => {
  const openings = viewOpenings(interior,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside = buildInterior(THREE,{interior,art:stubArt(),openings});
  inside.buildRest();
  inside.scene.updateMatrixWorld();
  const group = required(inside.scene.children.find((o: THREE.Object3D) => o.userData.pieces?.has('sky-ship-bottle')), 'group');
  const mask = withoutBottle(THREE,group);
  const ray = new THREE.Raycaster(new THREE.Vector3(1.25,4.9,-10.55),new THREE.Vector3(0,-1,0));
  const hits = () => ray.intersectObjects(group.children).map(h=>[h.object.name,h.faceIndex,h.distance]);
  const before = hits();
  assert.ok(before.length);
  const pieces = group.userData.pieces;
  assert.throws(() => mask.draw(() => {
    for (const id of ['sky-ship-bottle','sky-pedestal','sky-bell-jar']) {
      assert.ok(pieces.get(id).length);
      for (const {mesh,first,count} of pieces.get(id)) {
        const g = meshOf(group.getObjectByName(mesh)).geometry;
        const has = !g.index || g.index.array.some((i: number)=>i>=first && i<first+count);
        assert.equal(has,id!=='sky-ship-bottle',id+' '+mesh);
      }
    }
    assert.ok(hits().length < before.length);
    throw new Error('lost pass');
  }),/lost pass/);
  assert.equal(group.userData.pieces,pieces);
  mask.dispose();
  assert.deepEqual(hits(),before);
  inside.dispose();
});

test('the bottle eye preserves every ray through the nook doorway and falls open for an unknown exit',()=>{
  const eye=shipEyeToCabin([17,0,1.6]);
  const planes=required(doorwayPlanes(interior,eye), 'planes');
  const door=required(interior.openings.find(o=>o.rooms.includes('sky-room')), 'door');
  const inside=([a,d,z]: readonly number[])=>planes.every(([x,y,h,k])=>x*a+y*d+h*z+k>=-1e-8);
  for(const d of door.span) for(const z of [interior.floorRise,interior.floorRise+interior.doorHead]){
    const corner=[door.at,d,z];
    assert.ok(inside(corner));
    assert.ok(inside(corner.map((v,i)=>2*v-eye[i])));
    assert.ok(!inside([door.at,d,z+.01*(z===interior.floorRise?-1:1)]));
  }
  assert.equal(doorwayPlanes({...interior,openings:[...interior.openings,door]},eye),null);
  assert.equal(doorwayPlanes(interior,[door.at,9,4]),null);
});

test('the skylight excludes only ground below every ray and restores it even on a thrown draw',t=>{
  const roof={id:'sky-room',kind:'roof',centre:[0,0,5],anchor:[0,0,5],up:[0,1,0],half:[1,1]};
  const terrain=new THREE.Mesh(new THREE.BoxGeometry(2,1,2).translate(50,7,0));
  // A single high triangle may span the whole pane, even with all corners far away.
  const ridge=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([-50,8,0,50,8,-50,50,8,50],3)));
  ridge.name='ridges';
  t.after(()=>{for(const m of [terrain,ridge]) {m.geometry.dispose(); (m.material as THREE.Material).dispose();}});
  const draw=belowSkylight(THREE,{openings:[roof],yard:{parts:{terrain,hills:ridge}}});
  assert.throws(()=>draw([0,0,3],()=>{
    assert.equal(terrain.visible,false);
    assert.equal(ridge.visible,true);
    throw Error('window failure');
  }),/window failure/);
  assert.equal(terrain.visible,true);
  draw([0,0,5.1],()=>assert.equal(terrain.visible,true));
  terrain.visible=false;
  draw([0,0,3],()=>{});
  assert.equal(terrain.visible,false);
});

test('the roof skips low yard groups but preserves wind clearance and newly grown crops',t=>{
  const roof={id:'sky-room',kind:'roof',centre:[0,0,4],anchor:[0,0,5],up:[0,0,1],half:[1,1]};
  const part=(y: number)=>new THREE.Mesh(new THREE.BoxGeometry(1,1,1).translate(0,y,0));
  const lake=part(0),wall=part(1),garden=part(1),cover=part(3.45),tall=part(4);
  t.after(()=>{for(const m of [lake,wall,garden,cover,tall]) {m.geometry.dispose();(m.material as THREE.Material).dispose();}});
  const draw=belowSkylight(THREE,{openings:[roof],yard:{parts:{lake,wall,garden,cover}}});
  wall.visible=false;
  assert.throws(()=>draw([0,0,2],()=>{
    assert.equal(lake.visible,false);
    assert.equal(garden.visible,false);
    assert.equal(cover.visible,true);
    throw Error('draw failed');
  }),/draw failed/);
  assert.equal(lake.visible,true);
  assert.equal(garden.visible,true);
  assert.equal(wall.visible,false);
  garden.geometry.dispose();
  garden.geometry=tall.geometry.clone();
  draw([0,0,2],()=>assert.equal(garden.visible,true));
  draw([0,0,3.1],()=>assert.equal(lake.visible,true));
});

test('ship batches retain index order, follow changing positions and leave the chain payout alone',t=>{
  const group=new THREE.Group(),camera=new THREE.PerspectiveCamera(70,1,.1,40);
  const mesh=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([0,0,-2,1,0,-2,0,1,-2, 0,0,2,1,0,2,0,1,2],3)));
  const faces=(n: number)=>Array.from({length:n*3},(_,i)=>i%3);
  const first=faces(512),last=faces(500).map(n=>n+3);
  mesh.geometry.setIndex([...first,...last]);
  const chain=new THREE.Mesh(mesh.geometry.clone(),mesh.material);
  chain.userData.shipPart='bowChain';
  chain.geometry.setDrawRange(0,90);
  group.add(mesh,chain);
  t.after(()=>{chain.geometry.dispose();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();});
  const update=shipDrawRanges(THREE,group);
  const visible=()=>Array.from(required(mesh.geometry.index, 'mesh.geometry.index').array.slice(0,mesh.geometry.drawRange.count));
  update(camera,false);
  assert.deepEqual(visible(),first);
  camera.rotation.y=Math.PI;
  camera.updateMatrixWorld();
  update(camera,false);
  assert.deepEqual(visible(),last);
  const p=mesh.geometry.attributes.position;
  for(let i=3;i<6;i++)p.setZ(i,-3);
  p.needsUpdate=true;
  update(camera,false);
  assert.equal(mesh.geometry.drawRange.count,0);
  update(camera,true);
  assert.deepEqual(visible(),[...first,...last]);
  assert.deepEqual(chain.geometry.drawRange,{start:0,count:90});
});

test('the roof cone follows the carried eye and keeps smoke touching the glass in view',t=>{
  const roof={id:'sky-room',kind:'roof',centre:[0,0,5],anchor:[10,0,7],up:[0,1,0],across:[1,0,0],half:[1,1],turn:Math.PI/2};
  const scene=new THREE.Scene(),smoke=new THREE.Group();
  smoke.name='hearth-smoke';
  scene.add(smoke);
  const g=new THREE.PlaneGeometry(2,2),m=new THREE.MeshBasicMaterial();
  t.after(()=>{g.dispose();m.dispose();});
  for(const x of [0,2.1,4]) {
    const puff=new THREE.Mesh(g,m);
    puff.position.set(10,9,-x);
    puff.scale.setScalar(.15);
    smoke.add(puff);
  }
  const draw=belowSkylight(THREE,{openings:[roof],scene,yard:{parts:{}}});
  const shown=()=>smoke.children.map(p=>p.visible);
  assert.throws(()=>draw([0,0,3],()=>{
    assert.deepEqual(shown(),[true,true,false]);
    throw Error('interrupted');
  }),/interrupted/);
  assert.deepEqual(shown(),[true,true,true]);
  draw([-2,0,3],()=>assert.equal(smoke.children[2].visible,true));
});
test('trees outside the skylight clear the draw, with a margin for leaves and crossing triangles',t=>{
  const roof={id:'sky-room',kind:'roof',centre:[0,0,5],anchor:[0,0,5],up:[0,1,0],across:[1,0,0],half:[1,1],turn:0};
  const oak=new THREE.Group(),material=new THREE.MeshBasicMaterial();
  const card=(xyz: readonly number[])=>{
    const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    const mesh=new THREE.Mesh(g,material);
    oak.add(mesh);
    t.after(()=>g.dispose());
    return mesh;
  };
  t.after(()=>material.dispose());
  // At height 7, two metres above the glass, the cone reaches x = 2.
  const outside=card([3,7,0,4,7,0,3,7,1]);
  const edge=card([2.01,7,0,3,7,1,3,7,0]);
  const crossing=card([-4,7,0,4,7,0,0,7,5]);
  const draw=belowSkylight(THREE,{openings:[roof],yard:{parts:{oak}}});
  draw([0,0,3],()=>{
    assert.equal(outside.visible,false);
    assert.equal(edge.visible,true);
    assert.equal(crossing.visible,true);
  });
  assert.equal(outside.visible,true);
  draw([-2,0,3],()=>assert.equal(outside.visible,true));
});
