import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createWatch,arrangements} from '../public/space/ship/watch.ts';
import {createDecks} from '../public/space/ship/decks.ts';
import {createShipActions} from '../public/space/ship/actions.ts';
import {toThree} from '../public/space/geometry.ts';
import {DESTINATIONS} from '../shared/ship-plan.ts';
import {shipEye} from '../shared/ship-walk.ts';
import {mooredControls,shipActions,shipAction} from '../shared/ship-actions.ts';
import {TUNE} from '../shared/ship-living.ts';
import {stopDepth,maxDepth} from '../shared/ship-sounding.ts';

const event=(s: ReturnType<typeof shipActions>,type: string,index?: number,reduced=false)=>shipAction(s,{type,index},{reduced});
const tick=(s: ReturnType<typeof shipActions>,dt: number)=>shipAction(s,{type:'tick',dt});
const away=DESTINATIONS[10];
const galley=DESTINATIONS[8],mess=DESTINATIONS[7];
function view(pose: import('../shared/ship-walk.ts').ShipPoint,target: readonly number[]) {
  const eye=new THREE.PerspectiveCamera(68,1.6,.04,120);
  eye.position.set(...toThree(shipEye(pose)));
  eye.lookAt(...toThree(target));
  eye.updateMatrixWorld();
  return eye;
}
function visit(initial=shipActions()) {
  const cues: string[]=[],sample=createWatch(THREE,(name: string)=>cues.push(name));
  const camera=view(away,[2,0,-3.6]);
  let seconds=0;
  return {state:initial,cues,
    run(frames: number,options: object={},pose: {surface: string; position: number[]}=away,eye: THREE.PerspectiveCamera=camera) {
      for(let i=0;i<frames;i++) {
        seconds+=.1;
        this.state=sample(this.state,pose,eye,{realSeconds:seconds,motionSeconds:seconds,
          calendar:{period:'Morning'},weather:{wind:.48,rain:.42},...options});
      }
      return this.state;
    }
  };
}

test('a visible corner in any view, a fast look back or an inspection protects the whole tea service',()=>{
  const served={...shipActions(),tray:1,pour:1,cup:true,filled:true};
  for(const allVisible of [false,true]) {
    const v=visit(served),hatch=view(mess,[23,3.5,-1.4]);
    for(const room of [galley,mess]) assert.equal(v.run(35,{allVisible},room).tray,1);
    const door={surface:'living',position:[24.6,1.45]};
    assert.equal(v.run(25,{allVisible},door,view(door,[23.55,3.45,-1.42])).tray,1);
    for(const extra of [[hatch],[null]]) assert.equal(v.run(35,{otherViews:extra}).tray,1);
    for(const mode of ['aiming','inspection','tea','mess','rest','lens','cargo','sounding']) {
      v.state={...v.state,mode};assert.equal(v.run(30).tray,1);
    }
    v.state={...v.state,mode:'walking'};
    v.run(10);v.run(1,{},mess,hatch);
    assert.equal(v.run(9).tray,1);
    assert.deepEqual(v.cues,[]);
    const changed=v.run(18);
    assert.equal(changed.tray,0);assert.ok(changed.filled && changed.cup && changed.returned);
    v.run(40);assert.deepEqual(v.cues,['spoon']);
    let again=event(changed,'tea');
    assert.match(again.status,/sugared/);assert.equal(event(again,'serve'),again);
    again=event(again,'refill');assert.ok(!again.returned);
    v.state=event(tick(event(tick(event(again,'pour'),2),'serve'),2),'back');
    assert.equal(v.run(20).returned,true);assert.deepEqual(v.cues,['spoon','spoon']);
    assert.equal(shipActions(mooredControls(changed)).returned,false);
  }
});

test('weather dressing waits through pause, uncertain views, stale snapshots and reconnection',()=>{
  const v=visit();
  for(const opts of [{paused:true},{stale:true},{crossing:.5},{realSeconds:NaN},{otherViews:[{}]}])
    assert.deepEqual(v.run(25,opts).watch,shipActions().watch);
  v.run(4);v.run(1,{realSeconds:80000});
  assert.equal(v.run(4).watch.rain,false);
  const shown=v.run(7);
  assert.deepEqual(shown.watch,{rain:true,peel:true,soundings:true,secured:true,halo:false});
  const night={calendar:{period:'Dusk'},weather:{rain:0,wind:.03}};
  const drawing=view(DESTINATIONS[6],[16.2,-3.69,-1.05]);
  assert.equal(v.run(20,night,DESTINATIONS[6],drawing).watch.halo,false);
  assert.deepEqual(v.run(10,night).watch,{rain:false,peel:false,soundings:false,secured:false,halo:true});
  assert.deepEqual(mooredControls(v.state),mooredControls(shipActions()));
});

test('the overhead watch uses the displayed motion clock once, without catch-up on resume',()=>{
  const v=visit();
  v.run(470,{motionSeconds:0});
  assert.deepEqual(v.cues,[]);
  v.run(300);v.run(50,{paused:true});v.run(180);
  assert.deepEqual(v.cues,[]);
  v.run(350);v.run(520);
  assert.deepEqual(v.cues,['footfall','footfall',...TUNE.map(n=>'knock'+n)]);
  const interrupted=visit();
  interrupted.run(424);interrupted.run(1,{stale:true});interrupted.run(500);
  assert.deepEqual(interrupted.cues,['footfall']);
});

test('both endpoints of every watched mesh fit its protected region, including the whole tray',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  for(const tray of [0,.5,1]){
    decks.update({actions:{tray,pour:1,watch:{rain:true,secured:true,peel:true,halo:true,soundings:true}}});
    for(const mesh of decks.scene.children) {
      const part=mesh.userData.shipPart;
      const id=part==='watch-drip'?'rain':['galleyTray','galleyTea'].includes(part)?'tray':part.startsWith('watch-')?part.slice(6):null;
      if(!id || id==='dust') continue;
      const [,a,b,p,q,h,k]=arrangements[id];
      const box=new THREE.Box3(new THREE.Vector3(a,h,-q),new THREE.Vector3(b,k,-p)).expandByScalar(.001);
      assert.ok(box.containsBox(new THREE.Box3().setFromObject(mesh)),part);
    }
  }
});

test('all six crate orders work and the model is independent of the full helm',()=>{
  const start=tick(event(event(shipActions(),'helm'),'port'),1);
  const model=event(event(start,'back'),'workshop');
  const opened=tick(event(event(event(model,'model',2),'cover'),'star'),2);
  assert.deepEqual([opened.modelHelm,opened.helm,opened.star,opened.cover],[1,-.5,1,1]);
  const cargo=event(event(opened,'back'),'cargo');
  for(let a=0;a<3;a++) for(let b=0;b<3;b++) if(a!==b) {
    let s=cargo;
    for(const i of [a,b,3-a-b]) {
      s=event(s,'stencil',i);
      assert.equal(s.stencil,i);
      s=tick(event(s,'crate',i),1);
      assert.equal(s.view,'crate'+i);
    }
    assert.deepEqual(s.crates,[1,1,1]);
    assert.equal(event(s,'crate',-1),s);
    const closing=tick(event(s,'crate',b),.25);
    assert.ok(closing.crates[b]>0 && closing.crates[b]<1);
    assert.deepEqual(tick(event(closing,'crate',b),1).crates,[1,1,1]);
    assert.deepEqual(mooredControls(s),mooredControls(start));
  }
});

test('sounding stops once at the glass, holds mid-cast and restores the walking pose',()=>{
  const pose=DESTINATIONS[12];
  for(const reducedMotion of [false,true]) {
    const cues: string[]=[],c=createShipActions(null,null,null,null,{cue:(n: string)=>cues.push(n)});
    c.sync(pose);c.update(pose,{reducedMotion});
    c.activate('sounding');c.activate('disc');
    assert.ok(c.update(pose,{reducedMotion}).pitch< -1.2);
    c.activate('cast');
    if(!reducedMotion){
      c.step(pose,{},1);c.activate('brake');
      const at=c.state.depth;assert.ok(at>0 && at<stopDepth);
      c.step(pose,{},8);assert.equal(c.state.depth,at);
      c.activate('cast');c.update(pose,{paused:true});c.step(pose,{},20);
      assert.equal(c.state.depth,at);
      c.update(pose);c.step(pose,{},3);
    }
    assert.equal(c.state.depth,stopDepth);
    assert.equal(c.state.tremor,reducedMotion?0:1);
    c.step(pose,{},2);c.activate('cast');c.step(pose,{},3);
    assert.equal(c.state.depth,maxDepth);
    c.activate('heave');c.step(pose,{},4);
    assert.equal(c.state.depth,stopDepth);
    assert.equal(c.state.shoal,reducedMotion?0:1);
    c.activate('heave');c.step(pose,{},.2);c.back();
    const left=c.state.depth;c.step(pose,{},12);
    assert.equal(c.state.depth,left);
    assert.equal(c.update(pose),pose);
    assert.deepEqual(cues.filter(n=>n==='lead'),['lead']);
    assert.equal(shipActions(mooredControls(c.state)).depth,0);
    c.dispose();
  }
});

test('the first surface of each hold fitting accepts a tap and can be left immediately',t=>{
  const decks=createDecks(THREE);
  t.after(()=>decks.dispose());
  for(const [room,target,name] of [[11,[6.35,-2.30,-3.64],'workshop'],[12,[15.55,2.11,-4.51],'cargo'],
    [13,[35.12,0,-4.92],'sounding'],[13,[33.83,1.56,-3.85],'sounding']] as const) {
    const pose=DESTINATIONS[room-1],camera=view(pose,target);
    decks.update({pose,camera});decks.scene.updateMatrixWorld();
    const canvas={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
    const c=createShipActions(THREE,decks.scene,camera,canvas);
    c.sync(pose);
    assert.ok(c.tap(pose,50,50),name);
    assert.equal(c.state.mode,name);assert.ok(c.back());assert.equal(c.update(pose),pose);
    c.dispose();
  }
});
