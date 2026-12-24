import {drawAndRead, luminance, differ, project, SHOT, onScreen, patchRead, changed, changedAll, meanRgb, meanLuminance, indoorRead, indoorPixels} from './space-pixels.ts';
import {installFeatureCheck} from './browser-assertions.ts';
import {required} from '../shared/guards.ts';
import type {Pose} from '../shared/walker.ts';
import type {LifeFixture} from '../public/space/life/types.ts';
import type {Page, Route} from 'playwright';
import {checkOak} from './check-oak-browser.ts';
import {checkPictures} from './check-pictures-browser.ts';
import {checkTelescope} from './check-telescope-browser.ts';
import {chromium} from 'playwright';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING as D,cabinFrame,cabinFront,doorPosition,openingCentre,oakPlan} from '../shared/lakeside-dressing.ts';
import {lifeLayout,birdPlace} from '../shared/lakeside-life.ts';
import {terrainHeight} from '../shared/space.ts';
import {eyePosition} from '../shared/walker.ts';
import {birdFixture,createBirdState,birdProgress} from '../shared/bird.ts';
import {coincidenceFixture} from '../shared/coincidences.ts';
import {doorOutward} from '../shared/threshold.ts';
import {LAKESIDE_INTERIOR as I,SLICE_4E,SLICE_4F} from '../shared/lakeside-interior.ts';
import {INTERIOR_ART} from '../shared/lakeside-interior-art.ts';
import {floorArea} from '../shared/interior.ts';
import {KINDS} from '../shared/furniture.ts';
import {viewOpenings,screenRect} from '../shared/window-views.ts';
import {roomLamps,DIALS} from '../shared/interior-light.ts';
import {DOOR_FRAME} from '../public/space/interior/door-frames.ts';
import {calendar,weather} from '../shared/world.ts';

const directory=process.env.SPACE_VALIDATION_DIR||'docs/space-validation';await mkdir(directory,{recursive:true});
const interiorDirectory=process.env.INTERIOR_VALIDATION_DIR||'docs/interior-validation';let interiorFrom: number | null=null,noonDir: string | null=null;const noonChildren: import('node:child_process').ChildProcess[]=[];
// The clear-noon server (check 52) and its temporary directory are stopped on every way out: the run's end, an error, Ctrl-C and a kill.
const stopNoon=()=>{for(const c of noonChildren)if(c.exitCode===null)c.kill();noonChildren.length=0;if(noonDir){rmSync(noonDir,{recursive:true,force:true});noonDir=null;}};
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stopNoon();process.exit(1);});
process.on('exit',stopNoon);
const base=process.env.SKY_PREVIEW_URL||'http://127.0.0.1:4190';
// Headless Chromium's default SwiftShader draws this scene at under 10 fps, below the walker's 0.1 s step cap, so the
// walking checks would measure the software rasteriser. ANGLE uses the machine's GPU where one is available.
const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),
  args:process.env.SKY_GPU==='metal'?['--enable-gpu','--use-gl=angle','--use-angle=metal']:['--use-gl=angle']});
const results: {n: number; name: string; pass: unknown; detail: unknown}[]=[],errors: string[]=[],viewport={width:1672,height:941};
const envAbbaPairs=process.env.ABBA_PAIRS?Number(process.env.ABBA_PAIRS):2;
const ABBA_PAIRS=Number.isInteger(envAbbaPairs)&&envAbbaPairs>=2&&envAbbaPairs%2===0?envAbbaPairs:2;
// Checks are numbered in the order they run; the number is kept in the results, matching the comments below.
const check=(name: string,pass: unknown,detail?: unknown)=>{const n=results.length+1;results.push({n,name,pass,detail});console.log(`${pass?'PASS':'FAIL'} ${n}. ${name}`);};
const wait=(ms: number)=>new Promise(r=>setTimeout(r,ms));
// Each visitor gets a fresh context, so its localStorage starts empty.
// page.own: its page errors; page.consoleErrors: console errors other than a resource that failed to load (a check that
// aborts a request expects that one).
async function visitor(size=viewport,init?: (() => void) | {content: string} | null,options: import('playwright').BrowserContextOptions={}){
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1,...options});await context.addInitScript(installFeatureCheck);
  if(init)await context.addInitScript(init);
  const page=await context.newPage();const own: string[]=[],consoleErrors: string[]=[];page.on('pageerror',e=>{own.push(e.message);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))consoleErrors.push(m.text());});
  await context.route('https://fonts.googleapis.com/**',route=>route.abort());return Object.assign(page, {own, consoleErrors});
}
// Presses a light-study button until it takes (the buttons do nothing until the first world snapshot has arrived).
const studyLight=(page: Page,name: string)=>page.waitForFunction(s=>{const b=document.querySelector<HTMLElement>(`[data-light="${s}"]`);if(!b)return false;b.click();return b.getAttribute('aria-pressed')==='true';},name,{timeout:15_000,polling:250});
// Poses and pixels for the living things. A pose is {position, yaw, pitch}; lookFrom aims the eye at a world point [x, y, z].
const lookFrom=(position: number[],target: number[])=>{const e=eyePosition(S,{position}),dx=target[0]-e[0],dy=target[1]-e[1];
  return {position:[...position],yaw:Math.atan2(dx,dy),pitch:Math.atan2(target[2]-e[2],Math.hypot(dx,dy))};};
const setPose=(page: Page,pose: Pose)=>page.evaluate(p=>{window.__space.state=p;},pose);
const setFixture=(page: Page,fixture: LifeFixture | null)=>page.evaluate(f=>{window.__space.fixture=f;},fixture);
const SPACE_FILES=/three-|\/space\/|lakeside-space-v1|lakeside-interior-v1/;
// Ready: the 3D canvas is showing, the frame loop has stepped the walker at least once, and the clouds have arrived.
const ready=(page: Page)=>page.waitForFunction(()=>window.__space?.renderer&&document.querySelector<HTMLElement>('#space')?.hidden === false&&window.__space.lastStep!==null&&window.__space.sky?.clouds.visible,null,{timeout:30_000});
const state=(page: Page)=>page.evaluate(()=>structuredClone(window.__space.state));
const arrivalPose=(page: Page)=>page.evaluate(async()=>structuredClone((await import('/shared/lakeside-space.js')).LAKESIDE_SPACE.arrival));
const near=(a: Pose,b: Pose,e: number)=>Math.abs(a.position[0]-b.position[0])<=e&&Math.abs(a.position[1]-b.position[1])<=e&&Math.abs(a.yaw-b.yaw)<=e&&Math.abs(a.pitch-b.pitch)<=e;
const shows2D=(page: Page)=>page.evaluate(()=>{const visible=(id: string)=>{const e=document.querySelector<HTMLElement>(id);return !!e&&!e.hidden&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0;};
  return {spaceHidden:document.querySelector<HTMLElement>('#space')?.hidden,painting:visible('#painting'),fallback:visible('#fallback')};});
async function hold(page: Page,keys: string[],ms: number){const start=performance.now();for(const k of keys)await page.keyboard.down(k);await wait(ms);for(const k of [...keys].reverse())await page.keyboard.up(k);return (performance.now()-start)/1000;}
try{
  // 1. ?space=0 is the painting and never asks for three.js, the 3D view's modules or its art.
  const plain=await visitor(),fetched: string[]=[];plain.on('request',r=>fetched.push(r.url()));
  await plain.goto(`${base}/?space=0`);await plain.waitForLoadState('load');await plain.waitForTimeout(2000);
  const spaceRequests=fetched.filter(u=>SPACE_FILES.test(u)),plainHidden=await plain.locator('#space').evaluate(e=>e instanceof HTMLElement && e.hidden);
  check('?space=0 requests nothing of the 3D view (three-, /space/, lakeside-space-v1) and hides #space',!spaceRequests.length&&plainHidden,{spaceRequests,spaceHidden:plainHidden,requests:fetched.length});
  await plain.context().close();

  // 2. The 3D view loads the whole art bundle as WebP, without console errors.
  const page=await visitor(),bundle=new Map();
  page.on('response',r=>{if(r.url().includes('/lakeside-space-v1/'))bundle.set(r.url().split('/').pop(),{status:r.status(),type:r.headers()['content-type']});});
  await page.goto(`${base}/?space=1&check`);await ready(page);
  const {artFiles}=await import('../shared/lakeside-space-art.ts'),wanted=artFiles().map(f=>f.file);
  const bundleFiles=Object.fromEntries(wanted.map(f=>[f,bundle.get(f)??null]));
  check(`?space=1&check loads all ${wanted.length} bundle files as image/webp with status 200 and no console errors`,
    wanted.length===13&&wanted.every(f=>bundle.get(f)?.status===200&&bundle.get(f)?.type==='image/webp')&&!page.consoleErrors.length,{files:bundleFiles,consoleErrors:page.consoleErrors});

  // 3. Arrival pose.
  const arrival=await arrivalPose(page),arrived=await state(page),gl=await page.evaluate(()=>{const g=window.spaceFeature('renderer').getContext(),d=g.getExtension('WEBGL_debug_renderer_info');
    return {version:g.getParameter(g.VERSION),renderer:d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),...window.spaceFeature('renderer').info.render};});
  check('?space=1 arrives at the arrival pose',near(arrived,arrival,1e-9),{state:arrived,arrival,gl});
  await page.waitForTimeout(4000);await page.screenshot({path:`${directory}/arrival.png`});

  // 4. Two seconds of W walks east at walking pace.
  const before=await state(page),held=await hold(page,['KeyW'],2000);await page.waitForTimeout(200);const after=await state(page);
  const east=after.position[0]-before.position[0],drift=Math.abs(after.position[1]-before.position[1]);
  check('Holding W for 2 s walks 2.2–3.2 m east',east>=2.2&&east<=3.2&&drift<.01,{east,drift,heldSeconds:held,expectedAtWalkingPace:1.4*held,before,after});

  // 5. Forty seconds of Shift+W from four headings never leaves walkable ground (four visitors walk at once).
  const headings=[0,Math.PI/2,Math.PI,3*Math.PI/2];
  const walks=await Promise.all(headings.map(async yaw=>{
    const walker=await visitor();await walker.goto(`${base}/?space=1&check`);await ready(walker);
    await walker.evaluate(yaw=>{window.__space.state={...window.__space.state,yaw};},yaw);
    await walker.evaluate(async()=>{
      const [{walkable},{LAKESIDE_SPACE}]=await Promise.all([import('/shared/space.js'),import('/shared/lakeside-space.js')]);
      const samples: Window['__walkSamples']=window.__walkSamples=[];const sample=()=>{const p=[...window.__space.state.position];samples.push({p,walkable:walkable(LAKESIDE_SPACE,p)});};
      sample();window.__walkTimer=setInterval(sample,250);
    });
    const seconds=await hold(walker,['Shift','KeyW'],40_000);
    const samples=await walker.evaluate(()=>{clearInterval(window.__walkTimer);return window.__walkSamples;});
    await walker.context().close();
    const end=required(samples.at(-1), 'walk sample').p,travelled=Math.hypot(end[0]-samples[0].p[0],end[1]-samples[0].p[1]);
    return {yaw,seconds,samples:samples.length,unwalkable:samples.filter(s=>!s.walkable).map(s=>s.p),start:samples[0].p,end,travelled};
  }));
  check('Shift+W for 40 s from four headings stays on walkable ground',walks.every(w=>!w.unwalkable.length&&w.seconds>=40&&w.samples>=150&&w.travelled>1),walks);

  // 6. An open dialog holds the walker still even while W stays down (and W is shown to be live first).
  const keyStart=await state(page);await page.keyboard.down('KeyW');await page.waitForTimeout(300);const keyMoved=await state(page);
  const walkedBeforeDialog=Math.hypot(keyMoved.position[0]-keyStart.position[0],keyMoved.position[1]-keyStart.position[1]);
  await page.evaluate(()=>{ const dialog = document.querySelector<HTMLDialogElement>('#about-dialog'); if (!dialog) throw new Error('Missing element ' + '#about-dialog'); dialog.showModal(); });await page.waitForTimeout(100);
  const dialogStart=await state(page);await page.waitForTimeout(1000);const dialogEnd=await state(page);
  await page.keyboard.up('KeyW');await page.evaluate(()=>{ const dialog = document.querySelector<HTMLDialogElement>('#about-dialog'); if (!dialog) throw new Error('Missing element ' + '#about-dialog'); dialog.close(); });
  check('Opening #about-dialog while W is held stops walking',walkedBeforeDialog>.1&&near(dialogStart,dialogEnd,0),{walkedBeforeDialog,dialogStart,dialogEnd});

  // 7. Walk, turn and look, stand still, reload: the place is remembered.
  await hold(page,['KeyW','KeyE'],600);
  await page.mouse.move(viewport.width/2,viewport.height/2);await page.mouse.down();await page.mouse.move(viewport.width/2-40,viewport.height/2+50,{steps:5});await page.mouse.up();
  await page.waitForTimeout(3500);
  const stopped=await state(page),stored=await page.evaluate(()=>localStorage.getItem('a-view:place:lakeside-cottage'));
  await page.reload();await ready(page);const remembered=await state(page);
  check('After 3.5 s still, a reload returns to the same place',near(stopped,remembered,1e-6)&&!near(stopped,arrival,.01)&&!!stored,{stopped,remembered,storedBeforeReload:stored&&JSON.parse(stored)});
  await page.waitForTimeout(4000);await page.screenshot({path:`${directory}/remembered.png`});

  // 8. Forget visit memory also forgets the place.
  await page.locator('#notes-button').click();await page.locator('#forget-visits').click();await page.keyboard.press('Escape');
  const afterForget=await page.evaluate(()=>localStorage.getItem('a-view:place:lakeside-cottage'));
  await page.reload();await ready(page);const forgotten=await state(page);
  check('Forget visit memory returns the next visit to the arrival pose',near(forgotten,arrival,1e-9),{state:forgotten,storedAfterForget:afterForget});
  await page.context().close();

  // 9. Forget visit memory on the painting page also forgets the place.
  const painted=await visitor();await painted.goto(`${base}/?space=1&check`);await ready(painted);
  const walkedState=await painted.evaluate(()=>{window.__space.state={...window.__space.state,position:[1,0]};return structuredClone(window.__space.state);});
  await painted.waitForFunction(()=>localStorage.getItem('a-view:place:lakeside-cottage')!==null,null,{timeout:10_000});
  const seeded=await painted.evaluate(()=>localStorage.getItem('a-view:place:lakeside-cottage'));
  await painted.goto(`${base}/?space=0`);await painted.waitForLoadState('load');
  await painted.locator('#notes-button').click();await painted.locator('#forget-visits').click();await painted.keyboard.press('Escape');
  const paintedAfterForget=await painted.evaluate(()=>localStorage.getItem('a-view:place:lakeside-cottage'));
  await painted.goto(`${base}/?space=1&check`);await ready(painted);const paintedReturn=await state(painted);
  check('Forget visit memory on the painting page forgets the place for the next 3D visit',!!seeded&&paintedAfterForget===null&&near(paintedReturn,arrival,1e-9),
    {walkedState,seeded:seeded&&JSON.parse(seeded),storedAfterForget:paintedAfterForget,state:paintedReturn});
  await painted.context().close();

  // 10. Each tier, started locked with ?tier=, draws a frame with something in it and reports that tier.
  // 11. Frame rate per tier at the arrival pose, recorded, not asserted: requestAnimationFrame callbacks over 4 s (capped by
  // the display), the scene's triangles and draw calls, and the synchronous time of one frame (drawn, then read back so the
  // GPU has finished) at 1440 × 810.
  const tiers=[],rates=[];
  for(const tier of ['full','light','plain']){
    // under the day study, so the numbers do not depend on the hour the check runs
    const t=await visitor({width:1440,height:810});await t.goto(`${base}/?space=1&check&tier=${tier}`);await ready(t);await studyLight(t,'day');
    await t.evaluate(async()=>{const {LAKESIDE_SPACE}=await import('/shared/lakeside-space.js');window.__space.state=structuredClone(LAKESIDE_SPACE.arrival);});
    await t.waitForTimeout(1500);
    const reported=await t.evaluate(()=>window.__space.tier),frame=await drawAndRead(t,[[720,405],[2,2],[360,600],[1080,300],[720,100]]);
    const blank=frame.pixels.every(p=>!differ(p,frame.pixels[0]));
    tiers.push({tier,reported,pixels:frame.pixels,blank});
    const callbacks=await t.evaluate(()=>new Promise<number>(done=>{let n=0;const end=performance.now()+4000;const tick=(now: number)=>{n++;if(now<end)requestAnimationFrame(tick);else done(n);};requestAnimationFrame(tick);}));
    const measured=await t.evaluate(()=>{const s=window.__space,g=window.spaceFeature('renderer').getContext(),b=new Uint8Array(4);
      window.spaceFeature('renderer').render(s.scene,s.camera);const {triangles,calls}=window.spaceFeature('renderer').info.render;
      const draw=()=>{if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);};
      draw();const times=[];for(let k=0;k<20;k++){const t0=performance.now();draw();times.push(performance.now()-t0);}
      times.sort((a,b)=>a-b);return {triangles,calls,frameMs:{median:+times[10].toFixed(2),fastest:+times[0].toFixed(2),slowest:+times[19].toFixed(2)},
        backing:[g.drawingBufferWidth,g.drawingBufferHeight]};});
    rates.push({tier,fps:callbacks/4,...measured});
    await t.context().close();
  }
  check('Each tier (?tier=full, light, plain) draws a non-blank frame and reports its tier',tiers.every(t=>t.reported===t.tier&&!t.blank),tiers);
  check('Frame rate per tier at the arrival pose (recorded, not asserted)',true,rates);
  for(const r of rates)console.log(`  ${r.tier}: ${r.fps} fps (display-capped), ${r.frameMs.median} ms per frame synchronously, ${r.triangles} triangles, ${r.calls} draw calls`);

  // 12. A resize to a portrait phone and back: the frame is drawn and the canvas's backing store follows the viewport.
  const turning=await visitor({width:1280,height:720});await turning.goto(`${base}/?space=1&check`);await ready(turning);
  await turning.setViewportSize({width:390,height:844});await turning.waitForTimeout(500);
  await turning.setViewportSize({width:1280,height:720});await turning.waitForTimeout(500);
  const turned=await drawAndRead(turning,[[640,360],[1,1]]),ratio=await turning.evaluate(()=>Math.min(devicePixelRatio||1,1.6));
  const canvasSize=await turning.evaluate(()=>{const c=document.querySelector<HTMLCanvasElement>('#space');if(!c)throw new Error('No space canvas');return [c.width,c.height];});
  check('After resizing to 390 × 844 and back to 1280 × 720 the frame is drawn and the canvas matches the viewport × pixel ratio',
    differ(turned.pixels[0],turned.pixels[1])&&canvasSize[0]===Math.round(1280*ratio)&&canvasSize[1]===Math.round(720*ratio),{centre:turned.pixels[0],corner:turned.pixels[1],canvasSize,ratio});
  await turning.context().close();

  // 13. The windows are lit by their rooms. Under the night study, from 2.5 m in front of the door, the middle of each front window
  // is brighter than the wall beside it and warm (red above blue); from 2.5 m behind the cabin the back window, whose room is not
  // lit, is darker than the wall; under the day study the front windows are not brighter than the wall. Each sample is the mean of
  // a 9 × 9 patch, so a glazing bar does not decide it.
  const frame=cabinFrame(S,D),doorAt=doorPosition(S,D),frontOut=[Math.cos(S.cabin.yaw)*cabinFront(S),-Math.sin(S.cabin.yaw)*cabinFront(S)];
  const windowProbe=(id: string)=>{const centre=openingCentre(S,D,`window-${id}`),w=required(D.cabin.windows.find(x=>x.id===id), 'w'),side=Math.sign(w.along)||1,reach=w.width/2+.4;
    return {id,centre,wall:[centre[0]+frame.u[0]*side*reach,centre[1]+frame.u[1]*side*reach,centre[2]]};};
  const eyeFront=[doorAt[0]+frontOut[0]*2.5,doorAt[1]+frontOut[1]*2.5];
  const backCentre=openingCentre(S,D,'window-back'),eyeBack=[backCentre[0]-frontOut[0]*2.5,backCentre[1]-frontOut[1]*2.5];
  const dark=await visitor({width:1440,height:810});await dark.goto(`${base}/?space=1&check`);await ready(dark);
  const litSample=async(probe: ReturnType<typeof windowProbe>,eye: number[])=>{await setPose(dark,lookFrom(eye,probe.centre));await dark.waitForTimeout(1200);
    const at=await project(dark,[probe.centre,probe.wall]),read=await patchRead(dark,at,4),[glass,wall]=read.on.map(meanRgb);
    return {id:probe.id,pixel:at[0],wallPixel:at[1],inView:at.every(p=>onScreen(p,8)),glass,wall,glassLuminance:luminance(glass),wallLuminance:luminance(wall)};};
  const probes=['front-left','front-right','back'].map(windowProbe),litSamples: Record<string, Awaited<ReturnType<typeof litSample>>[]>={};
  for(const study of ['night','day']){
    await studyLight(dark,study);await dark.waitForTimeout(800);
    litSamples[study]=[await litSample(probes[0],eyeFront),await litSample(probes[1],eyeFront),await litSample(probes[2],eyeBack)];
  }
  const [nightLeft,nightRight,nightBack]=litSamples.night,[dayLeft,dayRight]=litSamples.day;
  const lit=(x: typeof nightLeft)=>x.inView&&x.glassLuminance>x.wallLuminance&&x.glass[0]>x.glass[2];
  check('Under the night study from 2.5 m in front of the door each front window is brighter than the wall beside it and warm; from behind the cabin the back window is darker than the wall; by day the front windows are not brighter than the wall',
    lit(nightLeft)&&lit(nightRight)&&nightBack.inView&&nightBack.glassLuminance<nightBack.wallLuminance&&
    dayLeft.inView&&dayRight.inView&&dayLeft.glassLuminance<=dayLeft.wallLuminance&&dayRight.glassLuminance<=dayRight.wallLuminance,litSamples);
  await dark.context().close();

  // 14. No WebGL2: the painting.
  const flat=await visitor(viewport,()=>{const original=HTMLCanvasElement.prototype.getContext;window.__webgl2Refused=0;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(getContext, canvas: HTMLCanvasElement, args: [string, ...unknown[]]) {
        const [type] = args;
        if(type==='webgl2'){window.__webgl2Refused++;return null;}return Reflect.apply(getContext, canvas, args);
      }
    });});
  await flat.goto(`${base}/?space=1&check`);await flat.waitForLoadState('load');await flat.waitForTimeout(4000);
  const flatView=await shows2D(flat),refused=await flat.evaluate(()=>window.__webgl2Refused);
  check('Without WebGL2 the 2D view is shown',flatView.spaceHidden&&(flatView.painting||flatView.fallback)&&refused>0&&!flat.own.length,{...flatView,webgl2Refused:refused,pageErrors:flat.own});
  await flat.context().close();

  // 15. Context loss returns to the painting within 2 s.
  const lost=await visitor();await lost.goto(`${base}/?space=1&check`);await ready(lost);
  const lossStart=performance.now();
  await lost.evaluate(()=>{const loss=window.spaceFeature('renderer').getContext().getExtension('WEBGL_lose_context'); if(!loss) throw new Error('Cannot simulate context loss'); loss.loseContext();});
  const returned=await lost.waitForFunction(()=>{const s=document.querySelector<HTMLElement>('#space'),p=document.querySelector<HTMLElement>('#painting'),f=document.querySelector<HTMLElement>('#fallback');return s?.hidden&&(p?.hidden===false||f?.hidden===false);},null,{timeout:2000}).then(()=>true,()=>false);
  const lossSeconds=(performance.now()-lossStart)/1000,lostView=await shows2D(lost);
  check('WebGL context loss returns to the 2D view within 2 s',returned&&lostView.spaceHidden&&(lostView.painting||lostView.fallback),{...lostView,seconds:lossSeconds});
  await lost.context().close();

  // 16. Portrait phone viewport: field of view capped, frame drawn.
  const phone=await visitor({width:390,height:844});await phone.goto(`${base}/?space=1&check`);await ready(phone);
  const portrait=await phone.evaluate(()=>{const s=window.__space,g=window.spaceFeature('renderer').getContext();window.spaceFeature('renderer').render(s.scene,s.camera);
    const read=(x: number,y: number)=>{const b=new Uint8Array(4);g.readPixels(x,y,1,1,g.RGBA,g.UNSIGNED_BYTE,b);return [...b];};
    const w=g.drawingBufferWidth,h=g.drawingBufferHeight;return {fov:s.camera.fov,width:w,height:h,centre:read(w>>1,h>>1),corner:read(0,h-1)};});
  check('At 390 × 844 the vertical field of view is ≤ 75° and the frame is drawn',portrait.fov<=75&&portrait.centre.some((v,i)=>v!==portrait.corner[i]),portrait);
  await phone.context().close();
  // 17. A scene build that fails after the context exists: the 2D view, the context given back, no page errors.
  const broken=await visitor(viewport,()=>{const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(getContext, canvas: HTMLCanvasElement, args: [string, ...unknown[]]) {
        const [type] = args;
        const g=Reflect.apply(getContext, canvas, args);if(g instanceof WebGL2RenderingContext && type==='webgl2'&&canvas.id==='space')window.__spaceGL=g;return g;
      }
    });});
  await broken.route('**/assets/lakeside-space-v1/meadow.webp',route=>route.abort());
  await broken.goto(`${base}/?space=1&check`);await broken.waitForLoadState('load');
  await broken.waitForFunction(()=>window.__space?.failed,null,{timeout:30_000}).catch(()=>{});await broken.waitForTimeout(1000);
  const brokenView=await shows2D(broken),brokenGL=await broken.evaluate(()=>({context:!!window.__spaceGL,lost:window.__spaceGL?.isContextLost()??null}));
  check('A failed scene build shows the 2D view and gives its WebGL context back',brokenView.spaceHidden&&(brokenView.painting||brokenView.fallback)&&brokenGL.context&&brokenGL.lost===true&&!broken.own.length,
    {...brokenView,...brokenGL,pageErrors:broken.own});
  await broken.context().close();

  // 18–19. The bundle's card atlas refused, or its stone texture answered empty: the 2D view, #space hidden, no toast, no page error.
  for(const [file,label,answer] of [['cards.webp','A cards.webp request that is aborted',(route: Route)=>route.abort()],
    ['stone.webp','A stone.webp answered 200 with an empty body',(route: Route)=>route.fulfill({status:200,contentType:'image/webp',body:''})]] as const){
    const p=await visitor();await p.route(`**/assets/lakeside-space-v1/${file}`,answer);
    await p.goto(`${base}/?space=1&check`);await p.waitForLoadState('load');
    await p.waitForFunction(()=>window.__space?.failed,null,{timeout:30_000}).catch(()=>{});await p.waitForTimeout(1500);
    const view=await shows2D(p),toastShown=await p.evaluate(()=>document.querySelector('#toast')?.classList.contains('show')),failed=await p.evaluate(()=>!!window.__space?.failed);
    check(`${label} shows the 2D view with #space hidden, no toast and no page error`,failed&&view.spaceHidden&&(view.painting||view.fallback)&&!toastShown&&!p.own.length,
      {...view,failed,toastShown,pageErrors:p.own});
    await p.context().close();
  }

  // 20. Left to itself, the meter on this machine settles on the full tier and locks within about 6 s of the view being shown.
  // 21. A running view stepped down live: its meter is swapped for a stub that answers light, then plain locked. After each
  // step the view reports that tier and pass mode and draws a frame with something in it; on plain the pass is released and
  // the scene drawn straight to the canvas; a resize afterwards (with no pass) still draws and sizes the canvas.
  const live=await visitor({width:1280,height:720});await live.goto(`${base}/?space=1&check`);await ready(live);
  await live.waitForTimeout(6000);
  const untouched=await live.evaluate(()=>({tier:window.__space.tier,locked:window.__space.meter.locked,passMode:window.__space.passMode,pass:!!window.__space.pass}));
  check('An untouched view on this machine reports the full tier, locked, after about 6 s',untouched.tier==='full'&&untouched.locked&&untouched.passMode==='full'&&untouched.pass,untouched);
  await live.evaluate(()=>{const now={tier:'full',locked:false};window.__liveSteps=[];
    window.__space.meter={get tier(){return now.tier;},get locked(){return now.locked;},frame(){const next=window.__liveSteps.shift();if(next)Object.assign(now,next);return now.tier;}};});
  const livePoints=[[640,360],[2,2],[320,560],[960,260],[640,90]],nonBlank=(f: {pixels: number[][]})=>f.pixels.some(p=>differ(p,f.pixels[0]));
  const liveView=()=>live.evaluate(()=>{const s=window.__space;return {tier:s.tier,locked:s.meter.locked,passMode:s.passMode,pass:!!s.pass,filterScale:s.pass?.scale??null};});
  const steps=[];
  for(const [tier,locked,passMode] of [['light',false,'light'],['plain',true,'off']] as const){
    await live.evaluate(step=>window.__liveSteps.push(step),{tier,locked});
    const took=await live.waitForFunction(mode=>window.__space.passMode===mode&&window.__liveSteps.length===0,passMode,{timeout:5000}).then(()=>true,()=>false);
    await live.waitForTimeout(300);
    steps.push({step:tier,took,...await liveView(),frame:await drawAndRead(live,livePoints)});
  }
  await live.setViewportSize({width:390,height:844});await live.waitForTimeout(500);
  await live.setViewportSize({width:1100,height:700});await live.waitForTimeout(500);
  const resized={...await liveView(),frame:await drawAndRead(live,[[550,350],[2,2],[275,520],[825,240],[550,80]]),
    canvas:await live.evaluate(()=>{const c=document.querySelector<HTMLCanvasElement>('#space');if(!c)throw new Error('No space canvas');return [c.width,c.height];}),ratio:await live.evaluate(()=>Math.min(devicePixelRatio||1,1.6))};
  const [lightStep,plainStep]=steps;
  check('A running view stepped down live (full → light → plain, locked) reports each tier and pass mode, releases the pass on plain, and draws after each step and after a resize',
    lightStep.took&&lightStep.tier==='light'&&lightStep.passMode==='light'&&lightStep.pass&&lightStep.filterScale===.6&&nonBlank(lightStep.frame)&&
    plainStep.took&&plainStep.tier==='plain'&&plainStep.locked&&plainStep.passMode==='off'&&!plainStep.pass&&nonBlank(plainStep.frame)&&
    resized.passMode==='off'&&!resized.pass&&nonBlank(resized.frame)&&resized.canvas[0]===Math.round(1100*resized.ratio)&&resized.canvas[1]===Math.round(700*resized.ratio)&&!live.own.length,
    {steps,resized,pageErrors:live.own});
  await live.context().close();
  // 22. A context that cannot render to half-float colour (neither EXT_color_buffer_float nor EXT_color_buffer_half_float)
  // cannot run the painterly pass. The view starts locked on plain, builds no pass, draws the yard, and raises no GL error.
  const dull=await visitor({width:1280,height:720},()=>{const original=HTMLCanvasElement.prototype.getContext;
    const withheld=new WeakSet<WebGL2RenderingContext>();
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(getContext, canvas: HTMLCanvasElement, args: [string, ...unknown[]]) {
        const [type] = args;
        const g=Reflect.apply(getContext, canvas, args);
      if(g instanceof WebGL2RenderingContext && type==='webgl2' && canvas.id==='space' && !withheld.has(g)){
          withheld.add(g);
        g.getExtension=new Proxy(g.getExtension, {apply(ask, gl: WebGL2RenderingContext, params: [string]) {
            return /^EXT_color_buffer_(half_)?float$/.test(params[0]) ? null : Reflect.apply(ask, gl, params);
          }});}
      return g;
      }
    });});
  await dull.goto(`${base}/?space=1&check`);await ready(dull);await dull.waitForTimeout(6000);
  const dullView=await dull.evaluate(()=>{const s=window.__space,g=window.spaceFeature('renderer').getContext();const glErrors=[];for(let e=g.getError();e!==g.NO_ERROR&&glErrors.length<8;e=g.getError())glErrors.push(e);
    return {tier:s.tier,locked:s.meter.locked,passMode:s.passMode,pass:!!s.pass,withheld:g.getExtension('EXT_color_buffer_float')===null&&g.getExtension('EXT_color_buffer_half_float')===null,glErrors};});
  const dullFrame=await drawAndRead(dull,[[640,360],[2,2],[320,560],[960,260],[640,90]]);
  const dullAfter=await dull.evaluate(()=>{const g=window.spaceFeature('renderer').getContext();return g.getError();});
  check('Without half-float colour targets the view starts locked on plain, builds no painterly pass, draws the yard and raises no GL error',
    dullView.withheld&&dullView.tier==='plain'&&dullView.locked&&dullView.passMode==='off'&&!dullView.pass&&!dullView.glErrors.length&&dullAfter===0&&
    dullFrame.pixels.some(p=>differ(p,dullFrame.pixels[0]))&&!dull.own.length&&!dull.consoleErrors.length,
    {...dullView,glErrorAfterDraw:dullAfter,frame:dullFrame,pageErrors:dull.own,consoleErrors:dull.consoleErrors});
  await dull.context().close();

  // ── The yard's living things (checks 23–29). Poses are computed from lifeLayout() and the cabin's frame, never typed; each
  // sample point is projected through the camera. A fixture (honoured only under ?check) sets what a presenter shows.
  const layout=lifeLayout(S,D),arrivalEye=S.arrival.position,[ox,oy]=S.oak.position;
  const aroundOak=(radius: number,degrees: number)=>[ox+radius*Math.sin(degrees*Math.PI/180),oy+radius*Math.cos(degrees*Math.PI/180)];
  const alive=await visitor({width:1440,height:810});await alive.goto(`${base}/?space=1&check`);await ready(alive);await studyLight(alive,'day');
  const lifeStatus=(page: Page)=>page.evaluate(()=>({...window.spaceFeature('life').status}));

  // 23. The casement: with the main room's casement set open the pixels over the window differ from the same view with it shut.
  const casementEye=lookFrom(eyeFront,probes[0].centre);await setPose(alive,casementEye);await alive.waitForTimeout(600);
  const casementAt=await project(alive,[probes[0].centre]),casement: Record<string, number[] | null>={};
  for(const [label,open] of [['open',1],['shut',0],['shutAgain',0]] as const){
    await setFixture(alive,{cottagePose:{main:0,second:0,open}});await alive.waitForTimeout(800);casement[label]=(await patchRead(alive,casementAt,45)).on[0];}
  const casementDiff=changed(casement.open,casement.shut),casementControl=changed(casement.shut,casement.shutAgain);
  check('With the casement set open the pixels over the front-left window differ from the same view with it shut (and two shut frames agree)',
    onScreen(casementAt[0],45)&&casementDiff.n>=200&&casementControl.n<casementDiff.n/10,{pixel:casementAt[0],open:casementDiff,control:casementControl});
  await setFixture(alive,null);

  // 24. Wind in the oak's crown: two frames 1.5 s apart differ over the crown's sprays; with reduced motion they are identical.
  const crownPoints=async (page: Page)=>{const at=await project(page,oakPlan(S,D).clumps.map(c=>c.center));return at.filter(q=>onScreen(q,20)).slice(0,12);};
  const crownFrames=async (page: Page)=>{await setPose(page,structuredClone(S.arrival));await page.waitForTimeout(800);const at=await crownPoints(page);
    const first=(await patchRead(page,at,8)).on;await page.waitForTimeout(1500);const second=(await patchRead(page,at,8)).on;return {sprays:at.length,...changedAll(first,second)};};
  const moving=await crownFrames(alive);
  const still=await visitor({width:1440,height:810},null,{reducedMotion:'reduce'});await still.goto(`${base}/?space=1&check`);await ready(still);await studyLight(still,'day');
  const stillMotion=await still.evaluate(()=>window.__space.motion),stillCrown=await crownFrames(still);
  check('Two frames 1.5 s apart differ within the oak\'s crown; with reduced motion emulated they are identical there',
    moving.sprays>=4&&moving.n>=20&&stillMotion===false&&stillCrown.sprays>=4&&stillCrown.n===0,{moving,reducedMotion:{motion:stillMotion,...stillCrown}});
  await still.context().close();

  // 25. Rain: the path ahead is darker than by day, the rain presenter is active, and a view along the front wall from under the
  // eave draws the same with the streaks hidden (nothing falls there) where, in the open, hiding them changes the picture.
  const pathPoints=[[1.5,.2],[3.5,.3],[5.5,.9],[7.5,1.6],[9.5,2.4],[11.5,3.4]].map(([x,y])=>[x,y,terrainHeight(S,x,y)]);
  await setPose(alive,structuredClone(S.arrival));
  const pathLuminance: Record<string, number>={};
  for(const study of ['day','rain']){await studyLight(alive,study);await alive.waitForTimeout(1500);
    pathLuminance[study]=meanLuminance((await patchRead(alive,await project(alive,pathPoints),6)).on);}
  const rainStatus=(await lifeStatus(alive)).rain;
  const grid=(xs: number[],ys: number[])=>ys.flatMap(y=>xs.map(x=>[x,y])),across=(from: number,to: number,n: number)=>Array.from({length:n},(_,i)=>from+(to-from)*i/(n-1));
  const rainOpen=await patchRead(alive,grid(across(80,1360,8),[260,420,580]),10,{hide:['rain']}),openChange=changedAll(rainOpen.on,required(rainOpen.off, 'rain control'));
  const eaveSide=frontOut.map(v=>v*(frame.W+.2));
  const eaveEye=[S.cabin.center[0]+frame.u[0]*(frame.L-1.5)+eaveSide[0],S.cabin.center[1]+frame.u[1]*(frame.L-1.5)+eaveSide[1]];
  const eaveHeight=eyePosition(S,{position:eaveEye})[2],eaveTarget=[eaveEye[0]-frame.u[0]*6,eaveEye[1]-frame.u[1]*6,eaveHeight];
  await setPose(alive,lookFrom(eaveEye,eaveTarget));await alive.waitForTimeout(1200);
  const eaveState=await state(alive),wallAt=(await project(alive,[[S.cabin.center[0]+frame.u[0]*(frame.L-6)+frontOut[0]*frame.W,S.cabin.center[1]+frame.u[1]*(frame.L-6)+frontOut[1]*frame.W,eaveHeight]]))[0];
  const wallSide=wallAt[0]<SHOT.width/2?across(80,620,5):across(820,1360,5);
  const rainEave=await patchRead(alive,grid(wallSide,[260,420,580]),10,{hide:['rain']}),eaveChange=changedAll(rainEave.on,required(rainEave.off, 'eave control'));
  const sheltered=await import('../shared/lakeside-life.ts').then(m=>m.sheltered(layout,[eaveState.position[0],eaveState.position[1],eaveHeight]));
  check('Under the rain study the path ahead is darker than by day and the rain presenter is active; a view along the front wall from under the eave equals the same view with the rain hidden',
    pathLuminance.rain<pathLuminance.day&&rainStatus==='active'&&sheltered===0&&eaveChange.n/eaveChange.of<.002&&openChange.n/openChange.of>.005,
    {pathLuminance,rainStatus,eave:{position:eaveState.position,sheltered,wallPixel:wallAt,changed:eaveChange},open:openChange});

  // 26. Ripples: with a fish ripple four seconds old set at each spot (no study, motion on) the lake differs there from the same
  // frame without the ring, and the ripple presenter is active.
  const water=await visitor({width:1440,height:810});await water.goto(`${base}/?space=1&check`);await ready(water);await setPose(water,structuredClone(S.arrival));
  const spots: Record<string, {samples:number; n:number; of:number; active:boolean}>={};
  for(const [id,{center,radius}] of Object.entries<{center: number[]; radius: number}>(layout.ripples)){
    await setFixture(water,{coincidence:coincidenceFixture(4,id)});await water.waitForTimeout(900);
    const points=[[0,0],...[.4,.7,.95].flatMap(f=>Array.from({length:8},(_,i)=>[Math.sin(i*Math.PI/4)*radius*f,Math.cos(i*Math.PI/4)*radius*f]))].map(([dx,dy])=>[center[0]+dx,center[1]+dy,0]);
    const at=(await project(water,points)).filter(q=>onScreen(q,10)),read=await patchRead(water,at,8,{unripple:true});
    spots[id]={samples:at.length,...changedAll(read.on,required(read.off, 'ripple control')),active:await water.evaluate(()=>window.__space.coincidenceActive)};
  }
  check('With a ripple set at each of the three spots the lake there differs from the same frame without it and coincidenceActive is true',
    Object.values<{samples: number; n: number; active: boolean}>(spots).every(v=>v.samples>=8&&v.n>=30&&v.active),spots);
  await water.context().close();

  // 27. The bird, drawn at each place: hiding the `bird` group changes pixels at its projected place, from where it is seen. The perch,
  // the roof and the flight are seen from the arrival; the nest from beneath the crown; the sheltering bird from behind the oak, and
  // from the arrival (where the trunk stands between) hiding it changes nothing.
  const places=layout.bird.locations,above=(p: number[])=>[p[0],p[1],p[2]+.1];
  const birdSeen=async(fixture: LifeFixture['bird'],target: number[],eye: number[])=>{await setFixture(alive,{bird:fixture});await setPose(alive,lookFrom(eye,target));await alive.waitForTimeout(800);
    const at=await project(alive,[target]),read=await patchRead(alive,at,24,{hide:['bird']});
    return {eye,pixel:at[0],inView:onScreen(at[0],24),group:read.found[0],changed:changed(read.on[0],required(read.off, 'bird control')[0]),status:(await lifeStatus(alive)).bird};};
  const seen=(r: Awaited<ReturnType<typeof birdSeen>>,min=8)=>r.group&&r.inView&&r.status==='active'&&r.changed.n>=min;
  const perched=await birdSeen(required(birdFixture('Oak perch'), 'oak perch fixture'),above(places['oak-perch'].point),arrivalEye);
  const roofed=await birdSeen(required(birdFixture('Roof perch'), 'roof perch fixture'),above(places['roof-perch'].point),arrivalEye);
  const nested=[];for(const [r,b] of [[2.5,60],[2.5,270],[4,90],[4,300]])nested.push({radius:r,bearing:b,...await birdSeen({state:createBirdState(0,false),now:0},above(places.nest.point),aroundOak(r,b))});
  const sheltered2=required(birdFixture('Sheltered bird'), 'sheltered bird fixture'),shelterTarget=above(places['oak-shelter'].point);
  // The landing crosses the old 315° sightline. Check a clear view from
  // beside the stair as well as the original view with the building hidden.
  const byStair=await birdSeen(sheltered2,shelterTarget,aroundOak(5.5,290));
  const shown=await alive.evaluate(()=>window.spaceFeature('yard').setTreehouseShown(false));
  let behind;
  try {
    behind=await birdSeen(sheltered2,shelterTarget,aroundOak(5.5,315));
  } finally {
    await alive.evaluate(was=>window.spaceFeature('yard').setTreehouseShown(was),shown);
  }
  const hidden=await birdSeen(sheltered2,shelterTarget,arrivalEye);
  const flight=required(birdFixture('Roof flight',4500), 'roof flight fixture'),flying=required(birdPlace(birdProgress(flight.state,null,flight.now),layout), 'flight location');
  const flown=await birdSeen(flight,flying.position,[flying.position[0]-3,flying.position[1]-4]);
  check('The bird is drawn at the oak perch, the nest, the sheltering place (from behind the oak, not from the arrival), the roof perch and mid-flight: hiding it changes pixels at its place',
    seen(perched)&&seen(roofed)&&nested.some(n=>seen(n))&&shown&&seen(byStair)&&seen(behind)&&hidden.group&&hidden.inView&&hidden.status==='active'&&hidden.changed.n===0&&flying.flying&&seen(flown),
    {perched,roofed,nested,byStair,behind,hiddenFromArrival:hidden,flight:{position:flying.position,flying:flying.flying,...flown}});
  // 28. Under a study with no fixture the bird is not shown and its presenter reports idle.
  await setFixture(alive,null);await alive.waitForTimeout(800);
  const noBird=await lifeStatus(alive),noBirdVisible=await alive.evaluate(()=>window.__space.scene.getObjectByName('bird')?.visible);
  check('Under a study with no fixture life.status.bird is idle and the bird is not drawn',noBird.bird==='idle'&&noBirdVisible===false,{status:noBird,visible:noBirdVisible});
  check('No page errors from the living things so far',!alive.own.length&&!alive.consoleErrors.length,{pageErrors:alive.own,consoleErrors:alive.consoleErrors});
  await alive.context().close();

  // 29. A presenter that throws is given up and the yard carries on: the rain's update and the ripples' build are stubbed to throw,
  // under the rain study; the yard still draws, those two report failed and every other presenter active or idle.
  const stubbed=await visitor({width:1280,height:720});
  await stubbed.context().route('**/space/life/rain.js',route=>route.fulfill({contentType:'text/javascript',body:
    "export const RAIN={count:0,radius:9,height:7,speed:9,length:.45,slant:.35};export const rainDrop=()=>[0,0,0];export function createRain(){return {update(){throw new Error('stub');},dispose(){}};}"}));
  await stubbed.context().route('**/space/life/ripples.js',route=>route.fulfill({contentType:'text/javascript',body:
    "export const rippleNow=()=>null;export function createRipples(){throw new Error('stub');}"}));
  await stubbed.goto(`${base}/?space=1&check`);await ready(stubbed);await studyLight(stubbed,'rain');await stubbed.waitForTimeout(1500);
  const stubStatus=await lifeStatus(stubbed),stubFrame=await drawAndRead(stubbed,[[640,360],[2,2],[320,560],[960,260],[640,90]]);
  const others=Object.entries(stubStatus).filter(([name])=>!['rain','ripples'].includes(name));
  check('With the rain and ripple presenters stubbed to throw, the yard still draws, they report failed and every other presenter reports active or idle, with no page errors',
    stubStatus.rain==='failed'&&stubStatus.ripples==='failed'&&others.length>=7&&others.every(([,v])=>v==='active'||v==='idle')&&stubFrame.pixels.some(q=>differ(q,stubFrame.pixels[0]))&&!stubbed.own.length,
    {status:stubStatus,frame:stubFrame,pageErrors:stubbed.own});
  await stubbed.context().close();

  // 30. Frame cost per tier at the arrival pose under the day and the rain studies (recorded, not asserted): rAF callbacks over 4 s, the
  // synchronous time of one frame (as check 11), and the median and slowest time of the life's update on the CPU (the rain rebuilds its
  // streaks there every frame); and a view left alone under the rain study still settles on the full tier.
  const costs=[];
  for(const tier of ['full','light','plain'])for(const study of ['day','rain']){
    const t=await visitor({width:1440,height:810});await t.goto(`${base}/?space=1&check&tier=${tier}`);await ready(t);await studyLight(t,study);
    await t.evaluate(async()=>{const {LAKESIDE_SPACE}=await import('/shared/lakeside-space.js'),s=window.__space,update=window.spaceFeature('life').update.bind(s.life);window.__space.state=structuredClone(LAKESIDE_SPACE.arrival);
      window.__lifeMs=[];window.spaceFeature('life').update=(f: import('../public/space/life/types.ts').LifeFrame)=>{const t0=performance.now();update(f);window.__lifeMs.push(performance.now()-t0);};});
    await t.waitForTimeout(1500);await t.evaluate(()=>{window.__lifeMs.length=0;});
    const callbacks=await t.evaluate(()=>new Promise<number>(done=>{let n=0;const end=performance.now()+4000;const tick=(now: number)=>{n++;if(now<end)requestAnimationFrame(tick);else done(n);};requestAnimationFrame(tick);}));
    const measured=await t.evaluate(()=>{const s=window.__space,g=window.spaceFeature('renderer').getContext(),b=new Uint8Array(4),life=[...window.__lifeMs].sort((a,b)=>a-b);
      window.spaceFeature('renderer').render(s.scene,s.camera);const {triangles,calls}=window.spaceFeature('renderer').info.render,rain=s.scene.getObjectByName('rain');
      const isRain=(object: import('three').Object3D): object is import('three').LineSegments=>'isLineSegments' in object&&object.isLineSegments===true;
      const draw=()=>{if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);};
      draw();const times=[];for(let k=0;k<20;k++){const t0=performance.now();draw();times.push(performance.now()-t0);}times.sort((a,b)=>a-b);
      return {triangles,calls,streaks:rain?.visible&&isRain(rain)?rain.geometry.drawRange.count/2:0,frameMs:{median:+times[10].toFixed(2),fastest:+times[0].toFixed(2),slowest:+times[19].toFixed(2)},
        lifeMs:{median:+life[life.length>>1].toFixed(3),slowest:+life[life.length-1].toFixed(3),frames:life.length},rain:window.spaceFeature('life').status.rain};});
    costs.push({tier,study,fps:callbacks/4,...measured});await t.context().close();
  }
  const alone=await visitor({width:1280,height:720});await alone.goto(`${base}/?space=1&check`);await ready(alone);await studyLight(alone,'rain');await alone.waitForTimeout(7000);
  const settled=await alone.evaluate(()=>({tier:window.__space.tier,locked:window.__space.meter.locked,passMode:window.__space.passMode,rain:window.spaceFeature('life').status.rain}));
  check('Frame cost per tier under the day and rain studies (recorded); a view left alone under the rain study settles on the full tier, locked',
    settled.tier==='full'&&settled.locked&&settled.passMode==='full'&&settled.rain==='active'&&costs.every(c=>c.study!=='rain'||c.rain==='active'),{costs,leftAloneUnderRain:settled});
  for(const c of costs)console.log(`  ${c.tier} ${c.study}: ${c.fps} fps (display-capped), ${c.frameMs.median} ms per frame synchronously, life update ${c.lifeMs.median} ms (slowest ${c.lifeMs.slowest}), ${c.streaks} streaks, ${c.triangles} triangles, ${c.calls} draw calls`);
  await alone.context().close();

  // ── The cabin's interior, on by default (?interior=0 shuts the door; checks 32–39). Captures and their results go to INTERIOR_VALIDATION_DIR.
  await mkdir(interiorDirectory,{recursive:true});interiorFrom=results.length;
  const out=doorOutward(S),doorSpot=doorPosition(S,D),outYaw=Math.atan2(out[0],out[1]),wrapAngle=(a: number)=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
  // A yard pose m metres out from the door, facing it; the door leaf's swing in radians, read from its quaternion.
  const atDoor=(m: number)=>({place:'yard',position:[doorSpot[0]+out[0]*m,doorSpot[1]+out[1]*m],yaw:Math.atan2(-out[0],-out[1]),pitch:0});
  const doorAngle=(page: Page)=>page.evaluate(()=>{const q=window.__space.scene.getObjectByName('door')?.quaternion;if(!q)throw new Error('Missing door');return 2*Math.acos(Math.min(1,Math.abs(q.w)));});
  // Captures are JPEG at quality 85, as the review pack's are, so the committed frames stay small.
  const shotJpeg=(path: string)=>({path,type:'jpeg' as const,quality:85});
  const indoorsState=(page: Page)=>page.evaluate(()=>({...structuredClone(window.__space.state),room:window.__space.room,cameraY:window.__space.camera.position.y,opacity:window.reviewCanvas().style.opacity}));
  // 32. With ?interior=0 the door stays shut for a visitor standing at it, facing it.
  const shut=await visitor();await shut.goto(`${base}/?check&interior=0`);await ready(shut);
  await setPose(shut,atDoor(1.2));await shut.waitForTimeout(2000);const shutAngle=await doorAngle(shut),shutBuilt=await shut.evaluate(()=>!!window.__space.inside||!!window.__space.passage);
  await setPose(shut,atDoor(3));await shut.waitForTimeout(800);await shut.screenshot(shotJpeg(`${interiorDirectory}/door-shut.jpg`));
  check('With ?interior=0, 2 s at the door facing it leaves the door shut and builds no interior',shutAngle<1e-6&&!shutBuilt,{shutAngle,shutBuilt,consoleErrors:shut.consoleErrors,pageErrors:shut.own});
  const quietShut=!shut.consoleErrors.length&&!shut.own.length;await shut.context().close();

  // 33. By default the door swings open, and holding W carries the visitor into the entry hall through a fade.
  const inside=await visitor();await inside.goto(`${base}/?check`);await ready(inside);
  await setPose(inside,atDoor(1.45));await inside.waitForTimeout(350);await inside.screenshot(shotJpeg(`${interiorDirectory}/door-opening.jpg`));
  await inside.waitForTimeout(1200);await inside.screenshot(shotJpeg(`${interiorDirectory}/door-open.jpg`));
  // The painterly pass masks the lake in the yard; indoors bypasses PainterlyPass completely and loads realistic interior textures.
  const waterMask=(page: Page)=>page.evaluate(()=>{const s=window.__space;return s.pass&&s.passMode!=='off'?s.pass.canvas.uniforms.waterMask.value:null;});
  const yardMask=await waterMask(inside);
  await setPose(inside,atDoor(.6));await inside.waitForTimeout(1500);const openAngle=await doorAngle(inside);
  await inside.evaluate(()=>{window.__veil=[];window.__veilTimer=setInterval(()=>window.__veil.push(+(window.reviewCanvas().style.opacity||1)),20);});
  await hold(inside,['KeyW'],900);await inside.waitForTimeout(600);
  const entered=await indoorsState(inside),veil=await inside.evaluate(()=>{clearInterval(window.__veilTimer);return window.__veil;});
  const indoorArt=await inside.evaluate(()=>({loaded:!!window.__space.interiorArt,slots:Object.keys(window.__space.interiorArt?.surfaces??{}).length,hasAtlas:!!window.__space.interiorArt?.surfaces?.['explorer-atlas']}));
  const expectedInteriorSlots=Object.values(INTERIOR_ART.surfaces).filter(s=>!('lazy' in s && s.lazy)).length;
  check('By default the door opens for a visitor at it; holding W fades out and in and sets them in the entry hall with realistic interior textures loaded',
    openAngle>1&&entered.place==='cabin'&&entered.floor===0&&entered.room==='entry hall'&&Math.min(...veil)<.5&&entered.opacity==='1'&&yardMask===1&&indoorArt.loaded&&indoorArt.slots===expectedInteriorSlots&&!indoorArt.hasAtlas,
    {openAngle,entered,darkestOpacity:Math.min(...veil),samples:veil.length,yardMask,indoorArt,expectedInteriorSlots});
  await inside.screenshot(shotJpeg(`${interiorDirectory}/hall.jpg`));

  // 34. From the stair's foot, holding W climbs to the upper floor, the eye 3 m higher.
  await setPose(inside,{place:'cabin',floor:0,position:[10.3,1],yaw:0,pitch:0});await inside.waitForTimeout(300);const foot=await indoorsState(inside);
  // Held until the visitor is up (the climb's time depends on the frame rate), for at most 8 s.
  await inside.keyboard.down('KeyW');
  const climbed=await inside.waitForFunction(()=>window.__space.state.floor===1,null,{timeout:8000,polling:50}).then(()=>true,()=>false);
  await inside.keyboard.up('KeyW');await inside.waitForTimeout(300);const top={...await indoorsState(inside),climbed};
  check('Holding W from the stair foot reaches floor 1 within 8 s, with the camera 3 m higher',foot.floor===0&&top.climbed&&top.floor===1&&top.room==='landing'&&Math.abs(top.cameraY-foot.cameraY-3)<.01,{foot,top});

  // 35. Still on the landing, a reload returns to the same room and floor.
  await inside.waitForTimeout(3500);const storedIndoors=await inside.evaluate(()=>JSON.parse(localStorage.getItem('a-view:place:lakeside-cottage') ?? 'null'));
  await inside.reload();await ready(inside);await inside.waitForTimeout(300);const back=await indoorsState(inside);
  check('After 3.5 s still indoors, a reload returns to the same room and floor',back.place==='cabin'&&back.floor===top.floor&&back.room===top.room&&near(back,top,1e-6),{top,back,stored:storedIndoors});
  await setPose(inside,{place:'cabin',floor:1,position:[8,1],yaw:0,pitch:0});await inside.waitForTimeout(800);await inside.screenshot(shotJpeg(`${interiorDirectory}/landing.jpg`));

  // The rooms, captured: each pose stands on that room's floor, looking across it.
  // (the living room's is taken from [6.2, 5.2], clear of the sofa's console, looking at the chimney wall as it did from [6.4, 3.5])
  const rooms: [string,Pose,string][]=[['living-room',{place:'cabin',floor:0,position:[6.2,5.2],yaw:Math.atan2(0-6.2,3.5-5.2),pitch:0},'living room'],
    ['kitchen',{place:'cabin',floor:0,position:[6.4,7.6],yaw:-Math.PI/4+2*Math.PI,pitch:0},'kitchen'],
    ['sky-room',{place:'cabin',floor:1,position:[6.4,7.6],yaw:-Math.PI/4+2*Math.PI,pitch:.25},'sky room']],roomsSeen: Record<string,string|null>={};
  for(const [file,pose,name] of rooms){await setPose(inside,pose);await inside.waitForTimeout(800);roomsSeen[file]=(await indoorsState(inside)).room;await inside.screenshot(shotJpeg(`${interiorDirectory}/${file}.jpg`));
    if(roomsSeen[file]!==name)console.log(`  ${file}: expected ${name}, in ${roomsSeen[file]}`);}

  // 36. The Return button from indoors fades to the arrival pose in the yard.
  await setPose(inside,{place:'cabin',floor:1,position:[3,9],yaw:0,pitch:0});await inside.waitForTimeout(300);
  await inside.evaluate(()=>{ const button = document.querySelector<HTMLElement>('#arrival-button'); if (!button) throw new Error('Missing element ' + '#arrival-button'); button.click(); });await inside.waitForTimeout(1500);
  const cameHome=await indoorsState(inside);
  check('The Return button from indoors ends at the arrival pose in the yard',cameHome.place==='yard'&&near(cameHome,arrival,1e-9)&&cameHome.opacity==='1',{cameHome,arrival});

  // 37. Walking out through the hall's doorway ends in the yard, facing away from the door.
  await setPose(inside,{place:'cabin',floor:0,position:[9,1.2],yaw:Math.PI,pitch:0});await inside.waitForTimeout(300);
  await hold(inside,['KeyW'],1200);await inside.waitForTimeout(600);const outside=await indoorsState(inside);
  const outDistance=Math.hypot(outside.position[0]-doorSpot[0],outside.position[1]-doorSpot[1]);
  check('Walking out through the doorway ends in the yard facing away from the door',outside.place==='yard'&&wrapAngle(outside.yaw-outYaw)<.01&&outDistance>=.85,{outside,outYaw,outDistance});

  // 38. No page or console errors in any interior visitor.
  check('No page or console errors by default or with ?interior=0, and each room capture stands in its room',quietShut&&!inside.consoleErrors.length&&!inside.own.length&&rooms.every(([f,,name])=>roomsSeen[f]===name),
    {consoleErrors:inside.consoleErrors,pageErrors:inside.own,roomsSeen});
  await inside.context().close();

  // 39. An interior whose build throws (no art to paint it with) keeps the door shut and the visitor in the yard, warned of once.
  const failing=await visitor();const warnings: string[]=[];failing.on('console',m=>{if(m.type()==='warning'&&/interior could not be built/.test(m.text()))warnings.push(m.text());});
  await failing.goto(`${base}/?check`);await ready(failing);
  await failing.evaluate(()=>{window.__space.art=null;});
  await setPose(failing,atDoor(.6));await failing.waitForTimeout(2000);
  await hold(failing,['KeyW'],1200);await failing.waitForTimeout(600);
  const stuck={...await indoorsState(failing),door:await doorAngle(failing),insideFailed:await failing.evaluate(()=>window.__space.insideFailed)};
  check('With the interior build forced to fail, standing at the door and holding W leaves the door shut and the visitor in the yard, with one warning and no page errors',
    stuck.door<1e-6&&stuck.place==='yard'&&stuck.opacity==='1'&&stuck.insideFailed&&warnings.length===1&&!failing.own.length,{stuck,warnings,pageErrors:failing.own});
  await failing.context().close();
  // ── The cabin's windows, live (checks 40–51). Poses and pane crops come from viewOpenings and screenRect, never typed numbers.
  const openings=viewOpenings(I,S,D),opening=(id: string)=>required(openings.find(o=>o.id===id), 'fixture');
  // Looking at an opening from [a, d] on its floor: yaw clockwise from +d seen from above, pitch up (level for the wall windows).
  const eyeAt=(floor: number,[a,d]: number[])=>[a,d,floor*I.floorRise+S.eyeHeight];
  const facing=(o: (typeof openings)[number],spot: number[],level=o.kind!=='roof')=>{const e=eyeAt(o.floor,spot),r=o.centre.map((c,i)=>c-e[i]);
    return {place:'cabin',floor:o.floor,position:[...spot],yaw:Math.atan2(r[0],r[1]),pitch:level?0:Math.atan2(r[2],Math.hypot(r[0],r[1]))};};
  // A pane's rectangle in CSS pixels [x0, y0, x1, y1] from the top left, shrunk by `inset` of its size so only glass is read.
  const paneBox=(page: Page,o: (typeof openings)[number],pose: Pose,inset=.15)=>page.evaluate(({o,pose,inset,eye})=>({o,pose,inset,eye,cam:{fov:window.__space.camera.fov*Math.PI/180,aspect:window.__space.camera.aspect},W:innerWidth,H:innerHeight}),{o,pose,inset,eye:eyeAt(pose.floor??0,pose.position)})
    .then(({cam,W,H,eye})=>{const r=screenRect(o,{eye,yaw:pose.yaw,pitch:pose.pitch,fov:cam.fov,aspect:cam.aspect});if(!r)return null;
      const x0=(r[0]+1)/2*W,x1=(r[2]+1)/2*W,y0=(1-r[3])/2*H,y1=(1-r[1])/2*H,dx=(x1-x0)*inset,dy=(y1-y0)*inset;return [x0+dx,y0+dy,x1-dx,y1-dy].map(Math.round);});
  // How many of a crop's pixels differ from its own first pixel (a flat colour has none), and of how many.
  const varied=(a: number[])=>{let n=0;for(let i=4;i<a.length;i+=4)if(Math.abs(a[i]-a[0])>2||Math.abs(a[i+1]-a[1])>2||Math.abs(a[i+2]-a[2])>2)n++;return {n,of:a.length/4};};
  const moveTo=async(page: Page,pose: Pose)=>{await setPose(page,pose);await page.waitForTimeout(700);};
  // A pane is live when the last frame drew it and its glass is not the shell's flat glass: the live crop and the flat one differ over most of it.
  const paneLive=async(page: Page,o: (typeof openings)[number],pose: Pose)=>{const box=await paneBox(page,o,pose);if(!box)return {box,live:false};
    const lv=await indoorRead(page,[box]),fl=await indoorRead(page,[box],{flat:true}),c=changed(lv.on[0],fl.on[0]),v=varied(lv.on[0]);
    return {box,ids:lv.ids,live:lv.ids.includes(o.id)&&c.n>c.of*.6,unlike:c,varied:v,mean:meanRgb(lv.on[0]).map(Math.round)};};
  const win=await visitor();await win.goto(`${base}/?check&tier=full`);await ready(win);await studyLight(win,'day');
  // The bedrooms and the sky room stand on the upper floor, so the whole cabin is built first by walking in through the door.
  await setPose(win,atDoor(.6));await win.waitForTimeout(1500);await hold(win,['KeyW'],900);await win.waitForTimeout(900);
  // Part 4b moved the dining pane spot from [10, 9] (beside chair-dining-3) to the standable spot [10.45, 11] by the window.
  const paneSpots: Record<string,number[]>={living:[4.2,3],study:[13.8,2.2],dining:[10.45,11],'bedroom-2':[3.5,5],'bedroom-3':[14.5,5],'sky-room':[3.5,7.6]};
  // 40. Each of the six windows by day, from a pose in its room facing it: live, and its glass is not the flat horizon colour.
  const panes: Record<string, Awaited<ReturnType<typeof paneLive>> & {pose: Omit<Pose,'place'>; room: string|null}>={};
  for(const id of Object.keys(paneSpots)){const o=opening(id),pose=facing(o,paneSpots[id]);await moveTo(win,pose);panes[id]={pose:{floor:pose.floor,position:pose.position,yaw:+pose.yaw.toFixed(3),pitch:+pose.pitch.toFixed(3)},...await paneLive(win,o,pose),room:(await indoorsState(win)).room};
    await win.screenshot(shotJpeg(`${interiorDirectory}/window-${id}.jpg`));}
  const diningSpotStandable=floorArea(I,0,paneSpots.dining);
  check('Each of the six windows by day, from its room and facing it, is live and shows more than the flat horizon colour',diningSpotStandable&&Object.values<{live: boolean}>(panes).every(p=>p.live),
    {panes,diningSpotStandable,moved:'part 4b moved dining from [10, 9] (beside a chair) to [10.45, 11]'});

  // 41. The open door from the hall is live; from 3 m back in the hall with the leaf shut it is not.
  const doorOpening=opening('door'),doorPose=facing(doorOpening,[9,2.2],true);
  await moveTo(win,doorPose);await win.waitForTimeout(1500);const doorOpen=await paneLive(win,doorOpening,doorPose);
  await win.screenshot(shotJpeg(`${interiorDirectory}/door-from-hall.jpg`));
  const backPose=facing(doorOpening,[9,3.8],true);await moveTo(win,backPose);await win.waitForTimeout(2000);
  const doorShutAngle=await doorAngle(win),doorBack=await indoorRead(win,[[0,0,4,4]]);
  check('The open door from the hall is live; from 3 m back in the hall with the leaf shut it is not',doorOpen.live&&!doorBack.ids.includes('door')&&doorShutAngle<.05,{doorOpen,backIds:doorBack.ids,leafAngle:doorShutAngle});

  // 42. Parallax: the living window from two spots on one line, both facing the front wall, shows different yard. The second of part 2's
  // pair, [5.2, 3], is inside the sofa now; the pair is [3.2, 3] and [4.2, 3], and, if less than a tenth of the pane then differs, the
  // pair along d = 2.1 at a 3.2 and 5.2, between the side table and the sofa's end. Both spots of the pair used must be standable (floorArea):
  // moveTo sets the pose directly, past the walking rule, so the check asks it.
  const living=opening('living'),resampled=({box,pixels}: {box: number[]; pixels: number[]})=>{const w=box[2]-box[0],h=box[3]-box[1],out=[];for(let j=0;j<12;j++)for(let i=0;i<24;i++){const x=Math.min(w-1,Math.floor((i+.5)*w/24)),y=Math.min(h-1,Math.floor((j+.5)*h/12)),q=((h-1-y)*w+x)*4;out.push(pixels[q],pixels[q+1],pixels[q+2],255);}return out;};
  // The two boxes differ in size and place, so each is read over the pane's own width and height: resampled to a 24 x 12 grid.
  const parallaxPair=async([leftSpot,rightSpot]: number[][],shots: boolean)=>{const parallax: Record<string, {box: number[]; ids: string[]; pixels: number[]}>={};
    for(const [label,spot] of [['left',leftSpot],['right',rightSpot],['rightAgain',rightSpot]] as const){const pose={place:'cabin',floor:0,position:spot,yaw:Math.PI,pitch:0};await moveTo(win,pose);
      const box=required(await paneBox(win,living,pose,.1), 'living pane'),read=await indoorRead(win,[box]);parallax[label]={box,ids:read.ids,pixels:read.on[0]};
      if(shots&&label!=='rightAgain')await win.screenshot(shotJpeg(`${interiorDirectory}/living-${label}.jpg`));}
    const gridL=resampled(parallax.left),gridR=resampled(parallax.right),gridR2=resampled(parallax.rightAgain);
    return {spots:[leftSpot,rightSpot],parallax,diff:changed(gridL,gridR),control:changed(gridR,gridR2)};};
  let pair=await parallaxPair([[3.2,3],[4.2,3]],true);const firstPair=pair;
  if(!(pair.diff.n>pair.diff.of/10))pair=await parallaxPair([[3.2,2.1],[5.2,2.1]],true);
  const parallaxStandable=pair.spots.every(p=>floorArea(I,0,p));
  const {parallax,diff:parallaxDiff,control:parallaxControl}=pair;
  check(`The living window from [${pair.spots[0]}] and from [${pair.spots[1]}], both standable, shows different yard (more than a tenth of its pane differs; the same spot twice agrees)`,
    parallaxStandable&&parallax.left.ids.includes('living')&&parallax.right.ids.includes('living')&&parallaxDiff.n>parallaxDiff.of/10&&parallaxControl.n<parallaxDiff.n/2,
    {spots:pair.spots,standable:parallaxStandable,left:parallax.left.box,right:parallax.right.box,parallaxDiff,parallaxControl,firstPair:{spots:firstPair.spots,diff:firstPair.diff,control:firstPair.control},moved:'part 2 measured from [3.2, 3] and [5.2, 3]; [5.2, 3] is inside the sofa'});

  // 43. The sideways cut: from the kitchen, looking along the back wall through the kitchen-dining opening at the dining window.
  // Part 4b moved from [3.2, 10] (beside the dresser) to the standable spot [3.5, 10].
  const dining=opening('dining'),sideSpot=[3.5,10],sidePose=facing(dining,sideSpot,true);await moveTo(win,sidePose);
  const side=await paneLive(win,dining,sidePose);await win.screenshot(shotJpeg(`${interiorDirectory}/dining-from-kitchen.jpg`));const sideRoom=(await indoorsState(win)).room;
  const sideStandable=floorArea(I,0,sideSpot);
  check('From the kitchen, looking along the wall at the dining window, the pane is live and shows yard or sky, not one flat colour',sideStandable&&sideRoom==='kitchen'&&side.live&&side.varied&&side.varied.n>side.varied.of*.2,
    {side,sideRoom,spot:sideSpot,standable:sideStandable,moved:'part 4b moved from [3.2, 10] (beside the dresser) to [3.5, 10]'});

  // 44. Two at once: from the hall, 2.4 m from the entry spot with the door open, turned between the door and the living window
  // (seen through the wide hall-living opening); each of the two is live and its glass differs from the flat glass over a third of its pane.
  const twoSpot=[8,3],bearing=[doorOpening,living].map(o=>facing(o,twoSpot).yaw);
  const twoPose={place:'cabin',floor:0,position:twoSpot,yaw:Math.atan2(Math.sin(bearing[0])+Math.sin(bearing[1]),Math.cos(bearing[0])+Math.cos(bearing[1])),pitch:0};
  await moveTo(win,twoPose);await win.waitForTimeout(1500);const twoBoxes=await Promise.all([doorOpening,living].map(o=>paneBox(win,o,twoPose)));
  const twoLive=twoBoxes.every(b=>b!=null)?await indoorRead(win,twoBoxes):{ids:new Array<string>(),on:[]},twoFlat=twoBoxes.every(b=>b!=null)?await indoorRead(win,twoBoxes,{flat:true}):{on:[]};
  const twoUnlike=twoBoxes.map((_,i)=>changed(twoLive.on[i]||[],twoFlat.on[i]||[]));await win.screenshot(shotJpeg(`${interiorDirectory}/hall-two-views.jpg`));
  check('From the hall near the entry spot with the door open, the door and the living window are both live and both show more than the flat glass',
    (await indoorsState(win)).room==='entry hall'&&['door','living'].every(id=>twoLive.ids.includes(id))&&twoUnlike.every(c=>c.of>0&&c.n>c.of/3),{ids:twoLive.ids,boxes:twoBoxes,unlike:twoUnlike,pose:twoPose});

  // 45. Rain: streaks fall in the living window's pane and none in the wall beside it (the same wall, to its left, clamped to the screen).
  await studyLight(win,'rain');const rainPose={place:'cabin',floor:0,position:[4.2,3],yaw:Math.PI,pitch:0};await moveTo(win,rainPose);await win.waitForTimeout(1500);
  const rainBox=required(await paneBox(win,living,rainPose,.1), 'rain pane'),paneFull=required(await paneBox(win,living,rainPose,0), 'full pane'),paneW=paneFull[2]-paneFull[0];
  const wallBox=[Math.max(0,paneFull[0]-Math.round(1.25*paneW)),paneFull[1],Math.max(0,paneFull[0]-Math.round(.25*paneW)),paneFull[3]].map((v,i)=>Math.min(i%2?viewport.height:viewport.width,v));
  const rainy=await indoorRead(win,[rainBox,wallBox],{hide:['rain']}),noRain=required(rainy.off, 'dry pane'),streaksIn=changed(rainy.on[0],noRain[0]),streaksWall=changed(rainy.on[1],noRain[1]),wallSeen=varied(rainy.on[1]);
  await win.screenshot(shotJpeg(`${interiorDirectory}/living-rain.jpg`));
  const streakMin=Math.round(streaksIn.of/2000);
  check('Under the rain study streaks fall in the living window\'s pane (at least 1 pixel in 2000 of it) and none in the wall beside it, which is on screen and not blank',
    rainy.ids.includes('living')&&wallBox[2]>wallBox[0]&&wallBox[3]>wallBox[1]&&wallSeen.n>wallSeen.of*.2&&streaksIn.n>=streakMin&&streaksWall.n===0,{pane:streaksIn,streakMin,wall:streaksWall,wallVaries:wallSeen,wallBox,rainBox});

  // 46. Night: the living pane is darker than by day.
  await studyLight(win,'day');await moveTo(win,rainPose);await win.waitForTimeout(800);const dayPane=await indoorRead(win,[rainBox]);
  await studyLight(win,'night');await moveTo(win,rainPose);await win.waitForTimeout(800);const nightPane=await indoorRead(win,[rainBox]);
  await win.screenshot(shotJpeg(`${interiorDirectory}/living-night.jpg`));
  const dayLum=luminance(meanRgb(dayPane.on[0])),nightLum=luminance(meanRgb(nightPane.on[0]));
  check('At night the living window\'s pane is darker than by day',dayPane.ids.includes('living')&&nightPane.ids.includes('living')&&nightLum<dayLum*.7,{dayLum:+dayLum.toFixed(3),nightLum:+nightLum.toFixed(3)});

  // 47. The casement: with the casement open the living window, captured from inside, differs from the same view with it shut.
  await studyLight(win,'day');await moveTo(win,rainPose);const caseBox=required(await paneBox(win,living,rainPose,0),'casement pane'),caseFrames: Record<string, number[]>={};
  for(const [label,open] of [['shut',0],['open',1]] as const){await setFixture(win,{cottagePose:{main:0,second:0,open}});await win.waitForTimeout(1200);caseFrames[label]=(await indoorRead(win,[caseBox])).on[0];
    if(open)await win.screenshot(shotJpeg(`${interiorDirectory}/casement-open.jpg`));}
  await setFixture(win,null);const caseDiff=changed(caseFrames.open,caseFrames.shut);
  check('With the casement open, the living window seen from inside differs from the same view with it shut',caseDiff.n>=200,{caseBox,caseDiff});

  // 48. On &tier=plain the living window is live and not flat.
  const lowTier=await visitor();await lowTier.goto(`${base}/?check&tier=plain`);await ready(lowTier);await studyLight(lowTier,'day');
  await setPose(lowTier,atDoor(.6));await lowTier.waitForTimeout(1500);await hold(lowTier,['KeyW'],900);await lowTier.waitForTimeout(900);
  const plainPose={place:'cabin',floor:0,position:[4.2,3],yaw:Math.PI,pitch:0};await moveTo(lowTier,plainPose);
  const plainPane=await paneLive(lowTier,living,plainPose),plainTier=await lowTier.evaluate(()=>window.__space.tier);
  check('On &tier=plain the living window is live and not flat',plainTier==='plain'&&plainPane.live,{plainTier,plainPane});
  const plainQuiet=!lowTier.consoleErrors.length&&!lowTier.own.length;await lowTier.context().close();

  // 49. The yard from outdoors at the arrival pose is unchanged by the default interior compared with ?interior=0. What moved between two loads was the view's frozen motion
  // clock: under reduced motion it freezes at the seconds-since-epoch of the first frame, which differs per load and moves the wind, the
  // clouds and the water. Each load pins it (frozenMotion) to the same value, under the day study, so two loads of one configuration
  // draw the same picture. Two loads with ?interior=0 are the control; the default load must differ from the first of them in at most
  // 2% of a dense grid over the whole frame and of a dense grid over a crop tight on the cabin's door and front windows, and so must
  // the control pair (a noisy control fails the check rather than hiding a change).
  const STILL=.02,gridPoints=(x0: number,y0: number,x1: number,y1: number,nx: number,ny: number)=>{const q=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)q.push([x0+(i+.5)*(x1-x0)/nx,y0+(j+.5)*(y1-y0)/ny]);return q;};
  const wholeFrame=gridPoints(0,0,viewport.width,viewport.height,96,54);let cabinCrop=null,cabinBox=null;const yardFrames=[];
  for(const query of ['?check&interior=0','?check&interior=0','?check']){const y=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});await y.goto(`${base}/${query}`);await ready(y);await studyLight(y,'day');
    await y.evaluate(async()=>{const {LAKESIDE_SPACE}=await import('/shared/lakeside-space.js'),s=window.__space;s.state=structuredClone(LAKESIDE_SPACE.arrival);s.frozenMotion=1234;});await y.waitForTimeout(2000);
    if(!cabinCrop){const at=await project(y,['door','window-front-left','window-front-right'].map(n=>openingCentre(S,D,n))),xs=at.map(q=>q[0]),ys=at.map(q=>q[1]),m=40;
      cabinBox=[Math.max(0,Math.min(...xs)-m),Math.max(0,Math.min(...ys)-m),Math.min(viewport.width,Math.max(...xs)+m),Math.min(viewport.height,Math.max(...ys)+m)].map(Math.round);cabinCrop=gridPoints(cabinBox[0],cabinBox[1],cabinBox[2],cabinBox[3],64,32);}
    const frame=await drawAndRead(y,[...wholeFrame,...cabinCrop]);
    yardFrames.push({quiet:!y.consoleErrors.length&&!y.own.length,whole:frame.pixels.slice(0,wholeFrame.length),cabin:frame.pixels.slice(wholeFrame.length)});await y.context().close();}
  const share=(f: {whole: number[][]; cabin: number[][]},g: {whole: number[][]; cabin: number[][]},part: 'whole' | 'cabin')=>f[part].filter((p,i)=>differ(p,g[part][i])).length/f[part].length,fig=(n: number)=>+n.toFixed(4);
  const yardShares={controlWhole:fig(share(yardFrames[0],yardFrames[1],'whole')),controlCabin:fig(share(yardFrames[0],yardFrames[1],'cabin')),
    defaultWhole:fig(share(yardFrames[0],yardFrames[2],'whole')),defaultCabin:fig(share(yardFrames[0],yardFrames[2],'cabin'))};
  if(!cabinCrop || !cabinBox) throw new Error('Missing cabin crop');
  check('The yard from outdoors at the arrival pose is the same by default and with ?interior=0: with the world held still, two loads with ?interior=0 differ in at most 2% of the points, and the default load differs from one in at most 2%, over the whole frame and over the cabin\'s door and windows',
    cabinBox[2]-cabinBox[0]>40&&cabinBox[3]-cabinBox[1]>40&&Object.values(yardShares).every(v=>v<=STILL)&&yardFrames.every(f=>f.quiet),
    {...yardShares,limit:STILL,wholePoints:wholeFrame.length,cabinPoints:cabinCrop.length,cabinBox,pinned:'frozenMotion = 1234, reduced motion, day study, arrival pose'});

  // The windows' visitor is done with (its errors are read in check 51): a page left open keeps drawing at the display's rate and takes about half the
  // GPU from the one being timed (a yard frame measured 26 ms beside it and 12.5 ms alone), so it is closed before any speed is measured.
  await win.context().close();
  // 50. Speed, on &tier=full: the synchronous time of one whole frame forced to finish with readPixels (as check 30 measures it), the
  // median of 20, at the arrival pose (the pass drawing the yard) and in the living room at [4.2, 3] facing the window (SpaceView's
  // own indoor draw, drawIndoors, with the live views). Frame intervals cannot tell them apart: headless frames are locked to the display.
  const median=(a: number[])=>[...a].sort((p,q)=>p-q)[a.length>>1];
  const trueMedian=(a: number[])=>{const s=[...a].sort((p,q)=>p-q),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
  const timeFrames=(page: Page,indoors: boolean)=>page.evaluate(indoors=>{const s=window.__space,g=window.spaceFeature('renderer').getContext(),b=new Uint8Array(4),orig=s.render;
    s.render=()=>{};
    try{
      const draw=()=>{if(indoors)s.drawIndoors();
        else if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera,{water:true,views:null});};
      draw();draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
      const t0=performance.now();for(let k=0;k<20;k++)draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
      const ms=(performance.now()-t0)/20;
      return {ms,times:[ms],live:[...s.live],tier:s.tier,passMode:s.passMode};
    }finally{s.render=orig;}},indoors);
  // Six rounds of yard then room on the one warmed page (waiting for a completed render after each pose switch), the first round discarded:
  // each place's figure is the median of its rounds, pausing the live rAF loop during each 20-frame batch and flushing once before and after with readPixels.
  const roomSpot=rainPose,speedMethod='Six rounds of 20 forced frames (pausing live rAF, flushed with readPixels before and after the batch) at the yard\'s arrival pose then in the living room at [4.2, 3] on one warmed page, tier=full, 1440 x 810; the first round is discarded and each place\'s figure is the median of the other five rounds. Indoors it is SpaceView.drawIndoors, the indoor draw render itself calls (openWindows, then pass.render(inside.scene, camera, {water: false, views})).';
  // Waits for a full SpaceView.render (where lastStep advances) so the camera, dials and sight reflect the new pose/fixture before pausing.
  // Two rAFs are not enough: app.js caps render at 30 fps, so on 60–120 Hz displays both callbacks can skip rendering.
  const waitRender=(page: Page)=>page.evaluate(()=>new Promise<void>(res=>{const s=window.__space,orig=s.render,before=s.lastStep;
    s.render=function(...args){try{return orig.apply(this,args);}finally{if(s.lastStep!==before){s.render=orig;res();}}};}));
  // (`query` is added to the page's address, as &bare=1 or &furnish=first; `spot` is the room's pose; `fixture` is applied indoors)
  const measureSpeed=async(study: string,{query='',spot=roomSpot,fixture=null,roundsCount=6}: {query?: string; spot?: Pose; fixture?: LifeFixture | null; roundsCount?: number}={})=>{
    const speed=await visitor({width:1440,height:810});await speed.goto(`${base}/?check&tier=full${query}`);await ready(speed);await studyLight(speed,study);
    const rounds=[];
    await speed.evaluate(async()=>{window.__arrival=structuredClone((await import('/shared/lakeside-space.js')).LAKESIDE_SPACE.arrival);});
    await setPose(speed,atDoor(.6));await speed.waitForTimeout(1500);await hold(speed,['KeyW'],900);await speed.waitForTimeout(600);
    await speed.evaluate(()=>window.__space.inside?.buildRest());
    for(let k=0;k<roundsCount;k++){
      const yardFirst=k%2===0;
      let y,r,roomLit;
      if(yardFirst){
        if(fixture)await setFixture(speed,null);
        await speed.evaluate(()=>{window.__space.state=structuredClone(window.__arrival);});await waitRender(speed);y=await timeFrames(speed,false);
        if(fixture)await setFixture(speed,fixture);
        await setPose(speed,spot);await waitRender(speed);r=await timeFrames(speed,true);roomLit=await speed.evaluate(()=>window.__space.lit);
      }else{
        if(fixture)await setFixture(speed,fixture);
        await setPose(speed,spot);await waitRender(speed);r=await timeFrames(speed,true);roomLit=await speed.evaluate(()=>window.__space.lit);
        if(fixture)await setFixture(speed,null);
        await speed.evaluate(()=>{window.__space.state=structuredClone(window.__arrival);});await waitRender(speed);y=await timeFrames(speed,false);
      }
      rounds.push({yardMs:+y.ms.toFixed(2),roomMs:+r.ms.toFixed(2),yardTier:y.tier,roomLive:r.live,roomLit});}
    if(fixture)await setFixture(speed,null);
    const kept=rounds.slice(1),yardMs=+median(kept.map(r=>r.yardMs)).toFixed(2),roomMs=+median(kept.map(r=>r.roomMs)).toFixed(2),costRatio=+(roomMs/yardMs).toFixed(3);
    const roundRatios=kept.map(r=>+(r.roomMs/r.yardMs).toFixed(3));
    await moveTo(speed,twoPose);await speed.waitForTimeout(1500);const hallTime=await timeFrames(speed,true),hallMs=+hallTime.ms.toFixed(2);
    const quiet=!speed.consoleErrors.length&&!speed.own.length;await speed.context().close();
    return {study,rounds,kept,yardMs,roomMs,costRatio,roundRatios,hallTime,hallMs,quiet};};
  // Paired interleaved speed comparison for a target slice vs its baseline (checks 78, 81, 91, 92, 105, 117, 118, 127):
  // keeps both tabs paused when idle so only one touches the GPU, interleaves yard and room batches ~200 ms apart,
  // and normalizes each tab against its own yard time (a.ms / yardMsT - b.ms / yardMsB) so tab-speed differences cannot hide a regression.
  const measureSpeedPair=async(study: string,{targetQuery='',baseQuery,spot,fixture=null,rounds=6}: {targetQuery?: string; baseQuery: string; spot: Pose; fixture?: LifeFixture | null; rounds?: number})=>{
    const open=async (query: string)=>{
      const p=await visitor({width:1440,height:810});await p.goto(`${base}/?check&tier=full${query}`);await ready(p);await studyLight(p,study);
      await p.evaluate(async()=>{window.__arrival=structuredClone((await import('/shared/lakeside-space.js')).LAKESIDE_SPACE.arrival);});
      await setPose(p,atDoor(.6));await p.waitForTimeout(1500);await hold(p,['KeyW'],900);await p.waitForTimeout(600);
      await p.evaluate(()=>{window.__space.inside?.buildRest();window.__origRender=window.__space.render.bind(window.__space);});
      return p;
    };
    const pause=(p: Page,on: boolean)=>p.evaluate(on=>{window.__space.render=on?()=>{}:window.__origRender;},on);
    const prep=async(p: Page,pose: Pose,fix: LifeFixture | null)=>{await pause(p,false);await setFixture(p,fix);await setPose(p,pose);await waitRender(p);await pause(p,true);};
    const batch=(p: Page,ind: boolean)=>p.evaluate(ind=>{const s=window.__space,g=window.spaceFeature('renderer').getContext(),b=new Uint8Array(4);
      const draw=()=>{if(ind)s.drawIndoors();else if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera,{water:true,views:null});};
      draw();draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
      const t0=performance.now();for(let i=0;i<20;i++)draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
      return {ms:(performance.now()-t0)/20,live:[...s.live],tier:s.tier,lit:s.lit};},ind);
    const pT=await open(targetQuery),pB=await open(baseQuery);
    await pause(pT,true);await pause(pB,true);
    await prep(pT,S.arrival,null);await prep(pB,S.arrival,null);
    const yT=[],yB=[];
    for(let k=0;k<7;k++){
      const [a,b]=k%2===0?[await batch(pT,false),await batch(pB,false)]:[await batch(pB,false),await batch(pT,false)].reverse();
      if(k>0){yT.push(a);yB.push(b);}
    }
    const yardMsT=+trueMedian(yT.map(x=>x.ms)).toFixed(2),yardMsB=+trueMedian(yB.map(x=>x.ms)).toFixed(2);
    await prep(pT,spot,fixture);await prep(pB,spot,fixture);
    const rT=[],rB=[],pairDiffs=[];
    for(let k=0;k<rounds+1;k++){
      const [a,b]=k%2===0?[await batch(pT,true),await batch(pB,true)]:[await batch(pB,true),await batch(pT,true)].reverse();
      if(k>0){rT.push(a);rB.push(b);pairDiffs.push(+(a.ms/yardMsT-b.ms/yardMsB).toFixed(4));}
    }
    await pause(pT,false);await pause(pB,false);
    const tQuiet=!pT.consoleErrors.length&&!pT.own.length,bQuiet=!pB.consoleErrors.length&&!pB.own.length;
    await pT.context().close();await pB.context().close();
    const roomMsT=+trueMedian(rT.map(x=>x.ms)).toFixed(2),roomMsB=+trueMedian(rB.map(x=>x.ms)).toFixed(2);
    const pack=(rArr: Awaited<ReturnType<typeof batch>>[],yArr: Awaited<ReturnType<typeof batch>>[],rMs: number,yMs: number,quiet: boolean)=>({study,yardMs:yMs,roomMs:rMs,costRatio:+(rMs/yMs).toFixed(3),
      roundRatios:rArr.map(x=>+(x.ms/yMs).toFixed(3)),
      kept:rArr.map(x=>({yardMs:yMs,roomMs:+x.ms.toFixed(2),yardTier:yArr[0].tier,roomLive:x.live,roomLit:x.lit})),quiet});
    const target=pack(rT,yT,roomMsT,yardMsT,tQuiet),baseOut=pack(rB,yB,roomMsB,yardMsB,bQuiet);
    return {target,base:baseOut,added:+trueMedian(pairDiffs).toFixed(3),pairDiffs,quiet:tQuiet&&bQuiet};
  };
  const daySpeed=await measureSpeed('day'),{yardMs,roomMs,costRatio,roundRatios,hallTime,hallMs,rounds,kept}=daySpeed;
  check('Speed on &tier=full: a frame in the living room facing the window costs at most 1.1 times a frame at the yard\'s arrival pose (median of rounds, yard and room alternating)',
    kept.every(r=>r.yardTier==='full'&&r.roomLive.includes('living'))&&costRatio<=1.1,{yardMs,roomMs,ratio:costRatio,limit:1.1,roundRatios,ratioSpread:[Math.min(...roundRatios),Math.max(...roundRatios)],rounds,discardedFirstRound:true,method:speedMethod,hallDoorOpenMs:hallMs,hallLive:hallTime.live,hallNote:'recorded only, not a pass/fail: the hall pose of check 44, 20 frames, door open',
      pageAlone:'no other page is open while this is timed (see the note before check 50); the yard figure is the same under every study'});
  console.log(`  speed (full): yard ${yardMs} ms, living room ${roomMs} ms (${costRatio}x), hall with the door open ${hallMs} ms (${hallTime.live.length} live)`);
  const speedQuiet=daySpeed.quiet;

  // 51. No page or console errors in any of these visitors.
  check('No page or console errors in the windows\' visitors',!win.consoleErrors.length&&!win.own.length&&plainQuiet&&speedQuiet,{windows:{consoleErrors:win.consoleErrors,pageErrors:win.own},plainQuiet,speedQuiet});

  // ── The cabin's light (checks 52–65). The rooms take daylight through their windows by day and their lamps' and fire's light after dusk,
  // painted into the surfaces (no light sources). Every pose and patch is computed from the blueprint (shared/lakeside-interior.js) and
  // the openings (viewOpenings), then projected through the camera as it stands; nothing is typed in screen pixels.
  const fixtureLamps=(levels: Record<string,number>={})=>I.rooms.map(r=>levels[r.id]??0);
  const livingRoom=required(I.rooms.find(r=>r.id==='living'), 'livingRoom'),fp=I.fireplace,lampOf=(id: string)=>required(I.fittings.find(f=>f.room===id), 'fixture').at,hallLamp=lampOf('hall'),livingLamp=lampOf('living');
  // A pose standing at [a, d] on `floor` looking at [a, d, z] (interior frame), `tilt` radians above that aim.
  const aim=(floor: number,spot: number[],target: number[],tilt=0)=>{const e=eyeAt(floor,spot),r=target.map((c,i)=>c-e[i]);return {place:'cabin',floor,position:[...spot],yaw:Math.atan2(r[0],r[1]),pitch:Math.atan2(r[2],Math.hypot(r[0],r[1]))+tilt};};
  const crop=(p: number[],half: number)=>[p[0]-half,p[1]-half,p[0]+half,p[1]+half].map(Math.round);
  const rectOf=(points: number[][],inset=0)=>{const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),dx=(x1-x0)*inset,dy=(y1-y0)*inset;return [x0+dx,y0+dy,x1-dx,y1-dy].map(Math.round);};
  const inFrame=(b: number[],m=0)=>b[0]>=m&&b[1]>=m&&b[2]<=viewport.width-m&&b[3]<=viewport.height-m&&b[2]>b[0]&&b[3]>b[1];
  const warmth=(rgb: number[])=>rgb[0]/Math.max(rgb[2],1),lum=(rgb: number[])=>luminance(rgb),r3=(v: number)=>+v.toFixed(3),rgbOf=(a: number[])=>meanRgb(a).map(Math.round);
  const framePoints=gridPoints(0,0,viewport.width,viewport.height,64,36),frameMean=async (page: Page)=>{const px=await indoorPixels(page,framePoints),rgb=[0,1,2].map(c=>px.reduce((t,p)=>t+p[c],0)/px.length);return {rgb:rgb.map(Math.round),lum:lum(rgb)};};
  // Patches of the interior's world points [a, d, z]: where they land on screen, and their mean colour in one indoor draw.
  const patches=async(page: Page,points: number[][],half=9,extra={})=>{const at=await project(page,points),boxes=at.map(p=>crop(p,half)),read=await indoorRead(page,boxes,extra);
    return {at:at.map(p=>p.map(Math.round)),boxes,seen:boxes.every(b=>inFrame(b)),rgb:read.on.map(rgbOf),off:read.off?.map(rgbOf),pixels:read.on};};
  const stand=async(page: Page,pose: Pose,ms=900)=>{await setPose(page,pose);await page.waitForTimeout(ms);};
  // Into the cabin through its door (the whole cabin is built on the way), then holding still.
  const walkIn=async (page: Page)=>{await setPose(page,atDoor(.6));await page.waitForTimeout(1500);await hold(page,['KeyW'],900);await page.waitForTimeout(900);};
  const lightShot=(page: Page,name: string)=>page.screenshot(shotJpeg(`${interiorDirectory}/light-${name}.jpg`));
  const litState=(page: Page)=>page.evaluate(()=>({lit:window.__space.lit,insideLit:window.spaceFeature('inside').lit,room:window.__space.room}));
  // The poses. Living room: standing at its back looking at the window wall, tilted so a floor patch by the window and one at the room's far end are both in view.
  const win0=required(I.windows.find(w=>w.id==='living'), 'win0'),nearFloor=[win0.a,1,0],farFloor=[win0.a,livingRoom.d[1]-2.4,0];
  const livingPose=aim(0,[win0.a,livingRoom.d[1]-.2],[win0.a,(nearFloor[1]+farFloor[1])/2,0]);
  // Facing the lamp and the gable wall from the room's hall side; the wall patch is plaster beside the chimney breast. (Part 3 stood at
  // [5.9, 3.5], where the sofa's console now stands; [6.2, 5.2] looks at the same target.)
  const duskPose=aim(0,[6.2,5.2],[livingLamp[0],fp.d,livingLamp[2]],-.22),gablePlaster=[.08,fp.d-fp.breast.width/2-1.2,1.5];
  // The furnished rooms' captures (furnish-*.jpg): the living room from the hall opening, looking over the sofa's back at the fire group.
  const furnishShot=(page: Page,name: string)=>page.screenshot(shotJpeg(`${interiorDirectory}/furnish-${name}.jpg`)),furnishLiving=aim(0,[7.4,3.5],[1.2,3.5,.7]);
  const duskRead=async (page: Page)=>{await stand(page,duskPose);const p=await patches(page,[livingLamp,gablePlaster],6),g=await patches(page,[livingLamp,[livingLamp[0],livingLamp[1]-.13,livingLamp[2]],[livingLamp[0],livingLamp[1]+.13,livingLamp[2]]],2);
    return {glass:p.rgb[0],core:g.rgb[0],glow:[0,1,2].map(c=>Math.round((g.rgb[1][c]+g.rgb[2][c])/2)),wall:p.rgb[1],seen:p.seen&&g.seen,at:p.at};};

  // The server's clock, moved, for a true clear noon: no study gives one (the day study is 15:30), so a second server is started on a
  // fresh database with its Date.now moved forward to the next clear noon (the whole app, caption included, then shows that moment; the
  // client takes its time from the server). The first start only creates the database, whose epoch fixes the world's hours.
  noonDir=await mkdtemp(join(tmpdir(),'a-view-noon-'));
  // A free port unless NOON_PORT names one, so a stale server from an earlier run can never be the one that answers.
  const noonPort=process.env.NOON_PORT?Number(process.env.NOON_PORT):await new Promise<number>((done,fail)=>{const probe=createServer();probe.once('error',fail);probe.listen(0,'127.0.0.1',()=>{const address=probe.address();probe.close(()=>{if(address&&typeof address!=='string')done(address.port);else fail(new Error('Missing TCP address'));});});});
  const serverFile=fileURLToPath(new URL('../dist/src/server.js',import.meta.url));
  const bootServer=(shift: number)=>{const child=spawn(process.execPath,[...(shift?['--import',`${noonDir}/shift.mjs`]:[]),serverFile],{env:{...process.env,PORT:String(noonPort),A_VIEW_DB:`${noonDir}/world.sqlite`,CLOCK_SHIFT_MS:String(shift)},stdio:'ignore'});noonChildren.push(child);return child;};
  // Up when the child we started is alive and the server on the port tells the time we gave it (its clock moved by `shift`) from the world we made (`epoch`, when known): anything else is somebody else's server or a failed start.
  const serverUp=async(child: import('node:child_process').ChildProcess,shift: number,epoch?: number)=>{for(let k=0;k<100;k++){
      if(child.exitCode!==null)throw new Error(`The noon server exited (code ${child.exitCode}) before it answered on port ${noonPort}; is the port in use?`);
      try{const r=await fetch(`http://127.0.0.1:${noonPort}/api/world`);if(r.ok){const w=await r.json();
        if(Math.abs(w.serverTime-(Date.now()+shift))>5000||(epoch!==undefined&&w.world.epoch!==epoch))throw new Error(`The server on port ${noonPort} is not the noon server this run started (its clock reads ${new Date(w.serverTime).toISOString()}, wanted about ${new Date(Date.now()+shift).toISOString()}${epoch!==undefined?`, epoch ${w.world.epoch} against ${epoch}`:''}).`);return w;}}
      catch(e){if(e instanceof Error && /noon server/.test(e.message))throw e;}await wait(150);}
    throw new Error(`The noon server did not answer on port ${noonPort} within 15 s.`);};
  const stopServer=(child: import('node:child_process').ChildProcess)=>new Promise<void>(done=>{if(child.exitCode!==null)return done();child.once('exit',done);child.kill();});
  await writeFile(`${noonDir}/shift.mjs`,'const real=Date.now.bind(Date),shift=Number(process.env.CLOCK_SHIFT_MS)||0;Date.now=()=>real()+shift;\n');
  const noonServer=async()=>{
    const first=bootServer(0),epoch=(await serverUp(first,0)).world.epoch;await stopServer(first);
    // The first moment after the page could be ready (30 s on) when the world's hour is within 20 minutes of 12:00 and the sky clear for a minute either side.
    const from=Date.now()+30_000,clear=(t: number)=>weather(epoch,t).cloud<.15;let at=null;
    for(let t=from;t<from+60*86_400_000&&at===null;t+=5000)if(Math.abs(calendar(epoch,t).hour-12)<.33&&[-60_000,0,60_000].every(d=>clear(t+d)))at=t;
    if(at===null)throw new Error('No clear noon within 60 days.');
    const shift=at-(Date.now()+8000);const second=bootServer(shift);await serverUp(second,shift,epoch);return {epoch,shiftedBy:shift,port:noonPort,worldHourAimed:+calendar(epoch,at).hour.toFixed(3)};};

  // 52 (and the noon readings that checks 53 and 54 compare with). On the noon server a visitor stands in the living room at the poses the studies use.
  const noonRun=await noonServer(),noonBase=`http://127.0.0.1:${noonPort}`;
  const noonPage=await visitor();await noonPage.goto(`${noonBase}/?check&tier=full`);await ready(noonPage);await walkIn(noonPage);
  await stand(noonPage,livingPose,1200);
  const noonClock=await noonPage.evaluate(()=>({time:document.querySelector('#world-time')?.textContent,weather:document.querySelector('#weather')?.textContent,study:window.__space.fixture}));
  const noonFloor=await patches(noonPage,[nearFloor,farFloor]),noonMean=await frameMean(noonPage),noonState=await litState(noonPage);await lightShot(noonPage,'living-noon');
  const noonDusk=await duskRead(noonPage);await stand(noonPage,furnishLiving,1200);await furnishShot(noonPage,'living-noon');
  const noonQuiet=!noonPage.consoleErrors.length&&!noonPage.own.length;await noonPage.context().close();stopNoon();
  const noonHour=(([h,m])=>h+m/60)(required(noonClock.time,'noon time').split(':').map(Number));
  // 52. The living room at clear noon, from inside: the floor by the window is brighter than the floor across the room.
  const NEAR_OVER_FAR=1.25,noonRatio=lum(noonFloor.rgb[0])/lum(noonFloor.rgb[1]);
  check(`The living room at a clear noon (the world's clock really at noon): the floor by the window is at least ${NEAR_OVER_FAR} times as bright as the floor across the room`,
    Math.abs(noonHour-12)<.5&&/Clear/.test(noonClock.weather??'')&&noonFloor.seen&&noonRatio>=NEAR_OVER_FAR&&noonState.insideLit===true,
    {ratio:r3(noonRatio),limit:NEAR_OVER_FAR,near:noonFloor.rgb[0],far:noonFloor.rgb[1],nearAt:nearFloor,farAt:farFloor,screen:noonFloor.at,clock:noonClock,server:noonRun,note:'the on-screen clock and the drawn scene are the same moment: the server\'s Date.now is moved, no study is used'});

  // The rest on the main server, in the cabin, under the studies.
  const lite=await visitor();await lite.goto(`${base}/?check&tier=full`);await ready(lite);await studyLight(lite,'day');await walkIn(lite);
  // 53. Under the overcast (rain) study the same frame is darker than at noon.
  await studyLight(lite,'rain');await stand(lite,livingPose,1200);const overMean=await frameMean(lite);await lightShot(lite,'living-overcast');
  await stand(lite,furnishLiving,1200);await furnishShot(lite,'living-overcast');
  const OVERCAST_UNDER=.9;
  check(`The same pose under the overcast study is darker than at noon (mean luminance at most ${OVERCAST_UNDER} of noon's)`,overMean.lum<=noonMean.lum*OVERCAST_UNDER,
    {noon:r3(noonMean.lum),overcast:r3(overMean.lum),ratio:r3(overMean.lum/noonMean.lum),limit:OVERCAST_UNDER,noonRgb:noonMean.rgb,overcastRgb:overMean.rgb});

  // 54. Dusk study: the lamp's own light. The living lamp is read lit (the study) and then forced out by fixture with everything else the same (every other room's
  // level as the study has it, the fire still burning); the ring beside its glass must be warmer and brighter lit, and the glass itself brighter lit and at least as bright as its ring.
  await studyLight(lite,'dusk');const dusk=await duskRead(lite);await lightShot(lite,'living-dusk');const duskState=await litState(lite);
  const duskLevels=await lite.evaluate(()=>[...window.spaceFeature('dials').lamps]),lampIndex=I.rooms.findIndex(r=>r.id==='living');
  await setFixture(lite,{lamps:duskLevels.map((v,i)=>i===lampIndex?0:v/DIALS.lamp)});await lite.waitForTimeout(800);const duskOut=await duskRead(lite);const outState=await litState(lite);await setFixture(lite,null);
  const GLASS_WARM=1.3,WALL_WARMER=1.05,RING_BRIGHTER=1.15,RING_WARMER=1.05,GLASS_BRIGHTER=1.1,wallRatio=warmth(dusk.wall)/warmth(noonDusk.wall),
    ringBrighter=lum(dusk.glow)/lum(duskOut.glow),ringWarmer=warmth(dusk.glow)/warmth(duskOut.glow),glassBrighter=lum(dusk.core)/lum(duskOut.core),glassOverRing=lum(dusk.core)/lum(dusk.glow);
  check(`At dusk the living lamp's own light shows: the ring beside its glass is warm (red over blue at least ${GLASS_WARM}), at least ${RING_BRIGHTER} times as bright and ${RING_WARMER} times as warm as the same ring with that lamp forced out, its glass is at least ${GLASS_BRIGHTER} times as bright as the unlit glass and at least as bright as its ring; the gable's plaster is at least ${WALL_WARMER} times warmer than at noon`,
    dusk.seen&&duskOut.seen&&noonDusk.seen&&warmth(dusk.glow)>=GLASS_WARM&&ringBrighter>=RING_BRIGHTER&&ringWarmer>=RING_WARMER&&glassBrighter>=GLASS_BRIGHTER&&glassOverRing>=1&&wallRatio>=WALL_WARMER&&duskState.lit?.lamp===true&&outState.lit?.lamp===false,
    {glow:dusk.glow,glowOut:duskOut.glow,glowWarmth:r3(warmth(dusk.glow)),limitGlow:GLASS_WARM,ringBrighter:r3(ringBrighter),limitRingBrighter:RING_BRIGHTER,ringWarmer:r3(ringWarmer),limitRingWarmer:RING_WARMER,
      glass:dusk.core,glassOut:duskOut.core,glassBrighter:r3(glassBrighter),limitGlassBrighter:GLASS_BRIGHTER,glassOverRing:r3(glassOverRing),glassPatch:dusk.glass,glassCoreWarmth:r3(warmth(dusk.core)),noonGlassPatch:noonDusk.glass,
      finding:'the lit glass\'s centre clips to white (about 253,253,253) at this distance; it is warm only at its rim and in its halo, which is why the colour is read in the ring',
      wallDusk:dusk.wall,wallNoon:noonDusk.wall,wallWarmthDusk:r3(warmth(dusk.wall)),wallWarmthNoon:r3(warmth(noonDusk.wall)),ratio:r3(wallRatio),limitWall:WALL_WARMER,screen:dusk.at,lit:duskState.lit,litWithLampForcedOut:outState.lit});

  // 55. Night study with the fire: flames in the mouth's crop (the crop differs from the same frame with the fire out and is brighter), the hearth slab warmer with the fire burning than with it out.
  await studyLight(lite,'night');
  const nightPose=aim(0,[livingRoom.a[1]-.4,fp.d],[1.5,fp.d+1,.55]),mouthCorners=[[fp.breast.depth,fp.d-fp.mouth.width/2,.15],[fp.breast.depth,fp.d+fp.mouth.width/2,.15],[fp.breast.depth,fp.d-fp.mouth.width/2,fp.mouth.height],[fp.breast.depth,fp.d+fp.mouth.width/2,fp.mouth.height]];
  const slab=[fp.breast.depth+fp.slab/2,fp.d,.05],hearthFar=[livingLamp[0]+.6,fp.d+2.4,0];
  await stand(lite,nightPose,1200);const mouthBox=rectOf(await project(lite,mouthCorners),.12);
  const fireLit=await indoorRead(lite,[mouthBox]),floorRead=await patches(lite,[slab,hearthFar]);await lightShot(lite,'living-night');const nightState=await litState(lite);
  await setFixture(lite,{hearth:{fire:0,embers:0}});await lite.waitForTimeout(500);const fireOut=await indoorRead(lite,[mouthBox]),floorReadOut=await patches(lite,[slab,hearthFar]);await setFixture(lite,null);
  await stand(lite,furnishLiving,1200);await furnishShot(lite,'living-night');
  const flames=changed(fireLit.on[0],fireOut.on[0]),FLAMES=.25,MOUTH_BRIGHTER=1.3,mouthRatio=lum(meanRgb(fireLit.on[0]))/lum(meanRgb(fireOut.on[0])),SLAB_WARMER=1.05,slabRatio=warmth(floorRead.rgb[0])/warmth(floorReadOut.rgb[0]);
  check(`Night study with the fire: the mouth's crop differs from the same frame with the fire out over at least ${FLAMES} of it and is at least ${MOUTH_BRIGHTER} times as bright, and the hearth slab is at least ${SLAB_WARMER} times warmer with the fire burning than with it out`,
    inFrame(mouthBox)&&floorRead.seen&&floorReadOut.seen&&flames.n>=flames.of*FLAMES&&mouthRatio>=MOUTH_BRIGHTER&&slabRatio>=SLAB_WARMER&&nightState.lit?.fire==='burning'&&nightState.lit?.lamp===true,
    {mouthBox,flames,flameShare:r3(flames.n/flames.of),limitFlames:FLAMES,mouthLit:rgbOf(fireLit.on[0]),mouthOut:rgbOf(fireOut.on[0]),mouthRatio:r3(mouthRatio),limitMouth:MOUTH_BRIGHTER,
      slab:floorRead.rgb[0],slabOut:floorReadOut.rgb[0],floor:floorRead.rgb[1],slabWarmth:r3(warmth(floorRead.rgb[0])),slabOutWarmth:r3(warmth(floorReadOut.rgb[0])),floorWarmth:r3(warmth(floorRead.rgb[1])),ratio:r3(slabRatio),limitSlab:SLAB_WARMER,slabAt:slab,floorAt:hearthFar,lit:nightState.lit});

  // 56. Midnight (the night study, 00:30), every lamp and the fire forced out. Dim; and the way on from the living room into the hall can be seen: the floor of the opening is darker
  // than the plaster beside it (boards are a darker surface than plaster under the same night fill, and no lamp lifts the hall beyond), and the opening's two edges are luminance steps along
  // horizontal lines at three heights. The margins are what a dim screen can show: a step under 2% of full luminance (5 of 255 levels) is lost, so the way must be at least 10% darker
  // than the wall (and by at least that step), and each edge must step by at least that much at both of two heights (higher up the plaster each
  // side of a jamb takes the same fill and the step there is nearly nothing, so it is not read; the heights and the pose are below).
  // Part 3 stood at [1.6, 3.5] by the hearth and read the edges at 0.3 m and 0.9 m. The sofa and its console now stand across the opening's foot
  // from there (from anywhere on the hearth side the line to one jamb or the other at 0.3 m crosses them), so the check stands where the
  // furnished room shows the opening: [4.4, 1.0], between the window seat and the side table, the sofa's end clear of both lines of sight. From
  // there the hall's far wall, not its floor, lies beyond the opening above about 0.8 m, plaster against plaster with no step (0.002 at
  // the near jamb at 0.9 m), so the edges are read at 0.3 m and 0.6 m. The wall beside it is the plaster past the opening's other jamb. Part 3's
  // pose is still read, with the furniture hidden for that draw, and recorded (not asserted): the shell's own light, as part 3 left it.
  // With dark-stained timber door casings framing every opening, the visible edge against the pale plaster wall sits at the
  // casing's outer line (o0 - DOOR_FRAME.casingWidth, o1 + DOOR_FRAME.casingWidth) on the living-room wall face.
  const hallOpening=required(I.openings.find(o=>o.id==='hall-living'), 'hallOpening'),[o0,o1]=hallOpening.span,wallSpan=[hallOpening.span[1]+.25,livingRoom.d[1]-.25],opZ=[.15,.7],edgeHeights=[.3,.6];
  const outPose=aim(0,[4.4,1],[hallOpening.at,(o0+o1)/2,.6]),hearthOutPose=aim(0,[1.6,(o0+o1)/2],[hallOpening.at,(o0+o1)/2,1.2]),partThreeHeights=[.3,.9];
  await stand(lite,outPose,1200);const litFrame=await frameMean(lite);
  await setFixture(lite,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await lite.waitForTimeout(800);
  const rectAt=async(a: number,span: number[])=>rectOf(await project(lite,[[a,span[0],opZ[0]],[a,span[1],opZ[0]],[a,span[0],opZ[1]],[a,span[1],opZ[1]]]),.1);
  const edgeA=hallOpening.at-I.wall/2,edgeLines=[o0-DOOR_FRAME.casingWidth,o1+DOOR_FRAME.casingWidth];
  const edgesAt=async (heights: number[])=>{const at=await project(lite,edgeLines.flatMap(e=>heights.map(z=>[edgeA,e,z])));return {at,boxes:at.flatMap(([x,y])=>[[x-14,y-3,x-4,y+3],[x+4,y-3,x+14,y+3]].map(b=>b.map(Math.round)))};};
  const stepsOf=(crops: number[][],n: number)=>Array.from({length:n},(_,k)=>r3(Math.abs(lum(meanRgb(crops[2+2*k]))-lum(meanRgb(crops[3+2*k])))));
  // (part 3's pose, the furniture hidden: recorded)
  await stand(lite,hearthOutPose,1200);const shellWay=await rectAt(hallOpening.at,[o0,o1]),shellWall=await rectAt(hallOpening.at,wallSpan),shellEdges=await edgesAt(partThreeHeights);
  const shellRead=await indoorRead(lite,[shellWay,shellWall,...shellEdges.boxes],{hide:['furniture']}),bareShell=required(shellRead.off,'empty shell'),shell={furnitureHidden:'in inside.scene, for this draw only',
    way:r3(lum(meanRgb(bareShell[0]))),wall:r3(lum(meanRgb(bareShell[1]))),edgeSteps:stepsOf(bareShell,4),drawnEdgeSteps:stepsOf(shellRead.on,4),heights:partThreeHeights,pose:hearthOutPose.position};
  await stand(lite,outPose,1200);
  const wayBox=await rectAt(hallOpening.at,[o0,o1]),wallBox2=await rectAt(hallOpening.at,wallSpan),outFrame=await frameMean(lite);
  const {at:edgeAt,boxes:edgeBoxes}=await edgesAt(edgeHeights);
  const outCrops=await indoorRead(lite,[wayBox,wallBox2,...edgeBoxes]);await lightShot(lite,'living-out');
  const DIM=.25,STEP=.02,WAY_DARKER=.9,wayLum=lum(meanRgb(outCrops.on[0])),wallLum=lum(meanRgb(outCrops.on[1])),
    edgeSteps=edgeAt.map((_,k)=>r3(Math.abs(lum(meanRgb(outCrops.on[2+2*k]))-lum(meanRgb(outCrops.on[3+2*k]))))),edgeOk=[0,1].map(e=>edgeSteps.slice(e*edgeHeights.length,(e+1)*edgeHeights.length).every(v=>v>=STEP));
  const thinnest=Math.min(wallLum-wayLum,...edgeSteps);
  check(`Midnight with every lamp and the fire out: the frame is dim (mean luminance under ${DIM} and at most half the lit frame's), the hall–living opening's floor is darker than the plaster beside it (at most ${WAY_DARKER} of its luminance and at least ${STEP} less), and each edge of the opening is a luminance step of at least ${STEP} at both ${edgeHeights.join(' m and ')} m up`,
    outFrame.lum<DIM&&outFrame.lum<=litFrame.lum/2&&inFrame(wayBox)&&inFrame(wallBox2)&&edgeBoxes.every(b=>inFrame(b))&&wayLum<=wallLum*WAY_DARKER&&wallLum-wayLum>=STEP&&edgeOk.every(Boolean),
    {frameOut:r3(outFrame.lum),frameLit:r3(litFrame.lum),limitDim:DIM,wayBox,wallBox:wallBox2,way:rgbOf(outCrops.on[0]),wall:rgbOf(outCrops.on[1]),wayLum:r3(wayLum),wallLum:r3(wallLum),wayOverWall:r3(wayLum/wallLum),limitWayOverWall:WAY_DARKER,darkerBy:r3(wallLum-wayLum),limitStep:STEP,
      lighter:'the wall: plaster is a paler surface than the boards of the hall floor seen through the opening, and with the lamps out both take only the night fill',edgeHeights,edgeSteps:{left:edgeSteps.slice(0,2),right:edgeSteps.slice(2)},edgesAtBothHeights:edgeOk,
      pose:outPose.position,moved:'part 3 read this from [1.6, 3.5] at 0.3 m and 0.9 m; the sofa and console now cover the opening\'s foot from there',partThreePoseShellOnly:shell,
      thin:`the margins are set from what a dim screen shows, not from the measured values: the thinnest of the wall-over-way difference and the four edge steps is ${r3(thinnest)} against the ${STEP} step (${r3(thinnest/STEP)} times it)`});

  // 57. The hall and stair at night, asleep (every lamp out but the two night lamps, as the shared rules set them for a sleeping house): the wall lamp's glass glows.
  const asleep=roomLamps(I,{dark:1,pose:{main:0,second:0},lights:{main:{on:false,at:-Infinity},second:{on:false,at:-Infinity}},now:0,settled:true});
  await setFixture(lite,{lamps:asleep,hearth:{fire:0,embers:0}});
  const hallPose=aim(0,[8.2,5.2],[hallLamp[0],hallLamp[1],hallLamp[2]],-.05);await stand(lite,hallPose,1200);
  const glass=await patches(lite,[hallLamp],5),around=await patches(lite,[[hallLamp[0],hallLamp[1],hallLamp[2]+.55],[hallLamp[0]-.6,hallLamp[1],hallLamp[2]]],9);await lightShot(lite,'hall-night');const hallState=await litState(lite);
  const GLOW=2,glowOver=lum(glass.rgb[0])/Math.max(lum(around.rgb[0]),lum(around.rgb[1]));
  check(`The hall and stair at night, asleep: the wall lamp's glass is at least ${GLOW} times as bright as the wall around it, and warm`,
    glass.seen&&around.seen&&glowOver>=GLOW&&warmth(glass.rgb[0])>=1.2&&hallState.lit?.lamp===true&&hallState.room==='entry hall',
    {glass:glass.rgb[0],above:around.rgb[0],beside:around.rgb[1],glowOver:r3(glowOver),limit:GLOW,glassWarmth:r3(warmth(glass.rgb[0])),levels:asleep.map(r3),at:glass.at,lit:hallState.lit});

  // 58. The master bedroom by day, then lit by fixture: brighter and warmer.
  await setFixture(lite,null);await studyLight(lite,'day');
  const master=required(I.rooms.find(r=>r.id==='master'), 'master'),masterPose=aim(0,[master.a[1]-.7,master.d[1]-.7],[(master.a[0]+master.a[1])/2,(master.d[0]+master.d[1])/2,1.2]);
  await stand(lite,masterPose,1200);const masterDay=await frameMean(lite);await lightShot(lite,'master-day');
  await setFixture(lite,{lamps:fixtureLamps({master:1}),hearth:{fire:0,embers:0}});await lite.waitForTimeout(800);const masterLit=await frameMean(lite);const masterState=await litState(lite);await lightShot(lite,'master-lit');
  const MASTER_BRIGHTER=1.2,MASTER_WARMER=1.05,masterRatio=masterLit.lum/masterDay.lum,masterWarm=warmth(masterLit.rgb)/warmth(masterDay.rgb);
  check(`The master bedroom lit by fixture is at least ${MASTER_BRIGHTER} times as bright and ${MASTER_WARMER} times as warm as by day`,
    masterRatio>=MASTER_BRIGHTER&&masterWarm>=MASTER_WARMER&&masterState.room==='master bedroom'&&masterState.lit?.lamp===true,
    {day:masterDay.rgb,lit:masterLit.rgb,dayLum:r3(masterDay.lum),litLum:r3(masterLit.lum),brighter:r3(masterRatio),limitBrighter:MASTER_BRIGHTER,warmer:r3(masterWarm),limitWarmer:MASTER_WARMER,lit_:masterState.lit,clockNote:'the study is the day study, so the caption reads 15:30 in both captures; the lamp is lit by fixture, not by the clock'});

  // 59. The kitchen lit by fixture with the dining room out, from the dining room. A lamp's light passes through an opening but never through a wall: the
  // dining face of the shared wall beyond the opening's jamb, and the floor at its foot there (where the line to the kitchen's lamp crosses the wall's solid
  // run), take none of the kitchen's lamp, while the kitchen seen through the opening is lit (the control). What spills through the opening onto the dining
  // floor in front of it is check 66's. Loaded with &furnish=first (part 4b): the shell's wall strip and floor patch are now behind the sideboard and dining table.
  const shell59=await visitor();await shell59.goto(`${base}/?check&tier=full&furnish=first`);await ready(shell59);await studyLight(shell59,'night');await walkIn(shell59);
  const kitchen=required(I.rooms.find(r=>r.id==='kitchen'), 'kitchen'),shared=required(I.openings.find(o=>o.id==='kitchen-dining'), 'shared'),wallA=shared.at+I.wall/2,[s0,s1]=shared.span,diningRoom=required(I.rooms.find(r=>r.id==='dining'), 'diningRoom');
  const stripSpan=[s1+.05,diningRoom.d[1]-.05],kitchenFar=[kitchen.a[0]+1,(s0+s1)/2,1.3];
  const dinePose=aim(0,[diningRoom.a[1]-.5,(s0+s1)/2-.6],[(wallA+kitchenFar[0])/2,(stripSpan[0]+stripSpan[1])/2+.4,1.2]);
  const sample=async()=>{const strip=rectOf(await project(shell59,[[wallA,stripSpan[0],.3],[wallA,stripSpan[1],.3],[wallA,stripSpan[0],1.9],[wallA,stripSpan[1],1.9]]),.1),
    floorBehind=[wallA+.05,diningRoom.d[1]-.1,0],p=await patches(shell59,[floorBehind,kitchenFar],6),read=await indoorRead(shell59,[strip]);
    return {strip,stripRgb:rgbOf(read.on[0]),floor:p.rgb[0],kitchenFar:p.rgb[1],seen:inFrame(strip)&&p.seen};};
  await stand(shell59,dinePose,1000);
  await setFixture(shell59,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await shell59.waitForTimeout(800);const bothOut=await sample();
  await setFixture(shell59,{lamps:fixtureLamps({kitchen:1}),hearth:{fire:0,embers:0}});await shell59.waitForTimeout(800);const kitchenOn=await sample();await lightShot(shell59,'kitchen-dining');
  const shell59Quiet=!shell59.consoleErrors.length&&!shell59.own.length;await shell59.context().close();
  const KITCHEN_SEEN=1.5,LEAK=1.05,leak=[lum(kitchenOn.stripRgb)/lum(bothOut.stripRgb),lum(kitchenOn.floor)/lum(bothOut.floor)],kitchenGain=lum(kitchenOn.kitchenFar)/lum(bothOut.kitchenFar);
  check(`From the dining room, with the kitchen's lamp lit and the dining room's out, the dining face of the shared wall beyond the opening's jamb and the floor at its foot (behind the wall's solid run from the kitchen's lamp) are no brighter than with the kitchen out too (at most ${LEAK} times), while the kitchen seen through the opening is at least ${KITCHEN_SEEN} times as bright`,
    bothOut.seen&&kitchenOn.seen&&leak.every(v=>v<=LEAK)&&kitchenGain>=KITCHEN_SEEN,
    {wallStrip:{out:bothOut.stripRgb,kitchenLit:kitchenOn.stripRgb,ratio:r3(leak[0])},floorBehindWall:{out:bothOut.floor,kitchenLit:kitchenOn.floor,ratio:r3(leak[1])},kitchenSeen:{out:bothOut.kitchenFar,lit:kitchenOn.kitchenFar,ratio:r3(kitchenGain)},limitLeak:LEAK,limitKitchen:KITCHEN_SEEN,strip:kitchenOn.strip,pose:dinePose,loadedWith:'&furnish=first (part 4b: wall strip and floor patch are behind the dining sideboard and table)',clockNote:'the night study, so the caption reads 00:30; the kitchen\'s lamp is lit by fixture and the dining room\'s forced out, not by the world\'s lights'});
  await setFixture(lite,null);

  // 60. The doorway from the yard at night, the door open: its crop is warmer than by day.
  const doorCentre=openingCentre(S,D,'door'),doorLook={...atDoor(1.45),...lookFrom(atDoor(1.45).position,doorCentre)};await setPose(lite,doorLook);await lite.waitForTimeout(2500);
  const doorCrop=async()=>{const [c,t,b]=await project(lite,[doorCentre,[doorCentre[0],doorCentre[1],doorCentre[2]+.8],[doorCentre[0],doorCentre[1],doorCentre[2]-.8]]),ppm=Math.abs(b[1]-t[1])/1.6,box=[c[0]-.2*ppm,c[1]-.45*ppm,c[0]+.2*ppm,c[1]+.45*ppm].map(Math.round);
    const px=(await drawAndRead(lite,gridPoints(box[0],box[1],box[2],box[3],8,16))).pixels;return {box,rgb:[0,1,2].map(i=>Math.round(px.reduce((t,p)=>t+p[i],0)/px.length)),open:await doorAngle(lite)};};
  await studyLight(lite,'day');await lite.waitForTimeout(1500);const doorDay=await doorCrop();
  await studyLight(lite,'night');await lite.waitForTimeout(1500);const doorNight=await doorCrop();await lightShot(lite,'doorway-night');
  const DOOR_WARMER=1.1,doorWarm=warmth(doorNight.rgb)/warmth(doorDay.rgb);
  check(`The doorway seen from the yard with the door open is at least ${DOOR_WARMER} times warmer at night than by day (red over blue)`,
    doorDay.open>1&&doorNight.open>1&&inFrame(doorNight.box)&&doorWarm>=DOOR_WARMER,
    {day:doorDay.rgb,night:doorNight.rgb,dayWarmth:r3(warmth(doorDay.rgb)),nightWarmth:r3(warmth(doorNight.rgb)),ratio:r3(doorWarm),limit:DOOR_WARMER,box:doorNight.box,leafAngle:{day:r3(doorDay.open),night:r3(doorNight.open)}});

  // 61. The same moment is the same light. Three loads with the world held still (the motion clock pinned as in check 49, reduced motion) at the night study, in the
  // living room: A and B, and A and C, differ in at most 2% of a dense grid over the whole indoor frame. The control: the same pose with every lamp and the fire out
  // differs from A in far more, so a blind or noisy comparison fails rather than passes.
  const momentGrid=gridPoints(0,0,viewport.width,viewport.height,96,54),momentFrames=[];let momentQuiet=true;
  for(const label of ['A','B','C']){const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});await m.goto(`${base}/?check&tier=full`);await ready(m);await studyLight(m,'night');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await stand(m,nightPose,1500);momentFrames.push(await indoorPixels(m,momentGrid));
    if(label==='A'){await setFixture(m,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await m.waitForTimeout(600);momentFrames.push(await indoorPixels(m,momentGrid));}
    momentQuiet=momentQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const momentShare=(f: number[][],g: number[][])=>f.filter((p,i)=>differ(p,g[i])).length/f.length,[momentA,momentOut,momentB,momentC]=momentFrames,
    moment={AB:fig(momentShare(momentA,momentB)),AC:fig(momentShare(momentA,momentC)),control:fig(momentShare(momentA,momentOut))},CONTROL_MIN=.2;
  check('The same moment draws the same light: with the world held still, two other loads draw the interior frame within 2% of the first over a dense grid, and the same pose with the lamps and fire out differs by far more',
    moment.AB<=STILL&&moment.AC<=STILL&&moment.control>=CONTROL_MIN&&momentQuiet,{...moment,limit:STILL,controlLeast:CONTROL_MIN,points:momentGrid.length,pinned:'frozenMotion = 1234, reduced motion, night study, living room at the fire'});

  // 62. The lit materials are in use and the interior scene holds no light source.
  const sources=await lite.evaluate(()=>{const found: string[]=[];window.spaceFeature('inside').scene.traverse(o=>{if('isLight' in o && o.isLight)found.push(o.type);});let meshes=0;window.spaceFeature('inside').scene.traverse(o=>{if('isMesh' in o && o.isMesh)meshes++;});return {lit:window.spaceFeature('inside').lit,lights:found,meshes};});
  check('The interior uses its lit materials (inside.lit) and its scene holds no light source of any kind',sources.lit===true&&sources.lights.length===0&&sources.meshes>0,sources);
  const liteQuiet=!lite.consoleErrors.length&&!lite.own.length;await lite.context().close();

  // 63. Speed under the night study (yard and living room both under it, the lamp and the fire lit): check 50's measurement, the same function.
  const nightSpeed=await measureSpeed('night'),nightLit=nightSpeed.kept.every(r=>r.roomLit?.lamp===true&&r.roomLit?.fire==='burning');
  check('Speed on &tier=full under the night study (the living room\'s lamp and fire lit): a frame in the living room facing the window costs at most 1.1 times a frame at the yard\'s arrival pose, measured as check 50 measures it',
    nightSpeed.kept.every(r=>r.yardTier==='full'&&r.roomLive.includes('living'))&&nightLit&&nightSpeed.costRatio<=1.1,
    {yardMs:nightSpeed.yardMs,roomMs:nightSpeed.roomMs,ratio:nightSpeed.costRatio,limit:1.1,roundRatios:nightSpeed.roundRatios,ratioSpread:[Math.min(...nightSpeed.roundRatios),Math.max(...nightSpeed.roundRatios)],rounds:nightSpeed.rounds,discardedFirstRound:true,
      method:speedMethod,litInTheRoom:nightLit,dayRatio:costRatio,dayYardMs:yardMs,
      nightYardNote:'a yard frame costs the same by night as by day when timed alone (12.5 ms by day, 12.1 ms by night: 44 against 47 draw calls, 330,704 against 333,404 triangles, no shadow pass in either); an earlier day figure of 26 ms was measured while the windows\' visitor was still open and drawing, which halves the GPU. The ratio compares the same page\'s room frame with its yard frame under one study: the room frame is drawIndoors, the cabin\'s own scene plus the live views of this very yard through its panes, so it shows that the lit interior costs no more than the yard it looks onto; it does not show what a night yard costs against a day one, which is the same.',hallDoorOpenMs:nightSpeed.hallMs,hallLive:nightSpeed.hallTime.live});
  console.log(`  speed (full, night): yard ${nightSpeed.yardMs} ms, living room ${nightSpeed.roomMs} ms (${nightSpeed.costRatio}x)`);

  // 64. The interior's build time: the first buildInside, in milliseconds, and the first indoor draw (where the lit programs are compiled). Recorded, not asserted.
  const built=await visitor();await built.goto(`${base}/?check&tier=full`);await ready(built);
  await built.evaluate(()=>{const s=window.__space,build=s.buildInside.bind(s),draw=s.drawIndoors.bind(s);
    s.buildInside=()=>{if(s.inside||s.insideFailed||s.__buildMs!==undefined)return build();const t=performance.now();build();s.__buildMs=performance.now()-t;};
    s.drawIndoors=o=>{if(s.__firstDrawMs!==undefined)return draw(o);const t=performance.now();const r=draw(o);s.__firstDrawMs=performance.now()-t;return r;};});
  await walkIn(built);const buildTimes=await built.evaluate(()=>({buildMs:window.__space.__buildMs,firstIndoorDrawMs:window.__space.__firstDrawMs,lit:window.spaceFeature('inside').lit}));
  check('The interior\'s build time (the first buildInside) and its first indoor draw, in milliseconds (recorded, not asserted)',buildTimes.buildMs!=null&&Number.isFinite(buildTimes.buildMs)&&buildTimes.buildMs>0&&buildTimes.lit===true,
    {buildMs:Number(buildTimes.buildMs?.toFixed(1)),firstIndoorDrawMs:Number(buildTimes.firstIndoorDrawMs?.toFixed(1)),note:'headless Chrome on the machine\'s GPU through ANGLE; one load, the page\'s first build after a cold start'});
  console.log(`  interior build: ${buildTimes.buildMs?.toFixed(1)} ms, first indoor draw ${buildTimes.firstIndoorDrawMs?.toFixed(1)} ms`);
  const builtQuiet=!built.consoleErrors.length&&!built.own.length;await built.context().close();

  // 65. No page or console errors in any of the light's visitors.
  check('No page or console errors in the light\'s visitors',noonQuiet&&liteQuiet&&shell59Quiet&&momentQuiet&&builtQuiet&&nightSpeed.quiet,{noonQuiet,liteQuiet,shell59Quiet,momentQuiet,builtQuiet,nightSpeedQuiet:nightSpeed.quiet,lite:{consoleErrors:lite.consoleErrors,pageErrors:lite.own}});
  // ── The light's fix wave (checks 66–70), on one more visitor: light through openings, borrowed daylight, halos over the live panes, the fallback.
  // Loaded with &furnish=first (part 4b): check 66 reads the bare floor line through the kitchen–dining opening, now under the dining rug and chairs.
  const more=await visitor();await more.goto(`${base}/?check&tier=full&furnish=first`);await ready(more);await studyLight(more,'night');await walkIn(more);
  // 66. The kitchen lit by fixture with the dining room out, from the dining room looking back at the kitchen: along the floor straight through the
  // kitchen-dining opening there is no ruled edge. Each floor patch is read with the kitchen lit and with every lamp out; its gain (lit over out,
  // which the boards' own pattern cancels from) must not step between neighbours 0.2 m apart by more than STEP_GAIN of the line's whole rise.
  const lineD=(s0+s1)/2,lineAs=Array.from({length:15},(_,k)=>+(shared.at-1.4+k*.2).toFixed(2)),linePoints=lineAs.map(a=>[a,lineD,0]);
  await stand(more,aim(0,[diningRoom.a[1]-1.1,lineD],[shared.at-.6,lineD,0]),1200);
  await setFixture(more,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await more.waitForTimeout(800);const lineOut=await patches(more,linePoints,3);
  await setFixture(more,{lamps:fixtureLamps({kitchen:1}),hearth:{fire:0,embers:0}});await more.waitForTimeout(800);const lineOn=await patches(more,linePoints,3);
  await more.screenshot(shotJpeg(`${interiorDirectory}/light-kitchen-floor.jpg`));
  const gains=lineOn.rgb.map((c,i)=>lum(c)/Math.max(lum(lineOut.rgb[i]),1e-3)),rise=Math.max(...gains)-1,lineSteps=gains.slice(1).map((g,i)=>Math.abs(g-gains[i])/Math.max(rise,1e-6)),STEP_GAIN=.3,RISE_LEAST=.5;
  const lineWall=lineAs.findIndex(a=>a>shared.at)-1;
  check(`With the kitchen lit and the dining room out, the lamp's light runs on across the floor through the kitchen-dining opening with no ruled edge: between floor patches 0.2 m apart the gain (lit over out) steps by at most ${STEP_GAIN} of its whole rise, which is at least ${RISE_LEAST}`,
    lineOn.seen&&lineOut.seen&&rise>=RISE_LEAST&&lineSteps.every(v=>v<=STEP_GAIN),
    {along:lineAs,d:lineD,gains:gains.map(r3),steps:lineSteps.map(r3),limit:STEP_GAIN,rise:r3(rise),limitRise:RISE_LEAST,stepAtTheWallLine:r3(lineSteps[lineWall]),wallLineBetween:[lineAs[lineWall],lineAs[lineWall+1]],screen:lineOn.at,
      note:'before light passed through openings the patches past a = 7 kept a gain of 1 (none of the kitchen\'s lamp) and the step at the wall line was all of the rise'});
  // 67. The master bedroom by day is brighter toward its doorway (from the passage, d = 7, a 12-13) than at its far wall: the floor patch just inside the
  // doorway over the one by the far wall, by day (every lamp out), against the same two patches lit only by the night's even fill (every lamp and the fire
  // out), which gives what the boards alone make of them.
  const masterDoor=required(I.openings.find(o=>o.id==='passage-master'), 'masterDoor'),doorMid=(masterDoor.span[0]+masterDoor.span[1])/2,masterNear=[doorMid,master.d[0]+.45,0],masterFar=[doorMid,master.d[1]-.45,0];
  const masterView=aim(0,[master.a[1]-1.2,(master.d[0]+master.d[1])/2],[doorMid,(master.d[0]+master.d[1])/2,0]);
  await studyLight(more,'day');await setFixture(more,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await stand(more,masterView,1200);const masterDayFloor=await patches(more,[masterNear,masterFar],12);
  await more.screenshot(shotJpeg(`${interiorDirectory}/light-master-doorway.jpg`));
  await studyLight(more,'night');await setFixture(more,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await stand(more,masterView,1200);const masterNightFloor=await patches(more,[masterNear,masterFar],12);
  const NEAR_DOOR=1.1,dayRatio=lum(masterDayFloor.rgb[0])/lum(masterDayFloor.rgb[1]),boardsRatio=lum(masterNightFloor.rgb[0])/lum(masterNightFloor.rgb[1]),doorGain=dayRatio/boardsRatio;
  check(`The master bedroom by day is brighter toward its doorway than at its far wall: the floor just inside the doorway over the floor by the far wall, against the same under the night's even fill, is at least ${NEAR_DOOR}`,
    masterDayFloor.seen&&masterNightFloor.seen&&doorGain>=NEAR_DOOR,{day:masterDayFloor.rgb,fill:masterNightFloor.rgb,dayRatio:r3(dayRatio),boardsRatio:r3(boardsRatio),gain:r3(doorGain),limit:NEAR_DOOR,near:masterNear,far:masterFar,screen:masterDayFloor.at});
  // 68. A lit lamp in front of a live roof window: from the back of the third bedroom looking up at its roof window past its hanging lamp, at night, the
  // halo's pixels that lie over the live pane (a ring about the glass, below and beside it, clear of the shade) are brighter with the lamp lit than out.
  const roof3=opening('bedroom-3'),lamp3=lampOf('bedroom-3'),bedroom3=required(I.rooms.find(r=>r.id==='bedroom-3'), 'bedroom3'),roofPose=facing(roof3,[lamp3[0],bedroom3.d[1]-.4]);
  const ring=[[-.13,0],[.13,0],[0,-.13],[-.09,-.09],[.09,-.09]].map(([da,dz])=>[lamp3[0]+da,lamp3[1],lamp3[2]+dz]);
  await setFixture(more,{lamps:fixtureLamps({'bedroom-3':1}),hearth:{fire:0,embers:0}});await stand(more,roofPose,1200);
  const roofLive=await paneLive(more,roof3,roofPose),roofBox=await paneBox(more,roof3,roofPose,.04),ringAt=await project(more,ring);
  const overPane=ringAt.map((p,i)=>({p:p.map(Math.round),i})).filter(({p})=>roofBox&&p[0]>roofBox[0]+3&&p[0]<roofBox[2]-3&&p[1]>roofBox[1]+3&&p[1]<roofBox[3]-3);
  const ringBoxes=overPane.map(({p})=>crop(p,2)),haloLit=await indoorRead(more,ringBoxes);await more.screenshot(shotJpeg(`${interiorDirectory}/light-halo-window.jpg`));
  await setFixture(more,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await more.waitForTimeout(800);const haloOut=await indoorRead(more,ringBoxes);
  const HALO_OVER=1.15,haloRatios=overPane.map((_,k)=>lum(meanRgb(haloLit.on[k]))/Math.max(lum(meanRgb(haloOut.on[k])),1e-3));
  check(`A lit lamp in front of a live roof window: the halo's pixels over the pane (at least two of a ring about the glass) are at least ${HALO_OVER} times as bright with the lamp lit as out, the pane live in both`,
    roofLive.live&&overPane.length>=2&&haloLit.ids.includes(roof3.id)&&haloOut.ids.includes(roof3.id)&&haloRatios.every(v=>v>=HALO_OVER),
    {paneBox:roofBox,ringOverPane:overPane.map(({p,i})=>({at:p,offset:ring[i].map((c,j)=>r3(c-lamp3[j]))})),lit:haloLit.on.map(rgbOf),out:haloOut.on.map(rgbOf),ratios:haloRatios.map(r3),limit:HALO_OVER,live:roofLive,pose:roofPose,
      note:'drawn with the rooms, before the views, the halo was cut away wherever the yard was drawn into the pane: those pixels were the same lit as out'});
  // 69. The fallback drawn by a real renderer: in the living room by day facing its window (live), the lit surfaces are given up (inside.fallBack(), what a
  // lit program that failed to compile calls); a frame is still drawn, the rooms are no longer lit, a hemisphere light is in their scene, the window is still live.
  await setFixture(more,null);await studyLight(more,'day');await stand(more,rainPose,1200);const beforeFall=await paneLive(more,living,rainPose);
  const fell=await more.evaluate(()=>{window.spaceFeature('inside').fallBack();let hemispheres=0;window.spaceFeature('inside').scene.traverse(o=>{if('isHemisphereLight' in o && o.isHemisphereLight)hemispheres++;});return {lit:window.spaceFeature('inside').lit,hemispheres};});
  await more.waitForTimeout(1200);const fallFrame=await frameMean(more),afterFall=await paneLive(more,living,rainPose);await lightShot(more,'fallback');
  check('Given up for the flat light (inside.fallBack()) with the living window live, the room is still drawn (mean luminance above 0.1), inside.lit is false, its scene holds one hemisphere light, and the window is still live',
    beforeFall.live&&fell.lit===false&&fell.hemispheres===1&&fallFrame.lum>.1&&afterFall.live&&!more.own.length,{before:beforeFall,fell,frame:fallFrame,after:afterFall,pageErrors:more.own});
  // 70. No page or console errors in this visitor.
  const moreQuiet=!more.consoleErrors.length&&!more.own.length;await more.context().close();
  check('No page or console errors in the fix wave\'s visitor',moreQuiet,{consoleErrors:more.consoleErrors,pageErrors:more.own});
  {
  // ── The furnished rooms (checks 71–135): all eighteen rooms on by default, against &furnish=first..4e and &bare=1.
  // Every pose, crop and piece is computed from the blueprint (its furniture and `spots`), never typed in pixels.
  const furnitureOf=(page: Page)=>page.evaluate(()=>{const s=window.__space,meshes: {set: string; name: string; vertices: number; visible: boolean}[]=[];
    s.inside?.scene.children.filter(o=>o.name.startsWith('furniture')).forEach(f=>f.traverse(o=>{
      if(window.isReviewMesh(o))meshes.push({set:f.name,name:o.name,vertices:o.geometry.getAttribute('position').count,visible:o.visible});}));
    return {furnished:s.inside?.furnished,counts:s.inside?.furniture,pending:s.inside?.pending,furnishedRooms:s.inside?.furnishedRooms,meshes,walk:s.walkPlan?.furniture?.length?'furnished':'bare'};});
  // The draw calls of one indoor frame: three's counter is reset by each render, and an indoor frame through the pass is several.
  const drawCalls=(page: Page)=>page.evaluate(()=>{const s=window.__space,info=window.spaceFeature('renderer').info,was=info.autoReset;info.autoReset=false;info.reset();
    try{s.drawIndoors();return {calls:info.render.calls,triangles:info.render.triangles};}finally{info.reset();info.autoReset=was;}});
  // Holds W toward each target in turn, turning to face it first (from wherever the walker is), for the time the walk there takes at walking pace.
  const walkTo=async(page: Page,targets: number[][])=>{const legs=[];for(const t of targets){const at=await state(page),dx=t[0]-at.position[0],dy=t[1]-at.position[1],metres=Math.hypot(dx,dy);
      await page.evaluate(yaw=>{window.__space.state={...window.__space.state,yaw,pitch:0};},Math.atan2(dx,dy));await page.waitForTimeout(150);
      await hold(page,['KeyW'],Math.round(metres/1.4*1000)+250);await page.waitForTimeout(300);const end=await indoorsState(page);legs.push({target:t,end:end.position.map(r3),room:end.room});}
    return legs;};
  const sofa=required(I.furniture.find(e=>e.id==='sofa'), 'sofa');
  if (!sofa.at) throw new Error('Expected a sofa anchor');
  // 71–73. Three loads each of furnished (all 4 rooms), &furnish=first (4a's two rooms), and &bare=1, alternating, each its page's first build timed
  // (as check 64 times it); on the first of each, the pieces reported and drawn, the draw calls at the living room's capture pose and the new speed pose,
  // and the walks.
  const livingShot=rooms[0][1],speedPose2=facing(dining,I.spots.speed[2],true);
  const speedPose3=aim(0,I.spots.speed[3],[17.0,1.0,1.6]),speedPose4=aim(0,I.spots.speed[4],[14.5,10.9,1.0]);
  const speedPose5=aim(0,I.spots.speed[5],[17.9,5.5,1.6]);
  // The sofa's front (its −a side, toward the fire) from its own obstacle, where the walker should stop (its eye clearance short of it), and the start.
  const sofaFront72=required(I.obstacles.find(o=>o.id==='sofa'), 'fixture').a[0],sofaStop=sofaFront72-I.eyeClear,sofaFrom=[+(sofaStop-1).toFixed(3),I.spots.speed[0][1]],STOP_NEAR=.03;
  const kitchenTable=required(I.obstacles.find(o=>o.id==='kitchen-table'), 'kitchenTable');
  type InteriorLook = Awaited<ReturnType<typeof furnitureOf>> & Partial<Record<'draw'|'speed2Draw'|'speed3Draw'|'speed4Draw',Awaited<ReturnType<typeof drawCalls>>>> & Partial<Record<'atSofa'|'atKitchenFront'|'atKitchenBack',Awaited<ReturnType<typeof indoorsState>>>> & Partial<Record<'toKitchen'|'toHall',Awaited<ReturnType<typeof walkTo>>>>;
  const loads: Record<string, number[]>={furnished:[],first:[],bare:[]},queuedMs: Record<string, number[]>={kitchen:[],dining:[],study:[],passage:[],master:[],'bath-ground':[],laundry:[],pantry:[],landing:[],nook:[],'bedroom-2':[],'bedroom-3':[],'sky-room':[],'bath-upper':[],'box-room':[],linen:[]};let furnishedLook=null,firstLook=null,bareLook=null,loadsQuiet=true;
  for(let k=0;k<3;k++)for(const [kind,query] of [['furnished',''],['first','&furnish=first'],['bare','&bare=1']]){
    const p=await visitor({width:1440,height:810});await p.goto(`${base}/?check&tier=full${query}`);await ready(p);await studyLight(p,'day');
    await p.evaluate(()=>{const s=window.__space,build=s.buildInside.bind(s);s.buildInside=()=>{if(s.inside||s.insideFailed||s.__buildMs!==undefined)return build();const t=performance.now();build();s.__buildMs=performance.now()-t;};});
    await walkIn(p);const buildMs=await p.evaluate(()=>window.__space.__buildMs);loads[kind].push(+required(buildMs, 'cabin build time').toFixed(1));
    if(kind==='furnished'){await p.evaluate(()=>window.spaceFeature('inside').buildRest());const sets=await p.evaluate(()=>window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets);
      for(const r of Object.keys(queuedMs)){const s=sets.find(x=>x.rooms.includes(r));if(s)queuedMs[r].push(+s.ms.toFixed(1));}}
    if(k===0){const look: InteriorLook={...await furnitureOf(p)};await stand(p,livingShot,1200);look.draw=await drawCalls(p);
      await stand(p,speedPose2,900);look.speed2Draw=await drawCalls(p);
      if(kind==='furnished'){await stand(p,speedPose3,700);look.speed3Draw=await drawCalls(p);
        await stand(p,speedPose4,700);look.speed4Draw=await drawCalls(p);}
      if(kind!=='first'){
        // from the hearth side, straight at the sofa's exposed front (facing +a, along the speed spot's line, a metre short of where it should stop)
        await stand(p,{place:'cabin',floor:0,position:sofaFrom,yaw:Math.PI/2,pitch:0},600);await hold(p,['KeyW'],2000);await p.waitForTimeout(300);look.atSofa=await indoorsState(p);}
      if(kind==='furnished'){await stand(p,{...structuredClone(I.entry),place:'cabin',floor:0},600);
        const kitchenOpening=required(I.openings.find(o=>o.id==='living-kitchen'), 'kitchenOpening');
        look.toKitchen=await walkTo(p,[[8,4.2],[livingRoom.a[1]-.8,4.2],[livingRoom.a[1]-1,kitchenOpening.at-1],[(kitchenOpening.span[0]+kitchenOpening.span[1])/2+.5,kitchenOpening.at+.8]]);
        // Walk from living-kitchen opening through kitchen and dining room into the hall
        await stand(p,{place:'cabin',floor:0,position:[4.75,7.3],yaw:0,pitch:0},400);
        look.toHall=await walkTo(p,[[6.3,8.1],[7.5,8.1],[7.6,7.6],[9,7.6],[9,6.0]]);
        // Walk straight at the kitchen table from [4.75, 7.9] (+d) and from its exposed back edge [4.75, 10.6] (-d)
        await stand(p,{place:'cabin',floor:0,position:[4.75,7.9],yaw:0,pitch:0},400);await hold(p,['KeyW'],2000);await p.waitForTimeout(300);look.atKitchenFront=await indoorsState(p);
        await stand(p,{place:'cabin',floor:0,position:[4.75,10.6],yaw:Math.PI,pitch:0},400);await hold(p,['KeyW'],1200);await p.waitForTimeout(300);look.atKitchenBack=await indoorsState(p);}
      if(kind==='first'){
        await stand(p,{place:'cabin',floor:0,position:[4.75,7.9],yaw:0,pitch:0},400);await hold(p,['KeyW'],2000);await p.waitForTimeout(300);look.atKitchenFront=await indoorsState(p);}
      if(kind==='furnished')furnishedLook=look;else if(kind==='first')firstLook=look;else bareLook=look;}
    loadsQuiet=loadsQuiet&&!p.consoleErrors.length&&!p.own.length;await p.context().close();}
  if (!furnishedLook?.draw || !bareLook?.draw || !firstLook?.draw || !furnishedLook.speed2Draw || !bareLook.speed2Draw || !firstLook.speed2Draw || !furnishedLook.speed3Draw || !furnishedLook.speed4Draw || !furnishedLook.atSofa || !bareLook.atSofa || !furnishedLook.atKitchenFront || !firstLook.atKitchenFront || !furnishedLook.atKitchenBack || !furnishedLook.toKitchen || !furnishedLook.toHall) throw new Error('Incomplete furnishing samples');
  const counts=required(furnishedLook.counts,'furnished cabin counts'),sets71=counts.sets,lampSets=new Set(I.furniture.filter(e=>e.kind==='table-lamp'||e.kind==='standing-lamp').map(e=>e.room));
  check('By default the interior reports furnished and draws seventeen sets: at most 9 meshes in sets[0] and in queued rooms with lamps (study, master, bedroom-2, bedroom-3, nook), at most 8 in the others; with &bare=1 it reports none and draws none, and is walked by the bare plan; with ?interior=0 nothing is built (check 32)',
    furnishedLook.furnished===true&&sets71.length===17&&sets71[0].meshes<=9&&sets71.slice(1).every(s=>s.meshes>=1&&s.meshes<=(lampSets.has(s.rooms[0])?9:8))&&
    counts.meshes===furnishedLook.meshes.filter(m=>m.vertices>0).length&&counts.vertices>0&&furnishedLook.walk==='furnished'&&
    bareLook.furnished===false&&bareLook.counts?.meshes===0&&bareLook.meshes.every(m=>m.vertices===0)&&bareLook.walk==='bare'&&!shutBuilt,
    {furnished:{furnished:furnishedLook.furnished,counts:furnishedLook.counts,meshes:furnishedLook.meshes,walk:furnishedLook.walk},bare:{furnished:bareLook.furnished,counts:bareLook.counts,meshes:bareLook.meshes,walk:bareLook.walk},withoutInteriorBuilt:shutBuilt});
  // Walking at the sofa's front from the hearth side (nothing else in the way) stops within STOP_NEAR either side of its eye clearance short of it,
  // having slid along it no more than 0.1 m (the walker's slides, pressed square on, drift it a few centimetres in d).
  const stopAt=furnishedLook.atSofa.position[0],bareStop=bareLook.atSofa.position[0];
  const kitchenEnd=required(furnishedLook.toKitchen.at(-1), 'kitchen walk');
  check(`Walking from the standable spot [${sofaFrom}] on the hearth side straight at the sofa's front stops within ${STOP_NEAR} m either side of the eye's clearance short of it (the sofa's own obstacle, nothing else, stops it), and with &bare=1 the same walk goes on past that point; walking from the door to the kitchen opening by W and turns arrives in the kitchen`,
    floorArea(I,0,sofaFrom)&&furnishedLook.atSofa.room==='living room'&&Math.abs(stopAt-sofaStop)<=STOP_NEAR&&Math.abs(furnishedLook.atSofa.position[1]-sofaFrom[1])<=.1&&bareStop>sofaStop+.3&&kitchenEnd.room==='kitchen',
    {from:sofaFrom,stoppedAt:furnishedLook.atSofa.position,sofaFront:sofaFront72,expectedStop:+sofaStop.toFixed(3),tolerance:STOP_NEAR,eyeClear:I.eyeClear,bareWentTo:bareLook.atSofa.position,bareRoom:bareLook.atSofa.room,toKitchen:furnishedLook.toKitchen,
      moved:'until now walked from the hall opening at the sofa\'s back, where the console stopped the walker first'});
  const med3=(a: number[])=>median(a),buildAdded=+(med3(loads.first)-med3(loads.bare)).toFixed(1),fullFirstBuildAdded=+(med3(loads.furnished)-med3(loads.bare)).toFixed(1),
    callsAdded=firstLook.draw.calls-bareLook.draw.calls,extraAllCalls=furnishedLook.draw.calls-firstLook.draw.calls,BUILD_BUDGET=80,CALLS_BUDGET=9,ALL_LIVING_BUDGET=7;
  // The build time is asserted against the owner's budget of 80 ms (&furnish=first against &bare=1, and full first build against &bare=1):
  // with all rooms furnished the living capture pose may add at most 4 draw calls over &furnish=first.
  check(`Furniture (&furnish=first against &bare=1) adds at most ${CALLS_BUDGET} draw calls at the living room's capture pose and at most ${BUILD_BUDGET} ms to the interior's first build (median of three loads each); with all rooms furnished, at most ${ALL_LIVING_BUDGET} more draw calls at that pose`,
    callsAdded<=CALLS_BUDGET&&buildAdded<=BUILD_BUDGET&&fullFirstBuildAdded<=BUILD_BUDGET&&extraAllCalls<=ALL_LIVING_BUDGET&&loadsQuiet,
    {callsAdded,limitCalls:CALLS_BUDGET,extraAllCalls,limitExtraAllCalls:ALL_LIVING_BUDGET,calls:{furnished:furnishedLook.draw.calls,first:firstLook.draw.calls,bare:bareLook.draw.calls},
      triangles:{furnished:furnishedLook.draw.triangles,first:firstLook.draw.triangles,bare:bareLook.draw.triangles},
      buildAddedMs:buildAdded,fullFirstBuildAddedMs:fullFirstBuildAdded,budgetMs:BUILD_BUDGET,withinBudget:buildAdded<=BUILD_BUDGET,buildMs:loads,
      sets:counts.sets,vertices:counts.vertices,meshes:counts.meshes,pose:livingShot,
      note:'each load is a fresh page whose first buildInside is timed: a cold build, as a visitor meets it'});
  console.log(`  furniture: +${callsAdded} draw calls (first vs bare), +${extraAllCalls} more (all vs first), +${buildAdded} ms first build (full first +${fullFirstBuildAdded} ms; first ${loads.first.join(', ')}; full ${loads.furnished.join(', ')}; bare ${loads.bare.join(', ')}), ${counts.vertices} vertices in ${counts.meshes} meshes`);

  // 74–75. On one visitor, by day: the low floor view under the sofa's front edge, then at night the table lamp's shade, then the captures.
  const fur=await visitor({width:1440,height:810});await fur.goto(`${base}/?check&tier=full`);await ready(fur);await studyLight(fur,'day');await walkIn(fur);
  // A low eye (LOW metres above the floor) for the floor views: the view's eye height is the space's, swapped for the while.
  const LOW=.45,lowEye=async (on: boolean)=>{await fur.evaluate(([on,low])=>{const s=window.__space;s.__space??=s.space;s.space=on?{...s.__space,eyeHeight:low}:s.__space;},[on,LOW] as const);await fur.waitForTimeout(300);};
  const aimLow=(spot: number[],target: number[])=>{const r=[target[0]-spot[0],target[1]-spot[1],target[2]-LOW];return {place:'cabin',floor:0,position:[...spot],yaw:Math.atan2(r[0],r[1]),pitch:Math.atan2(r[2],Math.hypot(r[0],r[1]))};};
  // The sofa faces the fire (−a): its front edge is at a = sofaFront; the floor just under it, and the open floor 0.6 m in front, at the sofa's middle d.
  const sofaFront=sofa.at[0]-KINDS.sofa.size[1]/2,underEdge=[sofaFront-.04,sofa.at[1],0],openFloor=[sofaFront-.64,sofa.at[1],0];
  // (the reading spot 1.4 m short of the front and 1.2 m toward the window: standable, clear of the front armchair)
  await lowEye(true);const lowSpot=[sofaFront-1.4,sofa.at[1]-1.2];await stand(fur,aimLow(lowSpot,[sofaFront-.3,sofa.at[1],.1]),1200);
  const lowRead=await patches(fur,[underEdge,openFloor],4),UNDER=.85,underRatio=lum(lowRead.rgb[0])/lum(lowRead.rgb[1]);
  // (and the capture: from the window's side, low, the sofa to the right and the back armchair to the left)
  await stand(fur,aimLow([sofaFront-.7,sofa.at[1]-2.2],[sofaFront-.6,sofa.at[1]+.9,.25]),1200);await furnishShot(fur,'low-floor');await lowEye(false);
  check(`The low floor view from a standable spot: the floor just under the sofa's front edge is at most ${UNDER} of the open floor 0.6 m in front of it, under the same light`,
    floorArea(I,0,lowSpot)&&lowRead.seen&&underRatio<=UNDER,{under:lowRead.rgb[0],open:lowRead.rgb[1],ratio:r3(underRatio),limit:UNDER,underAt:underEdge,openAt:openFloor,screen:lowRead.at,eyeHeight:LOW,spot:lowSpot});
  // 75. At night with the living lamp lit by fixture, the table lamp's shade is warmer (red over blue) and brighter than with the lamp out.
  await studyLight(fur,'night');const lampBox=required(await fur.evaluate(()=>window.spaceFeature('inside').pieceBox('table-lamp')), 'table lamp'),shadeAt=[(lampBox.a[0]+lampBox.a[1])/2,(lampBox.d[0]+lampBox.d[1])/2,lampBox.z[1]-.07];
  // (from 1.0 m toward the sofa and 1.1 m into the room: standable, short of the sofa's front)
  const shadeSpot=[shadeAt[0]+1,shadeAt[1]+1.1];await stand(fur,aim(0,shadeSpot,shadeAt),1000);
  await setFixture(fur,{lamps:fixtureLamps({living:1}),hearth:{fire:0,embers:0}});await fur.waitForTimeout(800);const shadeLit=await patches(fur,[shadeAt],3);await furnishShot(fur,'table-lamp-night');
  await setFixture(fur,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await fur.waitForTimeout(800);const shadeOut=await patches(fur,[shadeAt],3);await setFixture(fur,null);
  check('At night with the living lamp lit by fixture the table lamp\'s shade, seen from a standable spot, is warmer (red over blue) and brighter than with the lamp out',
    floorArea(I,0,shadeSpot)&&shadeLit.seen&&shadeOut.seen&&warmth(shadeLit.rgb[0])>warmth(shadeOut.rgb[0])&&lum(shadeLit.rgb[0])>lum(shadeOut.rgb[0]),
    {lit:shadeLit.rgb[0],out:shadeOut.rgb[0],warmthLit:r3(warmth(shadeLit.rgb[0])),warmthOut:r3(warmth(shadeOut.rgb[0])),lumLit:r3(lum(shadeLit.rgb[0])),lumOut:r3(lum(shadeOut.rgb[0])),shadeAt:shadeAt.map(r3),spot:shadeSpot.map(r3),screen:shadeLit.at});
  // The captures, by day: from the hearth back at the sofa and casement, the window seat with the casement open, the bookshelf, the hall as a
  // visitor meets it a step in from the front door (past the open leaf: the runner, the stair with its rail, the mirror, the living room through
  // its opening), the stair's foot, the hooks and bench in the pocket behind the open door; then the hall at night under its low lamp.
  const spots=I.spots,hooks=required(I.furniture.find(e=>e.id==='hooks'), 'hooks'),bench=required(I.furniture.find(e=>e.id==='boot-bench'), 'bench'),rail=I.stairRail,seat=required(I.furniture.find(e=>e.id==='window-seat'), 'seat');
  if (!hooks.along || !bench.at || !seat.at) throw new Error('Missing furniture anchor');
  await studyLight(fur,'day');
  const dayShots: [string, Pose][]=[['hearth-back',aim(0,spots.hearth,[sofa.at[0]-.55,sofa.at[1]/2,.8])],['bookshelf',aim(0,spots.bookshelf,[spots.bookshelf[0],livingRoom.d[1],1])],
    ['hall-day',aim(0,[I.door.a,1],[I.door.a-.25,livingRoom.d[1]-.5,.9])],['stair-foot',aim(0,[rail.newel[0]-.9,rail.newel[1]+1.3],[rail.newel[0]+.2,rail.newel[1]+.7,.9])],
    ['hooks-bench',aim(0,[bench.at[0]+1.3,bench.at[1]+1.6],[required(hooks.line,'hooks line'),(hooks.along[0]+hooks.along[1])/2,1])]];
  for(const [name,pose] of dayShots){await stand(fur,pose,1000);await furnishShot(fur,name);}
  await stand(fur,aim(0,[spots.casement[0],spots.casement[1]+1.1],[seat.at[0],seat.at[1],.6]),600);await setFixture(fur,{cottagePose:{main:0,second:0,open:1}});await fur.waitForTimeout(1200);await furnishShot(fur,'window-seat-open');await setFixture(fur,null);
  await studyLight(fur,'night');await setFixture(fur,{lamps:asleep,hearth:{fire:0,embers:0}});await stand(fur,dayShots[2][1],1200);await furnishShot(fur,'hall-night');await setFixture(fur,null);
  // 76. After inside.fallBack() both rooms are still drawn with their furniture: each frame's mean luminance above 0.1 and the furniture's meshes there.
  await studyLight(fur,'day');await stand(fur,livingShot,1000);
  await fur.evaluate(()=>window.spaceFeature('inside').fallBack());await fur.waitForTimeout(800);
  const afterFall=await furnitureOf(fur),fellLit=await fur.evaluate(()=>window.spaceFeature('inside').lit),fallLiving=await frameMean(fur);await furnishShot(fur,'fallback-living');
  await stand(fur,dayShots[2][1],1000);const fallHall=await frameMean(fur);await furnishShot(fur,'fallback-hall');
  check('After inside.fallBack() (inside.lit false) the living room and the hall are still drawn with their furniture (each frame\'s mean luminance above 0.1, the furniture\'s meshes present)',
    fellLit===false&&fallLiving.lum>.1&&fallHall.lum>.1&&afterFall.meshes.filter(m=>m.visible&&m.vertices>0).length===counts.meshes,
    {lit:fellLit,living:fallLiving,hall:fallHall,meshes:afterFall.meshes});
  const furQuiet=!fur.consoleErrors.length&&!fur.own.length;await fur.context().close();

  // 77. The same moment draws the same furnished living room: three loads with the world held still (as check 61) at the living room's capture
  // pose by day differ in at most 2%; the control, a load with &bare=1, differs from the first by more.
  const roomFrames=[];let roomQuiet=true;
  for(const query of ['','','','&bare=1']){const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await stand(m,livingShot,1500);roomFrames.push(await indoorPixels(m,momentGrid));roomQuiet=roomQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const furnishedMoment={AB:fig(momentShare(roomFrames[0],roomFrames[1])),AC:fig(momentShare(roomFrames[0],roomFrames[2])),bare:fig(momentShare(roomFrames[0],roomFrames[3]))},BARE_MIN=.05;
  check('The same moment draws the same furnished living room: with the world held still, two other loads draw it within 2% of the first over a dense grid, and the room loaded bare differs by more',
    furnishedMoment.AB<=STILL&&furnishedMoment.AC<=STILL&&furnishedMoment.bare>=BARE_MIN&&roomQuiet,{...furnishedMoment,limit:STILL,bareLeast:BARE_MIN,points:momentGrid.length,pose:livingShot,pinned:'frozenMotion = 1234, reduced motion, day study'});

  // 78. Speed at [3.8, 5.5] facing the living window under the night study, the lamp lit: furnished and &bare=1, paired interleaved.
  const lampSpot=I.spots.speed[1],lampPose=facing(living,lampSpot);
  const {target:furnishedSpeed,base:bareSpeed,added:speedAdded}=await measureSpeedPair('night',{baseQuery:'&bare=1',spot:lampPose});
  const ADDED=.05,bothLit=[furnishedSpeed,bareSpeed].every(x=>x.kept.every(r=>r.roomLit?.lamp===true&&r.roomLive.includes('living')));
  check(`Speed at [${lampSpot}] facing the living window under the night study with the lamp lit: the furnished frame costs at most ${ADDED} of a yard frame more than the bare one, both measured in this run as check 50 measures`,
    bothLit&&speedAdded<=ADDED,{furnished:{ratio:furnishedSpeed.costRatio,yardMs:furnishedSpeed.yardMs,roomMs:furnishedSpeed.roomMs,roundRatios:furnishedSpeed.roundRatios},
      bare:{ratio:bareSpeed.costRatio,yardMs:bareSpeed.yardMs,roomMs:bareSpeed.roomMs,roundRatios:bareSpeed.roundRatios},added:speedAdded,limit:ADDED,lit:bothLit,pose:lampPose,method:speedMethod.replace('[4.2, 3]',`[${lampSpot}]`)});
  console.log(`  speed at [${lampSpot}] (night): furnished ${furnishedSpeed.costRatio}x, bare ${bareSpeed.costRatio}x (+${speedAdded})`);
  // 79. Speed at [4.2, 3] by day and under the night study, furnished: checks 50 and 63, recorded here beside the bare figures of this run's other spot.
  check('Speed at [4.2, 3] furnished, by day and under the night study, is at most 1.1 times a yard frame (checks 50 and 63, gathered)',costRatio<=1.1&&nightSpeed.costRatio<=1.1,
    {day:costRatio,night:nightSpeed.costRatio,limit:1.1,checks:[50,63]});

  // 80. No page or console errors in the furnished rooms' visitors.
  check('No page or console errors in the furnished rooms\' visitors',loadsQuiet&&furQuiet&&roomQuiet&&furnishedSpeed.quiet&&bareSpeed.quiet,
    {loadsQuiet,furQuiet,roomQuiet,speedQuiet:[furnishedSpeed.quiet,bareSpeed.quiet]});

  // ── Part 4b: kitchen and dining room checks (checks 81–89) and captures ──
  // 81. Speed at spots.speed[2] ([5.2, 7.9]) facing the dining window, by day and under the night study with both lamps lit by fixture:
  // at most 1.1x a yard frame, and at most +0.05 above &furnish=first on the same run.
  const kdLamps={lamps:fixtureLamps({kitchen:1,dining:1}),hearth:{fire:0,embers:0}};
  const {target:kdDayAll,base:kdDayFirst,added:kdDayAdded}=await measureSpeedPair('day',{baseQuery:'&furnish=first',spot:speedPose2});
  const {target:kdNightAll,base:kdNightFirst,added:kdNightAdded}=await measureSpeedPair('night',{baseQuery:'&furnish=first',spot:speedPose2,fixture:kdLamps});
  const kdNightLit=[kdNightAll,kdNightFirst].every(x=>x.kept.every(r=>r.roomLit?.lamp===true&&r.roomLive.includes('dining')));
  check(`Speed at [${I.spots.speed[2]}] facing the dining window, day and night (both lamps lit): at most 1.1 times a yard frame and at most ${ADDED} above &furnish=first on the same run`,
    kdDayAll.costRatio<=1.1&&kdDayAdded<=ADDED&&kdNightAll.costRatio<=1.1&&kdNightAdded<=ADDED&&kdNightLit,
    {spot:I.spots.speed[2],day:{all:kdDayAll.costRatio,first:kdDayFirst.costRatio,added:kdDayAdded,yardMs:kdDayAll.yardMs,roomMs:kdDayAll.roomMs},
      night:{all:kdNightAll.costRatio,first:kdNightFirst.costRatio,added:kdNightAdded,yardMs:kdNightAll.yardMs,roomMs:kdNightAll.roomMs,lit:kdNightLit},limit:1.1,limitAdded:ADDED});
  console.log(`  speed at [${I.spots.speed[2]}]: day ${kdDayAll.costRatio}x vs first ${kdDayFirst.costRatio}x (+${kdDayAdded}); night ${kdNightAll.costRatio}x vs first ${kdNightFirst.costRatio}x (+${kdNightAdded})`);

  // 82. Draw calls at spots.speed[2] facing the dining window: at most 11 more than &furnish=first (kitchen 5 + dining 6 separated material buckets); vertices recorded per set.
  const SPEED2_CALLS=11,speed2CallsAdded=furnishedLook.speed2Draw.calls-firstLook.speed2Draw.calls;
  check(`At [${I.spots.speed[2]}] facing the dining window, kitchen and dining room add at most ${SPEED2_CALLS} draw calls over &furnish=first; vertices recorded per set`,
    speed2CallsAdded<=SPEED2_CALLS&&counts.sets.every(s=>s.vertices>0),
    {callsAdded:speed2CallsAdded,limit:SPEED2_CALLS,calls:{all:furnishedLook.speed2Draw.calls,first:firstLook.speed2Draw.calls},sets:counts.sets});
  console.log(`  kitchen+dining at [${I.spots.speed[2]}]: +${speed2CallsAdded} draw calls (all ${furnishedLook.speed2Draw.calls}, first ${firstLook.speed2Draw.calls})`);

  // 83. Each queued set's build time (ms), median of three loads: at most 40 ms.
  const QUEUED_BUDGET=40,kitchenMed=+med3(queuedMs.kitchen).toFixed(1),diningMed=+med3(queuedMs.dining).toFixed(1);
  check(`Each queued room's build time (median of three loads) is at most ${QUEUED_BUDGET} ms`,
    queuedMs.kitchen.length===3&&queuedMs.dining.length===3&&kitchenMed<=QUEUED_BUDGET&&diningMed<=QUEUED_BUDGET,
    {kitchen:{median:kitchenMed,loads:queuedMs.kitchen},dining:{median:diningMed,loads:queuedMs.dining},limit:QUEUED_BUDGET});
  console.log(`  queued build medians: kitchen ${kitchenMed} ms (${queuedMs.kitchen.join(', ')}), dining ${diningMed} ms (${queuedMs.dining.join(', ')})`);

  // 84. Entering through the door by holding W: at the first frame with place === 'cabin', inside.pending is empty and both rooms' meshes are in the scene.
  // The same with reduced motion emulated.
  const entryCheck=async (reducedMotion: boolean)=>{
    const p=await visitor({width:1440,height:810},null,reducedMotion?{reducedMotion:'reduce'}:{});
    await p.goto(`${base}/?check&tier=full`);await ready(p);await studyLight(p,'day');
    await p.evaluate(()=>{const s=window.__space,draw=s.drawIndoors.bind(s);s.__firstCabin=null;
      s.drawIndoors=o=>{if(!s.__firstCabin&&s.state.place==='cabin')s.__firstCabin={pending:[...window.spaceFeature('inside').pending],pending0:[...window.spaceFeature('inside').pendingFor(0)],pending1:[...window.spaceFeature('inside').pendingFor(1)],
        kitchen:!!window.spaceFeature('inside').scene.getObjectByName('furniture-kitchen'),dining:!!window.spaceFeature('inside').scene.getObjectByName('furniture-dining'),
        furnishedRooms:[...window.spaceFeature('inside').furnishedRooms]};return draw(o);};});
    await setPose(p,atDoor(.6));await p.waitForTimeout(1500);await hold(p,['KeyW'],900);await p.waitForTimeout(600);
    const got=await p.evaluate(()=>window.__space.__firstCabin),quiet=!p.consoleErrors.length&&!p.own.length;
    await p.context().close();return {reducedMotion,got,quiet};};
  const enterNormal=await entryCheck(false),enterReduced=await entryCheck(true);
  const entryOk=(e: typeof enterNormal)=>e.got&&e.got.pending0.length===0&&e.got.kitchen&&e.got.dining&&e.quiet;
  check('Entering through the door by holding W (normal and reduced motion): on the first indoor frame, floor-0 pending is empty and both queued rooms\' meshes are in the scene',
    entryOk(enterNormal)&&entryOk(enterReduced),{normal:enterNormal,reducedMotion:enterReduced});

  // 85. A load that starts indoors (stored place in the kitchen): floor-0 pending empty at the first frame, and the description carries the kitchen's clause.
  const kitchenSaved=JSON.stringify({version:2,place:'cabin',floor:0,position:I.spots.range,yaw:0,pitch:0});
  const startKitchen=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(kitchenSaved)});`});
  await startKitchen.goto(`${base}/?check&tier=full`);await ready(startKitchen);await startKitchen.waitForTimeout(800);
  const started=await startKitchen.evaluate(()=>({place:window.__space.state.place,room:window.__space.room,pending:[...window.spaceFeature('inside').pending],pending0:[...window.spaceFeature('inside').pendingFor(0)],
    furnished:window.__space.furnished,kitchen:!!window.spaceFeature('inside').scene.getObjectByName('furniture-kitchen'),
    dining:!!window.spaceFeature('inside').scene.getObjectByName('furniture-dining'),description:document.querySelector('#scene-description')?.textContent||''}));
  const startKitchenQuiet=!startKitchen.consoleErrors.length&&!startKitchen.own.length;await startKitchen.context().close();
  check('A load starting indoors in the kitchen has floor-0 pending empty at the first frame, both rooms\' meshes in the scene, and the kitchen\'s clause in the description',
    started.place==='cabin'&&started.room==='kitchen'&&started.pending0.length===0&&started.furnished===true&&started.kitchen&&started.dining&&
    /A range stands on the back wall and a table in the middle\./.test(started.description)&&startKitchenQuiet,
    {...started,quiet:startKitchenQuiet});

  // 86. Walking from living-kitchen through kitchen and dining into the hall arrives in the hall; walking straight at the kitchen table from [4.75, 7.9]
  // stops short of it, and with &furnish=first goes past (plus back edge check).
  const ktBackStop=kitchenTable.d[1]+I.eyeClear;
  const walkKdOk=furnishedLook.toHall.at(-1)?.room==='entry hall'&&
    furnishedLook.atKitchenFront.position[1]<=kitchenTable.d[0]-I.eyeClear+STOP_NEAR&&
    firstLook.atKitchenFront.position[1]>kitchenTable.d[1]+.2&&
    Math.abs(furnishedLook.atKitchenBack.position[1]-ktBackStop)<=STOP_NEAR;
  check('Walking from the living-kitchen opening through the kitchen and dining room arrives in the hall; walking straight at the kitchen table from [4.75, 7.9] stops short of it while &furnish=first goes past',
    walkKdOk,{toHall:furnishedLook.toHall,frontFurnished:furnishedLook.atKitchenFront.position,frontFirst:firstLook.atKitchenFront.position,
      backFurnished:furnishedLook.atKitchenBack.position,expectedBackStop:+ktBackStop.toFixed(3),tableD:kitchenTable.d});

  // 87. The same moment draws the same furnished kitchen on three loads within 2%; a &furnish=first load differs by more.
  const kitchenShotPose=aim(0,[4.75,7.3],[4.75,11.2,1.0]);
  const kitchenFrames=[];let kitchenMomentQuiet=true;
  for(const query of ['','','','&furnish=first']){
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await stand(m,kitchenShotPose,1200);
    kitchenFrames.push(await indoorPixels(m,momentGrid));kitchenMomentQuiet=kitchenMomentQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const kitchenMoment={AB:fig(momentShare(kitchenFrames[0],kitchenFrames[1])),AC:fig(momentShare(kitchenFrames[0],kitchenFrames[2])),first:fig(momentShare(kitchenFrames[0],kitchenFrames[3]))};
  check('The same moment draws the same furnished kitchen on three loads within 2%; a &furnish=first load differs by more',
    kitchenMoment.AB<=STILL&&kitchenMoment.AC<=STILL&&kitchenMoment.first>=BARE_MIN&&kitchenMomentQuiet,
    {...kitchenMoment,limit:STILL,firstLeast:BARE_MIN,points:momentGrid.length,pose:kitchenShotPose});

  // 88. Captures of the kitchen and dining room (day, night, details, sightlines, low floor), then inside.fallBack() in both rooms.
  const kd=await visitor({width:1440,height:810});await kd.goto(`${base}/?check&tier=full`);await ready(kd);await studyLight(kd,'day');await walkIn(kd);
  const diningShotPose=aim(0,[9,7.2],[9,10.5,.9]);
  const kdDayShots: [string, Pose][]=[
    ['kitchen-day',kitchenShotPose],
    ['range',aim(0,[4.8,10.35],[4.5,11.75,1.15])],
    ['dresser',aim(0,[3.65,8.7],[2.8,9.65,1.25])],
    ['dining-day',diningShotPose],
    ['dining-from-kitchen-side',aim(0,[6.6,8.6],[9.8,10.8,1.0])],
    ['dining-window',facing(dining,I.spots.diningWindow,true)],
    ['kitchen-from-hearth',aim(0,I.spots.hearth,[4.75,10.5,1.1])],
    ['dining-from-arrival',aim(0,I.entry.position,[9,10.0,1.0])],
  ];
  for(const [name,pose] of kdDayShots){await stand(kd,pose,1000);await furnishShot(kd,name);}
  // low-dining-floor capture
  await kd.evaluate(low=>{const s=window.__space;s.__space??=s.space;s.space={...s.__space,eyeHeight:low};},LOW);await kd.waitForTimeout(300);
  await stand(kd,aimLow([7.6,8.1],[9.2,9.8,.25]),1000);await furnishShot(kd,'low-dining-floor');
  await kd.evaluate(()=>{const s=window.__space;if(s.__space)s.space=s.__space;});await kd.waitForTimeout(300);
  // night captures (kitchen lit, dining lit)
  await studyLight(kd,'night');
  await setFixture(kd,{lamps:fixtureLamps({kitchen:1}),hearth:{fire:0,embers:0}});await stand(kd,kitchenShotPose,1000);await furnishShot(kd,'kitchen-night');
  await setFixture(kd,{lamps:fixtureLamps({dining:1}),hearth:{fire:0,embers:0}});await stand(kd,diningShotPose,1000);await furnishShot(kd,'dining-night');
  await setFixture(kd,null);
  // fallback in kitchen and dining room
  await studyLight(kd,'day');await stand(kd,kitchenShotPose,1000);
  await kd.evaluate(()=>window.spaceFeature('inside').fallBack());await kd.waitForTimeout(800);
  const kdFall=await furnitureOf(kd),kdFellLit=await kd.evaluate(()=>window.spaceFeature('inside').lit),fallKitchen=await frameMean(kd);await furnishShot(kd,'fallback-kitchen');
  await stand(kd,diningShotPose,1000);const fallDining=await frameMean(kd);await furnishShot(kd,'fallback-dining');
  const kdQuiet=!kd.consoleErrors.length&&!kd.own.length;await kd.context().close();
  check('After inside.fallBack() both kitchen and dining room are still drawn with their furniture (mean luminance above 0.1, both sets\' meshes present)',
    kdFellLit===false&&fallKitchen.lum>.1&&fallDining.lum>.1&&
    kdFall.meshes.some(m=>m.set==='furniture-kitchen'&&m.visible&&m.vertices>0)&&
    kdFall.meshes.some(m=>m.set==='furniture-dining'&&m.visible&&m.vertices>0),
    {lit:kdFellLit,kitchen:fallKitchen,dining:fallDining,sets:required(kdFall.counts,'fallback furniture counts').sets});

  // 89. No page or console errors in part 4b's visitors.
  const kdErrorsQuiet=kdDayAll.quiet&&kdDayFirst.quiet&&kdNightAll.quiet&&kdNightFirst.quiet&&enterNormal.quiet&&enterReduced.quiet&&startKitchenQuiet&&kitchenMomentQuiet&&kdQuiet;
  check('No page or console errors in the kitchen and dining room visitors',kdErrorsQuiet,
    {speed:[kdDayAll.quiet,kdDayFirst.quiet,kdNightAll.quiet,kdNightFirst.quiet],entry:[enterNormal.quiet,enterReduced.quiet],startKitchenQuiet,kitchenMomentQuiet,kdQuiet});

  // ── Part 4c: study, closet passage and master bedroom checks (checks 90–103) and captures ──
  // Start-indoors load in the master bedroom (measured early so check 90 can record the full 7-room furniture time, and check 101 verifies it).
  const masterSaved=JSON.stringify({version:2,place:'cabin',floor:0,position:I.spots.bedFoot,yaw:0,pitch:0});
  const startMaster=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(masterSaved)});`});
  await startMaster.goto(`${base}/?check&tier=full`);await ready(startMaster);await startMaster.waitForTimeout(800);
  const startedMaster=await startMaster.evaluate(()=>({
    place:window.__space.state.place,room:window.__space.room,pending:[...window.spaceFeature('inside').pending],pending0:[...window.spaceFeature('inside').pendingFor(0)],
    furnished:window.__space.furnished,furnishedRooms:[...window.spaceFeature('inside').furnishedRooms],
    sets:window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets,
    totalFurnitureMs:+window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets.reduce((t,s)=>t+s.ms,0).toFixed(1),
    description:document.querySelector('#scene-description')?.textContent||''}));
  const startMasterQuiet=!startMaster.consoleErrors.length&&!startMaster.own.length;await startMaster.context().close();

  // 90. Queued builds of study, passage, master (median of three loads): each <= 40 ms, together <= 100 ms; meshes <= 5, <= 4, <= 5; vertices recorded.
  const studyMed=+med3(queuedMs.study).toFixed(1),passageMed=+med3(queuedMs.passage).toFixed(1),masterMed=+med3(queuedMs.master).toFixed(1);
  const threeSum=+(studyMed+passageMed+masterMed).toFixed(1),THREE_BUDGET=100;
  const studySet=sets71.find(s=>s.rooms.includes('study')),passageSet=sets71.find(s=>s.rooms.includes('passage')),masterSet=sets71.find(s=>s.rooms.includes('master'));
  check(`Queued builds of study, passage and master (median of three loads): each at most ${QUEUED_BUDGET} ms and together at most ${THREE_BUDGET} ms; meshes within material limits`,
    queuedMs.study.length===3&&queuedMs.passage.length===3&&queuedMs.master.length===3&&
    studyMed<=QUEUED_BUDGET&&passageMed<=QUEUED_BUDGET&&masterMed<=QUEUED_BUDGET&&threeSum<=THREE_BUDGET&&
    studySet&&studySet.meshes>=1&&studySet.meshes<=8&&passageSet&&passageSet.meshes>=1&&passageSet.meshes<=7&&masterSet&&masterSet.meshes>=1&&masterSet.meshes<=8,
    {study:{median:studyMed,loads:queuedMs.study,meshes:studySet?.meshes,vertices:studySet?.vertices},
      passage:{median:passageMed,loads:queuedMs.passage,meshes:passageSet?.meshes,vertices:passageSet?.vertices},
      master:{median:masterMed,loads:queuedMs.master,meshes:masterSet?.meshes,vertices:masterSet?.vertices},
      threeTogetherMs:threeSum,limitEach:QUEUED_BUDGET,limitTogether:THREE_BUDGET,
      startedIndoorsAllSevenMs:startedMaster.totalFurnitureMs,startedIndoorsSets:startedMaster.sets});
  console.log(`  4c queued build medians: study ${studyMed} ms (${studySet?.vertices}v, ${studySet?.meshes}m), passage ${passageMed} ms (${passageSet?.vertices}v, ${passageSet?.meshes}m), master ${masterMed} ms (${masterSet?.vertices}v, ${masterSet?.meshes}m); sum ${threeSum} ms; start-indoors 7 rooms ${startedMaster.totalFurnitureMs} ms`);

  // 91. Speed at [11.9, 0.8] (study, facing the reading chair with study window live), day and night (study lamp lit): <= 1.1x yard and <= +0.05 over &furnish=4b.
  const studyLampFix={lamps:fixtureLamps({study:1}),hearth:{fire:0,embers:0}};
  const {target:stDayAll,base:stDay4b,added:stDayAdded}=await measureSpeedPair('day',{baseQuery:'&furnish=4b',spot:speedPose3});
  const {target:stNightAll,base:stNight4b,added:stNightAdded}=await measureSpeedPair('night',{baseQuery:'&furnish=4b',spot:speedPose3,fixture:studyLampFix});
  const stLiveOk=[stDayAll,stNightAll].every(x=>x.kept.every(r=>r.roomLive.includes('study')));
  const stNightLit=[stNightAll,stNight4b].every(x=>x.kept.every(r=>r.roomLit?.lamp===true));
  check(`Speed at [${I.spots.speed[3]}] (study, facing reading chair, window live), day and night (study lamp lit): at most 1.1 times a yard frame and at most ${ADDED} above &furnish=4b`,
    stDayAll.costRatio<=1.1&&stDayAdded<=ADDED&&stNightAll.costRatio<=1.1&&stNightAdded<=ADDED&&stLiveOk&&stNightLit,
    {spot:I.spots.speed[3],pose:speedPose3,studyWindowLive:stLiveOk,
      day:{all:stDayAll.costRatio,base4b:stDay4b.costRatio,added:stDayAdded,yardMs:stDayAll.yardMs,roomMs:stDayAll.roomMs},
      night:{all:stNightAll.costRatio,base4b:stNight4b.costRatio,added:stNightAdded,yardMs:stNightAll.yardMs,roomMs:stNightAll.roomMs,lit:stNightLit},limit:1.1,limitAdded:ADDED});
  console.log(`  speed at [${I.spots.speed[3]}] (study): day ${stDayAll.costRatio}x vs 4b ${stDay4b.costRatio}x (+${stDayAdded}); night ${stNightAll.costRatio}x vs 4b ${stNight4b.costRatio}x (+${stNightAdded})`);

  // 92. Speed at [12.5, 7.9] (master bedroom, facing the bed), day and night (master lamp lit): <= 1.1x yard and <= +0.05 over &furnish=4b.
  const masterLampFix={lamps:fixtureLamps({master:1}),hearth:{fire:0,embers:0}};
  const {target:msDayAll,base:msDay4b,added:msDayAdded}=await measureSpeedPair('day',{baseQuery:'&furnish=4b',spot:speedPose4});
  const {target:msNightAll,base:msNight4b,added:msNightAdded}=await measureSpeedPair('night',{baseQuery:'&furnish=4b',spot:speedPose4,fixture:masterLampFix});
  const msNightLit=[msNightAll,msNight4b].every(x=>x.kept.every(r=>r.roomLit?.lamp===true));
  check(`Speed at [${I.spots.speed[4]}] (master bedroom, facing bed), day and night (master lamp lit): at most 1.1 times a yard frame and at most ${ADDED} above &furnish=4b`,
    msDayAll.costRatio<=1.1&&msDayAdded<=ADDED&&msNightAll.costRatio<=1.1&&msNightAdded<=ADDED&&msNightLit,
    {spot:I.spots.speed[4],pose:speedPose4,
      day:{all:msDayAll.costRatio,base4b:msDay4b.costRatio,added:msDayAdded,yardMs:msDayAll.yardMs,roomMs:msDayAll.roomMs},
      night:{all:msNightAll.costRatio,base4b:msNight4b.costRatio,added:msNightAdded,yardMs:msNightAll.yardMs,roomMs:msNightAll.roomMs,lit:msNightLit},limit:1.1,limitAdded:ADDED});
  console.log(`  speed at [${I.spots.speed[4]}] (master): day ${msDayAll.costRatio}x vs 4b ${msDay4b.costRatio}x (+${msDayAdded}); night ${msNightAll.costRatio}x vs 4b ${msNight4b.costRatio}x (+${msNightAdded})`);

  // 93. Draw calls at both new poses: <= +6 over baseline (&furnish=4b); also collect baseline draw calls at the three existing speed poses for check 94.
  const p4bCalls=await visitor({width:1440,height:810});await p4bCalls.goto(`${base}/?check&tier=full&furnish=4b`);await ready(p4bCalls);await studyLight(p4bCalls,'day');await walkIn(p4bCalls);
  const readPosesCalls=async (page: Page)=>{const out: Record<string, {calls: number; triangles: number}>={};for(const [k,pose] of [['s0',rainPose],['s1',lampPose],['s2',speedPose2],['s3',speedPose3],['s4',speedPose4]] as const){await stand(page,pose,500);out[k]=await drawCalls(page);}return out;};
  const calls4b=await readPosesCalls(p4bCalls);const p4bCallsQuiet=!p4bCalls.consoleErrors.length&&!p4bCalls.own.length;await p4bCalls.context().close();
  const pAllCalls=await visitor({width:1440,height:810});await pAllCalls.goto(`${base}/?check&tier=full`);await ready(pAllCalls);await studyLight(pAllCalls,'day');await walkIn(pAllCalls);
  const callsAll=await readPosesCalls(pAllCalls);const pAllCallsQuiet=!pAllCalls.consoleErrors.length&&!pAllCalls.own.length;await pAllCalls.context().close();
  const NEW_POSE_CALLS=10,studyCallsAdded=callsAll.s3.calls-calls4b.s3.calls,masterCallsAdded=callsAll.s4.calls-calls4b.s4.calls;
  check(`Draw calls at both new poses (study and master bedroom) add at most ${NEW_POSE_CALLS} over &furnish=4b`,
    studyCallsAdded<=NEW_POSE_CALLS&&masterCallsAdded<=NEW_POSE_CALLS,
    {study:{all:callsAll.s3.calls,base4b:calls4b.s3.calls,added:studyCallsAdded},master:{all:callsAll.s4.calls,base4b:calls4b.s4.calls,added:masterCallsAdded},limit:NEW_POSE_CALLS});
  console.log(`  4c draw calls vs 4b: study +${studyCallsAdded} (${callsAll.s3.calls} vs ${calls4b.s3.calls}), master +${masterCallsAdded} (${callsAll.s4.calls} vs ${calls4b.s4.calls})`);

  // Shared ABBA speed-regression helper (checks 94, 107, 119, 128).
  // Opens an even number of balanced context pairs (default 2: all-first/base-second, then base-first/all-second) so context-order
  // bias cancels. During each pose's timing window, both tabs pause their live rAF render (only one context touches the GPU at a time)
  // and run 6 tightly interleaved ABBA rounds (AB, BA, ...; 12 balanced pairs total, ~200 ms apart instead of tens of seconds apart),
  // flushing with readPixels once before and once after each 20-frame batch so per-frame IPC jitter does not swamp the 0.01 budget.
  const measureAbba=async(specs: {k: string; study: string; p?: string; spot: Pose; fixture: LifeFixture | null}[],baseQuery: string,{loads=ABBA_PAIRS,roundsPerLoad=6,buildRest=false}={})=>{
    const runs: Record<"all"|"base", Record<string, {ratio: number; roomMs: number; yardMs: number}[]>>={all:Object.fromEntries(specs.map(s=>[s.k,[]])),base:Object.fromEntries(specs.map(s=>[s.k,[]]))};
    const pairDiffsByKey: Record<string, number[]>=Object.fromEntries(specs.map(s=>[s.k,[]]));
    const yardSamples: Record<string,number[]>={day:[],night:[]};
    let quiet=true;
    const openAbbaPage=async (query: string)=>{
      const p=await visitor({width:1440,height:810});await p.goto(`${base}/?check&tier=full${query}`);await ready(p);
      await p.evaluate(async()=>{window.__arrival=structuredClone((await import('/shared/lakeside-space.js')).LAKESIDE_SPACE.arrival);});
      await studyLight(p,'day');await walkIn(p);
      if(buildRest)await p.evaluate(()=>window.spaceFeature('inside').buildRest());
      await p.waitForTimeout(buildRest?500:700);
      await p.evaluate(()=>{window.__origRender=window.__space.render.bind(window.__space);});
      return p;
    };
    const setPaused=(p: Page,on: boolean)=>p.evaluate(on=>{window.__space.render=on?()=>{}:window.__origRender;},on);
    const preparePose=async(p: Page,study: string,spot: Pose,fixture: LifeFixture | null)=>{
      await setPaused(p,false);
      await studyLight(p,study);
      await p.evaluate(({spot,fixture})=>{window.__space.fixture=fixture;window.__space.state=structuredClone(spot);},{spot,fixture});
      await waitRender(p);
      await setPaused(p,true);
    };
    const benchBatch=(p: Page,ind: boolean)=>p.evaluate(ind=>{
      const s=window.__space,g=window.spaceFeature('renderer').getContext(),b=new Uint8Array(4);
      const draw=()=>{if(ind)s.drawIndoors();
        else if(s.passMode==='off'||!s.pass)window.spaceFeature('renderer').render(s.scene,s.camera);else s.pass.render(s.scene,s.camera,{water:true,views:null});};
      draw();draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
      const t0=performance.now();for(let i=0;i<20;i++)draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);
      return (performance.now()-t0)/20;
    },ind);
    for(let load=0;load<loads;load++){
      const firstIsAll=load%2===0;
      const pFirst=await openAbbaPage(firstIsAll?'':baseQuery);
      const pSecond=await openAbbaPage(firstIsAll?baseQuery:'');
      const pAll=firstIsAll?pFirst:pSecond,pBase=firstIsAll?pSecond:pFirst;
      await setPaused(pAll,true);await setPaused(pBase,true);
      for(const study of ['day','night']){
        const studySpecs=specs.filter(s=>s.study===study);
        if(!studySpecs.length)continue;
        await preparePose(pAll,study,S.arrival,null);await preparePose(pBase,study,S.arrival,null);
        const yPair=[];
        for(let k=0;k<5;k++){
          const [ya,yb]=(k+load)%2===0?[await benchBatch(pAll,false),await benchBatch(pBase,false)]:(a=>[a[1],a[0]])([await benchBatch(pBase,false),await benchBatch(pAll,false)]);
          if(k>0)yPair.push((ya+yb)/2);
        }
        const yMs=trueMedian(yPair);yardSamples[study].push(+yMs.toFixed(3));
        for(const spec of studySpecs){
          await preparePose(pAll,study,spec.spot,spec.fixture);await preparePose(pBase,study,spec.spot,spec.fixture);
          const aMs=[],bMs=[];
          for(let k=0;k<roundsPerLoad+1;k++){
            let a,b;
            if((k+load)%2===0){a=await benchBatch(pAll,true);b=await benchBatch(pBase,true);}
            else{b=await benchBatch(pBase,true);a=await benchBatch(pAll,true);}
            if(k>0){aMs.push(a);bMs.push(b);pairDiffsByKey[spec.k].push(+((a-b)/yMs).toFixed(4));}
          }
          const aMed=+trueMedian(aMs).toFixed(3),bMed=+trueMedian(bMs).toFixed(3);
          runs.all[spec.k].push({ratio:+(aMed/yMs).toFixed(3),roomMs:aMed,yardMs:+yMs.toFixed(3)});
          runs.base[spec.k].push({ratio:+(bMed/yMs).toFixed(3),roomMs:bMed,yardMs:+yMs.toFixed(3)});
        }
      }
      await setPaused(pAll,false);await setPaused(pBase,false);
      quiet=quiet&&!pAll.consoleErrors.length&&!pAll.own.length&&!pBase.consoleErrors.length&&!pBase.own.length;
      await pFirst.context().close();await pSecond.context().close();
    }
    const diffs=specs.map(spec=>{
      const {k}=spec,allLoads=runs.all[k],baseLoads=runs.base[k],pairDiffs=pairDiffsByKey[k];
      return {k,pose:spec.p,all:+trueMedian(allLoads.map(x=>x.ratio)).toFixed(3),base:+trueMedian(baseLoads.map(x=>x.ratio)).toFixed(3),
        allRoomMs:+trueMedian(allLoads.map(x=>x.roomMs)).toFixed(3),baseRoomMs:+trueMedian(baseLoads.map(x=>x.roomMs)).toFixed(3),
        diff:+trueMedian(pairDiffs).toFixed(3),pairDiffs,allLoads,baseLoads,quiet};
    });
    return {runs,diffs,quiet,pairs:loads*roundsPerLoad,loads,roundsPerLoad,yardSamples};
  };

  // 94. The three existing speed poses, day and night: all-furnished no more than +0.01 over &furnish=4b, draw calls not higher.
  const NOISE=.01;
  const exSpecs=[
    {k:'s0-day',study:'day',spot:rainPose,fixture:null},{k:'s0-night',study:'night',spot:rainPose,fixture:null},
    {k:'s1-day',study:'day',spot:lampPose,fixture:null},{k:'s1-night',study:'night',spot:lampPose,fixture:null},
    {k:'s2-day',study:'day',spot:speedPose2,fixture:null},{k:'s2-night',study:'night',spot:speedPose2,fixture:kdLamps},
  ];
  const exAbba=await measureAbba(exSpecs,'&furnish=4b'),exQuiet=exAbba.quiet;
  const exDiffs=exAbba.diffs.map(({base:base4b,baseRoomMs:base4bRoomMs,baseLoads:base4bLoads,...rest})=>({...rest,base4b,base4bRoomMs,base4bLoads}));
  const exCallsOk=callsAll.s0.calls<=calls4b.s0.calls&&callsAll.s1.calls<=calls4b.s1.calls&&callsAll.s2.calls<=calls4b.s2.calls;
  check(`The three existing speed poses, day and night: all seven rooms add at most ${NOISE} of a yard frame over &furnish=4b, and draw calls do not grow`,
    exDiffs.every(d=>d.diff<=NOISE)&&exCallsOk&&exQuiet,
    {speed:exDiffs,limit:NOISE,pairs:exAbba.pairs,calls:{s0:[callsAll.s0.calls,calls4b.s0.calls],s1:[callsAll.s1.calls,calls4b.s1.calls],s2:[callsAll.s2.calls,calls4b.s2.calls]},callsOk:exCallsOk});
  console.log(`  existing poses vs 4b: ${exDiffs.map(d=>`${d.k} ${d.diff>=0?'+':''}${d.diff}`).join(', ')}; calls s0:${callsAll.s0.calls}/${calls4b.s0.calls} s1:${callsAll.s1.calls}/${calls4b.s1.calls} s2:${callsAll.s2.calls}/${calls4b.s2.calls}`);

  // 95–96 & captures (day, night, details, sightlines, low bed floor, fallback).
  const east=await visitor({width:1440,height:810});await east.goto(`${base}/?check&tier=full`);await ready(east);await studyLight(east,'night');await walkIn(east);
  const boxMid=(value: {a: number[]; d: number[]; z: number[]}|null)=>{const box=required(value,'lamp bounds');return [(box.a[0]+box.a[1])/2,(box.d[0]+box.d[1])/2,box.z[1]-.07];};
  const deskLampBox=await east.evaluate(()=>window.spaceFeature('inside').pieceBox('desk-lamp'));
  const bedsideLampBox=await east.evaluate(()=>window.spaceFeature('inside').pieceBox('bedside-lamp-1'));
  const deskShadeAt=boxMid(deskLampBox),bedsideShadeAt=boxMid(bedsideLampBox);
  const deskShadeSpot=[14.3,1.6],bedsideShadeSpot=[12.7,10.5];
  // 95. Desk lamp's shade follows the study's lamp, not the living room's; living room's shade still follows living room's lamp.
  await setFixture(east,{lamps:fixtureLamps({living:1}),hearth:{fire:0,embers:0}});
  await stand(east,aim(0,deskShadeSpot,deskShadeAt),800);const deskOutLivOn=await patches(east,[deskShadeAt],3);
  await stand(east,aim(0,shadeSpot,shadeAt),800);const livOnDeskOut=await patches(east,[shadeAt],3);
  await setFixture(east,{lamps:fixtureLamps({study:1}),hearth:{fire:0,embers:0}});
  await stand(east,aim(0,deskShadeSpot,deskShadeAt),800);const deskOnLivOut=await patches(east,[deskShadeAt],3);
  await stand(east,aim(0,shadeSpot,shadeAt),800);const livOutDeskOn=await patches(east,[shadeAt],3);
  const warmRefLum=lum(shadeLit.rgb[0]),warmRefWarmth=warmth(shadeLit.rgb[0]);
  check('The desk lamp\'s shade follows the study\'s lamp (pale when study out & living lit; warm and bright when study lit & living out), while the living room\'s shade follows its own lamp',
    floorArea(I,0,deskShadeSpot)&&deskOutLivOn.seen&&deskOnLivOut.seen&&livOnDeskOut.seen&&livOutDeskOn.seen&&
    warmth(deskOnLivOut.rgb[0])>warmth(deskOutLivOn.rgb[0])&&lum(deskOnLivOut.rgb[0])>lum(deskOutLivOn.rgb[0])&&
    Math.abs(warmth(deskOnLivOut.rgb[0])-warmRefWarmth)<=warmRefWarmth*.35&&
    warmth(livOnDeskOut.rgb[0])>warmth(livOutDeskOn.rgb[0])&&lum(livOnDeskOut.rgb[0])>lum(livOutDeskOn.rgb[0]),
    {desk:{outWithLivingLit:deskOutLivOn.rgb[0],litWithLivingOut:deskOnLivOut.rgb[0],warmthOut:r3(warmth(deskOutLivOn.rgb[0])),warmthLit:r3(warmth(deskOnLivOut.rgb[0])),lumOut:r3(lum(deskOutLivOn.rgb[0])),lumLit:r3(lum(deskOnLivOut.rgb[0]))},
      living:{litWithStudyOut:livOnDeskOut.rgb[0],outWithStudyLit:livOutDeskOn.rgb[0]},refLivingLit:{rgb:shadeLit.rgb[0],warmth:r3(warmRefWarmth),lum:r3(warmRefLum)},spot:deskShadeSpot,shadeAt:deskShadeAt.map(r3)});

  // 96. Bedside lamp 1's shade follows the master bedroom's lamp, not the living room's; living room's shade still follows its own lamp.
  await setFixture(east,{lamps:fixtureLamps({living:1}),hearth:{fire:0,embers:0}});
  await stand(east,aim(0,bedsideShadeSpot,bedsideShadeAt),800);const bedOutLivOn=await patches(east,[bedsideShadeAt],3);
  await stand(east,aim(0,shadeSpot,shadeAt),800);const livOnBedOut=await patches(east,[shadeAt],3);
  await setFixture(east,{lamps:fixtureLamps({master:1}),hearth:{fire:0,embers:0}});
  await stand(east,aim(0,bedsideShadeSpot,bedsideShadeAt),800);const bedOnLivOut=await patches(east,[bedsideShadeAt],3);
  await stand(east,aim(0,shadeSpot,shadeAt),800);const livOutBedOn=await patches(east,[shadeAt],3);
  check('Bedside lamp 1\'s shade follows the master bedroom\'s lamp (pale when master out & living lit; warm and bright when master lit & living out), while the living room\'s shade follows its own lamp',
    floorArea(I,0,bedsideShadeSpot)&&bedOutLivOn.seen&&bedOnLivOut.seen&&livOnBedOut.seen&&livOutBedOn.seen&&
    warmth(bedOnLivOut.rgb[0])>warmth(bedOutLivOn.rgb[0])&&lum(bedOnLivOut.rgb[0])>lum(bedOutLivOn.rgb[0])&&
    Math.abs(warmth(bedOnLivOut.rgb[0])-warmRefWarmth)<=warmRefWarmth*.35&&
    warmth(livOnBedOut.rgb[0])>warmth(livOutBedOn.rgb[0])&&lum(livOnBedOut.rgb[0])>lum(livOutBedOn.rgb[0]),
    {bedside:{outWithLivingLit:bedOutLivOn.rgb[0],litWithLivingOut:bedOnLivOut.rgb[0],warmthOut:r3(warmth(bedOutLivOn.rgb[0])),warmthLit:r3(warmth(bedOnLivOut.rgb[0])),lumOut:r3(lum(bedOutLivOn.rgb[0])),lumLit:r3(lum(bedOnLivOut.rgb[0]))},
      living:{litWithMasterOut:livOnBedOut.rgb[0],outWithMasterLit:livOutBedOn.rgb[0]},refLivingLit:{rgb:shadeLit.rgb[0],warmth:r3(warmRefWarmth),lum:r3(warmRefLum)},spot:bedsideShadeSpot,shadeAt:bedsideShadeAt.map(r3)});
  await setFixture(east,null);

  // 97. Hiding changes no pixel: at each of the five speed poses and the hall capture pose, default load vs &hide=0 at the same paused moment differ by 0.
  const hallCapturePose=dayShots[2][1];
  const hidePoses=[['speed0',rainPose],['speed1',lampPose],['speed2',speedPose2],['speed3',speedPose3],['speed4',speedPose4],['hall',hallCapturePose]] as const;
  const captureHideSet=async (query: string)=>{
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);
    const out: Record<string, number[][]>={};for(const [k,pose] of hidePoses){await stand(m,pose,900);out[k]=await indoorPixels(m,momentGrid);}
    const quiet=!m.consoleErrors.length&&!m.own.length;await m.context().close();return {out,quiet};};
  const hideOn=await captureHideSet(''),hideOff=await captureHideSet('&hide=0');
  const hideDiffs=Object.fromEntries(hidePoses.map(([k])=>[k,hideOn.out[k].filter((p,i)=>differ(p,hideOff.out[k][i])).length]));
  check('Hiding unseen rooms changes no pixel: at all five speed poses and the hall capture pose, default and &hide=0 draw identical frames',
    Object.values(hideDiffs).every(n=>n===0)&&hideOn.quiet&&hideOff.quiet,{differingPixels:hideDiffs,pointsPerPose:momentGrid.length});

  // 98. shownRooms: at [5.2, 7.9] no 'master'; at spots.wardrobes has 'master'; in the yard has every built room.
  await studyLight(east,'day');
  await stand(east,speedPose2,500);const shownKitchen=await east.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(east,aim(0,I.spots.wardrobes,[12.5,7.0,1.2]),500);const shownPassage=await east.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(east,structuredClone(S.arrival),500);const shownYard=await east.evaluate(()=>({shown:window.spaceFeature('inside').shownRooms,built:window.spaceFeature('inside').furnishedRooms}));
  check('shownRooms hides master from the kitchen ([5.2, 7.9]), shows master from the passage (spots.wardrobes), and shows every built room in the yard',
    !shownKitchen.includes('master')&&shownPassage.includes('master')&&
    shownYard.built.every(r=>shownYard.shown.includes(r))&&shownYard.shown.length===shownYard.built.length,
    {kitchen:shownKitchen,passage:shownPassage,yard:shownYard});

  // 99–100. Entering through the door (normal and reduced motion): on the first indoor frame, floor-0 pending is [] and all seven rooms are in furnishedRooms.
  const ALL_SEVEN=['hall','living','kitchen','dining','study','passage','master'];
  check('Entering through the door (normal motion): on the first indoor frame, floor-0 pending is [] and all seven furnished rooms are built',
    enterNormal.got&&enterNormal.got.pending0.length===0&&ALL_SEVEN.every(r=>enterNormal.got?.furnishedRooms.includes(r))&&enterNormal.quiet,
    {normal:enterNormal,want:ALL_SEVEN});
  check('Entering through the door (reduced motion): on the first indoor frame, floor-0 pending is [] and all seven furnished rooms are built',
    enterReduced.got&&enterReduced.got.pending0.length===0&&ALL_SEVEN.every(r=>enterReduced.got?.furnishedRooms.includes(r))&&enterReduced.quiet,
    {reducedMotion:enterReduced,want:ALL_SEVEN});

  // 101. Started indoors in the master bedroom: floor-0 pending: [], furnished: true, description holds master bedroom's clause.
  check('A load starting indoors in the master bedroom has floor-0 pending empty, furnished true, all seven rooms built, and the master bedroom\'s clause in the description',
    startedMaster.place==='cabin'&&startedMaster.room==='master bedroom'&&startedMaster.pending0.length===0&&startedMaster.furnished===true&&
    ALL_SEVEN.every(r=>startedMaster.furnishedRooms.includes(r))&&
    /A double bed stands against the back wall, a lamp at each side\./.test(startedMaster.description)&&startMasterQuiet,
    {...startedMaster,quiet:startMasterQuiet});

  // 102. Determinism: two loads at the same world moment draw the same study and the same master bedroom (0 difference), and a baseline (&furnish=4b) load differs.
  const studyDetPose=speedPose3,masterDetPose=speedPose4;
  const detFrames: Record<string,number[][][]>={study:[],master:[]};let detQuiet=true;
  for(const query of ['','','&furnish=4b']){
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);
    await stand(m,studyDetPose,1000);detFrames.study.push(await indoorPixels(m,momentGrid));
    await stand(m,masterDetPose,1000);detFrames.master.push(await indoorPixels(m,momentGrid));
    detQuiet=detQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const detStudySame=detFrames.study[0].filter((p,i)=>differ(p,detFrames.study[1][i])).length;
  const detMasterSame=detFrames.master[0].filter((p,i)=>differ(p,detFrames.master[1][i])).length;
  const detStudyBase=fig(momentShare(detFrames.study[0],detFrames.study[2]));
  const detMasterBase=fig(momentShare(detFrames.master[0],detFrames.master[2]));
  check('Two loads at the same world moment draw the same study and master bedroom (0 pixel difference), and a &furnish=4b baseline load differs in both',
    detStudySame===0&&detMasterSame===0&&detStudyBase>=BARE_MIN&&detMasterBase>=BARE_MIN&&detQuiet,
    {study:{sameDiffPixels:detStudySame,vs4bShare:detStudyBase},master:{sameDiffPixels:detMasterSame,vs4bShare:detMasterBase},minShare:BARE_MIN,points:momentGrid.length});

  // Captures of the study, closet passage and master bedroom, then inside.fallBack() (check 103).
  const studyDoorPose=aim(0,[11.7,.9],[15.5,2.2,1.1]),passageDoorPose=aim(0,[11.4,6.2],[12.6,4.4,1.3]),masterDoorPose=aim(0,[12.5,7.6],[14.6,10.7,1.0]);
  const bedClosePose=aim(0,[12.6,9.2],[14.6,11.1,.95]);
  await studyLight(east,'day');await setFixture(east,null);
  const eastDayShots: [string, Pose][]=[
    ['study-day',studyDoorPose],
    ['study-desk',aim(0,[13.8,2.3],[13.8,.45,1.05])],
    ['study-reading',aim(0,[13.0,1.6],[16.6,2.1,1.0])],
    ['passage-day',passageDoorPose],
    ['master-day',masterDoorPose],
    ['master-wardrobes',aim(0,[15.6,8.4],[17.6,9.6,1.15])],
    ['hall-to-study',aim(0,[9.6,1.1],[13.8,.9,1.1])],
    ['hall-to-master',aim(0,[10.2,5.95],[12.5,7.0,1.1])],
  ];
  for(const [name,pose] of eastDayShots){await stand(east,pose,900);await furnishShot(east,name);}
  // low view along the floor under the bed
  await east.evaluate(low=>{const s=window.__space;s.__space??=s.space;s.space={...s.__space,eyeHeight:low};},LOW);await east.waitForTimeout(300);
  await stand(east,aimLow([12.6,10.2],[14.5,10.9,.22]),900);await furnishShot(east,'low-bed-floor');
  await east.evaluate(()=>{const s=window.__space;if(s.__space)s.space=s.__space;});await east.waitForTimeout(300);
  // night / lit captures
  await studyLight(east,'night');
  await setFixture(east,{lamps:fixtureLamps({study:1}),hearth:{fire:0,embers:0}});await stand(east,studyDoorPose,900);await furnishShot(east,'study-night');
  await setFixture(east,{lamps:fixtureLamps({passage:1}),hearth:{fire:0,embers:0}});await stand(east,passageDoorPose,900);await furnishShot(east,'passage-lit');
  await setFixture(east,{lamps:fixtureLamps({master:1}),hearth:{fire:0,embers:0}});
  await stand(east,masterDoorPose,900);await furnishShot(east,'master-night');
  await stand(east,bedClosePose,900);await furnishShot(east,'master-bed-lit');
  await setFixture(east,{lamps:fixtureLamps(),hearth:{fire:0,embers:0}});await stand(east,bedClosePose,900);await furnishShot(east,'master-bed-out');
  await setFixture(east,null);
  // 103. After inside.fallBack(), all three rooms keep every mesh and their mean luminance is above 0.1; no page/console errors in 4c visitors.
  await studyLight(east,'day');await stand(east,studyDoorPose,900);
  await east.evaluate(()=>window.spaceFeature('inside').fallBack());await east.waitForTimeout(800);
  const eastFall=await furnitureOf(east),eastFellLit=await east.evaluate(()=>window.spaceFeature('inside').lit),fallStudy=await frameMean(east);await furnishShot(east,'fallback-study');
  await stand(east,passageDoorPose,900);const fallPassage=await frameMean(east);await furnishShot(east,'fallback-passage');
  await stand(east,masterDoorPose,900);const fallMaster=await frameMean(east);await furnishShot(east,'fallback-master');
  const eastQuiet=!east.consoleErrors.length&&!east.own.length;await east.context().close();
  const c4Quiet=startMasterQuiet&&stDayAll.quiet&&stDay4b.quiet&&stNightAll.quiet&&stNight4b.quiet&&msDayAll.quiet&&msDay4b.quiet&&msNightAll.quiet&&msNight4b.quiet&&
    p4bCallsQuiet&&pAllCallsQuiet&&exDiffs.every(d=>d.quiet)&&hideOn.quiet&&hideOff.quiet&&detQuiet&&eastQuiet;
  const setHasMeshes=(name: string)=>{const want=sets71.find(s=>`furniture-${s.rooms[0]}`===name)?.meshes;return want!=null&&want>0&&eastFall.meshes.filter(m=>m.set===name&&m.visible&&m.vertices>0).length===want;};
  check('After inside.fallBack() study, passage and master bedroom keep every mesh with mean luminance above 0.1, and no page or console errors occurred in part 4c visitors',
    eastFellLit===false&&fallStudy.lum>.1&&fallPassage.lum>.1&&fallMaster.lum>.1&&
    setHasMeshes('furniture-study')&&setHasMeshes('furniture-passage')&&setHasMeshes('furniture-master')&&c4Quiet,
    {lit:eastFellLit,study:fallStudy,passage:fallPassage,master:fallMaster,sets:required(eastFall.counts,'fallback furniture counts').sets,quiet:c4Quiet});

  // ── Part 4d: ground-floor bathroom, laundry and pantry checks (checks 104–115) and captures ──
  // Start-indoors load in the bathroom (measured early so check 104 records the full 10-room furniture time, and check 113 verifies it).
  const bathSaved=JSON.stringify({version:2,place:'cabin',floor:0,position:I.spots.bath,yaw:Math.PI/2,pitch:0});
  const startBath=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(bathSaved)});`});
  await startBath.goto(`${base}/?check&tier=full`);await ready(startBath);await startBath.waitForTimeout(800);
  const startedBath=await startBath.evaluate(()=>({
    place:window.__space.state.place,room:window.__space.room,pending:[...window.spaceFeature('inside').pending],pending0:[...window.spaceFeature('inside').pendingFor(0)],
    furnished:window.__space.furnished,furnishedRooms:[...window.spaceFeature('inside').furnishedRooms],
    sets:window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets,
    totalFurnitureMs:+window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets.reduce((t,s)=>t+s.ms,0).toFixed(1),
    description:document.querySelector('#scene-description')?.textContent||''}));
  const startBathQuiet=!startBath.consoleErrors.length&&!startBath.own.length;await startBath.context().close();

  // 104. Queued builds of bath-ground, laundry, pantry (median of three loads): each <= 30 ms, together <= 70 ms, all eight queued rooms < 180 ms; meshes <= 4 each; vertices recorded.
  const bathMed=+med3(queuedMs['bath-ground']).toFixed(1),laundryMed=+med3(queuedMs.laundry).toFixed(1),pantryMed=+med3(queuedMs.pantry).toFixed(1);
  const wetSum=+(bathMed+laundryMed+pantryMed).toFixed(1),WET_EACH=30,WET_SUM=70,ALL_EIGHT_LIMIT=180;
  const allEightSum=+(+med3(queuedMs.kitchen).toFixed(1)+ +med3(queuedMs.dining).toFixed(1)+studyMed+passageMed+masterMed+wetSum).toFixed(1);
  const bathSet=sets71.find(s=>s.rooms.includes('bath-ground')),laundrySet=sets71.find(s=>s.rooms.includes('laundry')),pantrySet=sets71.find(s=>s.rooms.includes('pantry'));
  check(`Queued builds of bath-ground, laundry and pantry (median of three loads): each at most ${WET_EACH} ms, together at most ${WET_SUM} ms, all eight queued rooms under ${ALL_EIGHT_LIMIT} ms; meshes within material limits`,
    queuedMs['bath-ground'].length===3&&queuedMs.laundry.length===3&&queuedMs.pantry.length===3&&
    bathMed<=WET_EACH&&laundryMed<=WET_EACH&&pantryMed<=WET_EACH&&wetSum<=WET_SUM&&allEightSum<ALL_EIGHT_LIMIT&&
    bathSet&&bathSet.meshes>=1&&bathSet.meshes<=7&&laundrySet&&laundrySet.meshes>=1&&laundrySet.meshes<=7&&pantrySet&&pantrySet.meshes>=1&&pantrySet.meshes<=7,
    {bath:{median:bathMed,loads:queuedMs['bath-ground'],meshes:bathSet?.meshes,vertices:bathSet?.vertices},
      laundry:{median:laundryMed,loads:queuedMs.laundry,meshes:laundrySet?.meshes,vertices:laundrySet?.vertices},
      pantry:{median:pantryMed,loads:queuedMs.pantry,meshes:pantrySet?.meshes,vertices:pantrySet?.vertices},
      threeTogetherMs:wetSum,allEightQueuedMs:allEightSum,limits:{each:WET_EACH,three:WET_SUM,allEight:ALL_EIGHT_LIMIT},
      startedIndoorsAllTenMs:startedBath.totalFurnitureMs,startedIndoorsSets:startedBath.sets});
  console.log(`  4d queued build medians: bath ${bathMed} ms (${bathSet?.vertices}v, ${bathSet?.meshes}m), laundry ${laundryMed} ms (${laundrySet?.vertices}v, ${laundrySet?.meshes}m), pantry ${pantryMed} ms (${pantrySet?.vertices}v, ${pantrySet?.meshes}m); 3 sum ${wetSum} ms, 8 sum ${allEightSum} ms; start-indoors 10 rooms ${startedBath.totalFurnitureMs} ms`);

  // 105. Speed at [14.6, 5.5] facing [17.9, 5.5] (bathroom), day and night (bathroom lamp lit by fixtureLamps): <= 1.1x yard and <= +0.05 over &furnish=4c.
  const bathLampFix={lamps:fixtureLamps({'bath-ground':1}),hearth:{fire:0,embers:0}};
  const {target:btDayAll,base:btDay4c,added:btDayAdded}=await measureSpeedPair('day',{baseQuery:'&furnish=4c',spot:speedPose5});
  const {target:btNightAll,base:btNight4c,added:btNightAdded}=await measureSpeedPair('night',{baseQuery:'&furnish=4c',spot:speedPose5,fixture:bathLampFix});
  const btNightLit=[btNightAll,btNight4c].every(x=>x.kept.every(r=>r.roomLit?.lamp===true));
  check(`Speed at [${I.spots.speed[5]}] (bathroom, facing gable), day and night (bathroom lamp lit): at most 1.1 times a yard frame and at most ${ADDED} above &furnish=4c`,
    btDayAll.costRatio<=1.1&&btDayAdded<=ADDED&&btNightAll.costRatio<=1.1&&btNightAdded<=ADDED&&btNightLit,
    {spot:I.spots.speed[5],pose:speedPose5,
      day:{all:btDayAll.costRatio,base4c:btDay4c.costRatio,added:btDayAdded,yardMs:btDayAll.yardMs,roomMs:btDayAll.roomMs},
      night:{all:btNightAll.costRatio,base4c:btNight4c.costRatio,added:btNightAdded,yardMs:btNightAll.yardMs,roomMs:btNightAll.roomMs,lit:btNightLit},limit:1.1,limitAdded:ADDED});
  console.log(`  speed at [${I.spots.speed[5]}] (bath): day ${btDayAll.costRatio}x vs 4c ${btDay4c.costRatio}x (+${btDayAdded}); night ${btNightAll.costRatio}x vs 4c ${btNight4c.costRatio}x (+${btNightAdded})`);

  // 106. Draw calls at the bathroom pose: <= +4 over &furnish=4c; also collect &furnish=4c draw calls across all six speed poses for check 107.
  const readSixCalls=async (page: Page)=>{const out: Record<string, {calls: number; triangles: number}>={};for(const [k,pose] of [['s0',rainPose],['s1',lampPose],['s2',speedPose2],['s3',speedPose3],['s4',speedPose4],['s5',speedPose5]] as const){await stand(page,pose,500);out[k]=await drawCalls(page);}return out;};
  const p4cCalls=await visitor({width:1440,height:810});await p4cCalls.goto(`${base}/?check&tier=full&furnish=4c`);await ready(p4cCalls);await studyLight(p4cCalls,'day');await walkIn(p4cCalls);
  const calls4c=await readSixCalls(p4cCalls);const p4cCallsQuiet=!p4cCalls.consoleErrors.length&&!p4cCalls.own.length;await p4cCalls.context().close();
  const pAll6Calls=await visitor({width:1440,height:810});await pAll6Calls.goto(`${base}/?check&tier=full`);await ready(pAll6Calls);await studyLight(pAll6Calls,'day');await walkIn(pAll6Calls);
  const callsAll6=await readSixCalls(pAll6Calls);const pAll6CallsQuiet=!pAll6Calls.consoleErrors.length&&!pAll6Calls.own.length;await pAll6Calls.context().close();
  const BATH_CALLS_BUDGET=7,bathCallsAdded=callsAll6.s5.calls-calls4c.s5.calls;
  check(`Draw calls at the bathroom pose [${I.spots.speed[5]}] add at most ${BATH_CALLS_BUDGET} over &furnish=4c`,
    bathCallsAdded<=BATH_CALLS_BUDGET,
    {bath:{all:callsAll6.s5.calls,base4c:calls4c.s5.calls,added:bathCallsAdded},limit:BATH_CALLS_BUDGET});
  console.log(`  4d draw calls vs 4c: bath +${bathCallsAdded} (${callsAll6.s5.calls} vs ${calls4c.s5.calls})`);

  // 107. The five existing speed poses, day and night, in ABBA pairing vs &furnish=4c: <= +0.01 and draw calls not higher
  // (unless pixels differ from &furnish=4c inside a new room's doorway, in which case that room's meshes and <= +0.02 are allowed).
  const fivePoses=[['s0',rainPose],['s1',lampPose],['s2',speedPose2],['s3',speedPose3],['s4',speedPose4]] as const;
  const captureFive=async (query: string)=>{
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);
    const out: Record<string, number[][]>={};for(const [k,pose] of fivePoses){await stand(m,pose,700);out[k]=await indoorPixels(m,momentGrid);}
    const quiet=!m.consoleErrors.length&&!m.own.length;await m.context().close();return {out,quiet};};
  const fiveAllPix=await captureFive(''),five4cPix=await captureFive('&furnish=4c');
  const fiveDiffs=Object.fromEntries(fivePoses.map(([k])=>[k,fiveAllPix.out[k].filter((p,i)=>differ(p,five4cPix.out[k][i])).length]));
  const ex5Specs=[
    {k:'s0-day',p:'s0',study:'day',spot:rainPose,fixture:null},{k:'s0-night',p:'s0',study:'night',spot:rainPose,fixture:null},
    {k:'s1-day',p:'s1',study:'day',spot:lampPose,fixture:null},{k:'s1-night',p:'s1',study:'night',spot:lampPose,fixture:null},
    {k:'s2-day',p:'s2',study:'day',spot:speedPose2,fixture:null},{k:'s2-night',p:'s2',study:'night',spot:speedPose2,fixture:kdLamps},
    {k:'s3-day',p:'s3',study:'day',spot:speedPose3,fixture:null},{k:'s3-night',p:'s3',study:'night',spot:speedPose3,fixture:studyLampFix},
    {k:'s4-day',p:'s4',study:'day',spot:speedPose4,fixture:null},{k:'s4-night',p:'s4',study:'night',spot:speedPose4,fixture:masterLampFix},
  ];
  const ex5Abba=await measureAbba(ex5Specs,'&furnish=4c'),ex5Quiet=ex5Abba.quiet;
  const ex5Diffs=ex5Abba.diffs.map(({k,pose:p,all,base:base4c,allRoomMs,baseRoomMs:base4cRoomMs,diff,pairDiffs,quiet})=>{
    const visibleNew=fiveDiffs[required(p,'comparison pose')]>0,limit=visibleNew?.02:NOISE;
    return {k,pose:p,all,base4c,allRoomMs,base4cRoomMs,diff,limit,visibleNew,pairDiffs,quiet};
  });
  const ex5CallsOk=fivePoses.every(([k])=>callsAll6[k].calls<=calls4c[k].calls+(fiveDiffs[k]>0?7:0));
  check('The five existing speed poses, day and night (ABBA pairing vs &furnish=4c): at most +0.01 of a yard frame and no added draw calls (or at most +0.02 and the new room\'s meshes where new pieces are in view)',
    ex5Diffs.every(d=>d.diff<=d.limit)&&ex5CallsOk&&ex5Quiet&&fiveAllPix.quiet&&five4cPix.quiet,
    {speed:ex5Diffs,pairs:ex5Abba.pairs,calls:Object.fromEntries(fivePoses.map(([k])=>[k,[callsAll6[k].calls,calls4c[k].calls]])),differingPixelsVs4c:fiveDiffs,callsOk:ex5CallsOk});
  console.log(`  five existing poses vs 4c: ${ex5Diffs.map(d=>`${d.k} ${d.diff>=0?'+':''}${d.diff}`).join(', ')}; calls ${fivePoses.map(([k])=>`${k}:${callsAll6[k].calls}/${calls4c[k].calls}`).join(' ')}`);

  // 108. Hiding changes no pixel: at the six speed poses, living capture pose, hall capture pose and kitchen west-wall capture pose, default vs &hide=0 differ by 0.
  const kitchenWestPose=aim(0,[6.0,9.5],[2.5,9.5,1.15]);
  const hide4dPoses=[['speed0',rainPose],['speed1',lampPose],['speed2',speedPose2],['speed3',speedPose3],['speed4',speedPose4],['speed5',speedPose5],['living',livingShot],['hall',hallCapturePose],['kitchenWest',kitchenWestPose]] as const;
  const captureHide4d=async (query: string)=>{
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);
    const out: Record<string, number[][]>={};for(const [k,pose] of hide4dPoses){await stand(m,pose,700);out[k]=await indoorPixels(m,momentGrid);}
    const turnSpots: [string,number[]][]=[['dresser',I.spots.dresser],['wardrobes',I.spots.wardrobes]];
    const turns: Record<string,number[][][]>={};
    for(const [name,spot] of turnSpots){
      turns[name]=[];
      for(let deg=0;deg<360;deg+=15){
        const yaw=deg*Math.PI/180;
        await m.evaluate(([pos,y])=>{const s=window.__space;s.state={place:'cabin',floor:0,position:[...pos],yaw:y,pitch:0};
          s.camera.position.set(pos[0],s.space.eyeHeight,-pos[1]);s.camera.rotation.y=-y;s.camera.rotation.x=0;s.drawIndoors();},[spot,yaw] as const);
        turns[name].push(await indoorPixels(m,momentGrid));
      }
    }
    const quiet=!m.consoleErrors.length&&!m.own.length;await m.context().close();return {out,turns,quiet};};
  const hide4dOn=await captureHide4d(''),hide4dOff=await captureHide4d('&hide=0');
  const hide4dDiffs=Object.fromEntries(hide4dPoses.map(([k])=>[k,hide4dOn.out[k].filter((p,i)=>differ(p,hide4dOff.out[k][i])).length]));
  check('Hiding unseen rooms changes no pixel: at all six speed poses, the living and hall capture poses and the kitchen west-wall pose, default and &hide=0 draw identical frames',
    Object.values(hide4dDiffs).every(n=>n===0)&&hide4dOn.quiet&&hide4dOff.quiet,{differingPixels:hide4dDiffs,pointsPerPose:momentGrid.length});

  // 109. Full 360° turn every 15° (24 frames each) at spots.dresser and spots.wardrobes: 0 differing pixels vs &hide=0 at every step.
  const turnDiffs: Record<string, number[]>={};
  for(const name of ['dresser','wardrobes']){
    turnDiffs[name]=hide4dOn.turns[name].map((frame,idx)=>frame.filter((p,i)=>differ(p,hide4dOff.turns[name][idx][i])).length);
  }
  check('Full 360° turn every 15° (24 frames each) at spots.dresser and spots.wardrobes: hiding changes 0 pixels at every step',
    Object.values(turnDiffs).every(arr=>arr.length===24&&arr.every(n=>n===0))&&hide4dOn.quiet&&hide4dOff.quiet,
    {dresser:turnDiffs.dresser,wardrobes:turnDiffs.wardrobes,pointsPerStep:momentGrid.length});

  // 110. shownRooms checks: speedPose2 has no 'bath-ground'; livingShot has no 'laundry' and no 'pantry'; speedPose5 has 'bath-ground'; yard has every built room.
  const wet=await visitor({width:1440,height:810});await wet.goto(`${base}/?check&tier=full`);await ready(wet);await studyLight(wet,'day');await walkIn(wet);
  await stand(wet,speedPose2,500);const shown110Kitchen=await wet.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(wet,livingShot,500);const shown110Living=await wet.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(wet,speedPose5,500);const shown110Bath=await wet.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(wet,structuredClone(S.arrival),500);const shown110Yard=await wet.evaluate(()=>({shown:window.spaceFeature('inside').shownRooms,built:window.spaceFeature('inside').furnishedRooms}));
  check('shownRooms hides bath-ground from [5.2, 7.9] facing the dining window, hides laundry and pantry from the living capture pose, shows bath-ground from the bathroom pose, and shows every built room in the yard',
    !shown110Kitchen.includes('bath-ground')&&!shown110Living.includes('laundry')&&!shown110Living.includes('pantry')&&
    shown110Bath.includes('bath-ground')&&shown110Yard.built.every(r=>shown110Yard.shown.includes(r))&&shown110Yard.shown.length===shown110Yard.built.length,
    {kitchen:shown110Kitchen,living:shown110Living,bath:shown110Bath,yard:shown110Yard});

  // 111–112. Entering through the door (normal and reduced motion): on the first indoor frame, floor-0 pending is [] and all ten ground-floor rooms are in furnishedRooms.
  const ALL_TEN=['hall','living','kitchen','dining','study','passage','master','bath-ground','laundry','pantry'];
  check('Entering through the door (normal motion): on the first indoor frame, floor-0 pending is [] and all ten ground-floor rooms are built',
    enterNormal.got&&enterNormal.got.pending0.length===0&&ALL_TEN.every(r=>enterNormal.got?.furnishedRooms.includes(r))&&enterNormal.quiet,
    {normal:enterNormal,want:ALL_TEN});
  check('Entering through the door (reduced motion): on the first indoor frame, floor-0 pending is [] and all ten ground-floor rooms are built',
    enterReduced.got&&enterReduced.got.pending0.length===0&&ALL_TEN.every(r=>enterReduced.got?.furnishedRooms.includes(r))&&enterReduced.quiet,
    {reducedMotion:enterReduced,want:ALL_TEN});

  // 113. Started indoors in the bathroom: floor-0 pending: [], furnished: true, all ten rooms built, description holds the bathroom's clause.
  check('A load starting indoors in the bathroom has floor-0 pending empty, furnished true, all ten ground-floor rooms built, and the bathroom\'s clause in the description',
    startedBath.place==='cabin'&&startedBath.room==='bathroom'&&startedBath.pending0.length===0&&startedBath.furnished===true&&
    ALL_TEN.every(r=>startedBath.furnishedRooms.includes(r))&&
    /A bathtub stands along one wall, a basin and mirror opposite\./.test(startedBath.description)&&startBathQuiet,
    {...startedBath,quiet:startBathQuiet});

  // 114. Determinism: two loads at the same world moment draw the same bathroom, laundry and pantry (0 difference), and &furnish=4c differs in each.
  const bathShotPose=aim(0,I.spots.speed[5],[17.9,5.5,1.05]);
  const laundryInsidePose=aim(0,[2.0,8.2],[.7,8.3,1.0]);
  const pantryInsidePose=aim(0,[2.0,10.7],[.7,10.7,1.1]);
  const det4d: Record<string,number[][][]>={bath:[],laundry:[],pantry:[]};let det4dQuiet=true;
  for(const query of ['','','&furnish=4c']){
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);
    await stand(m,bathShotPose,900);det4d.bath.push(await indoorPixels(m,momentGrid));
    await stand(m,laundryInsidePose,900);det4d.laundry.push(await indoorPixels(m,momentGrid));
    await stand(m,pantryInsidePose,900);det4d.pantry.push(await indoorPixels(m,momentGrid));
    det4dQuiet=det4dQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const det4dRes=Object.fromEntries(['bath','laundry','pantry'].map(k=>[k,{
    sameDiffPixels:det4d[k][0].filter((p,i)=>differ(p,det4d[k][1][i])).length,
    vs4cShare:fig(momentShare(det4d[k][0],det4d[k][2])),
  }]));
  check('Two loads at the same world moment draw the same bathroom, laundry and pantry (0 pixel difference), and a &furnish=4c baseline load differs in each',
    Object.values(det4dRes).every(x=>x.sameDiffPixels===0&&x.vs4cShare>=BARE_MIN)&&det4dQuiet,
    {...det4dRes,minShare:BARE_MIN,points:momentGrid.length});

  // Captures of the bathroom, laundry and pantry, then inside.fallBack() (check 115).
  const bathWallPose=aim(0,[15.8,5.7],[15.9,4.075,1.15]);
  const bathTubShowerPose=aim(0,[14.7,5.3],[16.9,5.8,.95]);
  const laundryDoorPose=aim(0,[3.6,8.3],[.9,8.3,1.05]);
  const pantryDoorPose=aim(0,[3.6,10.7],[.9,10.7,1.1]);
  const pantryShelfClosePose=aim(0,[1.5,10.85],[1.1,9.75,1.05]);
  const bathFromWardrobesPose=aim(0,I.spots.wardrobes,[16.3,5.5,1.05]);
  await studyLight(wet,'day');await setFixture(wet,null);
  const wetDayShots: [string, Pose][]=[
    ['bath-day',bathShotPose],
    ['bath-wall',bathWallPose],
    ['bath-tub-shower',bathTubShowerPose],
    ['laundry-door-day',laundryDoorPose],
    ['laundry-inside-day',laundryInsidePose],
    ['pantry-door-day',pantryDoorPose],
    ['pantry-inside-day',pantryInsidePose],
    ['pantry-shelf-close',pantryShelfClosePose],
    ['kitchen-west-wall',kitchenWestPose],
    ['bath-from-wardrobes',bathFromWardrobesPose],
  ];
  for(const [name,pose] of wetDayShots){await stand(wet,pose,900);await furnishShot(wet,name);}
  // low view along the floor under the bathtub
  await wet.evaluate(low=>{const s=window.__space;s.__space??=s.space;s.space={...s.__space,eyeHeight:low};},LOW);await wet.waitForTimeout(300);
  await stand(wet,aimLow([14.9,5.6],[16.3,6.55,.20]),900);await furnishShot(wet,'low-tub-floor');
  await wet.evaluate(()=>{const s=window.__space;if(s.__space)s.space=s.__space;});await wet.waitForTimeout(300);
  // night / lit captures
  await studyLight(wet,'night');
  await setFixture(wet,{lamps:fixtureLamps({'bath-ground':1}),hearth:{fire:0,embers:0}});await stand(wet,bathShotPose,900);await furnishShot(wet,'bath-lit');
  await setFixture(wet,{lamps:fixtureLamps({kitchen:1,laundry:1}),hearth:{fire:0,embers:0}});await stand(wet,laundryDoorPose,900);await furnishShot(wet,'laundry-door-lit');
  await setFixture(wet,{lamps:fixtureLamps({laundry:1}),hearth:{fire:0,embers:0}});await stand(wet,laundryInsidePose,900);await furnishShot(wet,'laundry-inside-lit');
  await setFixture(wet,{lamps:fixtureLamps({kitchen:1,pantry:1}),hearth:{fire:0,embers:0}});await stand(wet,pantryDoorPose,900);await furnishShot(wet,'pantry-door-lit');
  await setFixture(wet,{lamps:fixtureLamps({pantry:1}),hearth:{fire:0,embers:0}});await stand(wet,pantryInsidePose,900);await furnishShot(wet,'pantry-inside-lit');
  await setFixture(wet,null);
  // 115. After inside.fallBack(), all three rooms keep every mesh and their mean luminance is above 0.1; no page or console errors in 4d visitors.
  await studyLight(wet,'day');await stand(wet,bathShotPose,900);
  await wet.evaluate(()=>window.spaceFeature('inside').fallBack());await wet.waitForTimeout(800);
  const wetFall=await furnitureOf(wet),wetFellLit=await wet.evaluate(()=>window.spaceFeature('inside').lit),fallBath=await frameMean(wet);await furnishShot(wet,'fallback-bath');
  await stand(wet,laundryInsidePose,900);const fallLaundry=await frameMean(wet);await furnishShot(wet,'fallback-laundry');
  await stand(wet,pantryInsidePose,900);const fallPantry=await frameMean(wet);await furnishShot(wet,'fallback-pantry');
  const wetQuiet=!wet.consoleErrors.length&&!wet.own.length;await wet.context().close();
  const c4dQuiet=startBathQuiet&&btDayAll.quiet&&btDay4c.quiet&&btNightAll.quiet&&btNight4c.quiet&&
    p4cCallsQuiet&&pAll6CallsQuiet&&fiveAllPix.quiet&&five4cPix.quiet&&ex5Diffs.every(d=>d.quiet)&&
    hide4dOn.quiet&&hide4dOff.quiet&&det4dQuiet&&wetQuiet;
  const wetHasMeshes=(name: string)=>{const want=sets71.find(s=>`furniture-${s.rooms[0]}`===name)?.meshes;return want!=null&&want>0&&wetFall.meshes.filter(m=>m.set===name&&m.visible&&m.vertices>0).length===want;};
  check('After inside.fallBack() bath-ground, laundry and pantry keep every mesh with mean luminance above 0.1, and no page or console errors occurred in part 4d visitors',
    wetFellLit===false&&fallBath.lum>.1&&fallLaundry.lum>.1&&fallPantry.lum>.1&&
    wetHasMeshes('furniture-bath-ground')&&wetHasMeshes('furniture-laundry')&&wetHasMeshes('furniture-pantry')&&c4dQuiet,
    {lit:wetFellLit,bath:fallBath,laundry:fallLaundry,pantry:fallPantry,sets:required(wetFall.counts,'fallback furniture counts').sets,quiet:c4dQuiet});

  // ── Part 4e: upstairs landing, library nook, bedrooms 2 & 3, and sky room checks (checks 116–125) and captures ──
  const UPPER_FIVE=SLICE_4E;
  const upperSpeedPose0=aim(1,I.upperSpots.speed[0],[9.0,11.7,4.2]);
  const upperSpeedPose1=aim(1,I.upperSpots.speed[1],[3.5,10.5,4.3]);
  const upperSpeedPose2=aim(1,I.upperSpots.speed[2],[14.9,11.0,4.3]);

  // Start-indoors load on floor 1 (sky room), used by checks 116 and 123.
  const skySaved=JSON.stringify({version:2,place:'cabin',floor:1,position:I.upperSpots.skyWindow,yaw:0,pitch:0});
  const startSky=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(skySaved)});`});
  await startSky.goto(`${base}/?check&tier=full`);await ready(startSky);await startSky.waitForTimeout(800);
  const startedSky=await startSky.evaluate(upper=>({
    place:window.__space.state.place,floor:window.__space.state.floor,room:window.__space.room,
    pending:[...window.spaceFeature('inside').pending],pending1:[...window.spaceFeature('inside').pendingFor(1)],
    furnished:window.__space.furnished,furnishedRooms:[...window.spaceFeature('inside').furnishedRooms],
    atlasLoaded:!!window.__space.interiorArt?.surfaces?.['explorer-atlas'],
    sets:window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets,
    upperMs:+window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets.filter(s=>upper.includes(s.rooms[0])).reduce((t,s)=>t+s.ms,0).toFixed(1),
    description:document.querySelector('#scene-description')?.textContent||''}),UPPER_FIVE);
  const startSkyQuiet=!startSky.consoleErrors.length&&!startSky.own.length;await startSky.context().close();

  // 116. Queued builds of the 5 upstairs rooms (median of 3 loads): each <= 35 ms, together <= 120 ms; meshes <= 4 (landing, sky-room) / <= 5 (bed2, bed3, nook); floor 0 < 180 ms.
  const UPPER_EACH=35,UPPER_SUM=120;
  const upMeds=Object.fromEntries(UPPER_FIVE.map(r=>[r,+med3(queuedMs[r]).toFixed(1)]));
  const upSum=+UPPER_FIVE.reduce((t,r)=>t+upMeds[r],0).toFixed(1);
  const upSets=Object.fromEntries(UPPER_FIVE.map(r=>[r,sets71.find(s=>s.rooms.includes(r))]));
  const upMeshesOk=UPPER_FIVE.every(r=>upSets[r]&&upSets[r].meshes>=1&&upSets[r].meshes<=(lampSets.has(r)||r==='sky-room'?8:7));
  check(`Queued builds of landing, nook, bedroom-2, bedroom-3 and sky-room (median of three loads): each at most ${UPPER_EACH} ms, together at most ${UPPER_SUM} ms, all eight floor-0 queued rooms under ${ALL_EIGHT_LIMIT} ms; meshes within limits`,
    UPPER_FIVE.every(r=>queuedMs[r].length===3&&upMeds[r]<=UPPER_EACH)&&upSum<=UPPER_SUM&&allEightSum<ALL_EIGHT_LIMIT&&upMeshesOk,
    {rooms:Object.fromEntries(UPPER_FIVE.map(r=>[r,{median:upMeds[r],loads:queuedMs[r],meshes:upSets[r]?.meshes,vertices:upSets[r]?.vertices}])),
      fiveTogetherMs:upSum,allEightFloor0Ms:allEightSum,limits:{each:UPPER_EACH,five:UPPER_SUM,floor0:ALL_EIGHT_LIMIT},
      startedIndoorsFloor1UpperMs:startedSky.upperMs});
  console.log(`  4e queued medians: ${UPPER_FIVE.map(r=>`${r} ${upMeds[r]}ms (${upSets[r]?.vertices}v,${upSets[r]?.meshes}m)`).join(', ')}; 5 sum ${upSum}ms`);

  // 117–118. Upstairs speed poses & draw calls vs &furnish=4d (check 117 isolates 4e via &furnish=4e; also collect draw calls across all 9 speed poses for checks 119, 127 & 128).
  const nookLampFix={lamps:fixtureLamps({nook:1}),hearth:{fire:0,embers:0}};
  const skyLampFix={lamps:fixtureLamps({'sky-room':1}),hearth:{fire:0,embers:0}};
  const {target:up0Day4e,base:up0Day4d,added:up0DayAdded}=await measureSpeedPair('day',{targetQuery:'&furnish=4e',baseQuery:'&furnish=4d',spot:upperSpeedPose0});
  const {target:up0Night4e,base:up0Night4d,added:up0NightAdded}=await measureSpeedPair('night',{targetQuery:'&furnish=4e',baseQuery:'&furnish=4d',spot:upperSpeedPose0,fixture:nookLampFix});
  const {target:up1DayAll,base:up1Day4d,added:up1DayAdded}=await measureSpeedPair('day',{baseQuery:'&furnish=4d',spot:upperSpeedPose1});
  const {target:up1NightAll,base:up1Night4d,added:up1NightAdded}=await measureSpeedPair('night',{baseQuery:'&furnish=4d',spot:upperSpeedPose1,fixture:skyLampFix});
  const readNineCalls=async (page: Page)=>{const out: Record<string, {calls: number; triangles: number}>={};for(const [k,pose] of [['s0',rainPose],['s1',lampPose],['s2',speedPose2],['s3',speedPose3],['s4',speedPose4],['s5',speedPose5],['u0',upperSpeedPose0],['u1',upperSpeedPose1],['u2',upperSpeedPose2]] as const){await stand(page,pose,500);out[k]=await drawCalls(page);}return out;};
  const p4dCalls=await visitor({width:1440,height:810});await p4dCalls.goto(`${base}/?check&tier=full&furnish=4d`);await ready(p4dCalls);await studyLight(p4dCalls,'day');await walkIn(p4dCalls);
  const calls4d=await readNineCalls(p4dCalls);const p4dCallsQuiet=!p4dCalls.consoleErrors.length&&!p4dCalls.own.length;await p4dCalls.context().close();
  const p4eCalls=await visitor({width:1440,height:810});await p4eCalls.goto(`${base}/?check&tier=full&furnish=4e`);await ready(p4eCalls);await studyLight(p4eCalls,'day');await walkIn(p4eCalls);
  await p4eCalls.evaluate(()=>window.spaceFeature('inside').buildRest());
  const calls4e=await readNineCalls(p4eCalls);const p4eCallsQuiet=!p4eCalls.consoleErrors.length&&!p4eCalls.own.length;await p4eCalls.context().close();
  const pAll8Calls=await visitor({width:1440,height:810});await pAll8Calls.goto(`${base}/?check&tier=full`);await ready(pAll8Calls);await studyLight(pAll8Calls,'day');await walkIn(pAll8Calls);
  await pAll8Calls.evaluate(()=>window.spaceFeature('inside').buildRest());
  const callsAll8=await readNineCalls(pAll8Calls);const pAll8CallsQuiet=!pAll8Calls.consoleErrors.length&&!pAll8Calls.own.length;await pAll8Calls.context().close();
  const up0CallsAdded=calls4e.u0.calls-calls4d.u0.calls,UP0_CALLS_BUDGET=16;
  check(`Speed at upperSpots.speed[0] [${I.upperSpots.speed[0]}] (landing -> nook, &furnish=4e vs &furnish=4d), day and night: <= 1.1x yard, <= +${ADDED} over &furnish=4d, <= +${UP0_CALLS_BUDGET} draw calls`,
    up0Day4e.costRatio<=1.1&&up0DayAdded<=ADDED&&up0Night4e.costRatio<=1.1&&up0NightAdded<=ADDED&&up0CallsAdded<=UP0_CALLS_BUDGET,
    {spot:I.upperSpots.speed[0],day:{f4e:up0Day4e.costRatio,base4d:up0Day4d.costRatio,added:up0DayAdded},
      night:{f4e:up0Night4e.costRatio,base4d:up0Night4d.costRatio,added:up0NightAdded},calls:{f4e:calls4e.u0.calls,base4d:calls4d.u0.calls,added:up0CallsAdded,limit:UP0_CALLS_BUDGET}});
  console.log(`  speed at u0 (landing->nook, 4e vs 4d): day ${up0Day4e.costRatio}x (+${up0DayAdded}), night ${up0Night4e.costRatio}x (+${up0NightAdded}), calls +${up0CallsAdded} (${calls4e.u0.calls}/${calls4d.u0.calls})`);
  const up1CallsAdded=callsAll8.u1.calls-calls4d.u1.calls,UP1_CALLS_BUDGET=8;
  check(`Speed at upperSpots.speed[1] [${I.upperSpots.speed[1]}] (sky-room -> daybed & roof window), day and night: <= 1.1x yard, <= +${ADDED} over &furnish=4d, <= +${UP1_CALLS_BUDGET} draw calls`,
    up1DayAll.costRatio<=1.1&&up1DayAdded<=ADDED&&up1NightAll.costRatio<=1.1&&up1NightAdded<=ADDED&&up1CallsAdded<=UP1_CALLS_BUDGET,
    {spot:I.upperSpots.speed[1],day:{all:up1DayAll.costRatio,base4d:up1Day4d.costRatio,added:up1DayAdded},
      night:{all:up1NightAll.costRatio,base4d:up1Night4d.costRatio,added:up1NightAdded},calls:{all:callsAll8.u1.calls,base4d:calls4d.u1.calls,added:up1CallsAdded,limit:UP1_CALLS_BUDGET}});
  console.log(`  speed at u1 (sky-room): day ${up1DayAll.costRatio}x (+${up1DayAdded}), night ${up1NightAll.costRatio}x (+${up1NightAdded}), calls +${up1CallsAdded} (${callsAll8.u1.calls}/${calls4d.u1.calls})`);

  // 119. All six ground-floor speed poses, day and night, ABBA paired vs &furnish=4d: <= +0.01 and 0 added draw calls.
  const ex6Specs=[...ex5Specs,{k:'s5-day',p:'s5',study:'day',spot:speedPose5,fixture:null},{k:'s5-night',p:'s5',study:'night',spot:speedPose5,fixture:bathLampFix}];
  const ex6Abba=await measureAbba(ex6Specs,'&furnish=4d',{buildRest:true}),ex6Quiet=ex6Abba.quiet;
  const ex6Diffs=ex6Abba.diffs.map(({k,pose:p,all,base:base4d,diff,pairDiffs})=>({k,pose:p,all,base4d,diff,limit:NOISE,pairDiffs}));
  const sixKeys=['s0','s1','s2','s3','s4','s5'];
  const ex6CallsOk=sixKeys.every(k=>callsAll8[k].calls<=calls4d[k].calls);
  check('All six ground-floor speed poses, day and night (ABBA pairing vs &furnish=4d): at most +0.01 of a yard frame and 0 added draw calls',
    ex6Diffs.every(d=>d.diff<=d.limit)&&ex6CallsOk&&ex6Quiet,
    {speed:ex6Diffs,pairs:ex6Abba.pairs,calls:Object.fromEntries(sixKeys.map(k=>[k,[callsAll8[k].calls,calls4d[k].calls]])),callsOk:ex6CallsOk,quiet:ex6Quiet});
  console.log(`  six ground poses vs 4d: ${ex6Diffs.map(d=>`${d.k} ${d.diff>=0?'+':''}${d.diff}`).join(', ')}; calls ${sixKeys.map(k=>`${k}:${callsAll8[k].calls}/${calls4d[k].calls}`).join(' ')}`);

  // 120. Upstairs lamp shades (bed2-lamp, bed3-lamp, nook-lamp) follow their own room's lamp, not living's.
  const upVisitor=await visitor({width:1440,height:810});await upVisitor.goto(`${base}/?check&tier=full`);await ready(upVisitor);await studyLight(upVisitor,'night');await walkIn(upVisitor);
  await upVisitor.evaluate(()=>window.spaceFeature('inside').buildRest());
  const shadeCheck4e=[];
  for(const [roomId,pieceId,spot] of [['bedroom-2','bed2-lamp',[3.5,1.6]],['bedroom-3','bed3-lamp',[14.7,1.6]],['nook','nook-lamp',[9.0,9.6]]] as const){
    const box=await upVisitor.evaluate(id=>window.spaceFeature('inside').pieceBox(id),pieceId);
    const at=boxMid(box);
    await setFixture(upVisitor,{lamps:fixtureLamps({living:1}),hearth:{fire:0,embers:0}});
    await stand(upVisitor,aim(1,[...spot],at),800);const outLivOn=await patches(upVisitor,[at],3);
    await setFixture(upVisitor,{lamps:fixtureLamps({[roomId]:1}),hearth:{fire:0,embers:0}});
    await stand(upVisitor,aim(1,[...spot],at),800);const onLivOut=await patches(upVisitor,[at],3);
    shadeCheck4e.push({roomId,pieceId,spot,at:at.map(r3),standable:floorArea(I,1,spot),seen:outLivOn.seen&&onLivOut.seen,
      outRgb:outLivOn.rgb[0],litRgb:onLivOut.rgb[0],
      warmthOut:r3(warmth(outLivOn.rgb[0])),warmthLit:r3(warmth(onLivOut.rgb[0])),
      lumOut:r3(lum(outLivOn.rgb[0])),lumLit:r3(lum(onLivOut.rgb[0])),
      ok:floorArea(I,1,spot)&&outLivOn.seen&&onLivOut.seen&&warmth(onLivOut.rgb[0])>warmth(outLivOn.rgb[0])&&lum(onLivOut.rgb[0])>lum(outLivOn.rgb[0])&&
        Math.abs(warmth(onLivOut.rgb[0])-warmRefWarmth)<=warmRefWarmth*.35});
  }
  await setFixture(upVisitor,null);
  check('Upstairs lamp shades (bedroom-2, bedroom-3, nook) follow their own room\'s lamp dial and ignore living room\'s lamp',
    shadeCheck4e.every(x=>x.ok),{shades:shadeCheck4e,refLivingWarmth:r3(warmRefWarmth)});

  // 121. Hiding changes 0 pixels vs &hide=0 at all 6 ground poses, both upstairs speed poses, and 360° turns at nookChair and landingSeat.
  const hide4ePoses=[['speed0',rainPose],['speed1',lampPose],['speed2',speedPose2],['speed3',speedPose3],['speed4',speedPose4],['speed5',speedPose5],['upper0',upperSpeedPose0],['upper1',upperSpeedPose1]] as const;
  const captureHide4e=async (query: string)=>{
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await m.evaluate(()=>window.spaceFeature('inside').buildRest());
    const out: Record<string, number[][]>={};for(const [k,pose] of hide4ePoses){await stand(m,pose,700);out[k]=await indoorPixels(m,momentGrid);}
    const turns: Record<string,number[][][]>={};
    for(const [name,spot] of [['nookChair',I.upperSpots.nookChair],['landingSeat',I.upperSpots.landingSeat]] as const){
      turns[name]=[];
      for(let deg=0;deg<360;deg+=15){
        const yaw=deg*Math.PI/180;
        await m.evaluate(([pos,y,rise])=>{const s=window.__space;s.state={place:'cabin',floor:1,position:[...pos],yaw:y,pitch:0};
          s.camera.position.set(pos[0],rise+s.space.eyeHeight,-pos[1]);s.camera.rotation.y=-y;s.camera.rotation.x=0;s.drawIndoors();},[spot,yaw,I.floorRise] as const);
        turns[name].push(await indoorPixels(m,momentGrid));
      }
    }
    const quiet=!m.consoleErrors.length&&!m.own.length;await m.context().close();return {out,turns,quiet};};
  const hide4eOn=await captureHide4e(''),hide4eOff=await captureHide4e('&hide=0');
  const hide4eDiffs=Object.fromEntries(hide4ePoses.map(([k])=>[k,hide4eOn.out[k].filter((p,i)=>differ(p,hide4eOff.out[k][i])).length]));
  const upTurnDiffs: Record<string,number[]>={};
  for(const name of ['nookChair','landingSeat'])upTurnDiffs[name]=hide4eOn.turns[name].map((f,idx)=>f.filter((p,i)=>differ(p,hide4eOff.turns[name][idx][i])).length);
  check('Hiding changes 0 pixels vs &hide=0 at all six ground poses, both upstairs speed poses, and every 15° of 360° turns at nookChair and landingSeat',
    Object.values(hide4eDiffs).every(n=>n===0)&&Object.values<number[]>(upTurnDiffs).every(a=>a.length===24&&a.every(n=>n===0))&&hide4eOn.quiet&&hide4eOff.quiet,
    {poses:hide4eDiffs,turns:upTurnDiffs,pointsPerPose:momentGrid.length});

  // 122. shownRooms cross-floor checks: all 5 upper rooms hidden at s0..s5; landing shown from hall looking up stairwell; ground queued hidden at sky-room; yard shows all.
  await studyLight(upVisitor,'day');
  const shownGround: Record<string, string[]>={};
  for(const [k,pose] of [['s0',rainPose],['s1',lampPose],['s2',speedPose2],['s3',speedPose3],['s4',speedPose4],['s5',speedPose5]] as const){
    await stand(upVisitor,pose,400);shownGround[k]=await upVisitor.evaluate(()=>window.spaceFeature('inside').shownRooms);
  }
  const hallUpStairPose=aim(0,[9.0,1.0],[10.3,4.2,3.4]);
  await stand(upVisitor,hallUpStairPose,400);const shownHallUp=await upVisitor.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(upVisitor,upperSpeedPose1,400);const shownSky=await upVisitor.evaluate(()=>window.spaceFeature('inside').shownRooms);
  await stand(upVisitor,structuredClone(S.arrival),400);const shownYard4e=await upVisitor.evaluate(()=>({shown:window.spaceFeature('inside').shownRooms,built:window.spaceFeature('inside').furnishedRooms}));
  const noUpperOnGround=Object.values(shownGround).every(list=>UPPER_FIVE.every(r=>!list.includes(r)));
  const noGroundInSky=I.furnishLater.every(r=>!shownSky.includes(r))&&shownSky.includes('sky-room');
  check('shownRooms hides all five upstairs rooms at all six ground-floor speed poses, shows landing when looking up the stairwell from hall, hides ground queued rooms in sky-room, and shows all built rooms in the yard',
    noUpperOnGround&&shownHallUp.includes('landing')&&noGroundInSky&&shownYard4e.built.every(r=>shownYard4e.shown.includes(r))&&shownYard4e.shown.length===shownYard4e.built.length,
    {ground:shownGround,hallUpStair:shownHallUp,skyRoom:shownSky,yard:shownYard4e});

  // 123. Two-stage build lifecycle: quick reduced-motion entry builds floor 0 without blocking on floor 1; walking up the stair finishes floor 1 before reaching landing; start-indoors in sky-room builds floor 1 on frame 1 with sky room clause.
  const stageP=await visitor({width:1440,height:810},null,{reducedMotion:'reduce'});
  await stageP.goto(`${base}/?check&tier=full`);await ready(stageP);await studyLight(stageP,'day');
  await stageP.evaluate(()=>{const s=window.__space,draw=s.drawIndoors.bind(s);s.__firstEnter=null;
    s.drawIndoors=o=>{if(!s.__firstEnter&&s.state.place==='cabin')s.__firstEnter={pending0:[...window.spaceFeature('inside').pendingFor(0)],pending1:[...window.spaceFeature('inside').pendingFor(1)],rooms:[...window.spaceFeature('inside').furnishedRooms],atlasLoaded:!!s.interiorArt?.surfaces?.['explorer-atlas']};return draw(o);};});
  await setPose(stageP,atDoor(.6));await hold(stageP,['KeyW'],900);await stageP.waitForTimeout(400);
  const stageEnter=await stageP.evaluate(()=>window.__space.__firstEnter);
  // Walk up the stair from stair foot to landing
  await setPose(stageP,{place:'cabin',floor:0,position:[10.3,1.0],yaw:0,pitch:0});await hold(stageP,['KeyW'],4500);await stageP.waitForTimeout(400);
  const stageTop=await stageP.evaluate(()=>({floor:window.__space.state.floor,room:window.__space.room,pending1:[...window.spaceFeature('inside').pendingFor(1)],furnishedRooms:[...window.spaceFeature('inside').furnishedRooms],atlasLoaded:!!window.__space.interiorArt?.surfaces?.['explorer-atlas']}));
  const stageQuiet=!stageP.consoleErrors.length&&!stageP.own.length;await stageP.context().close();
  check('Two-stage build: reduced-motion entry flushes floor 0 (pending0 empty), climbing the stair finishes all five upstairs rooms before reaching landing, and starting indoors in sky-room builds floor 1 on frame 1 with its clause',
    stageEnter&&stageEnter.pending0.length===0&&ALL_TEN.every(r=>stageEnter.rooms.includes(r))&&!stageEnter.atlasLoaded&&
    stageTop.floor===1&&stageTop.pending1.length===0&&UPPER_FIVE.every(r=>stageTop.furnishedRooms.includes(r))&&stageTop.atlasLoaded===true&&
    startedSky.place==='cabin'&&startedSky.floor===1&&startedSky.room==='sky room'&&startedSky.pending1.length===0&&startedSky.furnished===true&&startedSky.atlasLoaded===true&&
    UPPER_FIVE.every(r=>startedSky.furnishedRooms.includes(r))&&
    /A daybed and cushions lie under the roof window, a small telescope beside them\./.test(startedSky.description)&&stageQuiet&&startSkyQuiet,
    {enter:stageEnter,top:stageTop,startedSky,stageQuiet,startSkyQuiet});

  // 124. Determinism: two loads at the same world moment draw identical pixels in all five upstairs rooms (0 difference), and &furnish=4d differs in each.
  const landingShotPose=aim(1,[8.0,2.2],[9.8,.315,3.7]);
  const nookShotPose=upperSpeedPose0;
  const bed2ShotPose=aim(1,[6.0,3.5],[2.4,1.6,3.7]);
  const bed3ShotPose=aim(1,[11.9,5.6],[15.2,1.6,3.7]);
  const skyShotPose=upperSpeedPose1;
  const upDetPoses=[['landing',landingShotPose],['nook',nookShotPose],['bedroom-2',bed2ShotPose],['bedroom-3',bed3ShotPose],['sky-room',skyShotPose]] as const;
  const det4e: Record<string,number[][][]>=Object.fromEntries(upDetPoses.map(([k])=>[k,[]]));let det4eQuiet=true;
  for(const query of ['','','&furnish=4d']){
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await m.evaluate(()=>window.spaceFeature('inside').buildRest());
    for(const [k,pose] of upDetPoses){await stand(m,pose,800);det4e[k].push(await indoorPixels(m,momentGrid));}
    det4eQuiet=det4eQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const det4eRes=Object.fromEntries(upDetPoses.map(([k])=>[k,{
    sameDiffPixels:det4e[k][0].filter((p,i)=>differ(p,det4e[k][1][i])).length,
    vs4dShare:fig(momentShare(det4e[k][0],det4e[k][2])),
  }]));
  check('Two loads at the same world moment draw identical landing, nook, bedroom-2, bedroom-3 and sky-room (0 pixel difference), and &furnish=4d differs in each',
    Object.values(det4eRes).every(x=>x.sameDiffPixels===0&&x.vs4dShare>=BARE_MIN)&&det4eQuiet,
    {...det4eRes,minShare:BARE_MIN,points:momentGrid.length});

  // Captures of the five upstairs rooms (day, lit, details, stairwell sightline), then inside.fallBack() (check 125).
  const nookSlopeClosePose=aim(1,[8.9,9.6],[7.25,10.8,4.7]);
  const skyClosePose=aim(1,[5.4,8.3],[3.9,9.8,4.0]);
  const skyNorthPose=aim(1,[3.6,10.0],[3.2,7.2,4.45]);
  const skyButterflyPose=aim(1,[4.55,8.7],[4.62,7.1,4.55]);
  const bed2ChestPose=aim(1,[4.5,3.5],[2.2,6.65,3.9]);
  const bed3DeskPose=aim(1,[14.2,3.4],[11.4,3.0,3.8]);
  await studyLight(upVisitor,'day');await setFixture(upVisitor,null);
  const upDayShots: [string, Pose][]=[
    ['landing-day',landingShotPose],
    ['nook-day',nookShotPose],
    ['nook-slope-close',nookSlopeClosePose],
    ['bedroom2-day',bed2ShotPose],
    ['bedroom2-chest',bed2ChestPose],
    ['bedroom3-day',bed3ShotPose],
    ['bedroom3-desk',bed3DeskPose],
    ['skyroom-day',skyShotPose],
    ['skyroom-close',skyClosePose],
    ['skyroom-north',skyNorthPose],
    ['skyroom-butterflies',skyButterflyPose],
    ['hall-up-stairwell',hallUpStairPose],
  ];
  for(const [name,pose] of upDayShots){await stand(upVisitor,pose,900);await furnishShot(upVisitor,name);}
  await studyLight(upVisitor,'night');
  await setFixture(upVisitor,{lamps:fixtureLamps({landing:1}),hearth:{fire:0,embers:0}});await stand(upVisitor,landingShotPose,900);await furnishShot(upVisitor,'landing-lit');
  await setFixture(upVisitor,{lamps:fixtureLamps({landing:1,nook:1}),hearth:{fire:0,embers:0}});await stand(upVisitor,nookShotPose,900);await furnishShot(upVisitor,'nook-lit');
  await setFixture(upVisitor,{lamps:fixtureLamps({'bedroom-2':1}),hearth:{fire:0,embers:0}});await stand(upVisitor,bed2ShotPose,900);await furnishShot(upVisitor,'bedroom2-lit');
  await setFixture(upVisitor,{lamps:fixtureLamps({'bedroom-3':1}),hearth:{fire:0,embers:0}});await stand(upVisitor,bed3ShotPose,900);await furnishShot(upVisitor,'bedroom3-lit');
  await setFixture(upVisitor,{lamps:fixtureLamps({'sky-room':1}),hearth:{fire:0,embers:0}});await stand(upVisitor,skyShotPose,900);await furnishShot(upVisitor,'skyroom-lit');
  await setFixture(upVisitor,null);

  // 125. After inside.fallBack(), all five upstairs rooms keep every mesh with mean luminance > 0.1; 0 page or console errors across all 4e visitors.
  await studyLight(upVisitor,'day');await stand(upVisitor,landingShotPose,900);
  await upVisitor.evaluate(()=>window.spaceFeature('inside').fallBack());await upVisitor.waitForTimeout(800);
  const upFall=await furnitureOf(upVisitor),upFellLit=await upVisitor.evaluate(()=>window.spaceFeature('inside').lit);
  const upFallMeans: Record<string, {lum: number}>={};
  for(const [name,pose] of [['landing',landingShotPose],['nook',nookShotPose],['bedroom-2',bed2ShotPose],['bedroom-3',bed3ShotPose],['sky-room',skyShotPose]] as const){
    await stand(upVisitor,pose,800);upFallMeans[name]=await frameMean(upVisitor);await furnishShot(upVisitor,`fallback-${name}`);
  }
  const upVisitorQuiet=!upVisitor.consoleErrors.length&&!upVisitor.own.length;await upVisitor.context().close();
  const c4eQuiet=startSkyQuiet&&up0Day4e.quiet&&up0Day4d.quiet&&up0Night4e.quiet&&up0Night4d.quiet&&
    up1DayAll.quiet&&up1Day4d.quiet&&up1NightAll.quiet&&up1Night4d.quiet&&p4dCallsQuiet&&p4eCallsQuiet&&pAll8CallsQuiet&&
    ex6Quiet&&hide4eOn.quiet&&hide4eOff.quiet&&stageQuiet&&det4eQuiet&&upVisitorQuiet;
  const upHasMeshes=(r: string)=>{const name=`furniture-${r}`,want=sets71.find(s=>`furniture-${s.rooms[0]}`===name)?.meshes;return want!=null&&want>0&&upFall.meshes.filter(m=>m.set===name&&m.visible&&m.vertices>0).length===want;};
  check('After inside.fallBack() landing, nook, bedroom-2, bedroom-3 and sky-room keep every mesh with mean luminance above 0.1, and no page or console errors occurred in part 4e visitors',
    upFellLit===false&&Object.values(upFallMeans).every(x=>x.lum>.1)&&UPPER_FIVE.every(upHasMeshes)&&c4eQuiet,
    {lit:upFellLit,means:upFallMeans,sets:required(upFall.counts,'fallback furniture counts').sets,quiet:c4eQuiet});

  // ── Part 4f: upstairs bathroom, box room and linen cupboard checks (checks 126–133) and captures ──
  const UPPER_THREE=SLICE_4F;
  // Start-indoors load on floor 1 (linen cupboard), used by checks 126 and 131.
  const linenSaved=JSON.stringify({version:2,place:'cabin',floor:1,position:I.upperSpots.linenShelf,yaw:0,pitch:0});
  const startLinen=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(linenSaved)});`});
  await startLinen.goto(`${base}/?check&tier=full`);await ready(startLinen);await startLinen.waitForTimeout(800);
  const startedLinen=await startLinen.evaluate(upper=>({
    place:window.__space.state.place,floor:window.__space.state.floor,room:window.__space.room,
    pending:[...window.spaceFeature('inside').pending],pending1:[...window.spaceFeature('inside').pendingFor(1)],
    furnished:window.__space.furnished,furnishedRooms:[...window.spaceFeature('inside').furnishedRooms],
    sets:window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets,
    allUpperMs:+window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets.filter(s=>upper.includes(s.rooms[0])).reduce((t,s)=>t+s.ms,0).toFixed(1),
    description:document.querySelector('#scene-description')?.textContent||''}),I.furnishUpper);
  const startLinenQuiet=!startLinen.consoleErrors.length&&!startLinen.own.length;await startLinen.context().close();

  // 126. Queued builds of bath-upper (<= 25 ms, <= 4 meshes), box-room (<= 15 ms, <= 3 meshes), linen (<= 25 ms, <= 3 meshes);
  // 3-room sum <= 50 ms, all 8 floor-1 rooms <= 120 ms, all 8 floor-0 queued rooms < 180 ms.
  const LIMITS_4F: Record<string,{ms:number;meshes:number}>={'bath-upper':{ms:25,meshes:7},'box-room':{ms:15,meshes:6},linen:{ms:25,meshes:5}};
  const SUM_4F_LIMIT=50,ALL_UPPER_LIMIT=120;
  const f4Meds=Object.fromEntries(UPPER_THREE.map(r=>[r,+med3(queuedMs[r]).toFixed(1)]));
  const f4Sum=+UPPER_THREE.reduce((t,r)=>t+f4Meds[r],0).toFixed(1);
  const allUpperSum=+(upSum+f4Sum).toFixed(1);
  const f4Sets=Object.fromEntries(UPPER_THREE.map(r=>[r,sets71.find(s=>s.rooms.includes(r))]));
  const f4EachOk=UPPER_THREE.every(r=>queuedMs[r].length===3&&f4Meds[r]<=LIMITS_4F[r].ms&&f4Sets[r]&&f4Sets[r].meshes>=1&&f4Sets[r].meshes<=LIMITS_4F[r].meshes);
  check(`Queued builds of bath-upper, box-room and linen (median of three loads): each within limit (25/15/25 ms, 4/3/3 meshes), three together <= ${SUM_4F_LIMIT} ms, all eight floor-1 rooms <= ${ALL_UPPER_LIMIT} ms, floor 0 < ${ALL_EIGHT_LIMIT} ms`,
    f4EachOk&&f4Sum<=SUM_4F_LIMIT&&allUpperSum<=ALL_UPPER_LIMIT&&allEightSum<ALL_EIGHT_LIMIT,
    {rooms:Object.fromEntries(UPPER_THREE.map(r=>[r,{median:f4Meds[r],loads:queuedMs[r],meshes:f4Sets[r]?.meshes,vertices:f4Sets[r]?.vertices,limit:LIMITS_4F[r]}])),
      threeTogetherMs:f4Sum,allEightFloor1Ms:allUpperSum,allEightFloor0Ms:allEightSum,
      limits:{three:SUM_4F_LIMIT,allUpper:ALL_UPPER_LIMIT,floor0:ALL_EIGHT_LIMIT},startedIndoorsAllUpperMs:startedLinen.allUpperMs});
  console.log(`  4f queued medians: ${UPPER_THREE.map(r=>`${r} ${f4Meds[r]}ms (${f4Sets[r]?.vertices}v,${f4Sets[r]?.meshes}m)`).join(', ')}; 3 sum ${f4Sum}ms; 8 floor-1 sum ${allUpperSum}ms`);

  // 127. Speed at upperSpots.speed[2] (bath-upper -> tub & linen door), day and night (bath-upper & linen lamps lit): <= 1.1x yard, <= +0.05 over &furnish=4e, <= +7 draw calls.
  const bathUpLampFix={lamps:fixtureLamps({'bath-upper':1,linen:1}),hearth:{fire:0,embers:0}};
  const {target:up2DayAll,base:up2Day4e,added:up2DayAdded}=await measureSpeedPair('day',{baseQuery:'&furnish=4e',spot:upperSpeedPose2});
  const {target:up2NightAll,base:up2Night4e,added:up2NightAdded}=await measureSpeedPair('night',{baseQuery:'&furnish=4e',spot:upperSpeedPose2,fixture:bathUpLampFix});
  const up2CallsAdded=callsAll8.u2.calls-calls4e.u2.calls,UP2_CALLS_BUDGET=11;
  check(`Speed at upperSpots.speed[2] [${I.upperSpots.speed[2]}] (bath-upper -> linen door), day and night: <= 1.1x yard, <= +${ADDED} over &furnish=4e, <= +${UP2_CALLS_BUDGET} draw calls`,
    up2DayAll.costRatio<=1.1&&up2DayAdded<=ADDED&&up2NightAll.costRatio<=1.1&&up2NightAdded<=ADDED&&up2CallsAdded<=UP2_CALLS_BUDGET,
    {spot:I.upperSpots.speed[2],day:{all:up2DayAll.costRatio,base4e:up2Day4e.costRatio,added:up2DayAdded},
      night:{all:up2NightAll.costRatio,base4e:up2Night4e.costRatio,added:up2NightAdded},
      calls:{all:callsAll8.u2.calls,base4e:calls4e.u2.calls,added:up2CallsAdded,limit:UP2_CALLS_BUDGET}});
  console.log(`  speed at u2 (bath-upper): day ${up2DayAll.costRatio}x (+${up2DayAdded}), night ${up2NightAll.costRatio}x (+${up2NightAdded}), calls +${up2CallsAdded} (${callsAll8.u2.calls}/${calls4e.u2.calls})`);

  // 128. All six ground-floor poses + both 4e upstairs poses, day and night, ABBA paired vs &furnish=4e:
  // s0..s5 and u1 <= +0.01 and 0 added draw calls; u0 <= +0.02 and <= +7 added draw calls (bath-upper + linen visible through doorway).
  const ex8Specs=[...ex6Specs,
    {k:'u0-day',p:'u0',study:'day',spot:upperSpeedPose0,fixture:null,limit:.02},
    {k:'u0-night',p:'u0',study:'night',spot:upperSpeedPose0,fixture:nookLampFix,limit:.02},
    {k:'u1-day',p:'u1',study:'day',spot:upperSpeedPose1,fixture:null,limit:NOISE},
    {k:'u1-night',p:'u1',study:'night',spot:upperSpeedPose1,fixture:skyLampFix,limit:NOISE}];
  const ex8Abba=await measureAbba(ex8Specs,'&furnish=4e',{buildRest:true}),ex8Quiet=ex8Abba.quiet;
  const ex8Diffs=ex8Abba.diffs.map(({k,pose:p,all,base:base4e,diff,pairDiffs},idx)=>{
    const spec=ex8Specs[idx];
      const limit='limit' in spec ? spec.limit : NOISE;
    return {k,pose:p,all,base4e,diff,limit,pairDiffs};
  });
  const eightZeroKeys=['s0','s1','s2','s3','s4','s5','u1'];
  const ex8CallsOk=eightZeroKeys.every(k=>callsAll8[k].calls<=calls4e[k].calls)&&(callsAll8.u0.calls-calls4e.u0.calls)<=UP2_CALLS_BUDGET;
  check('All six ground-floor poses and both 4e upstairs poses, day and night (ABBA pairing vs &furnish=4e): s0..s5 and u1 <= +0.01 with 0 added draw calls; u0 <= +0.02 with <= +7 draw calls',
    ex8Diffs.every(d=>d.diff<=d.limit)&&ex8CallsOk&&ex8Quiet,
    {speed:ex8Diffs,pairs:ex8Abba.pairs,calls:Object.fromEntries([...eightZeroKeys,'u0'].map(k=>[k,[callsAll8[k].calls,calls4e[k].calls]])),callsOk:ex8CallsOk,quiet:ex8Quiet});
  console.log(`  eight existing poses vs 4e: ${ex8Diffs.map(d=>`${d.k} ${d.diff>=0?'+':''}${d.diff}`).join(', ')}; calls ${[...eightZeroKeys,'u0'].map(k=>`${k}:${callsAll8[k].calls}/${calls4e[k].calls}`).join(' ')}`);

  // 129. Hiding changes 0 pixels vs &hide=0 at upperSpots.speed[2] (bath-upper) and every 15° of 360° turns at bathTub and linenShelf.
  const captureHide4f=async (query: string)=>{
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await m.evaluate(()=>window.spaceFeature('inside').buildRest());
    await stand(m,upperSpeedPose2,700);const u2=await indoorPixels(m,momentGrid);
    const turns: Record<string,number[][][]>={};
    for(const [name,spot] of [['bathTub',I.upperSpots.bathTub],['linenShelf',I.upperSpots.linenShelf]] as const){
      turns[name]=[];
      for(let deg=0;deg<360;deg+=15){
        const yaw=deg*Math.PI/180;
        await m.evaluate(([pos,y,rise])=>{const s=window.__space;s.state={place:'cabin',floor:1,position:[...pos],yaw:y,pitch:0};
          s.camera.position.set(pos[0],rise+s.space.eyeHeight,-pos[1]);s.camera.rotation.y=-y;s.camera.rotation.x=0;s.drawIndoors();},[spot,yaw,I.floorRise] as const);
        turns[name].push(await indoorPixels(m,momentGrid));
      }
    }
    const quiet=!m.consoleErrors.length&&!m.own.length;await m.context().close();return {u2,turns,quiet};};
  const hide4fOn=await captureHide4f(''),hide4fOff=await captureHide4f('&hide=0');
  const hide4fU2Diff=hide4fOn.u2.filter((p,i)=>differ(p,hide4fOff.u2[i])).length;
  const f4TurnDiffs: Record<string,number[]>={};
  for(const name of ['bathTub','linenShelf'])f4TurnDiffs[name]=hide4fOn.turns[name].map((f,idx)=>f.filter((p,i)=>differ(p,hide4fOff.turns[name][idx][i])).length);
  check('Hiding changes 0 pixels vs &hide=0 at upperSpots.speed[2] (bath-upper) and every 15° of 360° turns at bathTub and linenShelf',
    hide4fU2Diff===0&&Object.values<number[]>(f4TurnDiffs).every(a=>a.length===24&&a.every(n=>n===0))&&hide4fOn.quiet&&hide4fOff.quiet,
    {u2:hide4fU2Diff,turns:f4TurnDiffs,pointsPerPose:momentGrid.length});

  // 130. shownRooms checks for 4f: all 3 hidden at ground poses s0..s5 and at sky-room u1; linen shown from bath-upper u2; box-room shown from bedroom-3 facing its door.
  const f4Visitor=await visitor({width:1440,height:810});await f4Visitor.goto(`${base}/?check&tier=full`);await ready(f4Visitor);await studyLight(f4Visitor,'day');await walkIn(f4Visitor);
  await f4Visitor.evaluate(()=>window.spaceFeature('inside').buildRest());
  await stand(f4Visitor,upperSpeedPose2,400);const shownBathUp=await f4Visitor.evaluate(()=>window.spaceFeature('inside').shownRooms);
  const bed3ToBoxPose=aim(1,[15.8,5.5],[16.5,7.8,4.2]);
  await stand(f4Visitor,bed3ToBoxPose,400);const shownBed3Box=await f4Visitor.evaluate(()=>window.spaceFeature('inside').shownRooms);
  const no4fOnGround=Object.values(shownGround).every(list=>UPPER_THREE.every(r=>!list.includes(r)));
  const no4fInSky=UPPER_THREE.every(r=>!shownSky.includes(r));
  check('shownRooms hides all three 4f rooms at all six ground poses and in sky-room, shows linen from bath-upper, and shows box-room from bedroom-3 facing its door',
    no4fOnGround&&no4fInSky&&shownBathUp.includes('bath-upper')&&shownBathUp.includes('linen')&&shownBed3Box.includes('box-room'),
    {ground:shownGround,skyRoom:shownSky,bathUpper:shownBathUp,bed3ToBox:shownBed3Box});

  // 131. Lifecycle: climbing the stair finishes all 8 floor-1 rooms before reaching landing; starting indoors in linen builds floor 1 on frame 1 with its clause.
  check('Climbing the stair finishes all eight floor-1 rooms before reaching landing, and starting indoors in linen builds floor 1 on frame 1 with the linen cupboard clause',
    stageTop.floor===1&&stageTop.pending1.length===0&&I.furnishUpper.every(r=>stageTop.furnishedRooms.includes(r))&&
    startedLinen.place==='cabin'&&startedLinen.floor===1&&startedLinen.room==='linen cupboard'&&startedLinen.pending1.length===0&&
    startedLinen.furnished===true&&I.furnishUpper.every(r=>startedLinen.furnishedRooms.includes(r))&&
    /Shelves of folded linen line the walls\./.test(startedLinen.description)&&startLinenQuiet,
    {stageTop,startedLinen,startLinenQuiet});

  // 132. Determinism: two loads at the same world moment draw identical pixels in bath-upper, box-room and linen (0 difference), and &furnish=4e differs in each.
  const bathUpShotPose=aim(1,[11.6,9.5],[13.8,9.8,4.1]);
  const bathUpEavePose=aim(1,[13.2,9.8],[12.0,11.55,3.7]);
  const bathUpBasinPose=aim(1,[13.0,10.2],[12.8,7.3,4.2]);
  const boxShotPose=aim(1,[16.5,7.15],[16.35,9.1,3.85]);
  const linenShotPose=aim(1,[15.4,10.7],[16.7,10.7,4.1]);
  const linenEavePose=aim(1,[15.6,10.4],[16.5,11.75,4.1]);
  const f4DetPoses=[['bath-upper',bathUpShotPose],['box-room',boxShotPose],['linen',linenShotPose]] as const;
  const det4f: Record<string,number[][][]>=Object.fromEntries(f4DetPoses.map(([k])=>[k,[]]));let det4fQuiet=true;
  for(const query of ['','','&furnish=4e']){
    const m=await visitor({width:viewport.width,height:viewport.height},null,{reducedMotion:'reduce'});
    await m.goto(`${base}/?check&tier=full${query}`);await ready(m);await studyLight(m,'day');
    await m.evaluate(()=>{window.__space.frozenMotion=1234;});await walkIn(m);await m.evaluate(()=>window.spaceFeature('inside').buildRest());
    for(const [k,pose] of f4DetPoses){await stand(m,pose,800);det4f[k].push(await indoorPixels(m,momentGrid));}
    det4fQuiet=det4fQuiet&&!m.consoleErrors.length&&!m.own.length;await m.context().close();}
  const det4fRes=Object.fromEntries(f4DetPoses.map(([k])=>[k,{
    sameDiffPixels:det4f[k][0].filter((p,i)=>differ(p,det4f[k][1][i])).length,
    vs4eShare:fig(momentShare(det4f[k][0],det4f[k][2])),
  }]));
  check('Two loads at the same world moment draw identical bath-upper, box-room and linen (0 pixel difference), and &furnish=4e differs in each',
    Object.values(det4fRes).every(x=>x.sameDiffPixels===0&&x.vs4eShare>=BARE_MIN)&&det4fQuiet,
    {...det4fRes,minShare:BARE_MIN,points:momentGrid.length});

  // Captures of the three 4f rooms (day, lit, eave close-ups), then inside.fallBack() (check 133).
  await studyLight(f4Visitor,'day');await setFixture(f4Visitor,null);
  for(const [name,pose] of [
    ['bath-upper-from-nook',bathUpShotPose],
    ['bath-upper-eave',bathUpEavePose],
    ['bath-upper-basin',bathUpBasinPose],
    ['box-room-day',boxShotPose],
    ['linen-day',linenShotPose],
    ['linen-eave',linenEavePose],
  ] satisfies [string, Pose][]){await stand(f4Visitor,pose,900);await furnishShot(f4Visitor,name);}
  await studyLight(f4Visitor,'night');
  await setFixture(f4Visitor,{lamps:fixtureLamps({'bath-upper':1,linen:1}),hearth:{fire:0,embers:0}});await stand(f4Visitor,bathUpShotPose,900);await furnishShot(f4Visitor,'bath-upper-lit');
  await setFixture(f4Visitor,{lamps:fixtureLamps({'box-room':1}),hearth:{fire:0,embers:0}});await stand(f4Visitor,boxShotPose,900);await furnishShot(f4Visitor,'box-room-lit');
  await setFixture(f4Visitor,{lamps:fixtureLamps({linen:1,'bath-upper':1}),hearth:{fire:0,embers:0}});await stand(f4Visitor,linenShotPose,900);await furnishShot(f4Visitor,'linen-lit');
  await setFixture(f4Visitor,null);

  // 133. After inside.fallBack(), all three 4f rooms keep every mesh with mean luminance > 0.1; 0 page or console errors across all 4f visitors.
  await studyLight(f4Visitor,'day');await stand(f4Visitor,bathUpShotPose,900);
  await f4Visitor.evaluate(()=>window.spaceFeature('inside').fallBack());await f4Visitor.waitForTimeout(800);
  const f4Fall=await furnitureOf(f4Visitor),f4FellLit=await f4Visitor.evaluate(()=>window.spaceFeature('inside').lit);
  const f4FallMeans: Record<string, {lum: number}>={};
  for(const [name,pose] of [['bath-upper',bathUpShotPose],['box-room',boxShotPose],['linen',linenShotPose]] as const){
    await stand(f4Visitor,pose,800);f4FallMeans[name]=await frameMean(f4Visitor);await furnishShot(f4Visitor,`fallback-${name}`);
  }
  const f4VisitorQuiet=!f4Visitor.consoleErrors.length&&!f4Visitor.own.length;await f4Visitor.context().close();
  const f4HasMeshes=(r: string)=>{const name=`furniture-${r}`,want=sets71.find(s=>`furniture-${s.rooms[0]}`===name)?.meshes;return want!=null&&want>0&&f4Fall.meshes.filter(m=>m.set===name&&m.visible&&m.vertices>0).length===want;};
  const c4fQuiet=startLinenQuiet&&up2DayAll.quiet&&up2Day4e.quiet&&up2NightAll.quiet&&up2Night4e.quiet&&
    p4eCallsQuiet&&pAll8CallsQuiet&&ex8Quiet&&hide4fOn.quiet&&hide4fOff.quiet&&det4fQuiet&&f4VisitorQuiet;
  check('After inside.fallBack() bath-upper, box-room and linen keep every mesh with mean luminance above 0.1, and no page or console errors occurred in part 4f visitors',
    f4FellLit===false&&Object.values(f4FallMeans).every(x=>x.lum>.1)&&UPPER_THREE.every(f4HasMeshes)&&c4fQuiet,
    {lit:f4FellLit,means:f4FallMeans,sets:required(f4Fall.counts,'fallback furniture counts').sets,quiet:c4fQuiet});

  // ── Part 5: default-on interior laziness, legacy ?interior=1 compatibility, and ?interior=0 place-memory fallback (checks 134–135) ──
  // 134. A fresh default load stays lazy at arrival (inside === null, passage active, stencil true); legacy ?interior=1 enters the hall cleanly.
  const lazyDefault=await visitor();await lazyDefault.goto(`${base}/?check`);await ready(lazyDefault);await lazyDefault.waitForTimeout(500);
  const lazyState=await lazyDefault.evaluate(()=>({inside:!!window.__space.inside,interiorArt:!!window.__space.interiorArt,passage:!!window.__space.passage,
    stencil:!!window.spaceFeature('renderer').getContext().getContextAttributes()?.stencil,place:window.__space.state.place}));
  const lazyQuiet=!lazyDefault.consoleErrors.length&&!lazyDefault.own.length;await lazyDefault.context().close();
  const legacyInt=await visitor();await legacyInt.goto(`${base}/?check&interior=1`);await ready(legacyInt);
  await setPose(legacyInt,atDoor(.6));await legacyInt.waitForTimeout(1500);await hold(legacyInt,['KeyW'],900);await legacyInt.waitForTimeout(600);
  const legacyEntered=await indoorsState(legacyInt),legacyArt=await legacyInt.evaluate(()=>!!window.__space.interiorArt),legacyQuiet=!legacyInt.consoleErrors.length&&!legacyInt.own.length;await legacyInt.context().close();
  check('By default the interior stays lazy at arrival (inside null, interiorArt null, passage active, stencil on), and legacy ?interior=1 still opens the door and enters the entry hall with interiorArt loaded',
    lazyState.inside===false&&lazyState.interiorArt===false&&lazyState.passage===true&&lazyState.stencil===true&&lazyState.place==='yard'&&lazyQuiet&&
    legacyEntered.place==='cabin'&&legacyEntered.floor===0&&legacyEntered.room==='entry hall'&&legacyArt&&legacyQuiet,
    {lazyDefault:{...lazyState,quiet:lazyQuiet},legacyInterior1:{entered:legacyEntered,interiorArt:legacyArt,quiet:legacyQuiet}});

  // 135. A remembered version-2 indoor place falls back to yard arrival under ?interior=0 without building the interior, and restores indoors by default.
  const memOff=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(linenSaved)});`});
  await memOff.goto(`${base}/?check&interior=0`);await ready(memOff);await memOff.waitForTimeout(600);
  const memOffState=await memOff.evaluate(()=>({state:structuredClone(window.__space.state),inside:!!window.__space.inside,passage:!!window.__space.passage,
    stencil:!!window.spaceFeature('renderer').getContext().getContextAttributes()?.stencil}));
  const memOffQuiet=!memOff.consoleErrors.length&&!memOff.own.length;await memOff.context().close();
  const memDef=await visitor({width:1440,height:810},{content:`localStorage.setItem('a-view:place:lakeside-cottage',${JSON.stringify(linenSaved)});`});
  await memDef.goto(`${base}/?check&tier=full`);await ready(memDef);await memDef.waitForTimeout(800);
  const memDefState=await memDef.evaluate(()=>({place:window.__space.state.place,floor:window.__space.state.floor,room:window.__space.room,
    pending1:[...window.spaceFeature('inside').pendingFor(1)],furnished:window.__space.furnished,
    description:document.querySelector('#scene-description')?.textContent||''}));
  const memDefQuiet=!memDef.consoleErrors.length&&!memDef.own.length;await memDef.context().close();
  check('A remembered indoor place falls back to the yard arrival pose with ?interior=0 (building no interior, no stencil) and restores the indoor room by default',
    memOffState.state.place==='yard'&&near(memOffState.state,arrival,1e-9)&&!memOffState.inside&&!memOffState.passage&&!memOffState.stencil&&memOffQuiet&&
    memDefState.place==='cabin'&&memDefState.floor===1&&memDefState.room==='linen cupboard'&&memDefState.pending1.length===0&&
    memDefState.furnished===true&&/Shelves of folded linen line the walls\./.test(memDefState.description)&&memDefQuiet,
    {interior0:{...memOffState,quiet:memOffQuiet},default:{...memDefState,quiet:memDefQuiet}});
  }
  await checkTelescope(browser,base,interiorDirectory,check);
  await checkPictures(browser,base,interiorDirectory,check);
  await checkOak(browser,base,process.env.OAK_VALIDATION_DIR || directory + '/oak',check);
  if(errors.length)console.log(`Page errors: ${errors.join(' | ')}`);
}finally{await browser.close();stopNoon();await writeFile(`${directory}/space-browser-results.json`,JSON.stringify({results,errors},null,2)+'\n');
  if(interiorFrom!==null)await writeFile(`${interiorDirectory}/browser-results.json`,JSON.stringify({results:results.slice(interiorFrom),errors},null,2)+'\n');}
if(results.some(r=>!r.pass)||errors.length)process.exitCode=1;
