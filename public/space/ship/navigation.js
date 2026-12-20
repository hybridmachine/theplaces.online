// Pick only the nearest drawn face. A masked room or a floor beyond a
// hatch is never a shortcut through an intervening wall, sail or rail.
import {WALK} from '../../../shared/walker.js';
import {stepShip,shipRoute} from '../../../shared/ship-walk.js';
import {DESTINATIONS,roomAt} from '../../../shared/ship-plan.js';

export function locationName({surface,position}) {
  const id = roomAt(surface,position);
  const destination = DESTINATIONS.find(d=>d.id===id);
  if (destination) return destination.name;
  if (surface.includes('-')) return 'Stair '+surface[0]+' · '+surface.slice(2)+' flight';
  if (id?.startsWith('lobby-')) return 'Landing ' + id.at(-1).toUpperCase();
  return id === 'corridor-a' ? 'Aft passage' : 'Forward passage';
}

export function pickDeck(THREE, scene, camera, ndc) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc,camera);
  ray.near = camera.near;
  const objects = [];
  scene.traverseVisible(o => { if (o.isMesh && !o.userData.shipIgnore) objects.push(o); });
  const hit = ray.intersectObjects(objects,false)[0];
  if (!hit?.object.userData.shipSurface || hit.face.normal.y < .7) return null;
  return {surface:hit.object.userData.shipSurface,position:[hit.point.x,-hit.point.z],height:hit.point.y};
}

export function navigation(THREE, scene, camera, canvas) {
  let route = null;
  return {
    get walking() { return !!route; },
    cancel() { route = null; },
    tap(pose,x,y) {
      const r = canvas.getBoundingClientRect();
      const pick = pickDeck(THREE,scene,camera,{x:2*(x-r.left)/r.width-1, y:1-2*(y-r.top)/r.height});
      route = shipRoute(pose,pick);
      return !!route;
    },
    step(pose,input,dt) {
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
