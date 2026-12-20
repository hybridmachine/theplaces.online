import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {withoutBottle} from '../public/space/ship/room-view.js';
import {createLandmarks,SIGHTS,sightAngle} from '../public/space/ship/landmarks.js';
import {toThree} from '../public/space/geometry.js';
import {buildInterior} from '../public/space/interior/index.js';
import {shipEyeToCabin,shipYawToCabin} from '../shared/lakeside-ship.js';
import {ACTIONS} from '../shared/ship-plan.js';
import {shipEye} from '../shared/ship-walk.js';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.js';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.js';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.js';
import {viewOpenings} from '../shared/window-views.js';
import {stubArt} from './stub-art.js';

test('the three lookout marks aim through the masked bottle at the actual Sky Room pieces',t=>{
  const openings=viewOpenings(interior,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside=buildInterior(THREE,{interior,art:stubArt(),openings});
  inside.buildRest();
  inside.scene.updateMatrixWorld();
  const group=inside.scene.getObjectByName('furniture-sky-room');
  const mask=withoutBottle(THREE,group), landmarks=createLandmarks(THREE,group);
  const atlas=new THREE.Texture();
  t.after(()=>{landmarks.dispose();mask.dispose();inside.dispose();atlas.dispose();});
  const eye=shipEye(ACTIONS.find(a=>a.id==='descend'));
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
      ray.setFromCamera({x:0,y:0},camera);
      const target=new THREE.Vector3(...toThree(shipEyeToCabin(SIGHTS[mark])));
      assert.ok(ray.ray.distanceToPoint(target)<1e-5,mark);
      mask.draw(()=>{
        // Identify the original piece by vertex range. The mapped pass adds
        // turnings to the same batch, including a hinge over the telescope.
        const base=cast();
        assert.ok(group.userData.pieces.get(id).some(({mesh,first,count})=>
          group.getObjectByName(mesh)===base.object && base.face.a>=first && base.face.a<first+count),id);
        const hit=landmarks.draw(cast);
        assert.equal(hit.object,base.object,id);
        assert.ok(hit.point.distanceTo(base.point)<.025,id);
        if(mark==='wave') assert.ok(hit.uv.distanceTo(new THREE.Vector2(754/2048,1-443/2048))<1e-5);
      });
    }
  }
});

for (const indexed of [true,false]) test('exclude only miniature triangles, indexed = '+indexed, () => {
  const group = new THREE.Group(), ranges = [];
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
  const [mixed,empty] = group.children, before = mixed.geometry, original = before.index;
  const mask = withoutBottle(THREE,group);
  assert.throws(() => mask.draw(() => {
    assert.equal(mixed.geometry.attributes.position,before.attributes.position);
    assert.deepEqual([...mixed.geometry.index.array],indexed?[8,7,6,0,1,2]:[0,1,2,6,7,8]);
    assert.equal(empty.geometry.index.count,0);
    throw new Error('interrupt');
  }), /interrupt/);
  mask.dispose();
  assert.equal(mixed.geometry,before);
  assert.equal(mixed.geometry.index,original);
  assert.equal(before.attributes.position.count,9);
  ranges[0].count = 7;
  assert.throws(() => withoutBottle(THREE,group),RangeError);
});

test('actual Sky Room keeps pedestal, bell jar and ordinary ray hits after a failed draw', () => {
  const openings = viewOpenings(interior,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside = buildInterior(THREE,{interior,art:stubArt(),openings});
  inside.buildRest();
  inside.scene.updateMatrixWorld();
  const group = inside.scene.children.find(o => o.userData.pieces?.has('sky-ship-bottle'));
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
        const g = group.getObjectByName(mesh).geometry;
        const has = !g.index || g.index.array.some(i=>i>=first && i<first+count);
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
