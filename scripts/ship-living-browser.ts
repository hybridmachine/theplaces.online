import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck, Station} from './ship-browser-types.ts';
// --living-deck uses surveyed standing poses to compare fixed views. The
// companionway circuits separately exercise continuous deck-to-deck travel.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {validShipPose} from '../shared/ship-walk.ts';
import {DESTINATIONS} from '../shared/ship-plan.ts';

export async function stationVisit({browser,base,directory,shipBaselinePose,waitRender}: ShipCheck,phone: boolean,route: (station: Station) => Promise<void>) {
  const viewport=phone?{width:390,height:844}:{width:1250,height:810};
  const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:phone,hasTouch:phone,
    reducedMotion:phone?'reduce':'no-preference'});
  const tier=phone?'plain':'full',errors: string[] = [],frames: {file: string; seconds: number; status: string}[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const read=()=>page.evaluate(()=>window.spaceFeature('shipPreview').controls.state);
  async function at(s: number,p: number,yaw: number,pitch: number,surface='living'){
    const pose={surface,position:[s,p],yaw,pitch};
    assert.ok(validShipPose(pose),JSON.stringify(pose));
    await page.evaluate(p=>{window.spaceFeature('shipPreview').pose=p;},pose);
    await waitRender(page);
  }
  async function press(action: string) {
    const selector=action.startsWith('#')?action:'[data-ship-action="'+action+'"]';
    const b=page.locator(selector);
    await b.waitFor({state:'visible',timeout:5000});
    if(phone) await b.tap({timeout:5000});
    else {await b.focus();await page.keyboard.press('Enter');}
    await waitRender(page);
  }
  const settled=(key: keyof import('../shared/ship-actions.ts').ShipState,value: number | string)=>page.waitForFunction(([k,v])=>window.spaceFeature('shipPreview').controls.state[k]===v,
    [key,value] as const,{timeout:10000});
  async function shot(name: string,seconds?: number) {
    seconds??=await page.evaluate(()=>window.__space.watchTime??6400);
    const file=(phone?'phone-':'')+name+'.jpg';
    const {image,...info}=await page.evaluate(seconds=>{
      const s=window.__space,v=window.spaceFeature('shipPreview'),r=window.spaceFeature('renderer');
      const reset=r.info.autoReset;
      try {
        r.info.autoReset=false;
        if (!s.watchFrame) throw new Error('Missing watch frame');
        s.watchFrame(seconds);r.info.reset();s.watchFrame(seconds);
        const a=v.controls.state;
        return {pose:v.pose,eye:v.camera.position.toArray(),zoom:v.camera.zoom,mappedZoom:v.mapped.zoom,
          study:s.livingLight??'live',mode:a.mode,status:a.status,brew:a.brew,pour:a.pour,tray:a.tray,cup:a.cup,filled:a.filled,still:a.still,
          ...(a.watch?{watch:a.watch,returned:a.returned}:{}),
          ...(v.pose.surface==='hold'?{depth:a.depth,cast:a.cast,modelHelm:a.modelHelm,helm:a.helm,cover:a.cover,star:a.star,
            stencil:a.stencil,crates:a.crates,yaw:a.yaw,pitch:a.pitch}:{}),
          sheet:a.chart,angle:a.chartAngle,specimen:a.specimen,trim:a.trim,calls:r.info.render.calls,
          triangles:r.info.render.triangles,image:window.reviewCanvas().toDataURL('image/jpeg',.92).split(',')[1]};
      } finally {r.info.autoReset=reset;}
    },seconds);
    assert.equal(info.zoom,info.mappedZoom);
    if(phone || info.mode!=='walking') await page.screenshot({path:join(directory,file),quality:91});
    else await writeFile(join(directory,file),Buffer.from(image,'base64'));
    frames.push({file,seconds,...info});
    console.log(file,info.status);
  }
  try{
    await page.addInitScript(p=>localStorage.setItem('a-view:place:lakeside-cottage',JSON.stringify({version:2,...p})),shipBaselinePose);
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+'/?check&tier='+tier);
    await page.waitForFunction(()=>window.__space?.canPreviewShip && window.__space.explorerAtlas && !window.spaceFeature('inside').pending.length);
    await press('#ship-button');
    await page.waitForFunction(()=>!!window.__space.shipPreview && !window.__space.openingShip);
    // Freeze the displayed clock for comparisons. Motion input ticks and
    // scoped control settings are left on the normal live path.
    await page.evaluate(()=>{
      const s=window.__space, draw=s.render.bind(s);
      s.render=snap=>{
        if (!snap) return;
        s.watchFrame=t=>draw(snap,snap.world.epoch+t*1000,s.livingLight);
        return s.watchFrame(s.watchTime??6400);
      };
    });
    await waitRender(page);

    const stand=async (id: string)=>{
      const p=DESTINATIONS.find(p=>p.id===id);
      assert.ok(p, 'Unknown destination ' + id);
      await at(p.position[0], p.position[1],p.yaw,p.pitch,p.surface);
    };
    const entrance=async(id: string,a: [number, number, number, number],b: [number, number, number, number])=>{
      await at(...a);await shot(id);
      await at(...b);await shot(id+'-reverse');
    };
    const light=async (study: string | null)=>{
      await page.evaluate(study=>window.__space.livingLight=study,study);
      await waitRender(page);
    };
    const trim=async (mark: number,angle: number)=>{
      await at(20.7,-3.35,Math.PI,0,'weather');
      await press('trim');await press('mark-'+mark);await settled('trim',angle);await press('back');
    };
    await route({page,phone,at,stand,press,settled,shot,entrance,light,trim,read,waitRender});
    assert.deepEqual(errors,[]);
    return {tier,viewport,reduced:phone,frames,errors};
  }catch(error){
    console.error(errors);
    await page.screenshot({path:join(directory,'problem.jpg')});
    throw error;
  }finally{await page.close();}
}

export async function checkLivingDeck(ctx: ShipCheck) {
  const report={browser:ctx.browser.version(),desktop:await stationVisit(ctx,false,living),touch:await stationVisit(ctx,true,living)};
  await writeFile(join(ctx.directory,'living.json'),JSON.stringify(report,null,2)+'\n');
}

async function living({page,phone,at,stand,press,settled,shot,entrance,light,trim,read,waitRender}: Station) {
  await trim(1,.28);
  await at(15.25,-.98,2.811,-.348,'lookout');
  await press('aim');await press('zoom-3');await shot('quilt');
  await press('back');await at(15.82,-.75,2.876,-.279,'lookout');
  await press('aim');await press('eye');await press('zoom-3');await shot('eye');await press('back');
  await entrance('09',[5.5,0,-Math.PI/2,-.11],[1.26,-1.88,1.01,-.09]);
  await at(3.36,1.58,0,-.44);await shot('desk');
  await press('log');
  for(let i=1;i<=3;i++){await press('page-'+i);await shot('log-'+i);}
  await press('glass');await shot('island');await press('back');
  await stand('05');await press('seat');await shot('cushion');
  for(let i=1;i<=5;i++) {
    await press('shutter-'+i);
    assert.deepEqual((await read()).targets,[1,2,3,4,5].map(n=>Number(n!==i)));
    await settledShutter(i-1,0);await shot('shutter-'+i);
    await press('shutter-'+i);await settledShutter(i-1,1);
  }
  async function settledShutter(index: number,v: number){
    await page.waitForFunction(([i,h])=>window.spaceFeature('shipPreview').controls.state.shutters[i]===h,[index,v]);
  }
  await press('back');
  await entrance('10',[14.65,2.69,-1.32,-.25],[13.63,3.7,1.84,-.11]);
  await stand('06');await shot('chart-table');await press('trace');await shot('offset');
  for(let i=0;i<6;i++) await press('turn-1');
  assert.equal((await read()).chartAngle,0);
  await shot('matched');await press('lift');await shot('lifted');await press('lift');
  await press('detail');await shot('coast');
  for(const [i,label] of [[2,'depths'],[3,'night']] as const){
    await press('sheet-'+i);
    const angle=page.locator('.ship-rotation input');
    await angle.fill('1');await waitRender(page);
    assert.equal((await read()).chartAngle,0);
    await angle.press('ArrowRight');
    assert.equal((await read()).chartAngle,3);
    await angle.press('ArrowLeft');
    assert.equal((await read()).chartAngle,0);
    await shot(label);
  }
  await press('back');
  await entrance('11',[14.1,-2.61,2,-.21],[14.94,-3.91,-.76,-.18]);
  await stand('07');await shot('cabinet');await press('lens');await shot('nautilus');
  await press('enlarge');
  for(const [i,name] of [[1,'thread'],[2,'gilt'],[3,'water']] as const){
    await press('sample-'+i);await shot(name);
    await press('mirror');await shot(name+'-lamp');
    await press('card');await shot(name+'-card');await press('card');
    await press('mirror');
  }
  await press('flat');await shot('drawing');await press('back');
  await light('dusk');
  await press('lens');await press('sample-3');await press('enlarge');await shot('water-dusk');
  await press('back');await light(null);

  await entrance('12',[22.43,3.73,-2.42,-.19],[17.6,2.95,2,-.14]);
  await stand('08');await shot('mess-ease');
  await trim(3,.72);await stand('08');await shot('mess-draw');
  await press('mess');await shot('hook');
  await press('leaf');await settled('leaf',1);await shot('leaf');
  await press('cup');await shot('cup');
  await press('drawer');await settled('drawer',1);await shot('music');
  await press('wind');await shot('playing');await settled('music',-1);
  await press('drawer');await settled('drawer',0);await press('back');

  await entrance('13',[24.94,2.51,-.91,-.26],[23.52,2.56,1.02,-.26]);
  await stand('09');await shot('stove');await press('tea');await shot('brew');
  if(!phone) {
    await press('pour');await press('back');
    assert.equal((await read()).pour,0);
    await press('tea');
  }
  await press('mint');await press('pour');
  if(!phone){
    await page.waitForFunction(()=>window.spaceFeature('shipPreview').controls.state.pour>=.35);
    await shot('pouring');
  }
  await settled('pour',1);await shot('mint');
  await press('serve');await settled('tray',1);await shot('served');
  assert.ok((await read()).filled);await press('back');
  await at(22.25,3.35,1.42,-.57);await shot('tray');
  await stand('08');await press('mess');await shot('filled');
  await press('cup');await press('back');
  await stand('09');await press('tea');await press('refill');await press('orange');
  await press('pour');await settled('pour',1);await shot('orange');
  await press('serve');await press('back');await settled('tray',1);
  assert.equal((await read()).filled,false);
  await at(22.25,3.35,1.42,-.57);await shot('seven');
  await entrance('14',[24.5,-1.35,3.10,-.28],[25.61,-2.4,-2.15,-.21]);
  await at(25.12,-2.41,2.67,-.08);await shot('portrait');
  await stand('10');await shot('hammocks');
  const here=await page.evaluate(()=>window.spaceFeature('shipPreview').pose);
  await press('rest');assert.equal((await read()).still,phone);
  await shot('stars');
  if(!phone) await press('still');
  assert.equal((await read()).still,true);
  await press('back');
  assert.deepEqual(await page.evaluate(()=>window.spaceFeature('shipPreview').pose),here);
  await light('night');await press('rest');await shot('night-stars');
  await press('back');await light(null);
}
