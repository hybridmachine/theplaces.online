import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildInterior} from '../public/space/interior/index.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {CHART} from '../public/space/ship/chart.ts';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {SHEETS} from '../shared/ship-living.ts';
import {stubArt} from './stub-art.ts';

test('chart relief follows the six hem folds of the actual Sky Room quilt',t=>{
  const openings=viewOpenings(interior,LAKESIDE_SPACE,LAKESIDE_DRESSING);
  const inside=buildInterior(THREE,{interior,art:stubArt(),openings});
  t.after(()=>inside.dispose());
  inside.buildRest();
  const group=required(inside.scene.getObjectByName('furniture-sky-room'), 'group');
  const [range]=group.userData.pieces.get('throw-daybed');
  const {position,uv}=meshOf(group.getObjectByName(range.mesh)).geometry.attributes;
  const fixture=(id: string)=>required(interior.furniture.find(f=>f.id===id)?.at, id);
  const [a,d]=fixture('daybed'), end=range.first+range.count/2;
  let first=end-1;
  while(uv.getX(first)>0) first--;
  const coast=[];
  for(let i=first;i<end;i++) {
    const x=(position.getX(i)-a)*1000, y=(-position.getZ(i)-d)*1000;
    coast.push([Math.round((x-650)*1.19),Math.round(-90-5*(y+426))]);
  }
  assert.deepEqual(coast,CHART.coast);
  const [x,y]=fixture('telescope'),[u,v]=fixture('sky-obs-stool');
  const [ex,ey]=CHART.eye,[sx,sy]=CHART.stool;
  assert.ok(Math.abs((x-u)*188-(ex-sx))<1);
  assert.ok(Math.abs((v-y)*188-(ey-sy))<1);
});

test('only the selected tracing is visible and both sockets align with the fixed brass pins',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  const room=decks.scene.children.filter((m: THREE.Object3D)=>m.userData.shipRoom==='06');
  const [s,p,z]=CHART.centre;
  function probe(meshes: THREE.Object3D[],x: number,y: number) {
    const eye=new THREE.Vector3(s+(y+.33)/1000,z+.4,-p-(x+.24)/1000);
    const [hit,next]=new THREE.Raycaster(eye,new THREE.Vector3(0,-1,0)).intersectObjects(meshes);
    assert.ok(!next || next.distance-hit.distance>1e-5,'competing surfaces at '+[x,y]);
    return hit;
  }
  for(const chart of SHEETS) for(const chartAngle of [0,90,-5,180]) {
    decks.update({actions:{chart,chartAngle}});
    decks.scene.updateMatrixWorld();
    const visible=room.filter((m: THREE.Object3D)=>m.visible);
    const sheets=visible.filter((m: THREE.Object3D)=>m.userData.shipPart.startsWith('chart-'));
    assert.deepEqual(sheets.map((m: THREE.Object3D)=>m.userData.shipPart),['chart-'+chart]);
    const angle=chartAngle*Math.PI/180, c=Math.cos(angle),r=Math.sin(angle);
    for(const [x,y] of CHART.pins) {
      const u=c*x-r*y, v=r*x+c*y;
      assert.equal(probe(sheets,u,v),undefined);
      const rim=probe(sheets,u+c*21,v+r*21);
      assert.ok(Math.abs(rim.point.y-z-(chartAngle?.03:0))<1e-5);
      if(chartAngle===0) {
        const pin=probe(visible,x,y);
        assert.equal(pin.object.userData.shipPart,'detail');
        assert.ok(pin.point.y>rim.point.y);
      }
    }
  }
  decks.update({actions:{chart:'night',chartLift:true}});
  const lifted=room.filter((m: THREE.Object3D)=>m.visible);
  assert.equal(lifted.some((m: THREE.Object3D)=>m.userData.shipPart.startsWith('chart-')),false);
  assert.ok(probe(lifted,130,40).point.y<z);
});
