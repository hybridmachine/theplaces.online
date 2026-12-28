import type {ShipCheck} from './ship-browser-types.ts';
// Ordinary visitor URLs, with neither check globals nor forced quality tiers.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PLACE_KEY} from '../public/visit-memory.ts';

// What names the ship in its path and is small enough to come with any view: the crossing's own rules, and her plan, which the visitor's
// map is drawn from. Where an object may lie is asked of her walk as well. Everything else waits until she is boarded.
const ALWAYS=['/shared/lakeside-ship.js','/space/ship-transition.js','/shared/ship-plan.js'];

/** Each visitor as they come, and again with the objects they may find switched off. */
export async function checkPublic(context: ShipCheck) {
  const visits=(await Promise.all([visitors(context,true),visitors(context,false)])).flat();
  await writeFile(join(context.directory,'public.json'),JSON.stringify({browser:context.browser.version(),visits},null,2)+'\n');
}

async function visitors({browser,base,directory,shipBaselinePose}: ShipCheck,mementos: boolean) {
  const visits=[], allowed=mementos?[...ALWAYS,'/shared/ship-walk.js']:ALWAYS;
  const address=(...options: string[])=>'/'+[...options,...mementos?[]:['mementos=0']].map((o,i)=>(i?'&':'?')+o).join('');
  for(const mode of ['yard','keyboard','phone','legacy']) {
    const phone=mode==='phone', url=mode==='legacy'?address('ship=1'):address();
    const viewport=phone?{width:390,height:844}:{width:1440,height:810};
    const initialStorage=mode==='yard'?[]:[{name:PLACE_KEY,value:JSON.stringify({version:2,...shipBaselinePose})}];
    const page=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:phone,isMobile:phone,
      storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:initialStorage}]}});
    const errors: string[] = [],requests: string[]=[],steps: {name:string;url:string;description:string|null;detailRequests:number;shot?:string}[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{
      const path=new URL(r.url()).pathname;
      if(/\/(?:lakeside-)?ship[./-]/.test(path) && !allowed.includes(path)) requests.push(path);
    });
    const board=page.getByRole('button',{name:'Step aboard',exact:true});
    const leave=page.getByRole('button',{name:'Return to Sky Room',exact:true});
    const cabin=/Inside the cabin, in the sky room.*ship in a bottle/i;
    async function check(name: string,pattern: RegExp) {
      const scene=page.locator('#scene-description').filter({hasText:pattern});
      await scene.waitFor({state:'attached'});
      assert.equal(await page.evaluate(()=>!!window.__space),false);
      const shot=phone?'phone-'+(mementos?'':'without-objects-')+name+'.jpg':undefined;
      if(shot) await page.screenshot({path:join(directory,shot),quality:90});
      steps.push({name,url:page.url().slice(base.length),description:await scene.textContent(),detailRequests:requests.length,shot});
    }
    try {
      await page.goto(base+url);
      await page.locator('#space').waitFor();
      if(mode==='yard') {
        await check('yard',/Year \d+/);
        assert.ok(await page.locator('#ship-button').isHidden());
        assert.equal(requests.length,0,requests.join());
      } else {
        await board.waitFor();
        await check('pedestal',cabin);
        assert.equal(requests.length,0,requests.join());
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
          await page.goto(base+address('ship=0'));
          await page.locator('#space').waitFor();
          await check('opt-out',cabin);
          await page.keyboard.press('Enter');
          await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
          assert.ok(await page.locator('#ship-button').isHidden());
          assert.ok(await page.locator('body.aboard').count()===0);
          assert.equal(requests.length,0,requests.join());
        } else {
          if(phone) await leave.tap();
          else await page.keyboard.press('Escape');
          await board.waitFor();
          await check('return',cabin);
        }
      }
      console.log(mementos?mode:mode+' without objects',steps.map(step=>step.name));
      visits.push({mode,mementos,viewport,steps,errors});
    } finally { await page.close(); }
    assert.deepEqual(errors,[]);
  }
  return visits;
}
