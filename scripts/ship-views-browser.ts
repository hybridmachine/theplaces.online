import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck} from './ship-browser-types.ts';
// Paired frames use identical displayed time, projection and local eye.
// Compare the drawing buffer before the browser composites the controls.
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {DESTINATIONS, FLIGHTS} from '../shared/ship-plan.ts';
import {sweepRig} from './ship-rig-check.ts';

export async function checkViews({browser,base,directory,shipBaselinePose,waitRender}: ShipCheck) {
  const viewport={width:1000,height:600}, page=await browser.newPage({viewport,deviceScaleFactor:1});
  const errors: string[] = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p})),shipBaselinePose);
  await page.addInitScript(installFeatureCheck);
  await page.goto(base+'/?check&tier=full');
  await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length);
  await page.locator('#ship-button').click();
  await page.waitForFunction(()=>window.__space.shipPreview?.target);
  await page.evaluate(()=>{
    const s=window.__space, render=s.render.bind(s);
    s.render=snapshot=>{
      if (!snapshot) return;
      s.frame=()=>render(snapshot,snapshot.world.epoch+1234000,'day');
      return window.spaceFeature('frame')();
    };
  });
  await waitRender(page);
  const poses: {id: string; surface: string; position: number[]; yaw: number; pitch: number; save?: boolean}[]=DESTINATIONS.map(p=>({...p,save:true}));
  for(const f of FLIGHTS) for(const u of [.02,.25,.5,.75,.98]) {
    const sign=Math.sign(f.s1-f.s0);
    poses.push({id:f.id+'-'+u,surface:f.id,position:[f.s0+u*(f.s1-f.s0),(f.p0+f.p1)/2],
      yaw:sign*Math.PI/2+u-.5,pitch:-.62,save:u===.5});
  }
  for(const [id,surface,s,p,yaw,pitch] of [
    ['serving','living',23.75,2.72,-Math.PI/2,-.25],['mess-hatch','living',22.6,3.2,Math.PI/2,-.25],
    ['mess-grating','weather',20.35,1.95,Math.PI/2,-1.13],['cargo-grating','living',17.5,-2.9,Math.PI/2,-1.1],
    ['net','weather',42,0,Math.PI/2,.08],['ladder','weather',16.87,0,Math.PI/2,1.04],
    ['shutters-above','weather',.95,1.9,-Math.PI/2,-.801563]
  ] as const) poses.push({id,surface,position:[s,p],yaw,pitch,save:true});
  for(const id of ['02','08','09','12']) for(let i=0;i<12;i++) {
    const p=DESTINATIONS.find(x=>x.id===id);
    if (!p) throw new Error('Unknown destination '+id);
    poses.push({...p,id:id+'-turn-'+i,position:[p.position[0]+.17*Math.cos(i*.5),p.position[1]],yaw:i*Math.PI/6});
  }
  const frames=[];
  for(const pose of poses) {
    const {jpeg,...record}=await page.evaluate(p=>{
      const s=window.__space, r=window.spaceFeature('renderer'), gl=r.getContext(), v=window.spaceFeature('shipPreview');
      v.pose={surface:p.surface,position:p.position,yaw:p.yaw,pitch:p.pitch};
      const draw=(all: boolean)=>{
        s.shipAllVisible=all;
        r.info.reset(); window.spaceFeature('frame')();
        const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return {calls:r.info.render.calls,triangles:r.info.render.triangles,data};
      };
      const reset=r.info.autoReset;
      r.info.autoReset=false;
      try {
        const {data:a,...all}=draw(true), {data:b,...culled}=draw(false);
        let changed=0, peak=0;
        for(let k=0;k<a.length;k+=4) {
          const diff=Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]));
          if(diff) { changed++; peak=Math.max(peak,diff); }
        }
        return {all,culled,changed,peak,visible:v.decks.visible,live:s.live,lit:v.decks.lit && v.study.lit,
          jpeg:p.save?r.domElement.toDataURL('image/jpeg',.93).split(',')[1]:null};
      } finally { r.info.autoReset=reset; s.shipAllVisible=false; }
    },pose);
    if(jpeg) await writeFile(join(directory,pose.id+'.jpg'),Buffer.from(jpeg,'base64'));
    if(record.changed) console.log('Visibility difference',pose.id,record.changed,record.peak);
    frames.push({pose,...record});
  }
  const sweep=sweepRig();
  const summary={browser:browser.version(),viewport,motion:1234,study:'day',frames,sweep,errors};
  await writeFile(join(directory,'views.json'),JSON.stringify(summary,null,2)+'\n');
  console.log(frames.length,'pairs,',frames.filter(f=>f.changed).length,'differences');
  await page.close();
  assert.deepEqual(errors,[]);
  assert.ok(frames.every(f=>f.changed===0 && f.lit));
  assert.ok(frames.some(f=>f.culled.calls<f.all.calls));
}
