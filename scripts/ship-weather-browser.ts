import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck} from './ship-browser-types.ts';
// --weather-deck uses surveyed standing poses to compare fixed views. The
// companionway circuits separately exercise continuous deck-to-deck travel.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {validShipPose} from '../shared/ship-walk.ts';
import {LONGBOAT} from '../shared/ship-plan.ts';
import {windClock} from '../shared/foliage.ts';

async function visit({browser,base,directory,shipBaselinePose,waitRender}: ShipCheck,phone: boolean) {
  const viewport=phone?{width:390,height:844}:{width:1250,height:810};
  const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:phone,hasTouch:phone,
    reducedMotion:phone?'reduce':'no-preference'});
  const tier=phone?'plain':'full',errors: string[] = [],frames: {file: string; seconds: number; status: string}[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const read=()=>page.evaluate(()=>window.spaceFeature('shipPreview').controls.state);
  async function at(s: number,p: number,yaw: number,pitch: number,surface='weather'){
    const pose={surface,position:[s,p],yaw,pitch};
    assert.ok(validShipPose(pose),JSON.stringify(pose));
    await page.evaluate(p=>{window.spaceFeature('shipPreview').pose=p;},pose);
    await waitRender(page);
  }
  async function press(action: string) {
    const selector=action.startsWith('#')?action:'[data-ship-action="'+action+'"]';
    const b=page.locator(selector);
    await b.waitFor({state:'visible',timeout:5000});
    if(phone) await b.tap({timeout:5000});
    else {await b.focus();await page.keyboard.press('Enter');}
    await waitRender(page);
  }
  const settled=(key: keyof import('../shared/ship-actions.ts').ShipState,value: number | string)=>page.waitForFunction(([k,v])=>window.spaceFeature('shipPreview').controls.state[k]===v,
    [key,value] as const,{timeout:10000});
  async function shot(name: string,seconds=6400) {
    const file=(phone?'phone-':'')+name+'.jpg';
    const {image,...info}=await page.evaluate(seconds=>{
      const s=window.__space,v=window.spaceFeature('shipPreview'),r=window.spaceFeature('renderer');
      const reset=r.info.autoReset;
      try {
        r.info.autoReset=false;
        if (!s.watchFrame) throw new Error('Missing watch frame');
        s.watchFrame(seconds);r.info.reset();s.watchFrame(seconds);
        const a=v.controls.state;
        return {pose:v.pose,eye:v.camera.position.toArray(),zoom:v.camera.zoom,mappedZoom:v.mapped.zoom,
          mode:a.mode,status:a.status,helm:a.helm,anchor:a.anchor,trim:a.trim,calls:r.info.render.calls,
          triangles:r.info.render.triangles,image:window.reviewCanvas().toDataURL('image/jpeg',.92).split(',')[1]};
      } finally {r.info.autoReset=reset;}
    },seconds);
    assert.equal(info.zoom,info.mappedZoom);
    if(phone || name.startsWith('sight-')) await page.screenshot({path:join(directory,file),quality:91});
    else await writeFile(join(directory,file),Buffer.from(image,'base64'));
    frames.push({file,seconds,...info});
    console.log(file,info.status);
  }
  try{
    await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p})),shipBaselinePose);
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+'/?check&tier='+tier);
    await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length);
    await press('#ship-button');
    await page.waitForFunction(()=>!!window.__space.shipPreview && !window.__space.openingShip);
    // Freeze the displayed clock for comparisons. Motion input ticks and
    // scoped control settings are left on the normal live path.
    await page.evaluate(()=>{
      const s=window.__space, draw=s.render.bind(s);
      s.render=snap=>{
        if (!snap) return;
        s.watchFrame=t=>draw(snap,snap.world.epoch+t*1000);
        return s.watchFrame(6400);
      };
    });
    await waitRender(page);
    await at(2.16,0,Math.PI/2,-.29);
    await shot('05');
    await press('helm');
    for(const [side,n,value] of [['port',2,-1],['starboard',4,1]] as const){
      for(let i=0;i<n;i++) await press(side);
      await settled('helm',value);
      await shot('wheel-'+side);
      await press('view');await shot('wake-'+side);await press('view');
    }
    await press('back');
    await at(4.05,0,-Math.PI/2,-.48,'hold');
    await shot('tiller');
    await at(1.66,0,-Math.PI/2,-.2);
    await press('wake');await shot('stern');await press('back');
    await at(LONGBOAT.s,LONGBOAT.p+1.35,Math.PI,-.68);
    await shot('longboat');
    for(const [id,mark,value] of [['ease',1,.28],['middle',2,.62],['draw',3,.72]] as const){
      await at(20.27,-3.35,Math.PI,-.35);
      await press('trim');await press('mark-'+mark);await settled('trim',value);
      if(mark===2) await shot('pins');
      await press('view');await shot('yard-'+id);
      if(mark===2 && !phone) await shot('gust',5878);
      await press('back');
      await at(16,3.1,-.86,.16);
      if(mark===1) await shot('06');
      if(mark!==2){
        await at(20.2,1.8,Math.PI/2,-.95);await shot('grating-'+id);
        await at(19.68,1.82,Math.PI/2,-.42,'living');await shot('mess-'+id);
      }
    }
    await at(33.4,.2,Math.PI/2,-.34);
    await shot('07');
    await press('windlass');await shot('windlass');await press('view');await shot('anchor-up');
    await press('lower');await settled('anchor',1);await shot('anchor-down');
    await press('haul');await settled('anchor',0);await press('back');
    await at(35.78,1.15,0,-.1);await press('bell');
    assert.ok((await read()).bell>0);
    await shot('watch-bell');await settled('bell',0);
    await at(42.2,0,Math.PI/2,.1);await shot('net');
    await at(16.79,-.24,1.4,.45);
    const pose=()=>page.evaluate(()=>window.spaceFeature('shipPreview').pose);
    const foot=await pose();
    await press('#ship-climb');const top=await pose();
    assert.equal(top.surface,'lookout');
    await shot('08');
    await at(15.55,-.24,Math.PI,-.64,'lookout');await shot('sling');
    await at(16.3,0,0,-.39,'lookout');await shot('oilskin');
    await at(top.position[0],top.position[1],top.yaw,top.pitch,top.surface);
    await press('aim');await press('zoom-3');
    for(const sight of ['eye','globe','wave']){
      await press(sight);assert.equal((await read()).sight,sight);
      await shot('sight-'+sight);
    }
    await page.keyboard.press('Escape');await waitRender(page);
    assert.deepEqual(await pose(),top);
    await press('#ship-climb');assert.deepEqual(await pose(),foot);
    await press('#ship-button');
    await page.waitForFunction(()=>!window.__space.aboard && window.__space.canPreviewShip);
    await press('#ship-button');
    await page.waitForFunction(()=>!!window.__space.shipPreview && !window.__space.openingShip);
    const saved=await read();
    assert.deepEqual([saved.helm,saved.trim,saved.anchor,saved.mode],[1,.72,0,'walking']);
    await at(2.16,0,Math.PI/2,-.29);
    await press('helm');await press('center');await settled('helm',0);await shot('center');
    assert.deepEqual(errors,[]);
    return {tier,viewport,reduced:phone,foot,top,restored:{helm:saved.helm,trim:saved.trim},frames,errors};
  }catch(error){
    console.error(errors);
    await page.screenshot({path:join(directory,'problem.jpg')});
    throw error;
  }finally{await page.close();}
}

export async function checkWeatherDeck(ctx: ShipCheck) {
  const report={browser:ctx.browser.version(),gust:windClock(5878),desktop:await visit(ctx,false),touch:await visit(ctx,true)};
  await writeFile(join(ctx.directory,'weather.json'),JSON.stringify(report,null,2)+'\n');
}
