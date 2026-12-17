// Standalone or appended to the space suite. All walks use the real movement and passage code.
import {CROWN, flightA, oakFlights, stairPoint} from '../shared/oak-rooms.js';
import {niches, spiralHeight, spiralPoint} from '../shared/oak-heartwood.js';
import {chromium} from 'playwright';
import {mkdir, writeFile} from 'node:fs/promises';
import {oakPoint, oakLanding, oakApproach, OAK_OUT, OAK_DOOR} from '../shared/treehouse.js';

const heading = Math.atan2(-OAK_OUT[0], -OAK_OUT[1]);
const yard = (position, yaw, pitch, surface) => ({place:'yard', position, yaw, pitch, surface});
const room = (surface, position, yaw, pitch) => ({place:'treehouse', surface, position, yaw, pitch});
const poses = {
  arrival:yard([0,0],Math.PI/2,0), garden:yard([14.4,12.6],Math.atan2(-.8,-4.2),-.2),
  approach:yard(oakApproach(2),heading + Math.PI,.12), midway:yard(oakPoint(10),heading + Math.PI/2,.2,'stair'),
  landing:yard(oakLanding(.55),heading+Math.PI,-.32,'landing'), door:yard(oakLanding(1.16),heading,-.12,'landing'),
  rise:room('01',[4,-8.5],0,.08), table:room('02',[-1,-3.8],1.1,.03), gallery:room('02',[2.4,-4.6],.28,.53),
  lake:room('02',[3.57,4.45],0,-.23), returning:room('01',[4,-7.1],Math.PI,-.32)
};
const frame = async page => {
  const step = await page.evaluate(() => window.__space.lastStep);
  await page.waitForFunction(t => window.__space.lastStep > t, step);
};
const stand = async (page, pose) => {
  await page.evaluate(async pose => {
    const s = window.__space;
    if (pose.place === 'treehouse') await s.loadOak();
    s.state = pose;
  }, pose);
  await frame(page);
};

// Turn and press forward, or aim a centre-screen tap at a visible tread, floor or door.
// The test driver supplies the directions. Nothing sets the walker's position after the start.
async function roundTrip(page, touch) {
  await stand(page, poses.approach);
  const steps = [2,5,8,11,14,17,19];
  const flight = steps.map(i => ({point:oakPoint(i-.5), step:i}));
  const path = [{point:[4,-7.8],z:4.08},{point:[4,-5.12],z:4.08},{point:[4,-3.55],z:4.08}];
  const route = [...flight, {point:oakLanding(.62),landing:true}, {point:OAK_DOOR,door:'treehouse'},
    ...path, ...path.slice(0,-1).reverse(), {point:[4,-10.5],door:'yard'},
    ...[19,15,11,7,3].map(i => ({point:oakPoint(i-.5), step:i})), {point:oakApproach(1.3),grass:true}];
  return page.evaluate(async ({route,touch}) => {
    const s=window.__space, {OAK_BASE}=await import('/shared/treehouse.js');
    const visited=[], delay=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const key=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'KeyW'}));
    for (const target of route) {
      const [x,y]=target.point, start=performance.now();
      const dist=()=>Math.hypot(x-s.state.position[0],y-s.state.position[1]);
      const yaw=()=>Math.atan2(x-s.state.position[0],y-s.state.position[1]);
      const z=target.door ? (target.door==='yard'?4.7:OAK_BASE+4.7)
        : target.z ?? OAK_BASE+(target.landing?3.6:(target.step||0)*.18);
      s.lookBy((s.state.yaw-yaw())/.004,(Math.atan2(z-s.camera.position.y,dist())-s.state.pitch)/.004);
      const last=s.lastStep;
      while (s.lastStep===last) await delay();
      if (touch) {
        if (!s.walkToScreen(innerWidth/2,innerHeight/2)) throw Error('Tap missed '+JSON.stringify({target,state:s.state}));
      } else key(true);
      try {
        while (target.door ? s.state.place!==target.door : touch ? s.route : dist()>.155) {
          if (performance.now()-start>7500) throw Error('Walk stalled '+JSON.stringify({target,state:s.state}));
          if (!touch && !target.door) s.look[0]=yaw()-s.state.yaw;
          await delay();
        }
      } finally { key(false); }
      while (s.passage.busy) await delay();
      if (!target.door && dist()>.32) throw Error('Stopped short '+JSON.stringify({target,state:s.state}));
      visited.push(s.state.surface ?? s.state.place);
    }
    return visited;
  },{route,touch});
}

// Feed the existing life presenters local fixture samples. The same frame goes through
// each pane. The check never requests a world action or replaces the yard bird model.
async function lowerViews(page,dir,check) {
  const capture=async(name,pose,id)=>{
    await stand(page,pose);
    const at=await page.evaluate(()=>{
      const s=window.__space;
      return {room:s.state.surface,live:s.liveViews,bird:s.birdActive,twig:s.scene.getObjectByName('twig')?.visible,
        nest:s.scene.getObjectByName('nest')?.userData.strokes,description:s.oakDescription};
    });
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:86});
    check(name+' at '+pose.surface,at.room===pose.surface&&at.live.includes(id)&&at.description.includes('Old Oak'),at);
    return at;
  };
  await capture('lookout',room('07',[19,1],1.728,-.31),'oak-lookout');
  await capture('porch',room('11',[4.5,-17.5],Math.PI,-.32),'oak-water');
  await page.evaluate(async()=>{
    const s=window.__space, {createBirdState}=await import('/shared/bird.js');
    const update=s.life.update;
    s.life.update=frame=>{
      const now=9970, action=s.sample==='delivery'?{start:0,end:10000}:null;
      const world={...frame.snapshot.world,action,nest:{...frame.snapshot.world.nest,materials:10}};
      const fixture=s.sample==='empty'?null:{bird:{state:createBirdState(0,true),now}};
      update({...frame,snapshot:{...frame.snapshot,world},fixture});
    };
    s.restore=()=>{s.life.update=update;delete s.sample;delete s.restore;};
  });
  const nest=dx=>room('08',[18+dx,-6],Math.PI+Math.atan2(dx,1.5),-Math.atan2(.45,Math.hypot(1.5,dx)));
  for(const sample of ['empty','perched','delivery']){
    await page.evaluate(s=>window.__space.sample=s,sample);
    const d=await capture('nest-'+sample,nest(0),'oak-nest');
    check('Yard presenter at the nest, '+sample,d.nest===30&&d.bird===(sample!=='empty')&&
      (!d.bird||d.twig===(sample==='delivery')),d);
  }
  for(const dx of [-.9,-.5,.5,.9]) await capture('nest-shift-'+dx,nest(dx),'oak-nest');
  await page.evaluate(()=>window.__space.restore());
}

// Start on the lower landing. Use the same held-key path for the ascent and
// for backing down. Sample only after a real frame has reached the canvas.
async function flightWalks(page,dir,check) {
  const flights=await page.evaluate(async()=>(await import('/shared/oak-rooms.js')).oakFlights);
  for(const {id,from,to,x,y,base,ns,length} of flights) {
    const axis=ns?1:0, start=[x,y], end=[x,y];
    start[axis]-=length/2+.55;
    end[axis]+=length/2+.25;
    await stand(page,room(from,start,ns?0:Math.PI/2,.14));
    const leg=async (forward,target)=>{
      const key=forward?'w':'s';
      await page.keyboard.down('Shift');
      await page.keyboard.down(key);
      try {
        return await page.evaluate(async ({axis,forward,target,id})=>{
          const view=window.__space, trace=[], before=performance.now();
          let delta=0, lastHeight=view.camera.position.y;
          while(true) {
            const {surface,position,pitch}=view.state;
            const height=view.camera.position.y;
            if(trace.at(-1)!==surface) trace.push(surface);
            delta=Math.max(delta,Math.abs(lastHeight-height));
            lastHeight=height;
            if ((forward?1:-1)*(position[axis]-target)>=-.12)
              return {trace,delta,pitch,height};
            if(performance.now()-before>6000) throw Error('Stalled on '+id+' '+JSON.stringify(view.state));
            await new Promise(resolve=>requestAnimationFrame(resolve));
          }
        },{axis,forward,target:target[axis],id});
      } finally { await page.keyboard.up(key);await page.keyboard.up('Shift'); }
    };
    const up=await leg(true,end), down=await leg(false,start);
    check('Climb and back down '+id,[up,down].every(leg=>leg.trace.includes(id)&&leg.delta<.28&&leg.pitch===.14)
      && up.trace.at(-1)===to && down.trace.at(-1)===from
      && Math.abs(up.height-(base+3.24+1.6))<.001 && Math.abs(down.height-(base+1.6))<.001,{up,down});
  }
  await stand(page,room('21',[3.87,-4.9],0,-.82));
  await page.screenshot({path:dir+'/gallery-table.jpg',quality:86});
  const below=await page.evaluate(async()=>{
    const s=window.__space,{Raycaster}=await import('/assets/vendor/three-0.170.0.module.js');
    const ray=new Raycaster(); ray.setFromCamera({x:0,y:0},s.camera);
    const hit=ray.intersectObjects(s.oakInside.scene.children).find(h=>h.object.visible);
    return {hall:s.oakInside.visible('02'),object:hit?.object.name,height:hit?.point.y};
  });
  check('The gallery sightline reaches the original table',below.hall&&Math.abs(below.height-4.84)<.12,below);
  for (const [name,pose] of [
    ['ancient-hollow',room('20',[10.5,10.35],0,-.21)],
    ['overgrown',room('18',[0,9.55],0,-.2)],
    ['high-shelves',room('13b',[-10,3.8],-2.4,-.38)]
  ]) {
    await stand(page,pose);
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:86});
    const current=await page.evaluate(()=>window.__space.state.surface);
    check('Upper route at '+name,current===pose.surface,{current});
  }
  await stand(page,room('A',stairPoint(flightA,.5),0,.15));
  await page.evaluate(()=>window.__space.flushPlace());
  await page.reload();await page.waitForFunction(()=>window.__space?.shown&&window.__space.lastStep!==null);
  const saved=await page.evaluate(()=>({s:window.__space.state.surface,h:window.__space.camera.position.y}));
  check('Resume on A between floors',saved.s==='A'&&Math.abs(saved.h-7.3)<.01,saved);
  await page.locator('.chrome, .welcome, #toast, dialog').evaluateAll(nodes=>nodes.forEach(n=>n.style.visibility='hidden'));
}

// Measure the actual camera along the High Bridge with normal movement and
// look back from its midpoint. Keep screenshots on the same daylight study.
async function canopyViews(page,dir,check) {
  await stand(page,room('24',[-8.5,9],Math.PI/2,-.12));
  for(const direction of [1,-1]){
    const key=direction>0?'w':'s';
    await page.keyboard.down('Shift');
    await page.keyboard.down(key);
    let result;
    try {
      result=await page.evaluate(async direction=>{
        const s=window.__space,start=performance.now();
        let lowest=Infinity,highest=-Infinity;
        while(true){
          const [x,y]=s.state.position;
          if(s.state.surface!=='24'||Math.abs(y-9)>.01||s.state.pitch!==-.12) throw Error('Left bridge '+JSON.stringify(s.state));
          lowest=Math.min(lowest,s.camera.position.y);highest=Math.max(highest,s.camera.position.y);
          if(direction*(x+1)>=7.25) return {lowest,highest,x};
          if(performance.now()-start>15000) throw Error('Stopped on bridge '+JSON.stringify(s.state));
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
      },direction);
    }finally{await page.keyboard.up(key);await page.keyboard.up('Shift');}
    check('High Bridge at walking height '+(direction>0?'east':'west'),Math.abs(result.lowest-11.76)<.005&&result.highest>12.07,result);
  }
  for(const [name,pose] of [
    ['lantern-walk',room('24',[-1,9],Math.atan2(-16,-14.5),Math.atan2(6.63-11.76,Math.hypot(16,14.5)))],
    ['hall-crossing',room('crossing',[.6,-1.79],.45,-.89)],
    ['crown-cottage',room('28',[-7.43,-2],1.38,-.71)],
    ['crown-bench',room('28',[-11.7,-2],Math.PI*1.5,-.27)],
    ['crown-lake',room('28',[-11.6,-5.5],Math.PI,-.36)]
  ]){
    await stand(page,pose);
    const data=await page.evaluate(async()=>{
      const s=window.__space;
      const {validOakPose}=await import('/shared/oak-rooms.js');
      const {Raycaster}=await import('/assets/vendor/three-0.170.0.module.js');
      const ray=new Raycaster();ray.setFromCamera({x:0,y:0},s.camera);
      const hit=ray.intersectObjects(s.oakInside.scene.children).find(h=>h.object.visible);
      return {surface:s.state.surface,valid:validOakPose(s.state),live:s.liveViews,kind:s.captureKind,
        hit:hit?.object.userData.room,object:hit?.object.name,point:hit?.point.toArray()};
    });
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:86});
    check(name+' sightline',data.valid&&data.kind==='treehouse'&&data.surface===pose.surface&&
      (name!=='lantern-walk'||data.hit==='16')&&(name!=='hall-crossing'||data.object==='oak-floor'&&Math.abs(data.point[1]-4.08)<.001)&&(pose.surface!=='28'||data.live.includes('oak-canopy')),data);
  }
}

async function tapTread(page,point,height) {
  return page.evaluate(async ({point,height})=>{
    const s=window.__space, [x,y]=s.state.position, dx=point[0]-x,dy=point[1]-y;
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    s.look=[Math.atan2(dx,dy)-s.state.yaw,Math.atan2(height-s.camera.position.y,Math.hypot(dx,dy))-s.state.pitch];
    const last=s.lastStep;
    while(s.lastStep===last) await frame();
    const clicked=s.walkToScreen(innerWidth/2,innerHeight/2), start=performance.now();
    while(s.route&&performance.now()-start<5000) await frame();
    return {clicked,state:s.state,distance:Math.hypot(point[0]-s.state.position[0],point[1]-s.state.position[1])};
  },{point,height});
}

// Aim at actual stair surfaces on both legs. Keep the phone on the
// continuous route, including the first tap across each landing.
async function phoneFork(page,check) {
  const f = flightA, stops = [];
  await stand(page,room('01',[4,-5.93],0,.04));
  for (const i of [3,7,11,15,18,15,11,7,3,0]) {
    const t=i===0 ? -.2 : i===18 ? 1.2 : (i-.5)/(f.rises-1);
    const hit=await tapTread(page,stairPoint(f,t),f.base+i*f.rise);
    const expected=i===0 ? f.from : i===18 ? f.to : f.id;
    stops.push({i,...hit,expected});
    if (!hit.clicked || hit.distance>.12 || hit.state.surface!==expected) break;
  }
  check('Phone taps follow the Great Fork curve up and down',stops.length===10 &&
    stops.every(h=>h.clicked&&h.distance<.12&&h.state.surface===h.expected),stops);
}

async function phoneCrown(page,check) {
  const H=oakFlights.find(f=>f.id==='H');
  await stand(page,room('H',stairPoint(H,.73),0,0));
  const landing=[-10,.76], turn=[-12.64,.76], seat=[-13.18,-2];
  const route=[landing,turn,seat,[-13,-5.18],seat,turn,landing];
  const stops=[];
  for(const point of route) {
    const hit=await tapTread(page,point,CROWN);
    stops.push({...hit,point});
    if(!hit.clicked || hit.distance>.12 || hit.state.surface!=='28') break;
  }
  const point=stairPoint(H,14.5/(H.rises-1));
  const back=await tapTread(page,point,H.base+15*H.rise);
  check('Phone taps from H to the Crown seat, lake and back',stops.length===route.length &&
    stops.every(hit=>hit.clicked&&hit.distance<.12&&hit.state.surface==='28') &&
    back.clicked&&back.distance<.12&&back.state.surface==='H',{stops,back});
}

// Aim the phone at tread centres on opposite sides of a turn boundary.
async function phoneSpiral(page,check) {
  await stand(page,room('30:0',spiralPoint(22.5),0,-.7));
  for(const step of [26.5,22.5]){
    const expected=step>24?'30:1':'30:0';
    const hit=await tapTread(page,spiralPoint(step),spiralHeight(Math.ceil(step)));
    check('Phone tap across the turn to step '+step,hit.clicked&&hit.distance<.22&&hit.state.surface===expected,hit);
  }
}

// Slide 20. Follow the actual first-person controls. The driver only supplies
// yaw and key presses, including the turns in and out of each niche.
async function completeWalk(page,check) {
  const east=[[4,-4],[4.4,-4],[6.6,-3.25],[10.25,-3.25],[10.25,-1.8],[13.4,-1.8],[13.4,1],
    [14.5,1],[18,1],[18,-5.25],[12,-5.25],[12,-13.5],[8.5,-13.5],[8.5,-12.25],[7.25,-12.25],[7.25,-7.65],[4,-7.65],[4,-4]];
  const descent=[[0,-4],spiralPoint(0)];
  for(let i=1;i<=72;i++) {
    descent.push(spiralPoint(i));
    if(niches.some(n=>n.step===i)) descent.push(spiralPoint(i,3),spiralPoint(i));
  }
  descent.push([0,-3.15]);
  const targets=[...east,...descent,...descent.slice(0,-1).reverse(),[4,-4],[4,-7.8],
    [4,-10.5],...[19,16,13,10,7,4,1].map(i=>oakPoint(i-.5)),oakApproach(1.3)];
  await stand(page,room('02',east[0],0,-.21));
  const trip=await page.evaluate(async targets=>{
    const s=window.__space, trace=[], frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
    const pitch=s.state.pitch;
    let lowest=Infinity, drift=0;
    key('ShiftLeft',true);
    key('KeyW',true);
    try {
      for(const [x,y] of targets){
        const start=performance.now(), door=y===-10.5;
        while(true) {
          const {surface,place,position,yaw}=s.state;
          const id=surface??place;
          if(trace.at(-1)!==id) trace.push(id);
          if(place==='treehouse') lowest=Math.min(lowest,s.camera.position.y);
          drift=Math.max(drift,Math.abs(s.state.pitch-pitch));
          if(performance.now()-start>9500) throw Error('Tour stalled at '+JSON.stringify({x,y,state:s.state,trace}));
          const dx=x-position[0],dy=y-position[1];
          if(door ? place==='yard' : Math.hypot(dx,dy)<.125) break;
          s.look[0]=Math.atan2(dx,dy)-yaw;
          await frame();
        }
        if(door) while(s.passage.busy) await frame();
      }
    } finally { key('KeyW',false);key('ShiftLeft',false); }
    return {trace,lowest,drift};
  },targets);
  const ids=['02','05','07','08','09','10','01','02','29','30:0','green','listening','knothole',
    'keeper','30:2','31','30:2','30:1','30:0','29','02','01','landing','stair','yard'];
  let i=0;
  for(const id of trip.trace) if(id===ids[i]) i++;
  check('Nest loop, every niche, root door and back to the garden',i===ids.length&&trip.drift<1e-7&&Math.abs(trip.lowest+6.56)<.001,trip);
}

async function heartwoodViews(page,dir,check) {
  const poses=[
    ['heartwood',room('29',[.16,-1.27],0,-1.2)],
    ...niches.map(n=>[n.id,room(n.id,spiralPoint(n.step,3),Math.PI+n.step*Math.PI/12,n.id==='keeper'?-.47:-.08)]),
    ['last-turn',room('30:2',spiralPoint(69),-Math.PI*.89,-.30)],
    ['root-door',room('31',[0,-2.63],Math.PI,-.20)],
    ['root-carving',room('31',[0,-3.75],Math.PI,-.26)]
  ];
  for (const [name,pose] of poses) {
    await stand(page,pose);
    const d=await page.evaluate(async()=>{
      const s=window.__space, {validOakPose}=await import('/shared/oak-rooms.js');
      return {id:s.state.surface,valid:validOakPose(s.state),live:s.liveViews,door:s.oakInside.visible('31'),
        eye:s.camera.position.y,description:s.oakDescription};
    });
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:86});
    check('Heartwood view at '+name,d.valid&&d.id===pose.surface&&!d.description.includes('undefined')&&
      (!['green','knothole'].includes(name)||d.live.includes('oak-'+name))&&
      (pose.surface==='31'?d.door:pose.surface==='30:2'||!d.door),d);
  }
  await keepOak(page,check);
  for(const step of [5,29,53]) {
    const surface='30:'+Math.floor(step/24);
    await stand(page,room(surface,spiralPoint(step),1.2,-.22));
    await page.evaluate(()=>window.__space.flushPlace());
    await page.reload();
    await page.waitForFunction(()=>window.__space?.shown&&window.__space.lastStep!==null);
    const saved=await page.evaluate(()=>({state:window.__space.state,eye:window.__space.camera.position.y,
      door:window.__space.oakInside.visible('31')}));
    check('Resume at step '+step,saved.state.surface===surface&&saved.state.pitch===-.22&&
      Math.abs(saved.eye-spiralHeight(step)-1.60)<.001&&(step>48||!saved.door),saved);
  }
  await page.locator('.chrome, .welcome, #toast, dialog').evaluateAll(nodes=>nodes.forEach(n=>n.style.visibility='hidden'));
}
// Exercise the actual Keep dialog in a paused view, including PNG preparation.
async function keepOak(page,check) {
  await page.locator('#pause-button').evaluate(b=>b.click());
  await page.locator('#keep-button').evaluate(b=>b.click());
  await page.waitForFunction(()=>!document.querySelector('#keep-download').disabled);
  const kept=await page.evaluate(()=>{
    const canvas=document.querySelector('#keep-preview');
    return {mode:document.querySelector('#keep-mode').textContent,width:canvas.width,
      colours:new Set(new Uint32Array(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.buffer)).size};
  });
  check('Keep a paused Old Oak view',kept.mode.includes('Old Oak')&&kept.mode.includes('Paused view')&&kept.colours>100,kept);
  await page.locator('#keep-cancel').evaluate(b=>b.click());
  await page.locator('#pause-button').evaluate(b=>b.click());
}

async function cabinAfterOak(page,check) {
  const door=await page.evaluate(async()=>{
    const {doorPosition}=await import('/shared/lakeside-dressing.js');
    const {doorOutward}=await import('/shared/threshold.js');
    const {space,dressing}=window.__space, [x,y]=doorPosition(space,dressing), [u,v]=doorOutward(space);
    return {place:'yard',position:[x+.6*u,y+.6*v],yaw:Math.atan2(-u,-v),pitch:0};
  });
  await stand(page,door);
  await page.waitForFunction(()=>window.__space.inside);
  await page.keyboard.down('w');
  try { await page.waitForFunction(()=>window.__space.state.place==='cabin'); }
  finally { await page.keyboard.up('w'); }
  await page.waitForFunction(()=>!window.__space.passage.busy);
  await stand(page,{place:'cabin',floor:0,position:[4.2,3],yaw:Math.PI,pitch:0});
  const cabin=await page.evaluate(()=>({live:window.__space.liveViews,kind:window.__space.captureKind}));
  check('Cabin door and live window after the Old Oak',cabin.kind==='cabin'&&cabin.live.includes('living'),cabin);
}

async function degradedOak(open,check) {
  const p=await open('tier=plain&oak=1&bare=1');
  let missing=0;
  await p.route('**/wood.webp*',r=>{missing++;return r.fulfill({contentType:'image/webp',body:'invalid'});});
  await stand(p,poses.lake);
  const detail=await p.evaluate(()=>{
    const s=window.__space, list=s.renderer.info.programs;
    list.push({cacheKey:'interior-light-fixture',diagnostics:{runnable:false}});
    try { s.checkLight(s.oakInside); } finally { list.pop(); }
    return {untextured:!s.oakWood,flat:!s.oakInside.lit,skipped:s.oakInside.skipped.length};
  });
  await stand(p,poses.table);
  const kind=await p.evaluate(()=>window.__space.captureKind);
  check('Corrupt wood, missing furnishings and failed light program',missing>0&&detail.untextured&&detail.flat&&detail.skipped>0&&kind==='treehouse',{missing,...detail,kind});
  await p.close();
}


const forkArch = room('02',[.05,-5.12],.36,.17);
const forkBack = room('02',[5,-4.6],-.94,.22);
const forkViews = [
  ['fork-curve',room('02',[4.65,-5.1],.31,.13)],
  ['fork-descent',room('21',[6.18,2.95],Math.PI-.19,-.87)],
  ['fork-turn',room('A',stairPoint(flightA,.47),-.49,.04)],
  ['fork-curve-dusk',room('02',[4.65,-5.1],.31,.13),'dusk'],
  ['fork-arrival',room('01',[4,-5.93],0,.04)],
  ['fork-herbarium',room('01',[4.95,-6.28],Math.PI/2,-.24)],
  ['fork-sweep',room('02',[4,-5.16],0,.08)],
  ['fork-walk',room('02',[4,-4.42],0,.02)],
  ['fork-arrival-dusk',room('01',[4,-5.93],0,.04),'dusk'],
  ['fork-arrival-rain',room('01',[4,-5.93],0,.04),'rain'],
  ['fork-arrival-night',room('01',[4,-5.93],0,.04),'night'],
  ['fork-threshold',room('02',[4,-5.46],0,.16)],
  ['fork-boughs',room('02',[4,-5.21],0,.35)],
  ['fork-arch',forkArch], ['fork-back',forkBack], ['fork-rise',poses.rise],
  ['fork-table',poses.table], ['fork-gallery',room('21',[3.87,-4.9],0,-.82)],
  ['fork-east',room('21',[6.21,-3.6],-1.35,-1.2)],
  ['fork-lake',poses.lake], ['fork-return',poses.returning],
  ['fork-setting',room('02',[4.23,-3.28],-.1,-.4)],
  ['fork-wide',room('02',[1.04,-5.17],.26,.04)],
  ['fork-vault',room('02',[2.45,-4.74],.39,.48)],
  ['fork-south',room('02',[3.37,.17],Math.PI,.12)],
  ['fork-crown',room('21',[8.1,.5],-1.76,.74)],
  ['fork-stair',room('02',[.62,-4.83],.66,.14)],
  ['fork-hall',room('02',[1.52,-5.16],.39,.22)],
  ['fork-lantern',room('crossing',[4.75,-2.22],-.96,.67)],
  ['fork-high',room('02',[4.38,-4.7],-.08,.52)],
  ['fork-loft',room('02',[3.05,.34],2.65,.67)],
  ['fork-crossing',room('crossing',[.3,-2.2],1.98,.12)],
  ['fork-back-dusk',forkBack,'dusk'], ['fork-rain',forkArch,'rain'], ['fork-night',forkArch,'night'],
];

// The lower strip contains only boards. The upper patch contains leaves
// against bark, away from the live panes. Read before the canvas is cleared.
async function checkForkWind(page,check) {
  await stand(page,room('01',[4,-5.93],0,.04));
  const sample=()=>page.evaluate(async()=>{
    const s=window.__space, gl=s.renderer.getContext();
    const snapshot=await new Promise(resolve=>{
      const render=s.render;
      s.render=function(...args) {
        s.render=render;
        resolve(args[0]);
        return render.apply(s,args);
      };
    });
    function read(x,y,w,h) {
      const data=new Uint8Array(w*h*4);
      gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    function draw(seconds,study) {
      s.render(snapshot,snapshot.world.epoch+seconds*1000,study);
      return {floor:read(100,15,800,54),leaves:read(268,465,164,103)};
    }
    // Count pixels with a visible change in the green channel.
    const changed=(a,b)=>{
      let count=0;
      for(let i=1;i<a.length;i+=4) if(Math.abs(a[i]-b[i])>5) count++;
      return count;
    };
    const a=draw(111,'day'), b=draw(117,'day'), repeat=draw(111,'day');
    const night=draw(111,'night'), later=draw(117,'night');
    return {floor:changed(a.floor,b.floor),leaves:changed(a.leaves,b.leaves),
      repeat:changed(a.floor,repeat.floor)+changed(a.leaves,repeat.leaves),
      nightFloor:changed(night.floor,later.floor),nightLeaves:changed(night.leaves,later.leaves)};
  });
  const moving=await sample();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>!window.__space.motion);
  const still=await sample();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>window.__space.motion);
  check('Wind moves leaves and daylight together at the Great Fork',moving.floor>500&&moving.leaves>100&&
    moving.nightFloor===0&&moving.nightLeaves>50&&moving.repeat===0&&Object.values(still).every(n=>n===0),{moving,still});
}

async function reviewFork(page,dir,check,views=forkViews) {
  const shots=[];
  for(const [name,pose,study='day'] of views) {
    await page.locator('[data-light="'+study+'"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true') b.click();});
    await stand(page,pose);
    const data=await page.evaluate(async()=>{
      const s=window.__space, inside=s.oakInside;
      const {validOakPose}=await import('/shared/oak-rooms.js');
      const rooms=new Set(['01','02'].filter(id=>inside.visible(id)));
      inside.scene.traverseVisible(o=>{if(o.userData.room) rooms.add(o.userData.room);});
      const sprays=inside.scene.children.find(o=>o.name==='leaves'&&o.material.map===s.art.cards);
      return {pose:s.state,valid:validOakPose(s.state),tier:s.tier,lit:inside.lit,
        paintedLeaves:sprays?.geometry.attributes.position.count/4||0,description:s.oakDescription,
        live:s.liveViews,rooms:[...rooms],hall:inside.visible('02')};
    });
    shots.push({name,study,viewport:page.viewportSize(),...data});
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:94});
  }
  check('Great Fork review at walking height, '+shots[0].tier,shots.every((d,i)=>d.valid&&d.lit&&d.hall&&d.paintedLeaves>0&&
    (d.name!=='fork-hall'||d.live.includes('oak-canopy'))&&
    (d.name!=='fork-bare-arrival'||!/table/.test(d.description))&&
    (!(/arrival|^fork-(rise|sweep|walk)$/.test(d.name))||['oak-lake','oak-canopy'].every(id=>d.live.includes(id)))&&
    d.pose.surface===views[i][1].surface&&d.live.length<=(d.tier==='full'?3:2)),shots);
}

async function reviewHide(page,dir,check,suffix='') {
  const shots=[];
  for(const [name,position,yaw,pitch,study='day'] of [
    ['room',[17.5,-4.12],2.67,-.25],
    ['desk',[18.37,-4.35],Math.PI/2,-.76],
    ['sill',[18,-6],Math.PI,-.29],
    ['night',[17.5,-4.12],2.67,-.25,'night']
  ]) {
    await page.locator('[data-light="'+study+'"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true') b.click();});
    await stand(page,room('08',position,yaw,pitch));
    const detail=await page.evaluate(async()=>{
      const s=window.__space, {validOakPose}=await import('/shared/oak-rooms.js');
      const meshes=s.oakInside.scene.children.filter(o=>o.userData.room==='08'&&o.visible);
      return {pose:s.state,valid:validOakPose(s.state),live:s.liveViews,tier:s.tier,lit:s.oakInside.lit,
        meshes:meshes.length,triangles:meshes.reduce((n,m)=>n+m.geometry.index.count/3,0)};
    });
    const file='hide-'+name+suffix;
    shots.push({file,study,viewport:page.viewportSize(),...detail});
    await page.screenshot({path:dir+'/'+file+'.jpg',quality:94});
  }
  check('Nest Hide room, desk and sill on '+shots[0].tier,shots.every(d=>d.valid&&d.lit&&d.pose.surface==='08'&&
    d.meshes>0&&(d.file.startsWith('hide-desk')||d.live.includes('oak-nest'))),shots);
}

async function reviewGardenStair(page,dir,check,suffix) {
  const garden=yard([-.5,12.8],2.52,.27);
  const hood=yard(oakPoint(18),2.78,.41,'stair');
  const shots=[];
  for(const [name,pose,study='day'] of [
    ['garden-stair',garden], ['garden-dusk',garden,'dusk'],
    ['garden-hood',hood], ['garden-lamp',hood,'night'],
    ['garden-ascent',yard(oakPoint(5),-1.29,.12,'stair')],
    ['garden-descent',poses.landing], ['garden-foot',poses.approach],
    ['garden-under',yard([1.3,9.7],2.54,.43)],
    ['garden-roots',yard([1.6,5.7],1.97,-.32)],
    ['garden-path',poses.arrival,'dusk']
  ]) {
    await page.locator('[data-light="'+study+'"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true') b.click();});
    await stand(page,pose);
    const detail=await page.evaluate(async()=>{
      const s=window.__space, r=s.renderer, gl=r.getContext();
      const {oakValid}=await import('/shared/treehouse.js');
      const draw=()=>r.render(s.scene,s.camera);
      draw();gl.finish();
      const start=performance.now();
      for(let i=0;i<12;i++) draw();
      gl.finish();
      return {pose:s.state,tier:s.tier,valid:oakValid(s.space,s.state),enabled:s.treehouse,
        ms:(performance.now()-start)/12,calls:r.info.render.calls,triangles:r.info.render.triangles};
    });
    const file=name+suffix;
    shots.push({file,study,viewport:page.viewportSize(),...detail});
    await frame(page);
    await page.screenshot({path:dir+'/'+file+'.jpg',quality:94});
  }
  check('Garden stair on '+shots[0].tier,shots.every(d=>d.enabled&&d.valid&&d.pose.place==='yard'),shots);
}

const heartReview=[
    ['entry',room('01',[4,-8.5],-.59,-.1)],
    ['approach',room('02',[2,-4.1],-.85,-.08)],
    ['well',room('29',[.16,-1.27],0,-1.2)],
    ['rail',room('29',[.05,-2.08],-1.04,-.55)],
    ['repair',room('30:1',spiralPoint(33),1.52,-.54)],
    ['lower',room('30:2',spiralPoint(50),-.11,-.51),'night'],
    ['up',room('30:2',spiralPoint(61),-2.88,1.12)],
    ['last',room('30:2',spiralPoint(71),-2.94,-.27)],
    ['door',room('31',[0,-2.63],Math.PI,-.20)],
    ['cut',room('31',[0,-3.75],Math.PI,-.26)],
    ['return',room('31',[-.84,-4.04],.52,-.12)],
    ['hollow',room('20',[10.5,10.35],0,-.21)]
];
const west=room('24',[5.8,9],-Math.PI/2,-.12);
const bridgeReview=[
  ['west',west],['start',room('25',[7.75,9],-Math.PI/2,-.12)],
  ['middle',room('24',[-1,9],-Math.PI/2,.04)],
  ['rope',room('24',[-5,8.65],-1.96,-.66)],
  ['gate',room('24',[-7.25,9],-Math.PI/2,.07)],
  ['orchard',room('23',[-13.43,9],-Math.PI/2,.02)],
  ['sky',room('23',[-11.53,9],-Math.PI/2,1.05)],
  ['east',room('23',[-10.36,9],Math.PI/2,-.09)],
  ['lantern',room('24',[-1,9],Math.atan2(-16,-14.5),Math.atan2(6.63-11.76,Math.hypot(16,14.5)))],
  ['below',room('16',[-17,-5.5],Math.atan2(16,14.5),.205)],
  ['hall',room('crossing',[.6,-1.79],.45,-.89)],
  ['crown',room('28',[-11.6,-5.5],Math.PI,-.36)],
  ['rain',west,'rain'],['dusk',west,'dusk']
];

const bench=room('28',[-11.7,-2],Math.PI*1.5,-.27);
const crownReview=[
  ['rise',room('H',[-10,-.45],-.97,.04)],
  ['turn',room('28',[-10,.78],-2.12,-.15)],
  ['bench',bench],['seat',room('28',[-12.77,-2.66],-1.11,-.57)],
  ['fork',room('28',[-12.5,-2],-Math.PI/2,.45)],
  ['rest',room('28',[-13.4,-1.7],2.4,-.14)],
  ['cottage',room('28',[-7.43,-2],1.38,-.71)],
  ['lake',room('28',[-11.6,-5.5],Math.PI,-.36)],
  ['rail',room('28',[-13.62,-4.9],-2.44,-.36)],
  ['return',room('28',[-10,1.31],Math.PI,-.78)],
  ['bridge',west],['dusk',bench,'dusk'],['rain',bench,'rain']
];

function onReviewRoute(prefix,name,pose,rooms) {
  if(prefix==='crown') return pose.surface==='24'||['26','27','28'].every(id=>rooms.includes(id))&&!rooms.includes('02');
  if(prefix==='bridge') return pose.surface!=='24'||['16','23','25'].every(id=>rooms.includes(id));
  return (name!=='entry'||rooms.some(id=>id==='29'||id==='30'))&&(name!=='approach'||rooms.includes('30'))&&
    rooms.includes('31')===['31','30:2'].includes(pose.surface);
}

async function reviewRooms(page,dir,check,suffix,prefix) {
  const views={heart:heartReview,bridge:bridgeReview,crown:crownReview};
  for(const [name,pose,study='day'] of views[prefix]) {
    await page.locator('[data-light="'+study+'"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true') b.click();});
    await stand(page,pose);
    const detail=await page.evaluate(async()=>{
      const s=window.__space, inside=s.oakInside, r=s.renderer;
      const {validOakPose}=await import('/shared/oak-rooms.js');
      const rooms=new Set(['01','02'].filter(id=>inside.visible(id)));
      inside.scene.traverseVisible(o=>{if(o.userData.room) rooms.add(o.userData.room);});
      r.render(inside.scene,s.camera);
      return {pose:s.state,tier:s.tier,valid:validOakPose(s.state),lit:inside.lit,rooms:[...rooms],
        live:s.liveViews,calls:r.info.render.calls,triangles:r.info.render.triangles};
    });
    const file=prefix+'-'+name+suffix;
    await frame(page);
    await page.screenshot({path:dir+'/'+file+'.jpg',quality:94});
    const route=onReviewRoute(prefix,name,pose,detail.rooms);
    check(file,detail.valid&&detail.pose.surface===pose.surface&&detail.lit&&route&&
      detail.live.length<=(detail.tier==='full'?3:2),{file,study,viewport:page.viewportSize(),...detail});
  }
}

async function delayedPrints(open, check) {
  const page = await open('tier=plain');
  const gate = Promise.withResolvers();
  await page.route('**/old-oak-trees-v1/plates.webp*', async route => {
    await gate.promise;
    await route.continue();
  });
  try {
    await stand(page, room('04',[-2.75,-7.6],Math.PI,-.04));
    const entered = await page.evaluate(() => {
      const s = window.__space;
      return !!s.oakInside && !s.oakTreeArt && !s.oakDescription.includes('English oak');
    });
    gate.resolve();
    await page.evaluate(() => window.__space.oakPrintRequest);
    await frame(page);
    const description = await page.evaluate(() => window.__space.oakDescription);
    check('Late artwork arrives in the current room without blocking entry',
      entered && /English oak.*south wall.*Enter/.test(description), description);
  } finally {
    gate.resolve();
    await page.close();
  }
}

// Read one print through the actual page controls. Geometry tests cover
// the placement, orientation and visibility of every tile.
async function readOakPrint(page, check, touch) {
  const dialog = page.locator('#tree-dialog');
  await dialog.evaluate(d => d.style.visibility = '');
  await stand(page, room('04',[-2.75,-7.6],Math.PI,-.04));
  await page.evaluate(() => window.__space.oakPrintRequest);
  await frame(page);
  const {width, height} = page.viewportSize();
  if (touch) await page.touchscreen.tap(width/2, height/2);
  else await page.keyboard.press('Enter');
  await dialog.waitFor({state:'visible'});
  const text = await dialog.innerText();
  await page.keyboard.press('Escape');
  const still = await page.evaluate(() => {
    const s = window.__space;
    return s.state.surface === '04' && !s.route && !document.querySelector('dialog[open]');
  });
  check('Read the oak print by ' + (touch ? 'touch' : 'keyboard'),
    still && ['Quercus robur','Europe to Iran','Least Concern','2026'].every(line => text.includes(line)), text);
}

export async function checkOak(browser, base, dir, check, {forkOnly=false,hideOnly=false,gardenOnly=false,heartOnly=false,bridgeOnly=false,crownOnly=false}={}) {
  await mkdir(dir,{recursive:true});
  const errors=[];
  async function open(query, phone=false) {
    const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1000,height:600},
      hasTouch:phone,reducedMotion:phone?'reduce':'no-preference'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errors.push(m.text());});
    await page.route('https://fonts.googleapis.com/**',r=>r.abort());
    await page.goto(base+'/?check&'+query);
    await page.waitForFunction(()=>window.__space?.shown && window.__space.lastStep!==null);
    await page.locator('.chrome, .welcome, #toast, dialog').evaluateAll(nodes=>nodes.forEach(n=>n.style.visibility='hidden'));
    return page;
  }
  if(heartOnly||bridgeOnly||crownOnly) {
    const prefix=crownOnly?'crown':bridgeOnly?'bridge':'heart';
    for(const [query,suffix] of [['tier=full',''],['tier=light','-phone'],['tier=plain&bare=1','-plain']]) {
      const page=await open(query,suffix==='-phone');
      await reviewRooms(page,dir,check,suffix,prefix);
      if(crownOnly && suffix==='-phone') await phoneCrown(page,check);
      await page.close();
    }
    check('No '+(heartOnly?'Heartwood':prefix)+' page errors',errors.length===0,errors);
    return;
  }
  if(gardenOnly) {
    for(const [tier,suffix] of [['full',''],['light','-phone'],['plain','-plain']]) {
      const page=await open('tier='+tier,suffix==='-phone');
      await reviewGardenStair(page,dir,check,suffix);
      await page.close();
    }
    check('No garden stair page errors',errors.length===0,errors);
    return;
  }
  if(hideOnly) {
    for(const [query,suffix] of [['tier=full',''],['tier=light','-phone'],['tier=plain&bare=1','-bare']]) {
      const page=await open(query,suffix==='-phone');
      await reviewHide(page,dir,check,suffix);
      if(!suffix) {
        await page.locator('[data-light="day"]').evaluate(b=>b.click());
        await lowerViews(page,dir,check);
      }
      await page.close();
    }
    check('No Nest Hide page errors',errors.length===0,errors);
    return;
  }
  await delayedPrints(open,check);
  if(forkOnly) {
    const page=await open('tier=full');
    await reviewFork(page,dir,check);
    await checkForkWind(page,check);
    await readOakPrint(page,check,false);
    await page.close();
    const phone=await open('tier=light',true);
    await readOakPrint(phone,check,true);
    await phoneFork(phone,check);
    await phone.close();
    check('No Great Fork page errors',errors.length===0,errors);
    return;
  }
  const speed=async (page,pose=yard([10,12],0,0))=>{
    await page.locator('[data-light="day"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true') b.click();});
    await stand(page,pose);
    return page.evaluate(()=>{
      const s=window.__space,r=s.renderer,g=r.getContext();
      const draw=()=>r.render(s.scene,s.camera);
      draw();g.finish();const t=performance.now();
      for(let i=0;i<12;i++)draw();
      g.finish();
      return {ms:(performance.now()-t)/12,calls:r.info.render.calls};
    });
  };
  const off=await open('tier=full&oak=0'), before=await speed(off);
  const yardOff={arrival:await speed(off,poses.arrival),garden:await speed(off,poses.garden)};
  const absent=await off.evaluate(()=>!window.__space.treehouse&&!window.__space.yard.parts.treehouse);
  await off.close();
  const painting=await browser.newPage();
  await painting.route('https://fonts.googleapis.com/**',r=>r.abort());
  await painting.goto(base+'/?oak=1&space=0');
  const flat=await painting.evaluate(()=>({hidden:document.querySelector('#space').hidden,
    requested:performance.getEntriesByType('resource').some(r=>/three-|oak-|treehouse|\/space\//.test(r.name))}));
  await painting.close();
  const page=await open('tier=full'), after=await speed(page);
  const yardOn={arrival:await speed(page,poses.arrival),garden:await speed(page,poses.garden)};
  check('Culled Old Oak adds no yard draw calls',before.calls===after.calls,{before,after,yardOff,yardOn});
  for (const [name,pose] of Object.entries(poses)) {
    await page.locator('[data-light="day"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true')b.click();});
    // Separate the initial shell from the deferred geometry in the first room frame.
    if(name==='rise') await page.evaluate(async()=>{
      const s=window.__space;
      await s.loadOak();
      const model=s.oakInside, update=model.update;
      model.update=state=>{
        const start=performance.now();
        update(state);
        s.firstUpdateMs=performance.now()-start;
        model.update=update;
      };
    });
    await stand(page,pose);
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:86});
    if(name==='lake'){
      const detail=await page.evaluate(()=>{
        const s=window.__space;
        let meshes=0;s.oakInside.scene.traverse(o=>{if(o.isMesh) meshes++;});
        const bytes=performance.getEntriesByType('resource').filter(r=>/oak-|great-fork|treehouse|wood\.webp/.test(r.name)).reduce((n,r)=>n+r.encodedBodySize,0);
        return {enabled:s.treehouse,description:s.oakDescription,meshes:s.oakFirstMeshes,afterEntry:meshes,firstUpdateMs:s.firstUpdateMs,bytes,buildMs:s.oakBuildMs,live:s.liveViews,lit:s.oakInside.lit,kind:s.captureKind};
      });
      check('A lit Great Fork frames the live yard',detail.enabled&&detail.live.includes('oak-lake')&&detail.description.includes('lake')&&detail.kind==='treehouse'&&detail.lit&&detail.buildMs<100&&detail.live.length<=3,detail);
    }
  }
  check('Opting out removes both oak geometry and movement',absent,{absent});
  check('The painting loads without 3D or oak modules',flat.hidden&&!flat.requested,flat);
  await lowerViews(page,dir,check);
  await page.locator('[data-light="day"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true')b.click();});
  await canopyViews(page,dir,check);
  await flightWalks(page,dir,check);
  await page.locator('[data-light="day"]').evaluate(b=>b.click());
  await heartwoodViews(page,dir,check);
  await completeWalk(page,check);
  await cabinAfterOak(page,check);
  for(const name of ['arrival','garden','table']){
    await page.locator('[data-light="dusk"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true')b.click();});
    await stand(page,poses[name]); await page.screenshot({path:dir+'/'+name+'-dusk.jpg',quality:86});
  }
  await stand(page,room('28',[-10,1.2],Math.PI,-.6));
  await page.screenshot({path:dir+'/crown-return-dusk.jpg',quality:86});
  for(const phone of [false,true]){
    const visitor=phone?await open('oak=1&tier=light',true):page;
    const walk=await roundTrip(visitor,phone);
    check((phone?'Phone taps':'Forward key')+' from garden to table and back',walk.includes('02')&&walk.at(-1)==='yard',walk);
    if (phone) await phoneSpiral(visitor,check);
    await stand(visitor,poses.rise);
    await visitor.evaluate(()=>window.__space.flushPlace());await visitor.reload();
    await visitor.waitForFunction(()=>window.__space?.shown);
    const saved=await visitor.evaluate(()=>window.__space.state);
    check('Restore the Entrance Hall on '+(phone?'phone':'desktop'),saved.surface==='01',saved);
    if (phone) {
      await visitor.evaluate(()=>{window.__space.oakInside.update=()=>{throw Error('Deferred room fixture');};});
      await frame(visitor);
      const safe=await visitor.evaluate(()=>{const s=window.__space;return {state:s.state,failed:s.oakFailed,kind:s.captureKind};});
      check('A failed deferred build returns to the landing',safe.failed&&safe.state.surface==='landing'&&safe.kind==='oakStair',safe);
    }
    await visitor.close();
  }
  for(const flag of ['interior=0','oakFail=exterior','oakFail=rooms','oakFail=windows']){
    const p=await open('oak=1&tier=plain&'+flag);
    if(flag.endsWith('rooms')) {await stand(p,poses.landing);await p.evaluate(()=>window.__space.loadOak());}
    if(flag.endsWith('windows')) await stand(p,poses.lake);
    const d=await p.evaluate(()=>{const s=window.__space;return {tree:s.treehouse,failed:!!s.oakFailed,kind:s.captureKind,live:s.liveViews};});
    check('Old Oak fallback '+flag,flag.endsWith('rooms')?d.failed&&d.kind==='oakStair':flag.endsWith('windows')?d.kind==='treehouse'&&!d.live.length:!d.tree&&d.kind==='yard',d);
    await p.close();
  }
  await degradedOak(open,check);
  check('No Old Oak page errors',errors.length===0,errors);
  const hall=await open('tier=full');
  await reviewFork(hall,dir,check);
  await checkForkWind(hall,check);
  await readOakPrint(hall,check,false);
  const mobile=await open('tier=light',true);
  await reviewFork(mobile,dir,check,[
    ['fork-phone-curve',room('02',[4.65,-5.1],.53,.13)],
    ['fork-phone-arrival',room('01',[4,-6.35],0,.06)],
    ['fork-phone-stair',room('02',[1.52,-5.16],.62,.28)],
    ['fork-phone',forkArch],['fork-phone-table',poses.table],['fork-phone-return',poses.returning,'night'],
  ]);
  const bare=await open('tier=plain&bare=1');
  await reviewFork(bare,dir,check,[['fork-bare',forkArch],['fork-bare-arrival',room('01',[4,-5.93],0,.04)]]);
  await bare.close();
  await stand(hall,forkArch);
  await keepOak(hall,check);
  await hall.close();
  check('No Great Fork page errors',errors.length===0,errors);
  await readOakPrint(mobile,check,true);
  await phoneFork(mobile,check);
  check('No curved stair page errors',errors.length===0,errors);
  await mobile.close();
}
if(import.meta.main){
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,args:['--use-gl=angle']});
  const dir=process.env.OAK_VALIDATION_DIR||'docs/oak-validation',results=[];
  try{
    await checkOak(browser,process.env.SKY_PREVIEW_URL||'http://127.0.0.1:4190',dir,(name,pass,detail)=>{
      console.log(pass?'PASS':'FAIL',name,detail);results.push({name,pass,detail});if(!pass)process.exitCode=1;
    },{forkOnly:process.argv.includes('--fork'),hideOnly:process.argv.includes('--hide'),gardenOnly:process.argv.includes('--garden'),
      heartOnly:process.argv.includes('--heart'),bridgeOnly:process.argv.includes('--bridge'),crownOnly:process.argv.includes('--crown')});
  }finally{await browser.close();await writeFile(dir+'/browser-results.json',JSON.stringify({results},null,2)+'\n');}
}
