import type {Page} from 'playwright';
import type {Pose} from '../shared/walker.ts';
import {oakPoint, oakLanding, oakApproach, OAK_OUT, OAK_DOOR} from '../shared/treehouse.ts';

const heading = Math.atan2(-OAK_OUT[0], -OAK_OUT[1]);
export const yard = (position: number[], yaw: number, pitch: number, surface?: string) => ({place:'yard', position, yaw, pitch, surface});
export const room = (surface: string, position: number[], yaw: number, pitch: number) => ({place:'treehouse', surface, position, yaw, pitch});
export const poses = {
  arrival:yard([0,0],Math.PI/2,0), garden:yard([14.4,12.6],Math.atan2(-.8,-4.2),-.2),
  approach:yard(oakApproach(2),heading + Math.PI,.12), midway:yard(oakPoint(10),heading + Math.PI/2,.2,'stair'),
  landing:yard(oakLanding(.55),heading+Math.PI,-.32,'landing'), door:yard(oakLanding(1.16),heading,-.12,'landing'),
  rise:room('01',[4,-8.5],0,.08), table:room('02',[-1,-3.8],1.1,.03), gallery:room('02',[2.4,-4.6],.28,.53),
  lake:room('02',[3.57,4.45],0,-.23), returning:room('01',[4,-7.1],Math.PI,-.32)
};
export const frame = async (page: Page) => {
  const step = await page.evaluate(() => window.__space.lastStep);
  await page.waitForFunction(t => (window.__space.lastStep??0) > (t??0), step);
};
export const stand = async (page: Page, pose: Pose) => {
  await page.evaluate(async pose => {
    const s = window.__space;
    if (pose.place === 'treehouse') await s.loadOak();
    s.state = pose;
  }, pose);
  await frame(page);
};

// Turn and press forward, or aim a centre-screen tap at a visible tread, floor or door.
// The test driver supplies the directions. Nothing sets the walker's position after the start.
export async function roundTrip(page: Page, touch: boolean) {
  await stand(page, poses.approach);
  const steps = [2,5,8,11,14,17,19];
  const flight = steps.map(i => ({point:oakPoint(i-.5), step:i}));
  const path = [{point:[4,-7.8],z:4.08},{point:[4,-5.12],z:4.08},{point:[4,-3.55],z:4.08}];
  const route: {point: readonly number[]; z?: number; landing?: boolean; door?: string; step?: number; grass?: boolean}[] = [...flight, {point:oakLanding(.62),landing:true}, {point:OAK_DOOR,door:'treehouse'},
    ...path, ...path.slice(0,-1).reverse(), {point:[4,-10.5],door:'yard'},
    ...[19,15,11,7,3].map(i => ({point:oakPoint(i-.5), step:i})), {point:oakApproach(1.3),grass:true}];
  return page.evaluate(async ({route,touch}) => {
    const s=window.__space, {OAK_BASE}=await import('/shared/treehouse.js');
    const visited=[], delay=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const key=(down: boolean)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'KeyW'}));
    for (const target of route) {
      const [x,y]=target.point, start=performance.now();
      const dist=()=>Math.hypot(x-s.state.position[0],y-s.state.position[1]);
      const yaw=()=>Math.atan2(x-s.state.position[0],y-s.state.position[1]);
      const z=target.door ? (target.door==='yard'?4.7:OAK_BASE+4.7)
        : target.z ?? OAK_BASE+(target.landing?3.6:(target.step||0)*.18);
      s.lookBy((s.state.yaw-yaw())/.004,(Math.atan2(z-s.camera.position.y,dist())-s.state.pitch)/.004);
      const last=s.lastStep;
      while (s.lastStep===last) await delay();
      if (touch) {
        if (!s.walkToScreen(innerWidth/2,innerHeight/2)) throw Error('Tap missed '+JSON.stringify({target,state:s.state}));
      } else key(true);
      try {
        while (target.door ? s.state.place!==target.door : touch ? s.route : dist()>.155) {
          if (performance.now()-start>7500) throw Error('Walk stalled '+JSON.stringify({target,state:s.state}));
          if (!touch && !target.door) s.look[0]=yaw()-s.state.yaw;
          await delay();
        }
      } finally { key(false); }
      while (s.passage?.busy) await delay();
      if (!target.door && dist()>.32) throw Error('Stopped short '+JSON.stringify({target,state:s.state}));
      visited.push(s.state.surface ?? s.state.place);
    }
    return visited;
  },{route,touch});
}
