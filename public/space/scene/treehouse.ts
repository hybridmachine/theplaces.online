import {required} from '../../../shared/guards.ts';
import {disposeMeshes} from './dispose.ts';
import type {SceneOptions} from './types.ts';
import {LAKESIDE_TREEHOUSE} from '../../../shared/lakeside-treehouse.ts';
import {smoothLine} from '../../../shared/lakeside-dressing.ts';
import {OAK_BASE, OAK_OUT, OAK_POSTS, oakGrade, oakLanding, oakPoint} from '../../../shared/treehouse.ts';
import {mergeGeometries, sheet, toThree, tube} from '../geometry.ts';

// Local falloff on the receiving wood keeps the light off the grass,
// foliage and yard windows. Folded leaves keep their actual coordinates.
function amberSpill(THREE: typeof import('three'),materials: readonly import('three').Material[],lamp: readonly number[],window: readonly number[]) {
  const lampPoint=new THREE.Vector3(...toThree(lamp));
  const windowPoint=new THREE.Vector3(...toThree(window));
  for(const material of materials) {
    material.onBeforeCompile=shader=>{
      shader.uniforms.oakLamp={value:lampPoint};
      shader.uniforms.oakRound={value:windowPoint};
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec3 vOakWood;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvOakWood=position;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>',`#include <common>
          varying vec3 vOakWood;
          uniform vec3 oakLamp, oakRound;`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          vec3 lamp=oakLamp-vOakWood, pane=oakRound-vOakWood;
          float k=1.75/(1.+6.*dot(lamp,lamp))+.87/(1.+8.*dot(pane,pane));
          totalEmissiveRadiance+=vec3(1.,.44,.13)*k*(diffuseColor.rgb+.014);`);
    };
  }
}

// A01. The small weatherboard hood fits between the two living branches. No part
// of the larger hall is in the yard, even when both pairs of leaves fold back.
export function buildTreehouse(THREE: typeof import('three'), {art}: Pick<SceneOptions, 'art'>) {
  const {rises, rise, rail, width, landing} = LAKESIDE_TREEHOUSE.exterior;
  const object = new THREE.Group();
  object.name = 'treehouse';
  const wood = new THREE.MeshLambertMaterial({map: art.surfaces.bark, side: THREE.DoubleSide, vertexColors: true});
  // Use the same brushwork as the cottage eaves for the sawn boards.
  const boards = new THREE.MeshLambertMaterial({map: art.surfaces.hills, side: THREE.DoubleSide, vertexColors: true});
  const mesh = (name: string, pieces: import('three').BufferGeometry[], material: import('three').Material = wood) => {
    const geometry = mergeGeometries(THREE, pieces);
    pieces.forEach(g => g.dispose());
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    object.add(m);
    return m;
  };
  const face = (fn: (u: number, v: number) => number[], tint: readonly number[], settings?: import('../geometry.ts').SheetOptions) => sheet(THREE, fn, {colour: () => tint, tile: 1.75, ...settings});
  const pieces = [], steps = [], landingBoards = [];
  // Use one circumference for the whole profile so the grain follows
  // the knee through the taper instead of wrapping around it.
  const profile = (points: readonly (readonly number[])[], tint: readonly number[], sides=8) => {
    const g = tube(THREE, points, {sides, tile: .79});
    const {color,uv}=g.attributes;
    const circumference=2*Math.PI*points[Math.floor(points.length/2)][3];
    for (let i=0;i<color.count;i++) {
      color.setXYZ(i,tint[0],tint[1],tint[2]);
      uv.setX(i,circumference*(i%(sides+1))/sides/.79);
    }
    pieces.push(g);
  };
  const rod = (points: readonly (readonly number[])[], radius: number, tint = [1, .83, .66]) => profile(points.map(p=>[...p,radius]),tint,7);
  const warm = [1.65, 1.32, 1.01], shadow = [.58, .48, .4], honey = [2.5, 1.94, 1.23];
  const iron = [.25,.26,.28];
  const h = rises * rise, half = width / 2, post = half + .05;
  const stair = (step: number, side: number, z: number) => [...oakPoint(step, side), OAK_BASE + z];
  const atDoor = (x: number, d: number, z: number) => [...oakLanding(d, x), OAK_BASE + h + z];
  // Four triangles per tread (top then riser) give oakPick the exact tread number.
  for (let i = 0; i < rises; i++) {
    const top = (i + 1) * rise, board = i === 6 ? [1.14,.69,.34] : i % 2 ? [.84,.42,.2] : [.7,.37,.19];
    const grain={tile:.57,uvOffset:[.17*i,.37*i]};
    steps.push(face((u, v) => stair(i + v, (u - .5) * width, top), board,grain),
      face((u, v) => stair(i, (u - .5) * width, top + (v - 1) * rise), [.32,.155,.083],grain));
    pieces.push(face((u, v) => stair(i + v, (u - .5) * width, (i + v) * rise - .06), shadow));
    // The pale nosing wears thin on the walking line, below the tread.
    profile([[-half,.015],[-.28,.012],[.09,.009],[half,.016]]
      .map(([x,r])=>[...stair(i-.008,x,top-.016),r]),[3.45,2.56,1.61]);
    for (const sign of [-1, 1]) {
      pieces.push(face((u, v) => stair(i + u, sign * half, top - (1 - v) * ((1 - u) * rise + .06)), shadow));
    }
  }
  mesh('oak-stair', steps,boards);
  for (let i = 0; i < 6; i++) {
    landingBoards.push(face((u, v) => atDoor((u - .5) * width, (i + v) * landing / 6, 0),
      i % 2 ? [.73,.4,.2] : [.84,.48,.27],{tile:.55,uvOffset:[.28*i,.63*i]}));
  }
  mesh('oak-landing', landingBoards,boards);
  pieces.push(face((u, v) => atDoor((u - .5) * width, v * landing, -.12), shadow));
  for (const sign of [-1, 1]) {
    const x = sign * post;
    pieces.push(face((u, v) => atDoor(sign * half, u * landing, -.12 * v), shadow));
    const path = (z: number) => Array.from({length: rises + 1}, (_, i) => stair(i, x, i * rise + z)).concat([atDoor(x, .09, z)]);
    rod(path(rail), .047, honey);
    rod(path(rail+.039), .012, [3.5,2.68,1.6]);
    rod(path(.5), .023, warm);
    rod(path(.01), .05);
    for (let i = 0; i <= rises; i++) {
      const upright=(z: number,r: number)=>[...stair(i,x,i*rise+z),r];
      if (i%4) profile([upright(0,.03),upright(.21,.021),upright(.63,.017),upright(rail,.029)],warm,6);
      else {
        profile([[0,.049],[.13,.049],[.18,.037],[.82,.034],[.88,.049],[rail,.049],
          [rail+.066,.041],[rail+.09,.002]].map(([z,r])=>upright(z,r)),warm);
        for(const z of [.14,.9,.94]) profile([upright(z,.05),upright(z+.018,.05)],honey);
      }
    }
    for (const d of [.09, .56]) rod([atDoor(x, d, -.1), atDoor(x, d, rail)], .04);
  }
  for (const {step, position} of OAK_POSTS) {
    const level=step*rise;
    const postAt=(z: number,r: number)=>[...position,OAK_BASE+z,r];
    profile([postAt(-.25,.176),postAt(.13,.156),postAt(.42,.106),
      postAt(level-.42,.093),postAt(level-.13,.154),postAt(level,.14)],warm,10);
    for (const dir of [-1, 1]) {
      const fork=(d: number,z: number,r: number)=>[...stair(step+dir*d,-.64,level+dir*d*rise-z),r];
      profile(smoothLine([postAt(level-.72,.08),fork(.53,.36,.084),fork(1.32,.17,.068),fork(2.15,.05,.042)],3),warm);
    }
  }
  // The hood narrows around the fork. Inset posts and a transom frame the doorway.
  const front = [...OAK_OUT, 0], eave = 2.94;
  const rib=(points: readonly (readonly number[])[],tint: readonly number[]=warm)=>profile(smoothLine(points.map(([x,d,z,r])=>[...atDoor(x,d,z),r]),3),tint,10);
  // The landing sits on paired sweeping knees. The low ends turn in
  // towards the trunk well above the grass route below the upper flight.
  rib([[-.38,-1.03,-.82,.18],[-.10,-.61,-.58,.305],[0,-.11,-.36,.29],
    [0,.41,-.23,.17],[0,1.19,-.12,.063]],warm);
  for (const sign of [-1, 1]) {
    const side=(points: readonly (readonly number[])[],tint?: readonly number[])=>rib(points.map(([x,...rest])=>[sign*x,...rest]),tint);
    side([[.04,-.78,-.77,.18],[.23,-.55,-.64,.207],[.49,-.03,-.45,.18],
      [.54,.57,-.24,.122],[.54,1.24,-.095,.075]]);
    side([[.26,-.56,-.64,.14],[.63,-.04,-.31,.16],[.76,.05,.43,.134],
      [.765,.175,1.23,.118],[.755,.208,1.92,.121],[.746,.201,2.38,.119],
      [.53,.24,2.86,.105],[.14,.26,3.17,.071],[0,.25,3.25,.043]],[1.5,1.22,1]);
    side([[.67,.076,-.12,.034],[.835,.19,.51,.049],[.844,.252,1.4,.043],
      [.842,.267,2.16,.046],[.76,.22,2.68,.04],[.58,.29,2.89,.024]],honey);
    // Curve the shoulders up around the round light without lowering
    // the lintel over the folding leaves.
    side([[.628,.081,1.81,.021],[.642,.114,2.15,.034],[.603,.122,2.39,.051],
      [.47,.137,2.59,.049],[.35,.145,2.65,.025]],honey);
    for(const z of [1.18,1.89,2.23]) {
      const peg=(d: number,r: number)=>[...atDoor(sign*.65,d,z),r];
      profile([peg(.09,.02),peg(.155,.02),peg(.167,.002)],iron);
    }
    rod([atDoor(sign * .66, .07, -.1), atDoor(sign * .66, .07, eave)], .061, warm);
    // Narrow behind the folded leaves, leaving the hinges and the jamb clear.
    for (let i = 0; i < 12; i++) {
      const z = (v: number) => -.12 + (eave + .12) * (i + v) / 12;
      const tint = i % 2 === 0 ? warm : [1.3, 1.04, .88];
      pieces.push(face((u, v) => atDoor(sign * (.68 - .06 * u), .08 - .4 * u, z(v)), tint),
        face((u, v) => atDoor(sign * (.62 - .29 * u), -.32 - .32 * u, z(v)), tint));
    }
    pieces.push(face((u, v) => atDoor(sign * .6, .08 - .4 * u, v * 2.2), shadow));
    pieces.push(face((u, v) => atDoor(sign * (.79 - .12 * u) * (1 - v), .25 - .57 * u, eave + .34 * v), warm),
      face((u, v) => atDoor(sign * (.67 - .35 * u) * (1 - v), -.32 - .38 * u, eave + .34 * v), warm));
    rod([atDoor(sign * .76, .23, eave), atDoor(0, .23, eave + .34)], .046, honey);
  }
  // Both faces of the landing already reach the hinge line.
  pieces.push(face((u, v) => atDoor((u - .5) * width, -.32 * v, 0), shadow));
  pieces.push(face((u, v) => atDoor((u - .5) * width, .08 - .4 * v, 2.2), shadow));
  pieces.push(face((u, v) => atDoor((u - .5) * .66, -.64, -.12 + (eave + .12) * v), shadow),
    face((u, v) => atDoor((u - .5) * (width + (.66 - width) * v), -.64 * v, -.12), shadow),
    face((u, v) => atDoor((u - .5) * 1.36, .08, 2.2 + v * (eave - 2.2)), warm, {outward: front}));
  for (const [d, span] of [[.08, 1.36], [-.64, .66]]) {
    pieces.push(face((u, v) => atDoor((u - .5) * span * (1 - v), d, eave + v * .34), warm));
  }
  rod([atDoor(-.67, .09, 2.26), atDoor(.67, .09, 2.26)], .055, honey);
  const round=(r: number,d: number,a: number)=>atDoor(r*Math.cos(a),d,2.61+r*Math.sin(a));
  for(const [r,d,bead,tint] of [[.312,.122,.055,shadow],[.293,.18,.04,warm],[.254,.21,.021,honey]] as const) {
    rod(Array.from({length:33},(_,i)=>round(r,d,i*Math.PI/16)),bead,tint);
  }
  pieces.push(face((s,t)=>round(.239+.014*t,.094+.122*t,2*Math.PI*s),[2.5,1.31,.47],{ns:32}));
  // Two sets of parallel leads clipped to the circular glass.
  for(const sign of [-1,1]) for(const x of [-.18,-.06,.06,.18]) {
    const y=Math.sqrt(.24**2-x*x);
    rod([-y,y].map(t=>atDoor(.866*x+.5*t,.127,2.61+sign*(.866*t-.5*x))),.006,iron);
  }
  // A small caged lamp hangs outside the door sweep. Its glass shares
  // the transom draw, and the warm edge is painted into the ironwork.
  const lantern=(angle: number,z: number,r: number)=>atDoor(.775+r*Math.cos(angle),.469+r*Math.sin(angle),z);
  rib([[.777,.222,1.95,.024],[.777,.416,2.055,.022],[.777,.52,2.028,.018],[.777,.47,1.967,.015]],iron);
  profile([[1.49,.012],[1.55,.091],[1.576,.103],[1.585,.076]].map(([z,r])=>[...lantern(0,z,0),r]),iron);
  profile([[1.821,.086],[1.835,.127],[1.88,.086],[1.943,.021],[1.99,.012]]
    .map(([z,r])=>[...lantern(0,z,0),r]),iron);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    rod([lantern(a,1.56,.077),lantern(a,1.836,.093)],.009,iron);
    rod([lantern(a,1.65,.083),lantern(a+Math.PI/3,1.78,.09)],.004,iron);
  }
  mesh('oak-rails', pieces);

  // Light in the round window and on the sill is painted, with no new scene light.
  const glow = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide});
  const centre=atDoor(0,.1,2.61);
  mesh('oak-jamb', [face((s, t) => atDoor((s - .5) * width, -.32, t * 2.2), warm,
    {ns: 8, nt: 8, colour: (p: readonly number[]) => {
      const k = Math.max(.04, 1 - Math.abs(p[2] - OAK_BASE - h - 1.25) * .8);
      return [.26 * k, .11 * k, .045 * k];
    }}),
    face((s,t)=>lantern(s*2*Math.PI,1.575+.263*t,.073+.018*t),honey,{ns:6,nt:6,colour:(p: readonly number[])=>{
      const k=Math.max(0,1-Math.abs(p[2]-OAK_BASE-h-1.69)/.145);
      return [.91+.65*k,.32+.5*k,.056+.34*k];
    }}),
    face((s,t)=>round(.241*t,.1,2*Math.PI*s),honey,{ns:32,nt:5,colour:(p: readonly number[])=>{
      const k=Math.max(0,1-Math.hypot(...p.map((v,i)=>v-centre[i]))/.24);
      return [.84+k,.37+.51*k,.075+.3*k];
    }})], glow);
  const leaves = Array.from({length: 4}, (_, i) => face((s, t) => atDoor((i + s - 2) * .3, 0, t * 2.2), warm,
    {outward: front, uvAt: (p: readonly number[]) => [(.6 + (atDoor(0, 0, 0)[0] - p[0]) / OAK_OUT[1]) / 1.2, (p[2] - OAK_BASE - h) / 2.2]}));
  const door = mesh('oak-door', leaves, new THREE.MeshLambertMaterial({map: art.panels.door, side: THREE.DoubleSide}));
  amberSpill(THREE,[wood,boards,door.material],lantern(0,1.7,0),centre);
  let last = 0;
  function setDoor(open: number) {
    if (open === last) return;
    last = open;
    const angle = open * 1.5, a = door.geometry.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      const k = Math.floor(i / 4) + i % 2, sign = i < 8 ? -1 : 1;
      const x = sign * (.6 - (2 - Math.abs(k - 2)) * .3 * Math.cos(angle));
      a.setXYZ(i, ...toThree(atDoor(x, k % 2 ? -.3 * Math.sin(angle) : 0, i % 4 < 2 ? 0 : 2.2)));
    }
    a.needsUpdate = true;
    door.geometry.computeVertexNormals();
    door.geometry.computeBoundingSphere();
  }
  return {object, setDoor, dispose() {
    disposeMeshes(THREE, object);
  }};
}

// Change only the vertices of the graded patch. Return a restorer for teardown.
export function gradeApproach(terrain: import('three').Mesh) {
  const a = terrain.geometry.getAttribute('position'), original: [number, number][] = [], [x] = oakPoint(0);
  for (let i = 0; i < a.count; i++) {
    if (Math.abs(a.getX(i) - x) > 3) continue;
    const z = a.getY(i), graded = oakGrade(a.getX(i), -a.getZ(i), z);
    if (z !== graded) { original.push([i, z]); a.setY(i, graded); }
  }
  a.needsUpdate = true;
  return () => {
    for (const [i, z] of original) a.setY(i, z);
    a.needsUpdate = true;
  };
}

// Prune only leaf cards intruding on the landing. Even the transparent parts of
// a card intercept a tap. Keep card indices stable for the oak's wind and clump data.
export function clearLanding(THREE: typeof import('three'), oak: import('three').Object3D) {
  const leaves = oak.getObjectByName('leaves'), limbs = oak.getObjectByName('limbs');
  if (!(leaves instanceof THREE.Mesh) || !(limbs instanceof THREE.Mesh)) throw new Error('Incomplete oak geometry');
  const foliage: import('three').BufferGeometry = leaves.geometry;
  const wood: import('three').BufferGeometry = limbs.geometry;
  const index = required(foliage.index, 'leaf index'), position = foliage.attributes.position;
  const woodIndex = required(wood.index, 'limb index');
  const [x, y] = oakLanding(0), [u, v] = OAK_OUT, saved: [number, import('three').TypedArray][] = [];
  for (let i = 0; i < position.count; i += 4) {
    let left = Infinity, right = -Infinity, near = Infinity, far = -Infinity, bottom = Infinity, top = -Infinity;
    for (let j = i; j < i + 4; j++) {
      const dx = position.getX(j) - x, dy = -position.getZ(j) - y;
      const lateral = dy * u - dx * v, d = dx * u + dy * v, z = position.getY(j) - OAK_BASE;
      left = Math.min(left, lateral); right = Math.max(right, lateral);
      near = Math.min(near, d); far = Math.max(far, d);
      bottom = Math.min(bottom, z); top = Math.max(top, z);
    }
    if (left > .78 || right < -.78 || near > 1.8 || far < -.35 || top < 3.45 || bottom > 6.55) continue;
    const k = i / 4 * 6;
    saved.push([k, index.array.slice(k, k + 6)]);
    index.array.fill(i, k, k + 6);
  }
  index.needsUpdate = true;
  // A decorative twig can cross the landing even when both ends are outside.
  // Test its triangles in door coordinates, never the branches used by the bird.
  const pos = wood.attributes.position;
  const envelope = new THREE.Box3(new THREE.Vector3(-.62, -.32, 3.5), new THREE.Vector3(.62, 1.3, 5.85));
  const triangle = new THREE.Triangle(), cut: [number, import('three').TypedArray][] = [];
  const local = (k: number, point: import('three').Vector3) => {
    const i = woodIndex.getX(k), dx = pos.getX(i) - x, dy = -pos.getZ(i) - y;
    point.set(dy * u - dx * v, dx * u + dy * v, pos.getY(i) - OAK_BASE);
  };
  for (const {first, count} of wood.userData.twigs) {
    for (let k = first; k < first + count; k += 3) {
      local(k, triangle.a); local(k + 1, triangle.b); local(k + 2, triangle.c);
      if (!envelope.intersectsTriangle(triangle)) continue;
      cut.push([first, woodIndex.array.slice(first, first + count)]);
      woodIndex.array.fill(woodIndex.getX(first), first, first + count);
      break;
    }
  }
  woodIndex.needsUpdate = true;
  return () => {
    for (const [k, twig] of cut) woodIndex.array.set(twig, k);
    woodIndex.needsUpdate = true;
    for (const [k, card] of saved) index.array.set(card, k);
    index.needsUpdate = true;
  };
}
