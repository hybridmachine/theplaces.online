import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck} from './ship-browser-types.ts';
// Use a disposable A_VIEW_DB. Compare the same real Sky Room, at the same
// displayed time, with and without the ship-only finish. Never load a fixture
// room or paint over the canvas to simulate a signal.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {shipBaselinePose,waitRender} from './check-ship-browser.ts';

interface LandmarkFrame {
  name: string;
  diff: {pixels:number; peak:number; center:number};
  growth: {geometries:number; textures:number; programs:number};
  shots: {file:string; bytes?:string; calls:number; triangles:number; batches:number[]; medianMs:number|null}[];
}

export async function checkLandmarks({browser,base,directory}: Pick<ShipCheck,'browser'|'base'|'directory'>) {
  const viewport={width:1440,height:810}, errors: string[] = [];
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',
    JSON.stringify({version:2,...p})),shipBaselinePose);
  try {
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+'/?check&tier=full');
    await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length);
    await page.evaluate(()=>{
      const s=window.__space, render=s.render.bind(s);
      s.render=snapshot=>{
        if (!snapshot) return;
        s.drawFixture=()=>render(snapshot,snapshot.world.epoch+1234000,'dusk');
        return window.spaceFeature('drawFixture')();
      };
    });
    await waitRender(page);
    const setup=await page.evaluate(()=>{
      const s=window.__space, r=window.spaceFeature('renderer'), gl=r.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),room:window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets.find(set=>set.rooms.includes('sky-room')),
        pose:s.state,seconds:s.lastMotion,fov:s.camera.fov,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
    });
    await page.locator('#ship-button').click();
    await page.waitForFunction(()=>window.__space.shipStage==='aboard');
    const frames=await page.evaluate(async()=>{
      const s=window.__space, v=window.spaceFeature('shipPreview'), group=window.spaceFeature('bottleGroup'), mini=group.userData.celestial;
      const r=window.spaceFeature('renderer'),g=r.getContext(),info=r.info,reset=info.autoReset;
      const w=g.drawingBufferWidth,h=g.drawingBufferHeight,frames: LandmarkFrame[]=[];
      const THREE=await import('/assets/vendor/three-0.170.0.module.js');
      const {createLandmarks,STORM_REPLY}=await import('/space/ship/landmarks.js');
      const {withoutBottle}=await import('/space/ship/room-view.js');
      const {shipEyeToCabin}=await import('/shared/lakeside-ship.js');
      const {shipLandmarks}=await import('/space/interior/furniture.js');
      const {toThree}=await import('/space/geometry.js');
      const mask=withoutBottle(THREE,group),detail=createLandmarks(THREE,group);
      const targets: Record<string, {target: number[]}>=shipLandmarks(window.spaceFeature('inside'));
      const {a,d,z}=window.requireValue(window.spaceFeature('inside').pieceBox('sky-chart-south-2'),'sky chart');
      targets.chart={target:[a,d,z].map(([lo,hi])=>(lo+hi)/2)};
      targets.reply={target:shipEyeToCabin(STORM_REPLY)};
      const pixel=new Uint8Array(4);
      const flush=()=>g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);
      function compare(name: string,draw: (on:boolean)=>void,measure=false) {
        const variants=[false,true].map(on=>()=>{
          info.reset();
          draw(on);
        });
        const times: number[][]=[[],[]], shots=[];
        for(const render of variants) { render(); render(); flush(); }
        const initial={...info.memory,programs:(info.programs?.length??0)};
        if(measure) for(let round=0;round<3;round++) for(const i of [0,1,1,0]) {
          variants[i](); flush();
          const start=performance.now();
          for(let n=0;n<20;n++) variants[i]();
          flush();
          times[i].push((performance.now()-start)/20);
        }
        let before;
        const diff={pixels:0,peak:0,center:0};
        for(const [i,render] of variants.entries()) {
          render();
          const data=new Uint8Array(w*h*4);
          g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,data);
          if(!before) before=data;
          else for(let k=0;k<data.length;k+=4) {
            const delta=Math.max(Math.abs(before[k]-data[k]),Math.abs(before[k+1]-data[k+1]),Math.abs(before[k+2]-data[k+2]));
            if(delta) {
              diff.pixels++;
              diff.peak=Math.max(diff.peak,delta);
              if(Math.abs((k/4)%w-w/2)<15 && Math.abs(Math.floor(k/(4*w))-h/2)<15)
                diff.center=Math.max(diff.center,delta);
            }
          }
          const {calls,triangles}=info.render, sorted=times[i].slice().sort((a,b)=>a-b);
          shots.push({file:name+(i?'-after':'-before')+'.jpg',bytes:r.domElement.toDataURL('image/jpeg',.95).split(',')[1],
            calls,triangles,batches:times[i],medianMs:measure?(sorted[2]+sorted[3])/2:null});
        }
        const growth={geometries:info.memory.geometries-initial.geometries,
          textures:info.memory.textures-initial.textures,programs:(info.programs?.length??0)-initial.programs};
        frames.push({name,diff,shots,growth});
      }
      info.autoReset=false;
      try {
        compare('approach',lit=>{mini.setLamp(+lit);s.drawIndoors();},true);
        compare('crossing',lit=>{mini.setLamp(+lit);v.path.cabin(.82);});
        const camera=v.mapped.clone();
        for(const [name,{target}] of Object.entries(targets)) {
          const eye=shipEyeToCabin(name==='reply'?[1.22,1.06,-1.15]:[15.72,0,10.36]);
          camera.position.set(...toThree(eye));
          camera.lookAt(...toThree(target));
          camera.updateMatrixWorld();
          for(const zoom of [1,3]) {
            camera.zoom=zoom;
            camera.updateProjectionMatrix();
            compare(name+'-'+zoom,on=>mask.draw(()=>{
              const draw=()=>s.drawIndoors({camera,mappedEye:eye});
              const signal=name==='reply';
              if(!on && !signal) return draw();
              detail.update({mode:zoom===1?'walking':'aiming',zoom,reply:+(signal && on)},1234);
              return detail.draw(draw);
            }),zoom===3 && ['telescope','sky-storm-painting'].includes(name));
          }
        }
        // Now include both passes, the real shutter apertures and the glass.
        v.pose={surface:'living',position:[1.64,0],yaw:-Math.PI/2,pitch:-.1};
        const c=v.controls;
        c.sync(v.pose,true);
        for(const [name,zoom,shutter] of [['lantern',1,5],['lantern',3,5],['seat',3,4]] as const) {
          function signal(reply: boolean) {
            c.back(); c.activate('lantern');
            c.activate(reply?'pair':'steady');
            if(reply) c.step(v.pose,{},2.2);
            if(name==='seat') c.activate('seat');
            if(zoom>1) { c.activate('aim'); c.activate('zoom-3'); }
            window.spaceFeature('drawFixture')();
          }
          function toggle() {
            c.back(); c.activate('seat'); c.activate('shutter-'+shutter);
            c.step(v.pose,{},.45);
          }
          compare(name+'-'+zoom,signal);
          toggle();
          compare('closed-'+name+'-'+zoom,signal);
          toggle();
        }
        // Replay the same instant from aloft, retaining the real foreground.
        // This is a sight test. The visitor needn't race the signal upstairs.
        const {ACTIONS}=await import('/shared/ship-plan.js');
        const top=window.requireValue(ACTIONS.find(a=>a.id==='descend'),'lookout'), cabin=v.pose;
        compare('reply-lookout-3',reply=>{
          c.back();
          v.pose=cabin; c.sync(cabin,true);
          c.activate('lantern'); c.activate(reply?'pair':'steady');
          if(reply) c.step(cabin,{},2.2);
          c.back();
          v.pose=top; c.sync(top,true);
          c.activate('aim'); c.activate('wave'); c.activate('zoom-3');
          window.spaceFeature('drawFixture')();
        });
        return frames;
      } finally {
        info.autoReset=reset;
        detail.dispose(); mask.dispose();
      }
    });
    for(const frame of frames) {
      for(const shot of frame.shots) {
        assert.ok(shot.bytes);
        await writeFile(join(directory,shot.file),Buffer.from(shot.bytes,'base64'));
        delete shot.bytes;
      }
      console.log(frame.name,frame.diff,frame.shots.map(s=>[s.calls,s.triangles,s.medianMs]));
    }
    const report={browser:browser.version(),viewport,study:'dusk',...setup,frames,errors};
    await writeFile(join(directory,'landmarks.json'),JSON.stringify(report,null,2)+'\n');
    assert.deepEqual(errors,[]);
    for(const {name,diff,shots,growth} of frames) {
      assert.equal(shots[0].calls,shots[1].calls,name);
      assert.deepEqual(growth,{geometries:0,textures:0,programs:0},name);
      if(name.startsWith('closed-')) assert.equal(diff.center,0,name);
      else if(/^(lantern|reply|seat)/.test(name)) assert.ok(diff.center>75,name);
      else assert.ok(diff.peak>20,name);
    }
  } finally { await page.close(); }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const base=process.env.SKY_PREVIEW_URL || 'http://127.0.0.1:4190';
  const directory=process.env.SHIP_VALIDATION_DIR || await mkdtemp(join(tmpdir(),'ship-landmarks-'));
  await mkdir(directory,{recursive:true});
  console.log(directory);
  const args=process.env.SKY_GPU==='metal'?['--enable-gpu','--use-gl=angle','--use-angle=metal']:['--use-gl=angle'];
  const browser=await chromium.launch({headless:true,args,executablePath:process.env.BROWSER_EXECUTABLE});
  try { await checkLandmarks({browser,base,directory}); }
  finally { await browser.close(); }
}
