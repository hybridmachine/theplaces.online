// Standalone or appended to the space suite. All walks use the real movement and passage code.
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
  rise:room('01',[-3,-8.5],0,.08), table:room('02',[-1,-3.8],1.1,.03), gallery:room('02',[2.4,-4.6],.28,.53),
  lake:room('02',[3.6,-4.5],Math.PI,-.23), returning:room('01',[-3,-7.1],Math.PI,-.32)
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
  const path = [{point:[-3,-7.8],z:4.08},{point:[-3,-4.25],z:4.08},{point:[.5,-4.25],z:4.08},{point:[3.5,-4.25],z:4.08}];
  const route = [...flight, {point:oakLanding(.62),landing:true}, {point:OAK_DOOR,door:'treehouse'},
    ...path, ...path.slice(0,-1).reverse(), {point:[-3,-10.5],door:'yard'},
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
  await capture('porch',room('11',[4.5,-13],Math.PI,-.32),'oak-water');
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
  await stand(page,room('21',[3.1,-3.36],0,-1.2));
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
  await stand(page,room('A',[5.35,1],0,.15));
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
    ['hall-crossing',room('crossing',[-3.3,-1.78],.08,-1.14)],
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

export async function checkOak(browser, base, dir, check) {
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
  const speed=async page=>{
    await stand(page, yard([10,12],0,0));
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
  await off.close();
  const page=await open('oak=1&tier=full'), after=await speed(page);
  check('Culled Old Oak adds no yard draw calls',before.calls===after.calls,{before,after});
  for (const [name,pose] of Object.entries(poses)) {
    await page.locator('[data-light="day"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true')b.click();});
    await stand(page,pose);
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:86});
    if(name==='lake'){
      const detail=await page.evaluate(()=>{
        const s=window.__space;
        let meshes=0;s.oakInside.scene.traverse(o=>{if(o.isMesh) meshes++;});
        const bytes=performance.getEntriesByType('resource').filter(r=>/oak-|treehouse|wood\.webp/.test(r.name)).reduce((n,r)=>n+r.encodedBodySize,0);
        return {description:s.oakDescription,meshes:s.oakFirstMeshes,afterEntry:meshes,bytes,buildMs:s.oakBuildMs,live:s.liveViews,lit:s.oakInside.lit,kind:s.captureKind};
      });
      check('A lit Great Fork frames the live yard',detail.live.includes('oak-lake')&&detail.description.includes('lake')&&detail.kind==='treehouse'&&detail.lit,detail);
    }
  }
  await lowerViews(page,dir,check);
  await page.locator('[data-light="day"]').evaluate(b=>{if(b.getAttribute('aria-pressed')!=='true')b.click();});
  await canopyViews(page,dir,check);
  await flightWalks(page,dir,check);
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
  check('No Old Oak page errors',errors.length===0,errors);
}
if(import.meta.main){
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,args:['--use-gl=angle']});
  const dir=process.env.OAK_VALIDATION_DIR||'docs/oak-validation',results=[];
  try{
    await checkOak(browser,process.env.SKY_PREVIEW_URL||'http://127.0.0.1:4190',dir,(name,pass,detail)=>{
      console.log(pass?'PASS':'FAIL',name,detail);results.push({name,pass,detail});if(!pass)process.exitCode=1;
    });
  }finally{await browser.close();await writeFile(dir+'/browser-results.json',JSON.stringify({results},null,2)+'\n');}
}
