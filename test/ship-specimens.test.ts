import {meshOf} from './mesh.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SAMPLES} from '../shared/ship-living.ts';
import {toThree} from '../public/space/geometry.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {specimenView,specimenClose} from '../public/space/ship/specimens.ts';

function study(t: import('node:test').TestContext) {
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const pieces=decks.scene.children;
  const part=(id: string)=>meshOf(pieces.find((o: THREE.Object3D)=>o.userData.shipPart==='specimen-'+id));
  const point=(p: readonly number[])=>new THREE.Vector3(...toThree(p));
  function aim(from: readonly number[],to: readonly number[]) {
    const ray=new THREE.Raycaster(point(from),point(to).sub(point(from)).normalize());
    return ray.intersectObjects(pieces.filter((o: THREE.Object3D)=>o.visible));
  }
  function show(actions: Partial<ReturnType<typeof import('../shared/ship-actions.ts').shipActions>>,light: number=1) {
    decks.update({actions,calendar:{light}});
    decks.scene.updateMatrixWorld();
  }
  return {decks,part,aim,show};
}

test('the naturalist keeps one sample in the tray and a matching relief inside the lens',t=>{
  const {part,show,aim}=study(t);
  for(const specimen of SAMPLES) for(const specimenZoom of [false,true]) {
    show({specimen,specimenZoom,specimenBack:true});
    for(const name of SAMPLES) {
      assert.equal(part('tray-'+name).visible,specimen===name);
      assert.equal(part('lens-'+name).visible,specimen===name && specimenZoom);
      assert.equal(part('card-'+name).rotation.y,specimen===name?Math.PI:0);
    }
    const [surface,behind]=specimenZoom?
      aim(specimenClose,[15.83,-3.29,-.988]):aim(specimenView,[15.81,-3.29,-1.208]);
    assert.equal(surface.object,part((specimenZoom?'lens-':'tray-')+specimen));
    assert.ok(behind.distance-surface.distance>1e-5,'two surfaces at the same depth');
  }
  const eye=[14.4,-3.14,-.85];
  assert.equal(aim(eye,[14.4,-4.2,-1.01]).length,0,'clear through round port');
  assert.equal(aim(eye,[14.91,-4.2,-.69])[0].object.userData.shipRoom,'07','closed port corner');
});

test('mirror brings out blue pigment and the bottle drop glows at dusk even on flat materials',t=>{
  const {decks,part,show}=study(t);
  const colour=(id: string)=>{const c=part('lens-'+id).geometry.attributes.color; assert.ok(c instanceof THREE.BufferAttribute); return c;};
  const active={specimen:'gilt',specimenZoom:true};
  show(active);
  const first=colour('gilt').array.slice(),angle=part('mirror').rotation.y;
  show({...active,specimenLamp:true});
  assert.notEqual(angle,part('mirror').rotation.y);
  assert.ok(colour('gilt').array.some((v: number,i: number)=>i%3===2 && v>1.8 && first[i]<.3));
  show(active);
  assert.deepEqual(colour('gilt').array,first);
  decks.fallBack();
  const drop={...active,specimen:'water'};
  show(drop);
  const day=colour('water').array.slice();
  show(drop,.23);
  assert.ok(colour('water').array.some((v: number,i: number)=>i%3===2 && v>6 && day[i]<1));
  const version=colour('water').version;
  show(drop,.21);
  assert.equal(colour('water').version,version);
});
