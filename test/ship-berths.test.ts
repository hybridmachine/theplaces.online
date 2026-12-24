import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {restView,starPositions} from '../public/space/ship/berths.ts';
import {shipAction,shipActions,mooredControls} from '../shared/ship-actions.ts';
import {shipEye} from '../shared/ship-walk.ts';

test('the door sees the same seven lit holes above the empty berth',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const point=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
  const at=(from: readonly number[],to: readonly number[],parts: THREE.Object3D[]=decks.scene.children)=>new THREE.Raycaster(point(from),point(to).sub(point(from)).normalize())
    .intersectObjects(parts)[0];
  for(const position of [[24.5,-1.35],[25.61,-2.4]]) {
    const eye=shipEye({surface:'living',position});
    for(const star of starPositions) {
      const hit=at(eye,star);
      assert.equal(hit.object.userData.shipPart,'berth-lamp',star.join());
      assert.ok(hit.distance>point(eye).distanceTo(point(star))+.06);
    }
  }
  // Sample from between the two cloths, clear of the lamp and trunks.
  const parts=decks.scene.children.filter((o: THREE.Object3D)=>o.userData.shipRoom==='10');
  const [s,,h]=restView;
  const troughs=[1,-1].map(dir=>{
    const hits=Array.from({length:33},(_,i)=>{
      const p=-3.84+i*.02;
      return at([s,p,h],[s,p,h+dir],parts)?.point;
    }).filter(v=>v && v.y> -2);
    return hits.sort((a,b)=>a.y-b.y)[0];
  });
  assert.ok(troughs[0].z-troughs[1].z>.2);
});

test('the lying eye clears both tiers and sees the lamp only through the seven cut stars',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const parts=decks.scene.children.filter((o: THREE.Object3D)=>o.userData.shipRoom==='10');
  const lamp=meshOf(parts.find((o: THREE.Object3D)=>o.userData.shipPart==='berth-lamp'));
  const [s,p,h]=restView;
  const point=(xyz: readonly number[])=>new THREE.Vector3(...toThree(xyz));
  const first=(eye: readonly number[],target: readonly number[])=>new THREE.Raycaster(point(eye),point(target).sub(point(eye)).normalize())
    .intersectObjects(parts)[0];
  assert.equal(starPositions.length,7);
  for(const shift of [-.02,0,.02]) {
    const eye=[s,p+shift,h];
    assert.ok(first(eye,[s,p+shift,h+1]).distance>.59);
    assert.ok(first(eye,[s,p+shift,h-1]).distance>.28);
    for(const star of starPositions) {
      const [x,y,z]=star;
      const opening=first(eye,star), seam=first(eye,[x+.027,y+.016,z]);
      assert.equal(opening.object,lamp);
      assert.notEqual(seam.object,lamp);
      assert.ok(opening.distance-seam.distance>.07);
    }
  }
  const c=lamp.geometry.attributes.color;
  decks.update({calendar:{light:1}});
  assert.ok(c.getZ(0)>c.getX(0));
  decks.fallBack();
  decks.update({calendar:{light:.19}});
  assert.ok(c.getZ(0)<c.getX(0));
  assert.ok(c instanceof THREE.BufferAttribute);
  const version=c.version;
  decks.update({calendar:{light:.15}});
  assert.equal(c.version,version);
});

test('rest can be stilled or left immediately and leaves the saved watch alone',()=>{
  const start=shipActions();
  for(const reduced of [false,true]) {
    const rest=shipAction(start,{type:'rest'},{reduced});
    assert.equal(rest.mode,'rest');
    assert.equal(rest.still,reduced);
    const quiet=shipAction(rest,{type:'still'},{reduced});
    assert.equal(quiet.still,true);
    const standing=shipAction(quiet,{type:'back'},{reduced});
    assert.equal(standing.mode,'walking');
    assert.deepEqual(mooredControls(standing),mooredControls(start));
  }
});
