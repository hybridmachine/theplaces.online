import type {ShipCheck} from './ship-browser-types.ts';
// Ordinary visitor URLs, with neither check globals nor forced quality tiers.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PLACE_KEY} from '../public/visit-memory.ts';

export async function checkPublic({browser,base,directory,shipBaselinePose}: ShipCheck) {
  const visits=[];
  for(const mode of ['yard','keyboard','phone','legacy']) {
    const phone=mode==='phone', url=mode==='legacy'?'/?ship=1':'/';
    const viewport=phone?{width:390,height:844}:{width:1440,height:810};
    const initialStorage=mode==='yard'?[]:[{name:PLACE_KEY,value:JSON.stringify({version:2,...shipBaselinePose})}];
    const page=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:phone,isMobile:phone,
      storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:initialStorage}]}});
    const errors: string[] = [],requests: string[]=[],steps: {name:string;url:string;description:string|null;detailRequests:number;shot?:string}[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{
      const path=new URL(r.url()).pathname;
      if(/\/(?:lakeside-)?ship[./-]/.test(path) && path!=='/shared/lakeside-ship.js') requests.push(path);
    });
    const board=page.getByRole('button',{name:'Step aboard',exact:true});
    const leave=page.getByRole('button',{name:'Return to Sky Room',exact:true});
    const cabin=/Inside the cabin, in the sky room.*ship in a bottle/i;
    async function check(name: string,pattern: RegExp) {
      const scene=page.locator('#scene-description').filter({hasText:pattern});
      await scene.waitFor({state:'attached'});
      assert.equal(await page.evaluate(()=>!!window.__space),false);
      const shot=phone?'phone-'+name+'.jpg':undefined;
      if(shot) await page.screenshot({path:join(directory,shot),quality:90});
      steps.push({name,url:page.url().slice(base.length),description:await scene.textContent(),detailRequests:requests.length,shot});
    }
    try {
      await page.goto(base+url);
      await page.locator('#space').waitFor();
      if(mode==='yard') {
        await check('yard',/Year \d+/);
        assert.ok(await page.locator('#ship-button').isHidden());
        assert.equal(requests.length,0);
      } else {
        await board.waitFor();
        await check('pedestal',cabin);
        assert.equal(requests.length,0);
        if(phone) await board.tap();
        else await page.keyboard.press('Enter');
        await leave.waitFor();
        await check('aboard',/Aboard the Celestial.*Return to Sky Room/);
        assert.ok(requests.includes('/space/ship/index.js'));
        if(mode==='keyboard') {
          await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)??'null')?.place==='ship',PLACE_KEY);
          const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'null'),PLACE_KEY);
          assert.equal(saved.version,4);
          assert.deepEqual(saved.home.position,shipBaselinePose.position);
          await page.reload();
          await leave.waitFor();
          await check('restored',/Aboard the Celestial/);
          requests.length=0;
          await page.goto(base+'/?ship=0');
          await page.locator('#space').waitFor();
          await check('opt-out',cabin);
          await page.keyboard.press('Enter');
          await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
          assert.ok(await page.locator('#ship-button').isHidden());
          assert.ok(await page.locator('body.aboard').count()===0);
          assert.equal(requests.length,0);
        } else {
          if(phone) await leave.tap();
          else await page.keyboard.press('Escape');
          await board.waitFor();
          await check('return',cabin);
        }
      }
      console.log(mode,steps.map(step=>step.name));
      visits.push({mode,viewport,steps,errors});
    } finally { await page.close(); }
    assert.deepEqual(errors,[]);
  }
  await writeFile(join(directory,'public.json'),JSON.stringify({browser:browser.version(),visits},null,2)+'\n');
}
