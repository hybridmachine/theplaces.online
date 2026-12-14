import test from 'node:test';
import assert from 'node:assert/strict';
import {LAKESIDE_SPACE as space} from '../shared/lakeside-space.js';
import {LAKESIDE_DRESSING as dressing} from '../shared/lakeside-dressing.js';
import {LAKESIDE_INTERIOR as interior} from '../shared/lakeside-interior.js';
import {oakLanding} from '../shared/treehouse.js';
import {createPassage} from '../public/space/passage.js';
import {PlaceMemory} from '../public/space/place-memory.js';

const bearing = 151 * Math.PI / 180;
const landing = {place:'yard', surface:'landing', position:oakLanding(.34, .12), yaw:bearing, pitch:-.2};
const hall = {place:'treehouse', surface:'01', position:[-2.88,-10.2], yaw:Math.PI, pitch:.2};
function walk(start, motion, forward = 1, oakReady = true) {
  const p = createPassage({space, dressing, interior, motion: () => motion});
  let state = start, moves = 0;
  for (let i=0; i<100; ++i) {
    const {move, veil} = p.frame(state, {forward}, i/30, {ready:true, oakReady});
    if (!motion) assert.equal(veil, 0);
    if (move) { moves++; state = move; }
  }
  return {moves, state};
}
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-8, x+' != '+y);
test('oak jamb transforms heading, pitch and offset exactly once for either motion setting', () => {
  for (const motion of [true,false]) for (const turn of [-.35,0,.27]) {
    const enter = walk({...landing, yaw:bearing+turn+2*Math.PI}, motion);
    assert.equal(enter.moves,1);
    assert.equal(enter.state.place,'treehouse');
    near(enter.state.position[0],-2.88); near(enter.state.pitch,-.2);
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
  let value;
  const storage = {setItem(k,v){value=v;},getItem(){return value;}};
  const memory = treehouse => new PlaceMemory({space, storage, interior, treehouse});
  for (const p of [landing,hall]) {
    memory(true).flush(p);
    const saved = memory(true).load();
    assert.equal(saved.surface,p.surface); assert.deepEqual(saved.position,p.position);
    assert.equal(memory(false).load(),null);
    value=JSON.stringify({...JSON.parse(value),surface:'bad'});
    assert.equal(memory(true).load(),null);
  }
});

test('place memory keeps coincident spiral turns distinct and rejects the open well', () => {
  let data;
  const storage={setItem(k,v){data=v;},getItem(){return data;}};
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
