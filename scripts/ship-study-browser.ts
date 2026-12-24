import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck} from './ship-browser-types.ts';
// Run through check-ship-browser.ts --study-only against a disposable server.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const desktop = {width:1440, height:810}, portrait = {width:390, height:844};

interface StudyShot {
  file: string;
  pose: import('../shared/ship-walk.ts').ShipPose;
  viewport: number[];
  cost: Record<string, number>;
  points: ReturnType<ReviewHooks['projections']>;
  wave: number;
}

async function inspect({browser, base, directory, shipBaselinePose, waitRender}: ShipCheck, tier: string) {
  const page = await browser.newPage({viewport:desktop, deviceScaleFactor:1, reducedMotion:'no-preference'});
  const errors: string[] = [], shots: Record<string, StudyShot> = {}, warnings: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning' && /ship|injected|sky room/i.test(m.text())) warnings.push(m.text());
  });
  await page.addInitScript(p => localStorage.setItem('a-view:place:lakeside-cottage', JSON.stringify({version:2,...p})), shipBaselinePose);
  const query = '/?check&tier='+tier;
  await page.addInitScript(installFeatureCheck);
  await page.goto(base+query);
  await page.waitForFunction(() => {
    const s = window.__space;
    return s?.shown && s.lastStep && s.explorerAtlas && !s.inside?.pending.length && window.spaceFeature('sky').clouds.visible;
  });
  await page.evaluate(() => {
    for (const element of document.querySelectorAll<HTMLElement>('body > :not(#world), .edge-shade')) {
      element.style.transition = 'none';
      element.style.opacity = '0';
    }
  });
  await page.evaluate(() => { const button = document.querySelector<HTMLElement>('[data-light="day"]'); if (!button) throw new Error('Missing element ' + '[data-light="day"]'); button.click(); });
  const setup = await page.evaluate(async () => {
    const s = window.__space;
    const render = s.render.bind(s);
    s.studySeconds = 1234;
    s.render = snapshot => snapshot ? render(snapshot,snapshot.world.epoch+window.spaceFeature('studySeconds')*1000,'day') : undefined;
    const {shipLandmarks} = await import('/space/interior/furniture.js');
    const {shipBearing,cabinEyeToShip} = await import('/shared/lakeside-ship.js');
    const landmarks = shipLandmarks(window.spaceFeature('inside'));
    const gl = window.spaceFeature('renderer').getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    await s.previewShip();
    if (!s.shipPreview) throw new Error('Unable to start ship preview');
    const preview = window.spaceFeature('shipPreview'), draw = preview.draw.bind(preview), info = window.spaceFeature('renderer').info;
    preview.draw = frame => {
      const reset = info.autoReset;
      info.autoReset = false;
      info.reset();
      try {
        const begin = performance.now(), result = draw(frame);
        s.cost = {cpuMs:performance.now()-begin,calls:info.render.calls,triangles:info.render.triangles,
          ...info.memory,programs:info.programs?.length ?? 0,time:frame.motionSeconds};
        return result;
      } finally { info.reset(); info.autoReset = reset; }
    };
    s.projections = () => {
      const {camera,mapped} = preview;
      const {clientWidth:w,clientHeight:h} = window.spaceFeature('renderer').domElement;
      const pixel = (cam: import('three').PerspectiveCamera,[x,y,z]: readonly number[]) => {
        const p = cam.position.clone().set(x,z,-y).project(cam);
        return [(p.x+1)*w/2,(1-p.y)*h/2];
      };
      return Object.fromEntries(Object.entries(landmarks).map(([id,{plan,target}]) => {
        const eye = preview.pose.position, local = cabinEyeToShip(target);
        const predicted = pixel(camera,local), observed = pixel(mapped,target);
        const error = Math.hypot(predicted[0]-observed[0], predicted[1]-observed[1]);
        const degrees = (point: readonly number[]) => shipBearing(eye,point)*180/Math.PI;
        return [id,{plan:degrees(plan),aim:degrees(target),predicted,observed,error}];
      }));
    };
    return {landmarks, gpu:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
  });
  assert.equal(Object.keys(setup.landmarks).length,5);
  const pose = async (s: number,p: number,yaw: number,pitch: number) => {
    await page.evaluate(value => { window.spaceFeature('shipPreview').pose = value; },{surface:'weather',position:[s,p],yaw,pitch});
    await waitRender(page);
  };
  const shot = async (name: string) => {
    await waitRender(page);
    const file = name+'-'+tier+'.jpg';
    const state = await page.evaluate(() => {
      const s = window.__space, {pose, camera, mapped, target, study} = window.spaceFeature('shipPreview');
      const water = study.scene.getObjectByName('ship-water');
      if (!window.isReviewMesh(water)) throw new Error('Missing ship water');
      const wave = water.geometry.attributes.position;
      return {pose, viewport:[innerWidth,innerHeight], fov:camera.fov, mapped:mapped.position.toArray(),
        target:target && [target.width,target.height], live:s.live, lit:study.lit, cost:window.spaceFeature('cost'),
        wave:wave.getY(Math.floor(wave.count/2)), points:window.spaceFeature('projections')()};
    });
    await page.screenshot({type:'jpeg',quality:94,path:join(directory,file)});
    shots[name] = {file,...state};
    console.log(file,state.pose.position,state.live,state.target,state.cost.calls);
    assert.ok(state.live.length <= 1);
    return state;
  };
  const move = async (key: string,steps: number) => {
    await page.evaluate(n => {
      const s = window.__space, step = s.step;
      s.remaining = n;
      s.step = () => {
        if (s.keys.moving()) {
          if (!s.remaining) return;
          s.remaining--;
          s.lastStep = performance.now()-100;
        }
        step.call(s);
      };
      s.resume = () => { s.step = step; };
    },steps);
    await page.keyboard.down(key);
    try { await page.waitForFunction(() => !window.__space.remaining); }
    finally { await page.keyboard.up(key); await page.evaluate(() => window.spaceFeature('resume')()); }
  };

  const rail = await shot('04-rail');
  assert.equal(!!rail.target,tier==='full');
  await page.evaluate(() => { window.__space.studySeconds = window.spaceFeature('studySeconds') + 1; });
  const wave = await shot('04-wave');
  assert.notEqual(wave.wave,rail.wave);
  await move('KeyD',8);
  const strafe = await shot('04-strafe');
  assert.ok(Math.abs(strafe.pose.position[0]-rail.pose.position[0])>.5);
  assert.ok(Math.abs(strafe.points.telescope.aim-rail.points.telescope.aim)>.01);
  await pose(11,-1.5,1.49,.11);
  const mast = await shot('05-mast');
  await move('KeyW',10);
  const forward = await shot('05-forward');
  assert.ok(forward.pose.position[0]-mast.pose.position[0]>1);
  await move('KeyS',10);
  await pose(18,3.1,-1.02,.17);
  await shot('06-painting');
  await pose(34,0,Math.PI/2,.04);
  await shot('07-cork');
  await pose(18,-3.1,3.25,.44);
  const roof = await shot('08-roof');
  assert.deepEqual(roof.live,['sky-room']);

  await page.setViewportSize(portrait);
  await pose(18,-3.1,3.83,-.20);
  const scope = await shot('04-portrait-telescope');
  await move('ArrowLeft',9);
  const bed = await shot('04-portrait-bed');
  assert.deepEqual(scope.pose.position,bed.pose.position);
  assert.ok(scope.points.telescope.error<2 && bed.points.daybed.error<2);
  assert.ok(scope.points.daybed.observed[0]<0 && bed.points.telescope.observed[0]>portrait.width);
  await page.setViewportSize(desktop);
  await pose(18,-3.1,3.25,.44);
  if (tier==='full') {
    await page.evaluate(() => { window.__space.shipFailure = 'optics'; });
    await waitRender(page);
    await page.evaluate(() => { window.__space.shipFailure = null; });
    const direct = await shot('08-direct');
    assert.equal(direct.target,null);
  }
  const bearings = [];
  for (const s of [0,17,40.8]) {
    for (const id of Object.keys(setup.landmarks)) {
      const point = await page.evaluate(({s,id}) => {
        const v = window.spaceFeature('shipPreview');
        v.pose = {surface:'weather',position:[s,0],yaw:0,pitch:0};
        return window.spaceFeature('projections')()[id];
      },{s,id});
      await pose(s,0,Math.PI/2-point.aim*Math.PI/180,0);
      const projected = await page.evaluate(id => window.spaceFeature('projections')()[id],id);
      bearings.push({s,id,...projected});
      assert.ok(projected.error<2,JSON.stringify(projected));
    }
  }
  // Start a fresh full target after testing the direct fallback. Fail with
  // the live skylight in view, while the alternate furniture is still bound.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__space.aboard);
  await page.locator('#ship-button').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !!window.__space.shipPreview);
  await pose(18,-3.1,3.25,.44);
  const beforeFailure = await page.evaluate(() => {
    const s = window.__space;
    const saved = {live:s.live, hasTarget:!!window.spaceFeature('shipPreview').target};
    s.shipFailure = 'room';
    return saved;
  });
  assert.deepEqual(beforeFailure,{live:['sky-room'],hasTarget:tier==='full'});
  await page.waitForFunction(() => !window.__space.shipPreview);
  const returned = await page.evaluate(() => {
    const s = window.__space; s.shipFailure = null;
    return {state:s.state, target:window.spaceFeature('renderer').getRenderTarget()===null};
  });
  assert.deepEqual(returned.state.position,shipBaselinePose.position);
  assert.ok(returned.target);
  assert.ok(warnings.some(w=>w.includes('Injected mapped room failure')));
  if (tier==='full') assert.ok(warnings.some(w=>w.includes('Injected optics failure')));
  await page.screenshot({type:'jpeg',quality:94,path:join(directory,'02-recovery-'+tier+'.jpg')});
  await page.evaluate(() => {
    window.__space.state = {place:'cabin',floor:1,position:[3.5,8.2],yaw:2*Math.PI-1.05,pitch:-.23};
  });
  await waitRender(page);
  await page.locator('#scope-button').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__space.observing && document.querySelector<HTMLElement>('#eyepiece')?.hidden === false);
  await waitRender(page);
  const reentry = 'telescope-reentry-'+tier+'.jpg';
  await page.screenshot({type:'jpeg',quality:94,path:join(directory,reentry)});
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__space.observing);
  await page.close();
  assert.deepEqual(errors,[]);
  return {query,setup,shots,bearings,beforeFailure,returned,reentry,warnings:warnings.map(w=>w.split('\n')[0])};
}

export async function checkStudy(context: ShipCheck) {
  const {browser,directory} = context;
  const report: {browser: string; full?: Awaited<ReturnType<typeof inspect>>; plain?: Awaited<ReturnType<typeof inspect>>} = {browser:browser.version()};
  for (const tier of ['full','plain'] as const) {
    report[tier] = await inspect(context,tier);
    await writeFile(join(directory,'study.json'),JSON.stringify(report,null,2)+'\n');
  }
}
