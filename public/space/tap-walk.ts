import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {Dressing} from '../../shared/lakeside-dressing.ts';
import type {Pose, WalkInput} from '../../shared/walker.ts';
import type {Yard} from '../../shared/space.ts';
import type {Object3D, PerspectiveCamera} from 'three';

export interface Destination {
  point: readonly number[];
  height?: number;
  heading?: number;
  /** The way to turn on arriving. */
  face?: number;
  surface?: string;
  portrait?: never;
}

export interface PortraitHit {
  portrait: typeof import('./oak-portraits.ts').portraits[number];
  index: number;
}

export interface RouteView {
  space: Yard;
  state: Pose;
  walkPlan?: InteriorPlan | null;
  treehouse?: boolean;
  oakInside?: {skipped: string[]; scene: Object3D} | null;
}

export interface PickView extends RouteView {
  camera: PerspectiveCamera;
  canvas: Pick<HTMLCanvasElement, 'getBoundingClientRect'> | {getContext(kind:'webgl2', options: WebGLContextAttributes): null};
  inside?: {scene: Object3D} | null;
  yard: Pick<ReturnType<typeof import('./scene/index.ts').buildScene>, 'parts'> | null;
  interior?: InteriorPlan | null;
  dressing: Dressing;
  passage?: {busy: boolean} | null;
  insideFailed?: boolean;
  oakFailed?: boolean;
  pickOak?: typeof import('./oak-rooms.ts').pickOak;
}

interface SearchNode {
  point: readonly number[];
  previous: SearchNode | null;
  length: number;
  cost: number;
}

export interface TapRoute {
  points: (readonly number[])[];
  heading?: number;
  face?: number;
  oak?: boolean;
}

// Screen picks use the same yard and cabin coordinate frames as the rendered camera.
import {oakRoute as roomRoute} from '../../shared/oak-rooms.ts';
import {oakPick, oakRoute} from './oak-tap.ts';
import {Raycaster, Vector2} from '../assets/vendor/three-0.170.0.module.js';
import {doorPosition} from '../../shared/lakeside-dressing.ts';
import {doorOutward} from '../../shared/threshold.ts';
import {canStep, floorAfter, indoorHeight} from '../../shared/interior.ts';
import {walkable} from '../../shared/space.ts';
import {glideClear, WALK} from '../../shared/walker.ts';

const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The way into the scene under a point of the screen. */
export function screenRay(view: Pick<PickView, 'canvas' | 'camera'>, x: number, y: number): Raycaster | null {
  if (!('getBoundingClientRect' in view.canvas)) return null;
  const rect = view.canvas.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return null;
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height), view.camera);
  return ray;
}

/** The first solid thing it meets, in whatever place the visitor is in. */
export function solidHit(view: PickView, ray: Raycaster) {
  const inside = view.state.place === 'cabin';
  if (!view.yard || (inside && !view.inside)) return null;
  const {terrain, wall, cabin, lake, oak, garden, wheelbarrow} = view.yard.parts;
  const tree = view.state.place === 'treehouse';
  const surfaces: Object3D[] = tree ? view.oakInside?.scene.children ?? [] : inside ? view.inside?.scene.children ?? [] : [terrain, wall, cabin, lake, oak, garden, wheelbarrow];
  if (!tree && !inside && view.treehouse && view.yard.parts.treehouse) surfaces.push(view.yard.parts.treehouse);
  // An alpha-cut leaf card can be transparent at the tap, or behind the near plane.
  // Keep solid branches and guard rails in the pick so a tap cannot cross them.
  if (view.treehouse) ray.near = view.camera.near;
  return ray.intersectObjects(surfaces).find(({object}) => {
    if (view.treehouse && object.name === 'leaves') return false;
    for (let part: Object3D | null = object; part; part = part.parent) {
      if (!part.visible || (inside && ['grounding', 'lamp-light', 'fire-light'].includes(part.name))) return false;
    }
    return 'isMesh' in object && object.isMesh;
  }) ?? null;
}

export function pickDestination(view: PickView, x: number, y: number): Destination | PortraitHit | null {
  const ray = screenRay(view, x, y), hit = ray && solidHit(view, ray);
  if (!hit || !view.yard) return null;
  const inside = view.state.place === 'cabin', tree = view.state.place === 'treehouse';
  if (tree) return view.pickOak?.(hit) ?? null;
  if (view.treehouse && !inside) {
    for (let part: Object3D | null = hit.object; part; part = part.parent) {
      if (part === view.yard.parts.treehouse) {
        const target = oakPick(hit);
        return view.oakFailed && target?.heading !== undefined ? null : target;
      }
    }
  }
  const name = hit.object.name;
  if (view.passage && !view.insideFailed && ['door', 'doorway', 'door-leaf', 'pane-door'].includes(name)) {
    if (inside && view.interior) return {point: [view.interior.door.a, .34], heading: Math.PI};
    const [x, y] = doorPosition(view.space, view.dressing), [ox, oy] = doorOutward(view.space);
    return {point: [x + .54 * ox, y + .54 * oy], heading: Math.atan2(-ox, -oy)};
  }
  const point = [hit.point.x, -hit.point.z];
  if (!inside) return hit.object === view.yard.parts.terrain && walkable(view.space, point) ? {point} : null;
  const {face} = hit;
  if (!face) return null;
  const ranges: {first: number; count: number}[] | undefined = hit.object.userData.walkOverRanges;
  const covering = ranges?.some(({first, count}) => face.a >= first && face.a < first + count);
  if ((!covering && name !== 'floors' && name !== 'stair') || face.normal.y < .5) return null;
  return {point, height: hit.point.y};
}

// A tap selects visible floor. Follow the segment only if every step uses a legal floor transition.
function indoorSegment(plan: InteriorPlan, state: import('../../shared/interior.ts').FloorPoint, target: Destination) {
  const steps = Math.max(1, Math.ceil(distance(state.position, target.point) / .08));
  let current = state;
  for (let i = 1; i <= steps; i++) {
    const position = state.position.map((v, axis) => v + (target.point[axis] - v) * i / steps);
    if (!canStep(plan, current, position)) return false;
    const floor = floorAfter(plan, current, position);
    if (floor == null) return false;
    current = {floor, position};
  }
  // Modelled stair treads are discrete, while the walker's eye follows a ramp.
  return target.height === undefined || Math.abs(indoorHeight(plan, current.floor, current.position) - target.height) < .25;
}

// Most taps are a single segment. For a yard obstacle, find a short detour on a local grid.
// Every link, including the final approach, passes the same ground test as Return.
export function yardRoute(space: Yard, start: readonly number[], goal: readonly number[], clear = glideClear) {
  const direct = (a: readonly number[], b: readonly number[]) => clear(space, a, b);
  if (direct(start, goal)) return [goal];
  const frontier: SearchNode[] = [{point: start, previous: null, length: 0, cost: distance(start, goal)}];
  const best = new Map([['0,0', 0]]);
  for (let count = 0; frontier.length && count < 1800; count++) {
    let index = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].cost < frontier[index].cost) index = i;
    const node = frontier.splice(index, 1)[0];
    if (direct(node.point, goal)) {
      const route = [goal];
      for (let step = node; step.previous; step = step.previous) route.unshift(step.point);
      return route;
    }
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      const point = [node.point[0] + dx * .5, node.point[1] + dy * .5];
      const key = point.map((v, i) => Math.round((v - start[i]) * 2)).join(',');
      const length = node.length + Math.hypot(dx, dy) * .5;
      if (length >= (best.get(key) ?? Infinity) || !direct(node.point, point)) continue;
      best.set(key, length);
      frontier.push({point, previous: node, length, cost: length + distance(point, goal)});
    }
  }
  return null;
}

export function tapRoute(view: RouteView, target: Destination | PortraitHit | null | undefined) {
  if (!target || target.portrait) return null;
  if (view.state.place === 'treehouse' || (view.state.place === 'yard' && view.treehouse)) {
    const tree = view.state.place === 'treehouse';
    const points = tree ? view.state.surface && view.oakInside ? roomRoute({...view.state, surface: view.state.surface}, {...target, point:[...target.point]}, view.oakInside.skipped) : null : oakRoute(view, target, yardRoute);
    return points && {points, heading: target.heading, face: target.face, oak: tree || !!target.surface};
  }
  const points = view.state.place === 'yard' ? yardRoute(view.space, view.state.position, target.point)
    : view.walkPlan && view.state.floor != null && indoorSegment(view.walkPlan, {position: view.state.position, floor: view.state.floor}, target) ? [target.point] : null;
  return points && {points, heading: target.heading, face: target.face};
}

export function tapInput(route: TapRoute, state: Pose, dt: number): (WalkInput & {forward: number; look?: number[]; atDoor?: boolean}) | null {
  const point = route.points[0], dx = point[0] - state.position[0], dy = point[1] - state.position[1];
  const remaining = Math.hypot(dx, dy);
  if (remaining < .035) {
    if (route.points.length > 1) { route.points.shift(); return tapInput(route, state, dt); }
    const heading = route.heading ?? route.face;
    if (heading === undefined) return null;
    const difference = heading - state.yaw;
    const angle = Math.atan2(Math.sin(difference), Math.cos(difference));
    const limit = WALK.turn * Math.min(dt, WALK.maxStep);
    if (route.heading === undefined) return Math.abs(angle) < .02 ? null : {look: [Math.max(-limit, Math.min(limit, angle)), 0], forward: 0, atDoor: true};
    // Face the door and continue the existing passage's forward intent while the leaf swings.
    return {look: [Math.max(-limit, Math.min(limit, angle)), 0], forward: Math.abs(angle) < .12 ? 1 : 0, atDoor: true};
  }
  const scale = 1 / Math.max(remaining, WALK.speed * Math.min(dt, WALK.maxStep));
  return {forward: (dx * Math.sin(state.yaw) + dy * Math.cos(state.yaw)) * scale,
    strafe: (dx * Math.cos(state.yaw) - dy * Math.sin(state.yaw)) * scale};
}
