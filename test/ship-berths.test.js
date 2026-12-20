import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.js';
import {createDecks} from '../public/space/ship/decks.js';
import {restView,starPositions} from '../public/space/ship/berths.js';
import {shipAction,shipActions,mooredControls} from '../shared/ship-actions.js';

test('the lying eye clears both tiers and sees the lamp only through the seven cut stars',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const parts=decks.scene.children.filter(o=>o.userData.shipRoom==='10');
  const lamp=parts.find(o=>o.userData.shipPart==='berth-lamp');
  const [s,p,h]=restView;
  const point=xyz=>new THREE.Vector3(...toThree(xyz));
  const first=(eye,target)=>new THREE.Raycaster(point(eye),point(target).sub(point(eye)).normalize())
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
