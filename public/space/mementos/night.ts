// The least light an object is seen by, measured in the yard. On the darkest night, with rain and no moon, the sky gives a thing about a
// third of what is needed to make it out. It catches that much and no more, less than a lamp would give, since the sparks round it light the
// ground and not the thing.
import type * as THREE from 'three';

/** Light falling on a surface that faces up, and on one that faces down, as a linear brightness: the sky's own by day is 1 or so. */
export const LEAST = {above: .4, below: .1};
/** The same for a surface facing so far up, from 0 (down) to 1 (up). */
export const leastLight = (up: number) => LEAST.below + (LEAST.above - LEAST.below) * up;
/** `LEAST` for a material whose light multiplies its colour as it is, as the cabin's does: Lambert's divides it by pi. */
export const leastSum = {above: LEAST.above / Math.PI, below: LEAST.below / Math.PI};

const AT = '#include <opaque_fragment>';
/** Gives a Lambert material that least light. Where the scene gives as much, which it does all day, nothing is changed; below that
 * the colour is raised to it, so it comes in as the dark does and keeps the hue of the light there is. */
export function catchLight<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = shader => {
    if (!shader.fragmentShader.includes(AT)) return;   // this runs while a frame is drawn: better a dark thing than no view
    shader.fragmentShader = shader.fragmentShader.replace(AT, `{
  float up = .5 + .5 * inverseTransformDirection( normal, viewMatrix ).y;
  float least = mix( ${LEAST.below.toFixed(3)}, ${LEAST.above.toFixed(3)}, up ) * RECIPROCAL_PI * luminance( diffuseColor.rgb );
  outgoingLight *= max( 1., least / max( luminance( outgoingLight ), 1e-4 ) );
}
${AT}`);
  };
  material.customProgramCacheKey = () => 'memento-least-light';
  return material;
}
