import {installFeatureCheck} from './browser-assertions.ts';
import type {Pose} from '../shared/walker.ts';
import type {ShipCheck, RecoveryRow, RecoveryOptions} from './ship-browser-types.ts';
import type {Page} from 'playwright';
// Run through check-ship-browser.ts --recovery against a throwaway world.
// Inject faults in isolated browser contexts. No broken resources ship in the app.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {validShipPose} from '../shared/ship-walk.ts';
import {PLACE_KEY,SHIP_PLAN} from '../public/space/place-memory.ts';

const viewport={width:1000,height:600};
const mark=(surface: string,s: number,p: number,yaw: number,pitch: number)=>({surface,position:[s,p],yaw,pitch});
const poses={
  rail:mark('weather',18,-3.1,3.6,-.2),
  stern:mark('living',1.64,.85,-.91,-.33),
  lookout:mark('lookout',15.25,-.98,2.811,-.348),
  well:mark('hold',36.18,-.61,-1.04,-.71)
};
const action=(id: string)=>'[data-ship-action="'+id+'"]';
const read=(page: Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key) ?? 'null'),PLACE_KEY);
const aboard=(page: Page)=>page.waitForFunction(()=>window.__space?.shipStage==='aboard');
const home=(page: Page)=>page.waitForFunction(()=>window.__space?.canPreviewShip);
const text=(page: Page)=>page.locator('#scene-description').innerText();
async function stand(page: Page,pose: Pose,waitRender: ShipCheck['waitRender']) {
  assert.ok(validShipPose(pose));
  await page.evaluate(p=>{window.spaceFeature('shipPreview').pose=p;},pose);
  await waitRender(page);
}
async function board(page: Page){
  await home(page);
  await page.getByRole('button',{name:'Step aboard'}).press('Enter');
  await aboard(page);
  assert.match(await text(page),/Aboard the Celestial.*Return to Sky Room/);
  assert.ok(await page.getByRole('button',{name:'Return to Sky Room'}).isVisible());
}
async function back(page: Page){
  await page.getByRole('button',{name:'Return to Sky Room'}).press('Enter');
  await home(page);
  // Reduced motion can finish the return synchronously in the click handler.
  // The accessible description changes with the next displayed frame.
  await page.waitForFunction(()=>document.querySelector('#scene-description')?.textContent?.includes('Inside the cabin'));
  assert.ok(await page.locator('#ship-actions').isHidden());
  assert.doesNotMatch(await text(page),/Aboard the Celestial/);
}

export async function checkRecovery({base,browser,directory,shipBaselinePose:pedestal,waitRender}: ShipCheck) {
  const report: {browser: string; viewport: typeof viewport; checks: RecoveryRow[]; captures: object[]}={browser:browser.version(),viewport,checks:[],captures:[]};
  const save=()=>writeFile(join(directory,'recovery.json'),JSON.stringify(report,null,2)+'\n');
  async function visit(name: string,run: (page: import('playwright').Page, row: RecoveryRow, url: string) => Promise<void>,{flags='',tier='full',reduced=false,record={version:2,...pedestal},inject = undefined}: RecoveryOptions={}){
    const context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion:reduced?'reduce':'no-preference'});
    const row: RecoveryRow={name,flags,tier,reduced,errors:[],expected:[],detail:[],blocked:[],ok:false};
    await context.addInitScript(installFeatureCheck);
    const page=await context.newPage();
    const url=base+'/?check&tier='+tier+(flags?'&'+flags:'');
    report.checks.push(row);
    context.on('weberror',error=>row.errors.push(error.error().message));
    context.on('console',m=>{
      if(m.type()!=='error') return;
      const path=m.location().url;
      if(row.failed?.some(f=>path.includes(f)) || (name==='glass shader' && m.text().includes('Material Name: ShipGlass')))
        row.expected.push(m.text().split('\n')[0]);
      else row.errors.push(m.text());
    });
    page.setDefaultTimeout(15000);
    try {
      if(record) await page.addInitScript(([key,data])=>localStorage.setItem(key,JSON.stringify(data)),[PLACE_KEY,record] as const);
      if(inject) await inject(page,row);
      await page.goto(url);
      if(!flags.includes('space=0')){
        await page.waitForFunction(()=>window.__space?.shown && window.__space.lastStep);
        await waitRender(page);
      }
      await run(page,row,url);
      assert.deepEqual(row.errors,[]);
      row.ok=true;
      console.log('PASS',name);
    } catch(error) {
      row.failure=error instanceof Error ? error.message : String(error);
      console.log('FAIL',name,row);
      throw error;
    } finally {
      await context.close();
      await save();
    }
  }
  async function shot(page: Page,name: keyof typeof poses){
    const pose=poses[name];
    await stand(page,pose,waitRender);
    const file=name+'.png';
    await page.screenshot({path:join(directory,file)});
    const meta=await page.evaluate(()=>{
      const s=window.__space, v=window.spaceFeature('shipPreview');
      return {name:v.name,tier:s.tier,mode:v.controls.state.mode,lit:v.decks.lit,target:!!v.target};
    });
    report.captures.push({file,pose,...meta});
  }

  await visit('deck shader and shell failure',async(page,row)=>{
    await home(page);
    // Make just the deck receiver fail to compile. Three checks every
    // program lazily, including programs first needed outside the rail view.
    await page.evaluate(()=>{
      const r=window.spaceFeature('renderer'), gl=r.getContext(), source=gl.shaderSource;
      window.failedShaders=0;
      r.debug.onShaderError=(gl: WebGLRenderingContext,program: WebGLProgram,vs: WebGLShader,fs: WebGLShader)=>{
        if(gl.getShaderSource(fs)?.includes('forced receiver failure')) window.failedShaders++;
        else throw Error('Unexpected shader error');
      };
      gl.shaderSource=function(shader: WebGLShader,code: string){
        if(code.includes('vec3 P=shipP;')) code+='\n#error forced receiver failure\n';
        source.call(this,shader,code);
      };
    });
    await board(page);
    await waitRender(page);
    row.shaders=await page.evaluate(()=>{
      const v=window.spaceFeature('shipPreview');
      return {errors:window.failedShaders,cabin:window.spaceFeature('inside').lit,decks:v.decks.lit,rig:v.study.lit};
    });
    assert.ok(row.shaders.errors>0 && row.shaders.cabin && !row.shaders.decks && row.shaders.rig);
    await page.evaluate(()=>{
      window.spaceFeature('shipPreview').decks.update=()=>{throw Error('required shell failed');};
    });
    await home(page);
    assert.match(await page.locator('#toast').innerText(),/Celestial is unavailable/);
    assert.deepEqual(await page.evaluate(()=>window.__space.state.position),pedestal.position);
    assert.ok(await page.locator('#ship-actions').isHidden());
  });

  await visit('storage denied, reduced motion and context loss',async(page,row)=>{
    // With storage denied the visitor starts in the yard. Load the room
    // before placing the test eye beside the bottle.
    await page.evaluate(async p=>{
      const s=window.__space;
      await s.prefetchInteriorArt();
      s.state=p;
      s.buildInside();
    },pedestal);
    await board(page);
    assert.ok(await page.evaluate(()=>!window.__space.motion && window.__space.memory.dead));
    await stand(page,poses.stern,waitRender);
    await page.locator(action('lantern')).press('Enter');
    await page.locator(action('steady')).press('Enter');
    await back(page);
    await board(page);
    assert.equal(await page.evaluate(()=>window.spaceFeature('shipPreview').controls.state.signal),'steady');
    await shot(page,'well');
    await page.evaluate(()=>window.requireValue(window.spaceFeature('renderer').getContext().getExtension('WEBGL_lose_context'), 'context loss extension').loseContext());
    await page.waitForFunction(()=>document.querySelector<HTMLElement>('#space')?.hidden && document.querySelector<HTMLElement>('#painting')?.hidden === false);
    await page.waitForFunction(()=>document.querySelector('#scene-description')?.textContent?.includes('Celestial') === false);
    assert.ok(await page.locator('#ship-button').isHidden());
    assert.ok(await page.locator('#ship-actions').isHidden());
    row.disposed=await page.evaluate(()=>window.__space.disposed && !window.__space.aboard && !window.__space.renderer);
    assert.ok(row.disposed);
  },{record:null,tier:'plain',reduced:true,inject:(page: Page)=>page.addInitScript(()=>{
    for(const key of ['localStorage','sessionStorage']) Object.defineProperty(window,key,{get(){throw new DOMException('denied','SecurityError');}});
  })});

  await visit('forget, undo and reopen in another tab',async(page,row,url)=>{
    await board(page);
    await stand(page,poses.stern,waitRender);
    await page.locator(action('seat')).press('Enter');
    await page.evaluate(()=>window.__space.flushPlace());
    const record=await read(page);
    assert.equal(record.version,4);
    await page.locator('#notes-button').click();
    await page.locator('#forget-visits').click();
    assert.equal(await read(page),null);
    await page.getByRole('button',{name:'Undo'}).click();
    assert.deepEqual(await read(page),record);
    await page.keyboard.press('Escape');
    const second=await page.context().newPage();
    await second.goto(url);
    await aboard(second);
    row.restored=await second.evaluate(()=>{
      const v=window.spaceFeature('shipPreview');
      return {pose:v.pose,mode:v.controls.state.mode};
    });
    assert.deepEqual(row.restored.pose.position,poses.stern.position);
    assert.equal(row.restored.pose.surface,poses.stern.surface);
    assert.equal(row.restored.mode,'walking');
    await back(second);
    await second.close();
    await page.bringToFront();
    assert.equal(await page.evaluate(()=>window.spaceFeature('shipPreview').controls.state.mode),'seated');
    await back(page);
  },{reduced:true});

  const saved={version:4,plan:SHIP_PLAN,place:'ship',home:pedestal,...poses.stern};
  for(const [flags,place] of [['ship=0','cabin'],['ship=1&oak=0','ship'],['interior=0','yard'],
    ['space=0','painting'],['bare=1','yard'],
    ...['first','4b','4c','4d','4e'].map(slice=>['furnish='+slice,slice==='4e'?'ship':'yard'])]){
    await visit('saved visit with '+flags,async(page,row)=>{
      if(place==='painting'){
        await page.waitForFunction(()=>document.querySelector<HTMLElement>('#space')?.hidden && document.querySelector<HTMLElement>('#painting')?.hidden === false);
        assert.ok(await page.locator('#ship-button').isHidden());
      } else {
        if(place==='ship') await aboard(page);
        row.state=await page.evaluate(()=>{
          const s=window.__space;
          return {place:s.state.place,position:s.state.position,canBoard:s.canPreviewShip,aboard:s.aboard,oak:s.treehouse};
        });
        assert.equal(row.state.place,place);
        if(place==='ship'){
          assert.deepEqual(row.state.position,saved.position);
          if(flags.includes('oak=0')) assert.ok(!row.state.oak);
          await back(page);
        } else {
          if(place==='cabin') assert.deepEqual(row.state.position,saved.home.position);
          assert.ok(!row.state.canBoard && !row.state.aboard);
          assert.ok(await page.locator('#ship-button').isHidden());
        }
      }
      if(place!=='ship') assert.deepEqual(row.detail,[]);
    },{flags,record:saved,reduced:true,inject:async(page: Page,row)=>{
      row.detail=[];
      page.on('request',req=>{
        const path=new URL(req.url()).pathname;
        if(/^\/(space\/ship\/|assets\/lakeside-ship-)/.test(path)) row.detail.push(path);
      });
    }});
  }

  // Hold back the actual module, cancel its first consumer, then board again.
  const {promise: gate, resolve: release}=Promise.withResolvers<void>();
  await visit('late module, second entry and hidden tab',async(page,row)=>{
    const requested=page.waitForRequest('**/ship/index.js');
    await page.locator('#ship-button').click();
    await requested;
    assert.ok(await page.getByRole('button',{name:'Cancel'}).isVisible());
    assert.ok(await page.locator('#keep-button').isDisabled());
    assert.equal(await page.evaluate(async()=>{
      const s=window.__space, first=s.openingShip;
      await s.previewShip();
      return s.openingShip===first && s.captureKind===null;
    }),true);
    await page.keyboard.press('Escape');
    await home(page);
    await page.locator('#ship-button').click();
    release();
    await page.waitForFunction(()=>window.__space.shipStage==='shrinking');
    await page.keyboard.down('w');
    // Playwright's headless tabs can remain simultaneously visible. Exercise
    // the actual blur and visibility handlers with a controlled hidden interval.
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      window.dispatchEvent(new Event('blur'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.keyboard.up('w');
    assert.deepEqual((await read(page)).position,pedestal.position);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await aboard(page);
    await waitRender(page);
    row.after=await page.evaluate(()=>{
      const s=window.__space, v=window.spaceFeature('shipPreview');
      return {moving:s.keys.moving(),aspect:v.camera.aspect,styles:document.querySelectorAll('link[data-ship-css]').length};
    });
    assert.deepEqual(row.after,{moving:false,aspect:390/844,styles:1});
    await page.keyboard.press('Escape');
    await home(page);
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'ship-button');
  },{inject:(page: Page)=>page.route('**/ship/index.js',async route=>{await gate;await route.continue();})});

  await visit('cancel an upload and board without a worker',async(page,row)=>{
    await home(page);
    row.cancel=await page.evaluate(async()=>{
      const s=window.__space,r=window.spaceFeature('renderer'),init=r.initTexture;
      Object.assign(window, {Worker: class { constructor(){throw Error('Module workers unavailable');} }});
      let cancelled=false;
      r.initTexture=function(map: import('three').Texture){
        init.call(r,map);
        r.initTexture=init;
        queueMicrotask(()=>{cancelled=true;s.leaveShip();});
      };
      await s.previewShip();
      return {cancelled,aboard:s.aboard,target:!!r.getRenderTarget(),template:!!s.shipDeckTemplate};
    });
    assert.deepEqual(row.cancel,{cancelled:true,aboard:false,target:false,template:false});
    await board(page);
    row.archives=await page.evaluate(()=>window.__space.shipMetrics.archives);
    assert.ok(row.archives?.every(a=>a.bytes>0));
    await back(page);
  },{reduced:true});

  await visit('procedural boarding without archive support',async(page,row)=>{
    await page.evaluate(()=>{Object.defineProperty(window, 'Worker', {value: undefined}); Object.defineProperty(window, 'DecompressionStream', {value: undefined});});
    await board(page);
    row.archives=await page.evaluate(()=>window.__space.shipMetrics.archives);
    assert.ok(row.archives?.every(a=>!a.bytes));
    await back(page);
  },{reduced:true});

  await visit('failed module',async page=>{
    await page.locator('#ship-button').click();
    await page.waitForFunction(()=>document.querySelector('#toast')?.textContent?.includes('Celestial is unavailable'));
    await home(page);
    assert.deepEqual(await page.evaluate(()=>window.__space.state.position),pedestal.position);
    await page.evaluate(()=>{window.__space.state={place:'cabin',floor:1,position:[3.5,8.2],yaw:2*Math.PI-1.05,pitch:-.23};});
    await page.locator('#scope-button').click();
    await page.waitForFunction(()=>window.__space.observing);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!window.__space.observing);
  },{inject:async(page: Page,row)=>{
    row.failed=['/ship/index.js'];
    await page.route('**/ship/index.js',route=>route.abort());
  }});

  await visit('room failure, retry and target failure',async page=>{
    await home(page);
    await page.evaluate(()=>window.__space.previewShip());
    await home(page);
    assert.deepEqual(await page.evaluate(()=>window.__space.state.position),pedestal.position);
    assert.match(await page.locator('#toast').innerText(),/Celestial is unavailable/);
    await page.evaluate(()=>{window.__space.shipFailure=null;});
    await board(page);
    assert.ok(await page.evaluate(()=>!!window.spaceFeature('shipPreview').target));
    await page.evaluate(()=>{window.__space.shipFailure='optics';});
    await waitRender(page);
    assert.equal(await page.evaluate(()=>!!window.spaceFeature('shipPreview').target),false);
    await shot(page,'rail');
    await back(page);
  },{flags:'shipFail=room'});

  await visit('glass shader',async(page,row)=>{
    await board(page);
    row.direct=await page.evaluate(()=>!window.spaceFeature('shipPreview').target);
    assert.ok(row.direct);
    assert.ok(row.expected.some(m=>m.includes('Shader Error')));
    await back(page);
  },{inject:(page: Page)=>page.addInitScript(()=>{
    const gl=WebGL2RenderingContext.prototype, source=gl.shaderSource;
    gl.shaderSource=function(shader,code: string){
      if(code.includes('#define SHADER_NAME ShipGlass') && code.includes('sampler2D room'))
        code+='\n#error forced glass failure\n';
      source.call(this,shader,code);
    };
  })});

  await visit('missing paper and painting, unavailable audio',async(page,row)=>{
    await board(page);
    await page.locator('#sound-button').click();
    assert.match(await page.locator('#toast').innerText(),/Audio is unavailable/);
    assert.equal(await page.locator('#sound-button').getAttribute('aria-pressed'),'false');
    await stand(page,mark('living',3.36,1.7,-.14,-.57),waitRender);
    await page.locator(action('log')).press('Enter');
    await waitRender(page);
    assert.match(await text(page),/The Little Moon/);
    await page.keyboard.press('Escape');
    assert.ok(await page.locator(action('log')).evaluate(b=>b===document.activeElement));
    await stand(page,poses.stern,waitRender);
    await page.locator(action('lantern')).press('Enter');
    assert.equal(await page.locator(action('aim')).count(),0);
    assert.ok(await page.evaluate(()=>(document.querySelector('#toast') ?? (() => { throw new Error('Missing element ' + '#toast'); })()).getBoundingClientRect().bottom <
      (document.querySelector('.ship-buttons') ?? (() => { throw new Error('Missing element ' + '.ship-buttons'); })()).getBoundingClientRect().top));
    await page.locator(action('pair')).press('Enter');
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.reply===1);
    row.reply=await page.locator('#ship-actions [role=status]').innerText();
    assert.match(row.reply ?? '',/painting is unavailable/);
    assert.match(await text(page),/painting is unavailable/);
    assert.ok(row.failed?.every(path=>row.blocked.includes(path)));
    await shot(page,'stern');
    await back(page);
  },{tier:'light',inject:async(page: Page,row)=>{
    row.failed=['explorer-atlas.webp','papers-small.webp'];row.blocked=[];
    for(const file of row.failed) await page.route('**/'+file+'*',route=>{row.blocked.push(file);return route.abort();});
    await page.addInitScript(()=>{Object.defineProperty(window, 'AudioContext', {value: undefined}); Object.defineProperty(window, 'webkitAudioContext', {value: undefined});});
  }});

  await visit('missing telescope',async(page,row)=>{
    await home(page);
    row.skipped=await page.evaluate(()=>window.__space.skippedPieces);
    assert.ok(row.skipped?.includes('telescope'));
    assert.doesNotMatch(await text(page),/telescope/);
    assert.ok(await page.evaluate(async()=>{
      const s=window.__space,{floorArea}=await import('/shared/interior.js');
      const at=s.interior?.furniture?.find(p=>p.id==='telescope')?.at;
      if (!s.interior || !at) throw new Error('Missing telescope place');
      return !window.spaceFeature('bottleGroup').userData.pieces.has('telescope') && !floorArea(s.interior,1,at) && !!floorArea(window.spaceFeature('walkPlan'),1,at);
    }));
    await board(page);
    await stand(page,poses.lookout,waitRender);
    await page.locator(action('aim')).press('Enter');
    assert.equal(await page.locator(action('eye')).count(),0);
    assert.equal(await page.evaluate(()=>window.spaceFeature('shipPreview').controls.activate('eye')),false);
    await page.locator(action('globe')).press('Enter');
    await waitRender(page);
    assert.match(await text(page),/Floor globe/);
    await shot(page,'lookout');
    await back(page);
  },{inject:(page: Page)=>page.route('**/interior/recipes-upstairs.js',async route=>{
    const response=await route.fetch(), source=await response.text();
    const body=source.replace('telescope(kit, e, pal) {',"$& throw Error('missing telescope');");
    // A recipe that moves again must not leave this check with no fault to find.
    if (body===source) throw new Error('No telescope recipe to break');
    await route.fulfill({response,body});
  })});
}
