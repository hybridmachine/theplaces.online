import {activate, installFeatureCheck} from './browser-assertions.ts';
import type {Page} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {DEG,horizontalDirection} from '../shared/celestial.ts';
import {WORLD_DAY,realTime} from '../shared/world.ts';
import {cases as sightings} from './check-telescope-browser.ts';

const room = {place:'cabin',floor:0,position:[4.2,3],yaw:Math.PI,pitch:0};
const tripod = {place:'cabin',floor:1,position:[3.5,8.2],yaw:2*Math.PI-1.05,pitch:-.23};
const sizes = [[320,568],[390,844],[481,800],[568,320],[844,390],[1280,800]];

async function frame(page: Page) {
  const last=await page.evaluate(()=>window.__space.lastStep);
  await page.waitForFunction(t=>window.__space.lastStep!==t,last);
}

async function aim(page: Page,name: string) {
  const [day,h,m,az,el]=sightings[name];
  const offset=realTime(0,(day+(h+m/60)/24)*WORLD_DAY);
  await page.evaluate(({offset,aim})=>{
    const s=window.__space;
    window.spaceFeature('sky').clouds.visible=false;
    s.offset=offset;
    window.spaceFeature('scope').aim=aim;
  },{offset,aim:horizontalDirection(az*DEG,el*DEG)});
  await frame(page);
}

// Compare the centre and the surroundings separately. Browser CSS box-shadow
// edges use different antialiasing from the equivalent concentric canvas arcs.
async function lensDifference(sharp: typeof import('sharp').default,screen: Buffer,image: Buffer,diameter: number) {
  const raw=(png: Buffer)=>sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const [{data:a,info:{width,height}},{data:b}]=await Promise.all([raw(screen),raw(image)]);
  const radius=diameter/2;
  let sum=0,count=0,leaks=0,rim=0,rimCount=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const d=Math.hypot(x+.5-width/2,y+.5-height/2)-radius;
    for(let i=3*(y*width+x);i<3*(y*width+x+1);i++){
      const delta=Math.abs(a[i]-b[i]);
      if(d < -1){sum+=delta;count++;}
      else if(d>9){if(b[i]!==[8,14,16][i%3])leaks++;}
      else{rim+=delta;rimCount++;}
    }
  }
  return {fieldMean:sum/count,rimMean:rim/rimCount,leaks};
}

// Measure the exported outer ring across the centre in both directions.
async function rimSize(sharp: typeof import('sharp').default,image: Buffer) {
  const {data,info:{width,height}}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const surround=(x: number,y: number)=>data[3*(y*width+x)]===8;
  let x=0,y=0;
  while(x<width/2 && surround(x,Math.floor(height/2)))x++;
  while(y<height/2 && surround(Math.floor(width/2),y))y++;
  return {across:width-2*x,down:height-2*y};
}

export async function checkKeepSpace({browser,base,directory,check,errors,sharp,worldScreenshot,ready,preview,caption,close,difference,dataBytes}: typeof import('./check-keep-view-browser.ts').keepChecks) {
  async function visit(tier: string,pose: import('../shared/walker.ts').Pose | null,{phone=false,dpr=1,query=''}={}) {
    const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},
      hasTouch:phone,deviceScaleFactor:dpr,acceptDownloads:true});
    page.on('pageerror',e=>errors.push(e.message));
    if(phone)await page.route('https://fonts.googleapis.com/**',r=>r.abort());
    await page.addInitScript(pose=>{
      if(pose)localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...pose}));
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      window.copies=0;
      CanvasRenderingContext2D.prototype.drawImage=new Proxy(draw, {
        apply(original, ctx: CanvasRenderingContext2D, args: [CanvasImageSource, ...number[]]) {
          if (args[0] instanceof HTMLCanvasElement && args[0].id==='space') { window.copies++; window.captureContext=ctx; }
          return Reflect.apply(original,ctx,args);
        }
      });
    },pose);
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+'/?check&tier='+tier+query);
    await page.waitForFunction(()=>window.__space?.lastStep && window.__space.sky?.clouds.visible);
    // Fix the sampled instant for the screenshot and the next complete frame.
    await page.evaluate(()=>{
      const s=window.__space,render=s.render.bind(s);
      let held;
      s.render=(snapshot,now,study)=>{
        if (!snapshot) return;
        held??={snapshot,now};
        return render(held.snapshot,s.offset==null?held.now:held.snapshot.world.epoch+s.offset,study);
      };
    });
    await frame(page);
    return page;
  }

  async function toolbar(page: Page,where: string) {
    const failures=[];
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await frame(page);
      const issue=await page.evaluate(()=>{
        if(innerWidth<=600 && document.querySelector('#keep-button .tool-label')?.getClientRects().length)
          return 'camera label crowds the compact toolbar';
        const buttons=[...document.querySelectorAll<HTMLButtonElement>('.tools button,#scope-button')].filter(e=>e.getClientRects().length);
        const rows=new Set();
        for(const b of buttons){
          const r=b.getBoundingClientRect();
          if(b.id!=='scope-button')rows.add(Math.round(r.y));
          if(r.width<44 || r.height<44 || r.x<0 || r.right>innerWidth || r.bottom>innerHeight ||
            !(b.innerText.trim() || b.querySelector('.icon')?.getClientRects().length))return b.id;
        }
        if(rows.size!==1)return 'wrapped';
        return null;
      });
      if(issue)failures.push({width,issue});
    }
    check(where+' controls fit one row with visible 44 px targets',!failures.length,failures);
  }

  async function capture(page: Page,name: string,kind: string,{touch=false,planet=null}: {touch?: boolean; planet?: string | null}={}) {
    const before=await worldScreenshot(page);
    const copies=await page.evaluate(()=>window.copies);
    await page.evaluate(()=>{
      const button=document.querySelector('#keep-button');
      if (!button) throw new Error('Missing Keep button');
      button.addEventListener('click',()=>{
        const start=performance.now();
        window.timing={};
        const watcher=new MutationObserver(()=>{
          if(document.querySelector<HTMLElement>('#keep-details')?.hidden === false)window.timing.previewMs??=Math.round(performance.now()-start);
          if(document.querySelector<HTMLButtonElement>('#keep-download')?.disabled === false){
            window.timing.readyMs=Math.round(performance.now()-start);watcher.disconnect();
          }
        });
        const dialog = document.querySelector('#keep-dialog'); if (!dialog) throw new Error('Missing Keep dialog');
        watcher.observe(dialog,{attributes:true,subtree:true});
      },{once:true});
    });
    const camera=page.locator('#keep-button');
    if(touch)await camera.tap();else await camera.press('Enter');
    await ready(page);
    const image=dataBytes(await preview(page)),meta=await caption(page);
    const info=await page.evaluate(()=>({copies:window.copies,diameter:window.__space.scope?.diameter,...window.timing}));
    check(name+' copies once with the right place and mode',info.copies===copies+1 &&
      meta.includes('The Lakeside Cottage') && meta.includes(kind+' / Live view'),{...info,meta});
    if(kind==='Telescope'){
      const {diameter}=info;
      if (!diameter) throw new Error('Missing telescope diameter');
      const diff=await lensDifference(sharp,before,image,diameter);
      const rim=await rimSize(sharp,image);
      check(name+' keeps both radii within one pixel',Object.values(rim).every(d=>Math.abs(d-diameter-16)<=2),rim);
      check(name+' matches the visible field, rim and opaque surround',diff.fieldMean<1 && diff.rimMean<18 && !diff.leaks,diff);
      if(planet){
        const box=await page.evaluate(planet=>{
          const t=window.spaceFeature('scope'),mesh=t.discs.find(d=>d.name===planet);
          if (!mesh) throw new Error('Missing planet ' + planet);
          const p=mesh.position.clone().add(t.camera.position).project(t.camera);
          return {left:Math.round((p.x+1)*innerWidth/2)-10,top:Math.round((1-p.y)*innerHeight/2)-10,width:20,height:20};
        },planet);
        const crop=(png: Buffer)=>sharp(png).extract(box).png().toBuffer();
        const disc=await crop(image),delta=await difference(disc,await crop(before));
        const contrast=(await sharp(disc).stats()).channels[0];
        check(planet+' is present at the displayed coordinates',delta.mean<2 && contrast.max-contrast.min>12,{box,delta});
      }
    }else{
      const diff=await difference(before,image);
      check(name+' matches the displayed frame and shading',diff.mean<.6 && diff.max<12,diff);
    }
    await page.locator('#keep-note').fill('A moment by the lake.');
    await ready(page);
    check(name+' note keeps pixels and time',image.equals(dataBytes(await preview(page))) && meta===await caption(page));
    const event=page.waitForEvent('download');
    await page.locator('#keep-download').click();
    const png=await readFile(await (await event).path());
    const {width,height}=await sharp(image).metadata(),pad=Math.max(18,Math.round(width*.035));
    const photo=await sharp(png).extract({left:pad,top:pad,width,height}).png().toBuffer();
    check(name+' download matches the preview exactly',(await difference(photo,image)).max===0);
    await writeFile(directory+'/'+name+'.png',png);
    await page.waitForFunction(()=>document.activeElement===document.querySelector('#keep-button'));
  }

  for(const tier of ['full','light','plain']){
    const page=await visit(tier,null,{query:tier==='plain'?'&interior=0':''});
    if(tier==='full')await toolbar(page,'Arrival');
    await frame(page);
    check(tier+' yard has no idle export copies',await page.evaluate(t=>window.copies===0 && window.__space.tier===t,tier));
    await capture(page,'yard-'+tier,'Yard');
    if(tier==='light'){
      await page.keyboard.down('KeyW');await frame(page);
      await page.locator('#keep-button').click();await ready(page);
      const stopped=await page.evaluate(()=>JSON.stringify(window.__space.state));
      await close(page);await frame(page);
      await page.keyboard.up('KeyW');
      check('Opening Keep releases walking input',await page.evaluate(pose=>{
        const s=window.__space;
        return !s.route && !s.glideFrom && !s.keys.moving() && JSON.stringify(s.state)===pose;
      },stopped));
    }
    if(tier==='plain'){
      await page.evaluate(()=>{
        const button = document.querySelector<HTMLElement>('#keep-button'); if (!button) throw new Error('Missing element ' + '#keep-button'); button.click();
        window.requireValue(window.spaceFeature('renderer').getContext().getExtension('WEBGL_lose_context'), 'context loss extension').loseContext();
      });
      await page.waitForSelector('#keep-retry-capture:visible');
      await page.waitForSelector('#painting.ready');
      await page.locator('#keep-retry-capture').click();await ready(page);
      check('Interrupted capture requires explicit retry on the painting',!(await caption(page)).includes('Yard'));
    }
    await page.close();
  }

  const cabin=await visit('full',room);
  await toolbar(cabin,'Cabin');
  check('Living room includes the live window',await cabin.evaluate(()=>window.__space.live.includes('living')));
  await capture(cabin,'living-window','Cabin');
  // Trigger the fade without transferring focus away from the camera.
  await cabin.locator('#arrival-button').evaluate(activate);
  await cabin.waitForFunction(()=>window.__space.passage?.busy && document.querySelector<HTMLButtonElement>('#keep-button')?.disabled);
  check('Doorway fade moves camera focus to Follow',await cabin.evaluate(()=>document.activeElement?.id==='follow-button'));
  await cabin.waitForFunction(()=>window.__space.state.place==='yard' && document.querySelector<HTMLButtonElement>('#keep-button')?.disabled === false);
  check('Return fade blocks capture until arrival',await cabin.evaluate(()=>!window.__space.passage?.busy));
  await cabin.close();

  for(const phone of [false,true]){
    const page=await visit(phone?'light':'full',tripod,{phone});
    if(phone)await toolbar(page,'Tripod');
    const pose=await page.evaluate(()=>JSON.stringify(window.__space.state));
    if(phone)await page.locator('#scope-button').tap();else await page.locator('#scope-button').press('Enter');
    await page.waitForSelector('#eyepiece:visible');
    if(phone){
      await toolbar(page,'Eyepiece');
      await page.setViewportSize({width:390,height:844});
    }
    const planet=phone?'Venus':'Saturn';
    await aim(page,planet);
    if(!phone)await page.waitForFunction(()=>window.spaceFeature('scope').discs.find(d=>d.name==='Saturn')?.material.uniforms.hasPhoto.value);
    await frame(page);
    const direction=await page.evaluate(()=>window.spaceFeature('scope').aim);
    await capture(page,'lens-'+planet,'Telescope',{touch:phone,planet});
    await page.locator('#keep-button').click();await ready(page);
    await page.locator('#keep-note').press('ArrowLeft');
    await close(page);await frame(page);
    check(planet+' Escape retains aim and walking pose',await page.evaluate(({pose,direction})=>{
      const s=window.__space;
      return s.observing && JSON.stringify(s.state)===pose && window.spaceFeature('scope').aim.every((v,i)=>v===direction[i]);
    },{pose,direction}));
    await page.keyboard.press('Escape');await page.waitForSelector('#eyepiece',{state:'hidden'});
    check(planet+' next Escape steps back',await page.evaluate(()=>!window.__space.observing));
    if(phone){
      await page.setViewportSize({width:568,height:320});
      await page.locator('#about-button').tap();await page.locator('[data-light="day"]').tap();
      await page.locator('#scope-button').tap();await page.waitForSelector('#eyepiece:visible');
      await frame(page);
      const screen=await worldScreenshot(page);
      await page.locator('#keep-button').tap();await ready(page);
      const diameter=await page.evaluate(()=>window.spaceFeature('scope').diameter);
      const diff=await lensDifference(sharp,screen,dataBytes(await preview(page)),diameter);
      check('Daylight landscape keeps the sky inside the lens',!diff.leaks && diff.fieldMean<1 &&
        (await caption(page)).includes('Telescope / Private light study: Afternoon'),diff);
    }
    await page.close();
  }

  // The camera must keep the procedural disc even if a portrait arrives
  // while editing the note. Use a high-DPI canvas and turn the device too.
  const late=await visit('plain',tripod,{phone:true,dpr:2});
  const {promise: gate, resolve: release} = Promise.withResolvers<void>();
  await late.route('**/saturn.webp',async route=>{await gate;await route.continue();});
  await late.locator('#scope-button').tap();await late.waitForSelector('#eyepiece:visible');
  await aim(late,'Saturn');
  await late.locator('#keep-button').tap();await ready(late);
  const original=await preview(late),meta=await caption(late);
  const size=await sharp(dataBytes(original)).metadata();
  check('High-DPI lens restores canvas scale and clip',await late.evaluate(()=>{
    const ctx=window.captureContext,corner=ctx.getImageData(0,0,1,1);
    ctx.clearRect(0,0,1,1);
    const cleared=ctx.getImageData(0,0,1,1).data[3]===0;
    ctx.putImageData(corner,0,0);
    return ctx.getTransform().isIdentity && cleared;
  }));
  release();
  await late.waitForFunction(()=>window.spaceFeature('scope').discs.find(d=>d.name==='Saturn')?.material.uniforms.hasPhoto.value);
  await late.setViewportSize({width:844,height:390});await frame(late);
  check('Late Saturn portrait and rotation retain the capped high-DPI preview',
    size.width===624 && size.height===1350 && original===await preview(late) && meta===await caption(late));
  await close(late);
  // First shade the lens with the camera focused, then interrupt a capture.
  await late.evaluate(()=>{
    const t=window.spaceFeature('scope');
    const draw=t.draw.bind(t);
    const shaded: typeof draw=(renderer,sky,bodies,...rest)=>Reflect.apply(draw,t,[renderer,sky,{...bodies,sun:{...bodies.sun,opacity:1,direction:t.aim}},...rest]);
    window.shadeLens=()=>{t.draw=shaded;};
    window.restoreLens=()=>{t.draw=draw;};
    window.shadeLens();
  });
  await frame(late);
  check('Solar shading moves camera focus to Step back',await late.evaluate(()=>document.activeElement?.id==='scope-button'));
  await late.evaluate(()=>window.restoreLens());await frame(late);
  await late.evaluate(()=>{
    const button = document.querySelector<HTMLElement>('#keep-button'); if (!button) throw new Error('Missing element ' + '#keep-button'); button.click();
    window.shadeLens();
  });
  await late.waitForSelector('#keep-retry-capture:visible');
  check('Shade interrupts the request and disables capture',await late.locator('#keep-button').isDisabled() &&
    await late.locator('#keep-download').isDisabled() && await late.locator('#keep-details').isHidden());
  await late.locator('#keep-retry-capture').click();
  await late.waitForSelector('#keep-retry-capture:visible');
  check('Retry while shaded explains temporary unavailability',
    (await late.locator('#keep-status').textContent())?.includes('cannot be kept right now') &&
    await late.locator('#keep-download').isDisabled());
  await late.evaluate(()=>window.restoreLens());await frame(late);
  await late.locator('#keep-retry-capture').click();await ready(late);
  check('Explicit retry recovers the same eyepiece', (await caption(late)).includes('Telescope'));
  await close(late);
  await late.setViewportSize({width:1800,height:1100});await frame(late);
  await late.locator('#keep-button').click();await ready(late);
  const large=dataBytes(await preview(late)),rim=await rimSize(sharp,large);
  const expected=await late.evaluate(()=>(window.spaceFeature('scope').diameter+16)*2560/innerWidth);
  check('Downscaling a high-DPI lens keeps the 2560 px cap and round rim',
    (await sharp(large).metadata()).width===2560 && Object.values(rim).every(d=>Math.abs(d-expected)<=2),{rim,expected});
  await close(late);
  await late.setViewportSize({width:844,height:390});await frame(late);
  await late.locator('#pause-button').click();
  await late.locator('#about-button').click();await late.locator('[data-light="night"]').click();
  await late.emulateMedia({reducedMotion:'reduce'});await frame(late);
  await late.locator('#keep-button').click();await ready(late);
  const held=await preview(late),labels=await caption(late);
  await late.evaluate(()=>window.spaceFeature('renderer').forceContextLoss());
  await late.waitForSelector('#painting:visible');
  check('Held telescope study survives context loss with pause and reduced motion',
    labels.includes('Telescope / Private light study: Night / Paused view / Reduced motion') &&
    held===await preview(late) && labels===await caption(late));
  await late.close();
}
