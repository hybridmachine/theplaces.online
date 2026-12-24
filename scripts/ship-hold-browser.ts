import type {ShipCheck, Station} from './ship-browser-types.ts';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {stationVisit} from './ship-living-browser.ts';
import {LONGBOAT} from '../shared/ship-plan.ts';
import {stopDepth,maxDepth} from '../shared/ship-sounding.ts';

async function hold({page,phone,at,stand,press,settled,shot,light,read}: Station) {
  const walk=async(name: string,...args: [number, number, number, number])=>{await at(...args,'hold');await shot(name);};
  await stand('01');await press('helm');await press('port');await settled('helm',-.5);await press('back');
  await walk('15',6.3,-1.3,Math.PI,-.4);
  await walk('15-reverse',4.77,-1.24,2.24,-.39);
  await stand('11');await press('workshop');await shot('covered');
  await press('cover');await settled('cover',1);
  for(const [i,name] of [[1,'model-port'],[3,'model-starboard']] as const){
    await press('model-'+i);await settled('modelHelm',i-2);
    assert.equal((await read()).helm,-.5);
    await shot(name);
  }
  await press('star');await settled('star',1);await shot('pedestal');await press('back');
  await walk('tiller',3.94,0,-Math.PI/2,-.2);
  await walk('16',15.46,.77,0,-.29);
  await walk('16-reverse',17.27,.95,-.93,-.27);
  await walk('casks',20.1,-1.24,2.3,-.42);
  await stand('12');await press('cargo');
  const names=['globe','telescope','ship'];
  for(const i of (phone?[2,0,1]:[0,1,2])){
    await press('stencil-'+(i+1));await shot('mask-'+names[i]);
  }
  for(const i of (phone?[2,1,0]:[0,1,2])){
    await press('crate-'+(i+1));
    await page.waitForFunction(i=>window.spaceFeature('shipPreview').controls.state.crates[i]===1,i);
    await shot('crate-'+names[i]);
  }
  await press('stencil-3');await shot('open');await press('back');
  await walk('17',36.18,-.61,-1.04,-.71);
  await walk('17-reverse',33.74,-.67,.98,-.81);
  await stand('13');await press('sounding');await shot('reel');
  await press('disc');await shot('line');
  if(!phone) {
    await press('cast');
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.depth>1.2);
    await press('brake');
    const mark=(await read()).depth;
    assert.ok(mark>0 && mark<stopDepth);
    await shot('hold');assert.equal((await read()).depth,mark);
  }
  await press('cast');await settled('depth',stopDepth);await shot('glass');
  await press('back');await walk('glass-side',34.39,-.57,.93,-1.09);
  await stand('13');await press('sounding');await press('disc');
  await press('cast');
  if(!phone){
    await page.waitForFunction(d=>window.spaceFeature('shipPreview').controls.state.depth>d,stopDepth+.9);
    await shot('diverge');
  }
  await settled('depth',maxDepth);await shot('18');
  await press('back');
  await walk('oblique',34.39,-.57,.93,-1.09);
  await stand('13');await press('sounding');await press('disc');await press('heave');
  await settled('depth',stopDepth);await shot('rising');
  if(!phone) {
    await press('heave');await press('back');
    const stopped=await read();
    assert.equal(stopped.cast,0);assert.ok(stopped.depth>0);
    await press('sounding');
  }
  await press('notch-1');await settled('depth',0);await press('back');

  // Drive the same displayed calendar used by normal renders in short,
  // monotonic increments. No watch state or material flags are injected.
  const advance=async (seconds: number,count=10)=>page.evaluate(([seconds,count])=>{
    const s=window.__space;
    if (!s.watchFrame) throw new Error('Missing watch frame');
    for(let i=0;i<=count;i++) s.watchFrame(s.watchTime=seconds+i*.2);
  },[seconds,count]);
  const away=()=>at(3.94,0,-Math.PI/2,-.2,'hold');
  await stand('08');await press('mess');await press('leaf');await settled('leaf',1);
  await press('cup');await press('back');
  for(let n=0;n<2;n++) {
    await page.evaluate(value=>window.__space.shipAllVisible=value,n===1);
    await stand('09');await press('tea');
    if(n) await press('refill');
    await press(n?'mint':'orange');await press('pour');await settled('pour',1);
    await press('serve');await settled('tray',1);await press('back');
    await at(22.2,3.31,1.42,-.57);await advance(6400);
    assert.equal((await read()).tray,1);
    if(!n) await shot('watched-mess');
    await at(23.76,2.73,-.84,-.54);await advance(6402);
    assert.equal((await read()).tray,1);
    if(!n) await shot('watched-hatch');
    await away();await advance(6404,3);
    await at(22.2,3.31,1.42,-.57);await advance(6404.6,2);
    assert.equal((await read()).tray,1);
    await away();await advance(6405);
    const after=await read();
    assert.ok(after.returned && after.filled && after.cup && after.tray===0);
    await stand('09');await press('tea');await shot(n?'returned-mint':'returned-orange');await press('back');
  }
  await page.evaluate(()=>window.__space.shipAllVisible=false);
  await at(25.1,3.25,-1.57,-.23);await advance(4400);
  assert.equal((await read()).watch.peel,false);
  await away();await advance(4403);
  const morning=(await read()).watch;
  assert.ok(morning.peel && morning.soundings && morning.secured);
  await at(23.83,2.52,-.34,-.1);await shot('peel');
  await at(13.7,3.4,-1.43,-.31);await shot('slips');
  await at(LONGBOAT.s,LONGBOAT.p+1.6,Math.PI,-.52,'weather');await shot('secured');
  await at(28.08,-2.9,-Math.PI/2,-.28);await light('rain');await advance(4410);
  assert.equal((await read()).watch.rain,false);await shot('dry');
  await away();await advance(4413);assert.ok((await read()).watch.rain);
  await at(28.08,-2.9,-Math.PI/2,-.28);await shot('oilskin');
  await light('dusk');await away();await advance(4416);assert.ok((await read()).watch.halo);
  await at(14.57,-3.57,1.57,-.23);await shot('halo');
  await stand('05');await press('seat');await press('lantern');
  await press('closed');await shot('19');await press('pair');
  await settled('reply',1);await shot('20');await press('back');
  await settled('signal','steady');await press('lantern');await press('pair');
  await press('aim');await press('zoom-3');await settled('reply',1);await shot('reply-lens');
  await press('back');await light(null);
  const restored=await read();
  assert.ok(restored.returned && restored.cup && restored.watch.peel && !restored.watch.rain);
  // Abandon an inspection with the crates open. Only the actual helm
  // choice belongs to the next boarding, never the crew's response.
  await stand('12');await press('cargo');await press('#ship-button');
  await page.waitForFunction(()=>!window.__space.aboard && window.__space.canPreviewShip);
  await press('#ship-button');
  await page.waitForFunction(()=>!!window.__space.shipPreview && !window.__space.openingShip);
  const fresh=await read();
  assert.deepEqual([fresh.mode,fresh.helm,fresh.modelHelm,fresh.depth,fresh.crates,fresh.returned,fresh.cup],
    ['walking',-.5,0,0,[0,0,0],false,false]);
  await stand('12');await shot('reboard');
}

export async function checkHold(ctx: ShipCheck) {
  const report={browser:ctx.browser.version(),desktop:await stationVisit(ctx,false,hold),touch:await stationVisit(ctx,true,hold)};
  await writeFile(join(ctx.directory,'hold.json'),JSON.stringify(report,null,2)+'\n');
}
