import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.js';
import {createDecks,hullHalfWidth} from '../public/space/ship/decks.js';
import {createShipStudy} from '../public/space/ship/study.js';
import {navigation,pickDeck} from '../public/space/ship/navigation.js';
import {shipEye,shipRoute,validShipPose} from '../shared/ship-walk.js';
import {DESTINATIONS} from '../shared/ship-plan.js';

const centre={x:0,y:0};
const floor={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
function aim(camera,pose,target) {
  camera.position.set(...toThree(shipEye(pose)));
  camera.lookAt(...toThree(target));
  camera.updateMatrixWorld();
}

test('a real rail, canvas, cabin ceiling and table block picks before the far deck',t=>{
  const decks=createDecks(THREE),study=createShipStudy(THREE,hullHalfWidth);
  t.after(()=>{study.dispose();decks.dispose();});
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(70,1,.04,120);
  scene.add(study.scene,decks.scene);
  scene.updateMatrixWorld();
  const rail=DESTINATIONS[1], mess=DESTINATIONS[7];
  const ray=new THREE.Raycaster();
  for(const [pose,point,blocker] of [
    [rail,[18,-8,-.4],'ship-paint'], [rail,[18,0,7],'ship-linen'],
    [mess,[21.2,.4,1],'ship/shell/boards/'], [mess,[21.2,2,-2.45],'ship/08/paint/']
  ]) {
    aim(camera,pose,point);
    ray.setFromCamera(centre,camera);
    const first=ray.intersectObject(scene).find(hit=>!hit.object.userData.shipIgnore);
    assert.equal(first?.object.name,blocker);
    assert.equal(pickDeck(THREE,scene,camera,centre),null);
  }
  aim(camera,rail,[17,-3.1,0]);
  const pick=pickDeck(THREE,scene,camera,centre);
  assert.equal(pick.surface,'weather');
  assert.ok(shipRoute(rail,pick));
  assert.equal(shipRoute(mess,pick),null);
  const nav=navigation(THREE,scene,camera,floor);
  assert.ok(nav.tap(rail,50,50));
  const next=nav.step(rail,{},.1);
  assert.ok(next.position[0]<18 && validShipPose(next));
  nav.step(next,{turn:1},.1);
  assert.equal(nav.walking,false);
});

test('the sea remains outside the dry hold',t=>{
  const study=createShipStudy(THREE,hullHalfWidth);
  t.after(()=>study.dispose());
  const p=study.scene.getObjectByName('ship-water').geometry.attributes.position;
  for(const motionSeconds of [0,1,4,9]) {
    study.update({motionSeconds});
    for(let i=0;i<p.count;i++) {
      const s=p.getX(i);
      if (s>0 && s<38.5) assert.ok(Math.abs(p.getZ(i))>=hullHalfWidth(s,p.getY(i))-.001);
    }
  }
});
