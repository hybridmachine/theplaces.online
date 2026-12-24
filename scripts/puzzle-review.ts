import type {Page} from 'playwright';
import {FRAME_CENTRE} from '../shared/lakeside-puzzles.ts';
import {type Save, AT_DESK, changed, clearPieces, ids, places, saved, wait} from './puzzle-visitor.ts';

// Waits for the room's description to say so. Whether it does is for the check to say.
export const tells = (page: Page, what: RegExp) => page.waitForFunction(what => new RegExp(what).test(document.querySelector('#scene-description')?.textContent ?? ''), what.source, {timeout: 20000}).then(() => true, () => false);
export const deskOutline = [[13.2, .14, .75], [14.36, .14, .75], [13.2, .76, .75], [14.36, .76, .75]];
export const frameOutline = ([a0, a1]: readonly number[]) => [[a0, .04, FRAME_CENTRE - .27], [a1, .04, FRAME_CENTRE + .27]];
// Down at the desk, and at the front wall from the middle of the room.
export const OVER_DESK = {...AT_DESK, position: [13.9, 1.75], yaw: Math.PI, pitch: -.62};
export const AT_WALL = {...AT_DESK, position: [15.2, 3], yaw: Math.PI, pitch: -.05};
export const from = (page: Page, {place, floor, position, yaw, pitch}: typeof AT_DESK) => page.evaluate(async state => { const s = window.__space, was = s.lastStep; s.state = state; while (s.lastStep === was) await new Promise(requestAnimationFrame); await new Promise(done => setTimeout(done, 250)); }, {place, floor, position, yaw, pitch});
export const undisturbed = (before: (string | null)[], after: (string | null)[], but: string[] = []) => ids.every((id, i) => but.includes(id) || before[i] === after[i]);
export const oneMoved = (before: Pick<Save, 'state'>, after: Pick<Save, 'state'>, index: number) => { const list = changed(before.state, after.state); return list.length === 1 && list[0] === index; };
export const turned = (before: Pick<Save, 'state'>, after: Pick<Save, 'state'>, index: number, by: number) => after.state.pieces[index].turn === (before.state.pieces[index].turn + by + 4) % 4;
export const settle = (page: Page) => page.waitForTimeout(320);
// Waits for something saved to be so, and gives what is saved then, right or not.
export const until = async (page: Page, id: string, so: (save: Save) => unknown) => { for (let n = 0; ; n++) { const now = await saved(page, id); if (now && (so(now) || n > 40)) return now; if (n > 40) throw new Error('No saved puzzle for ' + id); await wait(50); } };
// A box is saved as it is tipped out. Where that hasn't happened, what is on the table stands for revision 0.
export const sofar = async (page: Page, id: string) => await saved(page, id) ?? {rev: 0, view: null, state: (await places(page)).state};
export const free = async (page: Page, not: number[] = []) => { const list = (await clearPieces(page)).filter(i => !not.includes(i)); if (!list.length) throw new Error('No piece lies clear'); return list; };

// The windows that runs of presses are tried in.
export const WINDOWS = [[1440, 900], [768, 1024], [390, 844], [844, 390], [740, 280], [427, 240], [320, 480], [568, 320], [401, 334], [479, 399]];
