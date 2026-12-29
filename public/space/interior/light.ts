import {DIALS} from '../../../shared/interior-light.ts';

// The cabin's painted-in light: no light source, only each surface's colour times the frame's dials summed by the weights its
// vertices carry. Every vertex has a `light` attribute (day, lamp, fire, room index) and a `spill` one (the spill's weight and the
// neighbouring room it comes from; shared/interior-light.js's weigh), and the vertex shader forms vLight = day × light.x + fill +
// warm × (lamps[room] × light.y + lamps[spillRoom] × spill.x) + fireWarm × fire × light.z, as lightSum does in JS; a room index of
// −1 takes no lamp. The spill reads the same `lamps` array, so a frame costs the same whatever is lit. The fragment multiplies the basic material's diffuse colour (its map times its vertex
// tint, plus the material's own pale `base` if it has one: plaster's ground under its brushwork, as the flat light's emissive was)
// by vLight, before three's tone mapping and colour space, so the painterly pass sees what it always has. Every material shares
// one set of uniforms, so a frame's light is set once whatever the number of rooms or surfaces. Colours are linear.

// Spliced into three 0.170's MeshBasicMaterial: declarations after <common>, the sum after <color_vertex> in main (so its result
// sits beside vColor), and the product after <color_fragment>, where diffuseColor already holds the map and the vertex tint.
const vertexDeclarations = (rooms: number) => `
uniform vec3 day;
uniform vec3 fill;
uniform vec3 warm;
uniform vec3 fireWarm;
uniform float lamps[${rooms}];
uniform float fire;
attribute vec4 light;
attribute vec2 spill;
varying vec3 vLight;`;
// shared/interior-light.js's lightSum in GLSL; a test pins this text to it.
const vertexSum = (rooms: number) => `
	float roomLamp = 0.0;
	if ( light.w > -0.5 ) roomLamp = lamps[ int( clamp( light.w, 0.0, ${rooms - 1}.0 ) + 0.5 ) ];
	float spillLamp = 0.0;
	if ( spill.y > -0.5 ) spillLamp = lamps[ int( clamp( spill.y, 0.0, ${rooms - 1}.0 ) + 0.5 ) ];
	vLight = day * light.x + fill + warm * ( roomLamp * light.y + spillLamp * spill.x ) + fireWarm * ( fire * light.z );`;

// Shared blown-glass material presets (used by buildInterior and buildFurniture's standalone fallback so they never drift).
export const CLEAR_GLASS = Object.freeze({
  real: Object.freeze({transparent: true, opacity: .16, depthWrite: false, sheen: .78, gloss: 72, fresnelAlpha: .56}),
  legacy: Object.freeze({transparent: true, opacity: .16, depthWrite: false, sheen: .60, gloss: 56, fresnelAlpha: .48}),
  lambert: Object.freeze({vertexColors: true, transparent: true, opacity: .24, depthWrite: false}),
});
// How the cabin's own brass, copper and iron take the light, with its realistic textures.
export const METAL = Object.freeze({sheen: .28, gloss: 24, metallic: .65});

export function createInteriorLight(THREE: typeof import('three'), {rooms}: {rooms: number}) {
  const n = Math.max(1, rooms | 0), made = new Set<{dispose(): void}>();
  const uniforms = {day: {value: new THREE.Vector3()}, fill: {value: new THREE.Vector3()}, lamps: {value: new Float32Array(n)}, fire: {value: 0},
    warm: {value: new THREE.Vector3(...DIALS.warm)}, fireWarm: {value: new THREE.Vector3(...DIALS.fireWarm)}};
  const glsl = (v: readonly number[]) => v.map(x => Number(x).toFixed(4)).join(', ');
  // Raises a vertex's light to its least, in its own hue, where the weights and dials give it less; times exactly 1 anywhere else.
  const lift = ({above, below}: Least) => `
	vLight *= max( 1.0, mix( ${below.toFixed(4)}, ${above.toFixed(4)}, 0.5 + 0.5 * normalize( mat3( modelMatrix ) * normal ).y ) / max( dot( vLight, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ) );`;
  const patch = ({base, sheen, gloss, metallic, fresnelAlpha, least}: {base: number[] | null; sheen: number; gloss: number; metallic: number; fresnelAlpha: number; least: Least | null}) => (shader: LightShader) => {
    Object.assign(shader.uniforms, uniforms);
    const sheenVertDecl = sheen > 0 ? '\nvarying vec3 vSheenNormal;\nvarying vec3 vSheenView;' : '';
    const sheenFragDecl = sheen > 0 ? '\nvarying vec3 vSheenNormal;\nvarying vec3 vSheenView;' : '';
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${vertexDeclarations(n)}${sheenVertDecl}`)
      .replace('#include <color_vertex>', `#include <color_vertex>${vertexSum(n)}${least ? lift(least) : ''}`);
    if (sheen > 0) {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
	vSheenNormal = normalize( mat3( modelMatrix ) * normal );
	vSheenView = cameraPosition - ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
    }
    const litLine = base
      ? `diffuseColor.rgb = ( diffuseColor.rgb + vec3( ${glsl(base)} ) ) * vLight;`
      : 'diffuseColor.rgb *= vLight;';
    const alphaLine = fresnelAlpha > 0
      ? `\n\tdiffuseColor.a = clamp( diffuseColor.a + sheenFres * ${Number(fresnelAlpha).toFixed(4)} + sheenSpec * 0.45, 0.0, 0.92 );`
      : '';
    const sheenFrag = sheen > 0 ? `
	vec3 sheenN = normalize( vSheenNormal );
	if ( !gl_FrontFacing ) sheenN = -sheenN;
	vec3 sheenV = normalize( vSheenView );
	float sheenNdotV = max( dot( sheenN, sheenV ), 0.0 );
	float sheenFres = pow( 1.0 - sheenNdotV, 3.5 );
	vec3 sheenH = normalize( sheenV + vec3( 0.1796, 0.9179, 0.3532 ) );
	float sheenSpec = pow( max( dot( sheenN, sheenH ), 0.0 ), ${Number(gloss).toFixed(1)} );
	vec3 sheenTint = mix( vec3( 1.0 ), diffuseColor.rgb, ${Number(metallic).toFixed(4)} );
	vec3 sheenAdd = vLight * sheenTint * ( ${Number(sheen).toFixed(4)} * ( sheenSpec * 0.72 + sheenFres * 0.34 ) );
	${base ? `diffuseColor.rgb = ( diffuseColor.rgb + vec3( ${glsl(base)} ) ) * vLight + sheenAdd;` : 'diffuseColor.rgb = diffuseColor.rgb * vLight + sheenAdd;'}${alphaLine}`
      : `\n\t${litLine}`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLight;${sheenFragDecl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${sheenFrag}`);
  };
  return {uniforms,
    // A basic material with vertex colours, lit by the weights; `base` (linear [r, g, b], optional) is added to its map and tint before
    // the light; `sheen` (0–1), `gloss` (specular exponent), `metallic` (0–1 tint pull), and `fresnelAlpha` (0–1 grazing-angle alpha boost
    // for blown glass) add lightweight view-dependent highlights modulated by vLight; `least` is the least light it is seen by, for a
    // surface facing up and one facing down; the other `options` pass through.
    material({base = null, sheen = 0, gloss = 24, metallic = 0, fresnelAlpha = 0, least = null, ...options}: import('three').MeshBasicMaterialParameters & {base?: number[] | null; sheen?: number; gloss?: number; metallic?: number; fresnelAlpha?: number; least?: Least | null} = {}) {
      const m = new THREE.MeshBasicMaterial({...options, vertexColors: true});
      const finish = sheen > 0
        ? `-sheen-${Number(sheen).toFixed(3)}-${Number(gloss).toFixed(1)}-${Number(metallic).toFixed(2)}${fresnelAlpha > 0 ? `-fa-${Number(fresnelAlpha).toFixed(3)}` : ''}`
        : '';
      const key = `interior-light-${n}${base ? `-base-${glsl(base)}` : ''}${finish}${least ? `-least-${glsl([least.above, least.below])}` : ''}`;
      const lit = Object.assign(m, {onBeforeCompile: patch({base, sheen, gloss, metallic, fresnelAlpha, least})}); m.customProgramCacheKey = () => key;
      made.add(lit); return lit;
    },
    // A frame's dials (shared/interior-light.js's interiorDials) into the shared uniforms; a room the dials do not name is dark.
    set({day, fill, lamps, fire}: Pick<import('../../../shared/interior-light.ts').LightDials, 'day' | 'fill' | 'lamps' | 'fire'>) {
      uniforms.day.value.fromArray(day); uniforms.fill.value.fromArray(fill);
      for (let i = 0; i < n; i++) uniforms.lamps.value[i] = lamps[i] ?? 0;
      uniforms.fire.value = fire;
    },
    dispose() { for (const m of made) m.dispose(); made.clear(); }};
}


export interface Least {above: number; below: number}
export type LightShader = Pick<import('three').WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader' | 'fragmentShader'>;

/** Interior shaders don't depend on a renderer and can be inspected before compilation. */
export function isLitMaterial(m: import('three').Material): m is import('three').Material & {onBeforeCompile(shader: LightShader): void} {
  return m.customProgramCacheKey().startsWith('interior-light-');
}
