import {installFeatureCheck} from './browser-assertions.ts';
import {activate} from './browser-assertions.ts';
import type {Browser} from 'playwright';
import {mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {PICTURES} from '../shared/lakeside-pictures.ts';

// [floor, visitor, target] in cabin coordinates. The stair pictures use different floor origins.
const views: Record<string, [number, number[], number[]]> = {
  living: [0, [2.5, 3.4], [1.6, 0, 1.52]],
  autumn: [0, [4.8, 5.6], [7, 6, 1.5]],
  hearth: [0, [1.55, 5.9], [0, 5.6, 1.5]],
  stairs: [0, [10.1, 1.25], [11, 2.1, 2.1]],
  kitchen: [0, [3.55, 9.9], [3.25, 12, 1.65]],
  dining: [0, [9, 7.7], [11, 9.45, 1.54]],
  study: [0, [15.8, 2.1], [18, 2.61, 1.54]],
  passage: [0, [12.5, 5.45], [13.5, 7, 1.5]],
  master: [0, [14.5, 8.8], [14.5, 12, 1.5]],
  blossoms: [0, [12.7, 9.8], [11, 9.4, 1.5]],
  orchard: [0, [15.9, 9.45], [15.5, 7, 1.52]],
  upper: [1, [8.4, 5.8], [11, 4.75, 4.1]],
  landing: [1, [9.6, 1.1], [7, 1.6, 4.5]],
  boats: [1, [8.65, 5.5], [7, 5.4, 4.5]],
  moon: [1, [8.9, 8.4], [7, 7.95, 4.52]],
  biwa: [1, [2.2, 4.95], [0, 5.4, 4.5]],
  snow: [1, [5.2, 4.8], [5.2, 7, 4.54]],
  fuji: [1, [16.5, 3.5], [18, 3.4, 4.5]],
  storm: [1, [14.3, 5.1], [13.5, 7, 4.54]],
};

export async function checkPictures(browser: Browser, base: string, directory: string, check: (name: string, pass: unknown, detail?: unknown) => void) {
  await mkdir(directory, {recursive:true});
  for (const [tier, mode] of [['full','loaded'], ['light','phone'], ['plain','failed'], ['full','bare'], ['plain','yard']]) {
    const page = await browser.newPage({viewport:mode === 'phone' ? {width:390,height:844} : {width:1280,height:800}});
    try {
      const errors: string[] = [], requests = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('request', r => {
        if (r.url().includes('wall-art.webp')) requests.push(r.url());
        if (r.url().includes('metmuseum.org')) errors.push(r.url());
      });
      if (mode === 'failed') await page.route('**/wall-art.webp*', r => r.fulfill({contentType:'image/webp',body:'invalid'}));
      if (mode !== 'yard') await page.addInitScript(() => localStorage.setItem('a-view:place:lakeside-cottage',
        JSON.stringify({version:2,place:'cabin',floor:0,position:[4.2,3],yaw:0,pitch:0})));
      await page.addInitScript(installFeatureCheck);
      await page.goto(base + '/?check&tier=' + tier + (mode === 'bare' ? '&bare=1' : ''));
      await page.waitForFunction(() => window.__space?.shown && window.__space.lastStep);
      const bare = mode === 'bare' || mode === 'yard', loaded = !bare && mode !== 'failed';
      const before = await page.evaluate(async () => {
        const s = window.__space;
        await s.wallArtRequest;
        s.inside?.buildRest();
        return s.lastStep;
      });
      await page.waitForFunction(t => window.__space.lastStep !== t, before);
      const state = await page.evaluate(() => {
        const s = window.__space;
        const meshes: import('three').Mesh[] = [];
        s.inside?.scene.traverse(m => { if (m.name === 'furniture-pictures' && window.isReviewMesh(m)) meshes.push(m); });
        return {fallback: false, built:!!s.inside, pieces:meshes.reduce((sum,m) => sum + [...window.requireValue(m.parent, 'picture group').userData.pieces.values()]
          .filter(ranges => ranges.some((r: {mesh: string}) => r.mesh === m.name)).length, 0),
          meshes:meshes.length, maps:meshes.filter(m => !Array.isArray(m.material) && 'map' in m.material && m.material.map && m.material.map === s.wallArt).length,
          titles:s.pictureTitles, skipped:s.skippedPieces,
          describesLakeGeorge:document.querySelector('#scene-description')?.textContent?.includes('Lake George')};
      });
      if (!bare) {
        await page.waitForTimeout(6500); // Let the arrival message fade before judging detail.
        for (const light of mode === 'loaded' ? ['day','night'] : ['day']) {
          await page.locator('[data-light="' + light + '"]').evaluate(activate);
          for (const name of mode === 'loaded' ? Object.keys(views) : ['living','moon']) {
            const before = await page.evaluate(([floor,position,[a,d,z]]) => {
              const s = window.__space, x = a-position[0], y = d-position[1];
              s.state = {place:'cabin',floor,position,yaw:Math.atan2(x,y),pitch:Math.atan2(z-floor*3-1.6,Math.hypot(x,y))};
              return s.lastStep;
            }, views[name]);
            await page.waitForFunction(t => window.__space.lastStep !== t, before);
            await page.screenshot({path:directory + '/picture-' + mode + '-' + name + '-' + light + '.jpg',quality:91});
          }
        }
        state.fallback = await page.evaluate(() => {
          const s = window.__space;
          window.spaceFeature('inside').fallBack();
          const m = window.spaceFeature('inside').scene.getObjectByName('furniture-pictures');
          return window.isReviewMesh(m) && !Array.isArray(m.material) && 'isMeshLambertMaterial' in m.material && !!m.material.isMeshLambertMaterial && 'map' in m.material && m.material.map === (s.wallArt ?? null);
        });
      }
      const ok = !errors.length && !state.skipped.length && requests.length === (bare ? 0 : 1) &&
        state.built === (mode !== 'yard') && state.pieces === (bare ? 0 : Object.keys(PICTURES).length) &&
        state.meshes === (bare ? 0 : 10) && state.maps === (loaded ? 10 : 0) &&
        state.describesLakeGeorge === loaded && state.titles.length === (loaded ? 3 : 0) && (bare || state.fallback);
      check('Wall pictures, ' + mode + ' on ' + tier, ok, {...state,requests:requests.length,errors});
    } finally { await page.close(); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE, args:['--use-gl=angle']});
  const dir = process.env.INTERIOR_VALIDATION_DIR || 'docs/interior-validation', results: {name: string; pass: unknown; detail?: unknown}[] = [];
  try {
    await checkPictures(browser, process.env.SKY_PREVIEW_URL || 'http://127.0.0.1:4190', dir, (name,pass,detail) => {
      results.push({name,pass,detail});
      console.log(pass ? 'PASS' : 'FAIL', name, detail);
      if (!pass) process.exitCode = 1;
    });
    await writeFile(dir + '/picture-results.json', JSON.stringify({results},null,2) + '\n');
  } finally { await browser.close(); }
}
