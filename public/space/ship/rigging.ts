import type {BufferAttribute} from 'three';
import type {StudyFace, StudyRod, StudyPaint, StudySurface, DeckFrame, Path} from './model.ts';
import {required} from '../../../shared/guards.ts';
type Rig = ReturnType<typeof shipRig>;
type Bind = (position: BufferAttribute, start: number) => void;
type Write = (position: BufferAttribute, start: number, rig: Rig, c: number, s: number) => void;
interface MovingGroup {
  count: number; pieces: {offset: number; write: Write; bind?: Bind}[];
  start?: number; position?: BufferAttribute;
}
import {shipRig, TRIM} from '../../../shared/ship-rig.ts';

const rope=[.126,.057,.028], teak=[.32,.125,.036], gold=[.92,.47,.104], ivory=[.92,.72,.4];
const path=(n: number,f: (t: number) => number[])=>Array.from({length:n+1},(_,i)=>f(i/n));

// Pin rack on the outside of the bulwark. The middle pin receives the
// fall from the main brace block. Three whippings identify its trim marks.
function pinRack(rod: StudyRod,{block,pin}: {block: number[]; pin: number[]}) {
  const [x,p,h]=pin,side=Math.sign(p);
  // The strop meets the stay running from station 21 to the mainmast.
  const stay=[20.355,side*4.493,3.12];
  rod([[...stay,.035],[...block,.035]],rope,'paint',6);
  rod([[x-.1,block[1],block[2],.074],[...block,.142],[x+.1,block[1],block[2],.074]],teak);
  rod([[x-.102,block[1],block[2],.05],[x+.102,block[1],block[2],.05]],gold,'brass');
  rod([[...block,.026],[...pin,.026]],ivory,'paint',6);
  const outer=p+.14*side;
  rod([[x-.52,outer,1.105,.059],[x+.52,outer,1.105,.059]],teak,'wood',8);
  for(const dx of [-.43,.43]) rod([[x+dx,outer,1.105,.036],[x+dx,p,.98,.036]],gold,'brass');
  for(const dx of [-.38,-.19,0,.19,.38]) {
    const s=x+dx;
    rod([[s,outer,.78,.022],[s,outer,1.105,.034],[s,outer,1.19,.028],[s,outer,h,.05],[s,outer,h+.04,.006]],teak);
    rod([[s,outer,1.163,.038],[s,outer,1.19,.038]],gold,'brass');
    if(dx===0) rod([[...pin,.026],[s,outer,h,.026]],ivory,'paint',6);
    if(dx===-.38 || dx===0 || dx===.38) {
      // Carry each hank over the cap before it drops inside the rail.
      rod(path(56,t=>{
        const a=t*Math.PI*8, z=.826+.429*Math.cos(a);
        const bend=Math.max(0,Math.min(1,(z-1.09)/.161));
        return [s+.089*Math.sin(a),side*(4.27+.112*t+.287*bend),z,.014];
      }),dx===0?ivory:[.55,.3,.119],'paint',5);
    }
  }
}

// Register the moving pieces last in each material batch. Keep one index,
// UV and colour buffer. The same positions feed ray picks and rendering.
export function* rigging(face?: StudyFace,rod?: StudyRod) {
  const rest=shipRig(), groups=new Map<string, MovingGroup>();
  if(rod) for(const brace of rest.braces) pinRack(rod,brace);
  function register(finish: string,count: number,write: Write,bind?: Bind) {
    if(!groups.has(finish)) groups.set(finish,{count:0,pieces:[]});
    const group=required(groups.get(finish), finish);
    group.pieces.push({offset:group.count,write,bind});
    group.count+=count;
  }
  // Cache local cross-sections. Move each ring with its point on the cloth,
  // rotating the cross-section with the yard to preserve the spar diameter.
  function strand(points: (rig: Rig) => Path,r: number,tint=rope,finish='paint',sides=5,turn=true) {
    const base=points(rest);
    rod?.(base.map(p=>[...p,r]),tint,finish,sides);
    const count=base.length*(sides+1);
    let delta: Float32Array;
    // Read the cross-section from the combined mesh. This is the same
    // stored rest pose whether assembled locally or loaded from the archive.
    function bind(position: BufferAttribute,start: number) {
      delta=new Float32Array(position.array.subarray(start*3,(start+count)*3));
      for(let i=0;i<base.length;i++) for(let k=0;k<=sides;k++) {
        const j=3*(i*(sides+1)+k);
        delta[j]-=base[i][0]; delta[j+1]-=base[i][2]; delta[j+2]+=base[i][1];
      }
    }
    function write(position: BufferAttribute,start: number,rig: Rig,c: number,s: number) {
      const axis=points(rig);
      if(!turn) { c=1; s=0; }
      let j=0;
      for(const [x,y,z] of axis) for(let k=0;k<=sides;k++,j+=3)
        position.setXYZ(start++,x+c*delta[j]-s*delta[j+2],z+delta[j+1],-y+s*delta[j]+c*delta[j+2]);
    }
    register(finish,count,write,bind);
  }
  function cloth(sample: (rig: Rig) => StudySurface,ns: number,nt: number,tint: StudyPaint,finish: string) {
    const g=face?.(sample(rest),tint,finish,{ns,nt,outward:[1,-1,0]});
    register(finish,(ns+1)*(nt+1),(position,start,rig)=>{
      const at=sample(rig);
      for(let j=0;j<=nt;j++) for(let i=0;i<=ns;i++) {
        const [x,y,z]=at(i/ns,j/nt);
        position.setXYZ(start++,x,z,-y);
      }
    });
    return g;
  }
  for(const [id,{r,finish,turning}] of rest.lines.entries()) {
    strand(rig=>[rig.lines[id].a,rig.lines[id].b],r,finish==='wood'?teak:rope,finish,7,turning);
  }
  for(const id of rest.braces.keys()) {
    strand(rig=>rig.braces[id].path,.027,ivory,'paint',6,false);
    for(let i=0;i<3;i++) strand(rig=>rig.braces[id].marks[i],.035,i===1?gold:rope,'paint',8,false);
  }
  for(const id of rest.sails.keys()) {
    yield;
    const moving=id<8;
    const g=cloth(rig=>rig.sails[id],24,12,([s,p,h])=>{
      const tint=.90+.09*Math.cos(6.4*p+.6*s)+.035*Math.sin(37*h);
      return [tint,.83*tint,.53*tint];
    },'linen');
    for(const u of [0,.25,.5,.75,1])
      strand(rig=>path(12,v=>rig.sails[id](u,v)),.019,[.61,.43,.25],'paint',5,moving);
    strand(rig=>path(24,u=>rig.sails[id](u,1)),.032,[.45,.28,.14],'paint',5,moving);
    if(moving) for(let j=1;j<=10;j++) strand(rig=>{
      const [s,p,h]=rig.sails[id](j/11,.891);
      return [[s,p,h],[s+.047,p-.034,h-.154]];
    },.013,rope,'paint',4);
    if(id===3) {
      // The patch replaces cloth in the mesh. Sew the border with short
      // lengths of dark cord, without layering a second sheet on top.
      if(g) for(let v=3;v<=7;v++) for(let u=15;u<=18;u++) g.attributes.color.setXYZ(v*25+u,1.68,1.56,1.31);
      for(const u of [15/24,18/24]) for(let j=0;j<8;j++)
        strand(rig=>path(1,t=>rig.sails[id](u,(3+(j+t*.55)/2)/12)),.022,rope,'paint',4);
    }
  }
  for(const id of rest.pennants.keys()) cloth(rig=>rig.pennants[id],12,2,
    id===1?[.76,.051,.02]:[.052,.18,.34],'linen');
  let time=0,trim=TRIM.centre;
  return {
    bind(finish: string,g: import('three').BufferGeometry) {
      const group=groups.get(finish);
      if(!group) return;
      const {position}=g.attributes;
      if (!('addUpdateRange' in position)) throw new Error('Expected separate rigging positions');
      group.position=position;
      group.start=position.count-group.count;
      for(const piece of group.pieces) piece.bind?.(position,group.start+piece.offset);
      // Include the whole swing for culling and taps, including paused views.
      if(!g.boundingSphere) {
        g.computeBoundingSphere();
        required<import('three').Sphere>(g.boundingSphere, 'sail bounds').radius+=5;
      }
    },
    update({motionSeconds=0,reducedMotion=false,actions={}}: DeckFrame) {
      const t=reducedMotion?0:motionSeconds,angle=actions.trim??TRIM.centre;
      if(t===time && angle===trim) return false;
      time=t;trim=angle;
      const rig=shipRig(angle,t),c=Math.cos(angle-TRIM.centre),s=Math.sin(angle-TRIM.centre);
      for(const {position,pieces,start,count} of groups.values()) {
        if (!position || start === undefined) throw new Error('Unbound rigging');
        for(const piece of pieces) piece.write(position,start+piece.offset,rig,c,s);
        position.clearUpdateRanges();
        position.addUpdateRange(start*3,count*3);
        position.needsUpdate=true;
      }
      return true;
    }
  };
}
