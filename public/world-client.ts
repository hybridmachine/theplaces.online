import {isRecord, safeInteger} from '../shared/guards.ts';
import {validSurfaceState} from '../shared/surface-weather.ts';
import type {WorldState, WorldSnapshot, VisibleEvent} from '../shared/world-state.ts';

import {validCottageState} from '../shared/cottage.ts';
import {validBirdState,birdBoundary} from '../shared/bird.ts';
import {validHistory,sameIdentity} from '../shared/field-notes.ts';
import {validCoincidenceState,coincidenceBoundary,COINCIDENCE_DECISION_MS} from '../shared/coincidences.ts';

/** Older worlds may predate one or more of the independent simulations. */
export interface ClientSnapshot extends Pick<WorldSnapshot,'serverTime'|'validUntil'> {
  world: Pick<WorldState,'revision'|'epoch'> &
    Partial<Pick<WorldState,'id'|'environment'|'bird'|'cottage'|'coincidences'|'action'>> & {nest?: Partial<WorldState['nest']>};
  nextCommitAt?: number | null;
  events?: Pick<VisibleEvent, 'seq'|'type'|'text'|'at'>[];
  notes?: WorldSnapshot['notes'];
}
export interface ClientOptions {
  clock?: () => number;
  request?: () => Promise<unknown>;
  onSnapshot?: (snapshot: ClientSnapshot) => void;
}

async function fetchSnapshot(): Promise<unknown> {
  const response = await fetch('/api/world', {
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('World is unavailable');
  return response.json();
}

function expectedBoundary({world}: ClientSnapshot) {
  return Math.min(world.action?.end ?? Infinity, world.bird ? birdBoundary(world.bird) : Infinity,
    world.cottage?.pending?.end ?? Infinity, world.cottage?.nextDecisionAt ?? Infinity,
    world.coincidences ? coincidenceBoundary(world.coincidences) : Infinity);
}
const boundary = (data: ClientSnapshot) => Math.min(data.nextCommitAt ?? Infinity, expectedBoundary(data));

function validData(data: unknown): data is ClientSnapshot {
  if(!isRecord(data) || !isRecord(data.world))return false;
  const {world, serverTime, validUntil, nextCommitAt, events, notes} = data;
  const {id, revision, epoch, action, nest, version, bird, coincidences, cottage, environment} = world;
  if(typeof serverTime!=='number'||!Number.isFinite(serverTime)||typeof validUntil!=='number'||
    !Number.isFinite(validUntil)||validUntil<serverTime||!safeInteger(revision)||revision<0||
    !safeInteger(epoch)||(id!==undefined && typeof id!=='string'))return false;
  if(version!==undefined&&(!safeInteger(version)||version<1||version>5))return false;
  if(action!=null&&(!isRecord(action)||typeof action.id!=='string'||!safeInteger(action.start)||!safeInteger(action.end)))return false;
  if(nest!==undefined&&(!isRecord(nest)||(nest.id!==undefined&&typeof nest.id!=='string')||
    (nest.materials!==undefined&&!safeInteger(nest.materials))||
    (nest.stage!==undefined&&nest.stage!=='built'&&nest.stage!=='building')))return false;
  if(environment!==undefined&&!validSurfaceState(environment))return false;
  if(((version??0)>=5||coincidences!==undefined)&&(!validCoincidenceState(coincidences)||
    coincidences.introducedAt>serverTime||coincidences.nextDecisionAt-COINCIDENCE_DECISION_MS>serverTime))return false;
  if(notes!==undefined&&(!validHistory(notes)||notes.worldId!==id||notes.epoch!==epoch))return false;
  if(cottage!==undefined&&!validCottageState(cottage))return false;
  if((version??0)>=4||bird!==undefined){
    if(!validBirdState(bird))return false;
    if(bird.mode==='routine'&&(action||nest?.stage!=='built'))return false;
  }
  if(events!==undefined&&(!Array.isArray(events)||!events.every((event: unknown)=>isRecord(event)&&
    safeInteger(event.seq)&&safeInteger(event.at)&&typeof event.type==='string'&&typeof event.text==='string')))return false;
  return !Object.hasOwn(data,'nextCommitAt')||nextCommitAt===null||
    (typeof nextCommitAt==='number'&&Number.isFinite(nextCommitAt)&&nextCommitAt>serverTime);
}
function validSnapshot(data: unknown): data is ClientSnapshot {
  if(!validData(data))return false;
  const expected = expectedBoundary(data);
  if(data.nextCommitAt===null)return expected===Infinity;
  return (data.nextCommitAt===undefined||data.nextCommitAt<=expected)&&boundary(data)>data.serverTime;
}

// One ordering and timing policy for both HTTP refreshes and streamed snapshots.
/** Track the last committed snapshot and derive a monotonic rendering clock. */
export class WorldClient {
  readonly clock: () => number;
  request: () => Promise<unknown>;
  onSnapshot: (snapshot: ClientSnapshot) => void;
  snapshot: ClientSnapshot | null;
  anchorPerformance: number;
  lastRendered: number;
  refreshing: Promise<boolean> | null;
  lastRefreshAttempt: number;

  constructor({ clock = () => performance.now(), request = fetchSnapshot, onSnapshot = () => {} }: ClientOptions = {}) {
    this.clock = clock;
    this.request = request;
    this.onSnapshot = onSnapshot;
    this.snapshot = null;
    this.anchorPerformance = 0;
    this.lastRendered = -Infinity;
    this.refreshing = null;
    this.lastRefreshAttempt = -Infinity;
  }

  /** Reject invalid, stale or out-of-order data before notifying the view. */
  accept(data: unknown): boolean {
    if(!validSnapshot(data))return false;
    const current = this.snapshot;
    const replaced=current?.notes&&data.notes&&!sameIdentity(current.notes,data.notes);
    if (current && (data.serverTime <= current.serverTime || !replaced&&data.world.revision < current.world.revision)) return false;
    if(replaced){this.snapshot=null;this.lastRendered=-Infinity;}
    // Preserve the last rendered instant when a newer response has more latency.
    if (current) this.now();
    if(Math.min(data.validUntil,boundary(data)-1)<this.lastRendered)return false;
    this.snapshot = data;
    this.anchorPerformance = this.clock();
    this.onSnapshot(data);
    return true;
  }

  estimatedNow() {
    return this.snapshot ? this.snapshot.serverTime + this.clock() - this.anchorPerformance : 0;
  }

  /** Return server milliseconds, capped just before the next uncommitted transition. */
  now() {
    if (!this.snapshot) return 0;
    // Hold just before any discrete boundary until a committed snapshot
    // contains its effects, including newly accepted cottage tasks.
    const actionLimit = boundary(this.snapshot)-1;
    this.lastRendered = Math.min(
      Math.max(this.lastRendered, this.estimatedNow()),
      this.snapshot.validUntil,
      actionLimit,
    );
    return this.lastRendered;
  }

  isExpired() {
    return !this.snapshot || this.estimatedNow() >= this.snapshot.validUntil;
  }

  needsRefresh() {
    return !this.snapshot || this.isExpired() || this.estimatedNow() >= boundary(this.snapshot);
  }

  /** Share one in-flight request across concurrent attempts to refresh. */
  refresh() {
    if (this.refreshing) return this.refreshing;
    this.lastRefreshAttempt = this.clock();
    this.refreshing = Promise.resolve()
      .then(() => this.request())
      .then(data => this.accept(data))
      .finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  recover(disconnected = false) {
    // Expiration matters even if EventSource still reports an open connection.
    // Coalesce requests and throttle retries when a stalled connection fails.
    if ((disconnected || this.needsRefresh()) && this.clock() - this.lastRefreshAttempt >= 5_000) return this.refresh();
    return Promise.resolve(false);
  }
}

export const STREAM_RETRY_MIN = 5_000, STREAM_RETRY_MAX = 60_000;
/**
 * Reopen a permanently closed event stream with jittered backoff. A delivered
 * message resets the delay. Transient disconnects use browser reconnection.
 */
export function keepStream(
  open: () => Pick<EventSource,'close'|'readyState'> & Partial<Pick<EventSource,'onmessage'|'onerror'>>,
  {onMessage, onError, schedule = (fn, delay) => window.setTimeout(fn, delay), cancel = id => window.clearTimeout(id), random = Math.random}: {
    onMessage?: (event: MessageEvent) => void;
    onError?: () => void;
    schedule?: (fn: () => void, delay: number) => number;
    cancel?: (id: number) => void;
    random?: () => number;
  } = {}) {
  let delay = STREAM_RETRY_MIN, timer: number | null = null, waiting = false, stopped = false, source: ReturnType<typeof open>;
  const connect = () => {
    waiting = false;
    if (stopped) return;
    const current = source = open();
    current.onmessage = event => { delay = STREAM_RETRY_MIN; onMessage?.(event); };
    current.onerror = () => {
      onError?.();
      if (stopped || waiting || current !== source || current.readyState !== 2) return;
      waiting = true;
      timer = schedule(connect, delay * (.75 + random() * .5));
      delay = Math.min(delay * 2, STREAM_RETRY_MAX);
    };
  };
  connect();
  return { stop() { stopped = true; if (waiting && timer !== null) cancel(timer); source.close(); } };
}
