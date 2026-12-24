import {isRecord} from '../shared/guards.ts';

/** Read the timing fields common to bird, cottage and ripple event payloads. */
export function actionWindow(row: Record<string, unknown>) {
  if (typeof row.payload !== 'string') throw new Error('Expected a serialized event payload');
  const payload: unknown = JSON.parse(row.payload);
  if (!isRecord(payload) || typeof payload.start !== 'number' || typeof payload.end !== 'number') {
    throw new Error('Event is missing its action window');
  }
  const {start, end, kind, to} = payload;
  return {start, end, kind, to};
}
