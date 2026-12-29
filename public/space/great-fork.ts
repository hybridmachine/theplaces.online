import type {OakKit, OakTools} from './oak-kit.ts';
// The bark around 29 is a relief on the OUTSIDE of the shaft. The inner wall,
// spiral and floor picks still follow the original sectors in oak-heartwood.
import {SPACE_ART} from '../../shared/lakeside-space-art.ts';
import {foliageMotion} from '../../shared/foliage.ts';
import {WIND} from '../../shared/lakeside-life.ts';
import {cardBatch, sheet} from './geometry.ts';
import {stream} from './scene/noise.ts';
import {galleryVoid, flightA, stairPoint, entrance, CANOPY, CROWN, FORK, GALLERY, TABLE_HEIGHT, oakFittings, crownFittings} from '../../shared/oak-rooms.ts';

const walnut = [.34,.16,.078], gold = [1.38,.75,.29], oak = [.82,.43,.20];
const bark = [2.48,1.67,1.05];
const tableTop = FORK + TABLE_HEIGHT;
const arc = <T>(count: number, point: (t: number) => T) => Array.from({length:count+1},(_,i)=>point(i/count));

export function barkProfile(angle: number,z: number) {
  const a = angle + .055*Math.sin(2.3*z+angle*3)+.028*Math.cos(4*z-angle*5);
  const flute = Math.sin(17*a+z*.8)*.46 + Math.cos(31*a-z)*.22 + Math.sin(8*a-z)*.32;
  const base = Math.max(0,1-(z-FORK)/.68);
  const flare = Math.max(0,Math.min(1,(z-FORK-2.2)/.42));
  return (.048+.046*flute)*(1+base+flare*1.6)*Math.min(1,(6.7-z)*7);
}

export function forkTimbers({rod,box}: Pick<OakKit, 'rod' | 'box'>) {
  // Swept ribs grow out of the jambs. Keep the east limb behind the
  // diagonal from the gallery rail to the runner at the table.
  for (const side of [-1,1]) {
    const limb = (path: readonly (readonly number[])[],tint=bark) => rod(path.map(([x,y,z,r])=>[side*x,y,z,r]),tint,'bark',9);
    const y = side>0 ? -1.56 : -2.21;
    limb([[.96,-2.33,6.38,.08],[1.24,-2.33,6.63,.21],[1.76,-2.18,6.93,.39],
      [2.32,y+.04,7.04,.4],...(side>0
        ? [[2.95,y,7.32,.36],[3.43,-1.36,7.69,.31],[4.15,-1.56,7.93,.25],
           [4.92,-.91,8.43,.2],[5.34,-.54,9.54,.14],[5.6,-1.59,10.46,.08]]
        : [[2.96,y,7.06,.32],[3.64,y-.1,7.21,.24],[4.09,y-.18,7.18,.095]])]);
    limb([[1.38,-2.19,6.83,.16],[1.93,-1.88,7.18,.31],[2.27,-1.68,7.85,.23],
      [2.83,-1.58,8.34,.19],[3.1,-1.6,9.32,.15],[3.46,-1.95,10.52,.06]]);
    limb([[1.4,-1.2,7.35,.41],[2.39,-1.17,7.12,.37],[3.2,-.68,7.48,.29],[4.12,-1.56,7.93,.1]]);
    // Follow the outside of the cylinder, tapering at the floor and the fork.
    for (let i=0;i<9;i++) {
      limb(arc(11,t=>{
        const a=.435+i*.118+.044*Math.sin(t*7+i)+.095*Math.pow(1-t,4)+.28*t**5;
        const r=2.462+.009*Math.sin(6*t+i*7)+.31*t**6;
        return [r*Math.sin(a),-r*Math.cos(a),FORK+2.84*t,.045+.032*(1-t)**5+.045*t**4];
      }),i%3 ? bark : [1.68,1.03,.63]);
    }
    for (const y of galleryVoid.slice(2)) {
      // Pegged knee at each gallery corner, seen from the hall below.
      const x=(side>0?galleryVoid[1]:galleryVoid[0])-side*.04;
      rod([[x,y,7.24,.13],[x-side*.24,y,6.97,.115],[x-side*.63,y,6.82,.087],
        [x-side*1.08,y,6.8,.065],[x-side*1.55,y,7.13,.052]],walnut);
      box(x,y,7.06,.24,.28,.28,oak);
    }
  }
  // Recess the arch in successive bands of dark oak and polished beading.
  for (const [w,y,r,tint] of [[.87,-2.35,.12,walnut],[.809,-2.446,.046,oak],[.76,-2.45,.019,gold]] as const) {
    const bow=arc(20,t=>[-w*Math.cos(t*Math.PI),y-.13*Math.sin(t*Math.PI),FORK+2.255+.29*Math.sin(t*Math.PI),r]);
    rod([[-w,y,FORK,r],...bow,[w,y,FORK,r]],tint);
  }
  for (const side of [-1,1]) {
    const x=side*.86;
    for (const z of [FORK+.14,FORK+2.16]) {
      box(x,-2.366,z,.29,.29,.17,walnut);
      box(x,-2.37,z+.09,.3,.3,.026,gold);
    }
  }
}

// Winding treads and the gallery use the same radial sections as the
// walker. Keeping the long edges continuous avoids a kink at each post.
export function forkStair({THREE,lit,rod,face}: Pick<OakTools, 'THREE' | 'lit' | 'rod' | 'face'>) {
  const f = flightA, steps = f.rises-1, half = f.width/2+.05;
  const at = (t: number,s: number,z: number) => [...stairPoint(f,t,s),z];
  const height = (t: number) => FORK + t*(GALLERY-FORK);
  for (let i=0; i<steps; i++) {
    const t = i/steps, z = FORK+(i+1)*f.rise;
    const start = at(t,-half,z), end = at(t,half,z);
    const span = [end[0]-start[0],end[1]-start[1],0];
    const plank = (u: number,v: number) => at((i+v)/steps,half*(2*u-1),z);
    lit(sheet(THREE,plank,{ns:3,nt:3,uvOffset:[0,i*.29]}),[1.04,.76,.5],'oak-floor');
    // A dark inlay keeps each edge distinct on the sunlit descent.
    lit(sheet(THREE,(u,v)=>at((i+.09+.055*v)/steps,half*(2*u-1),z+.0005)),
      walnut,'oak-floor');
    face(start,span,[0,0,-f.rise],[0,-1,0],walnut);
    // Keep the round nosing flush with the walkable face. A raised
    // lip would intercept taps aimed down the flight from the gallery.
    rod([[...start.slice(0,2),z-.014,.014],[...end.slice(0,2),z-.014,.014]],oak,'oak-floor');
    rod([[...start.slice(0,2),z-.038,.009],[...end.slice(0,2),z-.038,.009]],gold);
  }
  const segments = steps*3;
  lit(sheet(THREE,(u,t)=>at(t,half*(2*u-1),height(t)-.19),
    {ns:3,nt:segments,outward:[0,0,-1]}),walnut);
  for (const side of [-half,half]) {
    const point = (t: number,h: number,r: number) => [...at(t,side,height(t)+h),r];
    lit(sheet(THREE,(u,t)=>at(t,side,height(t)-.19+.39*u),
      {nt:segments,outward:[side,0,0]}),oak);
    for (const [h,r,tint] of [[-.16,.057,walnut],[-.08,.018,gold],[.18,.046,walnut],
      [.93,.032,walnut],[1,.062,oak],[1.048,.021,gold]] as const)
      rod(arc(segments,t=>point(t,h,r)),tint,undefined,10);
    for (let i=0; i<=steps; i++) {
      const post = i===0 || i===steps;
      const profile = post ? [[0,.094],[.24,.094],[.29,.071],[.78,.071],[.87,.096],[1.08,.096],
        [1.12,.048],[1.16,.074],[1.21,.08],[1.27,.016]]
        : [[.16,.045],[.29,.045],[.35,.028],[.48,.049],[.57,.031],[.83,.024],[.9,.042],[1,.042]];
      rod(profile.map(([h,r])=>point(i/steps,h,r)),post ? walnut : oak);
      if (post) for (const h of [.24,.87,1.08])
        rod([point(i/steps,h-.016,.098),point(i/steps,h+.016,.098)],gold);
    }
  }
}

// Glazing follows the outer stringer. The other side opens directly
// to the hall void, with only the climbing handrail above the steps.
export function stairGallery({THREE,lit,rod}: Pick<OakKit, 'THREE' | 'lit' | 'rod'>,east: number) {
  const side = flightA.width/2+.05;
  const edge = (t: number)=>stairPoint(flightA,t,side);
  const rim = (t: number,h: number,r: number)=>[...edge(t),GALLERY+h,r];
  const count = (flightA.rises-1)*3;
  lit(sheet(THREE,(u,t)=>{
    const [x,y]=edge(t);
    return [x+(east-x)*u,y,GALLERY];
  },{nt:count}),[.7,.92,.94],'walk-glass');
  const rise = GALLERY-FORK;
  // The lower gallery rails end where they meet the rising handrail.
  for (const [h,r,tint] of [[-.13,.066,oak],[-.04,.068,walnut],[.08,.042,walnut],
    [.45,.029,walnut],[1,.059,walnut],[1.046,.025,gold]] as const) {
    const end = h>0 && h<1 ? 1-(1-h)/rise : 1;
    rod(arc(count,t=>rim(t*end,h,r)),tint);
  }
  for (let i=0;i<flightA.rises-1;i++) {
    const t=i/(flightA.rises-1);
    const bottom = Math.max(0,1-(1-t)*rise);
    rod([[0,.046],[.28,.026],[.44,.041],[.55,.023],[.9,.022],[1,.043]]
      .map(([h,r])=>rim(t,bottom+(1-bottom)*h,r)),oak);
    if (i%4===0) {
      const [,y]=edge(t);
      rod([rim(t,-.058,.041),[east,y,GALLERY-.058,.041]],walnut);
    }
  }
}

// A narrow lip and a moulded rail make the gallery edge legible from below.
export function galleryEdge({rod,newel}: Pick<OakTools, 'rod' | 'newel'>,x: number,y: number,u: number,v: number,z: number,rise: number) {
  const at=(t: number,h: number,r: number)=>[x+t*u,y+t*v,z+h+t*rise,r];
  const rim=z===GALLERY && !rise && Math.hypot(u,v)>=6;
  const count=Math.ceil(Math.hypot(u,v)/(rim ? .48 : .36));
  for(let i=0;i<=count;i++) {
    const t=i/count;
    if(i%4===0 || i===count) {
      if (!newel(x+t*u,y+t*v,z+t*rise)) continue;
      rod([[0,.061],[.16,.061],[.22,.046],[.77,.046],[.84,.064],[1.09,.064],[1.15,.004]]
        .map(([h,r])=>at(t,h,r)),walnut);
    } else rod([[.06,.027],[.16,.034],[.31,.019],[.42,.039],[.55,.022],[.88,.018],[.97,.028]]
      .map(([h,r])=>at(t,h,r)),oak,undefined,6);
  }
  // Leave a clear band between the rails for the downward view into 02.
  const rails: [number, number, number[]][] = rim ? [[.08,.032,walnut],[.37,.022,walnut],[1,.043,walnut],[1.029,.017,gold]]
    : [[.08,.051,walnut],[.45,.032,walnut],[.89,.029,oak],[1,.062,walnut],[1.045,.028,gold]];
  for (const [h,r,tint] of rails)
    rod([at(0,h,r),at(1,h,r)],tint);
  if(z===GALLERY && !rise) {
    for (const [h,r,tint] of [[-.045,.07,walnut],[-.18,.058,oak],[-.24,.035,gold]] as const)
      rod([at(0,h,r),at(1,h,r)],tint);
  }
}

export function forkFrame({rod}: Pick<OakKit, 'rod'>,p: (u: number, v: number, h: number) => number[],width: number,low: number,high: number) {
  const half=width/2+.05;
  for(const s of [-1,1]) {
    rod([[...p(s*half,low,.083),.058],[...p(s*half,high,.083),.058]],oak);
    if (width>3) rod(arc(9,t=>[...p(s*(half-.53*(1-Math.cos(t*Math.PI/2))),high+.11-.54*(1-Math.sin(t*Math.PI/2)),.09),.048]),walnut);
  }
  rod([[...p(-half-.09,high+.14,.123),.035],[...p(half+.09,high+.14,.123),.035]],gold);
}

// The hall floor is cut radially at the well. Lay boards and the woven
// border in plan coordinates so the pattern continues across those seams.
const floorFragment = `
vec3 boards(vec3 colour) {
  vec2 p=vForkPoint.xy;
  if(abs(vForkPoint.z-4.08)>.002) return colour;
  float row=floor(p.y*4.2);
  vec2 board=vec2(p.x*.39+forkHash(vec2(row,10.)),p.y*4.2);
  vec2 edge=abs(fract(board+.5)-.5);
  float seam=min(edge.x*10.,edge.y);
  float width=length(fwidth(p))*4.2;
  float joint=.032/(.032+width)*(1.-smoothstep(.0,.032+width,seam));
  colour*=(.86+.29*forkHash(floor(board)))*(1.-.81*joint);
  vec2 d=abs(p-tableCentre);
  float border=min(1.23-d.x,.96-d.y);
  if(furnished && border>0.) {
    vec2 tile=abs(fract((p-tableCentre)*vec2(3.64,3.65))-.5);
    float diamond=tile.x+tile.y;
    float flower=abs(length(tile)-.31);
    float thread=forkHash(floor(p*410.));
    float ink=step(abs(diamond-.49),.048)+step(flower,.025);
    if(border<.21) ink=step(abs(border-.045),.012)+step(abs(border-.19),.01)+
        step(abs(border-.115)+.12*abs(diamond-.5),.052);
    colour=mix(vec3(.31,.068,.036),vec3(.82,.52,.23),min(1.,ink)*.82)*(.65+.33*thread);
    if(border<.02) colour*=.36;
  }
  if(furnished) {
    float foot=length(d-vec2(.68,.45));
    float shade=smoothstep(-.25,.18,max(d.x-.79,d.y-.54));
    colour*=mix(.36,1.,shade)*mix(.12,1.,smoothstep(.03,.17,foot));
  }
  return colour;
}
`;

// Three banks of branches bend at different times as a gust crosses the
// crown. Sample once per frame. The same vectors move both tips and gaps.
export function forkBreeze(THREE: typeof import('three')) {
  const banks=[.09,.44,.83].map((random,i)=>({
    type:'leaf', random, delay:(i-1)*4/WIND.gustSpeed, maxDisplacement:1, exposure:1,
  }));
  const wind={value:banks.map(()=>new THREE.Vector3())};
  return {wind, update(seconds: number) {
    const [x,y]=WIND.direction;
    for(const [i,bank] of banks.entries()) {
      const {bend,flutter,lift}=foliageMotion(seconds,bank);
      // The two outer banks bend outwards along their branch axes.
      const along=bend+flutter, across=(i-1)*.52*bend;
      wind.value[i].set(x*along-y*across,y*along+x*across,lift);
    }
  }};
}

const dappleFragment = `
varying vec3 vForkPoint;
varying vec3 vForkNormal;
uniform float forkSun;
uniform vec3 forkWind[3];
#ifdef FORK_CANOPY
uniform sampler2D forkCanopy;
#endif
uniform vec2 tableCentre;
uniform bool furnished;
float forkHash(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x+a.y)*a.z);
}
float forkNoise(vec2 p) {
  vec2 cell=floor(p), t=fract(p);
  t=t*t*(3.-2.*t);
  return mix(mix(forkHash(cell),forkHash(cell+vec2(1,0)),t.x),
    mix(forkHash(cell+vec2(0,1)),forkHash(cell+1.),t.x),t.y);
}
// Sample the same four oak silhouettes as the boughs. Three staggered
// layers overlap across cell boundaries. Blur the projected edge over
// several texels so a step forward does not make the leaf gaps sparkle.
#ifdef FORK_CANOPY
float oakCover(vec2 p) {
  vec2 uv=(vec2(floor(4.*forkHash(floor(p))),3.)+fract(p))*.25;
  float blur=max(3.03,log2(max(1.,512.*length(fwidth(p)))));
  return textureLod(forkCanopy,uv,blur).a;
}
#endif
const vec2 sunSlope=vec2(-.47,.37);
vec2 leafSpace(vec2 q, vec3 movement) {
  vec2 offset=movement.xy+sunSlope*movement.z;
  return mat2(.83,.56,-.56,.83)*(q-offset);
}
float dapple(vec2 q) {
  vec2 a=leafSpace(q,.28*forkWind[0]);
  vec2 b=leafSpace(q,.24*forkWind[1]);
  vec2 c=leafSpace(q,.19*forkWind[2]);
  float pool=smoothstep(.23,.71,forkNoise(b*.82));
#ifdef FORK_CANOPY
  vec2 scale=vec2(.83,.91);
  float leaves=max(oakCover(a*scale),oakCover((b*scale).yx+.5));
  leaves=max(leaves,.83*oakCover(c*scale*1.78+vec2(.19,.83)));
  float gaps=(1.-smoothstep(.06,.82,leaves))*smoothstep(.19,.79,forkNoise(c*8.2));
#else
  float gaps=forkNoise(a*3.4)*forkNoise(c*5.6);
#endif
  return (.21+.79*pool)*(.10*forkNoise(a*4.4)+.90*gaps);
}
`;
const forkFragment = dappleFragment + `
vec3 barkColour(vec3 pigment) {
  vec3 p=vForkPoint;
  vec2 uv=vec2(p.x+.74*p.y,p.z+.4*p.y);
  float rough=forkNoise(uv*5.)+.52*forkNoise(uv*14.)+.36*forkNoise(uv*39.);
  float root=1.-smoothstep(4.1,4.83,p.z);
  float moss=smoothstep(1.15,1.64,rough+.38*root+.47*vForkNormal.z);
  vec3 wood=pigment*vec3(1.47,.97,.74)*(.59+.41*rough);
  return mix(wood,vec3(.112,.162,.028)*(.45+.58*rough),moss*.73);
}
vec3 forkLight(vec3 light, out float glimmer) {
  glimmer=0.;
  vec3 p=vForkPoint, n=normalize(vForkNormal);
  vec2 q=p.xy + sunSlope*(p.z-4.08);
  vec2 lake=(q-vec2(4.3,-1.55))*vec2(.253,.198);
  float beam=1.-smoothstep(.45,1.86,dot(lake,lake));
  float roof=1.-smoothstep(2.4,4.6,length(q*vec2(.91,1.1)));
  float openSky=max(beam,.87*roof);
  float sunward=max(0.,dot(n,vec3(.405,-.32,.855)));
  float fork=1.-smoothstep(1.8,4.,length(p.xy-vec2(1.9,-1.4)));
  openSky=max(openSky,.96*fork*smoothstep(4.28,6.1,p.z));
  float window=smoothstep(1.2,5.5,p.y)*smoothstep(-2.,2.,p.x);
  openSky=max(openSky,.86*window);
  float shade=.33+.27*max(0.,n.z)+.13*sunward;
  // Warm reflected light under the ring and at the little arch.
  vec3 toRing=p-vec3(tableCentre,6.89);
  vec3 toArch=p-vec3(0.,-2.61,6.59);
  float bounce=.95/(1.+dot(toRing,toRing))+.64/(1.+2.*dot(toArch,toArch));
  if(p.z<4.09) {
    // Inside the opening the closest point on the south wall is a jamb.
    float x=abs(p.x-${entrance.x.toFixed(2)});
    float jamb=length(vec2(max(0.,${(entrance.width/2).toFixed(2)}-x),p.y+5.5));
    float wall=p.y < -5.5 ? min(2.5-x,10.5+p.y) : min(min(7.+p.x,8.9-p.x),5.5-p.y);
    shade*=.48+.52*smoothstep(.0,.58,min(min(wall,jamb),length(p.xy)-2.4));
  }
  float underside=1.-smoothstep(6.8,7.1,p.z);
  if(p.z<7.12 && p.z>4.1) shade*=.62+.38*underside;
  vec3 colour=light*shade*vec3(1.,.91,.82)+vec3(1.,.48,.13)*bounce;
  // Indirect light reaches the underside of the fork and the vertical
  // faces of the joinery, including the shaded side of the stair.
  float above=smoothstep(3.9,4.5,p.z);
  float fill=.11+.19*above+.22*window+.09*max(0.,-n.z);
  colour+=forkSun*vec3(1.,.76,.51)*fill*(.54+.46*openSky);
  if (p.z>4.09 && p.z<4.4 && n.z<.5) colour*=.48+.52*smoothstep(4.09,4.4,p.z);
  if(furnished && p.z<${tableTop.toFixed(2)}-.001) {
    vec2 projected=abs(q.xy-tableCentre-vec2(-.36,.28));
    openSky*=smoothstep(-.06,.16,max(projected.x-.78,projected.y-.55));
  }
  if(forkSun>0. && openSky>0.) {
    float flecks=dapple(q);
    float sky=forkSun*openSky;
    colour*=mix(vec3(1.),vec3(.82,.87,.96),sky*(1.-flecks));
    colour+=vec3(1.,.72,.45)*sky*(.13+4.8*flecks)*(.21+.79*sunward)*smoothstep(-.85,0.,n.z);
    // A warm reflection on the polished boards, kept off the woven rug.
    vec2 d=abs(p.xy-tableCentre);
    if(n.z>.98 && abs(p.z-4.08)<.002 && (!furnished || d.x>1.23 || d.y>.96)) {
      // Broad reflection from the high bay, broken by the board grain.
      vec2 ray=normalize(p.xy-vec2(cameraPosition.x,-cameraPosition.z)+.0001);
      float sheen=pow(max(0.,dot(ray,vec2(.32,.947))),5.);
      float polish=.48+.52*forkNoise(p.xy*vec2(3.,46.));
      glimmer=sky*(smoothstep(.14,.72,flecks)+.16*polish*sheen);
    }
  }
  if(furnished && forkSun>0. && n.z>.85 && p.y<-6.8 && p.y>-10.3) {
    vec2 sp=(p.xy-vec2(${entrance.x.toFixed(2)},-8.85))*vec2(1.45,.92);
    float disc=1.-smoothstep(.42,.95,length(sp));
    if(disc>0.) {
      float lobe=smoothstep(-.1,.45,cos(atan(sp.y,sp.x)*5.+sp.y*2.));
      vec3 jewel=mix(vec3(.24,.66,.28),vec3(1.,.68,.18),lobe);
      colour+=jewel*forkSun*disc*.32;
    }
  }
  return colour;
}
// Closest approach of the visible ray to a shaft through the canopy.
// Taper near either end so foreground rails still silhouette against it.
float shaft(vec2 origin,vec2 ray,vec2 centre,float width) {
  vec2 offset=centre-origin;
  float t=clamp(dot(offset,ray)/max(.001,dot(ray,ray)),0.,1.);
  vec2 d=(offset-ray*t)/width;
  return smoothstep(0.,.23,t)*smoothstep(0.,.32,1.-t)/(1.+dot(d,d));
}
vec3 forkAir(vec3 colour) {
  if(forkSun<=0.) return colour;
  vec3 eye=vec3(cameraPosition.x,-cameraPosition.z,cameraPosition.y);
  float depth=smoothstep(1.,11.,distance(eye,vForkPoint));
  float windows=smoothstep(1.,5.5,vForkPoint.y)+smoothstep(5.,9.,vForkPoint.x);
  float crown=smoothstep(6.,14.,vForkPoint.z);
  vec2 start=eye.xy+sunSlope*(eye.z-4.08);
  vec2 ray=vForkPoint.xy+sunSlope*(vForkPoint.z-4.08)-start;
  float veil=shaft(start,ray,vec2(2.4,-1.8)+.23*forkWind[0].xy,.27)
            +shaft(start,ray,vec2(3.3,.7)+.19*forkWind[1].xy,.47)
            +shaft(start,ray,vec2(4.84,1.1)+.21*forkWind[2].xy,.19);
  float air=depth*(.01+.065*windows+.058*crown+.108*veil);
  vec3 lit=colour+vec3(1.,.69,.33)*air;
  // Roll off the brightest reflections before they lose their warm hue.
  vec3 high=max(lit-.52,0.);
  return mix(colour,min(lit,.52)+high/(1.+high*vec3(1.21,2.06,2.28)),forkSun);
}
`;

// Project a low patch through the south opening. The book and the floor
// share its moving gaps, but only the wood takes the full sun.
const hideFragment = dappleFragment + `
vec3 hideLight(vec3 light, bool paper) {
  vec3 p=vForkPoint;
  vec3 n=normalize(vForkNormal);
  float depth=p.y+6.5;
  vec2 windowPoint=vec2(p.x-18.-.44*depth,p.z-5.48+.54*depth);
  vec2 edge=abs(windowPoint)/vec2(.9,.55);
  float sun=1.-smoothstep(.72,1.14,max(edge.x,edge.y));
  float facing=max(0.,dot(n,normalize(vec3(-.44,-1.,.54))));
  float up=max(0.,n.z);
  float shade=paper ? .69 : .32+.21*up;
  if(p.z<4.09) {
    float wall=min(depth,1.5-abs(p.x-18.));
    shade*=.4+.6*smoothstep(.05,.63,wall);
    if(furnished) shade*=.43+.57*smoothstep(.22,.5,length((p.xy-vec2(19.15,-4.35))*vec2(1.,.63)));
  }
  vec3 colour=light*shade;
  if(forkSun>0. && sun>0.) {
    float gaps=dapple(windowPoint*1.45+vec2(3.,1.6));
    colour+=vec3(1.,.74,.43)*forkSun*sun*(.12+facing)*(.13+gaps*(paper ? 1.35 : 7.8));
  }
  return colour;
}
`;

// Project the moving leaf gaps in deck metres. Keep the floor shadow
// under each rope and overhanging plank end fixed to the crossing.
const deckFragment=dappleFragment+`
vec3 deckLight(vec3 light) {
  vec3 p=vForkPoint,n=normalize(vForkNormal);
  float facing=max(0.,dot(n,normalize(vec3(-.47,.37,1.))));
  float up=max(0.,n.z);
  float v=.37+.28*up+.13*facing;
  if(p.x>=-9. && p.x<=7. && abs(p.y-9.)<.95 && p.z<10.565 && up>.94)
    v*=1.-.66*smoothstep(.49,.91,abs(p.y-9.));
  vec3 colour=light*vec3(.91,.97,1.)*v;
  if(forkSun>0.) {
    vec2 q=p.xy+sunSlope*(p.z-10.56);
    #ifdef DECK_BOARDS
    float flecks=dapple(q*1.14);
    #else
    float flecks=.19*smoothstep(.22,.8,forkNoise(q*2.+.25*forkWind[0].xy));
    #endif
    colour+=vec3(1.,.76,.41)*forkSun*(.08+facing)*(.13+3.1*flecks);
  }
  #ifdef DECK_BOARDS
  // The bridge and garden boards are a full storey below the seat.
  if(p.z>${(CROWN-.01).toFixed(2)}) {
    vec2 rim=vec2(3.97,4.)-abs(p.xy-vec2(-11.03,-2.));
    colour*=.54+.46*smoothstep(0.,.36,min(rim.x,rim.y));
    if(furnished) {
      vec2 offset=p.xy-vec2(${crownFittings.crownBench.slice(0,2).map(v=>v.toFixed(2)).join(',')});
      float pad=length(max(vec2(0.),abs(offset)-vec2(.26,1.09)));
      float foot=length(abs(offset-vec2(.0545,0.))-vec2(.2545,1.148));
      colour*=.41+.59*smoothstep(.0,.56,pad);
      colour*=.32+.68*smoothstep(.03,.16,foot);
    }
  }
  #endif
  return colour;
}
`;
const cordFragment=`
varying vec2 vCord;
vec3 twist(vec3 base) {
  float phase=6.2831853*(3.*vCord.x-1.24*vCord.y);
  float strand=.5+.5*cos(phase);
  float shadow=1.-smoothstep(.01,.44,strand);
  float fibre=sin(phase*7.+vCord.y*18.);
  float visible=1.-smoothstep(1.7,5.,fwidth(phase));
  float ridge=.28*sin(phase)+.19*strand;
  return base*vec3(.92,.79,.61)*(.75+visible*(.11+ridge-.59*shadow+.13*fibre*(1.-smoothstep(.12,.65,fwidth(phase)))));
}
`;

// Extend the hall, hide and deck batches. Retain the interior light cache key,
// uniform ownership and error detection. The flat fallback uses vertex tints.
export function finishFork(material: import('three').Material,sun: {value: number},wind: ReturnType<typeof forkBreeze>['wind'],name: string,bare: boolean,cards: import('three').Texture | undefined,room: string | null) {
  const patch=material.onBeforeCompile, key=material.customProgramCacheKey();
  const hide=room==='08', deck=['23','24','28'].includes(room ?? '');
  const hideVariant=name==='paper'?'paper':'wood';
  const variant=['bark','oak-floor','oak-sprays','cord'].includes(name)?name:'timber';
  if(cards) material.defines={...material.defines,FORK_CANOPY:1};
  if(deck && name==='oak-floor') material.defines={...material.defines,DECK_BOARDS:1};
  material.customProgramCacheKey=()=>key+(hide?'-nest-hide-'+hideVariant:deck?'-high-deck-'+variant:'-great-fork-'+variant);
  material.onBeforeCompile=(shader, renderer)=>{
    patch.call(material, shader, renderer);
    shader.uniforms.forkSun=sun;
    shader.uniforms.forkWind=wind;
    if(cards) shader.uniforms.forkCanopy={value:cards};
    shader.uniforms.tableCentre={value:oakFittings.table.slice(0,2)};
    shader.uniforms.furnished={value:!bare};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vForkPoint; varying vec3 vForkNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 forkWorld=modelMatrix*vec4(position,1.0);
vec3 forkNorm=normalize(mat3(modelMatrix)*normal);
vForkPoint=vec3(forkWorld.x,-forkWorld.z,forkWorld.y);
vForkNormal=vec3(forkNorm.x,-forkNorm.z,forkNorm.y);`);
    if(hide) {
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>', '#include <common>\n'+hideFragment)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= hideLight(vLight,'+
          (hideVariant==='paper')+')/max(vLight,vec3(.001));');
      return;
    }
    if(name==='oak-sprays') {
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 sway; uniform vec3 forkWind[3];')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 shift=forkWind[min(2,int(sway.y*3.))]*sway.x*sway.z;
          transformed+=vec3(shift.x,shift.z,-shift.y);`);
      // Painted clusters already have shaded undersides. Let daylight
      // transmit through their thinner outer tips from either direction.
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>', '#include <common>\n'+(deck?dappleFragment:forkFragment))
        .replace('#include <color_fragment>', `#include <color_fragment>
          float glint=smoothstep(.25,.87,forkNoise(vForkPoint.xy*2.1+vForkPoint.z));
          diffuseColor.rgb*=vec3(.19,.31,.19)+vec3(1.25,.88,.15)*forkSun*(.18+.82*glint);`);
      if(!deck) shader.fragmentShader=shader.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight=forkAir(outgoingLight);\n#include <opaque_fragment>');
      return;
    }
    if(deck) {
      const cord=name==='cord';
      if(cord) shader.vertexShader=shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vCord;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCord=uv;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>', '#include <common>\n'+deckFragment+(cord?cordFragment:''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n'+
          (cord?'diffuseColor.rgb=twist(diffuseColor.rgb);':'')+
          '\ndiffuseColor.rgb*=deckLight(vLight)/max(vLight,vec3(.001));');
      return;
    }
    const floor=name==='oak-floor';
    const finish=floor ? 'diffuseColor.rgb=boards(diffuseColor.rgb);' :
      name==='bark' ? 'diffuseColor.rgb=barkColour(diffuseColor.rgb);' : '';
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\n'+forkFragment+(floor?floorFragment:''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n'+finish+
        '\nfloat glimmer; diffuseColor.rgb *= forkLight(vLight,glimmer)/max(vLight,vec3(.001));')
      .replace('#include <opaque_fragment>', (floor ? 'outgoingLight+=vec3(.98,.56,.34)*glimmer;' : '')+
        '\noutgoingLight=forkAir(outgoingLight);\n#include <opaque_fragment>');
  };
}

const iron=[.095,.06,.038], brass=[.94,.49,.126], cream=[1.04,.89,.65], teal=[.056,.225,.20];
const tau=2*Math.PI;

// Profiles follow the same vertical sections as the Tea Room pottery. A
// return to the axis closes the underside or leaves a hollow lip for a cup.
function turned(rod: OakKit['rod'],x: number,y: number,z: number,profile: readonly (readonly number[])[],colour: readonly number[],finish: string,sides=10) {
  rod(profile.map(([h,r])=>[x,y,z+h,r]),colour,finish,sides);
}

export function hallLamp({rod}: Pick<OakKit, 'rod'>,x: number,y: number,z: number,ring=false) {
  const lantern=(a: number,b: number,h: number,size: number)=>{
    const turn=(profile: readonly (readonly number[])[],tint: readonly number[],name='bronze')=>turned(rod,a,b,h,profile.map(([v,r])=>[v*size,r*size]),tint,name,8);
    turn([[-.178,.001],[-.143,.04],[-.125,.101],[-.097,.099]],iron);
    turn([[-.101,.077],[.092,.085]],[7.6,3.75,.84],'flame');
    turn([[.087,.105],[.109,.106],[.18,.036],[.208,.002]],iron);
    for (const end of [-.1,.093]) turn([[end-.01,.103],[end+.01,.103]],brass);
    for(let i=0;i<6;i++) {
      const u=a+Math.cos(i*tau/6)*.088*size,v=b+Math.sin(i*tau/6)*.088*size;
      rod([[u,v,h-.105*size,.008],[u,v,h+.10*size,.009]],iron,'bronze',5);
    }
  };
  if (!ring) return lantern(x,y,z,1);
  const rim=(t: number,h: number,r: number)=>[x+.56*Math.cos(t*tau),y+.56*Math.sin(t*tau),z+h,r];
  for (const h of [-.028,.028]) rod(arc(36,t=>rim(t,h,.022)),brass,'bronze');
  rod(arc(36,t=>rim(t,0,.036)),iron,'bronze');
  for(let i=0;i<8;i++) {
    const [a,b]=rim(i/8,0,0);
    if (!(i%2)) rod([rim(i/8,0,.012),[x,y,z+.52,.014]],iron,'bronze',5);
    rod([rim(i/8,-.02,.012),rim(i/8,-.104,.012)],brass,'bronze',6);
    lantern(a,b,z-.23,.72);
  }
  turned(rod,x,y,z,[[.44,.005],[.52,.086],[.61,.025]],brass,'bronze');
}

export function setForkTable({box,rod}: Pick<OakKit, 'box' | 'rod'>) {
  const [x,y,w,d]=oakFittings.table;
  const z=tableTop;
  const block=(a: number,b: number,h: number,l: number,m: number,n: number,c: readonly number[],name?: string)=>box(x+a,y+b,z+h,l,m,n,c,name);
  const lathe=(a: number,b: number,h: number,profile: readonly (readonly number[])[],c: readonly number[],name='glaze',sides=16)=>turned(rod,x+a,y+b,z+h,profile,c,name,sides);
  const handle=(a: number,b: number,h: number,r: number,c: readonly number[])=>rod(arc(10,t=>[x+a+r*Math.sin(t*Math.PI),y+b,z+h+r*Math.cos(t*Math.PI),.009]),c,'glaze');
  block(0,0,-.046,w-.025,d-.025,.092,oak);
  block(0,0,-.09,w,d,.028,walnut);
  block(0,0,-.112,w-.058,d-.058,.018,gold);
  block(0,0,-.15,w-.2,d-.2,.09,walnut);
  for(const side of [-1,1]) {
    for(const end of [-1,1]) {
      lathe(.68*side,.45*end,-TABLE_HEIGHT,[[0,.06],[.04,.07],[.074,.048],[.13,.055],[.25,.036],
        [.36,.06],[.39,.073],[.43,.062],[.46,.045],[.52,.08],[.65,.075]],oak,'joinery',10);
      lathe(.68*side,.45*end,-TABLE_HEIGHT,[[.367,.073],[.391,.073]],brass,'bronze',10);
    }
    block(.68*side,0,-.58,.06,.9,.053,walnut);
  }
  block(0,0,-.58,1.36,.055,.058,oak);
  // Clear the gallery sightline near the west selvedge.
  block(0,0,.016,.54,d+.024,.032,teal,'linen');
  for(const side of [-1,1]) {
    block(0,side*(d/2+.006),-.081,.54,.012,.162,teal,'linen');
    for (const h of [-.143,-.116]) block(0,side*(d/2+.013),h,.535,.004,.009,cream,'linen');
    for (const a of [.201,.223]) block(side*a,0,.033,.008,d,.002,cream,'linen');
    for(let i=-12;i<=12;i++) block(.021*i,side*(d/2+.006),-.178,.009,.008,.035+.009*Math.cos(i*5),cream,'linen');
    const a=side*.49,b=side*.13,c=side>0?cream:teal;
    lathe(a,b,.001,[[0,.001],[.004,.085],[.024,.127],[.028,.127],[.013,.085],[.012,.001]],cream);
    lathe(a,b,.013,[[0,.043],[.024,.053],[.105,.074],[.108,.066],[.016,.039]],c);
    lathe(a,b,.013,[[.101,.074],[.109,.074]],brass,'bronze');
    lathe(a,b,.013,[[.083,.067],[.084,.001]],[.103,.029,.006]);
    handle(a+.062,b,.075,.038,c);
  }
  lathe(.04,0,.032,[[0,.078],[.03,.085],[.106,.118],[.18,.105],[.239,.057],[.264,.059],[.279,.067],[.28,.042]],cream);
  for(const h of [.045,.063,.21,.294]) lathe(.04,0,h,[[0,h<.1?.088:h>.28?.065:.109],[.01,h<.1?.091:h>.28?.067:.105]],teal);
  handle(.125,0,.182,.077,cream);
  // A small bunch of meadow flowers. Each head has a centre and five petals.
  for(let i=0;i<11;i++) {
    const a=i*2.4,r=.074+.026*(i%5),u=x+.04+r*Math.cos(a),v=y+r*Math.sin(a),h=z+.73-.037*(i%6);
    const dx=.023*Math.cos(a),dy=.023*Math.sin(a);
    rod([[x+.04+dx,y+dy,z+.23,.005],[x+.04+dx,y+dy,z+.31,.005],[u,v,h,.004]],[.14,.24,.032],'leaves',5);
    for(const s of [-1,1]) rod([[(x+.04+u)*.5,(y+v)*.5,z+.408,.005],
      [u+.053*s,v,z+.45+.035*Math.sin(a),.024],
      [u+.115*s,v+.051*Math.cos(a),z+.459+.069*Math.sin(i*4+s),.001]],[.15,.27,.034],'leaves',5);
    for(let k=0;k<5;k++) {
      const dx=.036*Math.cos(k*tau/5),dy=.036*Math.sin(k*tau/5);
      rod([[u,v,h,.009],[u+dx,v+dy,h+.015,.022],[u+1.45*dx,v+1.45*dy,h+.025,.002]],
        [[1.5,.54,.045],[1.6,1.22,.67],[.73,.125,.21]][i%3],'linen',5);
    }
    turned(rod,u,v,h,[[0,.021],[.025,.017],[.03,.001]],[1,.52,.04],'linen',6);
  }
}

// Each bay is fitted between the wall cuts. Keep the mouldings behind the
// existing jamb faces, including on narrow pieces either side of a doorway.
export function panelBay({beam,rod}: Pick<OakTools, 'beam' | 'rod'>,p: (u: number, v: number, h: number) => number[],a: number,b: number,base: number,high: number,herbarium: boolean) {
  const mid=(a+b)/2,w=b-a;
  // Stagger the ends within the posts. No exposed end grain shares a plane.
  beam(mid,base+.48,w-.008,.65,oak,.012,.024);
  for(const [h,r,tint] of [[.28,.027,walnut],[.78,.045,walnut],[.845,.013,gold]] as const)
    beam(mid,base+h,w-.016,r*2,tint,.036,.064);
  const n=Math.ceil(w/.48);
  for(let i=1;i<n;i++) beam(a+w*i/n,base+.53,.038,.44,walnut,.027,.038);
  // Pressed sprigs flank the entrance and face the foot of A.
  if (herbarium && w>.93) {
    const z=base+1.51;
    beam(mid,z,.61,.88,walnut,.032,.064);
    beam(mid,z,.556,.82,gold,.066,.01);
    beam(mid,z,.522,.79,[.085,.17,.13],.073,.009);
    const phase=mid*1.87, pairs=4+Math.round(2*Math.cos(phase));
    const stem=(t: number)=>mid+.052*Math.sin(4*t+phase);
    rod(arc(10,t=>[...p(stem(t),z-.31+.61*t,.084),.007]),gold,'bronze',5);
    for (let j=0;j<2*pairs;j++) {
      const t=j/(2*pairs+1), x=stem(t), h=z-.27+.6*t;
      const l=(j%2 ? 1 : -1)*(.144-.065*t+.035*Math.cos(phase+j));
      rod([[...p(x,h,.084),.004],[...p(x+.57*l,h+.05,.087),.027],
        [...p(x+l,h+.125,.084),.002]],j%3 ? [.53,.57+.17*Math.sin(phase),.25] : gold,'linen',5);
    }
    if (pairs<5) {
      for(let j=0;j<7;j++) {
        const dx=.092*Math.cos(j*tau/7),dz=.092*Math.sin(j*tau/7);
        rod([[...p(stem(1),z+.234,.091),.005],[...p(stem(1)+dx*.63,z+.234+dz*.63,.09),.029],
          [...p(stem(1)+dx,z+.234+dz,.09),.003]],pairs===2 ? cream : gold,'linen',6);
      }
    }
  }
  if(w<.65 || high-base<2.8) return;
  const z=Math.min(high-.27,base+2.78);
  beam(mid,z,w,.17,walnut,.038,.076);
  beam(mid,z-.093,w-.008,.028,gold,.046,.086);
  rod(arc(14,t=>[...p(mid-(w/2-.047)*Math.cos(t*Math.PI),z-.71+.61*Math.sin(t*Math.PI),.047),.046]),oak);
  for(const x of [a+.05,b-.05]) beam(x,base+1.46,.093,1.25,oak,.047,.094);
}

// Sprays of painted oak leaves among the folded tips. Cross a
// steep fan with a shallow one so there is depth from both walks.
export interface Bay {south: number; north: number; east: number}
export type LakeWindow = Pick<import('../../shared/window-views.ts').Pane,'centre' | 'half'>;

function foliage({THREE,lit}: Pick<OakKit, 'THREE' | 'lit'>,stairBay: Bay,lake: LakeWindow) {
  const cards=cardBatch(), cells=SPACE_ART.cards.cells.oak, random=stream(414,7);
  const [west,eastVoid,southVoid,northVoid]=galleryVoid;
  // Bound the *whole* quad, including the transparent border. Sprays
  // live in the void, under a deck or above the upper walks.
  const fork=[[west+.1,eastVoid-.1],[southVoid+.1,northVoid-.1],[FORK+2.24,CANOPY-.21]];
  const apron=[[-6.9,8.86],[-5.46,5.46],[FORK+2.24,GALLERY-.11]];
  const high=[[-6.9,8.86],[-5.46,5.46],[GALLERY+2.24,CANOPY-.21]];
  const crown=[apron[0],apron[1],[CANOPY+2.24,17.03]];
  function spray(x: number,y: number,z: number,size: number,count: number,light=1,limits=fork) {
    for(let i=0;i<count;i++) {
      const a=random()*tau, tilt=i%2 ? .21+.42*random() : .84+.58*random();
      const u=Math.cos(a), v=Math.sin(a), r=size*(.55+.43*random());
      const k=r*Math.cos(tilt), reach=size*.47*random();
      const centre=[x+u*reach,y+v*reach,z+size*(random()-.5)*.54];
      const right=[-v*r,u*r,0], up=[u*k,v*k,r*Math.sin(tilt)];
      for(let j=0;j<3;j++) {
        const [lo,hi]=limits[j], span=Math.abs(right[j])+Math.abs(up[j]);
        const half=Math.min(span,(hi-lo)/2);
        centre[j]=Math.max(lo+half,Math.min(hi-half,centre[j]));
        if(half<span) { right[j]*=half/span; up[j]*=half/span; }
      }
      const shade=light*(.74+.55*random());
      cards.add(centre,right,up,
        cells[Math.floor(random()*cells.length)],[.27*shade,.46*shade,.34*shade],
        [.85*shade,.88*shade,.46*shade],[0,0,1],random()<.5,
        {kind:'oak',random:a/tau,scale:limits===crown ? 5*r : Math.min(1.3,2*r)});
    }
  }
  // Follow the taper of the two limbs over the chandelier. Leave a
  // gap below the high fork for the lanterns and the view of the lake.
  for (const s of [-1,1]) {
    for(const [x,y,z,size] of [[1.23,-2.39,6.86,.44],[1.88,-2.23,7.3,.68],
      [2.27,-1.81,7.97,.76],[2.95,-1.54,8.85,.98],[3.32,-1.85,9.93,.84]])
      spray(s*x,y,z,size,9);
    for(let i=0;i<6;i++) spray(s*(1.62+.35*i),s>0 ? -1.72 : -2.22,
      s>0 ? 7.01+.16*i : 7.12,.36+.12*random(),5,1.24);
    // The smallest banks climb the grooves on either side of the arch.
    for(let i=0;i<10;i++) {
      const a=.54+.25*Math.sin(i*.34)+i*.046;
      spray(s*2.53*Math.sin(a),-2.53*Math.cos(a),6.68+.048*i,.31+.2*random(),6);
    }
  }
  for(const [x,y,z,r] of [[3.65,-1.47,7.98,.61],[4.52,-1.2,8.43,.67],
    [4.94,-.88,8.97,.68],[5.13,-.94,9.85,1.04],[5.58,-1.84,10.02,.77]])
    spray(x,y,z,r,9,1.28,z>9.55 ? high : fork);

  // Pendant groups against the gallery apron, with shorter growth
  // at each arch spring and longer runs at the tall window heads.
  // Keep the centre flush to the rail for the view down from the crossing.
  const fringe=[fork[0],[northVoid-.43,northVoid-.02],fork[2]];
  for (let i=0;i<18;i++) {
    const x=-3.74+i*.53;
    const edge=x>1 && x<3.9 ? fringe : fork;
    spray(x,2.86,7.13+.09*Math.cos(i*1.8),.43+.31*random(),7,1.15,edge);
    if (i%4===1) spray(x,2.86,6.86,.34,5,1,edge);
    if (i%5===1) spray(x,2.79,7.84,.54,5,1,edge);
  }
  for (const sign of [-1,1]) for (const s of [.5,1]) {
    const x=lake.centre[0]+sign*lake.half[0]*s;
    spray(x,5.14,6.73,.65,8,1.16,apron);
    spray(x,5.2,6.45,.29,5,.95,apron);
  }
  const {east,south,north}=stairBay;
  for (let i=0;i<11;i++) {
    const y=south+i*(north-south)/10;
    spray(east-.22,y,10.01,.48+.24*random(),7,1.3,high);
    if(i%5===0) spray(east-.34,y,7.17,.47,8,1.12,apron);
  }
  // Leave the west clerestory clear between the bridge and Lantern Walk.
  for (const x of [-3.75,3.48,5.91,8.1])
    spray(x,5.13,10.05,.77,8,1.36,high);
  // Projecting boughs at the edge of the canopy walk, high enough
  // to clear the gallery below and below the crossing's floor.
  for(let i=0;i<10;i++)
    spray(-3.65+i*.85,1.95,10.08,.96+.22*random(),8,1.32,high);
  for(const y of [south,(south+north)/2,north]) {
    for(const sign of [-1,1])
      spray(east-.23,y+sign*.37,7.02,.39,5,1.28,apron);
    spray(east-.25,y,6.74,.31,4,1.15,apron);
  }
  return {
    crown([x,y,z]: readonly number[]) { spray(x,y,Math.max(z,14.63),.86+.49*random(),7,1.16,crown); },
    finish() { lit(cards.geometry(THREE),null,'oak-sprays'); },
  };
}

// Slim ivy stems loop over the upper timbers. A folded leaf is two pairs
// of triangles sharing a spine. Batch them all before computing light.
export function forkIvy({THREE,lit,rod}: Pick<OakKit, 'THREE' | 'lit' | 'rod'>,stairBay: Bay,lake: LakeWindow,painted: boolean) {
  const vertices: number[]=[],indices: number[]=[],colours: number[]=[];
  const leaf=(x: number,y: number,z: number,angle: number,length: number,tilt: number,tone: number)=>{
    const u=Math.cos(angle)*length,v=Math.sin(angle)*length;
    const start=vertices.length/3;
    for(const [t,w,h,k] of [[0,0,0,.43],[.42,.34,.08,.87],[.42,0,.17,1.08],[.42,-.34,.08,.6],[1,0,0,.92]]) {
      vertices.push(x+u*t-v*w,z+length*(h-t*tilt),-y-v*t-u*w);
      colours.push(k*(.15+.36*tone),k*(.34+.29*tone),k*.046);
    }
    for(const i of [0,1,2,0,2,3,2,1,4,2,4,3]) indices.push(start+i);
  };
  let seed=0;
  function vine(count: number,point: (u: number) => number[]) {
    const stem=arc(count,t=>[...point(t),.008+.007*(1-t)]);
    rod(stem,[.13,.155,.027],'leaves',5);
    for(const [x,y,z] of stem) for(const s of [-1,1]) {
      const a=++seed*2.4;
      leaf(x,y,z,a,.115+.045*Math.sin(3*a),.66+s*.49,.5+.48*Math.cos(a*5));
    }
  }
  for(const s of [-1,1]) {
    for (let j=0;j<3;j++) {
      const x=1.23+j*.33;
      vine(14,t=>[s*(x+.125*Math.sin(4*t+j)),-2.57+j*.095+.08*Math.sin(8*t),7.32-t*(.81-j*.12)]);
    }
    if (s<0) vine(28,t=>[-1.6-2.37*t,-2.15+.16*Math.sin(6*t),7.47-.26*Math.sin(3*t)]);
    else {
      vine(48,t=>[1.6+3.41*t,-2.14+1.2*t+.1*Math.sin(8*t),7.25+1.35*t*t]);
      for(const x of [2.52,2.67,4.68,4.81])
        vine(15,t=>[x+.035*Math.sin(8*t),-2.51+.31*x,7.19+.36*(x-2.8)-t*(.45+.16*Math.cos(x*13))]);
    }
    const edge=s>0?galleryVoid[1]:galleryVoid[0];
    for (const y of galleryVoid.slice(2))
      vine(13,t=>[edge-s*(.18+.072*Math.sin(7*t)),y-Math.sign(y)*.11,7.53-.82*t]);
    vine(14,t=>[lake.centre[0]+s*(lake.half[0]-.08+.043*Math.sin(t*7)),lake.centre[1]-.21,7.06-.56*t]);
  }
  // Trailing foliage follows the two springing points flanking the water.
  for(const sign of [-1,1]) {
    const u=lake.centre[0]+sign*lake.half[0]/2, y=lake.centre[1]-.24;
    vine(34,t=>[u+sign*(t-.5)*1.55,y,6.41+1.98*(t-.5)**2]);
    for(const j of [-1,0,1])
      vine(14,t=>[u+.12*j+.05*Math.cos(6*t),y,6.56-(.74-.22*Math.abs(j))*t]);
  }
  // Short pendant sprays at the joints bring the daylight through leaves
  // without encroaching on the tread or the gallery's standing height.
  const {south,north,east}=stairBay;
  for(const y of [south,(south+north)/2,north]) {
    vine(24,t=>[east-.27-.08*Math.sin(8*t),y+.1*Math.sin(5*t),7.33-.94*t]);
    for(const sign of [-1,1])
      vine(24,t=>[east-.22,y+sign*.91*t,7.32-.25*Math.sin(Math.PI*t)]);
  }
  for(const x of [flightA.x-.69,flightA.x+.69])
    vine(22,t=>[x+.09*Math.sin(t*6),flightA.y-flightA.length/2-.09,7.33-.68*t]);
  // Small pendant vines break the silhouette of the fork and trail
  // from the gallery on the hall side of the rail.
  for(const [x,y,z,length] of [[1.37,-2.47,7.16,.91],[2.24,-2.27,7.36,.9],
    [2.84,-1.88,7.51,.98],[3.06,-1.81,7.54,.5],[4.78,-1.02,8.57,.79],
    [5.08,-1.06,8.6,1.15],[1.97,2.72,7.73,.86],[2.22,2.68,7.5,1.13],
    [4.96,2.69,7.88,1.32],[5.17,2.72,7.73,.95],[8.53,.29,7.24,.86]]) {
    vine(16,t=>[x+.072*Math.sin(7*t+x),y-.11*Math.sin(4*t),z-length*t]);
  }
  // Low fans grow out of bark flutes rather than vertical cards at
  // the visitor's feet. Each frond curls back towards the floor.
  for (const sign of [-1,1]) for(const a of [.5,.62,.87,1.07,1.31]) {
    const x=sign*2.51*Math.sin(a), y=-2.51*Math.cos(a);
    for(let j=-2;j<=2;j++) {
      const b=sign*a+j*.61, height=.33+.34*Math.cos(11*a+j)**2;
      const path=arc(8,t=>[x+.19*t*Math.sin(b),y-.19*t*Math.cos(b),
        FORK+.025+height*Math.sin(t*2.14),.006-.004*t]);
      rod(path,[.22,.3,.036],'leaves',4);
      for(let i=1;i<=8;i++) for(const s of [-1,1])
        leaf(path[i][0],path[i][1],path[i][2],b-Math.PI/2+s*1.06,.13*Math.sin(2.93*i/9),-.35,.24+i/9);
    }
  }
  const sprays=painted && foliage({THREE,lit},stairBay,lake);
  forkCrown(rod,leaf,sprays);
  if(sprays) sprays.finish();
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  lit(g,null,'leaves');
}

// Let the trunk divide before it reaches the oculus. Broad sprays follow
// the outer ends of the boughs, keeping a clear patch of sky in the middle.
function forkCrown(rod: OakKit['rod'],leaf: (x: number, y: number, z: number, angle: number, length: number, tilt: number, tone: number) => void,sprays: false | ReturnType<typeof foliage>) {
  for(let i=0;i<9;i++) {
    const a=i*2.4, height=13.67+.38*(i%4);
    const stem=(t: number,offset: number,z: number,r: number)=>{
      const angle=a+.17*Math.sin(4*t+i), d=.42+t*(4.7+.5*Math.cos(i));
      return [-.6+d*Math.cos(angle)-offset*Math.sin(angle),.1+d*Math.sin(angle)+offset*Math.cos(angle),
        height+.92*t+.51*Math.sin(t*4+i)*t+z,r];
    };
    rod(arc(10,t=>stem(t,0,0,.39*(1-t)**2+.028)),bark,'bark',9);
    for(const s of [-1,1]) for(const start of [.48,.72,.93]) {
      const twig=arc(6,t=>stem(start+.19*t,s*1.55*t,.48*Math.sin(t*4+i)*t,.072-.063*t));
      rod(twig,bark,'bark',5);
      if(sprays) {
        sprays.crown(twig[3]);
        sprays.crown(twig[6]);
      }
      for(let j=1;j<twig.length;j++) {
        const [x,y,z]=twig[j];
        for(let k=0;k<(sprays ? 2 : 6);k++) {
          const q=a+j*7.13+k*2.4+start*5;
          leaf(x,y,z,q,(sprays ? .14 : .26)+.095*Math.sin(q*17),Math.cos(q*5)*.85,1.02+.81*Math.sin(q*3));
        }
      }
    }
  }
}

// A row of true round-headed openings. Each spandrel follows exactly the
// same ellipse as its moulding. The fixed lights share the view beyond 21.
export function forkWindows({THREE,lit,beam,rod}: Pick<OakTools, 'THREE' | 'lit' | 'beam' | 'rod'>,p: (u: number, v: number, h: number) => number[],inward: readonly number[],a: number,b: number,low: number,high: number,count: number,lake: boolean) {
  // The wide middle arch and both sidelights share a single sill,
  // stencil and pair of posts where the arches meet.
  const edges=lake ? [a,a+(b-a)/4,b-(b-a)/4,b] : arc(count,t=>a+(b-a)*t);
  const spring=high-Math.min(((b-a)/(2*count)-.07)*.91,(high-low)*.38)-.09;
  const rise=high-.09-spring;
  const strip=(f: (u: number, v: number) => number[],steps: number,tint: readonly number[],name?: string)=>lit(sheet(THREE,f,{ns:steps,outward:inward}),tint,name);
  if(!lake) strip((s,t)=>p(a+(b-a)*s,low+(high-low)*t,-.012),1,cream,'canopy-glass');
  // A 14 cm pier separates the stair windows. Keep each return on its half.
  beam((a+b)/2,low-.045,b-a+.13,.095,oak,.07,.18);
  beam((a+b)/2,low+.008,b-a+.136,.028,gold,.095,.16);
  for(let i=0;i<count;i++) {
    const u=(edges[i]+edges[i+1])/2, r=(edges[i+1]-edges[i])/2-.07;
    const crown=(t: number,d: number,dr=0)=>p(u-(r+dr)*Math.cos(Math.PI*t),spring+(rise+dr)*Math.sin(Math.PI*t),d);
    strip((s,t)=>{
      const q=crown(s,.006);
      q[2]+=t*(high-q[2]);
      return q;
    },16,oak);
    for(const [dr,d,thick,tint] of [[0,.06,.086,walnut],[-.052,.113,.028,gold],[.034,.11,.035,oak]] as const) {
      rod(arc(16,t=>[...crown(t,d,dr),thick]),tint,undefined,6);
    }
    const bar=(q: number,h: number,w: number,H: number)=>beam(q,h,w,H,[.18,.112,.054],.035,w>H?.036:.044);
    bar(u,spring,2*r,.051);
    if(low<GALLERY && high>GALLERY) {
      // A second bow carries the joists across the tall pair of lights.
      for(const [radius,d,tint] of [[.067,.08,walnut],[.024,.138,gold]] as const)
        rod(arc(16,t=>[...p(u-r*Math.cos(t*Math.PI),6.22+.91*Math.sin(t*Math.PI),d),radius]),tint,undefined,6);
    }
    const rows=Math.round((spring-low)/.66);
    for(let j=1;j<rows;j++) bar(u,low+(spring-low)*j/rows,2*r,.025);
    for(const j of [-1,0,1]) {
      bar(u+j*r/2,(low+spring)/2,j ? .027 : .045,spring-low);
      rod([[...p(u+j*.04,spring,.035),.018],[...crown(.5+j*.25,.035),.018]],walnut,undefined,5);
    }
    rod(arc(10,t=>[...p(u-.26*r*Math.cos(t*Math.PI),spring+.26*rise*Math.sin(t*Math.PI),.05),.019]),oak,undefined,5);
    beam(u,high-.09,.11,.19,gold,.105,.095);
  }
  for(let i=0;i<=count;i++) {
    const u=edges[i];
    beam(u,(spring+high)/2,.14,high-spring,oak,.027,.06);
    beam(u,(low+spring)/2,.14,spring-low,walnut,.06,.14);
    beam(u,(low+spring)/2,.075,spring-low-.012,oak,.136,.045);
    for (const h of [spring,low+.095]) {
      const end = i===0 || i===count;
      beam(u,h,end?.13:.23,.115,oak,.075,.175);
      beam(u,h+.052,end?.136:.255,.026,gold,.088,.175);
    }
  }
}

// The two walks and the landing pass through the open sides below the
// eaves. Arch from the corners to a high ring around the living trunk.
export function forkVault({box,rod}: Pick<OakKit, 'box' | 'rod'>,[w,e,s,n]: readonly number[],eaves: number) {
  const corners=[[w,s],[e,s],[e,n],[w,n]];
  const centre=[-.6,.1], peak=eaves+2.85;
  for(let i=0;i<4;i++) {
    const [x,y]=corners[i], [u,v]=corners[(i+1)%4];
    const length=Math.hypot(u-x,v-y);
    const divisions=Math.round(length/3.6);
    box(x,y,(eaves+GALLERY)/2,.23,.23,eaves-GALLERY,walnut);
    for(const [z,h,tint,width] of [[eaves,.25,walnut,.17],[eaves-.14,.047,gold,.19]] as const)
      box((x+u)/2,(y+v)/2,z,x===u?width:length-width,y===v?width:length+width,h,tint);
    for(let j=0;j<divisions;j++) {
      const edge=(t: number): [number, number] =>[x+(u-x)*(j+t)/divisions,y+(v-y)*(j+t)/divisions];
      const [a,b]=edge(0), dx=a-centre[0],dy=b-centre[1],end=1.48/Math.hypot(dx,dy);
      // Supports along the north and south walls only. The side arches
      // spring from tie beams above the bridge mouths and garden spur.
      if (y===v) {
        if(j) box(a,b,(eaves+CANOPY)/2,.18,.18,eaves-CANOPY,walnut);
        box(a,b,eaves-1.18,.27,.27,.16,gold);
        box(...edge(.5),eaves-1.18,length/divisions,.16,.14,walnut);
      } else {
        box(...edge(.5),eaves-1.18,.16,length/divisions,.13,walnut);
        if(j) box(a,b,eaves-.61,.14,.14,1.22,oak);
      }
      rod(arc(12,t=>[...edge(t),eaves-.24-.94*(1-Math.sin(Math.PI*t)),.092]),oak);
      for(const t of [.25,.5,.75])
        rod([[...edge(t),eaves-1.18,.026],[...edge(t),eaves-1.18+.94*Math.sin(Math.PI*t),.026]],walnut);
      for(const [offset,r,tint] of [[0,.125,oak],[-.117,.029,gold]] as const) {
        rod(arc(14,t=>{
          const f=end+(1-end)*Math.cos(t*Math.PI/2);
          return [centre[0]+dx*f,centre[1]+dy*f,eaves+offset+(peak-eaves)*Math.sin(t*Math.PI/2),r];
        }),tint,undefined,7);
      }
    }
  }
  for(const [z,r] of [[peak,.16],[peak-.19,.055]])
    rod(arc(36,t=>[centre[0]+1.48*Math.cos(t*tau),centre[1]+1.48*Math.sin(t*tau),z,r]),r>.1?walnut:gold);
}
