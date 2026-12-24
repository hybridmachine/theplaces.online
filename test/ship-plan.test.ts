import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildInterior} from '../public/space/interior/index.ts';
import {shipLandmarks, BOTTLE_PROFILE as profile, BOTTLE_SCALE as scale} from '../public/space/interior/furniture.ts';
import {toThree} from '../public/space/geometry.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {BOTTLE_PROFILE, BOTTLE_SCALE, SHIP_DIMS, SHIP_MASTS, SHIP_RECIPE, SHIP_STATIONS,
  cabinEyeToShip, recipeToShip, shipBearing, shipEyeToCabin, shipYawToCabin} from '../shared/lakeside-ship.ts';
import {stubArt} from './stub-art.ts';

function close(actual: readonly number[], expected: readonly number[], epsilon = 1e-9) {
  assert.equal(actual.length, expected.length);
  actual.forEach((v: number,i: number) => assert.ok(Math.abs(v-expected[i]) < epsilon, v+' vs '+expected[i]));
}

const tips = [...SHIP_MASTS.map(m => [m.xTop,0,m.zTop]), required(SHIP_RECIPE.bowsprit.at(-1), 'bowsprit tip')].map(recipeToShip);
const lamp = recipeToShip(SHIP_RECIPE.transom.map(([lo,hi]) => (lo+hi)/2));
const knot = [17.8,-4.45,.98];
const checks = [knot,lamp,...tips,[3.5,2.11,-1.8],[33.8,-.51,7.94]];

test('The Celestial shares the miniature profile, deck datum and tapered stations', () => {
  assert.equal(scale,BOTTLE_SCALE);
  assert.equal(profile,BOTTLE_PROFILE);
  assert.ok(Object.isFrozen(SHIP_MASTS[1].yards[0]));
  close(SHIP_STATIONS.map(([x]) => recipeToShip([x,0,0])[0]),[0,4.2,9,14.4,20.4,26.4,31.8,36,39,40.8]);
  close(SHIP_STATIONS.map(([,r]) => recipeToShip([0,2*r,0])[1]),[6.3,8.28,9.48,10.08,10.2,9.72,8.52,6.3,2.88,.48]);
  const {water,axis,barrelRadius,bow,cork,jibboom} = SHIP_DIMS;
  close([water,axis,barrelRadius,axis-barrelRadius,bow,cork,jibboom],[-4.14,5.16,16.8,-11.64,40.8,69,52.2]);
  close([tips[1][2],axis+barrelRadius-tips[1][2]],[19.56,2.4]);
  assert.ok(profile[0][1]>profile[2][1] && required(profile.at(-1), 'at result')[1]<required(profile.at(-2), 'at result')[1], 'returning punt and lip');
});

test('The camera keeps bow, port and up right handed across the pedestal turn and scale', () => {
  const origin = shipEyeToCabin([0,0,0]), c = Math.cos(1.25), t = Math.sin(1.25);
  close(origin,[1.25-.224*c,10.55-.224*t,4.2416]);
  const vector = (point: readonly number[]) => shipEyeToCabin(point).map((v,i) => (v-origin[i])*150);
  const bow = vector([1,0,0]), port = vector([0,1,0]), up = vector([0,0,1]);
  close(bow,[c,t,0]); close(port,[-t,c,0]); close(up,[0,0,1]);
  close(new THREE.Vector3(...toThree(bow)).cross(new THREE.Vector3(...toThree(port))).toArray(),toThree(up));
  close(toThree([1,2,3]),[1,3,-2]);
  close([shipYawToCabin(Math.PI/2),shipYawToCabin(0)],[Math.PI/2-1.25,2*Math.PI-1.25]);
  for (const point of checks) close(cabinEyeToShip(shipEyeToCabin(point)),point);
});

test('Unbent perspective agrees to two CSS pixels at the knot, transom, spars and off-axis points', () => {
  const eye = [13,-1.4,1.6];
  for (const [w,h] of [[1440,810],[390,844]] as const) for (const point of checks) {
    const [ds,dp,dh] = point.map((v,i) => v-eye[i]);
    const yaw = Math.atan2(ds,dp)+.08, pitch = Math.atan2(dh,Math.hypot(ds,dp))-.09;
    const project = (at: readonly number[],angle: number,p: readonly number[]) => {
      const camera = new THREE.PerspectiveCamera(75,w/h,.001,200);
      camera.position.set(...toThree(at));
      camera.rotation.set(pitch,-angle,0,'YXZ');
      camera.updateMatrixWorld();
      const {x,y,z} = new THREE.Vector3(...toThree(p)).project(camera);
      assert.ok(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<1);
      return [(1+x)*w/2,(1-y)*h/2];
    };
    close(project(eye,yaw,point),project(shipEyeToCabin(eye),shipYawToCabin(yaw),shipEyeToCabin(point)),2);
  }
});

test('Miniature bounds, detailed buckets and spar ends agree with the deck camera and Sky Room bearings', t => {
  const openings = viewOpenings(I,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside = buildInterior(THREE,{art:stubArt(),interior:I,openings});
  t.after(() => inside.dispose());
  inside.buildRest();
  const group = required(inside.scene.getObjectByName('furniture-sky-room'), 'group'), id = 'sky-ship-bottle';
  const box = required(inside.pieceBox(id), 'box');
  close([...box.a,...box.d,...box.z],[1.0541682,1.3871697,10.2344027,10.8558645,4.0999999,4.3868599],1e-6);
  const counts: Record<string, number[]> = {};
  for (const {mesh,first,count} of group.userData.pieces.get(id)) {
    const g = meshOf(group.getObjectByName(mesh)).geometry;
    counts[mesh] = [count,required(g.index, 'triangle indices').array.filter((i: number) => i>=first && i<first+count).length];
    if (mesh==='furniture-wood') {
      const p = g.attributes.position;
      for (const [a,d,z] of tips.map(shipEyeToCabin)) {
        const distances = Array.from({length:count},(_,i) => Math.hypot(p.getX(first+i)-a,-p.getZ(first+i)-d,p.getY(first+i)-z));
        assert.ok(Math.min(...distances)<1e-6,'spar end cap centre');
      }
    }
  }
  assert.deepEqual(counts,{'furniture-wood':[638,1905],'furniture-porcelain':[474,1704],
    'furniture-cloth':[396,1542],'furniture-metal':[575,1965],'furniture-glass':[391,2046]});
  const landmarks = shipLandmarks(inside);
  const expected = {telescope:[-127.1,-130.1,-134], daybed:[-62.7,-65.3,-68.9],
    'sky-storm-painting':[154.2,155.9,157.9], 'sky-floor-globe':[-177.2,-177.4,-177.6], 'sky-west-instruments':[96,101.6,109.1]};
  for (const [key,bearings] of Object.entries(expected)) {
    close([0,17,40.8].map(s => shipBearing([s,0],landmarks[key].plan)*180/Math.PI),bearings,.05);
  }
  close(landmarks['sky-storm-painting'].target,[.093,9.2,4.72],1e-6);
  close(landmarks['sky-west-instruments'].target,[.125,10.58872,4.74],1e-6);
  const aim = (key: string) => shipBearing([17,0],landmarks[key].target);
  const pan = aim('daybed')-aim('telescope'), horizontal = 2*Math.atan(390/844*Math.tan(75*Math.PI/360));
  assert.ok(pan>horizontal);
  close([pan*180/Math.PI,horizontal*180/Math.PI],[65,39],.5);
});
