import { sampleWind, WIND_MEAN } from './wind.ts';
import { LAKESIDE_FOLIAGE } from './lakeside-foliage.ts';
import { LAKESIDE_WEATHER } from './lakeside-weather.ts';
import { LAKESIDE_COTTAGE } from './lakeside-cottage.ts';
import { LAKESIDE_BIRD } from './lakeside-bird.ts';
import {LAKESIDE_COINCIDENCES} from './lakeside-coincidences.ts';
import { solarDeclination } from './solar.ts';
import { CELESTIAL_MODEL } from './celestial.ts';
import { SKY_CAMERA } from './celestial-projection.ts';
/** Simulated milliseconds per real millisecond. Durable actions stay on server time. */
export const RATE = 365 / 30;
export const WORLD_DAY = 86_400_000;
export const INITIAL_WORLD_MS = (135 + 15.5 / 24) * WORLD_DAY;
export const ACTION_DURATION = 16_000;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mod = (x: number, n: number) => ((x % n) + n) % n;
export function hash(n: number) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

const lakesideWidth = 1672;
/** Scene metadata and asset URLs included in every world snapshot. */
export const SCENES = [{
  id: 'lakeside-cottage', regionId: 'stillwater', title: 'The Lakeside Cottage',
  region: 'Stillwater Valley', number: '01', width: lakesideWidth, height: 941,
  description: 'An old cottage at the edge of the water. A path worn by years of coming and going. In the oak, a small beginning.',
  assets: { day: '/assets/lakeside-day.png', night: '/assets/lakeside-night.png' },
  foliage: LAKESIDE_FOLIAGE,
  surfaceWeather: LAKESIDE_WEATHER,
  cottageLife: LAKESIDE_COTTAGE,
  birdLife: LAKESIDE_BIRD,
  coincidences: LAKESIDE_COINCIDENCES,
  sky: {
    version: 1, seed: 617, atlasSize: [2048, 1024],
    celestial: CELESTIAL_MODEL, camera: SKY_CAMERA,
    assets: {
      day: '/assets/lakeside-sky-v1/sky-day.png', night: '/assets/lakeside-sky-v1/sky-night.png',
      foregroundDay: '/assets/lakeside-sky-v1/foreground-day.png', foregroundNight: '/assets/lakeside-sky-v1/foreground-night.png',
      clouds: '/assets/lakeside-sky-v1/cloud-atlas.png',
    },
    layers: [
      { id: 'distant', rect: [4, 4, 2040, 504], period: 1.6, top: -.13, height: .50, initialPhase: .26,
        speed: .32 / (lakesideWidth * WIND_MEAN), deformationPeriod: 173, deformationAmount: .006,
        density: { softness: .24, opacity: .76, fullAt: .65, overcastAt: .62 },
        dayTint: [1, .99, .95], nightTint: [.25, .32, .42] },
      { id: 'near', rect: [4, 516, 2040, 504], period: 1.25, top: -.09, height: .48, initialPhase: .68,
        speed: .72 / (lakesideWidth * WIND_MEAN), deformationPeriod: 127, deformationAmount: .009,
        density: { softness: .20, opacity: 1, fullAt: .76, overcastAt: .70 },
        dayTint: [1, .98, .92], nightTint: [.28, .34, .43] },
    ],
  },
  nest: { id: 'oak-nest-01', x: 0.234, y: 0.245 },
  cottage: { door: [0.338, 0.582], chimney: [0.242, 0.36] },
}];

/** Convert a server timestamp to simulated milliseconds since the start of the first year. */
export function worldTime(epoch: number, now: number) {
  return INITIAL_WORLD_MS + (now - epoch) * RATE;
}
/** Convert a simulated time back to a server timestamp in milliseconds. */
export function realTime(epoch: number, worldMs: number) {
  return epoch + (worldMs - INITIAL_WORLD_MS) / RATE;
}
/** Sample the season and daylight at a server timestamp. Hours use the local world clock. */
export function calendar(epoch: number, now: number) {
  const total = worldTime(epoch, now);
  const day = Math.floor(total / WORLD_DAY);
  const dayOfYear = mod(day, 365);
  const hour = mod(total / 3_600_000, 24);
  const season = dayOfYear < 79 || dayOfYear >= 355 ? 'Winter' : dayOfYear < 172 ? 'Spring' : dayOfYear < 265 ? 'Summer' : 'Autumn';
  // Low-cost solar model for a fictional location at 49 degrees north.
  const declination = solarDeclination(dayOfYear);
  const latitude = 49 * Math.PI / 180;
  const hourAngle = (hour - 12) * Math.PI / 12;
  const elevation = Math.asin(Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle));
  const daylightHours = 24 / Math.PI * Math.acos(clamp(-Math.tan(latitude) * Math.tan(declination), -1, 1));
  const sunrise = 12 - daylightHours / 2;
  const sunset = 12 + daylightHours / 2;
  const light = smooth(-.15, .23, elevation);
  const period = elevation < -.12 ? 'Night' : hour < 12 && elevation < .13 ? 'Dawn' : hour >= 12 && elevation < .13 ? 'Dusk' : hour < 12 ? 'Morning' : 'Afternoon';
  return { total, day, dayOfYear, year: Math.floor(day / 365) + 1, hour, season, elevation, light, sunrise, sunset, period };
}
/** Sample the same weather for every visitor at a given server timestamp. */
export function weather(epoch: number, now: number) {
  // Continuously changing conditions with stable values across all visitors.
  const elapsed = (now - epoch) / 1000;
  const cloud = clamp(.28 + .3 * Math.sin(elapsed / 470 - 1) + .21 * Math.sin(elapsed / 1100));
  const rain = smooth(.60, .78, cloud);
  const wind = sampleWind(elapsed);
  return { cloud, rain, wind, name: rain > .12 ? 'Passing rain' : cloud > .5 ? 'Cloudy skies' : cloud > .2 ? 'Soft clouds' : 'Clear skies' };
}
/** Choose lighting for the current time or a preview without advancing the world. */
export function viewConditions(epoch: number, now: number, study: string | null = null) {
  let c = calendar(epoch, now), w = weather(epoch, now);
  if (study) {
    const hour = study === 'dawn' ? c.sunrise + .15 : study === 'dusk' ? c.sunset + .15 : study === 'night' ? .5 : 15.5;
    c = calendar(epoch, realTime(epoch, c.day * WORLD_DAY + hour * 3_600_000));
    w = study === 'rain' ? { ...w, cloud: .9, rain: .8, name: 'Passing rain' } : { ...w, cloud: .18, rain: 0, name: 'Clear skies' };
  }
  return { calendar: c, weather: w };
}
/** Return the next daylight departure in server milliseconds, including the dawn and dusk margins. */
export function nextForage(epoch: number, after: number) {
  // A finite nest-building study: 12 delivered pieces, no invented eggs or hatchlings.
  let start = after + 60_000 + hash(Math.floor(after / 1000)) * 90_000;
  const c = calendar(epoch, start);
  if (c.hour < c.sunrise + .5) start = realTime(epoch, c.day * WORLD_DAY + (c.sunrise + .5) * 3_600_000);
  if (c.hour > c.sunset - .5) {
    const tomorrow = calendar(epoch, realTime(epoch, (c.day + 1) * WORLD_DAY + 12 * 3_600_000));
    start = realTime(epoch, (c.day + 1) * WORLD_DAY + (tomorrow.sunrise + .5) * 3_600_000);
  }
  return Math.ceil(start);
}
/** Convert a delivery fraction to a spline index, holding at the bank during pickup. */
export function foragePick(t: number) {
  return { pick: t < .44 ? t / .44 * 3 : t < .57 ? 3 : 4 + (t - .57) / .43 * 3, flying: !(t >= .44 && t <= .57), carrying: t > .57 };
}
/** Interpolate the eight-point forage path in painting or yard coordinates. */
export function catmullRom(points: readonly (readonly number[])[], pick: number) {
  const i = Math.min(6, Math.floor(pick));
  const u = pick - i;
  const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(7, i + 2)];
  return p1.map((_, d) => .5 * (2 * p1[d] + (-p0[d] + p2[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u * u + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * u * u * u));
}
/** Get the bird’s normalized painting coordinates, resting at the nest outside a delivery. */
export function birdPose(action: Pick<import('./world-state.ts').Delivery, 'start' | 'end'> | null, now: number) {
  const perch = SCENES[0].nest;
  if (!action || now < action.start || now >= action.end) return { x: perch.x, y: perch.y - .005, flying: false, carrying: false, direction: -1 };
  const t = clamp((now - action.start) / (action.end - action.start));
  // A continuous out-and-back trip. The bird collects material on the bank.
  const points = [[perch.x, perch.y - .005], [.34, .36], [.46, .51], [.49, .62], [.49, .62], [.44, .44], [.30, .26], [perch.x, perch.y - .005]];
  const { pick, flying, carrying } = foragePick(t);
  const [x, y] = catmullRom(points, pick);
  return { x, y, flying, carrying, direction: t < .5 ? 1 : -1 };
}
/** Format the simulated hour for the visitor clock. */
export function clockLabel(hour: number) {
  const totalMinutes = mod(Math.floor(hour * 60 + 1e-6), 1440);
  const h = Math.floor(totalMinutes / 60); const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type Calendar = ReturnType<typeof calendar>;
export type Weather = ReturnType<typeof weather>;
