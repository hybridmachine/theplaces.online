import type {LifeContext, LifeFrame} from './types.ts';
import {hash} from '../../../shared/world.ts';
import {mergeGeometries, tube} from '../geometry.ts';
import {DRAWN} from './bird.ts';

// The nest in the oak's fork: as in the 2D painting (Painting.drawNest), three twig strokes for each material the bird has
// brought, every third one pale, each placed by hashes of its index. A cradle and two strands woven around it
// fill out the bowl as materials arrive. Rebuilt only when the count changes; nothing when
// the world has no nest. three.js is handed in, so this runs in Node.

const COLOURS = ['#b2a079', '#775334', '#ac804b'], SIDES = 4, SAMPLES = 13;

// Stagger the strands around the branch so even the first deliveries are
// supported. The slope and the small over-under bends vary with each twig.
function stroke(i: number, [x, y, z]: readonly number[], r: number) {
  const a=hash(i+1), b=hash(i+99), c=hash(i), layer=i%3;
  const from=Math.floor(i/3)*2.4+layer*1.46+.42*a;
  return Array.from({length: SAMPLES}, (_, k) => {
    const t=k/(SAMPLES-1), bend=Math.sin(Math.PI*t);
    const angle=from+t*(layer ? 3.6+1.1*b : 2.5+.4*b);
    const drift=.044*Math.sin(5*angle+6*c);
    const h=layer ? .22*layer+.11+.13*a+.17*(t-.5)+drift : .69-.61*bend;
    const radius=r*(layer ? .52+.7*h+drift : .98-(.62+.23*c)*bend);
    return [x+Math.sin(angle)*radius,y+Math.cos(angle)*radius,z+h*r];
  });
}

export function createNest(THREE: typeof import('three'), ctx: LifeContext) {
  const {scene, layout} = ctx, at = layout.bird.locations.nest.point, size = layout.bird.length * DRAWN;
  const r = size * .55, thick = size * .022, colours = COLOURS.map(c => new THREE.Color(c));
  const material = new THREE.MeshLambertMaterial({vertexColors: true});
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'nest'; mesh.visible = false; mesh.userData.strokes = 0; scene.add(mesh);
  let built: number | null = null;
  const build = (count: number) => {
    const parts = Array.from({length: count}, (_, i) => {
      const points=stroke(i,at,r).map((p,k)=>[...p,thick*(.64+.64*Math.sin(Math.PI*k/(SAMPLES-1)))]);
      const g = tube(THREE, points, {sides: SIDES}), c = colours[i%3], colour = g.attributes.color;
      for (let k = 0; k < colour.count; k++) colour.setXYZ(k, c.r, c.g, c.b);
      return g;
    });
    const merged = parts.length ? mergeGeometries(THREE, parts) : new THREE.BufferGeometry();
    for (const p of parts) p.dispose();
    mesh.geometry.dispose(); mesh.geometry = merged; mesh.userData.strokes = count;
  };
  return {
    update(frame: LifeFrame) {
      const nest = frame.snapshot?.world?.nest, materials = nest && typeof nest.materials === 'number' && Number.isFinite(nest.materials) ? Math.max(0, Math.min(12, Math.floor(nest.materials))) : null;
      if (materials === null) { mesh.visible = false; return false; }
      if (materials !== built) { build(materials * 3); built = materials; }
      mesh.visible = materials > 0;
      return mesh.visible;
    },
    dispose() { scene.remove(mesh); mesh.geometry.dispose(); material.dispose(); },
  };
}
