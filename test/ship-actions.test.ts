import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {shipActions,shipAction,mooredControls,CONTROL_KEY} from '../shared/ship-actions.ts';
import {createShipActions} from '../public/space/ship/actions.ts';
import {ACTIONS,DESTINATIONS} from '../shared/ship-plan.ts';
import {shipEye} from '../shared/ship-walk.ts';
import {toThree} from '../public/space/geometry.ts';
import {stormAimEye} from '../public/space/ship/landmarks.ts';

// Node versions with a built-in sessionStorage can otherwise pass a
// simulated visitor's lamp setting to the next, unrelated test.
test.beforeEach(()=>globalThis.sessionStorage?.removeItem(CONTROL_KEY));

const event=(state: ReturnType<typeof shipActions>,type: string,data={},reduced=false)=>shipAction(state,{type,...data},{reduced});
const tick=(s: ReturnType<typeof shipActions>,dt: number,reduced?: boolean)=>event(s,'tick',{dt},reduced);
const pair=()=>event(event(shipActions(),'lantern'),'pair');
const log=required(ACTIONS.find(p=>p.id==='log'), 'log'),seat=DESTINATIONS[4],knot=required(ACTIONS.find(p=>p.id==='knot'), 'knot');
const create=(pose: import('../shared/ship-walk.ts').ShipPose,options={})=>{
  const c=createShipActions(null,null,null,null,options);
  c.sync(pose,true);
  return c;
};

test('two short lights, one long answer, then a steady stern light without timers',()=>{
  const start=Object.freeze(pair());
  for(const [t,lamp,reply] of [[0,1,0],[.349,1,0],[.35,0,0],[.7,1,0],[1.05,0,0],[2.04,0,0],[2.05,1,1],[4.049,1,1],[4.05,1,0]] as const) {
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
  for(const [pose,action,mode] of [[log,'log','inspection'],[seat,'seat','seated'],[seat,'lantern','operating'],[DESTINATIONS[3],'aim','aiming']] as const){
    const c=create(required(pose, 'pose'));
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
      const aim=stormAimEye(shipEye(view, 'eyeHeight' in view && typeof view.eyeHeight === 'number' ? view.eyeHeight : undefined));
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

test('a missing Sky Room fitting takes its spyglass sight with it, preserving free aim and other sights',()=>{
  for(const [piece,missing,available] of [['telescope','eye','globe'],['sky-floor-globe','globe','eye']]){
    const c=create(DESTINATIONS[3],{skipped:[piece],storm:false});
    assert.ok(c.activate('aim'));
    assert.equal(c.activate(missing),false);
    assert.equal(c.activate('wave'),false);
    assert.equal(c.state.sight,'free');
    assert.ok(c.activate(available));
    assert.equal(c.state.sight,available);
    c.dispose();
  }
});

test('the action picker checks the nearest drawn surface before a named object',()=>{
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(70,1,.04,120);
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
  const c=createShipActions(THREE,scene,camera,canvas);
  c.sync(log,true);
  camera.position.set(...toThree(shipEye(log)));
  const point=new THREE.Vector3(...toThree([3.31,2.64,-1.51]));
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
  for(const m of scene.children) {(m as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).geometry.dispose();(m as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.dispose();}
});

test('light studies are disposable, pause holds a signal and one answer produces one cue',t=>{
  const values=new Map(),cues: string[]=[];
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:(k: string)=>values.get(k),setItem:(k: string,v: string)=>values.set(k,v)
  }});
  t.after(()=>{
    if(descriptor) Object.defineProperty(globalThis,'sessionStorage',descriptor);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  });
  const c=create(seat,{cue:(name: string)=>cues.push(name)});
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
  const c=create(required(ACTIONS.find(p=>p.id==='bell'), 'ACTIONS entry'),{home:()=>homes++});
  assert.ok(c.activate('bell'));
  assert.equal(c.activate('home'),false);
  assert.equal(homes,0);
  c.sync(knot,true);
  assert.ok(c.activate('home'));
  assert.equal(homes,1);
});

test('first approach is lit, and lowering the shade survives reboarding',()=>{
  const c=create(seat);
  assert.equal(c.state.signal,'steady');
  assert.equal(c.mooredLamp,1);
  c.activate('lantern');c.activate('closed');
  assert.equal(c.mooredLamp,0);
  const next=create(knot,{saved:c.liveSettings});
  assert.equal(next.state.signal,'closed');
  assert.equal(next.liveLamp,0);
  c.dispose();next.dispose();
});

test('reboarding a study borrows only the study lamp, and unavailable paintings report text replies',()=>{
  const c=create(seat,{saved:{version:1,lamp:false},studyLamp:true,storm:false});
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

test('wheel, sheet and windlass stop at their marks and reverse in flight',()=>{
  let s=event(shipActions(),'helm');
  for(let i=0;i<3;i++) s=event(s,'port');
  assert.equal(tick(s,4).helm,-1);
  s=tick(s,.2);
  assert.ok(s.helm<0 && s.helm>-1);
  assert.equal(event(s,'lower'),s);
  assert.equal(event(s,'mark',{index:1}),s);
  for(let i=0;i<5;i++) s=event(s,'starboard');
  s=tick(s,2);
  assert.equal(s.helm,1);
  assert.equal(shipActions(mooredControls(event(s,'back'))).helm,1);
  s=event(s,'center');
  s=tick(event(s,'back'),2);
  assert.equal(s.helm,0);
  s=event(s,'trim');
  for(const [index,value] of [[0,.28],[2,.72],[1,.62]] as const) {
    s=tick(event(s,'mark',{index}),2);
    assert.equal(s.trim,value);
    assert.equal(shipActions(mooredControls(s)).trim,value);
  }
  assert.equal(event(s,'mark',{index:3}),s);
  s=event(event(s,'back'),'windlass');
  const half=tick(event(s,'lower'),1);
  assert.ok(half.anchor>0 && half.anchor<1);
  assert.equal(tick(event(half,'haul'),1.1).anchor,0);
  const down=tick(half,10);
  assert.equal(down.anchor,1);
  assert.equal(shipActions(mooredControls(down)).anchor,0);
  assert.equal(event(s,'lower',{},true).anchor,1);
});

test('working views return the same stance, ignore movement, pause and discard study changes',()=>{
  for(const [pose,id,command,key] of [
    [DESTINATIONS[0],'helm','starboard','helm'],
    [ACTIONS.find(a=>a.id==='trim'),'trim','mark-1','trim'],
    [DESTINATIONS[2],'windlass','lower','anchor']
  ] as const) {
    assert.ok(pose);
    const c=create(pose,{saved:{}});
    c.update(pose,{study:'day'});
    const value=c.state[key];
    assert.ok(c.activate(id));
    assert.ok(c.activate('view'));
    const eye=c.update(pose,{study:'day',paused:true});
    assert.ok(c.activate(command));
    assert.ok(c.step(pose,{forward:1},.3));
    assert.equal(c.state[key],value);
    c.update(pose,{study:'day'});
    c.step(pose,{forward:1},.3);
    assert.notEqual(c.state[key],value);
    assert.deepEqual(c.update(pose,{study:'day'}),eye);
    assert.ok(c.back());
    assert.equal(c.update(pose),pose);
    assert.equal(c.state[key],value);
    c.dispose();
  }
});

test('the lookout can pan and use two etched stops even when the picture atlas is missing',()=>{
  const pose=required(ACTIONS.find(a=>a.id==='descend'), 'pose');
  const c=create(pose,{storm:false});
  assert.ok(c.activate('aim'));
  assert.equal(c.state.sight,'free');
  assert.equal(c.activate('wave'),false);
  assert.equal(c.update(pose).yaw,pose.yaw);
  for(const name of ['globe','eye']) {
    assert.ok(c.activate(name));
    assert.equal(c.state.yaw,0);
    c.step(pose,{look:[.6,.4]},0);
    assert.equal(c.state.yaw,.3);
    assert.equal(c.state.pitch,.2);
    assert.match(c.description,/Free aim/);
  }
  c.back();
  assert.equal(c.update(pose),pose);
  c.dispose();
});

test('tapping the fitted wheel, windlass, pin, bench and slung spyglass opens their nearby action',async t=>{
  const {createDecks,hullHalfWidth}=await import('../public/space/ship/decks.ts');
  const {createShipStudy}=await import('../public/space/ship/study.ts');
  const study=createShipStudy(THREE,hullHalfWidth), decks=createDecks(THREE);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(68,1,.04,120);
  scene.add(study.scene,decks.scene);
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
  const c=createShipActions(THREE,scene,camera,canvas);
  t.after(()=>{decks.dispose();study.dispose();c.dispose();});
  const station=(id: string)=>required(ACTIONS.find(a=>a.id===id), id);
  for(const [pose,point,mode] of [
    [DESTINATIONS[0],[3.1,0,1.09],'helm'],
    [DESTINATIONS[2],[34.65,.61,1.02],'windlass'],
    [station('trim'),[20.27,-4.47,1.27],'trim'],
    [station('wake'),[.77,0,.88],'wake'],
    [station('descend'),[15.52,-1.13,9.536],'aiming']
  ] as const) {
    c.sync(pose);
    camera.position.set(...toThree(shipEye(required(pose, 'pose'))));
    camera.lookAt(...toThree(point));camera.updateMatrixWorld();
    decks.update({pose,camera});scene.updateMatrixWorld();
    assert.ok(c.tap(pose,50,50),mode);
    assert.equal(c.state.mode,mode);
    assert.ok(c.back());
  }
});

test('the chart fits both pins by degrees or steps and only the selected sheet persists',()=>{
  let s=event(shipActions(),'trace');
  assert.equal(event(s,'sample',{index:1}),s);
  assert.equal(event(s,'sheet',{index:'length'}),s);
  for(const angle of [-180,180]) assert.equal(event(s,'rotate',{angle}).chartAngle,angle);
  for(const [index,name] of ['coast','depth','night'].entries()) {
    s=event(s,'sheet',{index});
    assert.equal(s.chart,name);
    assert.equal(s.chartAngle,30);
    for(let i=0;i<6;i++) s=event(s,'turn',{index:0});
    assert.equal(s.chartAngle,0);
    s=event(s,'rotate',{angle:-167});
    assert.equal(s.chartAngle,-167);
    s=event(s,'rotate',{angle:359});
    assert.equal(s.chartAngle,0);
    s=event(s,'lift');
    assert.equal(event(s,'rotate',{angle:35}),s);
    const restored=shipActions(mooredControls(s));
    assert.deepEqual([restored.chart,restored.chartAngle,restored.chartLift],[name,30,false]);
  }
});

test('specimen text and the flat drawing survive a missing room atlas and close without moving',()=>{
  const pose=DESTINATIONS[6], c=create(pose,{storm:false});
  assert.ok(c.activate('lens'));
  assert.ok(c.activate('flat'));
  assert.equal(event(c.state,'sample',{index:'constructor'}),c.state);
  for(const [i,word] of ['strands','burnished','lights'].entries()) {
    assert.ok(c.activate('sample-'+(i+1)));
    assert.ok(c.activate('mirror'));
    assert.ok(c.activate('card'));
    assert.ok(c.description.includes(word));
  }
  assert.ok(c.back());
  assert.equal(c.state.flat,false);
  assert.equal(c.update(pose),pose);
  c.dispose();
});

test('the music box advances one shared score in silence, pauses on the same note and never queues a replay',async()=>{
  const {BEAT,TUNE,noteIndex}=await import('../shared/ship-living.ts');
  const pose=DESTINATIONS[7];
  for(const reducedMotion of [false,true]) {
    const cues: string[]=[], c=create(pose,{cue:(name: string)=>cues.push(name)});
    c.update(pose,{reducedMotion});
    assert.ok(c.activate('mess'));
    assert.ok(!c.activate('wind') && !c.activate('cup') && !c.activate('drawer'));
    assert.ok(c.activate('leaf'));
    c.step(pose,{},1);
    assert.ok(c.activate('drawer'));
    c.step(pose,{},1);
    assert.ok(c.activate('wind'));
    assert.ok(!c.activate('wind') && !c.activate('drawer'));
    for(let i=0;i<TUNE.length;i++) {
      assert.equal(noteIndex(c.state),i);
      c.update(pose,{paused:true,reducedMotion});
      c.step(pose,{},4);
      assert.equal(noteIndex(c.state),i);
      c.update(pose,{paused:false,reducedMotion});
      c.step(pose,{},BEAT+.001);
    }
    assert.deepEqual(cues.filter(n=>n.startsWith('chime')),TUNE.map(n=>'chime'+n));
    assert.equal(c.state.music,-1);
    c.dispose();
  }
});

test('a single tray serves either brew, samples the spare place once and resets after interruption',()=>{
  for(const brew of ['mint','orange']) for(const cup of [false,true]) {
    let s=event(shipActions(),'mess');
    s=tick(event(s,'leaf'),1);
    if(cup) s=event(s,'cup');
    if(cup) assert.equal(event(s,'leaf'),s);
    s=event(event(s,'back'),'tea');
    s=event(s,brew);
    s=tick(event(s,'pour'),.7);
    assert.ok(s.pour>0 && s.pour<1);
    assert.equal(event(s,'serve'),s);
    s=event(s,'back');
    assert.equal(s.pour,0);
    s=tick(event(event(s,'tea'),'pour'),2);
    assert.equal(s.brew,brew);
    s=tick(event(s,'serve'),.3);
    assert.ok(s.tray>0 && s.tray<1);
    assert.equal(event(s,'refill'),s);
    assert.equal(event(s,'serve'),s);
    assert.equal(shipActions(mooredControls(s)).tray,0);
    s=tick(event(s,'back'),1);
    assert.deepEqual([s.tray,s.filled,s.cup],[1,cup,cup]);
    s=event(event(s,'tea'),'refill');
    assert.deepEqual([s.tray,s.pour,s.filled],[0,0,false]);
  }
});

test('living deck stations pick the frontmost fitting, respect partitions and restore the standing eye',async t=>{
  const {createDecks}=await import('../public/space/ship/decks.ts');
  const decks=createDecks(THREE),camera=new THREE.PerspectiveCamera(68,1,.04,120);
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
  const c=createShipActions(THREE,decks.scene,camera,canvas);
  t.after(()=>{decks.dispose();c.dispose();});
  for(const [room,point,mode] of [
    [6,[12.57,3.085,-1.502],'trace'],[7,[15.83,-3.29,-1.19],'lens'],
    [8,[21.31,1.67,-1.57],'mess'],[9,[23.97,3.45,-1.32],'tea'],[10,[24.6,-3.5,-1.9],'rest']
  ] as const) {
    const pose=DESTINATIONS[room-1];
    c.sync({...pose,position:[pose.position[0],Math.sign(point[1])*1.6]});
    if(room!==8) assert.equal(c.activate(mode),false,mode+' through wall');
    c.sync(pose);
    camera.position.set(...toThree(shipEye(pose)));
    camera.lookAt(...toThree(point));camera.updateMatrixWorld();
    decks.update({pose,camera,actions:c.state});decks.scene.updateMatrixWorld();
    assert.ok(c.tap(pose,50,50),mode);
    assert.equal(c.state.mode,mode);
    const display=c.update(pose,{motionSeconds:3});
    assert.notDeepEqual(display.position,pose.position);
    if(mode==='rest') {
      assert.ok(display.pitch>1.5);
      const quiet=tick(c.state,.1,true);
      assert.ok(quiet.still && quiet.restReduced);
      assert.equal(tick(quiet,.1,false).restReduced,false);
      c.activate('still');
      assert.deepEqual(c.update(pose,{motionSeconds:0}),c.update(pose,{motionSeconds:7}));
    }
    assert.ok(c.back());
    assert.equal(c.update(pose),pose);
  }
});

test('the chess set opens from the great cabin and leaves the watch as it was',async t=>{
  const {chessTarget}=await import('../public/space/ship/chess-box.ts');
  let opened=0,cancelled=0,changed=0;
  const cues: string[]=[], options={saved:{},chess:chessTarget,openChess:()=>{opened++;},cancel:()=>{cancelled++;},
    changed:()=>{changed++;},cue:(name: string)=>{cues.push(name);}};
  const c=create(seat,options), before=c.state;
  t.after(()=>c.dispose());
  assert.equal(c.activate('chess'),true);
  assert.deepEqual([opened,cancelled,changed],[1,1,0]);
  assert.equal(c.state,before);
  assert.equal(c.state.mode,'walking');
  assert.equal(cues.length,1);
  // Everything else on the window seat still works, and has the visitor's hands full meanwhile.
  for(const [actions,mode] of [[['seat'],'seated'],[['lantern'],'operating'],[['seat','aim'],'aiming']] as const) {
    for(const action of actions) assert.ok(c.activate(action));
    assert.equal(c.state.mode,mode);
    assert.equal(c.activate('chess'),false,mode);
    while(c.back());
  }
  assert.equal(opened,1);
  // Within reach, in this room and on this deck only.
  for(const pose of [...DESTINATIONS.filter(d=>d.id!=='05'),...ACTIONS.filter(a=>a.id!=='signal'),{...seat,position:[2.8,0]}]) {
    c.sync(pose);
    assert.equal(c.activate('chess'),false,pose.id);
  }
  c.sync({...seat,position:[2.6,0]});
  assert.ok(c.activate('chess'));
  c.sync(seat,false);
  assert.equal(c.activate('chess'),false,'nor while the page is elsewhere');
  c.sync(seat);
  // Paused, it opens without a sound.
  c.update(seat,{paused:true});
  const heard=cues.length;
  assert.ok(c.activate('chess'));
  assert.equal(cues.length,heard);
  // Until something is there to open, it is harmless.
  const early=create(seat,{chess:chessTarget});
  assert.ok(early.activate('chess'));
  assert.equal(early.state.mode,'walking');
  early.dispose();
});

test('with the switch off there is no chess set to open',()=>{
  let opened=0;
  const c=create(seat,{openChess:()=>{opened++;}});
  assert.equal(c.activate('chess'),false);
  assert.equal(opened,0);
  assert.ok(c.activate('seat'));
  assert.equal(c.state.mode,'seated');
  c.dispose();
});
