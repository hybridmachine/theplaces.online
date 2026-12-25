import type {LifeContext, LifeSample, LifeFrame} from './types.ts';
import {cottageFixture, sampleCottage} from '../../../shared/cottage.ts';

// The cottage in the yard: its two front windows lit by their rooms, the main room's casement swung open, and a warm light laid
// on the yard outside each window after dark, all from the shared cottage as the 2D painting samples it. A study shows its
// fixture; under reduced motion the casement snaps to where it settles. three.js is handed in, so this runs in Node.

const LAMP = 0xffb561, REACH = 5, DECAY = 2, BRIGHTNESS = 2.2;
import {toThree} from '../geometry.ts';

// {main, second, open}, each 0–1, or null when the world has no cottage this can read.
export function cottagePose(frame: LifeSample) {
  return frame.fixture?.cottagePose ?? (frame.study ? cottageFixture(frame.study)
    : frame.snapshot.world.cottage ? sampleCottage(frame.snapshot.world.cottage, frame.now, {reducedMotion: !frame.motion}) : null);
}

export function createCottage(THREE: typeof import('three'), ctx: LifeContext) {
  const {scene, yard, layout} = ctx, rooms = (['main', 'second'] as const);
  // Always in the scene, so lighting a room never changes the yard's shaders.
  const lights = Object.fromEntries(rooms.map(room => {
    const light = new THREE.PointLight(LAMP, 0, REACH, DECAY);
    light.name = `cottage-${room}`; light.position.set(...toThree(layout.cottage.lights[room]));
    scene.add(light);
    return [room, light];
  }));
  const dark = () => { yard.setCottage({main: 0, second: 0, open: 0}); for (const light of Object.values(lights)) light.intensity = 0; };
  return {
    update(frame: LifeFrame) {
      const pose = cottagePose(frame);
      if (!pose) { dark(); return false; }
      yard.setCottage(pose);
      const night = 1 - frame.calendar.light;
      for (const room of rooms) lights[room].intensity = pose[room] * night * BRIGHTNESS;
      return true;
    },
    // Given up (final unset), the lights stay in the scene, dark, so the yard's shaders are not rebuilt for a changed count of
    // lights; they leave it only when the whole life is let go with the scene.
    dispose({final = false} = {}) {
      dark();
      if (final) for (const light of Object.values(lights)) { scene.remove(light); light.dispose(); }
    },
  };
}
