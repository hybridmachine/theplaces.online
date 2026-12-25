import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {LAKESIDE_SPACE as space} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING as dressing} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.ts';
import {flightA, stairPoint} from '../shared/oak-rooms.ts';
import {oakLanding} from '../shared/treehouse.ts';
import {createPassage} from '../public/space/passage.ts';
import {PlaceMemory} from '../public/space/place-memory.ts';

const bearing = 151 * Math.PI / 180;
const landing = {place:'yard', surface:'landing', position:oakLanding(.34, .12), yaw:bearing, pitch:-.2};
const hall = {place:'treehouse', surface:'01', position:[4.12,-10.2], yaw:Math.PI, pitch:.2};
function walk(start: import('../shared/walker.ts').Pose, motion: boolean, forward: number = 1, oakReady: boolean = true) {
  const p = createPassage({space, dressing, interior, motion: () => motion});
  let state = start, moves = 0;
  for (let i=0; i<100; ++i) {
    const {move, veil} = p.frame(state, {forward}, i/30, {ready:true, oakReady});
    if (!motion) assert.equal(veil, 0);
    if (move) { moves++; state = move; }
  }
  return {moves, state};
}
const near = (x: number,y: number) => assert.ok(Math.abs(x-y)<1e-8, x+' != '+y);
test('oak jamb transforms heading, pitch and offset exactly once for either motion setting', () => {
  for (const motion of [true,false]) for (const turn of [-.35,0,.27]) {
    const enter = walk({...landing, yaw:bearing+turn+2*Math.PI}, motion);
    assert.equal(enter.moves,1);
    assert.equal(enter.state.place,'treehouse');
    near(enter.state.position[0],4.12); near(enter.state.pitch,-.2);
    near(Math.sin(enter.state.yaw-turn),0); near(Math.cos(enter.state.yaw-turn),1);
    const exit = walk({...hall,yaw:Math.PI+turn},motion);
    assert.equal(exit.moves,1);
    assert.equal(exit.state.surface,'landing'); near(exit.state.pitch,.2);
    near(exit.state.yaw,(Math.PI+bearing+turn)%(2*Math.PI));
    oakLanding(.62,.12).forEach((v,i)=>near(exit.state.position[i],v));
  }
  for (const p of [hall,landing]) {
    assert.equal(walk(p,true,-1).moves,0);
    assert.equal(walk(p,true,1,false).moves,0);
    assert.equal(walk({...p,yaw:p.yaw+Math.PI},true).moves,0);
  }
});
test('only built and valid oak surfaces restore, with distinct yard and hall identities', () => {
  let value: string | null = null;
  const storage = {removeItem(){value=null;},setItem(k: string,v: string){value=v;},getItem(){return value;}};
  const memory = (treehouse: boolean) => new PlaceMemory({space, storage, interior, treehouse});
  for (const p of [landing,hall]) {
    memory(true).flush(p);
    const saved = required(memory(true).load(), 'saved');
    assert.equal(saved.surface,p.surface); assert.deepEqual(saved.position,p.position);
    assert.equal(memory(false).load(),null);
    value=JSON.stringify({...JSON.parse(required(storage.getItem(), 'value')),surface:'bad'});
    assert.equal(memory(true).load(),null);
  }
});

test('place memory keeps coincident spiral turns distinct and rejects the open well', () => {
  let data: string;
  const storage={removeItem(){},setItem(k: string,v: string){data=v;},getItem(){return data;}};
  const memory=()=>new PlaceMemory({space,storage,interior,treehouse:true});
  for (const surface of ['30:0','30:1','30:2']) {
    const pose={...hall,surface,position:[-1.7,0]};
    memory().flush(pose);
    assert.deepEqual(memory().load(),pose);
    for (const invalid of [{surface:'30:3'},{position:[0,0]},{surface:'31'},
      {surface:'31',position:[0,100]},{surface:'31',position:[-.3,2.3]}]) {
      data=JSON.stringify({version:3,...pose,...invalid});
      assert.equal(memory().load(),null);
    }
  }
});

test('saved entrance, gallery, stair and porch positions follow the new plan and are validated', () => {
  for (const [surface,position,target] of [
    ['01',[-2.88,-10.2],[4.12,-10.2]], ['A',[5.45,1.4],stairPoint(flightA,.5+.4/4.25,.1)],
    ['A',[6.6,-.15],stairPoint(flightA,.5)], ['A',[6.8,-1.15],stairPoint(flightA,.5-1/4.25,.2)],
    ['D',[5.5,-9.1],[5.5,-13.6]], ['11',[4.5,-13],[4.5,-17.5]],
    ['21',[3.1,-3.36],[3.1,-4.46]], ['21',[0,-4.25],[0,-5.25]],
    ['21',[0,-3.29],[0,-4.4]], ['21',[0,-4.4],[0,-4.4]],
    ['01',[-3,-30],null], ['A',[0,0],null],
  ] as const) {
    const storage={setItem(){},removeItem(){},getItem:()=>JSON.stringify({version:3,...hall,surface,position})};
    const pose=new PlaceMemory({space,storage,interior,treehouse:true}).load();
    if (!target) assert.equal(pose,null);
    else {
      assert.ok(pose);
      assert.equal(pose.surface,surface);
      target.forEach((v,i)=>near(pose.position[i],v));
    }
  }
});

test('resuming on a curved tread does not reapply the straight stair offset', () => {
  let data: string;
  const storage={removeItem(){},getItem:()=>data,setItem:(_: string,value: string)=>{data=value;}};
  const memory=()=>new PlaceMemory({space,storage,interior,treehouse:true});
  for (const t of [.04,.25,.5,.75,.97]) {
    const state={...hall,surface:'A',position:stairPoint(flightA,t,-.16)};
    memory().flush(state);
    assert.deepEqual(memory().load(),state);
  }
});
