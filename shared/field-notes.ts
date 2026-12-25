import {isRecord} from './guards.ts';

export interface NoteCursor {seq: number; id: string}
export interface NoteIdentity {id: string; worldId: string; sceneId: string; epoch: number}
export interface NoteHistory extends NoteIdentity {head: NoteCursor}
export interface NoteInterval {identity: NoteIdentity; after: NoteCursor; through: NoteCursor}
export interface NoteFact {
  kind: keyof typeof NOTE_COPY;
  at: number;
  event: NoteCursor;
  supporting: NoteCursor[];
}
export interface NoteSummary extends NoteInterval {
  coverage: 'complete' | 'partial' | 'reset';
  facts: NoteFact[];
}

export const NOTES_SCENE = 'lakeside-cottage';
export const EMPTY_CURSOR = Object.freeze({seq:0,id:''});
export const NOTE_COPY = Object.freeze({
  'nest-completed':'The nest was finished.',
  'bird-habit':'The bird returned to the same branch on three days.',
  'bird-roof':'The bird paused on the cottage roof.',
  'nest-progress':'The bird brought another strand to the nest.',
  'cottage-light':'The main-room light came on.',
});
export const cursorOf = (event?: NoteCursor | null): NoteCursor => event ? {seq:event.seq,id:event.id} : {...EMPTY_CURSOR};
export const sameCursor = (a: NoteCursor, b: NoteCursor) => a?.seq===b?.seq && a?.id===b?.id;
export function validCursor(value: unknown): value is NoteCursor {
  return isRecord(value) && typeof value.seq === "number" && Number.isSafeInteger(value.seq) && value.seq>=0 && typeof value.id==='string' &&
    (value.seq===0 ? value.id==='' : value.id.length>0 && value.id.length<=200);
}
export function validIdentity(value: unknown): value is NoteIdentity {
  return isRecord(value) && typeof value.id==='string' && /^[a-f0-9-]{36}$/.test(value.id) &&
    value.worldId==='stillwater' && value.sceneId===NOTES_SCENE && Number.isSafeInteger(value.epoch);
}
export const identityOf = ({id,worldId,sceneId,epoch}: NoteIdentity) => ({id,worldId,sceneId,epoch});
export const sameIdentity = (a: NoteIdentity | null | undefined, b: NoteIdentity | null | undefined) => !!a && !!b && a.id===b.id && a.worldId===b.worldId && a.sceneId===b.sceneId && a.epoch===b.epoch;
export const validHistory = (value: unknown): value is NoteHistory => isRecord(value) && validIdentity(value) && validCursor(value.head);
export function validInterval(value: unknown): value is NoteInterval {
  return isRecord(value) && validIdentity(value.identity) && validCursor(value.after) && validCursor(value.through) &&
    value.after.seq<=value.through.seq && (value.after.seq!==value.through.seq || sameCursor(value.after,value.through));
}
export function sameInterval(a: NoteInterval | null | undefined, b: NoteInterval | null | undefined) {
  return !!a && !!b && sameIdentity(a.identity,b.identity) && sameCursor(a.after,b.after) && sameCursor(a.through,b.through);
}
export function validSummary(value: unknown, interval: NoteInterval): value is NoteSummary {
  if (!isRecord(value) || !validInterval(value) || !sameInterval(value, interval)) return false;
  const {facts, coverage} = value;
  if (coverage !== 'complete' && coverage !== 'partial' && coverage !== 'reset') return false;
  if (!Array.isArray(facts) || facts.length > 2 || (coverage === 'reset' && facts.length)) return false;
  const seen = new Set<string>();
  for (const fact of facts as unknown[]) {
    if (!isRecord(fact) || typeof fact.kind !== 'string' || !Object.hasOwn(NOTE_COPY, fact.kind) ||
        seen.has(fact.kind) || !Number.isSafeInteger(fact.at) || !validCursor(fact.event)) return false;
    seen.add(fact.kind);
    const {event, supporting} = fact;
    if (event.seq <= interval.after.seq || event.seq > interval.through.seq ||
        !Array.isArray(supporting) || supporting.length > 3 ||
        !supporting.every((cursor: unknown) => validCursor(cursor) && cursor.seq > 0 && cursor.seq <= event.seq)) return false;
  }
  return true;
}
export function recapText(summary: Pick<NoteSummary, 'coverage' | 'facts'>) {
  const text=summary.facts.map(f=>NOTE_COPY[f.kind]).join(' ');
  if(summary.coverage==='partial')return text ? `${text} Some earlier notes are unavailable.` : 'Some earlier notes are unavailable.';
  return text || 'No new field notes since your last visit.';
}
