import type {LifeContext, LifeInput, LifeFrame, Presenter} from './types.ts';
// The yard's living things behind one entry. Each presenter is create<Name>(THREE, ctx) → {update(frame) → active, dispose(options)},
// and may offer aim(camera) to turn what faces or follows the camera toward another without advancing anything. One that throws,
// while being built, updating or aiming, is given up (disposed with no options) and never run again, and the rest
// carry on. Disposing the life disposes each with {final: true}: the scene is going too.
// three.js is handed in, so this runs in Node.
import {createCottage} from './cottage.ts';
import {createWind} from './wind.ts';
import {createSmoke} from './smoke.ts';
import {createRain} from './rain.ts';
import {createTraces} from './traces.ts';
import {createRipples} from './ripples.ts';
import {createBird} from './bird.ts';
import {createNest} from './nest.ts';
import {createFarBirds} from './far-birds.ts';
import {createPathLights} from './path-lights.ts';

// Ordered; later tasks add the presenters here one at a time.
export const PRESENTERS = {wind: createWind, cottage: createCottage, pathLights: createPathLights, smoke: createSmoke, rain: createRain, traces: createTraces, ripples: createRipples,
  bird: createBird, nest: createNest, farBirds: createFarBirds};

export function createLife(THREE: typeof import('three'), ctx: LifeContext, makers: Record<string, (engine: typeof THREE, context: LifeContext) => Presenter> = PRESENTERS) {
  const live = new Map<string, Presenter>(), status: Record<string, 'idle' | 'failed' | 'active'> = {};
  const fail = (name: string, error: unknown) => {
    status[name] = 'failed';
    const presenter = live.get(name); live.delete(name);
    try { presenter?.dispose(); } catch {}
    console.warn(`The yard's ${name} could not be kept; carrying on without it.`, error);
  };
  for (const [name, make] of Object.entries(makers)) {
    try { live.set(name, make(THREE, ctx)); status[name] = 'idle'; }
    catch (error) { fail(name, error); }
  }
  let disposed = false;
  return {
    status,
    update(frame: LifeFrame) {
      if (disposed) return;
      for (const [name, presenter] of [...live]) {
        try { status[name] = presenter.update(frame) ? 'active' : 'idle'; }
        catch (error) { fail(name, error); }
      }
    },
    // Re-aims what faces or follows the camera at `camera` (another eye drawing the yard this frame); nothing moves on.
    aim(camera: import('three').Camera) {
      if (disposed) return;
      for (const [name, presenter] of [...live]) {
        if (typeof presenter.aim !== 'function') continue;
        try { presenter.aim(camera); }
        catch (error) { fail(name, error); }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const presenter of live.values()) { try { presenter.dispose({final: true}); } catch {} }
      live.clear();
    },
  };
}

// What a presenter is given each frame. Absent parts of the world are the presenters' to tolerate; nothing is read here.
// rainAt, a three Vector3 or null, is where the rain falls round instead of the camera.
export function lifeFrame({snapshot, now, study = null, motion, motionSeconds, realSeconds, camera, conditions, fixture = null, rainAt = null}: LifeInput) {
  return {
    snapshot, now, epoch: snapshot.world.epoch, calendar: conditions.calendar, weather: conditions.weather,
    study, motion, motionSeconds, realSeconds, camera, fixture, rainAt,
  };
}
