import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createDecks} from '../public/space/ship/decks.ts';
import {toThree} from '../public/space/geometry.ts';
import {halfWidth} from '../shared/ship-plan.ts';

function cabin(t: import('node:test').TestContext) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const vector=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
  function cast(eye: readonly number[],target: readonly number[]) {
    const origin=vector(eye);
    return new THREE.Raycaster(origin,vector(target).sub(origin).normalize()).intersectObjects(decks.scene.children);
  }
  function set(actions: Partial<ReturnType<typeof import('../shared/ship-actions.ts').shipActions>>) {
    decks.update({actions});
    decks.scene.updateMatrixWorld();
  }
  return {cast,set};
}

test('the seated eye sees independently through all five stern lights in all 32 shutter combinations',t=>{
  const {cast,set}=cabin(t);
  const eye=[.8,.44,-1.2];
  // The far starboard post hides the middle of the last pane at this angle.
  const lights=[-2.15,-.96,0,.96,1.92];
  for(let mask=0;mask<32;mask++) {
    const shutters=lights.map((_,i)=>(mask>>i)&1);
    set({shutters});
    for(const [i,p] of lights.entries()) {
      const [hit]=cast(eye,[0,p,-1.03]);
      if(shutters[i]) assert.equal(hit,undefined,'blocked light '+i+' at mask '+mask);
      else assert.equal(hit?.object.userData.shipPart,'shutter'+i);
    }
  }
});

test('the five padded bays, mahogany lining and log slip have distinct exposed surfaces',t=>{
  const {cast,set}=cabin(t);
  set({});
  function front(eye: readonly number[],target: readonly number[]) {
    const [hit,next]=cast(eye,target);
    assert.equal(hit.object.userData.shipRoom,'05');
    assert.ok(next.distance-hit.distance>.001,'competing faces at '+target);
    return hit;
  }
  for(let i=-2;i<=2;i++) {
    const p=.7176*i+.006;
    const star=front([1.35,p,-2.261],[0,p,-2.261]);
    const field=front([1.35,p,-2.132],[0,p,-2.132]);
    assert.ok(star.point.x>field.point.x);
  }
  for(const side of [-1,1]) for(const s of [.58,1.59,5.23]) {
    const w=halfWidth('living',s);
    const panel=front([s,side*(w-.22),-2.11],[s,side*w,-2.11]);
    assert.ok(Math.abs(Math.abs(panel.point.z)-(w-.033))<1e-5);
  }
  for(const glass of [false,true]) {
    set({glass});
    for(const x of [3.556,3.614,3.708]) {
      const slip=front([x,2.75,-.85],[x,2.75,-1.6]);
      assert.equal(slip.object.name,'ship/05/paint/detail');
    }
  }
});
