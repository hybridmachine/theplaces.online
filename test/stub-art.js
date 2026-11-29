import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SPACE_ART} from '../shared/lakeside-space-art.js';

// Textures without images: enough to build and inspect yard and interior geometry in Node without running test suites.
export function stubArt() {
  const t = () => new THREE.Texture();
  return {
    surfaces: Object.fromEntries(Object.keys(SPACE_ART.surfaces).map(k => [k, t()])),
    panels: {door: t(), window: t(), windowLit: t()},
    cards: t(),
    dispose() {},
  };
}
