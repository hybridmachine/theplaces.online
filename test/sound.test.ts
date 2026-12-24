import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ambience } from '../public/sound.ts';
import {WorldClient} from '../public/world-client.ts';
import {createBirdState,BIRD_ID} from '../shared/bird.ts';
import {createCottageState} from '../shared/cottage.ts';
import {distantReply,rustleLevel} from '../public/ambient-score.ts';
import {soundStudyFrame,SOUND_STUDY_SECONDS} from '../public/dev/sound-fixtures.ts';

import {audioHarness, automation, deferred, endedEvent, type Oscillator} from './audio-harness.ts';
test('concurrent audio toggles coalesce without scheduling a local bird timer', async t => {
  t.mock.method(globalThis,'setInterval',()=>{throw new Error('Bird sounds must follow shared actions');});
  const { audio, context, oscillators } = audioHarness();
  const resumed = deferred();
  context.resume = async () => { await resumed.promise; context.state = 'running'; };
  const first = audio.toggle(), second = audio.toggle();
  assert.equal(first, second);
  assert.equal(oscillators.length, 0);
  resumed.resolve();
  assert.equal(await first, true);
  assert.equal(oscillators.length, 0);
  const stopped = deferred();
  context.suspend = async () => { await stopped.promise; context.state = 'suspended'; };
  const off = audio.toggle();
  assert.equal(audio.toggle(), off);
  stopped.resolve();
  assert.equal(await off, false);
  assert.equal(oscillators.length, 0);
  assert.equal(await audio.toggle(), true);
  assert.equal(oscillators.length, 0);
  await audio.toggle();
  assert.equal(oscillators.length, 0);
});

test('the study presents each detail early and isolates it from lake ambience by default',()=>{
  assert.equal(SOUND_STUDY_SECONDS,20);
  const call=soundStudyFrame('lake',0),window=soundStudyFrame('cottage',0);
  assert.ok(call.display.bird.pending?.kind === 'call');
  assert.equal(call.display.bird.pending.phraseStart-call.display.now,2000);
  assert.equal(required(window.display.cottage.pending, 'window.display.cottage.pending').motionStart-window.display.now,2000);
  assert.equal(call.display.epoch,undefined);
  assert.equal(window.display.epoch,undefined);
  const breeze=soundStudyFrame('breeze',2);
  assert.ok(rustleLevel(breeze.display.epoch,breeze.display.now)>.1);
  assert.ok(soundStudyFrame('rain',0).rain>0);
  assert.ok(Number.isFinite(soundStudyFrame('lake',0,{background:true}).display.epoch));
});

test('removing background water keeps detail voices and rain available with bounded automation',async()=>{
  const {audio,context,oscillators}=audioHarness({background:false});await audio.toggle();
  assert.equal(required(audio.water, 'water gain').gain.value,0);
  audio.update(1,0,display(callingBird()));assert.equal(oscillators.length,3);
  for(let frame=0;frame<600;frame++){
    context.currentTime=frame/30;audio.update(1,(Math.sin(frame/60)+1)/2);
    assert.ok(automation(audio.rain).events<=2);
  }
  assert.equal(audio.waterTarget,0);assert.ok(automation(audio.rain).targets<=40);assert.ok(audio.rainTarget>0);
  audio.background=true;audio.update(1,.5);assert.equal(audio.waterTarget,.025);
  await audio.toggle();
});

function replyFor(bird: ReturnType<typeof createBirdState>) {
  assert.ok(bird.pending?.kind === 'call');
  return distantReply(bird.pending);
}
function answeredBird(){
  for(let i=0;i<100;i++){const bird=callingBird(`reply-${i}`);if(replyFor(bird))return bird;}
  throw new Error('No answering fixture');
}
function movingWindow(){
  const cottage=createCottageState(0,0);
  cottage.pending={id:'window-1',actor:cottage.residentId,kind:'casement',room:'main',from:0,target:1,start:1000,motionStart:6000,end:10000};
  return cottage;
}

test('leaf gusts share world time, leave substantial quiet, and attenuate in rain',()=>{
  let quiet=0,peak=0;
  for(let second=0;second<3600;second++){
    const level=rustleLevel(0,second*1000);quiet+=Number(level===0);peak=Math.max(peak,level);
    assert.equal(level,rustleLevel(1700000000000,1700000000000+second*1000));
    assert.ok(rustleLevel(0,second*1000,1)<=level);
  }
  assert.ok(quiet>3600*.7);assert.ok(peak>.1&&peak<=.22);
  assert.equal(rustleLevel(undefined,1000),0);assert.equal(rustleLevel(0,NaN),0);
});

test('leaf automation stays bounded and hold silences it while retaining the water bed',async()=>{
  const {audio,context,gain}=audioHarness();await audio.toggle();
  let peak=0;
  for(let frame=0;frame<1800;frame++){
    context.currentTime=frame/30;
    audio.update(1,0,{active:true,epoch:0,now:frame/30*1000,validUntil:100000});
    peak=Math.max(peak,audio.rustleTarget);assert.ok(automation(audio.rustle).events<=2);
  }
  assert.ok(peak>0);assert.ok(automation(audio.rustle).targets<=120);
  audio.hold();assert.equal(required(audio.rustle, 'rustle gain').gain.value,0);assert.ok(gain.targets>0);
  required(audio.rustle, 'rustle gain').gain.value=.002;audio.hold();
  assert.equal(required(audio.rustle, 'rustle gain').gain.value,0,'hold also cancels an envelope still fading toward zero');
  await audio.toggle();
});

test('a distant answer survives WorldClient completion-boundary waits without replay',async()=>{
  const {audio,context,oscillators}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');
  let elapsed=0;
  const client=new WorldClient({clock:()=>elapsed});
  assert.equal(client.accept({serverTime:5800,validUntil:12000,nextCommitAt:6600,
    world:{id:'test',epoch:0,revision:1,nest:{stage:'built'},bird}}),true);
  const tick=(at: number)=>{
    elapsed=at-5800;context.currentTime=10+elapsed/1000;
    const shown=required(client.snapshot, 'shown');
    audio.update(1,0,{bird:shown.world.bird,now:client.now(),active:!client.isExpired(),
      waitingForCommit:client.needsRefresh(),validUntil:Math.min(shown.validUntil,required(shown.nextCommitAt, 'commit'))});
  };
  await audio.toggle();tick(5800);
  assert.deepEqual(audio.pendingReply,reply);
  for(const at of [6600,6800,7200]){
    tick(at);
    assert.equal(client.needsRefresh(),true);assert.equal(client.isExpired(),false);
    assert.equal(client.now(),6599,'the display clock is held before the boundary');
    assert.equal(audio.replyNodes.size,0);assert.deepEqual(audio.pendingReply,reply);
  }
  assert.equal(client.accept({serverTime:7200,validUntil:30000,nextCommitAt:30000,
    world:{...required(client.snapshot, 'client.snapshot').world,revision:2,bird:{...bird,pending:null}}}),true);
  tick(7200);
  assert.equal(audio.replyNodes.size,0);assert.deepEqual(audio.pendingReply,reply);
  tick(reply.start-200);
  assert.equal(audio.replyNodes.size,2);assert.equal(oscillators.length,5);
  assert.ok(Math.abs(oscillators[3].starts[0]-(10+(reply.start-5800)/1000))<.00001);
  for(let i=0;i<100;i++)tick(reply.start-100);
  assert.equal(oscillators.length,5);
  for(const voice of [...audio.replyNodes])endedEvent(voice.osc.onended);
  assert.equal(audio.replyNodes.size,0);await audio.toggle();
});

test('commit waits silence details and require fresh timing before an answer',async()=>{
  for(const late of [false,true]){
    const {audio,context,oscillators}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');
    await audio.toggle();audio.update(1,0,display(bird));context.currentTime=1;
    audio.update(1,0,{...display(bird,6599),waitingForCommit:true});
    assert.deepEqual(audio.pendingReply,reply);assert.equal(audio.phraseNodes.size,0);
    const before={...display({...bird,pending:null},reply.start-100),validUntil:30000,epoch:-25000,
      cottage:movingWindow(),cottageActive:true,waitingForCommit:true};
    required(before.cottage.pending, 'before.cottage.pending').motionStart=reply.start;required(before.cottage.pending, 'before.cottage.pending').end=reply.start+4000;
    context.currentTime=4;audio.update(1,0,before);
    assert.equal(oscillators.length,3,'waiting never schedules a reply or casement');
    assert.equal(audio.rustleTarget,0);assert.deepEqual(audio.pendingReply,reply);
    audio.update(1,0,{...before,now:reply.start+(late?1:-100),waitingForCommit:false});
    assert.equal(audio.replyNodes.size,late?0:2);assert.equal(audio.pendingReply,null);
    await audio.toggle();
  }
});

test('commit waits cannot preserve replies across canceled visits or expired timing',async()=>{
  for(const mode of ['mute','hidden','pause','study','expired','invalid']){
    const {audio,context,setHidden}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');
    await audio.toggle();audio.update(1,0,display(bird));context.currentTime=1;
    const waiting={...display(bird,6599),waitingForCommit:true};
    audio.update(1,0,waiting);assert.deepEqual(audio.pendingReply,reply);
    if(mode==='mute'){await audio.toggle();await audio.toggle();}
    else if(mode==='hidden'){setHidden(true);await audio.visibility();setHidden(false);await audio.visibility();}
    else audio.update(1,0,{...waiting,...(mode==='invalid'?{validUntil:NaN}:{active:false})});
    assert.equal(audio.pendingReply,null,mode);
    audio.update(1,0,{...display({...bird,pending:null},reply.start-100),validUntil:30000});
    assert.equal(audio.replyNodes.size,0,mode);await audio.toggle();
  }
});

test('a commit wait before the audio call finishes cannot retain its answer',async()=>{
  const {audio,context}=audioHarness(),bird=answeredBird();await audio.toggle();
  audio.update(1,0,display(bird));assert.ok(audio.pendingReply);
  context.currentTime=.1;
  audio.update(1,0,{...display(bird,6599),waitingForCommit:true});
  assert.equal(audio.pendingReply,null);assert.equal(audio.phraseNodes.size,0);
  await audio.toggle();
});

test('missed calls, canceled visits, bad weather and short leases do not invent distant answers',async()=>{
  for(const mode of ['late','hold','night','rain','lease','missed-reply','hidden','pause']){
    const {audio,setHidden}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');await audio.toggle();
    audio.update(1,0,display(bird,mode==='late'?6001:5800));
    if(mode==='hold')audio.hold();
    if(mode==='hidden'){setHidden(true);await audio.visibility();setHidden(false);await audio.visibility();}
    if(mode==='pause')audio.update(1,0,{...display(bird),active:false});
    bird.pending=null;
    audio.update(mode==='night'?0:1,mode==='rain'?.5:0,{...display(bird,reply.start+(mode==='missed-reply'?1:-100)),validUntil:mode==='lease'?reply.start+50:30000});
    assert.equal(audio.replyNodes.size,0,mode);await audio.toggle();
  }
});

test('casement sound starts with committed motion, deduplicates, and releases nodes once',async()=>{
  const {audio,context,oscillators}=audioHarness(),cottage=movingWindow(),before=structuredClone(cottage);
  const frame={active:true,cottageActive:true,cottage,now:5800,validUntil:10000};
  await audio.toggle();context.currentTime=4;
  audio.update(1,0,{...frame,now:5000});assert.equal(oscillators.length,0);
  audio.update(1,0,frame);assert.equal(audio.cottageNodes.size,1);assert.equal(oscillators[0].starts[0],4.2);
  audio.update(1,0,structuredClone(frame));assert.equal(oscillators.length,1);assert.deepEqual(cottage,before);
  const voice=[...audio.cottageNodes][0],ended=voice.osc.onended;let disconnects=0;
  for(const node of [voice.osc,voice.gain,voice.filter])node.disconnect=()=>{disconnects++;};
  audio.hold();audio.hold();endedEvent(ended);assert.equal(disconnects,3);assert.equal(audio.cottageNodes.size,0);
  audio.update(1,0,frame);assert.equal(oscillators.length,1);await audio.toggle();
});

test('casement audio respects renderer, reduced-motion, lease and arrival boundaries',async()=>{
  for(const mode of ['static','paused','late','lease','wrong-action','invalid']){
    const {audio,oscillators}=audioHarness(),cottage=movingWindow();await audio.toggle();
    if(mode==='wrong-action')required(cottage.pending, 'cottage.pending').kind='light';
    if(mode==='invalid')required(cottage.pending, 'cottage.pending').motionStart=NaN;
    audio.update(1,0,{active:mode!=='paused',cottageActive:mode!=='static',cottage,now:mode==='late'?6001:5800,validUntil:mode==='lease'?6100:10000});
    assert.equal(oscillators.length,0,mode);await audio.toggle();
  }
});

test('mute, hide and inactive display stop all new voices and preserve opt-in',async()=>{
  for(const mode of ['mute','hidden','inactive','expired']){
    const {audio,context,setHidden}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');await audio.toggle();
    audio.update(1,0,display(bird));bird.pending=null;
    context.currentTime=4;
    const cottage=movingWindow();required(cottage.pending, 'cottage.pending').motionStart=reply.start;required(cottage.pending, 'cottage.pending').end=reply.start+4000;
    const frame={...display(bird,reply.start-100),cottage,cottageActive:true,validUntil:30000};
    audio.update(1,0,frame);assert.equal(audio.replyNodes.size,2);assert.equal(audio.cottageNodes.size,1);
    if(mode==='mute')await audio.toggle();
    else if(mode==='hidden'){setHidden(true);await audio.visibility();}
    else audio.update(1,0,{...frame,...(mode==='expired'?{validUntil:frame.now}:{active:false})});
    assert.equal(audio.replyNodes.size,0,mode);assert.equal(audio.cottageNodes.size,0,mode);
    if(audio.enabled)await audio.toggle();
  }
});

test('a renderer disappearing before the call sounds cannot leave a distant answer',async()=>{
  const {audio,context}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');await audio.toggle();
  audio.update(1,0,display(bird));assert.ok(audio.pendingReply);
  context.currentTime=.05;
  audio.update(1,0,{...display(bird,5850),birdActive:false});assert.equal(audio.pendingReply,null);
  context.currentTime=4;bird.pending=null;
  audio.update(1,0,{...display(bird,reply.start-100),validUntil:30000});assert.equal(audio.replyNodes.size,0);
  await audio.toggle();
});

test('a shortened snapshot lease cancels a queued distant answer',async()=>{
  const {audio,context}=audioHarness(),bird=answeredBird(),reply=required(replyFor(bird), 'reply');await audio.toggle();
  audio.update(1,0,display(bird));context.currentTime=4;bird.pending=null;
  const frame={...display(bird,reply.start-100),validUntil:30000};audio.update(1,0,frame);
  assert.equal(audio.replyNodes.size,2);
  audio.update(1,0,{...frame,validUntil:reply.start+50});assert.equal(audio.replyNodes.size,0);
  audio.update(1,0,frame);assert.equal(audio.replyNodes.size,0);
  await audio.toggle();
});

test('a rejected resume releases the transition without starting a phrase', async () => {
  const { audio, context, oscillators } = audioHarness();
  context.resume = async () => { throw new Error('Audio was blocked'); };
  await assert.rejects(audio.toggle(), /blocked/);
  assert.equal(audio.enabled, false);
  assert.equal(oscillators.length, 0);
  context.resume = async () => { context.state = 'running'; };
  assert.equal(await audio.toggle(), true);
  assert.equal(oscillators.length, 0);
  await audio.toggle();
});

test('master gain replaces old automation and rate-limits changing weather updates', async () => {
  const { audio, context, gain } = audioHarness();
  await audio.toggle();
  gain.value = .08;
  audio.update(1, 0);
  assert.equal(gain.events[0].value, .08, 'the current audible gain survives cancellation');
  const firstTargets = gain.targets;
  for (let frame = 1; frame <= 1800; frame++) {
    context.currentTime = frame / 30;
    audio.update(1, (Math.sin(frame / 80) + 1) / 2);
    assert.ok(gain.events.length <= 2, 'automation history stays bounded');
  }
  assert.ok(gain.targets - firstTargets <= 120, 'no more than two targets per second');
  await audio.toggle();
});

test('unchanged weather and suspended audio add no repeated automation events', async () => {
  const { audio, context, gain, setHidden } = audioHarness();
  await audio.toggle();
  audio.update(1, .5);
  for (let second = 1; second <= 60; second++) { context.currentTime = second; audio.update(1, .5); }
  assert.equal(gain.targets, 1);
  setHidden(true);
  await audio.visibility();
  for (let frame = 0; frame < 1000; frame++) audio.update(1, frame % 2);
  assert.equal(gain.targets, 1, 'frozen AudioContext time must not collect events');
  setHidden(false);
  await audio.visibility();
  context.currentTime++;
  audio.update(1, 1);
  assert.equal(gain.targets, 2);
  await audio.toggle();
  context.currentTime++;
  audio.update(1, 0);
  assert.equal(gain.targets, 2);
});

test('hiding the page during resume suspends audio after the pending toggle', async () => {
  const { audio, context, setHidden, oscillators } = audioHarness();
  const resumed = deferred();
  context.resume = async () => { await resumed.promise; context.state = 'running'; };
  const enabling = audio.toggle();
  setHidden(true);
  const visibility = audio.visibility();
  resumed.resolve();
  await Promise.all([enabling, visibility]);
  assert.equal(context.state, 'suspended');
  assert.equal(oscillators.length, 0);
  await audio.toggle();
  assert.equal(oscillators.length, 0);
});

function callingBird(id='phrase-1'){
  const bird=createBirdState(0,false);bird.locationId='oak-perch';
  bird.pending={id,actor:BIRD_ID,rulesVersion:1,kind:'call',from:'oak-perch',to:'oak-perch',start:1000,phraseStart:6000,end:6600,phaseSeed:0,phrase:'oak-phrase-1'};
  return bird;
}
const display=(bird: ReturnType<typeof createBirdState>,now: number=5800)=>({bird,now,active:true,validUntil:6600});

test('shared phrases use bounded look-ahead and deduplicate identical HTTP/SSE actions',async()=>{
  const {audio,context,oscillators}=audioHarness(),bird=callingBird(),before=structuredClone(bird);
  await audio.toggle();context.currentTime=10;
  audio.update(1,0,display(bird,5000));assert.equal(oscillators.length,0);
  audio.update(1,0,display(bird));assert.equal(oscillators.length,3);
  assert.deepEqual(oscillators.map(o=>o.starts[0]),[10.2,10.33,10.459999999999999]);
  for(let i=0;i<100;i++)audio.update(1,0,display(structuredClone(bird),5900));
  assert.equal(oscillators.length,3);assert.deepEqual(bird,before);
  for(const oscillator of oscillators)required(oscillator.onended, 'note release')();
  assert.equal(audio.phraseNodes.size,0);await audio.toggle();
});

test('two enabled clients map the same phrase to shared time despite different audio clocks',async()=>{
  const a=audioHarness(),b=audioHarness(),bird=callingBird();
  await a.audio.toggle();await b.audio.toggle();a.context.currentTime=10;b.context.currentTime=17;
  a.audio.update(1,0,display(bird,5800));b.audio.update(1,0,display(bird,5900));
  const worldA=5800+(a.oscillators[0].starts[0]-10)*1000,worldB=5900+(b.oscillators[0].starts[0]-17)*1000;
  assert.ok(Math.abs(worldA-worldB)<.001);assert.ok(Math.abs(worldA-6000)<.001);
  await a.audio.toggle();await b.audio.toggle();
});

test('phrase cleanup runs once across natural completion, cancellation, and late ended events',async()=>{
  const {audio}=audioHarness();await audio.toggle();
  audio.update(1,0,display(callingBird()));
  const voices=[...audio.phraseNodes],ended=voices.map(({osc})=>osc.onended),disconnects: string[]=[];
  for(const [i,{osc,gain}]of voices.entries()){
    osc.disconnect=()=>{disconnects.push(`osc-${i}`);if(i===1)throw new Error('Node already disconnected');};
    gain.disconnect=()=>{disconnects.push(`gain-${i}`);};
  }
  endedEvent(ended[0]);assert.equal(audio.phraseNodes.size,2);
  voices[1].osc.stop=()=>{assert.equal(voices[1].osc.onended,null);throw new Error('Already stopped');};
  audio.hold();audio.hold();
  for(const end of ended)endedEvent(end);
  assert.equal(audio.phraseNodes.size,0);
  assert.ok(voices.every(({osc})=>osc.onended===null));
  assert.deepEqual(disconnects,['osc-0','gain-0','osc-1','gain-1','osc-2','gain-2']);
  await audio.toggle();
});

test('mute, pause, study, hidden tabs, and invalid leases cancel queued sound without replay',async()=>{
  for(const mode of ['mute','pause','study','hidden','lease','boundary','unavailable']){
    const {audio,oscillators,setHidden}=audioHarness(),bird=callingBird();await audio.toggle();
    audio.update(1,0,display(bird));assert.equal(audio.phraseNodes.size,3);
    if(mode==='mute')await audio.toggle();
    else if(mode==='hidden'){setHidden(true);await audio.visibility();}
    else audio.update(1,0,{...display(bird),...(mode==='lease'?{validUntil:6100}:{active:false})});
    assert.equal(audio.phraseNodes.size,0,mode);assert.ok(oscillators.every(o=>o.stops.length===2),mode);
    if(mode==='mute')await audio.toggle();
    if(mode==='hidden'){setHidden(false);await audio.visibility();}
    audio.update(1,0,display(bird,5900));assert.equal(oscillators.length,3,`${mode} must not replay a canceled phrase`);
    await audio.toggle();
  }
});

test('late opt-in skips missed phrases and malformed bird state cannot create sound',async()=>{
  const {audio,oscillators}=audioHarness();await audio.toggle();
  audio.update(1,0,display(callingBird(),6001));assert.equal(oscillators.length,0);
  audio.update(1,0,display(callingBird(),5900));assert.equal(oscillators.length,0);
  const invalid=callingBird('bad');assert.ok(invalid.pending?.kind === 'call');invalid.pending.phraseStart=NaN;
  audio.update(1,0,display(invalid));assert.equal(oscillators.length,0);
  audio.update(1,0,display(callingBird('next')));assert.equal(oscillators.length,3);
  await audio.toggle();
});

test('ship cues need a live opted-in visit and stop on pause, hidden page, mute or return',async()=>{
  const {audio,context,oscillators,setHidden}=audioHarness();
  const aboard={active:true,now:10,validUntil:5000,ship:'weather'};
  audio.shipCue('home');
  assert.equal(audio.context,null);
  await audio.toggle();
  audio.shipCue('home');
  assert.equal(oscillators.length,0);
  audio.update(.7,.8,aboard);
  const deckWater=required(audio.waterTarget, 'deck water level');
  assert.ok(deckWater>0&&deckWater<.025);
  audio.shipCue('home');
  audio.shipCue('home');
  assert.equal(oscillators.length,6);
  assert.deepEqual(oscillators.map(o=>o.starts[0]),[0,0,0,.32,.32,.32]);
  context.currentTime=.12;
  audio.update(.7,.8,{...aboard,active:false});
  assert.equal(audio.shipNodes.size,0);
  assert.ok(oscillators.every(o=>o.onended===null));
  audio.shipCue('step');
  assert.equal(oscillators.length,6);
  audio.update(.7,.8,{...aboard,ship:'living'});
  assert.ok(required(audio.waterTarget, 'interior water level')<deckWater);
  audio.shipCue('step');
  audio.shipCue('step');
  assert.equal(audio.shipNodes.size,2);
  audio.update(.7,.8,{...aboard,ship:false});
  assert.equal(audio.shipNodes.size,0);
  assert.equal(audio.waterTarget,.025);
  audio.update(.7,.8,aboard);
  setHidden(true);
  audio.shipCue('rope');
  assert.equal(audio.shipNodes.size,0);
  setHidden(false);
  audio.shipCue('rope');
  assert.equal(audio.shipNodes.size,2);
  await audio.toggle();
  assert.equal(audio.shipNodes.size,0);
  audio.shipCue('bell');
  assert.equal(audio.shipNodes.size,0);
});

test('ship cues release their own voices once, and bounded scheduling ignores unknown names',async()=>{
  const {audio,context}=audioHarness();
  await audio.toggle();
  for(const name of ['step','rope','bell','shutter','page','glass','seat','lantern','reply','home',
    'chime0','chime2','chime4','chime7','chime9','lead','spoon','footfall','knock0','knock9']){
    audio.update(.8,.2,{active:true,ship:'hold',now:1000,validUntil:2000});
    audio.shipCue(name);
    assert.ok(audio.shipNodes.size>=2,name);
    for(const voice of [...audio.shipNodes]) {
      const release=voice.osc.onended;
      endedEvent(release);endedEvent(release);
    }
    assert.equal(audio.shipNodes.size,0);
  }
  audio.shipCue('constructor');audio.shipCue('whistle');
  assert.equal(audio.shipNodes.size,0);
  for(let i=0;i<100;i++) {
    context.currentTime+=.09;
    audio.shipCue('glass');
    assert.ok(audio.shipNodes.size<=16);
  }
  audio.update(.8,.2,{active:true,ship:'hold',now:1000,validUntil:1000});
  assert.equal(audio.shipNodes.size,0);
  await audio.toggle();
});

// ——— The jigsaw ———

const PUZZLE_CUES=['tip','rest','join','finish'];
// Every voice's highest pitch, and when it starts.
function puzzleHarness(options?: object){
  const it=audioHarness(options),{context}=it,heard: Oscillator[]=[],{createOscillator}=context;
  context.createOscillator=()=>{
    const oscillator=createOscillator(),{frequency}=oscillator;
    frequency.setValueAtTime=hz=>{oscillator.hz=hz;};heard.push(oscillator);return oscillator;
  };
  return {...it,heard};
}

test('the jigsaw makes its sounds in the cottage, and none before the visitor has asked for sound',async()=>{
  for(const name of PUZZLE_CUES){
    const {audio,heard,setHidden,context}=puzzleHarness();
    audio.puzzleCue(name);assert.equal(audio.context,null,'nor is anything made ready');
    await audio.toggle();assert.equal(audio.ship,false);
    audio.puzzleCue(name);assert.ok(audio.puzzleNodes.size>0,name);
    context.currentTime=5;const before=audio.puzzleNodes.size;
    setHidden(true);audio.puzzleCue(name);assert.equal(audio.puzzleNodes.size,before,'hidden');
    await audio.visibility();assert.equal(audio.puzzleNodes.size,0,'and what was sounding is over');
    setHidden(false);await audio.visibility();context.currentTime=10;audio.puzzleCue(name);assert.ok(audio.puzzleNodes.size>0);
    const count=heard.length;await audio.toggle();assert.equal(audio.puzzleNodes.size,0,'muted');
    context.currentTime=20;audio.puzzleCue(name);assert.equal(audio.puzzleNodes.size,0);assert.equal(heard.length,count);
  }
  const {audio}=puzzleHarness();await audio.toggle();
  for(const name of ['constructor','cheer','',undefined])audio.puzzleCue(name);
  assert.equal(audio.puzzleNodes.size,0);await audio.toggle();
});

test('the jigsaw goes on sounding while the view is paused or in a light study',async()=>{
  const {audio}=puzzleHarness();await audio.toggle();
  audio.puzzleCue('finish');const {size}=audio.puzzleNodes;
  audio.hold();audio.update(1,0,{active:false,now:0,validUntil:1});assert.equal(audio.puzzleNodes.size,size);
  required(audio.context, 'audio context').currentTime=4;audio.puzzleCue('join');assert.ok(audio.puzzleNodes.size>size);
  await audio.toggle();
});

test('joins are never quite the same, and never far from it',async()=>{
  const {audio,context,heard}=puzzleHarness(),pitches=new Set<number>();await audio.toggle();
  for(let i=0;i<200;i++){
    context.currentTime=i;heard.length=0;audio.puzzleCue('join');pitches.add(required(heard[0].hz, 'recorded frequency'));audio.cancelVoices(audio.puzzleNodes);
  }
  const all=[...pitches],low=Math.min(...all),high=Math.max(...all);
  assert.ok(all.length>20);assert.ok(high/low>1.01&&high/low<=1.04+1e-9,`${low} to ${high}`);
  await audio.toggle();
});

test('jigsaw sounds never pile up, and a join is heard instead of the rest it comes with',async()=>{
  const counted=async (names: [string, number][])=>{
    const {audio,context,heard}=puzzleHarness();await audio.toggle();
    for(const [name,at] of names){context.currentTime=at;audio.puzzleCue(name);}
    const result=[audio.puzzleNodes.size,heard.length];await audio.toggle();return result;
  };
  const [[join],[rest],[tip],[finish]]=await Promise.all(['join','rest','tip','finish'].map(name=>counted([[name,0]])));
  assert.deepEqual((await counted([['join',0],['join',.059]]))[0],join);
  assert.deepEqual((await counted([['join',0],['join',.061]]))[0],join*2);
  assert.equal((await counted([['rest',0],['join',.02]]))[0],join,'the join takes over');
  assert.equal((await counted([['join',0],['rest',.02]]))[0],join,'and is not talked over');
  assert.equal((await counted([['join',0],['finish',.13]]))[0],join+finish);
  assert.equal((await counted([['tip',0],['rest',.5]]))[0],tip+rest);
  const many=await counted(Array.from({length:60},(_,i)=>[i%2?'join':'rest',i*.07]));assert.ok(many[0]<=24,`${many[0]} at once`);
});

test('a jigsaw voice is let go once, and one that fails to start says nothing',async()=>{
  const {audio,context}=puzzleHarness();await audio.toggle();
  for(const name of PUZZLE_CUES){
    context.currentTime+=5;audio.puzzleCue(name);
    for(const voice of [...audio.puzzleNodes]){const release=voice.osc.onended;endedEvent(release);endedEvent(release);}
    assert.equal(audio.puzzleNodes.size,0);
  }
  for(const broken of ['createGain','createBiquadFilter','createBufferSource','createOscillator'] as const){
    const real=context[broken];context[broken]=()=>{throw new Error('no more nodes');};
    for(const name of PUZZLE_CUES){context.currentTime+=5;assert.doesNotThrow(()=>audio.puzzleCue(name),`${broken}, ${name}`);}
    Object.assign(context, {[broken]:real});audio.cancelVoices(audio.puzzleNodes);
  }
  context.currentTime+=5;audio.puzzleCue('join');assert.ok(audio.puzzleNodes.size>0,'and it is not given up for good');
  await audio.toggle();
});

// ——— What the jigsaw's sounds are made of ———

// A context that keeps what each node is told, so that a sound can be followed from its first moment to its last. `stale` gives back
// only the value a gain was set to, and not where its ramps have got to, as some browsers do.
function recordedAudio({stale=false}={}){
  interface Recording {
    kind: string;
    to: Recording[];
    off: number;
    starts?: number | null;
    stops?: number;
    gain?: ReturnType<typeof param>;
    frequency?: ReturnType<typeof param>;
    onended?: (() => void) | null;
    connect(next: Recording): void;
    disconnect(): void;
  }
  const made: Recording[] = [];
  const node = <T extends object>(kind: string, rest: T) => {
    const it: Recording = {
      kind, to: [], off: 0,
      connect(next) { this.to.push(next); },
      disconnect() { this.off++; },
    };
    const recorded = Object.assign(it, rest);
    made.push(recorded);
    return recorded;
  };
  const param=(first=0)=>{
    const it={events:new Array<{how:string;value:number;time:number}>(),set:first,
      get value(){return stale?it.set:it.at(context.currentTime);},set value(v){it.set=v;},
      setValueAtTime(value: number,time: number){it.events.push({how:'set',value,time});},linearRampToValueAtTime(value: number,time: number){it.events.push({how:'linear',value,time});},
      exponentialRampToValueAtTime(value: number,time: number){it.events.push({how:'exponential',value,time});},setTargetAtTime(value: number,time: number){it.events.push({how:'set',value,time});},
      cancelScheduledValues(time: number){it.events=it.events.filter(e=>e.time<time);},
      at(time: number){
        let from={value:it.set,time:-Infinity};
        for(const e of it.events){
          if(e.time<=time){from=e;continue;}
          if(e.how==='set')break;
          const k=(time-from.time)/(e.time-from.time);return e.how==='linear'?from.value+(e.value-from.value)*k:from.value*(e.value/from.value)**k;
        }
        return from.value;
      }};
    return it;
  };
  type SourceTimes = {starts: number | null; stops: number};
  const source=(kind: string)=>node(kind,{starts:null,stops:Infinity,start(this: SourceTimes,at: number=0,_from: number,length: number=Infinity){this.starts=at;this.stops=Math.min(this.stops,at+length);},stop(this: SourceTimes,at=context.currentTime){this.stops=Math.min(this.stops,at);}});
  const context={state:'suspended',currentTime:0,sampleRate:10,destination:node('out',{}),
    createGain:()=>node('gain',{gain:param(1)}),createOscillator:()=>Object.assign(source('note'),{frequency:param(440)}),createBufferSource:()=>source('noise'),
    createBiquadFilter:()=>node('filter',{frequency:param(350),Q:param(1)}),createBuffer:(_channels: number,length: number)=>({getChannelData:()=>new Float32Array(length)}),
    async resume(){this.state='running';},async suspend(){this.state='suspended';}};
  const audio=new Ambience({createContext:()=>context,isHidden:()=>false});
  // Everything started since, each with the gain that shapes it and all it passes through.
  type Started = Recording & {starts: number; stops: number};
  const since = (from: number) => made.slice(from)
    .filter((n): n is Started => typeof n.starts === 'number' && typeof n.stops === 'number')
    .map(osc => {
      const path: Recording[] = [osc];
      while (path.length < 9 && path[path.length - 1].to[0]) path.push(path[path.length - 1].to[0]);
      return {osc, path, shape: required(path.find(n => n.kind === 'gain')?.gain, 'gain envelope')};
    });
  const play=(name: string,at: number)=>{context.currentTime=at;const from=made.length;audio.puzzleCue(name);return since(from);};
  return {audio,context,made,since,play};
}
const NOISE=.6;   // at the most, how much of a noise's gain is left of it past its filter
type Voices = ReturnType<ReturnType<typeof recordedAudio>['since']>;
const loudness=(voices: Voices,time: number)=>voices.reduce((sum,{osc,shape})=>sum+(time>=osc.starts&&time<osc.stops?shape.at(time)*(osc.kind==='noise'?NOISE:1):0),0);
const loudest=(voices: Voices)=>{const end=Math.max(...voices.map(v=>v.osc.stops)),start=Math.min(...voices.map(v=>v.osc.starts));assert.ok(Number.isFinite(end));let most=0;for(let t=start;t<end;t+=.0005)most=Math.max(most,loudness(voices,t));return most;};

test('every jigsaw sound comes from nothing, goes back to nothing, and is over',async()=>{
  const {audio,play}=recordedAudio();await audio.toggle();let at=0;
  for(const name of PUZZLE_CUES)for(const {osc,shape} of play(name,at+=10)){
    const {starts,stops}=osc,length=stops-starts,what=`${name}, ${osc.kind} at ${(starts-at).toFixed(2)}`;
    assert.ok(starts>=at&&stops-at<=2.5,`${what} stops at ${stops-at}`);assert.equal(shape.at(starts),0,`${what} starts at once`);assert.ok(Math.abs(shape.at(stops))<1e-6,`${what} is cut off at ${shape.at(stops)}`);
    // Not by a jump on the way, either: no tenth of a millisecond takes more than a fifth of the whole.
    let most=0,step=0,last=0;for(let t=starts;t<=stops;t+=.0001){const v=shape.at(t);most=Math.max(most,v);step=Math.max(step,Math.abs(v-last));last=v;}
    assert.ok(most>0,`${what} is silent`);assert.ok(step<=most*.2,`${what} jumps`);assert.ok(length>=.015,what);
  }
  await audio.toggle();
});

test('jigsaw sounds go by the one master gain, so that what turns the rest down turns them down',async()=>{
  const {audio,play,context}=recordedAudio();await audio.toggle();let at=0;
  for(const name of PUZZLE_CUES)for(const {path} of play(name,at+=10)){assert.ok(path.some(node=>node===audio.master),name);assert.ok(path.every(n=>n.to.length<=1));assert.equal(path.at(-1),context.destination);}
  await audio.toggle();
});

// A ceiling only: how loud each is under it is for the ear.
test('no jigsaw sound is as loud as the bird or the usual rain',async()=>{
  const {audio,play,since,made,context}=recordedAudio();await audio.toggle();let at=5;
  const from=made.length;context.currentTime=at;audio.phrase(at);const bird=loudest(since(from)),usual=.61;
  audio.update(1,usual,{active:false,now:0,validUntil:1});const rain=audio.rainTarget*NOISE;assert.ok(bird>.1&&rain>.1,`${bird}, ${rain}`);
  for(const name of PUZZLE_CUES){const level=loudest(play(name,at+=10));assert.ok(level>.01&&level<Math.min(bird,rain),`${name}: ${level} against ${bird} and ${rain}`);}
  await audio.toggle();
});

test('a finished picture has a short run of notes, and nothing after about two seconds',async()=>{
  const {audio,play}=recordedAudio();await audio.toggle();
  const notes=play('finish',1),starts=new Set(notes.map(v=>v.osc.starts)),pitches=new Set(notes.filter(v=>v.osc.kind==='note').map(v=>Math.round(required(v.osc.frequency, 'note frequency').at(v.osc.starts))));
  assert.ok(starts.size>=3&&pitches.size>=3,`${starts.size} notes`);const end=Math.max(...notes.map(v=>v.osc.stops))-1;assert.ok(end>1.5&&end<2.5,`${end} s`);
  await audio.toggle();
});

test('a rest that a join takes over from is faded out, and let go of',async()=>{
  for(const stale of [false,true]){
    const {audio,play}=recordedAudio({stale});await audio.toggle();
    const rest=play('rest',1),before=rest.map(v=>v.shape.at(1.01)),join=play('join',1.01);assert.ok(before[0]>.005&&join.length);
    rest.forEach(({osc,path,shape},i)=>{
      assert.ok(shape.at(1.01)<=before[i]+1e-9,'it is never made louder');
      if(!stale){assert.ok(Math.abs(shape.at(1.01)-before[i])<1e-9,'it goes on from where it was');assert.ok(shape.at(1.012)>before[i]*.5,'and is not cut dead');}
      assert.equal(shape.at(1.03),0,'but is soon gone');
      endedEvent(osc.onended);for(const node of path.filter(n=>n!==audio.master&&n.kind!=='out'))assert.equal(node.off,1,`its ${node.kind}`);
    });
    assert.equal(audio.puzzleNodes.size,join.length);await audio.toggle();
  }
});
