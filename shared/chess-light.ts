// How the chess world is lit at a moment of the shared world: the one place that decides its colours, how strong they are, and its lanterns, swell and
// rain. Everything that shines there takes its values from this. Colours are linear [r, g, b], and directions are three's: y up, light's player at +z.
import {CELESTIAL_MODEL} from './celestial.ts';
import {foliageMotion} from './foliage.ts';
import {pathLightLevel} from './path-lights.ts';
import {cloudDensity, overcast, skyBodies, skyLighting} from './sky.ts';
import {sampleWind} from './wind.ts';
import {SCENES, smooth, type Calendar, type Weather} from './world.ts';

export type Triple = [number, number, number];

/** What is painted in one weather at one time of day. */
interface Palette {
  /** The sky overhead, at the horizon and in the water below it. */
  top: Triple; middle: Triple; low: Triple;
  /** The sun or the moon, both as a light and as the glow round it. */
  key: Triple;
  /** What falls on things from the open sky, and what comes up to them from the board. */
  above: Triple; below: Triple;
  deep: Triple; shallow: Triple;
}
const KEYS = ['top', 'middle', 'low', 'key', 'above', 'below', 'deep', 'shallow'] as const;

/** An sRGB colour as linear light. */
export const linear = (hex: number): Triple => { const one = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return [one((hex >> 16) / 255), one((hex >> 8 & 255) / 255), one((hex & 255) / 255)]; };
const palette = (top: number, middle: number, low: number, key: number, above: number, below: number, deep: number, shallow: number): Palette =>
  ({top: linear(top), middle: linear(middle), low: linear(low), key: linear(key), above: linear(above), below: linear(below), deep: linear(deep), shallow: linear(shallow)});

// The fair afternoon came first, and the others are told from it.
const AFTERNOON = palette(0x3576b0, 0xffc07a, 0x4d9a9c, 0xffdcaa, 0xe9e6f2, 0xa07c58, 0x074a60, 0x2ba59f), NOON = palette(0x1f66b8, 0xa9cde2, 0x55a2a8, 0xfff0d6, 0xe6eaf4, 0xa08462, 0x074a66, 0x2aa7a6),
  DAWN = palette(0x5a7bb4, 0xffb79c, 0x6a929e, 0xffc19a, 0xefd0c4, 0x9c7a68, 0x0a3f5a, 0x3a9490), DUSK = palette(0x40508e, 0xff9558, 0x656f88, 0xffa25c, 0xd3bccb, 0x9c6c50, 0x083a62, 0x2c8c98),
  NIGHT = palette(0x0b1a40, 0x2c4d7a, 0x0e2e42, 0xb9ccf6, 0x86a0dc, 0x4a4660, 0x07264c, 0x0f5064),
  GREY = palette(0x647886, 0x9ba7a9, 0x64878a, 0xf4efe4, 0xe6e6e2, 0x988a76, 0x0c4456, 0x3a8c8a), GREY_NIGHT = palette(0x18202f, 0x323f54, 0x16262f, 0xa9b6d0, 0x8a9cc4, 0x4a4758, 0x0a2436, 0x1a4f5a);

/** The afternoon that the board and its pieces were carved to be seen in. */
export const FAIR = {hour: 15.5, day: 135, weather: {cloud: .18, rain: 0, wind: .28}};

export interface ChessLight extends Palette {
  /** Which way the sun and the moon are seen, and which way the light comes that casts the shadows. */
  sunAt: Triple; moonAt: Triple; keyAt: Triple;
  /** Which way the sun is from the moon, wherever it is, for the moon's phase. */
  sunFrom: Triple;
  /** How strong the one light is, and that of the whole sky. */
  strength: number; fill: number;
  /** How much of each disc and of the stars is seen in a clear sky, from 0 to 1, and how much the moon glows, which is less the thinner it is. */
  sun: number; moon: number; stars: number; glow: number;
  /** Where in the painted clouds their edge is and how soft it is, and then how solid the cloud is, and what lies over the whole sky. */
  clouds: [number, number, number, number];
  /** How far the stars have turned, in radians. */
  sidereal: number;
  /** The colour of the cloud where the light catches it and where it doesn't. */
  lit: Triple; shade: Triple;
  mist: Triple;
  /** How far off everything is lost in the mist, in squares. */
  haze: number;
  /** How far the lanterns along the rim are lit, how high the waves stand, 1 being usual, and how hard it rains. */
  lanterns: number; swell: number; rain: number;
  /** All the light that falls on the squares but for the lanterns'. White is about 1 on a fair afternoon. */
  onBoard: Triple;
  /** How much darker the dark squares are painted, since a bright light would wash them out. */
  stain: number;
  /** What share of the light on the board comes from the sun or the moon, and so how dark a shadow is. */
  cast: number;
}

const zero = (): Triple => [0, 0, 0];
export const blankLight = (): ChessLight => ({
  top: zero(), middle: zero(), low: zero(), key: zero(), above: zero(), below: zero(), deep: zero(), shallow: zero(), lit: zero(), shade: zero(), mist: zero(),
  sunAt: zero(), moonAt: zero(), keyAt: zero(), sunFrom: zero(), strength: 0, fill: 0, sun: 0, moon: 0, stars: 0, glow: 0, clouds: [0, 0, 0, 0], sidereal: 0, haze: 0, lanterns: 0, swell: 0, rain: 0, onBoard: zero(), stain: 0, cast: 0
});

/**
 * The compass round the board. Light looks north, as at a map, but for this much, which puts the sun of a fair afternoon over their left shoulder. So
 * it rises at their right hand and sets at their left, and shadows fall away from them.
 */
export const TURN = -.2374;
const COS = Math.cos(TURN), SIN = Math.sin(TURN);
/** East, north and up, as the sky has it, in the board's own axes. */
export const toBoard = ([east, north, up]: readonly number[], into: Triple = zero()): Triple => { into[0] = east * COS + north * SIN; into[1] = up; into[2] = east * SIN - north * COS; return into; };

// The light that casts shadows stands higher than the sun or the moon does, the more so the lower they are. At sunset a king's shadow would lie across
// the whole board, and here it is never longer than two squares. It keeps their bearing, so that what is seen still seems to be what lights.
const LOWEST = 40 * Math.PI / 180, SHARE = .63;
export const keyHeight = (altitude: number) => Math.hypot(LOWEST, SHARE * Math.max(0, altitude));

const SEEN = [.2126, .7152, .0722] as const;
/** How bright a colour is to the eye. */
export const bright = (colour: Triple) => SEEN[0] * colour[0] + SEEN[1] * colour[1] + SEEN[2] * colour[2];
/** The colour of lantern light, and how much of it falls on the middle of the board when all of them burn (see lanterns.ts). */
export const LAMP = linear(0xffb765), AMID = .484;
const ENOUGH = .42, PALE = linear(0xfff0dc), STAIN = {from: .2, fair: .8, least: .21, more: .7};

const STRONGEST = {sun: 3.3, moon: 1.5}, NO_STARS = {...CELESTIAL_MODEL, starCount: 0};
/** How far above the horizon a star is seen whole, as the height of its direction. */
export const STAR_FADE = Math.sin(8 * Math.PI / 180);
const NORTH = Math.sin(CELESTIAL_MODEL.latitude), LEVEL = Math.cos(CELESTIAL_MODEL.latitude);
/** Fills a 3 × 3 matrix, by columns, that turns [cos d cos a, cos d sin a, sin d] of a star's place in the catalogue into the way it is seen from the board. */
export function turnStars(sidereal: number, into: number[]) {
  const c = Math.cos(sidereal), s = Math.sin(sidereal);
  for (const [i, east, north, up] of [[0, -s, -c * NORTH, c * LEVEL], [3, c, -s * NORTH, s * LEVEL], [6, 0, LEVEL, NORTH]]) { into[i] = east * COS + north * SIN; into[i + 1] = up; into[i + 2] = east * SIN - north * COS; }
  return into;
}

// The clouds follow the rule of those over the cottage, whose two layers are one here. Theirs are painted on another picture, in which more is solid
// cloud, so the edge of these is put where the same share of the sky is covered.
const EDGE = {clear: .583, by: -.19, soft: .09}, {layers} = SCENES[0].sky;
/** Fills `into` with what `ChessLight` says of the clouds. */
export function cloudsOver({cloud, rain}: Pick<Weather, 'cloud' | 'rain'>, into: ChessLight['clouds']) {
  let thin = 1, open = 1; for (const {density} of layers) { const {opacity, floor} = cloudDensity(cloud, rain, density); thin *= 1 - opacity; open *= 1 - floor; }
  into[0] = EDGE.clear + EDGE.by * cloud; into[1] = EDGE.soft; into[2] = 1 - thin; into[3] = 1 - open; return into;
}

/** The wind over the island at a moment of the world's own motion: that of the yard, with the same gusts that pass through its leaves. */
export const windOver = (motionSeconds: number) => sampleWind(motionSeconds) * (.82 + .45 * foliageMotion(motionSeconds, LEAF).gust);
const LEAF = {type: 'leaf', exposure: 1, maxDisplacement: 1, random: 0, delay: 0};
const blend = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Lights the island for a calendar and a weather, which are those of a private light study while one is chosen. `worldMs` is when the sky is shown
 * at, if it is held. Nothing is made anew if `into` is given.
 */
export function chessLight(calendar: Calendar, weather: Pick<Weather, 'cloud' | 'rain' | 'wind'>, {worldMs = calendar.total, into = blankLight()}: {worldMs?: number; into?: ChessLight} = {}): ChessLight {
  const {light: day, hour} = calendar, {dusk} = skyLighting(calendar, weather), grey = overcast(weather), {rain} = weather, bodies = skyBodies(calendar, {model: NO_STARS, worldMs});
  // The gold of the afternoon comes slowly after noon.
  const late = hour >= 12 ? smooth(12, 15, hour) : 0, low = hour >= 12 ? DUSK : DAWN, dull = grey * (.94 - .3 * dusk);
  for (const key of KEYS) for (let i = 0; i < 3; i++) {
    const clear = blend(blend(NIGHT[key][i], blend(NOON[key][i], AFTERNOON[key][i], late), day), low[key][i], dusk);
    into[key][i] = blend(clear, blend(GREY_NIGHT[key][i], GREY[key][i], day), dull);
  }

  // By day it is the sun that casts shadows and by night the moon, and as they change places neither does.
  const sunny = day >= .5, body = sunny ? bodies.sun : bodies.moon, change = Math.min(1, Math.abs(day - .5) / .15), shine = sunny ? STRONGEST.sun : STRONGEST.moon * bodies.moon.illumination;
  into.strength = shine * body.opacity * change * (1 - .82 * grey);
  into.fill = blend(1.05, 1.1, day) + dusk * 1.3 + grey * blend(.1, 1.35, day);
  toBoard(bodies.sun.direction, into.sunAt); toBoard(bodies.moon.direction, into.moonAt); toBoard(bodies.sunDirection, into.sunFrom);
  const [x, y, z] = sunny ? into.sunAt : into.moonAt, across = Math.hypot(x, z) || 1, height = keyHeight(Math.asin(Math.max(-1, Math.min(1, y))));
  into.keyAt[0] = x / across * Math.cos(height); into.keyAt[1] = Math.sin(height); into.keyAt[2] = z / across * Math.cos(height);

  // A cloud in the sun is brighter than the sky behind it. In the dark, or with no sun, it is hardly told from it.
  const sunlit = day * (1 - .9 * grey);
  for (let i = 0; i < 3; i++) {
    into.lit[i] = into.middle[i] * blend(1.12, .5, sunlit) + into.key[i] * blend(.04, .85, sunlit); into.shade[i] = blend(into.top[i], into.middle[i], .5) * blend(.72, .95, sunlit);
    into.mist[i] = blend(into.middle[i], into.top[i], .35);
  }
  into.sun = bodies.sun.opacity * (1 - grey); into.moon = bodies.moon.opacity / .75 * (1 - grey); into.glow = into.moon * bodies.moon.illumination; into.sidereal = bodies.siderealAngle;
  into.stars = 1 - smooth(-16 * Math.PI / 180, -4 * Math.PI / 180, calendar.elevation);
  cloudsOver(weather, into.clouds); into.rain = rain; into.haze = 330 - 150 * rain - 40 * grey;
  into.lanterns = pathLightLevel(calendar); into.swell = .45 + .55 * weather.wind / .28;
  // Eyes get used to the dark. However little there is, in the hour when the lanterns are out and the sun isn't up, the sky gives enough to play by.
  const lamps = into.lanterns * bright(LAMP) * AMID, sky = bright(into.above) / Math.PI, given = into.strength * into.keyAt[1] * bright(into.key) / Math.PI + lamps;
  // That light is hardly coloured, or the deep blue of the hour would turn the sea-green squares blue.
  const fill = Math.max(into.fill, (ENOUGH - given) / sky), added = 1 - into.fill / fill, level = bright(into.above) / bright(PALE); into.fill = fill;
  for (let i = 0; i < 3; i++) into.above[i] = blend(into.above[i], PALE[i] * level, added);
  const whole = given + into.fill * sky; for (let i = 0; i < 3; i++) into.onBoard[i] = (into.strength * into.key[i] * into.keyAt[1] + into.fill * into.above[i]) / Math.PI;
  into.cast = into.strength * into.keyAt[1] * bright(into.key) / Math.PI / whole;
  into.stain = STAIN.least * smooth(STAIN.from, STAIN.fair, whole) + STAIN.more * Math.max(0, whole - STAIN.fair);
  return into;
}
