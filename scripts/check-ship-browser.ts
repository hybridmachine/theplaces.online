import {installFeatureCheck} from './browser-assertions.ts';
import type {Pose} from '../shared/walker.ts';
import type {ShipCheck} from './ship-browser-types.ts';
import type {Page} from 'playwright';
// Use a disposable A_VIEW_DB on SKY_PREVIEW_URL. No captures are written inside the repo by default.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {floorArea} from '../shared/interior.ts';

const viewport = {width:1440, height:810}, motionSeconds = 1234;
const cabin = (position: number[], yaw: number, pitch: number) => ({place:'cabin', floor:1, position, yaw, pitch});
const aim = (position: number[], [x,y,z]: number[]) => {
  const dx = x-position[0], dy = y-position[1];
  return cabin(position, Math.atan2(dx,dy), Math.atan2(z-4.6,Math.hypot(dx,dy)));
};
export const shipBaselinePose = cabin([1.93,10.32], 2*Math.PI-1.25, -.43);
const doorway = cabin([7.6,9.5], 1.5*Math.PI, -.05);
const room = aim([5.4,8.3], [3.9,9.8,4.0]);
const u1 = aim(I.upperSpots.speed[1], [3.5,10.5,4.3]);
const scope = cabin([3.5,8.2], 2*Math.PI-1.05, -.23);

export async function waitRender(page: Page) {
  const before = await page.evaluate(() => window.__space.lastStep);
  await page.waitForFunction(t => window.__space.lastStep !== t, before);
}

async function stand(page: Page, pose: Pose) {
  assert(floorArea(I, 1, pose.position));
  await page.evaluate(p => { window.__space.state = p; }, pose);
  await waitRender(page);
}

// Give real keyboard presses a fixed number of ordinary 100 ms walking steps. In particular,
// never set position, disable furniture collisions or aim the camera during the approach.
async function walk(page: Page, shot: (name: string) => Promise<void>, legs: [string, number, string?][]) {
  const route = [];
  await page.evaluate(() => {
    const s = window.__space, step = s.step;
    s.step = () => {
      if (s.keys.moving()) {
        if (!s.stepsLeft) return;
        s.stepsLeft--;
        s.lastStep = performance.now()-100;
      }
      step.call(s);
    };
    s.endWalk = () => { s.step = step; };
  });
  for (const [key,steps,name] of legs) {
    await page.evaluate(n => { window.__space.stepsLeft = n; }, steps);
    await page.keyboard.down(key);
    try { await page.waitForFunction(() => window.__space.stepsLeft === 0); }
    finally { await page.keyboard.up(key); }
    const state = await page.evaluate(() => window.__space.state);
    route.push({key,steps,state});
    assert(floorArea(I, 1, state.position));
    if (name) await shot(name);
  }
  await page.evaluate(() => {const s=window.__space;if (!s.endWalk) throw new Error('Missing walk handler');s.endWalk();});
  return route;
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const s = window.__space, {info} = window.spaceFeature('renderer'), was = info.autoReset;
    const g = window.spaceFeature('renderer').getContext(), pixel = new Uint8Array(4);
    const flush = () => g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);
    // The initial live sky can warm different geometry/programs before selecting a study.
    // Keep those totals, and check for growth over the fixed, warmed batches separately.
    const initial = {...info.memory, programs:(info.programs?.length ?? 0)};
    const batches = [];
    for (let round=0; round<6; round++) {
      s.drawIndoors(); s.drawIndoors(); flush();
      const start = performance.now();
      for (let frame=0; frame<20; frame++) s.drawIndoors();
      flush();
      batches.push((performance.now()-start)/20);
    }
    info.autoReset = false;
    info.reset();
    try {
      s.drawIndoors();
      const {calls,triangles} = info.render;
      const growth = {geometries:info.memory.geometries-initial.geometries,
        textures:info.memory.textures-initial.textures, programs:(info.programs?.length ?? 0)-initial.programs};
      return {calls,triangles, ...info.memory, programs:(info.programs?.length ?? 0), growth, views:s.live,
        batches, medianMs:batches.slice(1).sort((a,b) => a-b)[2], lampFixture:s.fixture};
    } finally { info.reset(); info.autoReset = was; }
  });
}

async function open({browser,base}: ShipCheck, query: string, pose: Pose | undefined) {
  const page = await browser.newPage({viewport, deviceScaleFactor:1, reducedMotion:'no-preference'});
  const errors: string[] = [], shipRequests: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/\/(?:lakeside-)?ship[./-]/.test(path)) shipRequests.push(path);
  });
  if (pose) await page.addInitScript(p => localStorage.setItem('a-view:place:lakeside-cottage', JSON.stringify({version:2,...p})), pose);
  await page.addInitScript(installFeatureCheck);
  await page.goto(base+query);
  await page.waitForFunction(seeded => {
    const s = window.__space;
    return s?.shown && s.lastStep && window.spaceFeature('sky').clouds.visible && (!seeded || !s.interior || (s.explorerAtlas && !s.inside?.pending.length));
  }, Boolean(pose));
  await waitRender(page);
  return {page, shipRequests, async close() {
    await page.close();
    assert.deepEqual(errors,[]);
    // The existing cottage furniture recipe consumes the shared bottle dimensions, the view itself the rules of the crossing, and the map and the objects the ship's plan.
    assert.deepEqual(shipRequests.filter(path => !['/shared/lakeside-ship.js','/space/ship-transition.js','/shared/ship-plan.js','/shared/ship-walk.js'].includes(path)),[],
      'no ship preview code or assets before entry');
  }};
}

async function inactive(context: ShipCheck, {flags='', place='yard', enabled=false, pose = undefined}: {flags?: string; place?: string; enabled?: boolean; pose?: Pose}) {
  const query = '/?check&tier=full'+flags;
  const {page,shipRequests,close} = await open(context,query,pose);
  const state = await page.evaluate(async () => {
    const s = window.__space;
    await s.previewShip();
    return {enabled:s.shipEnabled, available:s.canPreviewShip, aboard:s.aboard, place:s.captureKind};
  });
  assert.deepEqual(state,{enabled, available:false, aboard:false, place});
  assert(await page.locator('#ship-button').isHidden());
  await close();
  return {query,...state,shipRequests};
}

async function baseline(context: ShipCheck, ship: number) {
  const {directory} = context;
  const shots: Record<string, {previewAvailable: boolean; file: string; sha256: string; canvasSha256: string}> = {};
  const costs: Record<string, Awaited<ReturnType<typeof measure>>> = {};
  const walks: Record<string, Awaited<ReturnType<typeof walk>>> = {}, glints: typeof walks = {};
  const query = '/?check&tier=full'+(ship ? '' : '&ship=0');
  const {page,shipRequests,close} = await open(context,query,doorway);
  const setup = await page.evaluate(seconds => {
    const s = window.__space, render = s.render.bind(s);
    s.render = (snapshot, now, study) => {
      if (!snapshot) return;
      const epoch = snapshot.world.epoch;
      const result = render(snapshot, epoch+seconds*1000, study);
      if (s.readEyepiece && s.observing) {
        s.scopeImage = window.spaceFeature('renderer').domElement.toDataURL('image/jpeg',.94).split(',')[1];
        s.readEyepiece = false;
      }
      s.captureTime = {epoch, now:epoch+seconds*1000, study, calendar:result?.calendar, motion:s.motion, motionSeconds:s.lastMotion};
      return result;
    };
    const g = window.spaceFeature('renderer').getContext(), ext = g.getExtension('WEBGL_debug_renderer_info');
    return {gpu:ext && g.getParameter(ext.UNMASKED_RENDERER_WEBGL), state:s.state, enabled:s.shipEnabled,
      pending:window.spaceFeature('inside').pending, queue:window.spaceFeature('inside').furnishedRooms, furniture:window.spaceFeature('inside').furniture,
      sky:window.requireValue(window.spaceFeature('inside').furniture, 'furniture').sets.find(set => set.rooms.includes('sky-room'))};
  }, motionSeconds);
  assert.deepEqual(setup.state.position,doorway.position);
  assert.equal(setup.enabled,Boolean(ship));
  assert(setup.sky && setup.sky.meshes > 0);
  console.log(query, setup.gpu, setup.sky);
  const light = async (name: string) => {
    await page.evaluate(name => { const button = document.querySelector<HTMLElement>('[data-light="'+name+'"]'); if (!button) throw new Error('Missing element ' + '[data-light="'+name+'"]'); button.click(); }, name);
    await page.waitForFunction(name => window.__space.captureTime?.study === name, name);
  };
  const shot = async (name: string) => {
    const frame = await page.evaluate(() => {
      const s = window.__space, {camera} = s, renderer = window.spaceFeature('renderer');
      if (!s.observing) s.drawIndoors();
      return {time:s.captureTime, state:s.state, eye:camera.position.toArray(), fov:camera.fov,
        scope:s.observing ? {aim:window.spaceFeature('scope').aim, fov:window.spaceFeature('scope').camera.fov, diameter:window.spaceFeature('scope').diameter, shaded:window.spaceFeature('scope').shaded} : null,
        previewAvailable:s.canPreviewShip,
        buffer:[renderer.domElement.width,renderer.domElement.height],
        jpeg:s.observing ? s.scopeImage : renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1]};
    });
    const {jpeg,...data} = frame;
    assert(frame.time);
    assert(jpeg);
    assert.equal(frame.time.motionSeconds,motionSeconds);
    assert.equal(await page.locator('#ship-button').isVisible(),frame.previewAvailable);
    const canvas = Buffer.from(jpeg,'base64');
    // The screenshot includes the circular mask. Compare the canvas independently of animated UI.
    const bytes = data.scope ? await page.screenshot({type:'jpeg', quality:94}) : canvas;
    const file = name+'-'+frame.time.study+'-ship'+ship+'.jpg';
    await writeFile(join(directory,file),bytes);
    shots[name+'-'+frame.time.study] = {file,...data,sha256:createHash('sha256').update(bytes).digest('hex'),
      canvasSha256:createHash('sha256').update(canvas).digest('hex')};
  };
  for (const name of ['day','dusk']) {
    if (name !== 'day') await stand(page, doorway);
    await light(name);
    await shot('01-doorway');
    walks[name] = await walk(page,shot,[
      ['KeyW',15,'01-approach'],['KeyW',12],['KeyA',10],['KeyW',18],
      ['KeyD',12],['KeyS',5],['KeyD',4],['ArrowRight',3],['ArrowDown',5,'02-walk'],
    ]);
    const [x,y] = walks[name][walks[name].length - 1].state.position;
    assert(Math.hypot(x-1.25,y-10.55) < 1, 'walk must reach the pedestal');
    assert.equal(shots['01-doorway-'+name].previewAvailable,false);
    assert.equal(shots['02-walk-'+name].previewAvailable,Boolean(ship));
    if (ship) assert(await page.getByRole('button',{name:'Step aboard'}).isVisible());
    console.log(name,'walked to',walks[name][walks[name].length - 1].state.position);
    await stand(page,room); await shot('01-room');
    await stand(page,shipBaselinePose); await shot('02-broadside');
    glints[name] = await walk(page,shot,[['KeyA',4],['ArrowRight',5],['ArrowUp',1,'02-oblique']]);
    await stand(page,scope);
    await page.locator('#scope-button').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__space.observing && document.querySelector<HTMLElement>('#eyepiece')?.hidden === false);
    await page.evaluate(() => { window.__space.readEyepiece = true; });
    await page.waitForFunction(() => !window.__space.readEyepiece);
    await shot('telescope');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__space.observing);
    await page.locator('#scope-button').blur();
  }
  await stand(page,u1);
  for (const name of ['day','night']) {
    await page.evaluate(n => {
      const s = window.__space;
      if (!s.interior) throw new Error('Missing interior');
      s.fixture = n === 'day' ? null : {lamps:s.interior.rooms.map(r => Number(r.id==='sky-room')), hearth:{fire:0,embers:0}};
    },name);
    await light(name);
    await shot('u1');
    costs[name] = await measure(page);
    console.log('u1',name,costs[name]);
  }
  await close();
  return {query,setup,shots,walks,glints,costs,shipRequests};
}

async function main() {
  const base = process.env.SKY_PREVIEW_URL || 'http://127.0.0.1:4190';
  const directory = process.env.SHIP_VALIDATION_DIR || await mkdtemp(join(tmpdir(),'ship-validation-'));
  await mkdir(directory,{recursive:true});
  console.log('Ship validation directory',directory);
  const args = process.env.SKY_GPU==='metal' ? ['--enable-gpu','--use-gl=angle','--use-angle=metal'] : ['--use-gl=angle'];
  const browser = await chromium.launch({headless:true,args,executablePath:process.env.BROWSER_EXECUTABLE});
  try {
    const context = {browser,base,directory,shipBaselinePose,waitRender};
    if(process.argv.includes('--public')) return await (await import('./ship-public-browser.ts')).checkPublic(context);
    if(process.argv.includes('--profile')) return await (await import('./ship-profile-browser.ts')).checkProfile(context);
    if(process.argv.includes('--frames')) return await (await import('./ship-frames-browser.ts')).checkFrames(context);
    if(process.argv.includes('--recovery')) return await (await import('./ship-recovery-browser.ts')).checkRecovery(context);
    if(process.argv.includes('--hold')) return await (await import('./ship-hold-browser.ts')).checkHold(context);
    if(process.argv.includes('--living-deck')) return await (await import('./ship-living-browser.ts')).checkLivingDeck(context);
    if(process.argv.includes('--weather-deck')) return await (await import('./ship-weather-browser.ts')).checkWeatherDeck(context);
    if(process.argv.includes('--review')) return await (await import('./ship-visit-browser.ts')).checkReview(context);
    if(process.argv.includes('--trips')) return await (await import('./ship-visit-browser.ts')).checkTrips(context);
    if(process.argv.includes('--actions')) return await (await import('./ship-actions-browser.ts')).checkActions(context);
    const circuits = process.argv.includes('--circuits');
    if (circuits || process.argv.includes('--keyboard-only')) await (await import('./ship-keyboard-browser.ts')).checkKeyboard(context);
    if (circuits || process.argv.includes('--touch-only')) await (await import('./ship-touch-browser.ts')).checkTouch(context);
    if (circuits || process.argv.includes('--views-only')) await (await import('./ship-views-browser.ts')).checkViews(context);
    if (circuits || ['--keyboard-only','--touch-only','--views-only'].some(f=>process.argv.includes(f))) return;
    const only = process.argv.includes('--study-only');
    if (!only) {
      const normal = await inactive(context,{enabled:true});
      const disabled = await inactive(context,{flags:'&ship=0',place:'cabin',pose:shipBaselinePose});
      const outside = await inactive(context,{flags:'&ship=1&interior=0',pose:shipBaselinePose});
      const off = await baseline(context,0), on = await baseline(context,1);
      const matched = Object.keys(off.shots).filter(k => off.shots[k].canvasSha256 === on.shots[k].canvasSha256);
      const report = {browser:browser.version(),args,viewport,stepMs:100,
        timing:'Median of the last five of six 20-frame drawIndoors batches, flushed with readPixels before and after.',
        normal,disabled,outside,off,on,matched};
      await writeFile(join(directory,'baseline.json'), JSON.stringify(report,null,2)+'\n');
      console.log('Matching canvas captures',matched);
      for (const name of ['day','dusk']) {
        assert(matched.includes('02-broadside-'+name),'posed comparison changed at '+name);
        assert.deepEqual(off.walks[name],on.walks[name]);
      }
      for (const name of ['day','night']) {
        for (const key of ['calls','triangles','textures'] as const) {
          assert.equal(off.costs[name][key],on.costs[name][key],'preview changed u1 '+name+' '+key);
        }
        for (const side of [off,on]) assert.deepEqual(side.costs[name].growth,{geometries:0,textures:0,programs:0});
      }
    }
    if (only || process.argv.includes('--study')) await (await import('./ship-study-browser.ts')).checkStudy(context);
  } finally { await browser.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
