import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildInterior} from '../public/space/interior/index.js';
import {toThree} from '../public/space/geometry.js';
import {createLandmarks,stormAimEye,STORM_REPLY} from '../public/space/ship/landmarks.js';
import {withoutBottle} from '../public/space/ship/room-view.js';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.js';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.js';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.js';
import {SHIP_RECIPE,recipeToShip,shipEyeToCabin,shipYawToCabin} from '../shared/lakeside-ship.js';
import {viewOpenings} from '../shared/window-views.js';
import {stubArt} from './stub-art.js';

function fixture(t) {
  const openings=viewOpenings(interior,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside=buildInterior(THREE,{interior,art:stubArt(),openings});
  t.after(()=>inside.dispose());
  inside.buildRest();
  inside.scene.updateMatrixWorld();
  const group=inside.scene.getObjectByName('furniture-sky-room');
  return {inside,group};
}

test('the miniature shares the rail knot and moves only its own lamp and thread vertices',t=>{
  const {group}=fixture(t);
  const mini=group.userData.celestial;
  assert.ok(mini.knot.every((n,i)=>Math.abs(n-shipEyeToCabin([17.8,-4.46512,.98])[i])<1e-6));
  assert.equal(mini.lamp,1);
  for(const [name,attr,set,start] of [['thread','position',mini.thread,0],['stern','color',mini.setLamp,1]]) {
    const {mesh,first,count}=mini.ranges[name];
    const piece=group.userData.pieces.get('sky-ship-bottle').find(r=>r.mesh===mesh);
    assert.ok(first>=piece.first && first+count<=piece.first+piece.count);
    const buffer=group.getObjectByName(mesh).geometry.attributes[attr], rest=buffer.array.slice();
    set(1-start);
    assert.ok(buffer.array.some((n,i)=>n!==rest[i]));
    assert.ok(buffer.array.every((n,i)=>n===rest[i] || (i>=first*3 && i<(first+count)*3)));
    assert.deepEqual(buffer.updateRanges,[{start:first*3,count:count*3}]);
    set(start);
    assert.ok(buffer.array.every((n,i)=>n===rest[i]));
  }
});

test('the gilt gallery frames five stern and three quarter lights on each side without depth ties',t=>{
  const {group}=fixture(t);
  const mini=group.userData.celestial,{mesh,first,count}=mini.ranges.stern;
  const metal=group.getObjectByName('furniture-metal'),glass=group.getObjectByName(mesh);
  const [[aft,end],[,width]]=SHIP_RECIPE.transom;
  const point=p=>new THREE.Vector3(...toThree(shipEyeToCabin(recipeToShip(p))));
  function hit(from,to){
    const origin=point(from),direction=point(to).sub(origin).normalize();
    const [a,b]=new THREE.Raycaster(origin,direction).intersectObjects([metal,glass]);
    assert.ok(a && (!b || b.distance-a.distance>1e-5),'one surface at the front');
    return a;
  }
  function check(at,start,stop,n){
    const step=(stop-start)/n;
    for(let i=0;i<n;i++){
      const centre=start+step*(i+.49);
      const pane=hit(at(centre,.004),at(centre,0));
      assert.equal(pane.object,glass);
      assert.ok(pane.face.a>=first && pane.face.a<first+count);
      const rgb=glass.geometry.attributes.color;
      assert.ok(rgb.getX(pane.face.a)>rgb.getY(pane.face.a)*3,'amber');
      const stile=start+step*(i+.08);
      const frame=hit(at(stile,.004),at(stile,0));
      assert.equal(frame.object,metal);
      assert.ok(pane.distance-frame.distance>.0004,'glass recessed behind gold');
    }
  }
  check((y,d)=>[aft-d,y,.073],-width,width,5);
  for(const side of [-1,1]) check((x,d)=>[x,side*(width+d),.073],aft,end,3);
});

test('the Storm Gallery reply lands on the painted window from the bench and lantern',t=>{
  const {inside,group}=fixture(t);
  const atlas=group.getObjectByName('furniture-atlas');
  const metal=group.getObjectByName('furniture-metal');
  const cloth=group.getObjectByName('furniture-cloth'),bedding=cloth.geometry;
  const mask=withoutBottle(THREE,group), landmarks=createLandmarks(THREE,group);
  t.after(()=>{landmarks.dispose(); mask.dispose();});
  const original=atlas.material, plain=metal.geometry, meshes=group.children.length;
  const details=landmarks.prepare();
  while(!mask.draw(()=>details.next()).done) {
    assert.equal(metal.geometry,plain);
    assert.equal(cloth.geometry,bedding);
  }
  const draw=render=>mask.draw(()=>landmarks.draw(render));
  assert.equal(landmarks.storm,false);
  draw(()=>assert.equal(atlas.material,original));
  inside.setExplorerAtlas(new THREE.Texture());
  assert.equal(landmarks.storm,true);
  assert.throws(()=>draw(()=>{
    assert.equal(group.children.length,meshes);
    assert.ok(metal.geometry.attributes.position.count>plain.attributes.position.count);
    assert.ok(cloth.geometry.attributes.position.count>bedding.attributes.position.count);
    for(const {name,geometry} of [metal,cloth]) {
      assert.ok(geometry.attributes.position.array.every(Number.isFinite));
      const bottle=group.userData.pieces.get('sky-ship-bottle').find(r=>r.mesh===name);
      assert.ok(!geometry.index.array.some(i=>i>=bottle.first && i<bottle.first+bottle.count));
    }
    assert.equal(atlas.material.map,original.map);
    assert.equal(atlas.material.name,'CelestialStorm');
    for(const eye of [[1.22,1.06,-1.15],[.8,.44,-1.2]]) {
      const {yaw,pitch}=stormAimEye(eye);
      const camera=new THREE.PerspectiveCamera(75,1,.012,100);
      camera.position.set(...toThree(shipEyeToCabin(eye)));
      camera.rotation.set(pitch,-shipYawToCabin(yaw),0,'YXZ');
      camera.updateMatrixWorld();
      const ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(),camera);
      const [hit]=ray.intersectObject(atlas);
      assert.ok(hit.point.distanceTo(new THREE.Vector3(...toThree(shipEyeToCabin(STORM_REPLY))))<1e-5);
      assert.ok(hit.uv.distanceTo(new THREE.Vector2(754/2048,1-443/2048))<1e-5);
    }
    const shader={...THREE.ShaderLib.basic,uniforms:{}};
    atlas.material.onBeforeCompile(shader);
    const u=shader.uniforms.celestialSignal.value;
    const action={mode:'aiming',zoom:2,reply:.7,lamp:1};
    landmarks.update(action,1,true);
    assert.equal(u.x,.7);
    assert.ok(u.y>0);
    assert.equal(group.userData.celestial.lamp,1);
    landmarks.update(action,1,false);
    assert.equal(u.y,0);
    landmarks.update({...action,mode:'walking'},1,true);
    assert.equal(u.y,0);
    throw new Error('interrupted draw');
  }),/interrupted draw/);
  assert.equal(atlas.material,original);
  assert.equal(metal.geometry,plain);
  assert.equal(cloth.geometry,bedding);
  draw(()=>inside.fallBack());
  const flat=atlas.material;
  assert.ok(flat.isMeshLambertMaterial);
  draw(()=>{
    assert.ok(atlas.material.isMeshLambertMaterial);
    assert.equal(atlas.material.name,'CelestialStorm');
    assert.equal(atlas.material.map,original.map);
  });
  assert.equal(atlas.material,flat);
});
