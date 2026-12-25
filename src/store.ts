import {isRecord} from '../shared/guards.ts';
import type {VisibleEvent, WorldSnapshot, WorldState} from '../shared/world-state.ts';
import { DatabaseSync } from 'node:sqlite';
import { ACTION_DURATION, SCENES, calendar, nextForage, weather } from '../shared/world.ts';
import { advanceSurface, createSurfaceState, surfaceTime, validSurfaceState, MAX_SURFACE_TICKS, SURFACE_TICK_MS } from '../shared/surface-weather.ts';
import {createCottageState, validCottageState, cottageBoundary, decideCottage, completeCottage} from '../shared/cottage.ts';
import {createBirdState,validBirdState,birdBoundary,decideBird,completeBird} from '../shared/bird.ts';
import {initializeNotes,notesHistory,summarizeNotes} from './notes-store.ts';
import {createCoincidenceState,validCoincidenceState,coincidenceBoundary,decideCoincidence,completeCoincidence} from '../shared/coincidences.ts';

/** Maximum number of discrete transitions in one catch-up transaction. */
export const MAX_WORLD_BOUNDARIES=120_000;
/** Earliest pending transition in server milliseconds across all simulated systems. */
export const nextCommitAt=(state: WorldState)=>Math.min(state.action?.end??Infinity,birdBoundary(state.bird),cottageBoundary(state.cottage),coincidenceBoundary(state.coincidences));

/** Owns the SQLite connection and commits changes for one shared world. */
export class WorldStore {
  readonly db: DatabaseSync;
  readonly notesId: string;

  /** Open or migrate the world. Pass a fixed server time to seed a reproducible world. */
  constructor(path: string, now = Date.now()) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS world (id TEXT PRIMARY KEY, state TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, at INTEGER NOT NULL, type TEXT NOT NULL, text TEXT NOT NULL);`);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (!this.db.prepare('SELECT id FROM world WHERE id=?').get('stillwater')) {
        const start = now + 12_000;
        const state: WorldState = { id: 'stillwater', version: 5, epoch: now, updatedAt: now, environment: createSurfaceState(now), cottage:createCottageState(now,now), bird:createBirdState(now), coincidences:createCoincidenceState(now,now), nest: { id: 'oak-nest-01', materials: 3, stage: 'building' }, action: { id: 'delivery-4', start, end: start + ACTION_DURATION }, revision: 1 };
        this.db.prepare('INSERT INTO world VALUES (?,?)').run('stillwater', JSON.stringify(state));
        this.db.prepare('INSERT INTO events(id,at,type,text) VALUES (?,?,?,?)').run('world-opened', now, 'world.opened', 'Our first view of Stillwater. A small nest is already taking shape in the old oak.');
      }
      const current: unknown = JSON.parse(this.readState());
      // Every historical schema carries the same clock, revision and nest.
      // The optional systems are validated after their migrations run.
      if (!isRecord(current) || typeof current.epoch !== 'number' || typeof current.updatedAt !== 'number' ||
          typeof current.revision !== 'number' || !isRecord(current.nest)) {
        throw new Error('Unsupported world version or environment');
      }
      if (current.version === 1) {
        current.version = 2;
        current.environment = createSurfaceState(Math.max(now, current.updatedAt));
        current.revision++;
      }
      if (current.version === 2) {
        current.version=3;current.cottage=createCottageState(current.epoch,Math.max(now,current.updatedAt));current.revision++;
      }
      if(current.version===3){
        current.version=4;current.bird=createBirdState(Math.max(now,current.updatedAt),current.nest.stage!=='built');current.revision++;
      }
      if(current.version===4){
        current.version=5;current.coincidences=createCoincidenceState(current.epoch,Math.max(now,current.updatedAt));current.revision++;
      }
      if (current.version !== 5 || !validSurfaceState(current.environment) || !validCottageState(current.cottage) || !validBirdState(current.bird) || !validCoincidenceState(current.coincidences) ||
        (current.bird.mode==='routine'&&(current.action||current.nest.stage!=='built'))) {
        throw new Error('Unsupported world version or environment');
      }
      const columns=this.db.prepare('PRAGMA table_info(events)').all().map(column=>column.name);
      if(!columns.includes('payload'))this.db.exec('ALTER TABLE events ADD COLUMN payload TEXT');
      if(!columns.includes('noteVisible'))this.db.exec('ALTER TABLE events ADD COLUMN noteVisible INTEGER NOT NULL DEFAULT 1');
      this.db.exec('CREATE INDEX IF NOT EXISTS visible_notes ON events(noteVisible,seq)');
      this.notesId=initializeNotes(this.db);
      this.db.prepare('UPDATE world SET state=? WHERE id=?').run(JSON.stringify(current),'stillwater');
      this.db.exec('COMMIT');
    } catch(error) { this.db.exec('ROLLBACK'); this.db.close(); throw error; }
  }
  private readState(): string {
    const value = this.db.prepare('SELECT state FROM world WHERE id=?').get('stillwater')?.state;
    if (typeof value !== 'string') throw new Error('Missing world state');
    return value;
  }

  /** Commit a bounded batch of transitions through the requested server time. */
  advance(now = Date.now()): WorldState {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const state: WorldState = JSON.parse(this.readState());
      if (state.version !== 5) throw new Error('Unsupported world version');
      let changed = false;
      const target=Math.min(now,surfaceTime(state.environment)+MAX_SURFACE_TICKS*SURFACE_TICK_MS);
      let processed=0,lastBoundary=state.updatedAt;
      const advanceEnvironment=(at: number)=>{
        const environment=advanceSurface(state.environment,state.epoch,at);
        if(environment.ticks){state.environment=environment.state;state.revision+=environment.ticks;state.updatedAt=Math.max(state.updatedAt,surfaceTime(state.environment));changed=true;}
      };
      const insertEvent=this.db.prepare('INSERT INTO events(id,at,type,text,payload,noteVisible) VALUES (?,?,?,?,?,?)');
      const record=(event: {id: string; at: number; type: string; text: string; payload: unknown; noteVisible: number})=>insertEvent.run(event.id,event.at,event.type,event.text,JSON.stringify(event.payload),event.noteVisible);
      let insertDelivery;
      // Canonical ties: environment, nest, bird/cottage/coincidence completion,
      // bird/cottage/coincidence decision. Existing relative order is preserved.
      while (nextCommitAt(state)<=target && processed<MAX_WORLD_BOUNDARIES) {
        const at=nextCommitAt(state);advanceEnvironment(at);lastBoundary=at;processed++;
        if(state.action&&state.action.end===at){
          const action = state.action;
          state.nest.materials += 1;
          insertDelivery??=this.db.prepare('INSERT OR IGNORE INTO events(id,at,type,text) VALUES (?,?,?,?)');
          insertDelivery.run(action.id, action.end, 'nest.material-delivered', state.nest.materials === 12 ? 'The last strand is tucked into place. The nest is ready.' : 'A bird returned to the oak with another strand for its nest.');
          if (state.nest.materials >= 12) {
            state.nest.stage = 'built'; state.action = null;
          } else {
            const start = nextForage(state.epoch, action.end);
            state.action = { id: `delivery-${state.nest.materials + 1}`, start, end: start + ACTION_DURATION };
          }
          state.updatedAt = action.end; state.revision += 1; changed = true;
        }
        if(state.bird.pending?.end===at){
          const result=completeBird(state.bird,state.epoch,at);state.bird=result.state;
          for(const event of result.events)record(event);
          state.revision++;changed=true;
        }
        if(state.cottage.pending?.end===at){
          const result=completeCottage(state.cottage,state.epoch,at);state.cottage=result.state;
          const event=result.event;
          record(event);
          state.revision++;changed=true;
        }
        if(state.coincidences.pending?.end===at){
          const result=completeCoincidence(state.coincidences,at);state.coincidences=result.state;
          record(result.event);state.revision++;changed=true;
        }
        if(state.bird.nextDecisionAt===at){
          const result=decideBird(state.bird,state.epoch,at,{building:!!state.action||state.nest.stage!=='built'});
          state.bird=result.state;if(result.event)record(result.event);state.revision++;changed=true;
        }
        if(state.cottage.nextDecisionAt===at){state.cottage=decideCottage(state.cottage,state.epoch,at);state.revision++;changed=true;}
        if(state.coincidences.nextDecisionAt===at){
          const result=decideCoincidence(state.coincidences,state.epoch,at);state.coincidences=result.state;
          if(result.event)record(result.event);state.revision++;changed=true;
        }
        state.updatedAt=Math.max(state.updatedAt,at);
      }
      advanceEnvironment(nextCommitAt(state)<=target?lastBoundary:target);
      if (changed) this.db.prepare('UPDATE world SET state=? WHERE id=?').run(JSON.stringify(state), 'stillwater');
      this.db.exec('COMMIT');
      return state;
    } catch(error) { this.db.exec('ROLLBACK'); throw error; }
  }
  /**
   * Advance to the requested time and read the latest twenty visible events.
   * @throws An error with code `WORLD_CATCHING_UP` if another batch is required.
   */
  snapshot(now = Date.now()): WorldSnapshot {
    const state = this.advance(now);
    if (now - surfaceTime(state.environment) >= SURFACE_TICK_MS || nextCommitAt(state)<=now) {
      throw Object.assign(new Error('World is catching up'), {code: 'WORLD_CATCHING_UP'});
    }
    const events=this.db.prepare('SELECT * FROM events WHERE noteVisible=1 ORDER BY seq DESC LIMIT 20').all().map((row): VisibleEvent => {
      const {id, seq, at, type, text, payload, noteVisible} = row;
      if (typeof id !== 'string' || typeof seq !== 'number' || typeof at !== 'number' ||
          typeof type !== 'string' || typeof text !== 'string' || noteVisible !== 1 ||
          (payload !== null && typeof payload !== 'string')) throw new Error('Invalid visible event');
      return {id, seq, at, type, text, payload, noteVisible};
    });
    return { serverTime: now, validUntil: now + 30_000, nextCommitAt:nextCommitAt(state), world: state, scenes: SCENES, calendar: calendar(state.epoch, now), weather: weather(state.epoch, now), events, notes:notesHistory(this.notesId,state,events[0]) };
  }
  /** Summarize a history interval without advancing the simulation, even during catch-up. */
  notes(interval: unknown) {
    const state: WorldState=JSON.parse(this.readState());
    const row=this.db.prepare('SELECT seq,id FROM events WHERE noteVisible=1 ORDER BY seq DESC LIMIT 1').get();
    const head = row && typeof row.id === 'string' && typeof row.seq === 'number' ? {id: row.id, seq: row.seq} : null;
    return summarizeNotes(this.db,notesHistory(this.notesId,state,head),interval);
  }
  /** Release the database connection after the last stream closes. */
  close() { this.db.close(); }
}
