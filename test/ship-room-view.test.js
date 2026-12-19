import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {withoutBottle} from '../public/space/ship/room-view.js';
import {buildInterior} from '../public/space/interior/index.js';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.js';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.js';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.js';
import {viewOpenings} from '../shared/window-views.js';
import {stubArt} from './stub-art.js';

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
