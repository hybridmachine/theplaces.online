import {installFeatureCheck} from './browser-assertions.ts';
import type {Page, Browser} from 'playwright';
import {mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {DEG, horizontalDirection} from '../shared/celestial.ts';
import {PLANETS} from '../shared/telescope.ts';
import {WORLD_DAY, realTime} from '../shared/world.ts';

// The world times from the design are absolute days, not day-of-year values.
export const cases: Record<string, number[]> = {
  Venus: [1403, 7, 0, 132.5, 32.5], Mars: [806, 20, 10, 137.1, 52.5],
  Jupiter: [311, 3, 0, 133.7, 55.3], Saturn: [1703, 3, 0, 138.4, 51.6],
  Uranus: [332, 21, 30, 134.9, 53.9], Neptune: [1680, 2, 0, 153.6, 40.8],
};
const waitRender = async (page: Page) => {
  const before = await page.evaluate(() => window.__space.lastStep);
  await page.waitForFunction(t => window.__space.lastStep !== t, before);
};

export async function checkTelescope(browser: Browser, base: string, directory: string, check: (name: string, pass: unknown, detail?: unknown) => void) {
  await mkdir(directory, {recursive:true});
  const errors: string[] = [];
  const open = async (tier: string, phone: boolean, query = '') => {
    const page = await browser.newPage({viewport: phone ? {width:390,height:844} : {width:1280,height:800}, hasTouch:phone});
    page.on('pageerror', e => errors.push(e.message));
    const blocked = new Set();
    if (tier === 'plain' && !query) await page.route('**/lakeside-telescope-v1/*.webp', route => {
      blocked.add(route.request().url());
      return route.abort();
    });
    page.on('console', m => {
      if (m.type() !== 'error') return;
      const url = m.location().url;
      if (blocked.has(url) && m.text().startsWith('Failed to load resource')) return;
      errors.push(tier + ' ' + url + ' ' + m.text());
    });
    await page.addInitScript(() => localStorage.setItem('a-view:place:lakeside-cottage', JSON.stringify({
      version:2, place:'cabin', floor:1, position:[3.5,8.2], yaw:2*Math.PI-1.05, pitch:-.23,
    })));
    await page.addInitScript(installFeatureCheck);
    await page.goto(base + '/?check&tier=' + tier + query);
    await page.waitForFunction(() => window.__space?.shown && window.__space.sky?.clouds.visible && window.__space.lastStep);
    await waitRender(page);
    return page;
  };
  const shot = (page: Page, name: string) => page.screenshot({path:directory + '/telescope-' + name + '.jpg',quality:92});
  const sightings: Record<string, Record<string, {angle: number; changed: number; clears: boolean; photo: boolean; visible: boolean}>> = {};
  for (const [tier, phone] of [['full',false],['light',true],['plain',false]] as const) {
    const page = await open(tier, phone);
    const key = phone ? 'phone' : tier;
    const button = page.locator('#scope-button');
    const pose = await page.evaluate(() => JSON.stringify(window.__space.state));
    if (tier === 'full') {
      await page.waitForTimeout(6500); // Let the arrival greeting finish.
      await shot(page, 'room');
    }
    const lazy = await page.evaluate(() => !performance.getEntriesByType('resource').some(e => /telescope/.test(e.name)));
    await button.evaluate(b => {
      b.addEventListener('click', () => {
        window.__space.loadingPrompt = b.textContent === 'Cancel' && !b.hasAttribute('aria-describedby') &&
          Boolean(document.querySelector<HTMLElement>('#eyepiece')?.hidden);
      }, {once:true});
    });
    const start = await page.evaluate(() => performance.now());
    if (phone) await button.tap();
    else { await button.focus(); await page.keyboard.press('Enter'); }
    await page.waitForFunction(() => window.__space.observing && document.querySelector<HTMLElement>('#eyepiece')?.hidden === false);
    const openMs = Math.round(await page.evaluate(() => performance.now()) - start);
    const moved = await page.evaluate(() => window.spaceFeature('scope').aim);
    await page.keyboard.down('ArrowUp'); await waitRender(page); await page.keyboard.up('ArrowUp');
    if (phone) await page.touchscreen.tap(192,400);
    const aimed = await page.evaluate(initial => {
      const s = window.__space;
      return !s.route && window.spaceFeature('scope').aim.some((x,i) => x !== initial[i]);
    }, moved);
    // Pin only this page's displayed time. Suppress the cloud layer for unambiguous pixel comparisons.
    await page.evaluate(() => {
      const s = window.__space, render = s.render.bind(s);
      s.render = (snapshot, now, study) => {
        if (!snapshot) return;
        s.drawFixture = () => render(snapshot, snapshot.world.epoch + (s.offset ?? 0), null);
        return s.offset == null ? render(snapshot, now, study) : s.drawFixture();
      };
      window.spaceFeature('sky').clouds.visible = false;
    });
    for (const [name, [day,h,m,az,el]] of Object.entries(cases)) {
      const offset = realTime(0, (day + (h + m/60)/24) * WORLD_DAY);
      await page.evaluate(({offset,aim}) => {
        const s = window.__space;
        s.offset = offset; window.spaceFeature('scope').aim = aim;
      }, {offset,aim:horizontalDirection(az*DEG,el*DEG)});
      await waitRender(page);
      if (tier !== 'plain' && !['Mars','Venus'].includes(name))
        await page.waitForFunction(name => window.spaceFeature('scope').discs.find(d => d.name===name)?.material.uniforms.hasPhoto.value, name);
      await waitRender(page);
      const info = await page.evaluate(name => {
        const s = window.__space, t = window.spaceFeature('scope'), mesh = t.discs.find(d => d.name===name);
        const planet = t.planets.find(p => p.name===name), draw = s.drawFixture;
        if (!mesh || !planet || !draw) throw new Error('Missing telescope fixture ' + name);
        const target: number[] = planet.direction;
        const angle = Math.acos(Math.min(1,target.reduce((sum,x,i)=>sum+x*t.aim[i],0)))*180/Math.PI;
        const gl = window.spaceFeature('renderer').getContext();
        const read = () => {
          draw();
          const point = mesh.position.clone().add(t.camera.position).project(t.camera);
          const pixels = new Uint8Array(32*32*4);
          gl.readPixels(Math.round((point.x+1)*gl.drawingBufferWidth/2)-16, Math.round((point.y+1)*gl.drawingBufferHeight/2)-16,
            32,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return pixels;
        };
        const original = mesh.material;
        const shown = read();
        original.visible = false;
        const hidden = read();
        original.visible = true;
        draw();
        const changed = shown.reduce((n,x,i)=>n+Number(i%4!==3 && Math.abs(x-hidden[i])>10),0);
        return {angle,changed,clears:t.mount.clears(t.aim),photo:original.uniforms.hasPhoto.value,visible:mesh.visible};
      },name);
      (sightings[name] ??= {})[key] = info;
      if (tier !== 'plain') await shot(page, key + '-' + name);
    }
    // Compare forced frames at the same world instant, including cloud layers and GPU readback.
    const timing = await page.evaluate(() => {
      const s=window.__space, gl=window.spaceFeature('renderer').getContext(), bytes=new Uint8Array(4);
      window.spaceFeature('sky').clouds.visible=true;
      const measure = (draw: () => void) => {
        const flush=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        const trials=[];
        draw(); flush();
        for(let k=0;k<5;k++){
          const start=performance.now();
          for(let i=0;i<10;i++) draw();
          flush();
          trials.push((performance.now()-start)/10);
        }
        return trials.sort((a,b)=>a-b)[2];
      };
      if (!s.drawFixture) throw new Error('Missing telescope fixture');
      const scopeMs=measure(s.drawFixture);
      const saved=s.state;
      s.state={place:'yard',...s.arrival};
      s.observing=false;
      const yardMs=measure(s.drawFixture);
      s.state=saved;
      s.observing=true;
      s.offset=null;
      return {scopeMs,yardMs};
    });
    await waitRender(page);
    if (phone) await button.tap(); else await page.keyboard.press('Escape');
    await waitRender(page);
    const restored = await page.evaluate(pose => {
      const s = window.__space;
      return !s.observing && !s.route && JSON.stringify(s.state) === pose && !window.spaceFeature('sky').object3d.children.includes(window.spaceFeature('scope').stars) &&
        document.querySelector<HTMLElement>('#eyepiece')?.hidden && !document.querySelector('#scope-button')?.hasAttribute('aria-describedby');
    },pose);
    // In the same task as a cached open or close the canvas still shows the previous frame.
    const entering = await button.evaluate(b => {
      if (!(b instanceof HTMLElement)) throw new Error('Missing telescope button');
      b.click();
      return window.__space.loadingPrompt && document.querySelector<HTMLElement>('#eyepiece')?.hidden && !b.hasAttribute('aria-describedby');
    });
    await waitRender(page);
    const leaving = await button.evaluate(b => {
      const mask = document.querySelector<HTMLElement>('#eyepiece');
      if (!mask) throw new Error('Missing eyepiece');
      const active = !mask.hidden && b.getAttribute('aria-describedby') === 'scope-help' &&
        Math.abs(mask.getBoundingClientRect().width - window.spaceFeature('scope').diameter) < 1;
      if (!(b instanceof HTMLElement)) throw new Error('Missing telescope button');
      b.click();
      return active && !mask.hidden;
    });
    await waitRender(page);
    const transitions = entering && leaving && await page.locator('#eyepiece').isHidden() &&
      !await button.getAttribute('aria-describedby');
    check('Telescope loads on demand, aims and returns to the walking pose on ' + tier,
      lazy && aimed && restored && transitions && timing.scopeMs <= 1.1 * timing.yardMs,
      {lazy,aimed,restored,transitions,openMs,...timing});
    if (tier === 'full') {
      // Resume the unmodified app clock for interaction tests.
      await page.locator('#pause-button').click();
      await button.click();
      await waitRender(page);
      const frozen = await page.evaluate(() => window.__space.lastCelestial);
      await page.mouse.move(610,410); await page.mouse.down(); await page.mouse.move(710,440); await page.mouse.up();
      await waitRender(page);
      const paused = await page.evaluate(t => {
        const s = window.__space;
        return s.lastCelestial === t && window.spaceFeature('scope').aim !== window.spaceFeature('scope').mount.axis;
      }, frozen);
      await page.locator('#pause-button').click();
      await page.emulateMedia({reducedMotion:'reduce'});
      await waitRender(page);
      const held = await page.evaluate(()=>window.__space.lastCelestial);
      await page.waitForTimeout(150);
      const reduced = await page.evaluate(t => window.__space.lastCelestial === t,held);
      for (const study of ['night','rain','day']) {
        await page.locator('#about-button').click();
        await page.locator('[data-light="'+study+'"]').click();
        await waitRender(page);
        await page.waitForSelector('#toast.show',{state:'hidden'});
        await shot(page,study);
      }
      await page.locator('#return-live').click();
      await waitRender(page);
      const cycles = await page.evaluate(async () => {
        const s = window.__space, scope=window.spaceFeature('scope');
        const frame=()=>new Promise(resolve=>setTimeout(resolve,100));
        const counts=()=>({...window.spaceFeature('renderer').info.memory, programs:window.spaceFeature('renderer').info.programs?.length ?? 0});
        const before=counts();
        for(let i=0;i<10;i++){
          s.stepBack(); await frame(); await s.observe(); await frame();
        }
        return {before, after:counts(), reused:s.scope===scope};
      });
      await page.locator('#arrival-button').click();
      await page.waitForFunction(()=>!window.__space.observing && window.__space.state.place==='yard');
      check('Telescope pause, drag, reduced motion, repeat entry and Return to arrival',
        paused && reduced && cycles.reused && cycles.after.geometries===cycles.before.geometries &&
        cycles.after.textures===cycles.before.textures, {paused,reduced,cycles});
    }
    if (phone) {
      await button.tap();
      await page.setViewportSize({width:844,height:390}); await waitRender(page);
      await shot(page,'landscape');
      const fit = await page.evaluate(() => {
        const b=(document.querySelector('#scope-button') ?? (() => { throw new Error('Missing element ' + '#scope-button'); })()).getBoundingClientRect();
        const e=(document.querySelector('#eyepiece') ?? (() => { throw new Error('Missing element ' + '#eyepiece'); })()).getBoundingClientRect();
        return b.bottom<=innerHeight && b.top>=e.bottom && Math.abs(e.width-e.height)<1;
      });
      await page.evaluate(()=>window.spaceFeature('renderer').forceContextLoss());
      await page.waitForSelector('#painting', {state:'visible'});
      const fallback = await page.locator('#eyepiece').isHidden() && await button.isHidden();
      check('Touch landscape keeps the eyepiece circular and context loss restores the painting',fit && fallback,{fit,fallback});
    }
    await page.close();
  }
  for (const name of PLANETS) {
    const shots = sightings[name], photo = !['Venus','Mars'].includes(name);
    check(name + ' clears the skylight and changes the rendered pixels on desktop, touch and procedural fallback',
      !!shots && Object.keys(shots).length===3 && Object.entries<{clears: boolean; visible: boolean; angle: number; changed: number; photo: boolean}>(shots).every(([key,r]) =>
        r.clears && r.visible && r.angle < 5 && r.changed > 40 && r.photo === (key !== 'plain' && photo)), {fixture:cases[name],shots});
  }
  const bare = await open('plain',false,'&bare=1');
  const unavailable = await bare.locator('#scope-button').isHidden();
  await bare.close();
  check('Six distinct planets, no prompt in a bare room and no telescope errors',
    new Set(PLANETS).size===6 && Object.keys(sightings).length===6 && unavailable && !errors.length,{errors,unavailable});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = process.env.INTERIOR_VALIDATION_DIR || 'docs/interior-validation';
  const browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE, args:['--use-gl=angle']});
  const results: {name: string; pass: unknown; detail?: unknown}[] = [];
  try {
    await checkTelescope(browser,process.env.SKY_PREVIEW_URL || 'http://127.0.0.1:4190',directory,(name,pass,detail)=>{
      results.push({name,pass,detail});
      console.log(pass ? 'PASS' : 'FAIL',name,pass ? '' : detail);
      if (!pass) process.exitCode=1;
    });
  } finally {
    await browser.close();
    await writeFile(directory + '/telescope-results.json',JSON.stringify(results,null,2)+'\n');
  }
}
