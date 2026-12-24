import type {LifeContext} from './types.ts';
import {pathLightLevel} from '../../../shared/path-lights.ts';

// The path lights by the cottage door: lit from dusk to early dawn and dark by day, from the sun's height alone
// (shared/path-lights.js), so a light study shows them as that hour would. No world state; three.js is handed in and unused.
export function createPathLights(THREE: typeof import('three'), {yard}: Pick<LifeContext, 'yard'>) {
  return {
    update(frame: {calendar?: {hour?: number; elevation?: number}}) {
      const {hour, elevation} = frame.calendar ?? {};
      const level = hour == null || elevation == null ? 0 : pathLightLevel({hour, elevation});
      yard.setPathLights(level);
      return level > 0;
    },
    dispose() { yard.setPathLights(0); },
  };
}
