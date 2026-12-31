// The sky over the chess world and the sea round it, as shared/chess-light.ts says they are. What holds the light is here too: every material that
// shines is given the same values once, and they change under all of them together. Nothing is made or compiled again from one hour to the next.
import type {BufferGeometry, DataTexture, IUniform, Material, Mesh, Texture, WebGLRenderer} from 'three';
import {CELESTIAL_MODEL, starCatalog} from '../../../shared/celestial.ts';
import {FAIR, STAR_FADE, chessLight, linear, turnStars, type ChessLight} from '../../../shared/chess-light.ts';
import {BOX} from '../../../shared/lakeside-chess.ts';
import {calendar, realTime, WORLD_DAY} from '../../../shared/world.ts';
import {smoothstep} from '../scene/noise.ts';
import {LAMPS} from './lanterns.ts';

type Three = typeof import('three');
/** What may be given another material, if its own won't run. */
export type Drawn = Mesh<BufferGeometry, Material>;

// ——— The light that everything shares ———

export type Shine = ReturnType<typeof createShine>;
/** The fair afternoon, for whatever is drawn before anybody has said what time it is. */
export const fairLight = () => chessLight(calendar(0, realTime(0, (FAIR.day + FAIR.hour / 24) * WORLD_DAY)), FAIR.weather);

/** Whoever builds the world makes one of these and gives it to every part. `uniforms` never change, only what they hold. */
export function createShine(THREE: Three) {
  const colour = () => ({value: new THREE.Color()}), way = () => ({value: new THREE.Vector3()}), number = () => ({value: 0});
  const uniforms = {
    skyTop: colour(), skyMiddle: colour(), skyLow: colour(), cloudLit: colour(), cloudShade: colour(), clouds: {value: new THREE.Vector4()}, cloudDrift: {value: new THREE.Vector4(0, 0, .4, .4)},
    sunColour: colour(), sunAt: way(), sunShown: number(), moonAt: way(), moonShown: number(), moonGlow: number(), sunFrom: way(), shadeWay: {value: new THREE.Vector2()}, stars: number(), starsTurn: {value: new THREE.Matrix3()},
    deep: colour(), shallow: colour(), foam: colour(), swell: number(), rain: number(), seconds: number(),
    lanterns: number(), lamps: number(), stain: number(), contact: number(), lean: {value: new THREE.Vector2()}
  };
  const colours = [['skyTop', 'top'], ['skyMiddle', 'middle'], ['skyLow', 'low'], ['cloudLit', 'lit'], ['cloudShade', 'shade'], ['sunColour', 'key'], ['deep', 'deep'], ['shallow', 'shallow'], ['foam', 'onBoard']] as const;
  const ways = [['sunAt', 'sunAt'], ['moonAt', 'moonAt'], ['sunFrom', 'sunFrom']] as const;
  const shine = {
    uniforms: uniforms satisfies Record<string, IUniform>,
    /** Whether the shadows are painted on the board, because none are cast. */
    painted: false,
    set(light: ChessLight) {
      for (const [name, from] of colours) uniforms[name].value.setRGB(...light[from]);
      for (const [name, from] of ways) uniforms[name].value.set(...light[from]);
      turnStars(light.sidereal, uniforms.starsTurn.value.elements);
      uniforms.clouds.value.set(...light.clouds); uniforms.sunShown.value = light.sun; uniforms.moonShown.value = light.moon; uniforms.moonGlow.value = light.glow; uniforms.stars.value = light.stars;
      uniforms.swell.value = light.swell; uniforms.rain.value = light.rain; uniforms.stain.value = light.stain;
      uniforms.lanterns.value = light.lanterns; uniforms.lamps.value = 1 + .7 * light.lanterns;
      // Where the light comes from is only ever told with how much it is of the whole. The sun gives way to the moon in the moment when neither is anything.
      const [x, y, z] = light.keyAt, much = light.cast / y; uniforms.shadeWay.value.set(x * much, z * much);
      uniforms.contact.value = .62; uniforms.lean.value.copy(uniforms.shadeWay.value).multiplyScalar(shine.painted ? -1 : 0);
    }
  };
  shine.set(fairLight());
  return shine;
}

/** Colour of the clear sky towards `d`, with the glow round the sun and the moon. The sea and the shine on brass take it from here too. */
export const SKY = `uniform vec3 skyTop, skyMiddle, skyLow, sunColour, sunAt, moonAt; uniform float sunShown, moonGlow;
const vec3 MOON = vec3( ${linear(0xc9d8f4).map(v => v.toFixed(4)).join(', ')} );
vec3 skyTowards( vec3 d ) {
  vec3 c = mix( skyMiddle, skyTop, pow( clamp( d.y, 0., 1. ), .5 ) );
  c = mix( c, skyLow, smoothstep( .02, -.2, d.y ) );
  c += sunColour * ( pow( max( dot( d, sunAt ), 0. ), 24. ) * .3 * sunShown );
  return c + MOON * ( pow( max( dot( d, moonAt ), 0. ), 90. ) * .16 * moonGlow );
}`;
// How thick the cloud is towards `d`, from 0 to 1. Without its texture there is none, and the sky is plain.
const CLOUD = `uniform sampler2D water; uniform vec4 clouds, cloudDrift; uniform vec3 cloudLit, cloudShade; uniform vec2 shadeWay;
#ifdef CHESS_WATER
vec2 cloudSpot( vec3 d ) { return d.xz / ( max( d.y, 0. ) + .16 ) * .085; }
float cloudThick( float here, float fine ) { return smoothstep( clouds.x - clouds.y, clouds.x + clouds.y, here * .7 + fine * .3 ) * clouds.z; }
float cloudAhead( vec3 d ) { vec2 q = cloudSpot( d ); return cloudThick( texture2D( water, q + cloudDrift.xy ).a, texture2D( water, q * 2.7 + cloudDrift.zw ).a ); }
// Its colour, and how much of it there is. It is bright on the side towards the light and dull on the other, and duller the thicker it is. It melts into
// the haze low down, all but a cover that hides the whole sky.
vec4 cloudTowards( vec3 d ) {
  vec2 q = cloudSpot( d ); float here = texture2D( water, q + cloudDrift.xy ).a, fine = texture2D( water, q * 2.7 + cloudDrift.zw ).a, beyond = texture2D( water, q + cloudDrift.xy + shadeWay * .02 ).a;
  return vec4( mix( cloudLit, cloudShade, clamp( .3 + ( here - .52 ) * 2.4 + ( beyond - here ) * 5. - ( fine - .5 ) * 1.6, 0., 1. ) ),
    max( cloudThick( here, fine ) * smoothstep( .015, .12, d.y ), clouds.w ) );
}
#endif`;

// ——— Sky ———

// Both discs are larger than life, as in a picture. The moon is lit from where the sun is.
const SUN = [.9991, .9995], MOON_WIDE = .021;
function buildSky(THREE: Three, water: Texture | null, {uniforms}: Shine) {
  const material = new THREE.ShaderMaterial({
    name: 'chess-sky', side: THREE.BackSide, depthWrite: false, defines: water ? {CHESS_WATER: ''} : {}, uniforms: {...uniforms, water: {value: water}},
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = ( projectionMatrix * modelViewMatrix * vec4( position, 1. ) ).xyww; }',
    fragmentShader: `varying vec3 way; uniform vec3 sunFrom; uniform float moonShown;
${SKY}
${CLOUD}
void main() {
  vec3 d = normalize( way ), colour = skyTowards( d );
  // The moon hides the sky behind it only at night. By day its dark side is as blue as the rest.
  float ahead = dot( d, moonAt ); vec3 aside = ( d - moonAt * ahead ) / ${MOON_WIDE}; float out2 = dot( aside, aside );
  if ( moonShown > 0. && ahead > 0. && out2 < 1.2 ) {
    float edge = 1. - smoothstep( .9, 1.05, sqrt( out2 ) ), day = smoothstep( -.05, .12, dot( aside - moonAt * sqrt( max( 0., 1. - out2 ) ), sunFrom ) );
    #ifdef CHESS_WATER
    day *= .74 + .36 * texture2D( water, aside.xy * .11 + .3 ).a;
    #endif
    colour += MOON * ( 1.5 * edge * day * moonShown );
  }
#ifdef CHESS_WATER
  vec4 cloud = cloudTowards( d ); colour = mix( colour, cloud.rgb, cloud.a );
#endif
  colour += sunColour * sunColour * smoothstep( ${SUN.join(', ')}, dot( d, sunAt ) ) * 3. * sunShown;
  gl_FragColor = vec4( colour, 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  // Each point of it only says which way it lies, so a plain box is as good as a ball. It lies as far off as anything can, and is drawn after whatever is
  // solid, so nothing is painted that would be covered.
  return Object.assign(new THREE.Mesh(new THREE.BoxGeometry(400, 400, 400), material), {name: 'sky', renderOrder: 1});
}

// The same stars as over the cottage. They are laid out once and turned all together.
const STARS = starCatalog(617, CELESTIAL_MODEL.starCount), FOCAL = 1672 / (2 * Math.tan(50 * Math.PI / 180));
function buildStars(THREE: Three, water: Texture | null, {uniforms}: Shine) {
  const geometry = new THREE.BufferGeometry(), size = new THREE.Vector2(), high = {value: 1};
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(STARS.flatMap(({rightAscension: a, declination: d}) => [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]), 3));
  geometry.setAttribute('look', new THREE.Float32BufferAttribute(STARS.flatMap(({radius, opacity}) => [radius / FOCAL, opacity]), 2));
  const material = new THREE.ShaderMaterial({
    name: 'chess-stars', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, defines: water ? {CHESS_WATER: ''} : {}, uniforms: {...uniforms, water: {value: water}, high},
    vertexShader: `attribute vec2 look; uniform mat3 starsTurn; uniform float stars, high; uniform vec3 moonAt; varying float bright;
${CLOUD}
void main() {
  vec3 d = starsTurn * position; float wide = max( 2. * look.x * projectionMatrix[ 1 ][ 1 ] * high, 1.6 );
  bright = look.y * 1.5 * stars * smoothstep( 0., ${STAR_FADE.toFixed(3)}, d.y ) * ( 1. - step( ${Math.cos(MOON_WIDE).toFixed(6)}, dot( d, moonAt ) ) );
#ifdef CHESS_WATER
  // None shines through the haze below a cloud either.
  bright *= 1. - max( cloudAhead( d ), clouds.w );
#endif
  gl_PointSize = wide; gl_Position = bright > .004 ? projectionMatrix * viewMatrix * vec4( cameraPosition + d * 280., 1. ) : vec4( 0., 0., 2., 1. );
}`,
    fragmentShader: `varying float bright;
void main() {
  gl_FragColor = vec4( vec3( .8, .85, .75 ) * bright * ( 1. - smoothstep( .5, 1., length( gl_PointCoord - .5 ) * 2. ) ), 1. );
  #include <colorspace_fragment>
}`
  });
  const points = Object.assign(new THREE.Points(geometry, material), {name: 'stars', frustumCulled: false});
  points.raycast = () => {}; points.onBeforeRender = (renderer: WebGLRenderer) => { high.value = renderer.getDrawingBufferSize(size).y / 2; };
  return points;
}

// ——— Sea ———

/** Beyond this far the rain makes no rings, and none where a pixel holds so much of the sea that one couldn't be told: they begin to fade at `fades`, and are gone at `gone`. There are `cells` to a unit each way, and in the hardest rain `share` of them have a ring at any moment. */
export const RINGS = {far: 60, fades: .03, gone: .1, cells: 1.4, share: .85};
export const detailOf = (tier: string) => tier === 'full' ? 2 : tier === 'light' ? 1 : 0;

function buildSea(THREE: Three, water: Texture | null, tier: string, {uniforms}: Shine) {
  const material = new THREE.ShaderMaterial({
    name: 'chess-sea', defines: {DETAIL: detailOf(tier), ...water ? {CHESS_WATER: ''} : {}}, uniforms: {...uniforms, water: {value: water}},
    vertexShader: 'varying vec3 world; void main() { world = ( modelMatrix * vec4( position, 1. ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( world, 1. ); }',
    fragmentShader: `varying vec3 world; uniform float seconds, swell, rain; uniform vec3 deep, shallow, foam;
${SKY}
${CLOUD}
${LAMPS}
float fromBox( vec2 p ) { vec2 q = abs( p ) - vec2( ${BOX.x.toFixed(2)}, ${BOX.z.toFixed(2)} ); return length( max( q, 0. ) ); }
vec2 chance( vec2 cell ) { return fract( sin( vec2( dot( cell, vec2( 127.1, 311.7 ) ), dot( cell, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 ); }
// Where drops have fallen: in each cell one ring after another opens and fades, never twice in the same place.
float rings( vec2 p, float shift, float wide ) {
  vec2 cell = floor( p ), its = chance( cell + shift ); float time = seconds * ( .8 + .5 * its.y ) + its.x * 9., age = fract( time ); its = chance( cell + shift + floor( time ) * 1.7 );
  float d = length( p - cell - .5 - ( its - .5 ) * .56 );
  return step( its.x, rain * ${RINGS.share} ) * ( 1. - age ) * ( 1. - smoothstep( 0., wide, abs( d - age * .22 ) ) );
}
void main() {
  vec2 p = world.xz; vec3 ray = world - cameraPosition; float far = length( ray ), shoal = .5, height = .5; ray /= far;
  vec3 up = vec3( 0., 1., 0. );
#ifdef CHESS_WATER
  vec2 drift = seconds * vec2( .0065, .004 );
  vec4 wave = texture2D( water, p * .047 + drift );
  // The wind changes how high the waves stand, never how fast they go, or they would jump.
  vec2 slope = ( wave.rg - .5 ) * .8; height = wave.b;
  // The same patches at two sizes, bent by the swell so that their edges wander.
  shoal = texture2D( water, p * .016 + drift * .25 + slope * .12 ).a * .6 + texture2D( water, p * .043 - drift * .4 + slope * .2 ).a * .4;
#if DETAIL > 0
  vec4 ripple = texture2D( water, p * .15 - drift * 2.1 + .37 ); slope += ( ripple.rg - .5 ) * .9; height = mix( height, ripple.b, .45 );
#endif
#if DETAIL > 1
  slope += ( texture2D( water, p.yx * .43 + drift * 4. ).rg - .5 ) * .8 + ( texture2D( water, p * 1.27 - drift * 9. ).rg - .5 ) * .6;
#endif
  slope *= swell * 1.1 / ( 1. + far * .03 ); height = .5 + ( height - .5 ) * mix( 1., swell, .5 );
  up = normalize( vec3( - slope.x, 1., - slope.y ) );
#endif
  vec3 colour = mix( deep, shallow, smoothstep( .33, .68, shoal + ( height - .5 ) * .7 ) );
  colour *= .68 + .65 * height;
  // The box darkens the water beside it, most on the side away from the light, and the sea breaks along it in a thin line.
  float beside = fromBox( p ), shaded = fromBox( p + shadeWay * 1.1 );
  colour *= mix( .5, 1., smoothstep( 0., .9, shaded ) ) * mix( .72, 1., smoothstep( 0., 1.5, beside ) );
  vec3 mirrored = reflect( ray, up ); mirrored.y = abs( mirrored.y ) + .015; mirrored = normalize( mirrored );
  float fresnel = clamp( .025 + .975 * pow( 1. - max( dot( - ray, up ), 0. ), 5. ), 0., 1. );
  vec3 above = skyTowards( mirrored );
#if defined( CHESS_WATER ) && DETAIL > 1
  vec4 cloud = cloudTowards( mirrored ); above = mix( above, cloud.rgb, cloud.a );
#endif
  colour = mix( colour, above, fresnel );
  // The sun glitters on what lies ahead. Straight down one looks into the water, or the noon would burn a white hole in it.
  float glancing = 1. - max( dot( - ray, up ), 0. );
  colour += sunColour * pow( max( dot( mirrored, sunAt ), 0. ), 110. ) * .75 * mix( .12, 1., smoothstep( 0., .5, glancing ) ) * sunShown * sunShown + MOON * pow( max( dot( mirrored, moonAt ), 0. ), 60. ) * .14 * moonGlow;
  if ( lanterns > 0. && beside < 14. ) colour += lampsOnWater( world, mirrored, fresnel, height, shallow ) * mix( .35, 1., smoothstep( 0., .5, beside ) );
  if ( rain > .02 && far < ${RINGS.far.toFixed(1)} ) {
    // The two layers lie askew. Where a ring is too fine to be seen as one, there is none, or their cells would show as a weave.
    float fine = length( fwidth( p ) ), drops = rings( p * ${RINGS.cells}, 0., max( .03, fine * ${RINGS.cells} ) );
#if DETAIL > 0
    drops += rings( mat2( .8, .6, -.6, .8 ) * p * 2.1 + .37, 41., max( .03, fine * 2.1 ) );
#endif
    colour += ( foam * .16 + skyMiddle * .16 ) * drops * ( 1. - smoothstep( ${RINGS.fades}, ${RINGS.gone}, fine ) );
  }
#ifdef CHESS_WATER
  float lap = .22 * height + .03 * sin( seconds * .9 + ( p.x + p.y ) * 1.7 );
  colour = mix( colour, vec3( .62, .85, .8 ) * foam, .55 * ( 1. - smoothstep( .01, .05, abs( beside - lap ) ) ) * smoothstep( .42, .62, height ) );
#endif
  colour = mix( colour, skyTowards( normalize( vec3( ray.x, .01, ray.z ) ) ), smoothstep( 40., 210., far ) );
  gl_FragColor = vec4( colour, 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  return Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(520, 520).rotateX(-Math.PI / 2).translate(0, BOX.sea, 0), material), {name: 'sea'});
}

/** The sky, its stars and the sea. They wear the same painted `water`, and are flat and plain without it. */
export function buildWeather(THREE: Three, {water, tier, shine}: {water: DataTexture | null; tier: string; shine: Shine}) {
  const sky = buildSky(THREE, water, shine), stars = buildStars(THREE, water, shine), sea = buildSea(THREE, water, tier, shine), {material} = sea, {clouds, cloudDrift} = shine.uniforms;
  /** How thick the cloud is painted at a point of the atlas, from the same numbers that the graphics card was given. */
  const thickAt = ({image: {data, width}}: DataTexture, u: number, v: number) => data[((Math.floor(v * width) % width + width) % width * width + (Math.floor(u * width) % width + width) % width) * 4 + 3] / 255;
  return {
    sky: sky as Drawn, stars, sea: sea as Drawn,
    /** `blown` is how far the wind has carried the clouds, as shared/wind.ts sums it. It grows without end, so only what is left over from whole turns is kept. */
    drift(blown: number) { const along = blown * .0014, more = along * 2.7 + .4; cloudDrift.value.set(along % 1, along % 1, more % 1, more % 1); },
    /** How little cloud there is that way, from 0 to 1, as `cloudAhead` has it. */
    clearTowards([x, y, z]: readonly [number, number, number]) {
      const {x: edge, y: soft, z: solid, w: least} = clouds.value, {x: a, y: b, z: c, w: d} = cloudDrift.value, k = .085 / (Math.max(y, 0) + .16), u = x * k, v = z * k; if (!water) return 1 - least;
      return 1 - Math.max(smoothstep(edge - soft, edge + soft, thickAt(water, u + a, v + b) * .7 + thickAt(water, u * 2.7 + c, v * 2.7 + d) * .3) * solid, least);
    },
    resize(next: string) { if (material.defines.DETAIL !== detailOf(next)) { material.defines.DETAIL = detailOf(next); material.needsUpdate = true; } }
  };
}
