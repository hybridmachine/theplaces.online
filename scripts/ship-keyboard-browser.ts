import {installFeatureCheck} from './browser-assertions.ts';
import type {ShipCheck} from './ship-browser-types.ts';
import type {Page} from 'playwright';
// Run via check-ship-browser.ts --keyboard-only, using a disposable world.
// A keyboard event enters the actual input stack. Only elapsed time is fixed,
// one simulated movement tick per rendered frame, including the last fraction.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {WALK} from '../shared/walker.ts';
import {FLIGHTS, ACTIONS} from '../shared/ship-plan.ts';

const key = 'a-view:place:lakeside-cottage';
const query = '/?check&tier=full';
const viewport = {width:1000,height:600};
const knot = ACTIONS.find(a=>a.id==='knot');
const climb = ACTIONS.find(a=>a.id==='climb');
const mark = (surface: string, s: number, p: number) => ({surface,position:[s,p]});

function companionway(letter: string, s: number, turn: number) {
  const upper = FLIGHTS.find(f=>f.id===letter+'-upper');
  const lower = FLIGHTS.find(f=>f.id===letter+'-lower');
  if (!upper || !lower) throw new Error('Missing companionway ' + letter);
  const p = (upper.p0+upper.p1)/2, q = (lower.p0+lower.p1)/2;
  return [
    mark('weather',s,-1.4),mark('weather',s,p),mark(upper.id,(upper.s0+upper.s1)/2,p),
    mark('living',turn,p),mark('living',turn,q),mark(lower.id,(lower.s0+lower.s1)/2,q),
    mark('hold',s,q),mark('hold',s,-1.4)
  ];
}

export async function checkKeyboard({browser,base,directory,shipBaselinePose,waitRender}: ShipCheck) {
  const page = await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'no-preference'});
  const errors: string[] = [];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{ if (m.type()==='error') errors.push(m.text()); });
  const report: {
    browser: string; query: string; viewport: typeof viewport; maxTickSeconds: number;
    start?: Awaited<ReturnType<typeof current>>; turn?: Awaited<ReturnType<typeof hold>>;
    downA?: Awaited<ReturnType<typeof follow>>; downB?: Awaited<ReturnType<typeof follow>>; approach?: unknown; reload?: unknown;
    toLadder?: Awaited<ReturnType<typeof follow>>; lookout?: Awaited<ReturnType<typeof current>>;
    descended?: Awaited<ReturnType<typeof current>>; returned?: {position: number[]; place: string};
  } = {browser:browser.version(),query,viewport,maxTickSeconds:WALK.maxStep};
  const {current,press,ready,aboard,hold,follow}=keyboardWalk(page,waitRender);
  try {
    // Seed only the first approach. Reload must see the real pagehide save.
    await page.addInitScript(({key,pose})=>{
      if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({version:2,...pose}));
    },{key,pose:shipBaselinePose});
    await page.addInitScript(installFeatureCheck);
    await page.goto(base+query);
    await ready();
    await press('#ship-button');
    await aboard();
    assert(knot && climb, 'Missing ship action');
    report.start = await current();
    assert.deepEqual(report.start.position,knot.position);
    report.turn = await hold('ArrowLeft',report.start.yaw/WALK.turn);
    const beside = mark('weather',knot.position[0],-1.4);
    const loop = [knot,beside,...companionway('A',6.35,10.76),...companionway('B',31.4,27.04).reverse(),beside,knot];
    report.downA = await follow(loop.slice(1));
    console.log('Keyboard A down, B up',report.downA.at(-1)?.pose);
    report.downB = await follow(loop.toReversed().slice(1));
    console.log('Keyboard B down, A up',report.downB.at(-1)?.pose);

    // Repeat the first approach after both uninterrupted loops. Stop on
    // an actual tread and restore the flight rather than an overlapping deck.
    report.approach = await follow(loop.slice(1,5));
    const before = await current();
    assert.equal(before.surface,'A-upper');
    await page.reload();
    await ready();
    await aboard();
    const after = await current();
    assert.deepEqual(after,before);
    const cabin = await page.evaluate(key=>JSON.parse(localStorage.getItem(key) ?? 'null'),key);
    assert.equal(cabin.version,4);
    assert.equal(cabin.place,'ship');
    assert.deepEqual(cabin.home.position,shipBaselinePose.position);
    report.reload = {before,after,cabinPosition:cabin.home.position};
    report.toLadder = await follow([loop[3],loop[2],mark('weather',climb.position[0],-1.4),climb]);
    await press('#ship-climb');
    report.lookout = await current();
    assert.equal(report.lookout.surface,'lookout');
    await press('#ship-climb');
    report.descended = await current();
    assert.equal(report.descended.surface,'weather');
    assert.deepEqual(report.descended,report.toLadder.at(-1)?.pose);
    await press('#ship-button');
    await page.waitForFunction(()=>!window.__space.aboard);
    const returned = await page.evaluate(()=>window.__space.aboard ? null : window.__space.state);
    assert(returned && returned.place === 'cabin');
    report.returned = {...returned, place: returned.place};
    assert.deepEqual(report.returned.position,shipBaselinePose.position);
    assert.equal(report.returned.place,'cabin');
    assert.deepEqual(errors,[]);
    await writeFile(join(directory,'keyboard.json'),JSON.stringify(report,null,2)+'\n');
    console.log('Restored',after.surface,'and visited lookout, returned to',report.returned.position);
  } catch(error) {
    console.log('Keyboard diagnostics',errors,await page.evaluate(key=>{
      const s=window.__space;
      return {state:s?.state,shown:s?.shown,atlas:!!s?.explorerAtlas,pending:s?.inside?.pending.length,
        stage:s?.shipStage,canPreview:s?.canPreviewShip,saved:localStorage.getItem(key)};
    },key));
    await page.screenshot({path:join(directory,'keyboard-failure.jpg')});
    throw error;
  } finally { await page.close(); }
}

export function keyboardWalk(page: Page,waitRender: ShipCheck['waitRender']) {
  const current = () => page.evaluate(()=>window.spaceFeature('shipPreview').pose);
  const press = async (id: string) => {
    await page.locator(id).focus();
    await page.keyboard.press('Enter');
    await waitRender(page);
  };
  async function ready() {
    await page.waitForFunction(()=>window.__space?.shown && (window.__space.aboard || window.__space.canPreviewShip) &&
      window.__space.explorerAtlas && (window.__space.aboard || !window.spaceFeature('inside').pending.length));
    await page.evaluate(()=>{ const button = document.querySelector<HTMLElement>('[data-light="day"]'); if (!button) throw new Error('Missing element ' + '[data-light="day"]'); button.click(); });
  }
  async function aboard() {
    await page.waitForFunction(()=>!!window.__space.shipPreview);
    await waitRender(page);
    await page.evaluate(()=>{
      const s = window.__space, preview = window.spaceFeature('shipPreview'), step = preview.step.bind(preview);
      preview.step = (input: import('../shared/walker.ts').WalkInput,dt: number) => {
        const run = s.keyboardRun;
        if (!s.keys.moving()) return step(input,dt);
        if (!run || run.left<=0) return;
        const tick = Math.min(run.max,run.left);
        step(input,tick);
        run.left -= tick;
        run.frames++;
        if (run.lastSurface!==preview.pose.surface) run.crossings.push(preview.pose.surface);
        run.lastSurface = preview.pose.surface;
      };
    });
  }
  async function hold(code: string,seconds: number) {
    const fast = code.startsWith('Key');
    await page.evaluate(({seconds,max})=>{
      const s=window.__space;
      s.keyboardRun={left:seconds,max,frames:0,crossings:[],lastSurface:window.spaceFeature('shipPreview').pose.surface};
    },{seconds,max:WALK.maxStep});
    if (fast) await page.keyboard.down('Shift');
    await page.keyboard.down(code);
    try {
      await page.waitForFunction(()=>!window.__space.shipPreview || (window.__space.keyboardRun?.left ?? Infinity)<1e-9);
    } finally {
      await page.keyboard.up(code);
      if (fast) await page.keyboard.up('Shift');
    }
    const run = await page.evaluate(()=>window.__space.keyboardRun);
    assert.ok(run && run.frames>0 && run.left<1e-9,JSON.stringify(run));
    return {code:fast?'Shift+'+code:code,seconds,frames:run.frames,crossings:run.crossings,pose:await current()};
  }
  async function follow(points: {surface: string; position: number[]}[]) {
    const legs = [];
    for (const target of points) {
      const [x,y] = (await current()).position;
      const dx = target.position[0]-x, dy = target.position[1]-y;
      assert.ok(Math.min(Math.abs(dx),Math.abs(dy))<1e-6);
      const code = Math.abs(dx)>Math.abs(dy) ? dx>0?'KeyD':'KeyA' : dy>0?'KeyW':'KeyS';
      const leg = await hold(code,Math.hypot(dx,dy)/WALK.fast);
      assert.equal(leg.pose.surface,target.surface,JSON.stringify(leg));
      assert.ok(Math.hypot(...target.position.map((v,i)=>v-leg.pose.position[i]))<1e-6,JSON.stringify(leg));
      legs.push(leg);
    }
    return legs;
  }
  return {current,press,ready,aboard,hold,follow};
}
