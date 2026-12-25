// Check the same fitted volumes as the walk, then draw the section sheet.
// Run from the checkout root with node scripts/ship-sections.ts.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {ACTIONS,DECKS,FLIGHTS,GUARD,HEADROOM,DESTINATIONS,OBSTACLES,OPENINGS,deckHeight,halfWidth,travelAt} from '../shared/ship-plan.ts';
import {validShipPose,shipFlood} from '../shared/ship-walk.ts';
import {hullHalfWidth} from '../public/space/ship/decks.ts';
import {sweepRig} from './ship-rig-check.ts';

// Passage centrelines. The slight jogs keep the starboard route clear of
// mast collars, bulkheads, and the open tool drawer in the workshop.
const routes = [
  ['weather', [[2,-1.46],[36,-1.46],[37.6,0],[42.3,0]]],
  ['weather', [[11.16,1.46],[16.4,1.46]]],
  ['living', [[1.7,-1.34],[6.4,-1.34],[6.9,-1.46],[10.9,-1.46],[11.35,-1.34],[17.25,-1.34],
    [17.63,-1.46],[19.5,-1.46],[20.5,-1.34],[26.4,-1.34],[27,-1.46],[31.8,-1.46]]],
  ['hold', [[4,-1.34],[12.4,-1.34],[13,-1.46],[31.1,-1.46],[31.8,-1.34],[35.6,-1.34]]]
] as const;
const rounded=(n: number)=>Math.round(n*1e5)/1e5;
const width=1.20, wideRadius=.45, slab=.10;
function check(fits: unknown,label: string) { if (!fits) throw new Error('Ship clearance failed at '+label); }

function flightSection(f: (typeof FLIGHTS)[number]) {
  const {s0,s1,cutEnd,p0,p1,top,bottom}=f, dir=Math.sign(s1-s0);
  const width=p1-p0, run=Math.abs(s1-s0), extension=Math.abs(cutEnd-s1);
  const aperture=OPENINGS.find(o=>o.id===f.id);
  if (!aperture) throw new Error('Missing aperture for ' + f.id);
  check(Math.abs(aperture.s1-aperture.s0-run-extension)<1e-7,f.id+' cut');
  check(width>=1 && extension>0,f.id+' stair');
  let minimum=Infinity;
  for (const [surface,start,sign] of [[top,s0,-dir],[bottom,s1,dir]] as const) {
    // Guard width is outside the measured tread. Check the complete flat
    // approach at the clear width, including the pinched fore landing.
    for(let i=0;i<=120;i++){
      const s=start+sign*i/100;
      const edge=halfWidth(surface,s);
      check(edge>=p1 && deckHeight(surface,s)===DECKS[surface].h,f.id+' landing');
      for(const box of OBSTACLES) if(box.surface===surface && s>box.s0 && s<box.s1)
        check(box.p0>=p1 || box.p1<=p0,f.id+' landing '+box.id);
    }
  }
  for(let i=0;i<=1000;i++) {
    const s=s0+(s1-s0)*i/1000;
    const ramp=deckHeight(f.id,s);
    const tread=f.treads[Math.min(f.treads.length-1,Math.floor(i*f.treads.length/1000))];
    check(Math.abs(ramp-tread.h)<=f.rise+1e-7,f.id+' ramp');
    for(const dh of [.9,1.6,2.1]) {
      const h=ramp+dh;
      const edge=h>=0 ? halfWidth('weather',s) : hullHalfWidth(s,h);
      check(edge>=p1+GUARD,f.id+' hull');
    }
    if (Math.abs(cutEnd-s)<=wideRadius)
      minimum=Math.min(minimum,DECKS[top].h-slab-Math.max(ramp,tread.h));
  }
  check(minimum>=2.10,f.id+' headroom');
  return {id:f.id,run:rounded(run),rise:rounded(f.rise),rises:f.rises,going:rounded(f.going),width:rounded(width),
    clearLanding:1.2,extension:rounded(extension),minimumBelowSlab:rounded(minimum)};
}

// Cross-sections are at the actual mast feet, including the two pairs of
// companionway cuts. Beam here means clear span inside lining and guards.
function mastCuts() {
  return OBSTACLES.filter((o): o is typeof o & {centerS: number; radius: number} =>
    o.kind==='mast' && o.surface==='weather' && 'centerS' in o && typeof o.centerS==='number' && 'radius' in o && typeof o.radius==='number')
    .sort((a,b)=>a.centerS-b.centerS).map(mast=>{
      const station=rounded(mast.centerS);
      const levels=['weather','living','hold'].map(surface=>{
        const beam=rounded(2*halfWidth(surface,station));
        const starboard=rounded(beam/2-mast.p1);
        check(starboard>=width,mast.id+' starboard lane');
        return {surface,beam,starboard};
      });
      return {name:mast.id.slice('weather-'.length),station,diameter:rounded(2*mast.radius),levels};
    });
}

export function sections() {
  let samples=0;
  const slices=[.90,1.60,2.10].map(height=>({height,minimumHullMargin:Infinity}));
  for(const [surface,points] of routes) for(let i=1;i<points.length;i++) {
    const [a,p]=points[i-1],[b,q]=points[i],n=Math.ceil(Math.hypot(b-a,q-p)*100);
    for(let j=0;j<=n;j++){
      const s=a+(b-a)*j/n, y=p+(q-p)*j/n;
      check(validShipPose({surface,position:[s,y],yaw:0,pitch:0},width/2),surface+' at '+s);
      for(const slice of slices) {
        const edge=surface==='weather' ? halfWidth(surface,s) : hullHalfWidth(s,DECKS[surface].h+slice.height);
        const gap=edge-Math.abs(y)-width/2;
        check(gap>=0,surface+' hull at '+s);
        slice.minimumHullMargin=Math.min(slice.minimumHullMargin,rounded(gap));
      }
      samples++;
    }
  }
  const doors=OPENINGS.filter(o=>o.kind==='door');
  const minDoor=Math.min(...doors.map(o=>Math.max(o.s1-o.s0,o.p1-o.p0)));
  const overhead=Math.min(HEADROOM,...doors.map(o=>o.height));
  check(minDoor>=1 && overhead>=2.10,'doorway');
  const moving=OBSTACLES.filter(o=>o.travel);
  for (const o of moving) for(let i=0;i<=20;i++) {
    const b=travelAt(o,i/20);
    if (!b) throw new Error('Missing travel limits for ' + o.id);
    if(o.travel==='anchor') {
      for(const s of [b.s0,b.s1]) check(b.p0>halfWidth('weather',s)+.13,'anchor');
    } else check(b.s0>=o.s0 && b.s1<=o.s1 && b.p0>=o.p0 && b.p1<=o.p1 && b.h+b.height<=o.h+o.height,o.id);
  }
  const flood=[.25,.45].map(radius=>{
    const f=shipFlood(radius);
    check(f.reached.length===DESTINATIONS.length && f.actions.length===ACTIONS.length,'flood '+radius);
    return {radius,points:f.count,destinations:f.reached,actions:f.actions};
  });
  const rig=sweepRig();
  const minimum=(k: keyof (typeof rig)[number])=>rounded(Math.min(...rig.map(row=>row[k])));
  check(minimum('weather')>=2.1 && minimum('lookout')>=2.1 && minimum('lookoutGap')>0,'rig');
  const extremes=[rig[0],rig[rig.length-1]].map(({angle,weather,lookout})=>
    ({angle:rounded(angle),weather:rounded(weather),lookout:rounded(lookout)}));
  return {units:'metres',passageWidth:width,samples,slices,doors:doors.length,minimumDoor:rounded(minDoor),
    minimumUnderBeam:overhead,travel:{states:21,fittings:moving.map(o=>o.id)},flights:FLIGHTS.map(flightSection),
    mastCuts:mastCuts(),rig:{settings:rig.length,extremes,weather:minimum('weather'),lookout:minimum('lookout'),lookoutGap:minimum('lookoutGap')},flood};
}

export function sheet(report: ReturnType<typeof sections>) {
  const ink='#163d44',blue='#175869',rust='#ac432d',gold='#b98335',teal='#018577';
  const shapes=[];
  const line=(x: number,y: number,u: number,v: number,color=ink,w=1,dash='')=>shapes.push(`<path d="M${x} ${y} L${u} ${v}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="${dash||'none'}"/>`);
  const rect=(x: number,y: number,w: number,h: number,c: string)=>shapes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`);
  const label=(x: number,y: number,text: string | number,size=15,color=ink,face='sans-serif',anchor='start')=>
    shapes.push(`<text x="${x}" y="${y}" font-family="${face}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${text}</text>`);
  const trace=(points: number[][],color: string,w: number)=>shapes.push(`<polyline points="${points.join(' ')}" stroke="${color}" stroke-width="${w}" fill="none"/>`);
  const point=(x: number,y: number,n: number | string)=>{shapes.push(`<circle cx="${x}" cy="${y}" r="14" fill="${rust}" stroke="#fff5d8" stroke-width="1.6"/>`);label(x,y+5,n,14,'white','sans-serif','middle');};
  rect(0,0,1290,1900,'#faf5e8');
  label(57,51,'THE CELESTIAL   /   PHASE 1    •    CIRCULATION    •    ALL DIMENSIONS IN METRES',15,rust);
  label(54,111,'Three decks and a lookout',54,ink,'Georgia,serif');
  label(800,96,'Port above     •     Stern at left     •     Bow at right',17);
  label(800,121,'Green bands show the checked 1.20 m passages.',16,teal);
  line(56,143,1234,143);
  label(963,186,'DECK KEY',14,rust);
  rect(963,201,16,13,ink);
  label(988,213,'Mast',15);
  rect(1045,201,16,13,gold);
  label(1070,213,'Fitting',15);
  point(1151,208,'02');
  label(1172,213,'Station',15);
  const scale=25.8;
  const X=(s: number)=>87+s*scale;
  for(const [id,cy,title,sub] of [['weather',296,'Weather deck','0.00   /   ends +0.36'],['living',570,'Living deck','−2.45'],['hold',844,'Lower hold','−4.90']] as const) {
    const y=(p: number)=>cy-scale*p;
    label(57,cy-119,title,27,ink,'Georgia,serif');
    label(57,cy-98,sub,14,blue);
    for(let s=0;s<=40;s+=5) {
      line(X(s),cy-78,X(s),cy+109,'#d7caaa',1,'3 5');
      label(X(s),cy+127,s,13,ink,'sans-serif','middle');
    }
    const outline=DECKS[id].polygon.map(([s,p])=>[X(s),y(p)]);
    shapes.push(`<polygon points="${outline.join(' ')}" fill="#eee2c6" stroke="${ink}" stroke-width="2"/>`);
    for(const [level,pts] of routes) if(level===id) trace(pts.map(([s,p]: readonly number[])=>[X(s),y(p)]),'#93d1bf',width*scale);
    for(const o of OBSTACLES.filter(o=>o.surface===id)) {
      const c=o.kind==='mast'?ink:o.kind==='wall'?blue:gold;
      rect(X(o.s0),y(o.p1),scale*(o.s1-o.s0),scale*(o.p1-o.p0),c);
    }
    for(const f of FLIGHTS.filter(f=>f.top===id||f.bottom===id)) {
      const a=Math.min(f.s0,f.s1), b=Math.max(f.s0,f.s1);
      rect(X(a),y(f.p1),scale*(b-a),scale*(f.p1-f.p0),'#fffdf3');
      for(const t of f.treads) line(X(t.s0),y(t.p0),X(t.s0),y(t.p1),blue,1.5);
      line(X(b),y(f.p0),X(b),y(f.p1),blue,1.5);
      label(X(a)-17,y(f.p0)-7,f.id[0],16,blue);
    }
    for(const d of DESTINATIONS.filter(d=>d.surface===id)) point(X(d.position[0]),y(d.position[1]),d.id);
    if(id==='weather'){
      point(X(16),cy-95,'04');
      line(X(16),cy-80,X(17.46),cy-12,rust,1.4);
      label(X(16)+22,cy-90,'Lookout  +8.76',15);
    }
    if(id==='living'){
      label(1012,cy-28,'A and B reverse here',18,blue);
      label(1012,cy,'1.10 m upper flights',16);
      label(1012,cy+24,'1.05 m lower flights',16);
      label(1012,cy+48,'1.20 m clear landings',16);
    }
    if(id==='hold'){
      shapes.push(`<circle cx="${X(35)}" cy="${cy}" r="${scale*.68}" fill="#67adbc" stroke="${ink}" stroke-width="2"/>`);
      label(1062,cy-19,'Sealed well',18,blue);
      label(1062,cy+6,'1.36 m diameter',16);
    }
  }
  line(56,1001,1234,1001);
  label(56,1040,'A   /   Longitudinal cut through upper flight',24,ink,'Georgia,serif');
  label(678,1040,'B   /   Transverse cut at station 29',24,ink,'Georgia,serif');
  const f=FLIGHTS[0], ax=(s: number)=>70+(s-6.3)*71, ay=(h: number)=>1068-71*h;
  line(ax(6.3),ay(0),ax(f.s0),ay(0),ink,6);
  line(ax(f.cutEnd),ay(0),ax(11.55),ay(0),ink,6);
  line(ax(f.s1),ay(-2.45),ax(11.55),ay(-2.45),ink,6);
  for(const t of f.treads) line(ax(t.s0),ay(t.h),ax(t.s1),ay(t.h),gold,4);
  line(ax(f.s0),ay(0),ax(f.s1),ay(-2.45),teal,1.5,'6 3');
  const visitor=f.s1-.14, floor=f.treads[f.treads.length-1].h;
  rect(ax(visitor-.45),ay(floor+2.10),.9*71,2.10*71,'#21796744');
  line(ax(f.cutEnd),ay(-.10),ax(f.cutEnd),ay(floor),teal,2);
  label(461,1100,'13 rises',17);
  label(461,1127,'12 × 230 mm',17);
  label(461,1154,'300 mm overrun',17);
  label(461,1181,'2.10 m walker',17,teal);
  label(461,1208,'0.90 m wide',17,teal);
  const bx=(p: number)=>896-36*p, by=(h: number)=>1066-36*h;
  const strip=(a: number,b: number,h: number)=>line(bx(a),by(h),bx(b),by(h),ink,4);
  for(const level of ['weather','living','hold']){
    const {h}=DECKS[level],w=halfWidth(level,29);
    const flight=FLIGHTS.find(x=>x.top===level && x.id[0]==='B');
    if(flight){strip(-w,flight.p0,h);strip(flight.p1,w,h);strip(flight.p0,flight.p1,deckHeight(flight.id,29));}
    else strip(-w,w,h);
    if(level!=='weather') for(const sign of [1,-1]) line(bx(sign*w),by(h),bx(sign*halfWidth(level==='hold'?'living':'weather',29)),by(h+2.45),ink,3);
    if(level!=='weather') rect(bx(-1.46+.45),by(h+2.1),.9*36,2.1*36,'#21796744');
  }
  line(bx(0),by(-4.14),1212,by(-4.14),blue,1.2,'6 4');
  label(1075,1139,'2.20 m below',16);
  label(1075,1161,'the beams',16);
  label(1075,1204,'Sea  −4.14',16,blue);
  label(57,1271,`Checked ${report.samples} passage points and ${report.rig.settings} trim settings.    •    Clearance above the last tread at each stair opening is ${report.flights[0].minimumBelowSlab.toFixed(3)} m.`,15);
  line(56,1302,1234,1302);
  label(56,1343,'Mast sections',31,ink,'Georgia,serif');
  label(340,1340,'Looking forward    •    Clear beam inside the guards and lining    •    Green marks the wide walker',16,teal);
  for(const [i,cut] of report.mastCuts.entries()) {
    const {station:s,levels,diameter}=cut;
    const centre=245+400*i, scale=36;
    const x=(p: number)=>centre-p*scale, y=(h: number)=>1510-h*scale;
    const name=cut.name[0].toUpperCase()+cut.name.slice(1);
    label(centre,1384,name+'   /   s = '+s.toFixed(2)+' m',23,ink,'Georgia,serif','middle');
    const r=diameter/2;
    rect(x(r),y(2.10),diameter*scale,(2.10-DECKS.hold.h)*scale,gold);
    const span=(a: number,b: number,h: number,c=ink,w=4)=>line(x(a),y(h),x(b),y(h),c,w);
    for(const [j,level] of levels.entries()) {
      const {surface,beam}=level, h=DECKS[surface].h, edge=beam/2;
      const opening=OPENINGS.find(o=>o.kind==='stair' && o.surface===surface && s>=o.s0 && s<=o.s1);
      if(opening) {
        const t=FLIGHTS.find(f=>f.id===opening.id)?.treads.find(t=>s>=t.s0 && s<=t.s1);
        span(-edge,opening.p0,h);
        span(opening.p1,edge,h);
        if(t) span(t.p0,t.p1,t.h,rust);
      } else span(-edge,edge,h);
      if(j) for(const sign of [-1,1])
        line(x(sign*edge),y(h),x(sign*levels[j-1].beam/2),y(h+2.45),ink,3);
      rect(x(-1.40+wideRadius),y(h+2.1),2*wideRadius*scale,2.1*scale,'#21796744');
      if(j===0) {
        line(x(-edge),y(2.48),x(edge),y(2.48),blue);
        for(const sign of [-1,1]) line(x(sign*edge),y(2.59),x(sign*edge),y(2.37),blue,2);
        rect(centre-45,y(2.48)-12,90,24,'#faf5e8');
        label(centre,y(2.48)+5,beam.toFixed(3)+' m',16,blue,'sans-serif','middle');
      } else label(x(-edge)-9,y(h)-13,beam.toFixed(3)+' m',14,blue,'sans-serif','end');
    }
    label(centre,1717,'Trunk Ø '+diameter.toFixed(2)+' m   ·   Hold lane '+levels[2].starboard.toFixed(2)+' m',16,ink,'sans-serif','middle');
  }
  line(56,1743,1234,1743);
  label(56,1788,'Minimum overhead clearance',24,ink,'Georgia,serif');
  label(56,1821,'Lowest sail, sheet or spar above each surface.',16);
  label(56,1853,'The sweep checks the full width at both trim stops.',16);
  for(const [i,title] of ['YARD TRIM','WEATHER DECK','LOOKOUT'].entries()) label(613+i*211,1785,title,15,rust);
  for(const [i,{angle,weather,lookout}] of report.rig.extremes.entries()){
    const v=1820+34*i;
    label(613,v,angle.toFixed(2)+' rad',19);
    label(824,v,weather.toFixed(3)+' m',19);
    label(1035,v,lookout.toFixed(3)+' m',19);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1290" height="1900" viewBox="0 0 1290 1900" role="img" aria-labelledby="title">
<title id="title">The Celestial deck routes, stair clearances and hull sections</title>
${shapes.join('\n').replace(/-?\d+\.\d{4,}/g,x=>String(Number(Number(x).toFixed(3))))}
</svg>\n`;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=sections();
  writeFileSync('docs/ship-validation/sections.json',JSON.stringify(report,null,2)+'\n');
  writeFileSync('docs/ship-validation/sections.svg',sheet(report));
}
