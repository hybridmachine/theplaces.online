import type {createBirdState} from './bird.ts';
import type {createCoincidenceState} from './coincidences.ts';
import type {createCottageState} from './cottage.ts';
import type {createSurfaceState} from './surface-weather.ts';

/** A scheduled nest delivery. Both endpoints are server timestamps in milliseconds. */
export interface Delivery {
  id: string;
  start: number;
  end: number;
}

/** Stored state after the database has been migrated to the current schema. */
export interface WorldState {
  id: string;
  version: 5;
  epoch: number;
  updatedAt: number;
  revision: number;
  environment: ReturnType<typeof createSurfaceState>;
  cottage: ReturnType<typeof createCottageState>;
  bird: ReturnType<typeof createBirdState>;
  coincidences: ReturnType<typeof createCoincidenceState>;
  nest: {id: string; materials: number; stage: 'building' | 'built'};
  action: Delivery | null;
}

/** Latest visible rows, newest first. The payload stays encoded until a reader needs it. */
export type VisibleEvent = {
  seq: number;
  id: string;
  at: number;
  type: string;
  text: string;
  payload: string | null;
  noteVisible: 1;
};

/** Current server state sent to visitors, including the event history cursor. */
export interface WorldSnapshot {
  serverTime: number;
  validUntil: number;
  nextCommitAt: number;
  world: WorldState;
  scenes: typeof import('./world.ts').SCENES;
  calendar: ReturnType<typeof import('./world.ts').calendar>;
  weather: ReturnType<typeof import('./world.ts').weather>;
  events: VisibleEvent[];
  notes: import('./field-notes.ts').NoteHistory;
}
