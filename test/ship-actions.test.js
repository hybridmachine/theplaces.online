import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {shipActions,shipAction,mooredControls,CONTROL_KEY} from '../shared/ship-actions.js';
import {createShipActions} from '../public/space/ship/actions.js';
import {ACTIONS,DESTINATIONS} from '../shared/ship-plan.js';
import {shipEye} from '../shared/ship-walk.js';
import {toThree} from '../public/space/geometry.js';
import {stormAimEye} from '../public/space/ship/landmarks.js';

// Node versions with a built-in sessionStorage can otherwise pass a
// simulated visitor's lamp setting to the next, unrelated test.
test.beforeEach(()=>globalThis.sessionStorage?.removeItem(CONTROL_KEY));

const event=(state,type,data={},reduced=false)=>shipAction(state,{type,...data},{reduced});
const tick=(s,dt,reduced)=>event(s,'tick',{dt},reduced);
const pair=()=>event(event(shipActions(),'lantern'),'pair');
const log=ACTIONS.find(p=>p.id==='log'),seat=DESTINATIONS[4],knot=ACTIONS.find(p=>p.id==='knot');
const create=(pose,options={})=>{
  const c=createShipActions(null,null,null,null,options);
  c.sync(pose,true);
  return c;
};

test('two short lights, one long answer, then a steady stern light without timers',()=>{
  const start=Object.freeze(pair());
  for(const [t,lamp,reply] of [[0,1,0],[.349,1,0],[.35,0,0],[.7,1,0],[1.05,0,0],[2.04,0,0],[2.05,1,1],[4.049,1,1],[4.05,1,0]]) {
    const s=tick(start,t);
    assert.deepEqual([s.lamp,s.reply],[lamp,reply],String(t));
    const still=tick(start,t,true);
    assert.equal(still.lamp,1);
    assert.equal(still.reply,reply);
    assert.equal(still.status,s.status);
  }
  const answered=tick(start,4.1);
  assert.equal(answered.signal,'steady');
  assert.equal(answered.answered,true);
  assert.deepEqual(event(answered,'pair'),start);
  const closed=event(tick(start,2.9),'closed');
  assert.equal(tick(closed,20).lamp,0);
  assert.equal(closed.reply,0);
  assert.equal(closed.status.includes('answers'),false);
  assert.equal(tick(event(start,'back'),2.6).reply,1);
  assert.equal(tick(start,NaN).elapsed,0);
});

test('each shutter reverses independently and respects the reduced motion cut',()=>{
  let s=event(shipActions(),'seat');
  for(let i=0;i<5;i++) {
    const index={index:i};
    s=tick(event(s,'shutter',index),.1);
    assert.equal(s.shutters[i],.75);
    s=tick(event(s,'shutter',index),.05);
    assert.equal(s.shutters[i],.875);
    s=event(s,'shutter',index,true);
    assert.equal(s.shutters[i],0);
  }
  assert.ok(s.shutters.every(v=>v===0));
  assert.equal(event(s,'shutter',{index:7}),s);
  assert.equal(event(s,'glass'),s);
  assert.equal(event(s,'page',{index:2}),s);
});

test('inspection, seated, operating and aiming preserve the exact walking pose and swallow background taps',()=>{
  for(const [pose,action,mode] of [[log,'log','inspection'],[seat,'seat','seated'],[seat,'lantern','operating'],[DESTINATIONS[3],'aim','aiming']]){
    const c=create(pose);
    assert.equal(c.activate(action),true);
    assert.equal(c.state.mode,mode);
    assert.equal(c.step(pose,{forward:1,turn:1,tilt:1},.1),true);
    assert.ok(c.tap(pose,0,0));
    if(mode==='inspection'){
      for(const page of [1,2,3]){
        c.activate('page-'+page);
        assert.equal(c.state.page,page-1);
        assert.ok(c.description.length>50);
      }
      assert.equal(c.activate('glass'),true);
      assert.equal(c.state.glass,true);
    }
    if(mode==='operating'){
      c.activate('pair');
      const view=c.update(pose);
      const aim=stormAimEye(shipEye(view,view.eyeHeight));
      assert.equal(view.yaw,aim.yaw);
      assert.equal(view.pitch,aim.pitch);
    }
    if(mode==='aiming') {
      c.activate('zoom-3');
      assert.equal(c.state.zoom,3);
      assert.equal(c.lens,true);
    }
    assert.ok(c.back());
    assert.equal(c.back(),false);
    assert.equal(c.state.zoom,1);
    assert.equal(c.update(pose),pose);
    assert.equal(c.step(pose,{},.1),false);
    c.dispose();
    assert.equal(c.activate(action),false);
  }
});

test('the action picker checks the nearest drawn surface before a named object',()=>{
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(70,1,.04,120);
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
  const c=createShipActions(THREE,scene,camera,canvas);
  c.sync(log,true);
  camera.position.set(...toThree(shipEye(log)));
  const point=new THREE.Vector3(...toThree([4.31,2.64,-1.51]));
  camera.lookAt(point); camera.updateMatrixWorld();
  const book=new THREE.Mesh(new THREE.BoxGeometry(.75,.1,.58));
  book.position.copy(point);
  const obstruction=new THREE.Mesh(new THREE.BoxGeometry(.14,.1,.14));
  obstruction.position.lerpVectors(camera.position,point,.32);
  scene.add(book,obstruction);scene.updateMatrixWorld();
  assert.equal(c.tap(log,50,50),false);
  obstruction.visible=false;
  assert.ok(c.tap(log,50,50));
  assert.equal(c.state.mode,'inspection');
  c.dispose();
  for(const m of scene.children) {m.geometry.dispose();m.material.dispose();}
});

test('light studies are disposable, pause holds a signal and one answer produces one cue',t=>{
  const values=new Map(),cues=[];
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)
  }});
  t.after(()=>{
    if(descriptor) Object.defineProperty(globalThis,'sessionStorage',descriptor);
    else delete globalThis.sessionStorage;
  });
  const c=create(seat,{cue:name=>cues.push(name)});
  c.activate('lantern');c.activate('pair');
  c.update(seat,{paused:true});c.step(seat,{},2.5);
  assert.equal(c.state.elapsed,0);
  c.update(seat,{});c.step(seat,{},2.5);c.step(seat,{},.4);
  assert.equal(cues.filter(v=>v==='reply').length,1);
  c.update(seat,{study:'night'});
  c.activate('closed');
  assert.equal(c.state.lamp,0);
  assert.equal(JSON.parse(values.get(CONTROL_KEY)).lamp,true);
  c.update(seat,{});
  assert.equal(c.state.lamp,1);
  c.dispose();
  const d=create(seat);
  assert.equal(d.state.signal,'steady');
  assert.equal(d.state.reply,0);
  assert.equal(d.state.mode,'walking');
  d.dispose();
  Object.defineProperty(globalThis,'sessionStorage',{get(){throw Error('blocked');},configurable:true});
  const denied=create(seat);
  denied.activate('lantern');denied.activate('steady');
  assert.equal(denied.state.lamp,1);
  const reboard=create(knot,{saved:denied.liveSettings});
  assert.equal(reboard.state.lamp,1);
  assert.equal(reboard.state.mode,'walking');
  reboard.dispose();
  denied.dispose();
});

test('private controls accept only known bounded settings and a watch bell never calls home',()=>{
  const clean=mooredControls(shipActions());
  assert.deepEqual(mooredControls(shipActions({version:1,helm:NaN,trim:2,chart:'x',lamp:1,mode:'aiming'})),clean);
  const saved={version:1,helm:.27,trim:.4,chart:'depth',lamp:true};
  assert.deepEqual(mooredControls(shipActions(saved)),saved);
  let homes=0;
  const c=create(ACTIONS.find(p=>p.id==='bell'),{home:()=>homes++});
  assert.ok(c.activate('bell'));
  assert.equal(c.activate('home'),false);
  assert.equal(homes,0);
  c.sync(knot,true);
  assert.ok(c.activate('home'));
  assert.equal(homes,1);
});

test('reboarding a study borrows only the study lamp, and unavailable paintings report text replies',()=>{
  const c=create(seat,{studyLamp:true,storm:false});
  c.update(seat,{study:'dusk'});
  assert.equal(c.liveLamp,0);
  assert.equal(c.mooredLamp,1);
  c.activate('lantern');
  assert.equal(c.activate('aim'),false);
  c.activate('pair');
  c.step(seat,{},.5);
  assert.equal(c.state.lamp,0);
  assert.equal(c.mooredLamp,1);
  c.step(seat,{},2);
  assert.match(c.description,/unavailable/);
  c.update(seat,{});
  assert.equal(c.mooredLamp,0);
  c.dispose();
});
