import type * as THREE from 'three';
import type {WalkInput} from '../../../shared/walker.ts';
import type {ShipPose, ShipPoint} from '../../../shared/ship-walk.ts';
// Pick only the nearest drawn face. A masked room or a floor beyond a
// hatch is never a shortcut through an intervening wall, sail or rail.
import {WALK} from '../../../shared/walker.ts';
import {stepShip,shipRoute} from '../../../shared/ship-walk.ts';
import {DESTINATIONS,roomAt} from '../../../shared/ship-plan.ts';

export function locationName({surface,position}: ShipPoint) {
  const id = roomAt(surface,position);
  const destination = DESTINATIONS.find(d=>d.id===id);
  if (destination) return destination.name;
  if (surface.includes('-')) return 'Stair '+surface[0]+' · '+surface.slice(2)+' flight';
  if (id?.startsWith('lobby-')) return 'Landing ' + id.slice(-1).toUpperCase();
  return id === 'corridor-a' ? 'Aft passage' : 'Forward passage';
}

export function pickDeck(THREE: typeof import('three'), scene: THREE.Scene, camera: THREE.PerspectiveCamera, ndc: {x: number; y: number}) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(ndc.x,ndc.y),camera);
  ray.near = camera.near;
  const objects: THREE.Mesh[] = [];
  scene.traverseVisible(o => { if (o instanceof THREE.Mesh && !o.userData.shipIgnore) objects.push(o); });
  const hit = ray.intersectObjects(objects,false)[0];
  if (typeof hit?.object.userData.shipSurface !== 'string' || !hit.face || hit.face.normal.y < .7) return null;
  return {surface:hit.object.userData.shipSurface,position:[hit.point.x,-hit.point.z],height:hit.point.y};
}

export function navigation(THREE: typeof import('three'), scene: THREE.Scene, camera: THREE.PerspectiveCamera, canvas: {getBoundingClientRect(): Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>}) {
  let route: ReturnType<typeof shipRoute> = null;
  return {
    get walking() { return !!route; },
    cancel() { route = null; },
    tap(pose: ShipPose,x: number,y: number) {
      const r = canvas.getBoundingClientRect();
      const pick = pickDeck(THREE,scene,camera,{x:2*(x-r.left)/r.width-1, y:1-2*(y-r.top)/r.height});
      route = shipRoute(pose,pick);
      return !!route;
    },
    step(pose: ShipPose,input: WalkInput,dt: number) {
      if (input.forward || input.strafe || input.tilt || input.turn || input.look?.some(Boolean)) route = null;
      if (!route) return stepShip(pose,input,dt);
      const [s,p] = pose.position, [x,y] = route[0].position;
      const d = Math.hypot(x-s,y-p), a = Math.atan2(x-s,y-p)-pose.yaw;
      const t = Math.min(WALK.maxStep,dt,d/WALK.speed);
      const next = stepShip(pose,{forward:Math.cos(a),strafe:Math.sin(a)},t);
      const left = Math.hypot(next.position[0]-x,next.position[1]-y);
      if (left<.005) {
        route.shift();
        if (!route.length) route = null;
      } else if (t>0 && left>=d-1e-6) route = null;
      return next;
    }
  };
}
