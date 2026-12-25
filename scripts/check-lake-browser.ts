import {installFeatureCheck} from './browser-assertions.ts';
// Matched views of the same lake from the yard, a cabin window and the oak.
// Start the server on a throwaway A_VIEW_DB. Keep captures outside the tree.
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {LAKESIDE_SPACE as space} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING, cabinFront, doorPosition} from '../shared/lakeside-dressing.ts';
import {walkable} from '../shared/space.ts';

const base=process.env.SKY_PREVIEW_URL || 'http://127.0.0.1:4190', dir=process.env.SPACE_VALIDATION_DIR;
if(!dir) throw Error('Set SPACE_VALIDATION_DIR to a temporary capture directory');
await mkdir(dir,{recursive:true});
const yard=(position: number[],yaw: number,pitch: number)=>({place:'yard',position,yaw,pitch});
const arrival=yard([0,0],Math.PI/2,0), bank=yard([6,-6.5],2.28,-.13);
const south=yard([6,-6.5],Math.PI,-.33);
const crown={place:'treehouse',surface:'28',position:[-11.6,-5.5],yaw:Math.PI,pitch:-.36};
const door=doorPosition(space,LAKESIDE_DRESSING), a=space.cabin.yaw;
const front=door.map((v,i)=>v+2.5*cabinFront(space)*[Math.cos(a),-Math.sin(a)][i]);
const views=[
  ['arrival',arrival],['bank',bank],['south',south],['west',yard([12,-5.2],4.22,-.11)],
  ['shore',yard([6,-6.5],Math.atan2(7,12.5),0)],
  ['door',yard(front,Math.atan2(door[0]-front[0],door[1]-front[1]),.05)],
  ['dusk',arrival,'dusk',1],['unlit',arrival,'dusk',0],['rain',bank,'rain'],['night',bank,'night'],
  ['cabin',{place:'cabin',floor:0,position:[4.2,3],yaw:Math.PI,pitch:0},'day',0,'living'],
  ['fork',{place:'treehouse',surface:'02',position:[3.57,4.45],yaw:0,pitch:-.12},'day',0,'oak-lake'],
  ['crown',crown,'day',0,'oak-canopy'],['crown-dusk',crown,'dusk',1,'oak-canopy']
] as const;

// A bright arc centred on the eye changes many bearings at the same
// radius. Measure the share of local contrast that survives averaging
// across a fan. Read the raw yard to exclude canvas weave and grain.
async function radialContrast() {
  const s=window.__space, r=window.spaceFeature('renderer'), g=r.getContext(), w=g.drawingBufferWidth,h=g.drawingBufferHeight;
  const pixels=new Uint8Array(4*w*h);
  r.render(s.scene,s.camera);
  g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,pixels);
  const p=s.camera.position.clone(), eye=s.camera.position;
  const light=(radius: number,angle: number)=>{
    p.set(eye.x+radius*Math.sin(angle),-.004,eye.z+radius*Math.cos(angle)).project(s.camera);
    if(Math.abs(p.x)>=1||Math.abs(p.y)>=1) throw Error('Water sample outside frame');
    const k=4*(Math.floor((1+p.x)*w/2)+w*Math.floor((1+p.y)*h/2));
    return .3*pixels[k]+.59*pixels[k+1]+.11*pixels[k+2];
  };
  let coherent=0,total=0;
  for(let i=0;i<240;i++) {
    const radius=3.2+.03*i;
    let sum=0;
    for(let j=0;j<81;j++) {
      const angle=(j-40)*.013;
      const change=light(radius,angle)-.5*(light(radius-.068,angle)+light(radius+.068,angle));
      sum+=change;
      total+=change**2/81;
    }
    coherent+=(sum/81)**2;
  }
  return {rms:Math.sqrt(total/240),radial:Math.sqrt(coherent/240),share:coherent/total};
}

const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,args:['--use-gl=angle']});
const results=[], errors: string[] = [];
try {
  for(const tier of ['full','light','plain','clear']) {
    const phone=tier==='light', clear=tier==='clear';
    const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1000,height:600},
      hasTouch:phone,reducedMotion:phone?'reduce':'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
    await page.route('https://fonts.googleapis.com/**',r=>r.abort());
    if(clear) await page.route('**/cloud-atlas.png',r=>r.abort());
    const requested=clear?'full':tier;
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+'/?check&tier='+requested);
    await page.waitForFunction(()=>window.__space?.shown && window.__space.lastStep!==null);
    if(!clear) await page.waitForFunction(()=>window.__space.sky?.clouds.visible);
    await page.locator('.chrome, .welcome, #toast, dialog').evaluateAll(nodes=>nodes.forEach(n=>n.style.visibility='hidden'));
    for(const [name,pose,study='day',lamp=0,pane] of views) {
      if(clear && !['bank','crown'].includes(name)) continue;
      await page.waitForFunction(study=>{
        const b=document.querySelector<HTMLElement>('[data-light="'+study+'"]');
        if (!b) return false;
        if(b.getAttribute('aria-pressed')!=='true') b.click();
        return b.getAttribute('aria-pressed')==='true';
      },study);
      const result=await page.evaluate(async({pose,lamp})=>{
        const s=window.__space;
        if(pose.place==='treehouse') await s.loadOak();
        if(pose.place==='cabin') {await s.prefetchInteriorArt();s.buildInside();window.spaceFeature('inside').buildRest(0);}
        s.fixture={gardenDay:230,cottagePose:{main:lamp,second:lamp*.65,open:0}};
        s.state={...pose, position: [...pose.position]};
        const deadline=performance.now()+10000;
        for(let i=0;i<3;i++) {
          const t=s.lastStep;
          while(s.lastStep===t) {
            if(performance.now()>deadline) throw Error('Frame failed to advance');
            await new Promise(requestAnimationFrame);
          }
        }
        return {pose:s.state,tier:s.tier,live:s.liveViews,clouds:window.spaceFeature('sky').clouds.visible,lamp:window.spaceFeature('yard').cottage.main,
          sky:window.spaceFeature('yard').sky,viewport:[innerWidth,innerHeight]};
      },{pose,lamp});
      const file=name+'-'+tier;
      const pass=result.tier===requested && result.pose.place===pose.place && result.pose.surface===('surface' in pose ? pose.surface : undefined) &&
        result.pose.position.every((v,i)=>Math.abs(v-pose.position[i])<.001) && result.clouds!==clear &&
        (!pane||result.live.includes(pane)) && result.live.length<=(requested==='full'?3:2) &&
        (pose.place!=='yard'||walkable(space,result.pose.position)&&result.lamp===lamp);
      await page.screenshot({path:dir+'/'+file+'.jpg',quality:94});
      const contrast = name==='south' && tier==='full' ? await page.evaluate(radialContrast) : undefined;
      results.push({file,pass,study,contrast,...result});
      if(!pass) console.log('FAIL',file,result);
    }
    await page.close();
  }
  console.log(results.length,'views',errors,results.find(v=>v.contrast)?.contrast);
  if(errors.length||results.some(v=>!v.pass)) process.exitCode=1;
} finally {
  await browser.close();
  await writeFile(dir+'/browser-results.json',JSON.stringify({results,errors},null,2)+'\n');
}
