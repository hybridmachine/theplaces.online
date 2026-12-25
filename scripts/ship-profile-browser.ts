import type {Probe, Inventory, WalkFrame, TimedFrame} from './ship-profile-types.ts';
import type {ShipCheck} from './ship-browser-types.ts';
import type {Page} from 'playwright';
// --profile uses fresh browser contexts for cold loads, repeated visits in
// one tab for warm loads and the real app frame loop for each timed walk.
import assert from 'node:assert/strict';
import {cpus} from 'node:os';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {DESTINATIONS} from '../shared/ship-plan.ts';
import {validShipPose} from '../shared/ship-walk.ts';
import {median} from '../public/space/tier.ts';
import {open} from './ship-visit-browser.ts';

const desktop={width:1440,height:810};
const stations=[
  ...DESTINATIONS,
  {...DESTINATIONS[1],name:'Live skylight',yaw:3.25,pitch:.44},
  {surface:'weather',name:'Rail and skylight',position:[21.033,-3.1],yaw:4.205,pitch:.032},
  {surface:'living',name:'Berth doorway',position:[24.5,-1.35],yaw:3.10,pitch:-.28}
];
const resources=()=>performance.getEntriesByType('resource')
  .filter(e=>e instanceof PerformanceResourceTiming)
  .filter(e=>e.name.includes('/lakeside-ship-v1/') && e.name.endsWith('.webp'))
  .map(e=>({file:e.name.slice(e.name.lastIndexOf('/')+1),start:e.startTime,request:e.responseStart-e.requestStart,
    transfer:e.responseEnd-e.responseStart,encoded:e.encodedBodySize,network:e.transferSize}));

// Install once in the measurement tab. No timing hooks ship to visitors.
function instrument(){
  const s=window.__space, r: import('three').WebGLRenderer=window.spaceFeature('renderer'), gl=r.getContext(), draw=r.render, cue=s.shipCue;
  if (!(gl instanceof WebGL2RenderingContext)) throw new Error('WebGL 2 required');
  const pending = new Set<number>(), timers: Window = window;
  for (const kind of ['Timeout', 'Interval'] as const) {
    const start = kind === 'Timeout' ? 'setTimeout' : 'setInterval';
    const stop = kind === 'Timeout' ? 'clearTimeout' : 'clearInterval';
    const set = timers[start].bind(window), clear = timers[stop].bind(window);
    timers[start] = function(callback: TimerHandler, delay?: number, ...args: unknown[]) {
      if (typeof callback !== 'function' || !new Error().stack?.includes('/space/ship/')) return set(callback, delay, ...args);
      const id = set(function(this: Window, ...values: unknown[]) {
        if (kind === 'Timeout') pending.delete(id);
        return callback.apply(this, values);
      }, delay, ...args);
      pending.add(id);
      return id;
    };
    timers[stop] = id => { if (id !== undefined) pending.delete(id); clear(id); };
  }
  const p: Probe = s.profile={pending,cues:[],targets:0,disposed:0};
  // Preserve the overloaded WebGL entry points. A call is charged to the
  // active visit only while the loader is submitting data.
  function measure<T extends object>(call: T, group: 'texture' | 'buffer') {
    return new Proxy(call, {
      apply(target, context: WebGL2RenderingContext, args: unknown[]) {
        if (typeof target !== 'function') throw new TypeError('Expected a WebGL upload function');
        if (!p.uploads) return Reflect.apply(target, context, args);
        const start=performance.now(),result=Reflect.apply(target,context,args),elapsed=performance.now()-start;
        const stats=p.uploads[group];
        stats.calls++;
        stats.ms+=elapsed;
        stats.max=Math.max(stats.max,elapsed);
        return result;
      }
    });
  }
  gl.texImage2D = measure(gl.texImage2D, 'texture');
  gl.texSubImage2D = measure(gl.texSubImage2D, 'texture');
  gl.texStorage2D = measure(gl.texStorage2D, 'texture');
  gl.generateMipmap = measure(gl.generateMipmap, 'texture');
  gl.bufferData = measure(gl.bufferData, 'buffer');
  gl.bufferSubData = measure(gl.bufferSubData, 'buffer');
  s.shipCue=(name: string)=>{p.cues.push(name);cue?.(name);};
  r.render=function(scene,eye){
    if(p.passes){
      const {calls,triangles}=r.info.render;
      const pass=scene===s.shipPreview?.scene?'ship':scene===s.inside?.scene?'room':scene===s.inside?.overlay?'trim':
        scene===s.scene?'skylight':'isMesh' in scene && scene.isMesh?'optics':'other';
      p.inspect?.(scene,pass);
      draw.call(r,scene,eye);
      p.passes.push({pass,calls:r.info.render.calls-calls,triangles:r.info.render.triangles-triangles});
      return;
    }
    if(s.shipStage!=='preparing' || scene!==s.openingShip?.preview?.scene) return draw.call(r,scene,eye);
    // Poll for completion without blocking the main thread with readPixels.
    // This is an upper bound including queued work, at animation-frame resolution.
    const start=performance.now();
    draw.call(r,scene,eye);
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if (!fence) throw new Error('Could not start GPU fence');
    const submitted=performance.now();
    p.submit=submitted-start;
    gl.flush();
    requestAnimationFrame(function check(){
      const status=gl.clientWaitSync(fence,0,0);
      if(status===gl.TIMEOUT_EXPIRED) return requestAnimationFrame(check);
      gl.deleteSync(fence);
      p.complete=status===gl.WAIT_FAILED ? null : performance.now()-submitted;
    });
  };
  performance.setResourceTimingBufferSize(2000);
}

async function board(ctx: ShipCheck,page: Page,cdp: import('playwright').CDPSession){
  const row=await page.evaluate(async()=>{
    const s=window.__space,p=s.profile;
    if(!p) throw new Error('Missing profile hooks');
    p.cues=[];p.complete=null;
    const times=[performance.now()];
    let loadingFrames=0,last=s.lastStep;
    const uploads=p.uploads={texture:{calls:0,ms:0,max:0},buffer:{calls:0,ms:0,max:0}};
    const loading=s.previewShip();
    while(s.shipStage==='preparing'){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      times.push(performance.now());
      if(last!==s.lastStep){last=s.lastStep;loadingFrames++;}
    }
    p.uploads=null;
    await loading;
    if(!s.shipPreview || s.captureKind!=='ship') throw Error('Failed to land');
    const {started, ...metrics}=s.shipMetrics;
    if (started == null || metrics.build == null || metrics.update == null) throw new Error('Missing ship load metrics');
    const {submit,complete}=s.profile ?? {};
    if(submit==null || complete==null) throw new Error('GPU timing unavailable');
    return {...metrics,started,firstInput:performance.now()-started,submit,complete,
      uploads,upload:uploads.texture.ms+uploads.buffer.ms,
      construction:(metrics.worker??0)+metrics.build+metrics.update,
      loadingFrames,maxLoadingGap:Math.max(...times.slice(1).map((t,i)=>t-times[i]))};
  });
  const {started, ...result} = row;
  const sheets=(await page.evaluate(resources)).filter(e=>e.start>=started);
  for(const e of sheets) e.start-=started;
  await page.evaluate(()=>{
    const s=window.__space,v=window.spaceFeature('shipPreview');
    const profile=s.profile;
    if (!profile) throw new Error('Missing profile hooks');
    profile.targets=0;
    if(v.target){
      profile.targets++;
      v.target.addEventListener('dispose',()=>profile.targets--);
    }
    v.pose={surface:'living',position:[3.36,1.7],yaw:-.14,pitch:-.57};
  });
  await ctx.waitRender(page);
  await page.locator('[data-ship-action=log]').click();
  await page.waitForFunction(()=>window.__space.shipPreview?.controls.state.mode==='inspection');
  await page.evaluate(()=>window.__space.leaveShip());
  await page.waitForFunction(()=>window.__space.canPreviewShip);
  await ctx.waitRender(page);
  const retained=await page.evaluate(()=>{
    const s=window.__space,{info}=window.spaceFeature('renderer'),p=s.profile,host=document.querySelector<HTMLElement>('#ship-actions');
    if(!p || !host || window.spaceFeature('renderer').getRenderTarget() || p.targets || host.onclick || host.childElementCount || p.pending.size)
      throw Error('Retained ship resources');
    return {...info.memory,programs:info.programs?.length ?? 0,targets:p.targets,timers:p.pending.size,cues:p.cues};
  });
  await cdp.send('HeapProfiler.collectGarbage');
  const listeners=(await cdp.send('Memory.getDOMCounters')).jsEventListeners;
  return {...result, sheets, after: {...retained, listeners}};
}

// Snapshot every renderer pass with automatic resets disabled. Inventory only ship
// attributes (including the alternate cabin indices), excluding shared arrays.
function inventory(poses: typeof stations){
  const s=window.__space,v=window.spaceFeature('shipPreview'),r=window.spaceFeature('renderer'),gl=r.getContext();
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const arrays=new Set<ArrayBufferView>(),maps=new Set<import('three').Texture>(),shared=new Set<ArrayBufferView>();
  const attributes=(g: import('three').BufferGeometry)=>[...Object.values(g.attributes),g.index].filter(a=>a!=null).map(a=>a.array);
  function drawable(o: import('three').Object3D): o is import('three').Mesh | import('three').Line | import('three').Points {
    return 'isMesh' in o && o.isMesh===true || 'isLine' in o && o.isLine===true || 'isPoints' in o && o.isPoints===true;
  }
  function texture(t: unknown): t is import('three').Texture {
    return typeof t === 'object' && t !== null && 'isTexture' in t && t.isTexture===true;
  }
  window.spaceFeature('inside').scene.traverse((o: import('three').Object3D)=>{if(drawable(o)) for(const a of attributes(o.geometry)) shared.add(a);});
  function scan(root: import('three').Object3D){
    root.traverse(o=>{
      if(!drawable(o)) return;
      for(const a of attributes(o.geometry)) if(!shared.has(a)) arrays.add(a);
      if(root===s.inside?.scene) return;
      for(const m of Array.isArray(o.material) ? o.material : [o.material]){
        if('map' in m && texture(m.map)) maps.add(m.map);
        if(!('uniforms' in m) || !m.uniforms || typeof m.uniforms !== 'object') continue;
        const uniforms: unknown[] = Object.values(m.uniforms);
        for(const u of uniforms) {
          if (u && typeof u === 'object' && 'value' in u && texture(u.value)) maps.add(u.value);
        }
      }
    });
  }
  scan(v.scene);
  const {info}=r,reset=info.autoReset,draw=s.render;
  const hardware={gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),dpr:devicePixelRatio,
    buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],tier:s.tier};
  const profile=s.profile;
  if (!profile) throw new Error('Missing profile hooks');
  const remaining=[...poses],frames: Inventory['frames']=[];
  return new Promise<Inventory>((resolve,reject)=>{
    info.autoReset=false;
    profile.inspect=(scene,pass)=>{
      if(scene===s.inside?.scene && !frames.length) scan(scene);
      if(pass==='optics'&&drawable(scene)) for(const a of attributes(scene.geometry)) arrays.add(a);
    };
    const restore=()=>{profile.passes=null;profile.inspect=null;info.autoReset=reset;s.render=draw;};
    s.render=function(...args){
      try{
        const pose=remaining.shift();
        if (!pose) throw new Error('No frame to capture');
        v.pose=pose;
        profile.passes=[];
        info.reset();
        const result=draw.apply(s,args);
        const {calls,triangles}=info.render;
        frames.push({name:pose.name,calls,triangles,live:s.live,sky:v.study.scene.visible,passes:profile.passes});
        if(!remaining.length){
          restore();
          const textures=[...maps].map(t=>{
            const {width,height,src}=t.image;
            let w=width,h=height,bytes=w*h*4;
            while(t.generateMipmaps && (w>1 || h>1)){
              w=Math.max(1,w>>1);h=Math.max(1,h>>1);bytes+=4*w*h;
            }
            return {name:(src||t.name)?.split('/').at(-1)||'procedural',width,height,bytes};
          });
          const {width,height}=v.target??{width:0,height:0};
          resolve({hardware,frames,textures,templateBytes:s.shipDeckTemplate?window.requireValue(s.shipMetrics.templateBytes,'deck template size'):0,
            textureBytes:textures.reduce((n,t)=>n+t.bytes,0),
            geometryBytes:[...arrays].reduce((n,a)=>n+a.byteLength,0),target:{width,height,bytes:width*height*8}});
        }
        return result;
      }catch(e){restore();reject(e);throw e;}
    };
  });
}

// Inject walking inputs rather than advancing the clock or drawing extra
// frames. Strafe along the rail and tilt from the deck up to the live roof.
async function walk(ms: number){
  const s=window.__space,v=window.spaceFeature('shipPreview'),r=window.spaceFeature('renderer'),step=v.step,render=s.render;
  const profile=s.profile;
  if (!profile) throw new Error('Missing profile hooks');
  const ticks: number[]=[];
  v.pose={surface:'weather',position:[18,-3.1],yaw:3.25,pitch:.44};
  for(let i=0;i<91;i++) ticks.push(await new Promise<number>(resolve=>requestAnimationFrame(resolve)));
  const hz=90000/(ticks[ticks.length-1]-ticks[0]);
  const reset=r.info.autoReset;
  let start: number | undefined,last: number | undefined,sign=1,total=0,roofFrames=0,tier=s.tier;
  let worstCalls: WalkFrame | undefined, worstTriangles: WalkFrame | undefined;
  const gaps: number[]=[],drops: {elapsed: number; tier: string}[]=[],longFrames: {gap: number; betweenCalls: number; previous: TimedFrame; current: TimedFrame}[]=[];
  let previous: TimedFrame | undefined;
  // Keep the frames on either side of a missed budget. The interval between
  // render calls includes browser scheduling and any work outside this hook.
  try{
    r.info.autoReset=false;
    v.step=function(input: import('../shared/walker.ts').WalkInput,dt:number){
      const {position:[x],yaw,pitch}=v.pose;
      if(x<13.5) sign=1;
      if(x>22.5) sign=-1;
      const now=window.spaceFeature('lastStep');
      const t=(now-(start??now))/1000;
      const dx=.42*Math.min(dt,.1),aim=yaw+dx;
      step.call(v,{look:[dx,.14+.68*Math.cos(t*.63)-pitch],
        forward:sign*Math.sin(aim),strafe:sign*Math.cos(aim)},dt);
      total+=Math.abs(v.pose.position[0]-x);
    };
    await new Promise<void>((resolve,reject)=>{
      s.render=function(...args){
        try{
          profile.passes=[];
          r.info.reset();
          const entered=performance.now();
          const result=render.apply(s,args);
          const exited=performance.now();
          if(!s.shipPreview) throw Error('Lost the ship mid-walk');
          if(s.lastStep==null || s.lastStep===last) return result;
          start??=s.lastStep;
          const elapsed=s.lastStep-(start??s.lastStep);
          const gap=s.lastStep-(last??s.lastStep);
          if(last!=null) gaps.push(gap);
          last=s.lastStep;
          if(s.tier!==tier) drops.push({elapsed,tier:tier=s.tier});
          if(s.live.length) roofFrames++;
          const {calls,triangles}=r.info.render;
          const frame={elapsed,calls,triangles,pose:v.pose,live:s.live,sky:v.study.scene.visible,passes:profile.passes};
          const current={frame,entered,exited,renderMs:exited-entered};
          if(previous && gap>100) longFrames.push({gap,betweenCalls:entered-previous.exited,previous,current});
          previous=current;
          if(!worstCalls || calls>worstCalls.calls) worstCalls=frame;
          if(!worstTriangles || triangles>worstTriangles.triangles) worstTriangles=frame;
          if(elapsed>=ms) resolve();
          return result;
        }catch(e){reject(e);throw e;}
      };
    });
  }finally{profile.passes=null;v.step=step;s.render=render;r.info.autoReset=reset;}
  if(start==null || last==null || !worstCalls || !worstTriangles) throw new Error('No frames in walk');
  return {hz,duration:last-start,rendered:gaps.length+1,metres:total,roofFrames,drops,worstCalls,worstTriangles,gaps,longFrames};
}

// Exercise the ordinary end-of-frame tier change after the fixed full walk.
// Only the meter samples are synthetic. The subsequent loads, map swaps
// and disposal must happen in the running application.
async function downgrade(page: Page){
  await page.evaluate(async()=>{
    const {createTierMeter}=await import('/space/tier.js');
    const s=window.__space,v=window.spaceFeature('shipPreview');
    if(!s.shipDeckTemplate || !v.target || s.tier!=='full') throw Error('Not on full before downgrade');
    const original=new Set<import('three').Texture>();
    v.scene.traverse((o: import('three').Object3D & {material?: {map?: import('three').Texture}})=>{
      const map=o.material?.map;
      if(map && (map.image?.src||map.name)?.endsWith('.webp')) original.add(map);
    });
    if(original.size!==3) throw Error('Missing full maps');
    const profile=s.profile;
    if (!profile) throw new Error('Missing profile hooks');
    profile.disposed=0;
    for(const map of original) map.addEventListener('dispose',()=>profile.disposed++);
    const meter=s.meter=createTierMeter(),tick=meter.frame;
    meter.frame=t=>{
      meter.frame=tick;
      for(let u=t-5000;u<=t && meter.tier==='full';u+=100) tick(u,{indoors:true});
      return meter.tier;
    };
  });
  await page.waitForFunction(()=>{
    const s=window.__space,small=new Set();
    window.spaceFeature('shipPreview').scene.traverse((o: import('three').Object3D & {material?: {map?: import('three').Texture}})=>{
      const map=o.material?.map,src=map?.image?.src||map?.name;
      if(src?.endsWith('-small.webp')) small.add(src);
    });
    return s.tier==='light' && small.size===3;
  });
  const {hardware,textures,textureBytes,target,templateBytes}=await page.evaluate(inventory,[stations[1]]);
  const disposed=await page.evaluate(()=>window.__space.profile?.disposed);
  assert.equal(disposed,3);
  assert.equal(hardware.tier,'light');
  assert.equal(templateBytes,0);
  assert.equal(target.bytes,0);
  assert.ok(textureBytes<=32*2**20);
  return {tier:hardware.tier,disposed,textures,textureBytes,target,templateBytes};
}

export async function checkProfile(ctx: ShipCheck){
  const smoke=process.argv.includes('--smoke');
  type Load = Awaited<ReturnType<typeof board>>;
  const report: {
    browser: string; cpu: string; viewport: typeof desktop; poses: typeof stations;
    art: Record<string,number>; artBytes: number; downgrade?: Awaited<ReturnType<typeof downgrade>>;
    cold: Load[]; warm: Load[]; routes: Inventory[]; misses: string[];
    coldMedian?: Record<string, number>; warmMedian?: Record<string, number>;
  } = {browser:ctx.browser.version(),cpu:cpus()[0].model,viewport:desktop,poses:stations,art:{},artBytes:0,
    cold:[],warm:[],routes:[],misses:[]};
  const save=()=>writeFile(join(ctx.directory,smoke?'smoke.json':'profile.json'),
    JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(3):v,2)+'\n');
  const check=(ok: unknown,label: string)=>{if(!ok) report.misses.push(label);};
  for(const p of stations) assert.ok(validShipPose(p),p.name);
  const count=smoke?1:5;
  for(let i=0;i<count+(smoke?2:3);i++){
    const tier=i<count?'full':['light','plain','adaptive'][i-count];
    const {page,errors}=await open(ctx,tier==='adaptive'?null:tier,desktop);
    try{
      await page.evaluate(instrument);
      if(i<count){
        const cdp=await page.context().newCDPSession(page);
        const cold=await board(ctx,page,cdp);
        console.log('Cold',i+1,cold.ready,cold.after);
        report.cold.push(cold);
        await save();
        if(i<count-1) continue;
        for(let j=0;j<(smoke?1:10);j++){
          const warm=await board(ctx,page,cdp);
          console.log('Return',j+1,warm.ready,warm.after);
          report.warm.push(warm);
          await save();
        }
        await cdp.detach();
      }
      await page.evaluate(async()=>{
        const s=window.__space;
        await s.previewShip();
        if(!s.shipPreview) throw Error('No controllable ship for route');
      });
      await ctx.waitRender(page);
      const inventoryResult=await page.evaluate(inventory,stations);
      const {gaps,...stats}=await page.evaluate(walk,smoke?2000:30000);
      const ordered=gaps.toSorted((a,b)=>a-b);
      const route=Object.assign(inventoryResult,stats,{encoded:0,requested:tier,ms:median(gaps),fps:1000/median(gaps),p95:ordered[Math.ceil(.95*gaps.length)-1],
        max:ordered.at(-1),stalls:gaps.filter(d=>d>100)});
      const files=await page.evaluate(resources);
      for(const f of files) report.art[f.file]=Math.max(report.art[f.file]??0,f.encoded);
      const sheets=route.textures.filter(t=>t.name.endsWith('.webp'));
      route.encoded=sheets.reduce((n,t)=>n+report.art[t.name],0);
      route.requested=tier;
      report.routes.push(route);
      console.log(tier,route.fps,'fps',route.p95,'p95',route.max,'max',route.textureBytes,'texture bytes');
      if(tier!=='adaptive') assert.equal(route.hardware.tier,tier);
      assert.equal(sheets.length,3);
      assert.ok(sheets.every(t=>report.art[t.name]>0));
      assert.ok(route.encoded>0 && route.encoded<=2e6);
      assert.ok(route.textureBytes<=(route.hardware.tier==='full'?80:32)*2**20);
      const {width,height}=route.target,[w,h]=route.hardware.buffer;
      assert.ok(width<=w && height<=h && width*height<=2e6);
      assert.equal(width>0,route.hardware.tier==='full');
      for(const f of [...route.frames,route.worstCalls,route.worstTriangles]){
        assert.equal(f.passes.filter(p=>p.pass==='room').length,Number(f.sky));
        assert.equal(f.passes.filter(p=>p.pass==='ship').length,1);
        for(const key of ['calls','triangles'] as const) assert.equal(f[key],f.passes.reduce((n,p)=>n+p[key],0));
      }
      assert.ok(route.roofFrames && route.frames.find(f=>f.name==='Live skylight')?.live.includes('sky-room'));
      check(route.fps>=24,tier+' median below 24 fps');
      check(route.p95<=50,tier+' p95 over 50 ms');
      check(!route.stalls.length,tier+' stalls over 100 ms');
      if(tier==='full'){
        for(const f of [...route.frames,{name:'Rail walk',calls:stats.worstCalls.calls,triangles:stats.worstTriangles.triangles}]){
          check(f.calls<=120,f.name+' over 120 calls');
          check(f.triangles<=250000,f.name+' over 250k triangles');
        }
        report.downgrade=await downgrade(page);
      }
    }finally{
      await page.close();
      await save();
      assert.deepEqual(errors,[]);
    }
  }
  report.artBytes=Object.values(report.art).reduce((n,b)=>n+b,0);
  assert.ok(report.artBytes<=6e6);
  const metrics=['import','decode','worker','prepared','build','slices','maxSlice','update','construction',
    'pipeline','offscreenCompile','displayCompile','upload',
    'firstDraw','submit','complete','ready','arrival','firstInput','maxLoadingGap'] as const;
  for(const kind of ['cold','warm'] as const){
    const samples=report[kind].slice(0,5);
    const results=report[kind==='cold'?'coldMedian':'warmMedian']=Object.fromEntries(metrics.map(k=>[k,median(samples.map(row=>{const value=row[k];assert.ok(typeof value==='number','Missing '+k+' timing');return value;}))]));
    check(results.construction<=100,kind+' construction + update over 100 ms');
    check(results.maxSlice<=8,kind+' longest assembly slice over 8 ms');
    if(kind==='warm') check(results.ready<=500,'warm readiness over 500 ms');
  }
  for(const row of report.cold) {
    assert.ok(row.archives?.length===2 && row.archives.every(a=>a.bytes>0),'archive fallback on cold visit');
  }
  for(const row of report.warm) {
    assert.equal(row.worker,0,'expected the deck template to survive a return');
    assert.ok(row.templateBytes!=null && row.templateBytes>0 && row.templateBytes===report.cold.at(-1)?.templateBytes);
  }
  for(const row of report.warm.slice(2)) assert.deepEqual(row.after,report.warm.at(-1)?.after);
  for(const row of [...report.cold,...report.warm]){
    assert.deepEqual(row.after.cues,['rope','page']);
    assert.ok(row.complete!==null);
    assert.ok(row.slices!=null && row.slices>1 && row.maxSlice!=null && row.build!=null && row.maxSlice<=row.build && row.loadingFrames>0);
    assert.ok(row.uploads.buffer.calls && row.uploads.texture.calls);
  }
  await save();
  console.log('Planning targets missed',report.misses);
}
