// Portrait circuits. A physical drag aims the camera. Project a known visible
// tread or plank into CSS pixels, tap it, then wait for the normal route to end.
// Never assign the visitor's position, facing, or surface.
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {FLIGHTS,deckHeight} from '../shared/ship-plan.js';
import {shipEye} from '../shared/ship-walk.js';

const viewport={width:390,height:844};
export function point(surface,x,p) { return {surface,position:[x,p],h:deckHeight(surface,x)}; }
const weather=(x,p)=>point('weather',x,p);
const hold=(x,p)=>point('hold',x,p);
const living=(x,p)=>point('living',x,p);
export function stair(letter) {
  const a=letter==='A', x=a?6.35:31.4, land=a?10.89:26.91;
  const tread=(lane,i)=>{
    const f=FLIGHTS.find(f=>f.id===letter+'-'+lane), t=f.treads[i];
    return {...point(f.id,(t.s0+t.s1)/2 + .084*Math.sign(f.s1-f.s0),(t.p0+t.p1)/2),h:t.h};
  };
  return [weather(x,-1.4),weather(x,1.61),tread('upper',4),tread('upper',9),
    living(land,1.61),living(land,2.825),tread('lower',4),tread('lower',9),
    hold(x,2.825),hold(x,-1.4)];
}
const path=[weather(18,-3.1),weather(18,-1.4),weather(12.3,-1.4),...stair('A'),
  ...[11,16,21,26].map(s=>hold(s,-1.4)),...stair('B').reverse(),
  weather(27,-1.4),weather(22,-1.4),weather(18,-1.4),weather(18,-3.1)];

export async function checkTouch({browser,base,directory,shipBaselinePose,waitRender}) {
  const page=await browser.newPage({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[],circuits=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p})),shipBaselinePose);
  await page.goto(base+'/?check&ship=1&tier=plain');
  await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.__space.inside.pending.length);
  await page.locator('#ship-button').tap();
  await page.waitForFunction(()=>!!window.__space?.shipPreview);
  const {target}=await touchWalk(page,directory,waitRender);
  for(const route of [path,path.toReversed()]) {
    const steps=[];
    for(const goal of route.slice(1)) {
      steps.push(await target(goal));
      if(steps.length===5) await page.screenshot({path:join(directory,'touch-'+goal.surface+'.jpg'),quality:92});
    }
    circuits.push(steps);
    console.log('Touch circuit',circuits.length,'completed',steps.length,'taps');
  }
  await page.locator('#ship-button').tap();
  await page.waitForFunction(()=>!window.__space.aboard);
  const returned=await page.evaluate(()=>window.__space.state.position);
  assert.deepEqual(returned,shipBaselinePose.position);
  assert.deepEqual(errors,[]);
  await writeFile(join(directory,'touch.json'),JSON.stringify({browser:browser.version(),viewport,circuits,returned,errors},null,2)+'\n');
  await page.close();
}

export async function touchWalk(page,directory,waitRender){
  await page.evaluate(()=>{
    const s=window.__space, step=s.step.bind(s);
    s.step=()=>{
      // Advance in the walker's usual maximum time slices during replay.
      if(s.shipPreview?.nav.walking) s.lastStep=performance.now()-100;
      step();
    };
  });
  const input=await page.context().newCDPSession(page);
  const touch=(type,x,y)=>input.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
  const read=()=>page.evaluate(()=>window.__space.shipPreview.pose);
  const aim=async (yaw,pitch)=>{
    for(let i=0;i<6;i++) {
      const before=await read(), d=before.yaw-yaw;
      const dx=Math.round(Math.max(-310,Math.min(310,Math.atan2(Math.sin(d),Math.cos(d))/.004)));
      const dy=Math.round(Math.max(-450,Math.min(450,(pitch-before.pitch)/.004)));
      if(Math.hypot(dx,dy)<9) return;
      const x=Math.round(195-dx/2),y=Math.round(365-dy/2);
      await touch('touchStart',x,y);
      await touch('touchMove',x+dx,y+dy);
      await touch('touchEnd');
      await waitRender(page);
    }
    throw new Error('Touch turn failed at '+JSON.stringify(await read()));
  };
  const target=async goal=>{
    const start=await read(),[sx,sy,h]=shipEye(start);
    const [x,y]=goal.position;
    const delta=Math.hypot(x-sx,y-sy);
    await aim(Math.atan2(x-sx,y-sy),Math.max(-1.17,Math.atan2(goal.h-h,delta)));
    const tap=await page.evaluate(({position:[s,p],h})=>{
      const c=window.__space.shipPreview.camera;
      const v=c.position.clone().set(s,h,-p).project(c);
      return [Math.round((1+v.x)*innerWidth/2),Math.round((1-v.y)*innerHeight/2)];
    },goal);
    await page.touchscreen.tap(...tap);
    await waitRender(page);
    await page.waitForFunction(()=>!window.__space.shipPreview.nav.walking);
    const end=await read();
    const error=Math.hypot(x-end.position[0],y-end.position[1]);
    if(end.surface!==goal.surface || error>.095) {
      await page.screenshot({path:join(directory,'touch-blocked.jpg')});
      throw new Error(JSON.stringify({start,goal,tap,end,error}));
    }
    return {goal,tap,end,error};
  };
  return {target,aim,read};
}
