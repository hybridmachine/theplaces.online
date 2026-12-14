import {LAKESIDE_TREEHOUSE} from './lakeside-treehouse.js';
import {LAKESIDE_SPACE} from './lakeside-space.js';
import {DEG, terrainHeight, walkable} from './space.js';

const {bearing, doorRadius, width, landing, rises, going, rise} = LAKESIDE_TREEHOUSE.exterior;
const origin = LAKESIDE_SPACE.oak.position;
const along = (p, d, length) => [p[0] + d[0] * length, p[1] + d[1] * length];
const projection = (p, anchor, axis) => (p[0] - anchor[0]) * axis[0] + (p[1] - anchor[1]) * axis[1];
export const OAK_BASE = terrainHeight(LAKESIDE_SPACE, ...origin);
export const OAK_OUT = Object.freeze([Math.sin(bearing * DEG), Math.cos(bearing * DEG)]);
export const OAK_DOOR = Object.freeze(along(origin, OAK_OUT, doorRadius));
const right = [-OAK_OUT[1], OAK_OUT[0]]; // facing the door from outside
export const oakLanding = (distance, lateral = 0) => along(along(OAK_DOOR, OAK_OUT, distance), right, lateral);

const sector = Math.PI / rises, radius = going / sector;
const center = oakLanding(landing, -radius);
// Offset positive toward the outside rail. The top and landing have matching offsets.
export function oakPoint(step, offset = 0) {
  const angle = sector * step, r = radius + offset;
  return along(along(center, right, -r * Math.cos(angle)), OAK_OUT, r * Math.sin(angle));
}
const foot = oakPoint(0);
export const oakApproach = distance => along(foot, OAK_OUT, -distance);
export const oakStep = p => Math.atan2(Math.max(0, projection(p, center, OAK_OUT)), -projection(p, center, right)) / sector;
const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const offset = p => distance(p, center) - radius;
export const OAK_POSTS = Object.freeze([6, 12, 17].map(i => Object.freeze({step: i, position: Object.freeze(oakPoint(i, -.64))})));

// Grade only the little patch of meadow around the foot. Follow ground.js's two triangles per metre.
export function oakGrade(x, y, original) {
  const blend = Math.min(1, Math.max(0, 2.4 - Math.hypot(x - foot[0], y - foot[1])));
  return original + (OAK_BASE - original) * blend;
}
function gradedHeight(space, p) {
  if (distance(p, foot) > 4) return terrainHeight(space, ...p);
  const x = Math.floor(p[0]), y = Math.floor(p[1]), u = p[0] - x, v = p[1] - y;
  const h = (a, b) => oakGrade(a, b, terrainHeight(space, a, b));
  return (1 - Math.max(u, v)) * h(x, y) + Math.min(u, v) * h(x + 1, y + 1)
    + Math.abs(u - v) * (u > v ? h(x + 1, y) : h(x, y + 1));
}
export function oakHeight(space, {position: p, surface}) {
  if (surface === 'landing') return OAK_BASE + rise * rises;
  if (surface === 'stair') return OAK_BASE + rise * oakStep(p);
  return gradedHeight(space, p);
}

const clear = width / 2 - .15, epsilon = 1e-8;
function grass(space, p) {
  if (!walkable(space, p)) return false;
  if (distance(p, center) > radius + 1) return true;
  if (OAK_POSTS.some(post => distance(p, post.position) < .26)) return false;
  const d = projection(p, center, OAK_OUT), across = Math.abs(offset(p));
  if (d < epsilon) {
    // Keep the approach open between the newels.
    return d < -.21 || projection(p, center, right) > 0 || across <= clear || across > .85;
  }
  // Allow the space below the high end once the underside clears head height.
  return across > .85 || oakStep(p) >= 14;
}
export function oakValid(space, {position: p, surface}) {
  if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) return false;
  if (surface === undefined) return grass(space, p);
  if (surface === 'stair') return projection(p, center, OAK_OUT) >= -epsilon && Math.abs(offset(p)) <= clear + epsilon;
  const d = projection(p, OAK_DOOR, OAK_OUT);
  return surface === 'landing' && d >= .12 && d <= landing + epsilon && Math.abs(projection(p, OAK_DOOR, right)) <= clear + epsilon;
}

// Called only for walker substeps (≤ 10 cm). The end sections of the arc share a diameter,
// but only the foot meets grass and only the head meets the landing.
export function oakNext(space, surface, from, position) {
  const d = projection(position, center, OAK_OUT);
  if (surface === undefined && d > epsilon && projection(from, center, OAK_OUT) <= epsilon
    && distance(position, foot) < .6) surface = 'stair';
  else if (surface === 'landing' && d > epsilon) surface = 'stair';
  else if (surface === 'stair' && d < -epsilon) surface = projection(position, center, right) < 0 ? undefined : 'landing';
  return oakValid(space, {position, surface}) ? surface : false;
}
export function oakGlideClear(space, a, b) {
  const n = Math.max(1, Math.ceil(distance(a, b) / .08));
  for (let i = 0; i <= n; i++) if (!grass(space, [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])) return false;
  return true;
}
