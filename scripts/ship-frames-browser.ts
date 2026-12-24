import {installFeatureCheck} from './browser-assertions.ts';
import type {Pose} from '../shared/walker.ts';
import type {ShipCheck, FrameReport, ReviewFrame} from './ship-browser-types.ts';
// --frames. A contact sheet for each moored illustration. The review rigs no
// camera of its own. Even 03, 18 and the glass use the visitor's real optics.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {stepIndoors} from '../shared/walker.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {stepShip,validShipPose} from '../shared/ship-walk.ts';
import {ACTIONS,DESTINATIONS} from '../shared/ship-plan.ts';
import {stormAim} from '../public/space/ship/landmarks.ts';

const doorway={place:'cabin',floor:1,position:[7.6,9.5],yaw:1.5*Math.PI,pitch:-.05};
const spot=(surface: string,s: number,p: number,yaw: number,pitch: number)=>({surface,position:[s,p],yaw,pitch});
const station=(n: number)=>DESTINATIONS[n-1];
const port=spot('weather',16,3.1,-.86,.16);
const poses={
  4:station(2),5:station(1),6:port,7:station(3),8:station(4),
  9:spot('living',5.5,0,-Math.PI/2,-.11),10:spot('living',14.65,2.69,-1.32,-.25),
  11:spot('living',14.1,-2.61,2,-.21),12:spot('living',22.43,3.73,-2.42,-.19),
  13:spot('living',24.94,2.51,-.91,-.26),14:spot('living',24.5,-1.35,3.1,-.28),
  15:station(11),16:spot('hold',15.46,.77,0,-.29),17:spot('hold',36.18,-.61,-1.04,-.71),
  18:station(13),19:spot('living',1.64,.85,-.91,-.33),20:{...port,...stormAim(port)}
};
const reverse: Record<number, Pose>={
  4:spot('weather',18,-3.1,1.22,-.34),5:spot('weather',4.24,-.32,-1.47,-.46),
  7:spot('weather',35.78,1.15,-1.9,-.28),8:spot('lookout',16.3,0,0,-.39),
  9:spot('living',1.26,-1.88,1.01,-.09),10:spot('living',13.63,3.7,1.84,-.11),
  11:spot('living',14.94,-3.91,-.76,-.18),12:spot('living',17.6,2.95,2,-.14),
  13:spot('living',23.52,2.56,1.02,-.26),14:spot('living',25.61,-2.4,-2.15,-.21),
  15:spot('hold',4.77,-1.24,2.24,-.39),16:spot('hold',17.27,.95,-.93,-.27),
  17:spot('hold',33.74,-.67,.98,-.81),18:spot('hold',34.39,-.57,.93,-1.09),
  19:spot('living',1.64,0,1.52,-.24)
};
const id=(n: number)=>String(n).padStart(2,'0');
const passes: Record<string, number[]>={full:[1000,600],phone:[390,844],plain:[1000,600],light:[1440,810]};
const pairs=[
  ['First crossing · amber lights','03','Return crossing · shade closed','dark-knot'],
  ['Lookout · original heading','telescope','Climb arrival · reefed topsail','arrival'],
  ['Unopened crates','16','Ship crate · same eye','open'],
  ['First stop','glass','Second sounding','18'],
  ['Before the flash','before-reply','Long answer','20'],
  ['At the stern · 1×','glass-1x','Same light · 3×','glass-3x'],
  ['Eased','trim-1','Drawn','trim-3'],
  ['Before serving','empty','Tea on the sill','served'],
  ['Shade closed','dark','Shade open','24']
];

// This function runs in the page. Keep the last reference on the browser side
// and compare framebuffer bytes, before JPEG encoding or the action panel.
function capture({pose,study,crossing,compare,reference,save}: {pose: Pose; study: string | null; crossing?: boolean; compare?: boolean; reference?: boolean; save: boolean}) {
  const s=window.__space,r: import('three').WebGLRenderer=window.spaceFeature('renderer'),v=s.shipPreview;
  if(pose.surface) window.spaceFeature('shipPreview').pose={...pose,surface:pose.surface};
  else if(!crossing) s.state=pose;
  s.fixedStudy=study;
  if (!s.fixedFrame) throw new Error('Missing fixed-frame renderer');
  s.fixedFrame();
  const render=r.render, direct=r.renderBufferDirect, drawn=new Set();
  let eye;
  try {
    r.renderBufferDirect=function(camera,scene,geometry,material,object,group){
      drawn.add(object.name||object.parent?.name||material.name||object.type);
      return direct.call(this,camera,scene,geometry,material,object,group);
    };
    r.render=function(scene,camera){
      if((pose.surface ? camera===v?.camera : scene===window.spaceFeature('inside').scene) && 'zoom' in camera && 'fov' in camera) {
        eye={position:camera.position.toArray(),rotation:camera.rotation.toArray(),zoom:camera.zoom,fov:camera.fov};
      }
      return render.call(this,scene,camera);
    };
    if(!crossing)s.fixedFrame();
    const live=crossing?window.spaceFeature('shipPreview').path.cabin(.82):s.live;
    if(!eye) throw Error('Missing review camera');
    const canvas=r.domElement,gl=r.getContext(),repeats=[];
    let change,visibility;
    if(reference||compare||pose.surface){
      const pixels=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const compareTo=(a: Uint8Array)=>{
        let changed=0,peak=0;
        for(let i=0;i<pixels.length;i+=4){
          const d=Math.max(Math.abs(a[i]-pixels[i]),Math.abs(a[i+1]-pixels[i+1]),Math.abs(a[i+2]-pixels[i+2]));
          if(d){changed++;peak=Math.max(peak,d);}
        }
        return {changed,peak};
      };
      if(compare) change=compareTo(window.spaceFeature('referencePixels'));
      if(pose.surface){
        // Keep the draw list and JPEG from the actual visit. The second
        // draw bypasses ship culling at this exact eye, time and control state.
        const capture=r.renderBufferDirect;
        try {
          r.renderBufferDirect=direct;
          s.shipAllVisible=true;
          s.fixedFrame();
          const all=new Uint8Array(pixels.length);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,all);
          visibility=compareTo(all);
        } finally {
          s.shipAllVisible=false;
          r.renderBufferDirect=capture;
          s.fixedFrame();
        }
      }
      if(reference){
        s.referencePixels=pixels;
        for(let i=0;i<2;i++){
          s.fixedFrame();
          const again=new Uint8Array(pixels.length);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,again);
          repeats.push(compareTo(again));
        }
      }
    }
    return {eye,study,seconds:s.lastMotion,tier:s.tier,live,drawn:[...drawn].sort(),visible:v?.decks.visible,
      cabinLit:window.spaceFeature('inside').lit,shipLit:v && !crossing?v.decks.lit&&v.study.lit:undefined,
      model:window.spaceFeature('bottleGroup').userData.celestial.lamp,controls:crossing?null:v?.controls.state,
      change,visibility,repeats:repeats.length?repeats:undefined,image:save?canvas.toDataURL('image/jpeg',.94):null};
  } finally { r.render=render; r.renderBufferDirect=direct; }
}

async function visit(ctx: ShipCheck,pass: string,images: Record<string, string>,report: FrameReport) {
  const [width,height]=passes[pass],phone=pass==='phone',full=pass==='full',tier=phone?'plain':pass;
  const page=await ctx.browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:phone,hasTouch:phone});
  const errors: string[] = [],frames: ReviewFrame[]=[],home=ctx.shipBaselinePose;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  report.passes[pass]={width,height,tier,errors,frames};
  const index=(table: unknown[],value: unknown)=>{
    if(value==null) return;
    const key=JSON.stringify(value);
    let i=table.findIndex(row=>JSON.stringify(row)===key);
    if(i<0) i=table.push(value)-1;
    return i;
  };
  let reference: string | undefined;
  async function shot(name: string,pose: Pose,study: string | null='day',options: {probe?: boolean; compare?: boolean; crossing?: boolean; reference?: boolean}={}){
    if(pose.surface) assert.ok(validShipPose(pose),'unsafe mark '+name);
    const save=pass!=='light' && (!options.probe || full && pairs.some(pair=>pair.includes(name)));
    const {image,controls,drawn,...data}=await page.evaluate(capture,{pose,study,save,...options});
    if(image)images[pass+'-'+name]=image;
    frames.push({name,pose,controls:index(report.controls,controls),drawn:index(report.drawn,drawn),
      comparedWith:options.compare?reference:undefined,crossing:options.crossing ? .82 : undefined,...data});
    if(options.reference)reference=name;
    assert.equal(data.tier,tier);
    assert.ok(data.cabinLit && data.shipLit!==false,name+' lost lighting');
    return controls;
  }
  const act=async (pose: Pose,...steps: (string | number)[])=>{
    assert.ok(validShipPose(pose),'unsafe action mark '+JSON.stringify(pose));
    await page.evaluate(({pose,steps})=>{
      const s=window.__space,v=window.spaceFeature('shipPreview'),c=v.controls;
      if (!s.fixedFrame) throw new Error('Missing fixed-frame renderer');
      v.pose=pose;s.fixedFrame();c.sync(pose);
      for(const step of steps) {
        if(typeof step==='number'){ for(let i=0;i<step;i++) c.step(pose,{},.1); }
        else if(!c.activate(step))throw Error('Invalid action '+step+' in '+c.state.mode);
      }
    },{pose,steps});
  };
  async function sides(n: number,pose: Pose,study?: string){
    if(!full)return;
    for(const strafe of [-1,1]){
      let p=pose;
      for(let step=0;step<5;step++)p=pose.surface?stepShip({...p, surface:pose.surface},{strafe},.1):stepIndoors(LAKESIDE_INTERIOR,p,{strafe},.1);
      const distance=Math.hypot(...p.position.map((x,i)=>x-pose.position[i]));
      if(distance<.69) report.limits.push({frame:id(n),strafe,metres:+distance.toFixed(3)});
      await shot(id(n)+(strafe===1?'-right':'-left'),p,study);
    }
    await shot(id(n)+'-reverse',reverse[n]??{...pose,yaw:pose.yaw+Math.PI,pitch:-.1},study);
  }
  try {
    await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p})),home);
    await page.addInitScript(installFeatureCheck);
    await page.goto(ctx.base+'/?check&tier='+tier);
    await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length);
    await page.evaluate(()=>{
      const s=window.__space,render=s.render.bind(s);
      s.fixedStudy='day';
      s.render=snapshot=>{
        if (!snapshot) return;
        s.fixedFrame=()=>render(snapshot,snapshot.world.epoch+1234000,s.fixedStudy);
        return s.fixedFrame();
      };
    });
    await ctx.waitRender(page);
    await shot('01',doorway);await sides(1,doorway);
    if(full){
      let p=doorway;
      for(let i=0;i<15;i++){
        p=stepIndoors(LAKESIDE_INTERIOR,p,{forward:1},.1);
        await shot('approach-'+i,p,'day',{probe:true});
      }
    }
    await sides(2,home);await sides(3,home,'dusk');await shot('02',home);
    await page.evaluate(()=>window.__space.previewShip());
    await ctx.waitRender(page);
    await page.evaluate(()=>{window.__space.step=()=>{};});
    await shot('03',home,'dusk',{crossing:true});
    assert.equal(frames.at(-1)?.model,1);
    for(const [key,pose] of Object.entries(poses)){
      const n=Number(key),study=n>=19?'dusk':'day';
      await page.evaluate(study=>{const s=window.__space;s.fixedStudy=study;if (!s.fixedFrame) throw new Error('Missing fixed-frame renderer'); s.fixedFrame();},study);
      if(n===18){
        await act(pose,'sounding','disc','notch-2',10);
        await shot('glass',pose,study,{reference:full,probe:true});
        await act(pose,'notch-2');
      }
      if(n===19)await act(pose,'lantern','steady','back');
      if(n===20){
        await act(station(5),'lantern','closed','back');
        await shot('before-reply',pose,study,{reference:full,probe:true});
        await act(station(5),'lantern','pair',25,'back');
      }
      const controls=await shot(id(n),pose,study,{compare:full && [18,20].includes(n),reference:full && [4,9,14,18,20].includes(n)});
      if(n===8){
        const descent = ACTIONS.find(a=>a.id==='descend');
        assert(descent);
        await shot('arrival',descent,study,{probe:true});
        await shot('telescope',{...pose,yaw:3.83,pitch:-.18},study,{probe:true});
      }
      if(n===16){
        await act(station(12),'cargo','stencil-3','crate-3',15,'back');
        const cargo=await shot('open',pose,study);
        assert.equal(cargo?.crates[2],1);
      }
      if(n===18){assert.ok(controls && controls.depth>23);await act(pose,'back');}
      if(n===20)assert.equal(controls?.reply,1);
      await sides(n,pose,study);
      if(full && [4,9,15,8].includes(n)){
        for(let i=1;i<=24;i++){
          await shot('turn-'+pose.surface+'-'+i,{...pose,yaw:pose.yaw+i*Math.PI/12},study,{probe:true});
        }
      }
    }
    if(full){
      await act(station(5),'lantern','aim','zoom-1');
      await shot('glass-1x',station(5),'dusk',{reference:true,probe:true});
      await act(station(5),'zoom-3');
      await shot('glass-3x',station(5),'dusk',{reference:true,compare:true,probe:true});
      await act(station(5),'back');
      const pins=spot('weather',20.27,-3.35,Math.PI,-.35);
      for(const mark of [1,3]){
        await act(pins,'trim','mark-'+mark,30,'back');
        await shot('trim-'+mark,poses[12],'dusk',{reference:mark===1,compare:mark===3,probe:true});
      }
      await act(station(8),'mess','leaf',15,'cup','back');
      const hatch=spot('living',22.25,3.35,1.42,-.57);
      await shot('empty',hatch,'dusk',{reference:true,probe:true});
      await act(station(9),'tea','pour',25,'serve',25,'back');
      const tea=await shot('served',hatch,'dusk',{compare:true,probe:true});
      assert.ok(tea?.filled);
      const rail=spot('weather',21.033,-3.1,4.205,.032);
      await shot('rail-live',rail,null,{probe:true});
      await shot('rail-night',rail,'night',{probe:true});
    }
    await page.evaluate(()=>{const s=window.__space;s.fixedStudy='night';if (!s.fixedFrame) throw new Error('Missing fixed-frame renderer'); s.fixedFrame();});
    await act(station(5),'lantern','steady','back');
    await page.evaluate(()=>window.__space.finishShip());
    await shot('24',home,'night',{reference:full});
    assert.equal(frames.at(-1)?.model,1);
    if(full){
      await sides(24,home,'night');
      await shot('return',home,'night',{probe:true});
      await page.evaluate(()=>window.__space.previewShip());
      await shot('lit-knot',home,'night',{crossing:true,probe:true});
      assert.equal(frames.at(-1)?.model,1);
      await act(station(5),'lantern','closed','back');
      await page.evaluate(()=>window.__space.finishShip());
      await shot('dark',home,'night',{compare:true,probe:true});
      assert.equal(frames.at(-1)?.model,0);
      await page.evaluate(()=>window.__space.previewShip());
      // Reboard in the same study. Switching studies deliberately
      // restores the live watch, including its independent shade.
      await shot('dark-knot',home,'night',{crossing:true,probe:true});
      assert.equal(frames.at(-1)?.model,0);
      await shot('restored-knot',home,'dusk',{crossing:true,probe:true});
      assert.equal(frames.at(-1)?.model,1);
    }
    assert.deepEqual(errors,[]);
    console.log(pass,frames.length,'moored views');
  } finally { await page.close(); }
}

// Keep the whole uncropped render beside the storyboard quadrant. A second
// row shows how the space reads from each side, behind and on plain.
async function sheets(ctx: ShipCheck,images: Record<string, string>){
  const page=await ctx.browser.newPage();
  try {
    for(const n of [1,2,3,...Object.keys(poses).map(Number),24]){
      // Show the model after lifting the lid. The pair retains the
      // unopened frame at exactly the same walking eye.
      const key=id(n), subject=n===16?'open':key;
      const plate=await readFile(new URL('../docs/storyboards/celestial/plate-'+Math.ceil(n/4)+'.jpg',import.meta.url));
      const sources=['data:image/jpeg;base64,'+plate.toString('base64'),images['full-'+subject],images['phone-'+subject],
        images['full-'+key+'-left'],images['full-'+key+'-right'],images['full-'+key+'-reverse'],images['plain-'+subject]];
      const sheet=await page.evaluate(async ({key,sources})=>{
        const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
        if (!g) throw new Error('Missing contact sheet canvas');
        canvas.width=1500;canvas.height=780;
        g.fillStyle='#102331';g.fillRect(0,0,1500,780);
        const labels=[key+'   /   Storyboard','Full','Phone · plain','Left','Right','Looking back','Plain'];
        const boxes=[[16,48,471,456],[503,48,760,456],[1279,48,205,456],
          ...[0,1,2,3].map(i=>[16+i*371,548,355,213])];
        for(const [i,[x,y,w,h]] of boxes.entries()){
          const image=new Image();
          image.src=sources[i];await image.decode();
          const q=(Number(key)-1)%4,sw=image.width/(i?1:2),sh=image.height/(i?1:2);
          const k=Math.min(w/sw,h/sh);
          g.drawImage(image,i?0:sw*(q%2),i?0:sh*Math.floor(q/2),sw,sh,x+(w-sw*k)/2,y+(h-sh*k)/2,sw*k,sh*k);
          g.fillStyle=i?'#f3ebdd':'#eabc6b';g.font='bold 18px system-ui';g.fillText(labels[i],x,y-14);
        }
        return canvas.toDataURL('image/jpeg',.9).split(',')[1];
      },{key,sources});
      await writeFile(join(ctx.directory,key+'.jpg'),Buffer.from(sheet,'base64'));
    }
    const panel=await page.evaluate(async rows=>{
      const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
        if (!g) throw new Error('Missing contact sheet canvas');
      canvas.width=1524;canvas.height=504*rows.length+8;
      g.fillStyle='#102331';g.fillRect(0,0,canvas.width,canvas.height);
      g.fillStyle='#f3ebdd';g.font='bold 18px system-ui';
      for(const [i,row] of rows.entries())for(const j of [0,2]){
        const image=new Image(),x=8+379*j,y=504*i;
        image.src=row[j+1];await image.decode();
        g.fillText(row[j],x,y+30);
        g.drawImage(image,x,y+46,750,450);
      }
      return canvas.toDataURL('image/jpeg',.92).split(',')[1];
    },pairs.map(row=>row.map((key,i)=>i%2?images['full-'+key]:key)));
    await writeFile(join(ctx.directory,'pairs.jpg'),Buffer.from(panel,'base64'));
  } finally {await page.close();}
}

export async function checkFrames(ctx: ShipCheck) {
  const images: Record<string, string>={},report: FrameReport={browser:ctx.browser.version(),passes:{},drawn:[],controls:[],limits:[]};
  try {
    for(const pass of Object.keys(passes))await visit(ctx,pass,images,report);
    await sheets(ctx,images);
    for(const [pass,{frames}] of Object.entries(report.passes)){
      const differences=frames.filter(f=>f.visibility?.changed).map(f=>[f.name,f.visibility]);
      assert.deepEqual(differences,[],pass+' visibility');
    }
    for(const frame of report.passes.full.frames){
      if(frame.change)assert.ok(frame.change.changed>0,'unchanged control '+frame.name);
      for(const diff of frame.repeats??[])assert.equal(diff.changed,0,'repeat '+frame.name);
    }
  } finally {
    await writeFile(join(ctx.directory,'frames.json'),JSON.stringify(report,null,2)+'\n');
  }
}
