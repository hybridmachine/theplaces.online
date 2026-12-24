import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldClient, keepStream, STREAM_RETRY_MIN, STREAM_RETRY_MAX } from '../public/world-client.ts';
import { sceneText, SceneDescriber } from '../public/scene-description.ts';
import { WorldStore } from '../src/store.ts';
import { birdPose } from '../shared/world.ts';

const epoch = 1_800_000_000_000;
const snapshot = (time: number, revision: number = 1, action: object | null = null) => ({
  serverTime: time, validUntil: time + 30_000,
  world: { id: 'stillwater', epoch, revision, action },
});
function deferred() { return Promise.withResolvers<ReturnType<typeof snapshot>>(); }

test('older timestamps, duplicate messages, and regressed revisions cannot replace the present', () => {
  let elapsed = 0, accepted = 0;
  const client = new WorldClient({ clock: () => elapsed, onSnapshot: () => accepted++ });
  const current = snapshot(epoch + 1000, 3);
  client.accept(current);
  elapsed = 1000;
  const before = client.now();
  assert.equal(client.accept(snapshot(epoch, 3)), false);
  assert.equal(client.accept(current), false);
  assert.equal(client.accept(snapshot(epoch + 1500, 2)), false);
  assert.equal(client.snapshot, current);
  assert.equal(client.now(), before);
  assert.equal(accepted, 1);
});

test('increased response latency cannot move an already rendered clock backward', () => {
  let elapsed = 0;
  const client = new WorldClient({ clock: () => elapsed });
  client.accept(snapshot(epoch));
  elapsed = 2000;
  assert.equal(client.now(), epoch + 2000);
  assert.equal(client.accept(snapshot(epoch + 1500)), true);
  assert.equal(client.now(), epoch + 2000);
  elapsed = 2400;
  assert.equal(client.now(), epoch + 2000);
  elapsed = 2600;
  assert.equal(client.now(), epoch + 2100);
});

test('an HTTP refresh arriving after a newer streamed message cannot undo a delivery', async () => {
  let elapsed = 0;
  const response = deferred();
  const client = new WorldClient({ clock: () => elapsed, request: () => response.promise });
  client.accept(snapshot(epoch, 1));
  const refresh = client.refresh();
  elapsed = 2000;
  const committed = snapshot(epoch + 2000, 2);
  client.accept(committed);
  response.resolve(snapshot(epoch + 1000, 1));
  assert.equal(await refresh, false);
  assert.equal(client.snapshot, committed);
  assert.equal(client.now(), epoch + 2000);
});

test('an expired snapshot triggers recovery even while the stream is still marked live', async () => {
  let elapsed = 0, requests = 0;
  const client = new WorldClient({ clock: () => elapsed, request: async () => { requests++; return snapshot(epoch + elapsed); } });
  client.accept(snapshot(epoch));
  elapsed = 29_999;
  assert.equal(await client.recover(false), false);
  elapsed = 30_001;
  assert.equal(client.now(), epoch + 30_000);
  assert.equal(client.isExpired(), true);
  assert.equal(await client.recover(false), true);
  assert.equal(requests, 1);
  assert.equal(client.isExpired(), false);
  assert.equal(client.now(), epoch + elapsed);
});

test('reconnect and visibility refreshes share one request, and failed retries are throttled', async () => {
  let elapsed = 0, requests = 0;
  const response = deferred();
  const client = new WorldClient({ clock: () => elapsed, request: () => { requests++; return response.promise; } });
  const first = client.refresh(), second = client.refresh();
  assert.equal(first, second);
  elapsed = 10_000;
  assert.equal(client.recover(true), first);
  await Promise.resolve();
  assert.equal(requests, 1);
  response.reject(new Error('Request timed out'));
  await assert.rejects(first, /timed out/);
  client.request = async () => { requests++; throw new Error('Offline'); };
  await assert.rejects(client.recover(true), /Offline/);
  elapsed = 14_999;
  assert.equal(await client.recover(true), false);
  assert.equal(requests, 2);
  client.request = async () => { requests++; return snapshot(epoch + elapsed); };
  elapsed = 15_000;
  assert.equal(await client.recover(true), true);
  assert.equal(requests, 3);
});

test('the bird cannot finish a delivery until the same snapshot contains its consequences', async () => {
  let elapsed = 0;
  const store = new WorldStore(':memory:', epoch);
  try {
    const client = new WorldClient({ clock: () => elapsed, request: async () => store.snapshot(epoch + elapsed) });
    client.accept(store.snapshot(epoch));
    const action = required(client.snapshot?.world.action, 'delivery');
    elapsed = action.end - epoch + 1;
    assert.equal(client.isExpired(), false, 'the transport lease has not yet expired');
    assert.equal(client.needsRefresh(), true, 'the pending action boundary requires fresh state');
    assert.equal(client.now(), action.end - 1);
    assert.equal(birdPose(action, client.now()).carrying, true);
    assert.equal(required(client.snapshot?.world.nest, 'nest').materials, 3);
    assert.equal(await client.recover(false), true);
    assert.equal(required(client.snapshot?.world.nest, 'nest').materials, 4);
    assert.equal(birdPose(required(client.snapshot?.world.action, 'delivery'), client.now()).carrying, false);
    assert.ok(client.now() >= action.end);
  } finally { store.close(); }
});

test('precise time remains readable without a live announcement on every clock update', () => {
  const store = new WorldStore(':memory:', epoch);
  try {
    const data = store.snapshot(epoch);
    const first = sceneText(data, epoch), later = sceneText(data, epoch + 20_000);
    assert.notEqual(later.description, first.description);
    assert.equal(later.announcement, first.announcement);
    const committed = store.snapshot(required(data.world.action, 'data.world.action').end);
    const delivered = sceneText(committed, committed.serverTime);
    assert.notEqual(delivered.announcement, first.announcement);
    assert.match(delivered.announcement, /4 strands gathered/);
    const night = sceneText(committed, committed.serverTime, { study: 'night' });
    assert.match(night.announcement, /Night/);
    assert.doesNotMatch(night.announcement, /\d\d:\d\d/);
    assert.ok(sceneText(data, epoch, {room: 'study'}).description.startsWith('Inside the cabin, in the study. '));
    assert.ok(!sceneText(data, epoch).description.startsWith('Inside'));
    assert.equal(sceneText(data, epoch, {room: 'study'}).announcement, sceneText(data, epoch).announcement);
  } finally { store.close(); }
});

test('a stream the server refused is reopened with backoff, while ordinary drops are left to the browser', () => {
  const sources: {readyState:number; closed:boolean; onerror():void; onmessage(event:MessageEvent):void; close():void}[]=[],timers: {fn():void; delay:number; cancelled?:boolean}[]=[],errors=[],messages=[];
  const stream=keepStream(()=>{const source={readyState:0,closed:false,onerror(){},onmessage(_event: MessageEvent){},close(){this.closed=true;}};sources.push(source);return source;},
    {onMessage:(event: MessageEvent)=>messages.push(event),onError:()=>errors.push(1),schedule:(fn,delay)=>{timers.push({fn,delay});return timers.length;},cancel:id=>{timers[required(id, 'id')-1].cancelled=true;},random:()=>.5});
  assert.equal(sources.length,1);
  // CONNECTING after a network drop: the browser retries by itself.
  sources[0].onerror();
  assert.equal(timers.length,0);assert.equal(errors.length,1);
  // CLOSED after an HTTP error such as 503: only a new source can reconnect.
  sources[0].readyState=2;sources[0].onerror();sources[0].onerror();
  assert.equal(timers.length,1);assert.equal(timers[0].delay,STREAM_RETRY_MIN);
  timers[0].fn();assert.equal(sources.length,2);
  sources[0].onerror();assert.equal(timers.length,1,'a replaced source cannot schedule another');
  sources[1].readyState=2;sources[1].onerror();
  assert.equal(timers[1].delay,STREAM_RETRY_MIN*2);
  for(let i=2;i<8;i++){timers[i-1].fn();sources[i].readyState=2;sources[i].onerror();}
  assert.equal(required(timers.at(-1), 'at result').delay,STREAM_RETRY_MAX);
  // A delivered message restores the shortest delay.
  required(timers.at(-1), 'at result').fn();const live=required(sources.at(-1), 'live');live.readyState=1;live.onmessage(new MessageEvent('message', {data:'{}'}));
  assert.equal(messages.length,1);
  live.readyState=2;live.onerror();assert.equal(required(timers.at(-1), 'at result').delay,STREAM_RETRY_MIN);
  stream.stop();assert.equal(required(timers.at(-1), 'at result').cancelled,true);assert.equal(live.closed,true);
  const count=sources.length;required(timers.at(-1), 'at result').fn();assert.equal(sources.length,count);
});

test('indoors the description says what is lit in the room', () => {
  const store = new WorldStore(':memory:', epoch);
  try {
    const data = store.snapshot(epoch), text = (options: object) => sceneText(data, epoch, options).description;
    const living = (lamp: boolean, fire: 'burning' | 'embers' | 'cold') => text({room: 'living room', lit: {room: 'living room', lamp, fire}});
    assert.ok(living(true, 'burning').startsWith('Inside the cabin, in the living room. The lamp is lit, and the fire is burning. '));
    assert.ok(living(false, 'embers').startsWith('Inside the cabin, in the living room. The lamp is out, and the fire\'s embers are glowing. '));
    assert.ok(living(true, 'cold').startsWith('Inside the cabin, in the living room. The lamp is lit, and the hearth is cold. '));
    const study = (lamp: boolean) => text({room: 'study', lit: {room: 'study', lamp, fire: null}});
    assert.ok(study(true).startsWith('Inside the cabin, in the study. The lamp is lit. '));
    assert.ok(study(false).startsWith('Inside the cabin, in the study. The lamp is out. '));
    assert.doesNotMatch(study(true), /fire|hearth|embers/);
    // In the yard nothing is said of lamps, and the announcement never changes with them.
    assert.doesNotMatch(text({lit: null}), /lamp/);
    assert.doesNotMatch(text({}), /lamp/);
    assert.equal(sceneText(data, epoch, {room: 'living room', lit: {room: 'living room', lamp: true, fire: 'burning'}}).announcement, sceneText(data, epoch).announcement);
  } finally { store.close(); }
});

test('a furnished room adds its fixed clause once, before what is lit', () => {
  const store = new WorldStore(':memory:', epoch);
  try {
    const data = store.snapshot(epoch), text = (options: object) => sceneText(data, epoch, options).description;
    const LIVING = 'A sofa and two armchairs are drawn up to the fire. ', HALL = 'Coats hang by the door and the stair climbs ahead. ';
    const lit = {room: 'living room', lamp: true, fire: 'burning'}, living = text({room: 'living room', lit, furnished: true});
    assert.ok(living.startsWith(`Inside the cabin, in the living room. ${LIVING}The lamp is lit, and the fire is burning. `));
    assert.equal(living.split(LIVING).length, 2);
    assert.ok(text({room: 'entry hall', lit: {room: 'entry hall', lamp: false, fire: null}, furnished: true}).startsWith(`Inside the cabin, in the entry hall. ${HALL}The lamp is out. `));
    for (const options of [{room: 'living room', lit, furnished: false}, {room: 'living room', lit}, {room: 'kitchen', lit, furnished: true}, {furnished: true}])
      assert.doesNotMatch(text(options), /sofa|armchairs|Coats hang/);
    assert.equal(sceneText(data, epoch, {room: 'living room', furnished: true}).announcement, sceneText(data, epoch, {room: 'living room'}).announcement);
    // the clause changes only with the room, so it does not make the describer speak or refresh on its own
    const described = [], announced = [], scene = new SceneDescriber({describe: (t: string) => described.push(t), announce: (t: string) => announced.push(t)});
    scene.update(data, epoch, {room: 'living room', lit, furnished: true});
    assert.equal(scene.rendered(data, epoch, {room: 'living room', lit, furnished: true}), false);
    assert.equal(scene.rendered(data, epoch, {room: 'living room', lit, furnished: false}), false);
    assert.equal(announced.length, 1);
  } finally { store.close(); }
});

test('kitchen and dining room descriptions include their furnished clause only when furnished', () => {
  const store = new WorldStore(':memory:', epoch);
  try {
    const data = store.snapshot(epoch), text = (options: object) => sceneText(data, epoch, options).description;
    const KITCHEN = 'A range stands on the back wall and a table in the middle. ';
    const DINING = 'A table is laid for six by the window. ';
    assert.ok(text({room: 'kitchen', lit: {room: 'kitchen', lamp: false, fire: null}, furnished: true})
      .startsWith(`Inside the cabin, in the kitchen. ${KITCHEN}The lamp is out. `));
    assert.doesNotMatch(text({room: 'kitchen', lit: {room: 'kitchen', lamp: false, fire: null}, furnished: false}), /range stands/);
    assert.ok(text({room: 'dining room', lit: {room: 'dining room', lamp: true, fire: null}, furnished: true})
      .startsWith(`Inside the cabin, in the dining room. ${DINING}The lamp is lit. `));
    assert.doesNotMatch(text({room: 'dining room', lit: {room: 'dining room', lamp: true, fire: null}, furnished: false}), /laid for six/);
  } finally { store.close(); }
});

test('the description is refreshed when a lamp or the fire changes', () => {
  const store = new WorldStore(':memory:', epoch);
  try {
    const data = store.snapshot(epoch), described: string[] = [], announced = [];
    const scene = new SceneDescriber({describe: (text: string) => described.push(text), announce: (text: string) => announced.push(text)});
    const at = (lamp: boolean, fire: 'burning' | 'embers' | 'cold') => ({room: 'living room', lit: {room: 'living room', lamp, fire}});
    scene.update(data, epoch, at(false, 'cold'));
    assert.equal(scene.rendered(data, epoch, at(false, 'cold')), false, 'nothing changed');
    assert.equal(scene.rendered(data, epoch, at(true, 'cold')), true);
    assert.match(required(described.at(-1), 'at result'), /The lamp is lit, and the hearth is cold/);
    assert.equal(scene.rendered(data, epoch, at(true, 'cold')), false);
    assert.equal(scene.rendered(data, epoch, at(true, 'burning')), true);
    assert.match(required(described.at(-1), 'at result'), /the fire is burning/);
    assert.equal(scene.rendered(data, epoch, {room: 'living room', lit: null}), true, 'the light no longer known');
    assert.equal(announced.length, 1, 'only update announces');
  } finally { store.close(); }
});
