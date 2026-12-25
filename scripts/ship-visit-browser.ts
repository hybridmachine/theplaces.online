import {installFeatureCheck} from './browser-assertions.ts';
import type {Pose} from '../shared/walker.ts';
import type {ShipCheck} from './ship-browser-types.ts';
import type {Page} from 'playwright';
// Posed comparison frames are separate from keyboard/touch and performance runs.
// Use the real renderer and clock at a repeatable displayed instant.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {stormAim} from '../public/space/ship/landmarks.ts';
import {validShipPose} from '../shared/ship-walk.ts';

interface DrawPass {pass: string; calls: number; triangles: number}

const desktop={width:1000,height:600}, phone={width:390,height:844};
const fixture={place:'cabin',floor:1,position:[7.6,9.5],yaw:Math.PI*1.5,pitch:-.05};
const mark=(surface: string,s: number,p: number,yaw: number,pitch: number)=>({surface,position:[s,p],yaw,pitch});
const main=mark('weather',18,-3.1,3.6,-.2), cabin=mark('living',5.46,-.24,-1.503,-.26);
const painting=mark('weather',16,3.1,-.86,.16);
const signal=mark('living',1.64,.85,-.91,-.33);
const poses={
  '04':main,'05':mark('weather',2.16,-.39,1.305,-.4),'06':painting,'09':cabin,
  '19':signal,'20':{...painting,...stormAim(painting)},
  'rail-reverse':mark('weather',18,-3.1,1.22,-.34),
  'helm-reverse':mark('weather',4.24,-.32,-1.47,-.46),
  'desk':mark('living',3.36,1.7,-.14,-.57),
  'cabin-reverse':mark('living',1.64,0,1.52,-.24),
  'seat':mark('living',1.64,0,-1.57,-.15)
};

export async function open(ctx: ShipCheck,tier: string | null,viewport=desktop,reduced=false) {
  const page=await ctx.browser.newPage({viewport,deviceScaleFactor:1,isMobile:viewport===phone,hasTouch:viewport===phone,reducedMotion:reduced?'reduce':'no-preference'});
  const errors: string[] = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
  await page.addInitScript(installFeatureCheck);
  await page.addInitScript(p=>{if(!sessionStorage.seeded) {sessionStorage.seeded='1';localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p}));}},ctx.shipBaselinePose);
  await page.goto(ctx.base+'/?check'+(tier?'&tier='+tier:''));
  await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length,null,{timeout:60000}).catch(async error=>{
    console.log(errors,await page.evaluate(()=>[window.__space?.state,window.__space?.bottleCheck?.hit,window.__space?.inside?.pending]));
    throw error;
  });
  return {page,errors};
}

export async function checkReview(ctx: ShipCheck) {
  const frames: {file: string; model: number; pose: Pose; light: string; variant: string; viewport: typeof desktop; tier: string; passes: DrawPass[]}[]=[];
  for(const [tier,viewport,pass] of [['full',desktop,'full'],['full',phone,'phone'],['plain',desktop,'plain']] as const) {
    console.log('starting',pass);
    const {page,errors}=await open(ctx,tier,viewport);
    try {
      await page.evaluate(()=>{
        const s=window.__space, draw=s.render.bind(s);
        s.render=snapshot=>{
          if (!snapshot) return;
          s.frame=light=>draw(snapshot,snapshot.world.epoch+1234000,light);
          return window.spaceFeature('frame')(s.reviewLight??'day');
        };
      });
      await ctx.waitRender(page);
      async function shot(id: string,variant: string,pose: Pose,light='day') {
        const {jpg,...stats}=await page.evaluate(({id,variant,pose,light})=>{
          const s=window.__space, r=window.spaceFeature('renderer'), v=s.shipPreview;
          if(pose.surface) window.spaceFeature('shipPreview').pose={...pose,surface:pose.surface};
          else s.state=pose;
          s.shipVariant=variant;
          s.reviewLight=light;
          const reset=r.info.autoReset;
          r.info.autoReset=false;
          try {
            window.spaceFeature('frame')(light);
            r.info.reset();
            const passes: DrawPass[]=[],render=r.render;
            try {
              r.render=function(scene,eye){
                const {calls,triangles}=r.info.render;
                const result=render.call(this,scene,eye);
                passes.push({pass:scene===v?.scene?'ship':scene===window.spaceFeature('inside').scene?'cabin':'isMesh' in scene && scene.isMesh?'optics':'surroundings',
                  calls:r.info.render.calls-calls,triangles:r.info.render.triangles-triangles});
                return result;
              };
              if(id==='03') window.spaceFeature('shipPreview').path.cabin(.82);
              else window.spaceFeature('frame')(light);
            } finally { r.render=render; }
            return {calls:r.info.render.calls,triangles:r.info.render.triangles,passes,live:s.live,
              visible:v?.decks.visible,mode:v?.controls.state.mode,signal:v?.controls.state.signal,
              reply:v?.controls.state.reply,lit:v?.decks.lit,model:window.spaceFeature('bottleGroup').userData.celestial.lamp,
              jpg:r.domElement.toDataURL('image/jpeg',.93).split(',')[1]};
          } finally {r.info.autoReset=reset;}
        },{id,variant,pose,light});
        const file=[id,pass,variant].join('-')+'.jpg';
        await writeFile(join(ctx.directory,file),Buffer.from(jpg,'base64'));
        frames.push({file,pose,light,variant,viewport,tier,...stats});
      }
      const home=ctx.shipBaselinePose;
      await shot('01','final',fixture);
      await shot('02','final',home);
      assert.equal(frames[frames.length-1].model,1,'the first approach is lit');
      await page.evaluate(()=>window.__space.previewShip());
      await ctx.waitRender(page);
      await shot('03','final',main,'dusk');
      assert.equal(frames[frames.length-1].model,1,'the first crossing is lit');

      // No drift between passes or between the short flashes and long answer.
      await page.evaluate(()=>{window.__space.step=()=>{};});
      for(const [id,pose] of Object.entries(poses)) {
        assert.ok(validShipPose(pose),'unsafe review pose '+id);
        const dusk=id==='19'||id==='20';
        await page.evaluate(({pose,id,dusk})=>{
          const s=window.__space,v=window.spaceFeature('shipPreview'),c=v.controls;
          v.pose=pose;
          s.reviewLight=dusk?'dusk':'day';
          window.spaceFeature('frame')(s.reviewLight);
          c.sync(pose,true);
          if(id==='19'||id==='20'){
            c.sync({...window.spaceFeature('shipPreview').pose,surface:'living',position:[1.64,0]},true);
            c.activate('lantern');
            c.activate(id==='19'?'steady':'pair');
            if(id==='19') c.back();
            if(id==='20'){
              for(let i=0;i<25;i++) c.step(pose,{},.1);
              c.back();
              if(!c.state.reply) throw Error('No active reply');
            }
          }
          if(id==='seat') c.activate('seat');
        },{pose,id,dusk});
        for(const variant of pass==='full'?['bare','lit','furnished','final']:['final'])
          await shot(id,variant,pose,dusk?'dusk':'day');
        await page.evaluate(()=>{window.spaceFeature('shipPreview').controls.back();});
      }
      const lightModel=(light: string)=>page.evaluate(light=>{
        const s=window.__space,c=window.spaceFeature('shipPreview').controls;
        s.reviewLight=light; window.spaceFeature('frame')(light);
        c.sync({...window.spaceFeature('shipPreview').pose,surface:'living',position:[1.64,0]},true);
        c.activate('lantern'); c.activate('steady'); c.step(window.spaceFeature('shipPreview').pose,{},.1);
        window.spaceFeature('frame')(s.reviewLight);
      },light);
      await lightModel('night');
      await page.evaluate(()=>{
        window.__space.finishShip();
      });
      await shot('24','final',home,'night');
      assert.ok(frames[frames.length-1].model>0,'returned light');
      assert.deepEqual(errors,[]);
      console.log(pass,frames.length,'captures');
    } finally { await page.close(); }
  }
  await writeFile(join(ctx.directory,'review.json'),JSON.stringify({browser:ctx.browser.version(),motion:1234,frames},null,2)+'\n');
}

// A real request/cancel, clicks and reloads. Use posed visits only for
// repeatable timing and resource counts. --actions covers the walking route.
async function recovery(ctx: ShipCheck) {
  const {page,errors}=await open(ctx,'full');
  try {
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('a-view:place:lakeside-cottage')??'null'));
    await page.evaluate(()=>{window.__space.state.yaw+=Math.PI;});
    await ctx.waitRender(page);
    assert.equal(await page.evaluate(()=>window.__space.canPreviewShip),false);
    await page.evaluate(home=>{window.__space.state=home;},ctx.shipBaselinePose);
    await page.waitForFunction(()=>window.__space.canPreviewShip);
    assert.equal(await page.evaluate(async()=>{
      const s=window.__space, loading=s.previewShip();
      const stage=s.shipStage, keep=s.captureKind;
      s.leaveShip();
      await loading;
      return stage==='preparing' && keep===null && !s.aboard;
    }),true);
    const point=await page.evaluate(()=>{
      const s=window.__space,[x,y,z]=window.spaceFeature('bottleGroup').userData.celestial.knot;
      const q=s.camera.position.clone().set(x,z,-y).project(s.camera);
      return [(1+q.x)*innerWidth/2,(1-q.y)*innerHeight/2];
    });
    await page.mouse.click(point[0],point[1]);
    await page.waitForFunction(()=>window.__space.shipStage==='shrinking');
    await page.keyboard.down('w');
    await page.keyboard.press('Escape');
    await page.keyboard.up('w');
    await page.waitForFunction(()=>!window.__space.aboard);
    await ctx.waitRender(page);
    assert.deepEqual(await page.evaluate(()=>window.__space.state.position),ctx.shipBaselinePose.position);
    await page.evaluate(()=>{const s=window.__space; s.shipFailure='room';return s.previewShip();});
    assert.equal(await page.evaluate(()=>{const s=window.__space;s.shipFailure=null;return s.canPreviewShip;}),true);
    await page.evaluate(()=>{window.__space.previewShip();});
    await page.waitForFunction(()=>window.__space.shipStage==='shrinking');
    await page.reload();
    await page.waitForFunction(()=>window.__space?.canPreviewShip);
    assert.equal((await saved()).version,2);
    await page.evaluate(()=>window.__space.previewShip());
    await page.evaluate(p=>{window.spaceFeature('shipPreview').pose=p;},poses.desk);
    await ctx.waitRender(page);
    await page.locator('[data-ship-action=log]').click();
    await ctx.waitRender(page);
    await page.reload();
    await page.waitForFunction(()=>window.__space?.shipStage==='aboard');
    const record=await saved();
    assert.equal(record.version,4);
    assert.deepEqual(record.position,poses.desk.position);
    assert.equal(await page.evaluate(()=>window.spaceFeature('shipPreview').controls.state.mode),'walking');
    await page.evaluate(p=>{window.spaceFeature('shipPreview').pose=p;},signal);
    await ctx.waitRender(page);
    for(const id of ['lantern','steady','aim','zoom-3']) await page.locator('[data-ship-action='+id+']').click();
    await page.locator('#pause-button').click();
    await page.locator('#keep-button').click();
    await page.locator('#keep-details').waitFor({state:'visible'});
    const caption=await page.locator('#keep-mode').textContent();
    assert.match(caption??'',/Celestial.*Paused view.*aiming/);
    await page.screenshot({path:join(ctx.directory,'postcard.jpg'),quality:93});
    await page.locator('#keep-cancel').click();
    await page.locator('#pause-button').click();
    await page.locator('#ship-button').click();
    await page.waitForFunction(()=>!window.__space.aboard);
    assert.equal(await page.evaluate(()=>window.spaceFeature('bottleGroup').userData.celestial.lamp),1);
    assert.deepEqual(errors,[]);
    const approaches=[];
    for(const home of [ctx.shipBaselinePose,{...ctx.shipBaselinePose,position:[1.754,9.79],yaw:5.63,pitch:-.35}]) {
      await page.evaluate(p=>{window.__space.state=p;},home);
      await ctx.waitRender(page);
      await page.waitForFunction(()=>window.__space.canPreviewShip);
      await page.evaluate(()=>window.__space.previewShip());
      const residual=await page.evaluate(async()=>{
        const {cabinEyeToShip}=await import('/shared/lakeside-ship.js');
        const s=window.__space,v=window.spaceFeature('shipPreview'), knot=window.spaceFeature('bottleGroup').userData.celestial.knot;
        const delta=(cam: import('three').PerspectiveCamera,[x,y,z]: number[])=>{
          const pos=cam.position.clone().set(x,z,-y).project(cam);
          return Math.hypot(pos.x*innerWidth/2,pos.y*innerHeight/2);
        };
        let cabin;
        const draw=s.drawIndoors;
        try {
          s.drawIndoors=function(options){
            cabin=delta(options?.camera??s.camera,knot);
            return draw.call(s,options);
          };
          window.spaceFeature('shipPreview').path.cabin(1);
        } finally { s.drawIndoors=draw; }
        const {calendar,weather}=await import('/shared/world.js');
        v.draw({tier:s.tier,calendar:{...calendar(0,1234000),light:1},weather:{...weather(0,1234000),cloud:0},
          motionSeconds:1234,realSeconds:1234,crossing:0,study:null,variant:s.shipVariant,paused:false,stale:false,motion:false,reducedMotion:false});
        return {cabin,deck:delta(v.camera,cabinEyeToShip(knot)),cut:v.path.cut};
      });
      assert.ok(residual.cabin!=null && residual.cabin<1 && residual.deck<1,JSON.stringify(residual));
      approaches.push({home,...residual});
      await page.locator('[data-ship-action=home]').click();
      await page.waitForFunction(()=>!window.__space.aboard);
    }
    assert.deepEqual(errors,[]);
    return {point,record,caption,approaches,errors};
  } finally {await page.close();}
}

async function sample(page: Page,ctx: ShipCheck) {
  await page.evaluate(()=>window.__space.previewShip());
  await ctx.waitRender(page);
  const row=await page.evaluate(pose=>{
    const s=window.__space,v=s.shipPreview;
    if(!v || s.captureKind!=='ship') throw Error('Arrival failed');
    const sheets=performance.getEntriesByType('resource').filter(e=>e instanceof PerformanceResourceTiming).filter(e=>e.name.includes('/assets/lakeside-ship-v1/'));
    const result={...s.shipMetrics,firstInput:performance.now()-window.requireValue(s.shipMetrics.started,'ship start time'),
      sheets:sheets.slice(-3).map(e=>({file:e.name.split('/').at(-1),ms:e.duration,bytes:e.transferSize}))};
    v.pose=pose;
    return result;
  },poses.desk);
  await ctx.waitRender(page);
  await page.evaluate(()=>{
    const v=window.spaceFeature('shipPreview');
    if(!v.controls.activate('log')) throw Error('Unreachable log');
  });
  await ctx.waitRender(page);
  await page.evaluate(()=>window.__space.leaveShip());
  await page.waitForFunction(()=>!window.__space.aboard);
  await ctx.waitRender(page);
  const after=await page.evaluate(()=>{
    const s=window.__space, info=window.spaceFeature('renderer').info;
    if(!s.canPreviewShip || window.spaceFeature('renderer').getRenderTarget()) throw Error('Room not restored');
    return {...info.memory,programs:info.programs?.length ?? 0};
  });
  return {...row,after};
}

async function sweep(page: Page) {
  await page.evaluate(()=>window.__space.previewShip());
  return page.evaluate(async()=>{
    const s=window.__space, gl=window.spaceFeature('renderer').getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
    const hardware={gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),cores:navigator.hardwareConcurrency,
      dpr:devicePixelRatio,tier:s.tier,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
    const raf=()=>new Promise<number>(resolve=>requestAnimationFrame(resolve));
    const ticks=[];
    for(let i=0;i<61;i++) ticks.push(await raf());
    const intervals: number[]=[],start=performance.now();
    let last=window.spaceFeature('lastStep'),firstRoof: {frame: number; at: number; nextInterval?: number} | null=null;
    while(performance.now()-start<30000) {
      await raf();
      if(s.lastStep==null || last===s.lastStep) continue;
      // Include the first reveal after the downward-facing arrival. A
      // restored cabin may never have drawn the outdoor materials.
      if(!firstRoof && s.live.includes('sky-room')) firstRoof={frame:intervals.length,at:s.lastStep-start};
      intervals.push(s.lastStep-last);
      last=s.lastStep;
      const t=(last-start)/1000;
      window.spaceFeature('shipPreview').pose={surface:'weather',position:[18+1.4*Math.sin(t),-3.1],yaw:3.6+t*.42,pitch:.19+.4*Math.sin(t*.52)};
    }
    if(firstRoof) firstRoof.nextInterval=intervals[firstRoof.frame+1];
    intervals.sort((a,b)=>a-b);
    const q=(p: number)=>intervals[Math.floor(intervals.length*p)];
    return {hardware,hz:60000/(ticks[ticks.length-1]-ticks[0]),duration:performance.now()-start,frames:intervals.length,
      firstRoof,medianMs:q(.5),fps:1000/q(.5),p95:q(.95),max:intervals.at(-1),over100:intervals.filter(n=>n>100).length,endTier:s.tier};
  });
}

export async function checkTrips(ctx: ShipCheck) {
  const report: {browser: string; cold: Awaited<ReturnType<typeof sample>>[]; reboard: Awaited<ReturnType<typeof sample>>[]; recovery?: unknown; sweep?: Awaited<ReturnType<typeof sweep>>}={browser:ctx.browser.version(),cold:[],reboard:[]};
  const save=()=>writeFile(join(ctx.directory,'trips.json'),JSON.stringify(report,null,2)+'\n');
  report.recovery=await recovery(ctx);
  await save();
  console.log('Recovery and paused lens passed');
  for(let i=0;i<5;i++) {
    const {page,errors}=await open(ctx,'full');
    try {
      report.cold.push(await sample(page,ctx));
      console.log('Cold',i,report.cold.at(-1)?.ready);
      await save();
      if(i===4) {
        for(let k=0;k<10;k++) {
          const row=await sample(page,ctx);
          report.reboard.push(row);
          console.log('Reboard',k,row.ready,row.after);
          await save();
        }
        report.sweep=await sweep(page);
        await save();
        console.log(report.sweep);
        assert.ok((report.sweep.firstRoof?.nextInterval??0)>0,'sweep must reveal the live skylight');
        for(const row of report.reboard.slice(2)) assert.deepEqual(row.after,report.reboard.at(-1)?.after);
      }
      assert.deepEqual(errors,[]);
    } finally {await page.close();}
  }
}
