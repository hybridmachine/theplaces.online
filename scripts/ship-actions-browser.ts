import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck} from './ship-browser-types.ts';
// A continuous passage through companionway A using real inputs. Seed the
// existing cabin save only. The keyboard and touch drivers share the routes
// and movement constraints used by the complete companionway checks.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {WALK} from '../shared/walker.ts';
import {keyboardWalk} from './ship-keyboard-browser.ts';
import {touchWalk,stair,point} from './ship-touch-browser.ts';

const weather=(s: number,p: number)=>point('weather',s,p);
const living=(s: number,p: number)=>point('living',s,p);
const route=[weather(18,-1.4),weather(12.3,-1.4),...stair('A').slice(0,5),
  living(10.89,-1.4),living(6.46,-1.4),living(3.36,-1.4),living(3.36,1.58)];

async function visit({browser,base,directory,shipBaselinePose,waitRender}: ShipCheck,touch: boolean) {
  const viewport=touch?{width:390,height:844}:{width:1000,height:600};
  const input=touch?'phone':'keyboard', tier=touch?'plain':'full';
  const page=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:touch,isMobile:touch,
    reducedMotion:touch?'reduce':'no-preference'});
  const errors: string[] = [],steps: (Awaited<ReturnType<typeof keys.hold>> | Awaited<ReturnType<Awaited<ReturnType<typeof touchWalk>>['target']>>)[]=[],shots: Record<string, {file: string; model: number; motion: boolean; actions?: ReturnType<typeof import('../shared/ship-actions.ts').shipActions>}>={};
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  const keys=keyboardWalk(page,waitRender);
  const action=async (name: string)=>{
    const selector=name.startsWith('#')?name:'[data-ship-action="'+name+'"]';
    if(touch) await page.locator(selector).tap();
    else await keys.press(selector);
    await waitRender(page);
  };
  const state=()=>page.evaluate(()=>window.spaceFeature('shipPreview').controls.state);
  const record=async (name: string)=>{
    const file=input+'-'+name+'.jpg';
    shots[name]={file,...await page.evaluate(()=>{
      const s=window.__space,p=s.shipPreview;
      return {place:s.state.place,model:window.spaceFeature('bottleGroup').userData.celestial.lamp,
        motion:s.motion,pose:p?.pose,eye:p?.camera.position.toArray(),actions:p?.controls.state};
    })};
    await page.screenshot({path:join(directory,file),quality:94});
  };
  try {
    await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p})),shipBaselinePose);
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+'/?check&tier='+tier);
    await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length);
    await page.evaluate(()=>{ const button = document.querySelector<HTMLElement>('[data-light="dusk"]'); if (!button) throw new Error('Missing element ' + '[data-light="dusk"]'); button.click(); });
    await waitRender(page);
    assert.equal(await page.locator('#sound-button').getAttribute('aria-pressed'),'false');
    await record('approach');
    assert.equal(shots.approach.model,1);
    await action('#ship-button');
    await page.waitForFunction(()=>!!window.__space?.shipPreview);
    await waitRender(page);
    await record('aboard');
    assert.equal(shots.aboard.actions?.signal,'steady');
    console.log(input,'at knot');
    const phone=touch?await touchWalk(page,directory,waitRender):null;
    async function follow(points: ReturnType<typeof point>[]) {
      if(phone) for(const p of points) steps.push(await phone.target(p));
      else steps.push(...await keys.follow(points));
    }
    if(!touch) {
      await keys.aboard();
      await keys.hold('ArrowLeft',(await keys.current()).yaw/WALK.turn);
    }
    await follow(route);
    console.log(input,'at desk');
    if(phone) await phone.aim(0,-.58);
    const stance=await keys.current();
    if(touch) {
      // Aim at the actual open page and tap it. A handled prop tap cannot
      // start walking toward the deck visible behind the desk.
      await page.touchscreen.tap(195,422);
      await waitRender(page);
      assert.equal((await state()).mode,'inspection');
    } else await action('log');
    for(const n of [1,2,3]) {
      await action('page-'+n);
      assert.equal((await state()).page,n-1);
    }
    await action('glass');
    assert.equal((await state()).glass,true);
    await page.waitForFunction(()=>document.querySelector('.ship-shard')?.getAnimations().length===0);
    await record('log');
    if(touch) await action('back');
    else await page.keyboard.press('Escape');
    await waitRender(page);
    assert.equal((await state()).mode,'walking');
    assert.deepEqual(await keys.current(),stance);
    await follow([living(1.64,1.58),living(1.64,0)]);
    await action('seat');
    for(const i of [1,2,3,4,5]) await action('shutter-'+i);
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.shutters.every(n=>n===0));
    await record('shut');
    for(const i of [1,2,3,4,5]) await action('shutter-'+i);
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.shutters.every(n=>n===1));
    await record('seated');
    await action('lantern');
    await action('steady');
    assert.equal((await state()).lamp,1);
    await action('closed');
    await record('closed');
    assert.equal(shots.closed.model,0);
    await action('pair');
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.reply===1);
    await record('answer');
    assert.equal(shots.answer.actions?.lamp,1);
    assert.equal(shots.answer.model,1);
    assert.equal(shots.answer.motion,!touch);
    assert.match(shots.answer.actions?.status??'',/long light/);
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.answered);
    assert.equal((await state()).signal,'steady');
    await action('aim');await action('zoom-3');
    await record('aim');
    assert.equal((await state()).zoom,3);
    await action('back');await action('lantern');
    if(touch) await action('closed');
    await action('#ship-button');
    await page.waitForFunction(()=>!window.__space.aboard);
    await waitRender(page);
    await record('returned');
    assert.equal(shots.returned.model,touch?0:1);
    assert.deepEqual(await page.evaluate(()=>window.__space.state.position),shipBaselinePose.position);
    assert.deepEqual(errors,[]);
    const report={browser:browser.version(),viewport,input,tier,study:'dusk',muted:true,steps,shots,errors};
    await writeFile(join(directory,input+'-actions.json'),JSON.stringify(report,null,2)+'\n');
    console.log(input,'returned',shots.returned.model);
  } catch(e) {
    console.log(input,'diagnostics',errors,await page.evaluate(()=>({pose:window.__space?.shipPreview?.pose,
      stage:window.__space?.shipStage,controls:document.querySelector<HTMLElement>('#ship-actions')?.innerText})));
    await page.screenshot({path:join(directory,input+'-failure.jpg')});
    throw e;
  } finally { await page.close(); }
}

export async function checkActions(context: ShipCheck) {
  await visit(context,false);
  await visit(context,true);
}
