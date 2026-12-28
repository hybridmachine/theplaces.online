import {tells, deskOutline, frameOutline, OVER_DESK, AT_WALL, from, undisturbed, oneMoved, turned, settle, until, sofar, free, WINDOWS} from './puzzle-review.ts';
import type {Page, Browser, BrowserContext} from 'playwright';
// The jigsaws at the study desk, tried as a visitor would: by mouse, by touch and by keys. Start a server on a throwaway database first.
// Every check has a number of its own, whatever is run. Name one or more groups to run only those:
//   --visits --finishing --page --motion --layouts --presses --failures --requests --details --edges --budgets --captures
// The groups that measure nothing run side by side. --budgets runs last and alone, so keep the machine quiet for it.
import {mkdir, writeFile} from 'node:fs/promises';
import {cpus} from 'node:os';
import {chromium} from 'playwright';
import {unpack} from '../shared/jigsaw.ts';
import {PUZZLES} from '../shared/lakeside-puzzles.ts';
import {type Device, type PuzzleState, type VisitPage, type VisitOptions, savedPuzzle, spread, AT_DESK, KEY, PLACE, arrive, atDesk, box, button, changed, clearPieces, drag, eyes, fingers, focused, gap, ids, inRoom, isComplete, leftOut, line, lit, loose, mostly, nearly, neighbours, outline, places, pose, press, record, shot, sit, standing, texts, tipOut, usable, wait, walkIn, where, whole} from './puzzle-visitor.ts';

const base = process.env.SKY_PREVIEW_URL ?? 'http://127.0.0.1:4190', dir = process.env.PUZZLE_VALIDATION_DIR ?? 'docs/puzzle-validation';
const args = process.argv.slice(2), results: {number: number; name: string; passed: boolean; detail: unknown}[] = [], stopped: {group: string; error: string}[] = [], measured: Record<string, unknown> & {
  turn?: Record<string, {turned: boolean; 'longest repaint': ReturnType<typeof spread>; 'longest frame': ReturnType<typeof spread>}>; gaps?: Record<string, ReturnType<typeof spread> & {moved: number}>;
  sixty?: {held: number; moved: boolean; worst: number}[];
  open?: Record<string, ReturnType<typeof spread>>;
} = {};
const chrome = (more: string[] = []) => chromium.launch({headless: true, args: ['--use-gl=angle', ...process.env.SKY_GPU === 'metal' ? ['--use-angle=metal'] : [], ...more], ...(process.env.BROWSER_EXECUTABLE && {executablePath: process.env.BROWSER_EXECUTABLE})});
const check = (number: number, name: string, passed: unknown, detail: unknown = '') => { results.push({number, name, passed: !!passed, detail}); console.log(`${passed ? 'PASS' : 'FAIL'} ${number} ${name}${passed && typeof detail !== 'string' ? '' : detail === '' ? '' : ` · ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); };
await mkdir(dir, {recursive: true});
const browser = await chrome(), eye = await eyes(browser);
const visit = (options: VisitOptions) => arrive(browser, base, options), leave = (page: Page) => page.context().close();
const text = (page: Page) => page.innerText('#scene-description');

// ——— 1–24: visits by mouse, by touch and by keys ———

async function byMouse() {
  const page = await visit({tier: 'full', place: OVER_DESK});
  await tells(page, /puzzle boxes are stacked/); await wait(800); const bare = await shot(page, await outline(page, deskOutline)), before = await pose(page);
  check(1, 'A new visitor finds the boxes on the desk and a button', /Three puzzle boxes are stacked on the desk\./.test(await text(page)) && !/unfinished/.test(await text(page)) && await page.textContent('#seat-button') === 'Sit at the desk');
  await sit(page);
  const labels = await page.locator('.puzzle-box em').allTextContents();
  check(2, 'It leads to three unopened boxes', labels.length === 3 && labels.every(l => l === 'Still in its box') && !await page.evaluate(key => localStorage.getItem(`${key}:cottage`), KEY), labels);
  await box(page, 'cottage').click(); await wait(600);
  const lid = await page.locator('.puzzle-actions button').allTextContents(); await button(page, 'Open this box').click();
  await page.waitForFunction(() => window.__space.jigsawTable?.state); await wait(500);
  const table = await places(page), fresh = await sofar(page, 'cottage');
  check(3, 'Opening one tips out 200 loose pieces, all in view', lid.join() === 'Open this box,Put it down' && loose(fresh.state) === 200 && new Set(fresh.state.pieces.map(p => p.turn)).size === 4 && table.at.every(([x, y]) => x > 0 && y > 0 && x < 1440 && y < 900) && await line(page) === 'Drag a piece. Double-click to turn it.');

  let was = await sofar(page, 'cottage'), [i] = await free(page), at = await where(page, i);
  const gone = {x: at[0] - 14, y: at[1] - 14, width: 28, height: 28}, there = await shot(page, gone);
  await drag(page, at, [at[0] + 24, at[1] + 41]); let now = await until(page, 'cottage', r => r.rev > was.rev); await page.mouse.move(4, 450); await settle(page);
  const went = (['x', 'y'] as const).map(k => (now.state.pieces[i][k] - was.state.pieces[i][k]) * table.scale / 100), left = await eye.compare(there, await shot(page, gone));
  check(4, 'A dragged piece goes where the mouse goes, and no other moves', oneMoved(was, now, i) && Math.abs(went[0] - 24) < 1 && Math.abs(went[1] - 41) < 1 && left.mean > 8, {went, left});
  [i] = await free(page, [i]); was = now; at = await where(page, i); await page.mouse.dblclick(...at); now = await until(page, 'cottage', r => turned(was, r, i, 1)); await settle(page);
  const twice = turned(was, now, i, 1) && oneMoved(was, now, i); was = now;
  await drag(page, at, [at[0] + 12, at[1] + 9], {drop: false}); await page.mouse.down({button: 'right'}); await page.mouse.up({button: 'right'}); await page.mouse.up(); now = await until(page, 'cottage', r => turned(was, r, i, 1));
  check(5, 'A double-click turns a piece, and so does the right button while it is held', twice && turned(was, now, i, 1) && oneMoved(was, now, i));

  const [a, b] = await neighbours(page);
  for (let n = 0; n < 4 && (now = await savedPuzzle(page, 'cottage')).state.pieces[a].turn !== now.state.pieces[b].turn; n++) { await page.mouse.dblclick(...await where(page, a)); await wait(450); }
  at = await where(page, a); const need = gap(now.state, a, b).map(v => v * table.scale / 100);
  await drag(page, at, [at[0] + need[0] + 4, at[1] + need[1] - 3]); now = await until(page, 'cottage', r => r.state.pieces[a].group === r.state.pieces[b].group);
  check(6, 'Two that belong together join exactly when let go nearly there', now.state.pieces[a].group === now.state.pieces[b].group && gap(now.state, a, b).every(v => v === 0) && loose(now.state) === 199);
  was = now; await settle(page); at = await where(page, b); await drag(page, at, [at[0] + 16, at[1] + 13]); now = await until(page, 'cottage', r => r.rev > was.rev); await settle(page);
  check(7, 'Then they move as one', changed(was.state, now.state).sort((p, q) => p - q).join() === [a, b].sort((p, q) => p - q).join() && gap(now.state, a, b).every(v => v === 0), changed(was.state, now.state));

  was = now; const spot = await page.evaluate(async () => { const {toTable} = await import('/space/jigsaw/table-view.js'), {state, view} = window.spaceFeature('jigsawTable'); if (!state || !view) throw new Error('No open puzzle'); for (let y = 120; y < 760; y += 7) for (let x = 60; x < 1100; x += 7) { const p = toTable(view, {width: innerWidth, height: innerHeight}, [x, y]); if (state.pieces.every((q: PuzzleState['pieces'][number]) => Math.hypot(q.x - p[0], q.y - p[1]) > 3300)) return [x, y] as const; } throw new Error('No space to pan'); });
  await page.mouse.move(...spot); for (let n = 0; n < 4; n++) await page.mouse.wheel(0, -240); await settle(page); const near = await places(page);
  await drag(page, spot, [spot[0] + 90, spot[1] + 60]); await settle(page); const panned = await places(page), slid = near.at.map((p, k) => [panned.at[k][0] - p[0], panned.at[k][1] - p[1]]);
  await button(page, 'Whole table').click(); await wait(500); const wide = await places(page);
  check(8, 'The wheel comes nearer and bare table slides the view. No piece moves', near.scale > table.scale * 1.5 && slid.every(([x, y]) => Math.abs(x - slid[0][0]) < .1 && Math.abs(y - slid[0][1]) < .1) && slid[0][0] > 30 && Math.abs(wide.scale - table.scale) < .01 && !changed(was.state, wide.state).length, {scales: [table.scale, near.scale, wide.scale], slid: slid[0]});

  await page.mouse.move(4, 450); await wait(400); const tableShot = await shot(page);
  await button(page, 'Step back').click(); await standing(page); await wait(400);
  const f = await focused(page), clip = await outline(page, deskOutline), room = await shot(page, clip), shown = await eye.compare(bare, room);
  check(9, 'Step back leaves them where they stood, with the puzzle on the desk and the button in focus', await pose(page) === before && f.name === 'Sit at the desk' && f.seen && shown.mean > 6 && /An unfinished jigsaw of “The Lakeside Cottage” lies beside them\./.test(await text(page)), {shown, f});
  const kept = await texts(page);
  await page.reload(); await atDesk(page); await lit(page, 'day'); await tells(page, /unfinished jigsaw/); await wait(700);
  const again = await eye.compare(room, await shot(page, clip), {coarse: 6, level: true});   // it is now printed from the small picture
  check(10, 'After a reload the desk looks the same and nothing saved has changed', again.mean < 3 && again.far < .01 && undisturbed(kept, await texts(page)), again);
  await sit(page); await page.mouse.move(4, 450); await wait(500); const back = await eye.compare(tableShot, await shot(page), {level: true});
  check(11, 'And every piece is where it was on the table', back.mean < 2 && back.far < .004 && !changed(was.state, (await places(page)).state).length, back);
  const middle = await pose(page); await page.reload(); await atDesk(page);
  check(12, 'A reload at the table comes back to where they stood', await pose(page) === middle && await page.evaluate(() => window.__space.sitting === null), page.errors);
  check(13, 'No errors by mouse', !page.errors.length, page.errors); await leave(page);
}

async function byTouch() {
  const page = await visit({width: 390, height: 844, touch: true, density: 2, tier: 'light', kept: {cottage: 'started'}, open: 'cottage'}), hand = await fingers(page);
  await sit(page); await wait(400);
  let was = await savedPuzzle(page, 'cottage');
  const {scale} = await places(page);
  let [i] = await free(page), at = await where(page, i);
  await hand.drag(at, [at[0] + 20, at[1] + 26]); let now = await until(page, 'cottage', r => r.rev > was.rev); const went = (['x', 'y'] as const).map(k => (now.state.pieces[i][k] - was.state.pieces[i][k]) * scale / 100);
  check(14, 'On a phone pieces begin about 44 px wide, and follow a finger', Math.abs(scale * 30 - 44) < 1 && oneMoved(was, now, i) && Math.abs(went[0] - 20) < 1 && Math.abs(went[1] - 26) < 1 && await line(page) === 'Drag a piece. Double-tap to turn it.', {scale, went});
  await settle(page); was = now; await button(page, 'Turn').tap(); now = await until(page, 'cottage', r => turned(was, r, i, 1)); const byButton = turned(was, now, i, 1); await wait(500);
  was = now; at = await where(page, i); await hand.tap(at); await wait(60); await hand.tap(at); now = await until(page, 'cottage', r => turned(was, r, i, 1));
  check(15, 'The Turn button beside it turns it, and so does a double tap', byButton && turned(was, now, i, 1) && oneMoved(was, now, i));
  await wait(500); [i] = await free(page); was = now; at = await where(page, i); await hand.drag(at, [at[0] + 18, at[1] + 14], {drop: false});
  const other = [at[0] > 195 ? 70 : 320, 420], held = [at[0] + 18, at[1] + 14]; await hand.down([held, other]); await wait(60); const half = await savedPuzzle(page, 'cottage'), scaleWas = (await places(page)).scale;
  for (let k = 1; k <= 6; k++) { await hand.move([held, [other[0] + (other[0] < 195 ? -8 : 8) * k, other[1] + 14 * k]]); await wait(16); } await hand.up(); await wait(400); const pinched = await places(page);
  check(16, 'A second finger puts it down where it is and begins a pinch', oneMoved(was, half, i) && pinched.scale !== scaleWas && !changed(half.state, pinched.state).length, {scaleWas, scale: pinched.scale});
  await button(page, 'Whole table').tap(); await wait(500); await page.locator('[aria-label="Zoom in"]').tap(); await wait(400); await page.locator('[aria-label="Zoom in"]').tap(); await wait(400); await page.locator('[aria-label="Zoom in"]').tap(); await wait(400);
  was = await savedPuzzle(page, 'cottage'); [i] = await free(page); at = await where(page, i); await hand.drag(at, [at[0] + 15, at[1] + 12], {drop: false}); await hand.cancel(); now = await until(page, 'cottage', r => r.rev > was.rev);
  check(17, 'A touch the phone takes away puts it down too', oneMoved(was, now, i));
  const before = await pose(page), lidless = await page.locator('.puzzle-rest').isVisible(); await button(page, 'Look at the lid').tap(); await wait(700); const lid = await page.locator('.puzzle-sheet .puzzle-lid img').isVisible(); await button(page, 'Put it down').tap(); await wait(700);
  const kept = await texts(page); await button(page, 'Step back').tap(); await standing(page); await page.reload(); await atDesk(page); await sit(page); await wait(400); now = await savedPuzzle(page, 'cottage');
  check(18, 'The lid is behind its button on a phone, and all is there after a reload', !lidless && lid && await pose(page) === before && undisturbed(kept, await texts(page)) && !changed(now.state, (await places(page)).state).length);
  check(19, 'No errors by touch', !page.errors.length, page.errors); await leave(page);
}

// From the window to the picture on the wall without a pointer. The pieces are reached as someone looking would reach them, with the arrows.
async function byKeys() {
  const page = await visit({place: {...AT_DESK, position: [14.2, 3], yaw: Math.PI}, ready: false}), key = async (name: string, ms = 60) => { await page.keyboard.press(name); await wait(ms); };
  await inRoom(page); await page.evaluate(() => { window.pointed = false; addEventListener('pointerdown', () => { window.pointed = true; }, true); });
  const listen = () => page.evaluate(() => { window.heard = []; let last = ''; const spoken = document.querySelector('#puzzle-table [role=status]'); if (!spoken) throw new Error('Missing puzzle announcements'); new MutationObserver(() => { const now = spoken.textContent; if (now && now !== last) window.heard.push(now); last = now; }).observe(spoken, {childList: true, characterData: true, subtree: true}); });
  const said = () => page.evaluate(() => window.heard.splice(0)), tabTo = async (name: string, back = false) => { for (let n = 0; n < 24; n++) { if ((await focused(page)).name.startsWith(name)) return true; await key(back ? 'Shift+Tab' : 'Tab', 25); } return false; };
  await page.keyboard.down('w'); await page.waitForSelector('#seat-button:not([hidden])', {timeout: 20000}); await page.keyboard.up('w'); await wait(500);
  const reached = await tabTo('Sit at the desk'); await key('Enter'); await usable(page); await page.waitForFunction(() => window.__space.jigsawTable?.arrived); await listen(); await wait(400);
  let f = await focused(page); const boxes = f.name; await key('Enter', 700); f = await focused(page);
  check(20, 'Walked, sat down and took up a box by keys alone', reached && /The Lakeside Cottage\. Still in its box/.test(boxes) && f.name === 'Open this box' && f.seen, [boxes, f.name]);
  await key('Enter', 300); await page.waitForFunction(() => window.__space.jigsawTable?.state); await wait(700); f = await focused(page);
  const ring = await page.evaluate(() => { const style = getComputedStyle(document.querySelector('#puzzle-table') ?? (() => {throw new Error('No puzzle table');})(), '::after'); return [style.content, style.borderTopWidth, style.inset]; });
  const role = await page.locator('#puzzle-table canvas').getAttribute('role'), hint = await line(page); await said();
  await key('ArrowRight', 450); await key('ArrowDown', 450); const chosen = await said();
  check(21, 'The table is one place to focus, with a ring all round and its keys written', f.tag === 'CANVAS' && /^Jigsaw table: The Lakeside Cottage/.test(f.name) && role === 'application' && ring[0] === '""' && ring[1] === '3px' && ring[2] === '3px' && hint === 'Arrow keys choose a piece. Space lifts it. R turns it.', {name: f.name, ring, hint});
  check(22, 'A chosen piece is described by its kind and where it lies, with nothing given away', chosen.length === 2 && chosen.every(t => /^(Corner|Edge|Inner) piece, loose, [a-z ]+\.$/.test(t)), chosen);
  let was = await sofar(page, 'cottage'); await key('Space', 200); await key('Shift+ArrowRight', 60); await key('ArrowRight', 60); await key('ArrowUp', 250); await key('Space', 250); let now = await until(page, 'cottage', r => r.rev > was.rev);
  const [i] = changed(was.state, now.state), moved = i !== undefined && (['x', 'y'] as const).map(k => now.state.pieces[i][k] - was.state.pieces[i][k]), joined = loose(now.state) < 200;
  // 35 mm right and 5 mm up. A join may slide it 6 mm more, and a piece at the top edge has nowhere further up to go.
  const steps = moved && oneMoved(was, now, i) && (joined ? Math.hypot(moved[0] - 3500, moved[1] + 500) <= 600 : moved[0] === 3500 && (moved[1] === -500 || moved[1] <= 0 && moved[1] > -500 && was.state.pieces[i].y + moved[1] < 3000));
  was = now; await key('r', 300); now = await savedPuzzle(page, 'cottage'); const right = turned(was, now, i, 1); was = now; await key('Shift+R', 300); now = await savedPuzzle(page, 'cottage');
  check(23, 'Space lifts and puts down, arrows move 5 mm or 30 mm, R turns either way', steps && right && turned(was, now, i, -1), {moved, joined});
  // Escape puts down what is in the hand, closes a lid, and only then gets up.
  was = now; await key('Space', 150); await key('ArrowDown', 200); await key('Escape', 250); now = await savedPuzzle(page, 'cottage'); const put = await page.evaluate(() => window.__space.sitting) === 'table' && oneMoved(was, now, i);
  await tabTo('Look at the lid'); await key('Enter', 700); const up = (await focused(page)).name; await key('Escape', 500); f = await focused(page); const down = f.name; const kept = await texts(page);
  await key('Escape'); await standing(page); await wait(200); f = await focused(page);
  check(24, 'Escape puts down a piece, then a lid, then gets up, and focus is never lost', put && up === 'Put it down' && /^Look at the lid/.test(down) && f.name === 'Sit at the desk' && f.seen && !await page.evaluate(() => window.pointed) && undisturbed(kept, await texts(page)) && !page.errors.length, {put, up, down, f, errors: page.errors});
  await leave(page);
}

// ——— 25–36: three boxes, the last piece and the wall ———

async function threeBoxes() {
  const kept = Object.fromEntries(ids.map((id, n) => [id, {state: tipOut(20 + n), view: {x: 40000 + n * 9000, y: 30000, scale: 1.6}, done: null}])), page = await visit({kept, open: 'cottage'});
  const before = await Promise.all(ids.map(id => savedPuzzle(page, id))); await sit(page); await wait(300); const seen = [];
  for (const id of ['sealed-sea', 'lanterns', 'cottage', 'lanterns', 'sealed-sea', 'cottage']) {
    await button(page, 'Choose another box').click(); await wait(600); const labels = await page.locator('.puzzle-box em').allTextContents(), out = await leftOut(page);
    await box(page, id).click(); await wait(600); await button(page, 'Carry on with this one').click(); await page.waitForFunction(id => window.__space.jigsawTable?.puzzle?.id === id, id); await wait(400);
    const {state, scale} = await places(page); seen.push(labels.every(l => l === 'Just as you left it') && out === null && await leftOut(page) === id && Math.abs(scale - 1.6) < .01 && !changed(state, before[ids.indexOf(id)].state).length);
  }
  const after = await Promise.all(ids.map(id => savedPuzzle(page, id)));
  check(25, 'All three are opened in turn, twice, each as it was left and seen as it was seen', seen.length === 6 && seen.every(Boolean) && ids.every((_, n) => !changed(before[n].state, after[n].state).length && before[n].state.order.join() === after[n].state.order.join()), seen);
  // Start again, thought better of, and then meant.
  const others = await texts(page); await button(page, 'Choose another box').click(); await wait(600); await box(page, 'sealed-sea').click(); await wait(800); await button(page, 'Start again').click(); await wait(700);
  const question = await page.locator('.puzzle-sheet h3').textContent(), answers = await page.locator('.puzzle-actions button').allTextContents(), first = await focused(page); await button(page, 'Leave them as they are').click(); await wait(1700); const spared = undisturbed(others, await texts(page));
  await button(page, 'Start again').click(); await wait(1700); await button(page, 'Tip them back in').click(); await page.waitForFunction(() => window.__space.jigsawTable?.puzzle?.id === 'sealed-sea'); await wait(300);
  const tipped = await until(page, 'sealed-sea', r => changed(r.state, before[1].state).length > 150);
  check(26, 'Start again asks once, and only a yes tips the pieces out', question === 'Tip these pieces back in the box?' && answers.length === 2 && first.name === 'Leave them as they are' && spared && loose(tipped.state) === 200 && changed(tipped.state, before[1].state).length > 150 && undisturbed(others, await texts(page), ['sealed-sea']), {question, answers, spared});
  check(27, 'No errors at the boxes', !page.errors.length, page.errors); await leave(page);
}

async function lastPiece() {
  const page = await visit({tier: 'full', place: AT_WALL, kept: {cottage: 'nearly'}, open: 'cottage', ready: false}); await inRoom(page); await lit(page, 'day'); await tells(page, /unfinished jigsaw/); await wait(500);
  const wall = await outline(page, frameOutline(PUZZLES[0].wall)), blank = await shot(page, wall), start = {...AT_DESK}; await from(page, start); await atDesk(page); const stood = await pose(page);
  await sit(page); await wait(300);
  for (let n = 0; n < 3; n++) { await page.mouse.dblclick(...await where(page, 199)); await wait(450); }
  const at = await where(page, 199), {scale, state} = await places(page), need = gap(state, 199, 198).map(v => v * scale / 100); await drag(page, at, [at[0] + need[0] - 3, at[1] + need[1] + 3]);
  const now = await until(page, 'cottage', r => r.done), offeredAtOnce = await page.locator('.puzzle-hang').isVisible(); await page.waitForSelector('.puzzle-hang:not([hidden])', {timeout: 8000}); const shown = await page.locator('.puzzle-tools button:visible').allTextContents();
  check(28, 'The last piece finishes the picture, and after a moment the wall is all that is offered', isComplete(now.state) && now.done && !offeredAtOnce && shown.join() === 'Step back,Hang it on the wall', shown);
  await page.screenshot({path: `${dir}/finished.png`});
  const look = page.evaluate(() => new Promise<string[]>(done => { const seen = new Set<string>(), s = window.__space, end = performance.now() + 8000, step = () => { if (s.seated) seen.add(s.seated.phase); if (!s.sitting || performance.now() > end) done([...seen]); else requestAnimationFrame(step); }; step(); }));
  await button(page, 'Hang it on the wall').click(); const phases = await look; await standing(page); await wait(400); const f = await focused(page);
  check(29, 'Hanging it turns to its frame and then leaves them where they stood', phases.includes('looking') && await pose(page) === stood && f.name === 'Sit at the desk' && f.seen && await leftOut(page) === null && /A finished jigsaw of “The Lakeside Cottage” hangs in a frame on the front wall\./.test(await text(page)) && !/unfinished/.test(await text(page)), phases);
  await from(page, AT_WALL); const frame = await shot(page, wall), hung = await eye.compare(blank, frame), tone = await eye.tone(frame);
  await page.reload(); await inRoom(page); await lit(page, 'day'); await tells(page, /finished jigsaw of/); await wait(700); const later = await eye.compare(frame, await shot(page, wall));
  check(30, 'The frame is on the wall, and still there after a reload', hung.mean > 20 && tone.spread > 15 && later.mean < 3, {hung, tone, later});
  // It can be done again, and its frame stays.
  await from(page, AT_DESK); await sit(page); await wait(300); const label = await page.locator('.puzzle-box em').first().textContent(); await box(page, 'cottage').click(); await wait(1700); await button(page, 'Start again').click(); await page.waitForFunction(() => window.__space.jigsawTable?.state); await wait(400);
  const again = await savedPuzzle(page, 'cottage'); await button(page, 'Step back').click(); await standing(page); await from(page, AT_WALL);
  const both = await text(page), still = await eye.compare(frame, await shot(page, wall));
  check(31, 'A hung picture can be started again, and its frame stays', label === 'On the wall' && loose(again.state) === 200 && again.done === now.done && still.mean < 3 && /unfinished jigsaw of “The Lakeside Cottage”/.test(both) && /finished jigsaw of “The Lakeside Cottage” hangs/.test(both), {label, still});
  check(32, 'No errors at the end', !page.errors.length, page.errors); await leave(page);
}

async function finishedOtherwise() {
  // Finished by touch and by key, and left by Step back, Escape and by closing the page.
  const view = {x: 88500, y: 46000, scale: 1.4667}, close = {state: nearly({x: 84500, y: 56000, turn: 0}), view, done: null}, ways: Record<string, boolean> = {}, lies: Record<string, Awaited<ReturnType<typeof eye.compare>>> = {};
  // What a desk with nothing on it but the boxes looks like, to hold the others against.
  const desk = async (page: Page) => { await from(page, OVER_DESK); await wait(700); const clip = await outline(page, deskOutline), taken = await shot(page, clip); await from(page, AT_DESK); return taken; };
  const empty = await visit({kept: {lanterns: 'hung'}}); await tells(empty, /hangs in a frame/); await wait(600); const bare = await desk(empty); await leave(empty);
  for (const way of ['Step back', 'Escape', 'closed', 'keys']) {
    const touch = way === 'Step back', page = await visit({...(touch && {width: 390, height: 844, touch: true}), kept: {lanterns: close}, open: 'lanterns'}); await sit(page, way === 'keys' ? 'keys' : undefined); await wait(400);
    const at = await where(page, 199), {scale, state} = await places(page), need = gap(state, 199, 198).map(v => v * scale / 100), to = [at[0] + need[0] + 3, at[1] + need[1] + 2];
    if (touch) await (await fingers(page)).drag(at, to); else if (way !== 'keys') await drag(page, at, to);
    else { await page.keyboard.press('ArrowDown'); for (let n = 0; n < 12; n++) { const was = await savedPuzzle(page, 'lanterns'); await page.keyboard.press('Space'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Escape'); await wait(80); const now = await savedPuzzle(page, 'lanterns'), [first] = changed(was.state, now.state); if (first === 199 && changed(was.state, now.state).length === 1) break; await page.keyboard.press('ArrowDown'); }
      for (let n = 0; n < 3; n++) { const {state: s} = await places(page), [dx, dy] = gap(s, 199, 198); if (isComplete(s)) break; await page.keyboard.press('Space'); for (let k = 0; k < Math.round(Math.abs(dx) / 500); k++) await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft'); for (let k = 0; k < Math.round(Math.abs(dy) / 500); k++) await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp'); await page.keyboard.press('Space'); await wait(200); } }
    const now = await until(page, 'lanterns', r => r.done);
    if (way === 'closed') { await page.reload(); await atDesk(page); await lit(page, 'day'); } else { await page.waitForSelector('.puzzle-hang:not([hidden])', {timeout: 8000}); await wait(100); if (touch) await button(page, 'Step back').tap(); else if (way === 'keys') await page.keyboard.press('Enter'); else await page.keyboard.press('Escape'); await standing(page); }
    await tells(page, /finished jigsaw of “Lanterns on the Lake” hangs/);
    const said = await text(page); if (!touch) { await wait(600); lies[way] = await eye.compare(bare, await desk(page), {level: true}); } await sit(page); const clear = await page.locator('.puzzle-box').first().isVisible(); ways[way] = !!now?.done && /finished jigsaw of “Lanterns on the Lake” hangs/.test(said) && !/unfinished/.test(said) && clear && (touch || lies[way].far < .02) && !page.errors.length; await leave(page);
  }
  // The browser stopped just after the last piece, with no time to put anything away.
  const cut = await visit({kept: {lanterns: 'hung'}, open: 'lanterns'}); await tells(cut, /hangs in a frame/); await wait(600); const said = await text(cut); lies['cut off'] = await eye.compare(bare, await desk(cut), {level: true}); ways['cut off'] = /hangs in a frame/.test(said) && !/unfinished/.test(said) && lies['cut off'].far < .02; await leave(cut);
  check(33, 'However it is finished and left, the picture is hung and the desk is clear', Object.values(ways).every(Boolean), {ways, lies});
}

async function twoTabs() {
  const pair = async (kept: VisitOptions['kept']) => { const one = await visit({kept, open: 'cottage'}), two = await arrive(browser, base, {context: one.context()}); await sit(two); await wait(200); await two.bringToFront(); return [one, two]; };
  // Started again in the other while a piece is in the hand here.
  { const [one, two] = await pair({cottage: 'started', lanterns: 'started'}); await one.bringToFront(); await sit(one); await wait(300); const [i] = await free(one), at = await where(one, i), others = await texts(one); await drag(one, at, [at[0] + 20, at[1] + 20], {drop: false});
    await two.bringToFront(); await button(two, 'Look at the lid').click(); await wait(1700); await button(two, 'Start again').click(); await wait(1700); await button(two, 'Tip them back in').click(); await wait(600); const fresh = await savedPuzzle(two, 'cottage');
    await one.bringToFront(); const held = (await places(one)).state; await one.mouse.up(); await wait(500); const now = await savedPuzzle(one, 'cottage'), here = (await places(one)).state;
    check(34, 'Started again in another tab: a piece in the hand is put down first, and then that tab’s pieces are here', changed(fresh.state, held).length > 150 && !changed(fresh.state, here).length && !changed(fresh.state, now.state).length && undisturbed(others, await texts(one), ['cottage']) && !one.errors.length && !two.errors.length, {held: changed(fresh.state, held).length, here: changed(fresh.state, here).length}); await leave(one); }
  // Finished in the other, and then hung there.
  { const [one, two] = await pair({cottage: 'nearly'}); await one.bringToFront(); await sit(one); await wait(300); await two.bringToFront(); for (let n = 0; n < 3; n++) { await two.mouse.dblclick(...await where(two, 199)); await wait(450); } const {state, scale} = await places(two), at = await where(two, 199), need = gap(state, 199, 198).map(v => v * scale / 100); await drag(two, at, [at[0] + need[0], at[1] + need[1]]); const done = await until(two, 'cottage', r => r.done);
    await one.bringToFront(); const from_ = await where(one, 199); await drag(one, from_, [from_[0] - 30, from_[1] - 20]); await one.waitForSelector('.puzzle-hang:not([hidden])', {timeout: 8000}).catch(() => {}); const offered = await one.locator('.puzzle-hang').isVisible();
    await two.bringToFront(); await two.waitForSelector('.puzzle-hang:not([hidden])', {timeout: 8000}); await button(two, 'Hang it on the wall').click(); await standing(two); await one.bringToFront(); if (offered) await button(one, 'Hang it on the wall').click(); await standing(one); await wait(400); const last = await savedPuzzle(one, 'cottage');
    check(35, 'Finished and hung in another tab: it is finished here too, and hung once', !!done?.done && offered && isComplete(last.state) && last.done === done.done && await leftOut(one) === null && /finished jigsaw of “The Lakeside Cottage” hangs/.test(await text(one)) && !one.errors.length && !two.errors.length); await leave(one); }
  // Gone further with there, and only looked at here.
  { const [one, two] = await pair({cottage: 'started'}); await one.bringToFront(); await sit(one); await wait(300); await two.bringToFront(); const list = await free(two); for (const i of list.slice(0, 3)) { const at = await where(two, i); await drag(two, at, [at[0] + 14, at[1] - 12]); await wait(150); } const theirs = await savedPuzzle(two, 'cottage'), further = changed(tipOut(9), theirs.state).length;
    await one.bringToFront(); await button(one, 'Step back').click(); await standing(one); const kept = await savedPuzzle(one, 'cottage'); await sit(one); await wait(300);
    check(36, 'Gone further with in another tab: getting up here takes nothing back', further >= 3 && !changed(theirs.state, kept.state).length && !changed(theirs.state, (await places(one)).state).length && !one.errors.length, {further, errors: one.errors}); await leave(one); }
  // Both in view at once, and here someone only looks: comes nearer, slides the table and gets up, or loads the page again. A box neither has opened before counts too.
  const costs: Record<string, {ok: boolean; taken?: boolean; rev?: number[]; moved?: number}> = {}; for (const [name, kept] of [['begun', {cottage: 'started'}], ['new', {}]] as const) {
    const one = await visit({kept, open: 'cottage'}); await sit(one); const two = await arrive(browser, base, {context: one.context()}); await sit(two); await wait(300);
    const look = async () => { await one.mouse.move(700, 420); for (let n = 0; n < 3; n++) await one.mouse.wheel(0, -200); await one.locator('[aria-label="Zoom out"]').click(); await wait(400); return (await places(one)).scale; };
    for (const way of ['got up', 'loaded again']) {
      const was = await sofar(two, 'cottage'), scale = await look(); if (way === 'got up') { await button(one, 'Step back').click(); await standing(one); } else { await one.reload(); await atDesk(one); }
      const looked = await sofar(two, 'cottage'), [i] = await free(two), at = await where(two, i); await drag(two, at, [at[0] + 16, at[1] - 14]); await wait(300); const now = await sofar(two, 'cottage'), here = (await places(two)).state;
      costs[`${name}, ${way}`] = {ok: looked.rev === was.rev && !!looked.view && Math.abs(looked.view.scale - scale) < .001 && oneMoved(was, now, i) && !changed(now.state, here).length, rev: [was.rev, looked.rev, now.rev], moved: changed(was.state, now.state).length};
      await sit(one); await wait(300); costs[`${name}, ${way}`].taken = !changed((await places(one)).state, now.state).length;
    }
    costs[`${name}, errors`] = {ok: !one.errors.length && !two.errors.length, taken: true}; await leave(one);
  }
  check(90, 'Only looked at in one tab: the other’s next piece stays where it is put, and the view is kept', Object.values(costs).every(c => c.ok && c.taken), costs);
  // A piece turned in both at the very same moment, over and over. Whichever is saved, both then have it, and the one that gave way takes nothing back.
  { const one = await visit({kept: {cottage: 'started'}, open: 'cottage'}), two = await arrive(browser, base, {context: one.context()}), tabs = [one, two], rounds = []; for (const [n, page] of tabs.entries()) { await sit(page); await page.focus('#puzzle-table canvas'); await page.keyboard.press('ArrowRight'); for (let k = 0; k < n * 3; k++) { await page.keyboard.press('ArrowDown'); await wait(80); } } await wait(400);
    for (let n = 0; n < 16; n++) {
      const was = await savedPuzzle(one, 'cottage'), at = Date.now() + 120; await Promise.all(tabs.map(page => page.evaluate(at => { const canvas = document.querySelector('#puzzle-table canvas'); if (!canvas) throw new Error('Missing puzzle canvas'); while (Date.now() < at); canvas.dispatchEvent(new KeyboardEvent('keydown', {key: 'r', bubbles: true, cancelable: true})); }, at)));
      let now = was, held: PuzzleState[] = []; for (let k = 0; k < 20 && !(now.rev > was.rev && held.every(state => !changed(state, now.state).length)); k++) { await wait(150); now = await savedPuzzle(one, 'cottage'); held = await Promise.all(tabs.map(async page => (await places(page)).state)); } rounds.push({alike: held.every(state => !changed(state, now.state).length), moved: changed(was.state, now.state).length, rev: now.rev - was.rev});
    }
    const {state} = await savedPuzzle(one, 'cottage'), after = []; for (const page of tabs) { await page.mouse.move(700, 420); await page.mouse.wheel(0, -300); await wait(200); await button(page, 'Step back').click(); await standing(page); after.push(changed(state, (await savedPuzzle(one, 'cottage')).state).length); }
    check(91, 'Turned in two tabs at the same moment: one is saved, both have it, and neither takes anything back by being looked at', rounds.every(r => r.alike && r.moved === 1 && r.rev === 1) && after.every(n => !n) && tabs.every(p => !p.errors.length), {rounds: rounds.filter(r => !r.alike || r.moved !== 1 || r.rev !== 1), after, errors: tabs.flatMap(p => p.errors)}); await leave(one); }
}

// ——— 37–47: the page round the table ———

async function pageRules() {
  const page = await visit({greeting: true, kept: {cottage: 'started'}, open: 'cottage', before: (page: Page) => page.addInitScript(() => {
    // Every note and brush of noise that is really started.
    window.struck = []; const {start} = AudioScheduledSourceNode.prototype; const {setValueAtTime} = AudioParam.prototype;
    AudioParam.prototype.setValueAtTime = function(value, time) { this.first ??= value; return setValueAtTime.call(this, value, time); };
    AudioScheduledSourceNode.prototype.start = function(...a) { window.struck.push(this instanceof OscillatorNode ? this.frequency.first ?? this.frequency.value : 'noise'); return start.apply(this, a); };
  })});
  const visible = (selector: string) => page.locator(selector).isVisible(), knock = (hz: number | 'noise') => typeof hz === 'number' && hz > 440 && hz < 464, tap = (hz: number | 'noise') => typeof hz === 'number' && hz > 190 && hz < 202;
  const title = await visible('.scene-caption h1'); await sit(page); await wait(400);
  const hidden = await Promise.all(['.scene-caption h1', '.topbar', '.live-status', '.conditions', '#walk-help-button', '#keep-button', '#follow-button', '#arrival-button', '#seat-button', '#welcome'].map(visible)), left = await Promise.all(['#sound-button', '#pause-button', '#fullscreen-button'].map(visible)), inert = await page.evaluate(() => window.__space.captureKind);
  check(37, 'At the table the page’s titles and other controls are gone. Sound, pause and fullscreen are not', title && hidden.every(v => !v) && left.every(Boolean) && inert === null, {hidden, left});
  check(38, 'The page is described as the table, and nothing in the room is claimed', /^At the study desk, leaning over the jigsaw table\./.test((await text(page)).replace('Private light study. ', '')) && /Press Step back to return to the room\.$/.test(await text(page)) && !/lamp|window|rug/.test(await text(page)), await text(page));
  // Sound: nothing until it is asked for, then a tap for putting down and a knock for a join.
  const [quiet] = await free(page); let at = await where(page, quiet); await drag(page, at, [at[0] + 14, at[1] + 10]); await wait(200); const silent = await page.evaluate(() => window.struck.length);
  await page.click('#sound-button'); await page.waitForFunction(() => document.querySelector('#sound-button')?.getAttribute('aria-pressed') === 'true'); await wait(300); await page.evaluate(() => { window.struck.length = 0; });
  at = await where(page, quiet); await drag(page, at, [at[0] - 14, at[1] - 10]); await wait(250); const rest = await page.evaluate(() => window.struck.splice(0));
  const [a, b] = await neighbours(page); for (let n = 0; n < 4; n++) { const {state} = await places(page); if (state.pieces[a].turn === state.pieces[b].turn) break; await page.mouse.dblclick(...await where(page, a)); await wait(450); }
  await page.evaluate(() => { window.struck.length = 0; }); const {state, scale} = await places(page), need = gap(state, a, b).map(v => v * scale / 100); at = await where(page, a); await drag(page, at, [at[0] + need[0], at[1] + need[1]]); await wait(250); const join = await page.evaluate(() => window.struck.splice(0));
  check(39, 'With sound on, putting down taps and joining knocks. Without, nothing sounds', silent === 0 && rest.some(tap) && !rest.some(knock) && join.some(knock), {silent, rest, join});
  // Pause holds the view, not the puzzle.
  await page.click('#pause-button'); await wait(300); const paused = await page.getAttribute('#pause-button', 'aria-pressed') === 'true', was = await savedPuzzle(page, 'cottage'), [i] = await free(page, [a, b]); at = await where(page, i); await drag(page, at, [at[0] + 12, at[1] + 14]); const now = await until(page, 'cottage', r => r.rev > was.rev); await page.click('#pause-button');
  check(40, 'Pieces can be moved while the view is paused', paused && oneMoved(was, now, i), {paused});
  await button(page, 'Choose another box').click(); await wait(700); const lids: Record<string, number> = {}; for (const light of ['day', 'dusk', 'night', 'rain']) { await lit(page, light); await wait(2500); const r = await box(page, 'cottage').locator('.puzzle-lid').boundingBox(); if (!r) throw new Error('Missing puzzle lid'); lids[light] = (await eye.tone(await shot(page, {x: r.x + 14, y: r.y + r.height - 22, width: r.width - 28, height: 14}))).light; }
  check(41, 'The lids take the light of the room', lids.night < lids.day * .9 && lids.dusk < lids.day && lids.rain < lids.day - 2, lids);
  // Keys at the table never walk.
  const stood = await pose(page), satAt = await page.evaluate(() => document.timeline.currentTime); await page.keyboard.press('Escape'); await standing(page); await wait(300); const greeted = await page.evaluate(satAt => document.querySelector('#welcome')?.getAnimations().some(a => typeof a.startTime === 'number' && typeof satAt === 'number' && a.startTime > satAt), satAt); await sit(page); const walk = async () => { for (const key of ['w', 'ArrowUp', 'a', 'ArrowLeft']) { await page.keyboard.down(key); await wait(180); await page.keyboard.up(key); } await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }); await page.keyboard.down('w'); await wait(300); await page.keyboard.up('w'); }; await walk(); const still = await pose(page) === stood && await page.evaluate(() => window.__space.sitting) === 'table'; await page.keyboard.press('Escape'); await standing(page); await walk(); const walked = await pose(page) !== stood;
  check(42, 'Keys that walk do not while they sit, and nobody is greeted again on getting up', still && walked && !greeted && !page.errors.length, {still, walked, greeted, errors: page.errors}); await leave(page);

  // The ring: for whoever uses keys, and not for whoever points.
  const other = await visit({kept: {cottage: 'started'}, open: 'cottage'}), ring = () => other.evaluate(() => getComputedStyle(document.querySelector('#puzzle-table') ?? (() => {throw new Error('No puzzle table');})(), '::after').content === '""'); await sit(other, 'mouse'); await wait(300); const byMouse = await ring(); await other.keyboard.press('ArrowRight'); const byKey = await ring(); const spot = await where(other, (await free(other))[0]); await other.mouse.click(...spot); const pointed = await ring(); await other.keyboard.press('Escape'); await standing(other); await wait(1700); await sit(other, 'keys'); await wait(200); const byEnter = await ring();
  const speaks = await other.evaluate(() => { const s = document.querySelector('#puzzle-table [role=status]'); return !!s && !s.closest('[inert],[hidden]') && s.checkVisibility(); });
  check(43, 'The ring round the table is there for keys, not for the mouse, and its voice can be heard', !byMouse && byKey && !pointed && byEnter && speaks, {byMouse, byKey, pointed, byEnter, speaks}); await leave(other);

  // Sent across the room by a tap, and then sat down.
  const walker = await visit({touch: true, place: {...AT_DESK, position: [14.3, 1.6], yaw: .4, pitch: -.5}}); await walker.touchscreen.tap(720, 660); const going = await walker.waitForFunction(() => window.__space.route, null, {timeout: 2000}).then(() => true, () => false); await walker.tap('#seat-button'); const sat = await pose(walker); await usable(walker); await wait(400); await walker.keyboard.press('Escape'); await standing(walker); await wait(900);
  const [x, y] = JSON.parse(sat).position, end = JSON.parse(await pose(walker)).position;
  check(44, 'Sitting down ends a walk that was under way', going && Math.hypot(end[0] - x, end[1] - y) < .06 && !walker.errors.length, {going, x, y, end}); await leave(walker);

  // Frames made slow enough for the lighter tier, for longer than it takes to be given it. The same frames then cost it on their feet.
  const slow = await visit({tier: null, kept: {cottage: 'started'}, open: 'cottage'}), tierNow = () => slow.evaluate(() => window.__space.meter.tier); await sit(slow); const tier = await tierNow(), unlocked = !await slow.evaluate(() => window.__space.meter.locked);
  await slow.evaluate(() => { window.gaps = []; let last = 0; const drag = (t: number) => { if (last) window.gaps.push(t - last); last = t; for (const end = performance.now() + 70; performance.now() < end;) ; requestAnimationFrame(drag); }; requestAnimationFrame(drag); });
  await wait(9000); const seatedTier = await tierNow(), gap_ = await slow.evaluate(() => window.gaps.sort((a, b) => a - b)[window.gaps.length >> 1]); await slow.keyboard.press('Escape'); await slow.waitForFunction(() => !window.__space.sitting, null, {timeout: 60000}); const stepped = await slow.waitForFunction(was => window.__space.meter.tier !== was, tier, {timeout: 30000}).then(() => true, () => false);
  check(46, 'Slow frames at the table do not lower the quality of the room, though the same frames do once they stand', unlocked && gap_ > 45 && seatedTier === tier && stepped, {tier, unlocked, gap: Math.round(gap_), seatedTier, stepped}); await leave(slow);

  const notes = await visit({kept: {cottage: 'started', lanterns: 'hung'}, open: 'cottage'}), all = await texts(notes); await notes.click('#notes-button'); await notes.waitForSelector('#notes-dialog[open]'); const says = await notes.innerText('#notes-dialog'), forget = notes.locator('#notes-dialog button').filter({hasText: /Forget visit memory/i}); const placed = await notes.evaluate(key => localStorage.getItem(key), PLACE); await forget.click(); await wait(400); const place = await notes.evaluate(key => localStorage.getItem(key), PLACE), offers = await notes.textContent('#forget-visits');
  check(47, 'Forget visit memory says it leaves puzzles alone, and does', /Puzzles, your map and your bag are kept separately\./.test(says) && undisturbed(all, await texts(notes)) && await leftOut(notes) === 'cottage' && !!placed && place === null && offers === 'Undo', {placed: !!placed, place, offers}); await leave(notes);
}

// Step back, tapped over and over: the visitor gets up, and the page's own buttons come back while the finger is still tapping there.
async function gettingUp() {
  const jobs = WINDOWS.flatMap(size => ['the table', 'the boxes'].flatMap(where_ => [10, 22, 30].map(r => ({size, where_, r})))), wrong: Record<string, object> = {}; let runs = 0, fewest = Infinity;
  await Promise.all([0, 1, 2, 3].map(async () => { for (let job; (job = jobs.shift());) {
    const {size: [width, height], where_, r} = job, page = await visit({width, height, touch: true, kept: {cottage: 'started'}, open: where_ === 'the table' ? 'cottage' : null}), hand = await fingers(page), stood = await pose(page);
    await page.evaluate(() => { const button = document.querySelector<HTMLElement>('#seat-button'); if (!button) throw new Error('Missing element ' + '#seat-button'); button.click(); }); await usable(page); await page.waitForFunction(() => window.__space.jigsawTable?.arrived); await wait(300);
    await page.evaluate(() => { window.pressed = []; document.addEventListener('click', e => { if (!(e.target instanceof Element)) return; const b = e.target.closest('button, a'); if (b && b.textContent.trim() !== 'Step back') window.pressed.push(b.id || b.textContent.trim()); }, true); });
    const q = await button(page, 'Step back').boundingBox(); if (!q) throw new Error('Missing Step back button'); const at = [q.x + q.width / 2, q.y + q.height / 2], toast = await page.textContent('#toast'); let after = 0; const until_ = Date.now() + 25000;
    while (after < 12 && Date.now() < until_) { await hand.tap(at, r, 30); await wait(90); if (await page.evaluate(() => window.__space.sitting === null)) after++; }
    const seen = await page.evaluate(([x, y]) => { const spot = (document.querySelector('#seat-spot') ?? (() => { throw new Error('Missing element ' + '#seat-spot'); })()).getBoundingClientRect(), box = (document.querySelector('#seat-button') ?? (() => { throw new Error('Missing element ' + '#seat-button'); })()).getBoundingClientRect(); return {pressed: window.pressed, risen: document.body.classList.contains('risen'), clear: spot.width > 0 && box.width > 0 && (box.bottom <= spot.top + 1 || box.left >= spot.right), under: document.elementFromPoint(x, y)?.id, toast: document.querySelector('#toast')?.textContent}; }, at), moved = await pose(page) !== stood;
    await page.evaluate(() => { const s = window.__space; s.state = {...s.state, position: [s.state.position[0], s.state.position[1] + .1]}; }); await wait(1200); const settled = await page.evaluate(() => !document.body.classList.contains('risen') && document.querySelector<HTMLElement>('#seat-spot')?.hidden);
    runs++; fewest = Math.min(fewest, after); if (after < 12 || seen.pressed.length || !seen.risen || !seen.clear || seen.under !== 'seat-spot' || seen.toast !== toast || moved || !settled || page.errors.length) wrong[`${width}×${height}, ${r} px, from ${where_}`] = {...seen, after, moved, settled, errors: page.errors}; await leave(page);
  } }));
  measured.gettingUp = {runs, tapsOnceUp: fewest};
  check(45, 'A run of taps on Step back presses nothing else as the page’s buttons return, in any window, and the footer keeps clear until they walk', runs === 60 && !Object.keys(wrong).length, Object.keys(wrong).length ? wrong : measured.gettingUp);
}

// ——— 48–51: reduced motion, from the start and part way ———

async function motion() {
  const still = await visit({still: true, kept: {cottage: 'started'}, open: 'cottage'}), cam = (page: Page) => page.evaluate(() => { window.cam = []; if (window.watching) return; window.watching = true; const {camera} = window.__space, step = () => { const at = [...camera.position.toArray(), camera.rotation.x, camera.rotation.y, camera.fov].map(v => v.toFixed(3)).join(); if (window.cam.at(-1) !== at) window.cam.push(at); requestAnimationFrame(step); }; step(); }), stops = (page: Page) => page.evaluate(() => window.cam.length);
  await cam(still); await sit(still); const there = await stops(still); await cam(still); await still.keyboard.press('Escape'); await standing(still); await wait(200); const back = await stops(still);
  check(48, 'With reduced motion the camera is here or there, and never between', there > 0 && there <= 3 && back > 0 && back <= 3, {there, back}); await leave(still);

  const jobs: {on: boolean; ms: number; when: 'sitting' | 'standing' | 'hanging'}[] = []; for (const on of [true, false]) { for (const ms of [0, 200, 450, 800, 1100, 1700, 2100, 2600, 3000, 3300]) jobs.push({on, ms, when: 'sitting'}); for (const ms of [0, 100, 250, 500, 900, 1300, 1900, 2600]) jobs.push({on, ms, when: 'standing'}); for (const ms of [0, 200, 600, 1200, 1900, 2500, 3200, 4000, 4600, 5400]) jobs.push({on, ms, when: 'hanging'}); }
  const wrong: Record<string, string[]> = {sitting: [], standing: [], hanging: []}, tried = {sitting: 0, standing: 0, hanging: 0};
  await Promise.all([0, 1, 2, 3].map(async () => { for (let job; (job = jobs.shift());) {
    const {on, ms, when} = job, page = await visit({kept: {cottage: when === 'hanging' ? {state: whole(), done: null} : 'started'}, open: 'cottage', still: !on}), flip = (value: boolean) => page.emulateMedia({reducedMotion: value ? 'reduce' : 'no-preference'}), stood = await pose(page); tried[when]++;
    try {
      let places_ = 0; if (when === 'sitting') { await page.focus('#seat-button'); await page.keyboard.press('Enter'); await wait(ms); await flip(on); await cam(page); await usable(page); await page.waitForFunction(() => window.__space.jigsawTable?.arrived); await wait(120); places_ = await stops(page);
        const was = await savedPuzzle(page, 'cottage'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space'); await wait(200); if (changed(was.state, (await savedPuzzle(page, 'cottage')).state).length !== 1) throw new Error('the keys do nothing'); await page.keyboard.press('Escape'); await standing(page); }
      else { await sit(page, 'keys'); if (when === 'hanging') { await page.waitForSelector('.puzzle-hang:not([hidden])', {timeout: 9000}); await wait(100); await page.keyboard.press('Enter'); } else await page.keyboard.press('Escape'); await wait(ms); await flip(on); await cam(page); await standing(page); await wait(150); places_ = await stops(page); }
      const f = await focused(page), copies = await page.evaluate(() => document.querySelectorAll('#world canvas').length); if (on && places_ > 4) throw new Error(`the camera went on through ${places_} places`); if (f.name !== 'Sit at the desk' || !f.seen) throw new Error(`focus on ${f.name}`); if (copies !== 3) throw new Error('a copy of the view is left'); if (await pose(page) !== stood) throw new Error('not where they stood'); if (page.errors.length) throw new Error(page.errors[0]);
      if (when === 'hanging' && (await savedPuzzle(page, 'cottage')).done === null) throw new Error('not hung');
    } catch (error) { wrong[when].push(`${on ? 'on' : 'off'} ${ms} ms in: ${(error instanceof Error ? error.message : String(error)).split('\n')[0]}`); }
    await leave(page); } }));
  check(49, 'Reduced motion asked for or let go part way into sitting down holds at once, and the table can be used', tried.sitting === 20 && !wrong.sitting.length, wrong.sitting); check(50, 'And part way into getting up', tried.standing === 16 && !wrong.standing.length, wrong.standing); check(51, 'And on the way to the wall', tried.hanging === 20 && !wrong.hanging.length, wrong.hanging);
}

// ——— 52–54: every size of window ———

const SIZES = [[1440, 900], [768, 1024], [390, 844], [844, 390], [740, 280], [427, 240], [480, 270], [320, 480], [320, 331], [568, 320], [401, 334], [399, 334], [479, 399], [477, 399], [360, 375], [601, 540], [412, 430]];
// With only so many of the boxes ready. The page is given the same file with other flags.
const boxesReady = (count: number) => async (page: Page, context: BrowserContext) => context.route('**/shared/lakeside-puzzles.js', async route => { const reply = await route.fetch(); let n = 0; await route.fulfill({response: reply, body: (await reply.text()).replace(/ready: (true|false)/g, () => `ready: ${n++ < count}`)}); });
async function shelf({width, height, state, boxes = 3, touch = true}: {width: number; height: number; state: string; boxes?: number; touch?: boolean}) {
  const page = await visit({width, height, touch, still: true, kept: state === 'closed' ? {} : Object.fromEntries(ids.slice(0, boxes).map((id, n) => [id, state === 'finished' ? 'hung' : {state: tipOut(5 + n), done: null}])), before: boxes < 3 ? boxesReady(boxes) : undefined});
  await page.evaluate(() => { const button = document.querySelector<HTMLElement>('#seat-button'); if (!button) throw new Error('Missing element ' + '#seat-button'); button.click(); }); await usable(page); await page.waitForSelector('.puzzle-box'); await wait(500); return page;
}
async function layouts() {
  const wrong: Record<string, string[]> = {}, scrolls = new Set<string>(); let judged = 0;
  await Promise.all([1, 2, 3].flatMap(boxes => ['closed', 'started', 'finished'].map(async state => {
    const page = await shelf({width: 390, height: 844, state, boxes});
    for (const [width, height] of SIZES) {
      await page.setViewportSize({width, height}); await wait(420);
      const found = await page.evaluate(async state => {
        type Area = readonly [number, number, number, number]; type Region = [string, Area, number?];
        const out: string[] = [], R = (e: Element | Range | null) => { if (!e) throw new Error('Missing puzzle bounds'); const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom] as const; }, T = (e: Element | null) => { if (!e) throw new Error('Missing puzzle text'); const range = document.createRange(); range.selectNodeContents(e); return R(range); }, sleep = (ms: number) => new Promise(done => setTimeout(done, ms));
        const over = (a: Area, b: Area, m = .5) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > m && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > m, all = [...document.querySelectorAll<HTMLElement>('.puzzle-box')], answer = (name: string) => [...document.querySelectorAll<HTMLElement>('.puzzle-actions button')].find(n => n.textContent === name);
        const page = () => ['sound', 'pause', 'fullscreen'].map(k => document.querySelector(`#${k}-button`)).map((e): Region => {if (!e) throw new Error('Missing page control'); return [e.id, R(e)];}), shelf = document.querySelector('.puzzle-shelf'); if (!shelf) throw new Error('Missing shelf'); const clip = R(shelf), scrolls = shelf.scrollHeight > shelf.clientHeight && getComputedStyle(shelf).overflowY === 'auto';
        // A turned lid's bounds are larger than it is, so over words only what is really drawn there counts.
        const covers = (x: Region, y: Region) => { const word = [x, y].find(v => /^label/.test(v[0])), lid = [x, y].find(v => /^(lid|tray)\d/.test(v[0])); if (!word || !lid || lid[2] === undefined) return true; const body = all[lid[2]].querySelector('.puzzle-body'), q = word[1]; if (!body) throw new Error('Missing puzzle body'); for (let v = q[1] + 1; v < q[3]; v++) for (let u = q[0] + 1; u < q[2]; u += 2) if (document.elementsFromPoint(u, v).some(n => body.contains(n))) return true; return false; };
        const judge = (what: string, list: Region[]) => { for (const [k, q] of list) if (q[0] < -.5 || q[1] < -.5 || q[2] > innerWidth + .5 || q[3] > innerHeight + .5) out.push(`${what}: ${k} is out of view`); for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) if ((list[i][2] !== list[j][2] || list[i][2] === undefined) && over(list[i][1], list[j][1]) && covers(list[i], list[j])) out.push(`${what}: ${list[i][0]} over ${list[j][0]}`); };
        const cut = (e: Element) => { const t = T(e.querySelector('.puzzle-name>:first-child')), q = R(e.querySelector('.puzzle-name')); return t[2] - t[0] > q[2] - q[0] + .5 || t[3] > q[3] + 3; }, small = (what: string, q: Area) => { if (q[2] - q[0] < 43.9 || q[3] - q[1] < 43.9) out.push(`${what} is a small target`); };
        const boxes = all.flatMap((e, i): Region[] => [[`lid${i}`, R(e.querySelector('.puzzle-lid')), i], [`tray${i}`, R(e.querySelector('.puzzle-body')), i], [`label${i}`, T(e.querySelector('em')), i]]), step = [...document.querySelectorAll('.puzzle-tools button')].filter(e => e.checkVisibility()).map((e): Region => [e.textContent, R(e)]);
        const inside = scrolls ? boxes.filter(b => b[1][3] <= clip[3] && b[1][1] >= clip[1]) : boxes;
        judge('boxes', [...inside, ...step, ['the line', T(document.querySelector('.puzzle-line'))], ...page()]); if (!scrolls) for (const [k, q] of boxes) if (q[0] < clip[0] - .5 || q[1] < clip[1] - .5 || q[2] > clip[2] + .5 || q[3] > clip[3] + .5) out.push(`boxes: ${k} is cut off`);
        all.forEach((e, i) => { if (cut(e)) out.push(`the title of box ${i} is cut`); small(`box ${i}`, R(e)); }); for (const [k, q] of [...step, ...page()]) small(k, q);
        const seats = all.map(R);
        for (const e of all) {
          e.click(); await sleep(20); const lid = document.querySelector('.puzzle-sheet .puzzle-lid'); if (!lid) throw new Error('Missing sheet lid');
          const look = (what: string) => { judge(what, [['the lid', R(lid)], ...(document.querySelector<HTMLElement>('.puzzle-sheet h3')?.hidden ? [] : [['the question', T(document.querySelector('.puzzle-sheet h3'))] satisfies Region]), ...[...document.querySelectorAll<HTMLElement>('.puzzle-actions button')].map((b): Region => [b.textContent, R(b)]), ...page()]); for (const b of document.querySelectorAll<HTMLElement>('.puzzle-actions button')) { const q = R(b), t = T(b); small(`${what}: ${b.textContent}`, q); if (t[0] < q[0] + 2 || t[2] > q[2] - 2) out.push(`${what}: ${b.textContent} is cut`); } if (cut(lid)) out.push(`${what}: its title is cut`); };
          look('lid'); const again = answer('Start again');
          if (again) { const a = R(again); seats.forEach((q, j) => { if (over([Math.max(q[0], clip[0]), Math.max(q[1], clip[1]), Math.min(q[2], clip[2]), Math.min(q[3], clip[3])], a, 0)) out.push(`Start again lies where box ${j} was`); }); if (state === 'started') { await sleep(560); again.click(); await sleep(20); look('question'); const tip = answer('Tip them back in'); if (!tip) out.push('there is no question'); else if (over(a, R(tip), 0)) out.push('Tip them back in lies where Start again was'); answer('Leave them as they are')?.focus(); (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); } }
          (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); await sleep(20);
        }
        return {out, scrolls};
      }, state);
      judged++; if (found.scrolls) scrolls.add(`${boxes} at ${width}×${height}`); if (found.out.length) wrong[`${boxes} ${state} at ${width}×${height}`] = [...new Set(found.out)];
    }
    if (page.errors.length) wrong[`${boxes} ${state}`] = page.errors; await leave(page);
  })));
  measured.layouts = {judged, scrolls: [...scrolls]};
  check(52, 'With one, two or three boxes, in every window, all is in view, nothing covers anything, and every target is 44 px', judged === SIZES.length * 9 && !Object.keys(wrong).length, Object.keys(wrong).length ? wrong : {judged, scrolls: [...scrolls]});
  check(53, 'Only three boxes in the smallest windows have to be scrolled', scrolls.size > 0 && [...scrolls].every(s => s.startsWith('3 ') && Math.min(...s.split(' ').slice(-1)[0].split('×').map(Number)) <= 400), [...scrolls]);
  // The table's own buttons, with a puzzle on it.
  const bad = []; for (const [width, height] of SIZES) { const page = await visit({width, height, touch: width < 1000, still: true, kept: {cottage: 'started'}, open: 'cottage'}); await page.evaluate(() => { const button = document.querySelector<HTMLElement>('#seat-button'); if (!button) throw new Error('Missing element ' + '#seat-button'); button.click(); }); await usable(page); await wait(250);
    bad.push(...(await page.evaluate(() => { const out = [], list = [...document.querySelectorAll('.puzzle-tools button, #sound-button, #pause-button, #fullscreen-button, .puzzle-rest')].filter(e => e.checkVisibility()).map(e => { const q = e.getBoundingClientRect(); return [e.textContent.trim() || e.id, q.left, q.top, q.right, q.bottom] as const; }); if (list.length < 9) out.push(`only ${list.length} buttons`); for (const [i, a] of list.entries()) { if (a[1] < 0 || a[2] < 0 || a[3] > innerWidth + 8 || a[4] > innerHeight + .5) out.push(`${a[0]} is out of view`); if (a[3] - a[1] < 43.9 || a[4] - a[2] < 43.9) out.push(`${a[0]} is a small target`); for (const b of list.slice(0, i)) if (Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > .5 && Math.min(a[4], b[4]) - Math.max(a[2], b[2]) > .5) out.push(`${a[0]} over ${b[0]}`); } return out; })).map(t => `${width}×${height}: ${t}`)); await leave(page); }
  check(54, 'With a puzzle on the table its buttons keep clear of the page’s, at every size', !bad.length, bad);
}

// ——— 55–58: runs of presses by a real finger ———

function stateOf(raw: string | null, id: string): PuzzleState {
  if (!raw) throw new Error('No saved pieces for ' + id);
  const game = unpack(JSON.parse(raw), id);
  if (!game) throw new Error('Unreadable pieces for ' + id);
  return game.state;
}
async function presses() {
  const jobs = WINDOWS.flatMap(size => ['finished', 'started'].flatMap(state => [10, 22, 30].map(r => ({size, state, r})))), wrong: Record<string, string[]> = {tipped: [], left: [], pressed: [], errors: []}; let runs = 0, lids = 0, meant = 0;
  // Eighteen at work, but only three being opened at once: a server asked for all of them together keeps some waiting too long.
  const doors = [0, 1, 2].map(() => Promise.resolve()); let door = 0; const turn = <T>(open: () => Promise<T>) => { const k = door++ % doors.length, mine = doors[k].then(open); doors[k] = mine.then(() => {}, () => {}); return mine; };
  await Promise.all(Array.from({length: 18}, async () => { for (let job; (job = jobs.shift());) {
    const {size: [width, height], state, r} = job, page = await turn(() => shelf({width, height, state})), hand = await fingers(page), tag = `${width}×${height} ${state} ${r} px`, was = await texts(page);
    await page.evaluate(() => { window.kept = Object.entries(localStorage).filter(([key]) => key.includes('jigsaw')); window.lefts = 0; window.others = []; const table = window.spaceFeature('jigsawTable'); table.onLeave = () => { window.lefts++; }; document.addEventListener('click', e => { if (!(e.target instanceof Element)) return; const b = e.target.closest('button, a'); if (b && !b.closest('#puzzle-table')) window.others.push(b.id || b.textContent.trim()); }, true); });
    // The boxes again, everything as it was, and nothing pressed for longer than any rule remembers.
    const reset = async (i: number | null = null, ask = false) => { await page.evaluate(async ([i, ask]) => { const table = window.spaceFeature('jigsawTable'); while (table.back()) ; if (!table.boxes.shown) table.showBoxes(); for (const [key, value] of window.kept) localStorage.setItem(key, value); table.memory.revs.clear(); window.lefts = 0; window.others.length = 0; if (i !== null) { document.querySelectorAll<HTMLElement>('.puzzle-box')[i].click(); if (ask) { await new Promise(done => setTimeout(done, 560)); const again = [...document.querySelectorAll<HTMLElement>('.puzzle-actions button')].find(b => b.textContent === 'Start again'); if (!again) throw new Error('No Start again button'); again.click(); } } }, [i, ask] as const); await wait(1650); };
    const R = (what: number | string) => page.evaluate(what => { const e = typeof what === 'number' ? document.querySelectorAll<HTMLElement>('.puzzle-box')[what] : [...document.querySelectorAll('.puzzle-tools button, .puzzle-actions button')].find(e => e.textContent === what && e.checkVisibility()); if (!e) throw new Error('Missing puzzle control ' + what); const q = e.getBoundingClientRect(), clip = e.closest('.puzzle-shelf')?.getBoundingClientRect(); return [q.left, Math.max(q.top, clip?.top ?? 0), q.right, Math.min(q.bottom, clip?.bottom ?? 1e9)]; }, what), mid = (q: number[]) => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], near = (q: number[], to: number[]) => [0, 1].map(k => Math.min(Math.max(to[k], q[k] + 3), q[k + 2] - 3));
    await reset(0); const again = await R('Start again'); let tip = null; if (state === 'started') { await reset(0, true); tip = await R('Tip them back in'); } await reset(); const boxes = [await R(0), await R(1), await R(2)], step = await R('Step back');
    // [name, the lid to raise first, whether to ask, where to press, whose pieces it may tip out]
    type TouchPlan = [name: string, lid: number|null, ask: boolean, at: number[], own: number|null];
    const plan: TouchPlan[] = [...boxes.flatMap((q, i): TouchPlan[] => q[3] - q[1] > 8 ? [[`box ${i} nearest Start again`, null, false, near(q, mid(again)), null], ...(tip ? [[`box ${i} nearest Tip them back in`, null, false, near(q, mid(tip)), null]] satisfies TouchPlan[] : [])] : []), ['Step back', null, false, mid(step), null], ['the corner of Step back', null, false, near(step, mid(again)), null], ['where Step back is, a lid up', 0, false, mid(step), null], ['Start again', 1, false, mid(again), state === 'finished' ? 1 : null], ...(tip ? [['Start again nearest Tip them back in', 1, false, near(again, mid(tip)), null], ['Tip them back in', 1, true, mid(tip), 1], ['where Tip them back in will be', 1, false, mid(tip), null]] satisfies TouchPlan[] : [])];
    for (const [name, lid, ask, at, own] of plan) for (const gap of [560, 700, 1150]) {
      await reset(lid, ask); for (let k = 0; k < 5; k++) { await hand.tap([at[0] + (k ? k % 2 ? 3 : -3 : 0), at[1]], r); await wait(gap); }
      const now = await texts(page), moved = now.map((t, i) => t === was[i] ? 0 : changed(stateOf(was[i], ids[i]), stateOf(t, ids[i])).length); runs++; if (lid !== null) lids++;
      if (own !== null && moved[own] > 20) meant++; const lost = moved.flatMap((n, i) => i !== own && n > 20 ? [ids[i]] : []); if (lost.length) wrong.tipped.push(`${tag}, ${name}, every ${gap} ms: ${lost}`);
      const {lefts, others} = await page.evaluate(() => ({lefts: window.lefts, others: window.others.slice()})); if (lefts && lid !== null) wrong.left.push(`${tag}, ${name}, every ${gap} ms`); if (others.length) wrong.pressed.push(`${tag}, ${name}: ${others}`);
    }
    if (page.errors.length) wrong.errors.push(`${tag}: ${page.errors[0]}`); await leave(page);
  } }));
  // A second press where Put it down was may land on Step back, which loses nothing.
  measured.presses = {runs, meant, onLids: lids, gotUp: wrong.left.length};
  check(55, 'Five taps in one place never tip out pieces nobody asked to tip out', runs > 1500 && !wrong.tipped.length, wrong.tipped.length ? wrong.tipped : {runs, meant}); check(56, 'Where they should tip pieces out, they do', meant > 100, {meant}); check(57, 'Nor do they press anything of the page behind the table', !wrong.pressed.length, wrong.pressed.length ? wrong.pressed : `${wrong.left.length} of the ${lids} runs on a raised lid got the visitor up, which loses nothing. The other ${runs - lids} were on boxes and on Step back`);
  check(87, 'No errors on any of those pages', !wrong.errors.length, wrong.errors);
  // Hang it on the wall, by a run: once, and then nothing where the page's buttons come back.
  const bad: string[] = [], hangs = WINDOWS.flatMap(size => [10, 30].map(r => ({size, r}))); await Promise.all([0, 1, 2, 3, 4].map(async () => { for (let next; (next = hangs.shift());) { const {size: [width, height], r} = next; const page = await visit({width, height, touch: true, kept: {cottage: {state: whole(), done: null}, lanterns: 'hung'}, open: 'cottage'}), hand = await fingers(page), stood = await pose(page); await page.evaluate(() => { const button = document.querySelector<HTMLElement>('#seat-button'); if (!button) throw new Error('Missing element ' + '#seat-button'); button.click(); }); await page.waitForSelector('.puzzle-hang:not([hidden])', {timeout: 15000}); await wait(700); await page.evaluate(() => { window.others = []; document.addEventListener('click', e => { if (!(e.target instanceof Element)) return; const b = e.target.closest('button, a'); if (b && !b.closest('#puzzle-table')) window.others.push(b.id || b.textContent.trim()); }, true); }); const q = await button(page, 'Hang it on the wall').boundingBox(); if (!q) throw new Error('No hanging control'); for (let n = 0; n < 22; n++) { await hand.tap([q.x + q.width / 2, q.y + q.height / 2], r, 30); await wait(270); } const others = await page.evaluate(() => window.others), up = await page.evaluate(() => window.__space.sitting === null); if (others.length || !up || await pose(page) !== stood || !(await savedPuzzle(page, 'cottage')).done || await leftOut(page) !== null || !/The Lakeside Cottage” (and|hang)/.test(await text(page))) bad.push(`${width}×${height} ${r} px: ${others.join() || (up ? 'moved, or not hung' : 'still sitting')}`); await leave(page); } }));
  check(58, 'A run of taps on Hang it on the wall hangs it, and presses nothing else', !bad.length, bad);
}

// ——— 59–70: when things fail ———

async function failures() {
  const refuse = (pattern: string | RegExp) => async (page: Page) => page.route(pattern, route => route.abort()), toast = (page: Page) => page.textContent('#toast');
  const shutOut = async (page: VisitPage, stood: string, expected: number) => { await page.waitForFunction(() => !window.__space.sitting, null, {timeout: 15000}); await wait(400); const f = await focused(page); return {ok: await pose(page) === stood && !await page.locator('#seat-button').isVisible() && await page.evaluate(() => document.querySelector<HTMLElement>('#puzzle-table')?.hidden) && await toast(page) === 'The puzzle is unavailable.' && f.seen && page.errors.length <= expected, focus: f.name, toast: await toast(page)}; };
  { const page = await visit({kept: {cottage: 'started'}, open: 'cottage', before: refuse('**/jigsaw/index.js')}), stood = await pose(page), kept = await texts(page); await page.click('#seat-button'); const r = await shutOut(page, stood, 0); await page.reload(); await atDesk(page); check(59, 'The puzzle code will not load: back in the room, a short message, no button for this visit', r.ok && undisturbed(kept, await texts(page)) && await page.locator('#seat-button').isVisible(), r); await leave(page); }
  { const page = await visit({kept: {cottage: 'started'}, open: 'cottage'}), stood = await pose(page); await sit(page); const [i] = await free(page), at = await where(page, i), was = await savedPuzzle(page, 'cottage'); await drag(page, at, [at[0] + 22, at[1] + 18], {drop: false}); await page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = () => { throw new Error('lost'); }; }); await page.mouse.move(at[0] + 30, at[1] + 18); const r = await shutOut(page, stood, 0), now = await savedPuzzle(page, 'cottage'); await page.mouse.up(); check(60, 'It fails while running: the same, and the piece in the hand is saved where it was', r.ok && oneMoved(was, now, i), r); await leave(page); }
  { let refused = true; const page = await visit({kept: {lanterns: 'started'}, before: (page: Page) => page.route(/sealed-sea\.webp/, route => refused ? route.abort() : route.continue())}); await sit(page); await wait(300); const kept = await texts(page); await box(page, 'sealed-sea').click(); await wait(600); await button(page, 'Open this box').click(); await wait(900); const said = await page.locator('.puzzle-said').textContent(), closed = await page.evaluate(() => window.__space.jigsawTable?.puzzle === null), nothing = undisturbed(kept, await texts(page)); refused = false; await button(page, 'Open this box').click(); const opened = await page.waitForFunction(() => window.__space.jigsawTable?.puzzle?.id === 'sealed-sea', null, {timeout: 8000}).then(() => true, () => false);
    check(61, 'A full picture will not load: “This box won’t open just now.” and it can be tried again', said === "This box won't open just now." && closed && nothing && opened && !page.errors.length, {said, closed, nothing, opened}); await leave(page); }
  { let refused = true; const page = await visit({kept: {cottage: 'started'}, open: 'cottage', before: (page: Page) => page.route(/cottage\.webp/, route => refused ? route.abort() : route.continue())}); await page.click('#seat-button'); await usable(page); await wait(400); const said = await line(page), shown = await page.locator('.puzzle-box').count(), out = await leftOut(page); refused = false; await page.keyboard.press('Escape'); await standing(page); await sit(page); check(62, 'The picture of the puzzle left out will not load on arriving: the boxes, the same line, and it is there next time', said === "This box won't open just now." && shown === 3 && out === 'cottage' && await page.evaluate(() => window.__space.jigsawTable?.puzzle?.id) === 'cottage' && !page.errors.length, {said, shown, out}); await leave(page); }
  { const page = await visit({tier: 'light', place: OVER_DESK, kept: {cottage: 'started', lanterns: 'hung'}, open: 'cottage', before: refuse(/-small\.webp/)}); await wait(1500); const refused = page.asked.filter(u => /-small\.webp/.test(u)).length, said = await text(page), wall = !/hangs in a frame/.test(said) && !/unfinished jigsaw/.test(said), r = await outline(page, deskOutline), desk = await eye.tone(await shot(page, r)); await sit(page); const works = await page.evaluate(() => !!window.__space.jigsawTable?.state); await button(page, 'Choose another box').click(); await wait(800); const card = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.puzzle-box')].map(b => [b.querySelectorAll('img').length, b.querySelector('.puzzle-name > :first-child')?.textContent]));
    check(63, 'A small picture will not load: its title on plain card, no frame, nothing on the desk and nothing claimed', refused >= 2 && wall && works && card.every(([n, title], i) => n === 0 && title === PUZZLES[i].title) && desk.spread < 30 && !page.errors.length, {refused, said: said.slice(0, 200), card, desk}); await leave(page); }
  const none: Record<string, {ok: boolean; [key: string]: unknown}> = {}; for (const [name, query] of [['bare', '&bare=1'], ['an unfurnished study', '&furnish=4b'], ['?interior=0', '&interior=0'], ['?space=0', '&space=0'], ['?puzzle=0', '&puzzle=0']]) {
    const page = await visit({query, kept: {cottage: 'started', lanterns: 'hung'}, open: 'cottage', ready: false, light: null}); if (query.includes('space=0')) await wait(4000); else { await inRoom(page); if (!query.includes('interior=0')) await page.waitForFunction(() => window.__space.inside && !window.__space.inside.pending.length, null, {timeout: 40000}); await wait(2500); } const button_ = await page.locator('#seat-button').isVisible(), asked = page.asked.filter(u => /jigsaw\/|lakeside-puzzles/.test(u)), said = await text(page); none[name] = {ok: !button_ && !asked.length && !/puzzle box|jigsaw/.test(said) && !page.errors.length, asked, button: button_, errors: page.errors}; if (name === '?puzzle=0') none.kept = {ok: !!(await savedPuzzle(page, 'cottage')) && !!(await savedPuzzle(page, 'lanterns')).done}; await leave(page); }
  check(64, 'With no desk, and with ?puzzle=0: no button, no boxes, no frames, and nothing asked for', Object.values(none).every(n => n.ok), none);
  { const page = await visit({kept: {cottage: 'started'}, open: 'cottage'}); await sit(page); const [i] = await free(page), at = await where(page, i), was = await savedPuzzle(page, 'cottage'); await drag(page, at, [at[0] + 26, at[1] + 12], {drop: false}); await page.evaluate(() => window.requireValue(window.spaceFeature('renderer').getContext().getExtension('WEBGL_lose_context'), 'context loss extension').loseContext()); await page.waitForFunction(() => document.querySelector<HTMLElement>('#puzzle-table')?.hidden && document.querySelector<HTMLElement>('#space')?.hidden, null, {timeout: 10000}); await wait(600); await page.mouse.up(); const now = await savedPuzzle(page, 'cottage'), painting = await page.evaluate(() => document.querySelector<HTMLElement>('#painting')?.hidden === false && !document.body.classList.contains('puzzling')), f = await focused(page);
    check(65, 'The 3D view is lost at the table: the pieces are saved, the table closed and the painting there', oneMoved(was, now, i) && painting && f.seen && !await page.locator('#seat-button').isVisible(), {painting, f}); await leave(page); }
  for (const [number, name, spoil] of [[66, 'Storage that cannot be read or written', () => Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('no', 'SecurityError'); }})], [67, 'Storage that is full', () => { const {setItem} = Storage.prototype; Storage.prototype.setItem = function(key, value) { if (key.includes('jigsaw')) throw new DOMException('full', 'QuotaExceededError'); return setItem.call(this, key, value); }; }]] as const) {
    const page = await visit({ready: false, light: null, before: (page: Page) => page.addInitScript(spoil)}); await walkIn(page); await from(page, AT_DESK); await atDesk(page); await sit(page); await box(page, 'cottage').click(); await wait(600); await button(page, 'Open this box').click(); await page.waitForFunction(() => window.__space.jigsawTable?.state); await wait(500); const [i] = await free(page), at = await where(page, i); await drag(page, at, [at[0] + 20, at[1] + 16]); await wait(300); const said = await line(page), {state} = await places(page);
    await button(page, 'Step back').click(); await standing(page); await wait(300); const left = /unfinished jigsaw/.test(await text(page)); await sit(page); await wait(300); const again = (await places(page)).state, once = await line(page);
    check(number, `${name}: said once and quietly, and the puzzle lasts for the visit`, said === "This browser isn't keeping your puzzle." && left && !changed(state, again).length && once !== said && !page.errors.length, {said, once, left, errors: page.errors}); await leave(page); }
  { const kinds = {'not JSON': '{"id":', 'no cut there ever was': JSON.stringify({...JSON.parse(record('cottage', tipOut(3))), cut: -1}), 'a piece missing': (() => { const r = JSON.parse(record('cottage', tipOut(3))); for (const [k, v] of Object.entries(r)) if (Array.isArray(v)) r[k] = v.slice(1); return JSON.stringify(r); })(), 'no version there ever was': JSON.stringify({...JSON.parse(record('cottage', tipOut(3))), version: '2'})}, out: Record<string, {ok: boolean; aside: number; boxes: unknown}> = {};
    for (const [name, value] of Object.entries(kinds)) { const page = await visit({kept: {cottage: value, lanterns: 'started'}, open: 'cottage'}), others = await texts(page); await page.click('#seat-button'); await usable(page); await wait(500); const aside = await page.evaluate(key => Object.entries(localStorage).filter(([k]) => k.startsWith(`${key}:cottage:unreadable`)).map(([, v]) => v), KEY), state = await page.evaluate(() => window.__space.jigsawTable?.state), boxes = await page.locator('.puzzle-box em').allTextContents(); if (!state) { await box(page, 'cottage').click(); await wait(600); await button(page, 'Open this box').click(); await page.waitForFunction(() => window.__space.jigsawTable?.state); await wait(300); } const now = await sofar(page, 'cottage'); out[name] = {ok: aside.length === 1 && aside[0] === value && loose(now.state) === 200 && undisturbed(others, await texts(page), ['cottage']) && !page.errors.length, aside: aside.length, boxes}; await leave(page); }
    check(68, 'A saved puzzle that cannot be read is set aside whole, never deleted, and the box opens fresh', Object.values<{ok: boolean}>(out).every(o => o.ok), out); }
  { const page = await visit({kept: {cottage: 'started'}, open: 'cottage'}); await sit(page); const [i] = await free(page), at = await where(page, i), was = await savedPuzzle(page, 'cottage'); await drag(page, at, [at[0] + 25, at[1] + 15], {drop: false}); await page.goto('about:blank'); await page.goto(`${base}/?check&tier=plain`); await atDesk(page); const now = await savedPuzzle(page, 'cottage'); await sit(page); await wait(200); check(69, 'Closing the page with a piece in the hand puts it down where it is', oneMoved(was, now, i) && !changed(now.state, (await places(page)).state).length); await leave(page); }
  { const page = await visit({tier: 'light', place: OVER_DESK, kept: {cottage: 'started'}, open: 'cottage', before: refuse('**/jigsaw/desk.js')}); await wait(2500); const said = await text(page), refused = page.asked.some(u => u.endsWith('/jigsaw/desk.js')); await sit(page); const works = await page.evaluate(() => !!window.__space.jigsawTable?.state); await page.keyboard.press('Escape'); await standing(page); check(70, 'The boxes and frames cannot be built: an ordinary desk, nothing claimed, and the table still works', refused && works && !/puzzle box|jigsaw/.test(said) && await page.locator('#seat-button').isVisible() && !page.errors.length, {refused, works, errors: page.errors}); await leave(page); }
  // What a later version of the site has kept, met by this one in an old tab or after the site has been put back.
  const shut = "This box won't open just now.", unkept = "This browser isn't keeping your puzzle.", later = (change: object) => JSON.stringify({...JSON.parse(record('cottage', whole(), {rev: 40, done: 5})), ...change});
  const stored = (page: Page) => page.evaluate(key => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith(key))), KEY);
  { const out: Record<string, {ok: boolean} & Record<string, unknown>> = {}; for (const [name, value, open] of [['a later version', later({version: 2}), null], ['a later cut', later({cut: 2}), null], ['a later record of which box is open', later({version: 2, pieces: {}}), '{"version":2,"open":"cottage"}']] as const) {
      const page = await visit({tier: 'light', place: OVER_DESK, kept: {cottage: value, lanterns: 'started'}, open: 'cottage', before: async (page: Page) => open && page.addInitScript(([key, open]) => { if (!localStorage.getItem('check:later')) { localStorage.setItem('check:later', '1'); localStorage.setItem(key, open); } }, [KEY, open])}), kept = await stored(page);
      await tells(page, /puzzle boxes are stacked/); await wait(1200); const room = /Three puzzle boxes are stacked on the desk\./.test(await text(page)) && !/jigsaw/.test(await text(page));
      await page.click('#seat-button'); await usable(page); await wait(500); if (!await page.locator('.puzzle-shelf').isVisible()) { out[name] = {ok: false, room, opened: 'a puzzle, and not the boxes', stored: Object.keys(await stored(page))}; await leave(page); continue; }
      const said = await line(page), boxes = await page.locator('.puzzle-box em').allTextContents(), label = await box(page, 'cottage').getAttribute('aria-label'), level = await page.evaluate(() => new Set([...document.querySelectorAll<HTMLElement>('.puzzle-body')].map(e => e.offsetTop + (e.offsetParent instanceof HTMLElement ? e.offsetParent.offsetTop : 0))).size === 1);
      await box(page, 'cottage').click(); await wait(700); const answers = await page.locator('.puzzle-actions button').allTextContents(); await button(page, 'Open this box').click(); await wait(700); const refused = await page.locator('.puzzle-said').textContent(), closed = await page.evaluate(() => window.__space.jigsawTable?.puzzle === null); if (!closed) { out[name] = {ok: false, room, opened: 'fresh pieces', stored: Object.keys(await stored(page))}; await leave(page); continue; }
      await button(page, 'Put it down').click(); await wait(600);
      await box(page, 'lanterns').click(); await wait(700); await button(page, 'Carry on with this one').click(); await page.waitForFunction(() => window.__space.jigsawTable?.state); await wait(500); const was = await savedPuzzle(page, 'lanterns'), [i] = await free(page), at = await where(page, i); await drag(page, at, [at[0] + 18, at[1] + 12]); const now = await until(page, 'lanterns', r => r.rev > was.rev), quiet = await line(page) !== unkept;
      await button(page, 'Step back').click(); await standing(page); await tells(page, /unfinished jigsaw/); const other = /An unfinished jigsaw of “Lanterns on the Lake”/.test(await text(page)) && !/finished jigsaw of “The Lakeside/.test(await text(page)), left = await stored(page);
      const untouched = left[`${KEY}:cottage`] === value && Object.keys(left).sort().join() === Object.keys(kept).sort().join() && (!open || left[KEY] === open);
      out[name] = {ok: room && said === (open ? 'Pick up a box to look at it.' : shut) && boxes.join() === ',Still in its box,Just as you left it' && label === 'The Lakeside Cottage.' && level && answers.join() === 'Open this box,Put it down' && refused === shut && closed && oneMoved(was, now, i) && quiet && other && untouched && !page.errors.length, room, said, boxes, label, level, answers, refused, closed, quiet, other, untouched, errors: page.errors}; await leave(page); }
    check(88, 'A puzzle kept by a later version is left exactly as it is: its box stays shut and claims nothing, and the others open', Object.values<{ok: boolean}>(out).every(o => o.ok), out); }
  { const page = await visit({kept: {cottage: 'started'}, open: 'cottage'}), other = await page.context().newPage(), value = later({version: 2}); await other.goto(`${base}/shared/jigsaw.js`); await page.bringToFront(); await sit(page); await wait(300);
    const move = async () => { const [i] = await free(page), at = await where(page, i), was = (await places(page)).state; await drag(page, at, [at[0] + 20, at[1] + 16]); await wait(300); const now = (await places(page)).state; return changed(was, now).join() === String(i); };
    const first = await move(), early = await line(page); await other.evaluate(([key, value]) => localStorage.setItem(key, value), [`${KEY}:cottage`, value]); const on = await move(), said = await line(page); await button(page, 'Whole table').click(); await wait(400); const again = await move(), {state} = await places(page);
    await button(page, 'Step back').click(); await standing(page); await tells(page, /unfinished jigsaw/); const desk = /unfinished jigsaw of “The Lakeside Cottage”/.test(await text(page)); await sit(page); await wait(400); const same = !changed(state, (await places(page)).state).length, once = await line(page) !== unkept, untouched = await stored(page).then(s => s[`${KEY}:cottage`] === value && !Object.keys(s).some(k => /unreadable/.test(k)));
    await page.reload(); await atDesk(page); await page.click('#seat-button'); await usable(page); await wait(400); const next = await line(page), still = (await stored(page))[`${KEY}:cottage`] === value;
    const r = {first, early: early !== unkept, on, said: said === unkept, again, desk, same, once, untouched, next: next === shut, still, errors: !page.errors.length}; check(89, 'One that a later version takes up while it is on the table goes on for the visit, said once, and the later one is left alone', Object.values(r).every(Boolean), r); await leave(page); }
}

// ——— 71–75: what is asked for, and when ———

async function requests() {
  const of = (page: VisitPage, from = 0) => page.asked.slice(from).filter(u => /jigsaw|lakeside-puzzles/.test(u)).map(u => u.replace(/.*\//, '')), at = (position: number[], floor = 0) => ({...AT_DESK, position, floor});
  const walk = async (page: VisitPage, state: Partial<typeof AT_DESK>, ms = 2500) => { const from_ = page.asked.length; await page.evaluate(state => { window.__space.state = {...window.__space.state, ...state}; }, state); await wait(ms); return of(page, from_); };
  { const page = await visit({place: null, ready: false, light: null, kept: {cottage: 'started', lanterns: 'hung'}, open: 'cottage'}); await inRoom(page); await wait(4000); const outside = await page.evaluate(() => window.__space.state.place); check(71, 'Nothing is asked for in the yard, even by someone with puzzles saved', outside !== 'cabin' && !of(page).length, {outside, asked: of(page)}); await leave(page); }
  { const page = await visit({place: at([9, 2]), ready: false, light: null}); await inRoom(page); await page.waitForFunction(() => window.__space.inside?.furnished && !window.__space.inside.pending.length, null, {timeout: 40000}); await wait(1500); const hall = of(page), upstairs = await walk(page, {floor: 1, position: [9, 5]}), kitchen = await walk(page, {floor: 0, position: [3.5, 9]}); check(72, 'Nor by a new visitor in the hall, the kitchen or upstairs', !hall.length && !upstairs.length && !kitchen.length, {hall, upstairs, kitchen});
    const study = await walk(page, {floor: 0, position: [14.4, 1.7]}); check(73, 'In the study a new visitor’s boxes come, with their small pictures and none of the full ones', ids.every(id => study.filter(u => u === `${id}-small.webp`).length === 1) && !study.some(u => /webp/.test(u) && !/small/.test(u)) && !study.some(u => ['index.js', 'boxes.js'].includes(u)), study);
    const from_ = page.asked.length; await page.evaluate(() => { const button = document.querySelector<HTMLElement>('#seat-button'); if (!button) throw new Error('Missing element ' + '#seat-button'); button.click(); }); await usable(page); await wait(400); const sat = of(page, from_).filter(u => /webp/.test(u)); await box(page, 'lanterns').click(); await wait(600); const raised = of(page, from_).filter(u => /webp/.test(u)); await button(page, 'Open this box').click(); await page.waitForFunction(() => window.__space.jigsawTable?.state); const opened = of(page, from_).filter(u => /webp/.test(u)); check(74, 'A full picture is asked for only when its box is opened', !sat.length && !raised.length && opened.join() === 'lanterns.webp', {sat, raised, opened}); await leave(page); }
  // How many rooms were still to be built when the first of it was asked for.
  const count = (page: Page) => page.addInitScript(() => { let space: Window['__space']; window.waited = []; Object.defineProperty(window, '__space', {configurable: true, get: () => space, set(value: Window['__space']) { space = value; const {loadDesk, layDesk} = value, pending = () => window.waited.push(value.inside?.pending.length ?? -1); value.loadDesk = () => { pending(); return loadDesk.call(value); }; value.layDesk = () => { pending(); return layDesk.call(value); }; window.most = 0; const look = () => { window.most = Math.max(window.most, space.inside?.pending.length ?? 0); requestAnimationFrame(look); }; look(); }}); });
  { const page = await visit({place: at([9, 2]), ready: false, light: null, kept: {cottage: 'started', lanterns: 'hung'}, open: 'cottage', before: count}); await inRoom(page); await page.waitForFunction(() => window.__space.studyDesk, null, {timeout: 40000}); await wait(1500); const asked = of(page), {waited, most} = await page.evaluate(() => ({waited: window.waited, most: window.most})); check(75, 'For someone with puzzles only their own come before the study, and not until the whole cabin is built', asked.filter(u => /webp/.test(u)).sort().join() === 'cottage-small.webp,lanterns-small.webp' && !asked.includes('index.js') && most > 0 && waited.length > 0 && waited.every(n => n === 0), {asked, waited, most}); await leave(page); }
}

// ——— 76–82: budgets. Nothing else is running. ———

async function budgets() {
  const calls = async (kept: VisitOptions['kept'], open: string | null, query = '') => {
    const page = await arrive(solo, base, {tier: 'full', kept, open, query, ready: false}); await inRoom(page); await lit(page, 'day'); await page.waitForFunction(() => window.__space.inside?.furnished && !window.__space.inside.pending.length, null, {timeout: 60000}); await wait(3000);
    const count = () => page.evaluate(() => { const s = window.__space, {info} = window.spaceFeature('renderer'), was = info.autoReset; info.autoReset = false; info.reset(); try { s.drawIndoors(); return {calls: info.render.calls, triangles: info.render.triangles}; } finally { info.reset(); info.autoReset = was; } });
    const out: Record<string, {calls: number; triangles: number}> = {}; for (const [name, place] of Object.entries({desk: OVER_DESK, wall: AT_WALL, 'study door': {...AT_DESK, position: [11.4, .8], yaw: Math.PI / 2, pitch: -.1}, hall: {...AT_DESK, position: [9, .8], yaw: Math.PI / 2, pitch: 0}, living: {...AT_DESK, position: [4.2, 3], yaw: 0, pitch: 0}, upstairs: {...AT_DESK, floor: 1, position: [9, 5], yaw: 0, pitch: 0}})) { await from(page, place); out[name] = await count(); } await leave(page); return out; };
  const full = await calls({cottage: 'started', 'sealed-sea': 'hung', lanterns: 'hung'}, 'cottage'), fresh = await calls({}, null), none = await calls({}, null, '&puzzle=0'), more = Object.fromEntries(Object.keys(none).map(k => [k, [fresh[k].calls - none[k].calls, full[k].calls - none[k].calls]])); measured.draws = {full, fresh, none, more};
  const elsewhere = ['living', 'upstairs']; check(76, 'At most four more draws in the study, two from the hall where the desk can be seen, and none in the living room or upstairs', ['desk', 'wall', 'study door'].every(k => Math.min(...more[k]) >= 1 && Math.max(...more[k]) <= 4) && more.desk[1] >= 2 && Math.max(...more.hall) <= 2 && elsewhere.every(k => Math.max(...more[k]) <= 0), more);

  // Each frame a real pointer event moves the piece and the table is drawn. `work` is that much script. `frame` is from one frame to the next with
  // nothing to wait for, so it has layout and painting too, but what the graphics card is given it may do later. `each` is the mean for a frame
  // with the card's work: all 600 as fast as they go, until a pixel of the last can be read back. (Reading one back each time would have the
  // browser give up the card for the table, and time something else.)
  const dragging = async ({width, height, density = 1, touch = false, slow = 1, kept, group = false}: Device & {kept: {state: PuzzleState; done: null}; group?: boolean}, in_ = solo) => {
    const page = await arrive(in_, base, {width, height, density, touch, tier: width < 600 ? 'light' : 'full', kept: {cottage: kept}, open: 'cottage'}); await sit(page); await wait(1200); const client = await page.context().newCDPSession(page); if (slow > 1) await client.send('Emulation.setCPUThrottlingRate', {rate: slow});
    const index = group ? 87 : (await clearPieces(page))[4], at = await where(page, index);
    const out = await page.evaluate(async ([x, y, touch, index]) => {
      const s = window.__space, table = window.spaceFeature('jigsawTable'), {canvas} = table, {drawTable} = s, work: number[] = [], frame: number[] = [], raf = () => new Promise(requestAnimationFrame); canvas.setPointerCapture = () => {};
      const fire = (type: string, u: number, v: number) => canvas.dispatchEvent(new PointerEvent(type, {clientX: u, clientY: v, pointerId: 77, pointerType: touch ? 'touch' : 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true}));
      for (let n = 0; n < 40; n++) await raf(); const t0 = performance.now(); fire('pointerdown', x, y); s.drawTable(); const lift = performance.now() - t0; for (let n = 0; n < 30; n++) await raf();
      let n = 0, last = 0; const from = performance.now(); s.drawTable = function() { const a = performance.now(); if (last) frame.push(a - last); last = a; fire('pointermove', x + 34 * Math.sin(n / 9), y + 26 * Math.sin(n / 13)); n++; drawTable.call(this); work.push(performance.now() - a); };
      while (n < 600) await raf(); window.requireValue(canvas.getContext('2d'), 'table canvas context').getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1); const each = (performance.now() - from) / 600; Reflect.deleteProperty(s, 'drawTable'); const was = window.requireValue(table.state, 'puzzle before drop').pieces[index].x, t1 = performance.now(); fire('pointermove', x + 34, y + 26); fire('pointerup', x + 34, y + 26); s.drawTable(); const drop = performance.now() - t1, state = window.requireValue(table.state, 'puzzle after drop'); return {work: work.slice(5), frame: frame.slice(5), each: +each.toFixed(2), lift, drop, moved: state.pieces[index].x !== was, held: state.pieces.filter((p: PuzzleState['pieces'][number]) => p.group === state.pieces[index].group).length};
    }, [at[0], at[1], touch, index] as const);
    await leave(page); return {held: out.held, moved: out.moved, work: spread(out.work), frame: spread(out.frame), each: out.each, lift: +out.lift.toFixed(1), drop: +out.drop.toFixed(1)};
  };
  const LAPTOP = {width: 1440, height: 900}, PHONE = {width: 390, height: 844, density: 2, touch: true}, started = {state: tipOut(9), done: null}, heavy = {state: mostly(), done: null}, d: Record<string, Awaited<ReturnType<typeof dragging>>> = measured.drag = {};
  for (const [name, options] of Object.entries({'loose, laptop': {...LAPTOP, kept: started}, 'loose, laptop, 2 px to one': {...LAPTOP, density: 2, kept: started}, '150, laptop': {...LAPTOP, kept: heavy, group: true}, '150, laptop, 2 px to one': {...LAPTOP, density: 2, kept: heavy, group: true}, 'loose, phone, 4× slower': {...PHONE, slow: 4, kept: started}, '150, phone, 4× slower': {...PHONE, slow: 4, kept: heavy, group: true}, 'loose, laptop, 4× slower': {...LAPTOP, slow: 4, kept: started}})) { d[name] = await dragging(options); console.log('  ', name, JSON.stringify(d[name])); }
  // The same at a real screen's 60 frames a second, where nothing waits for frames that nobody would see. Then the worst counts too.
  measured.sixty = []; for (let n = 0; n < 3; n++) { const {held, moved, work} = await dragging({...LAPTOP, density: 2, kept: heavy, group: true}, browser); measured.sixty.push({held, moved, ...work}); }
  const within = (name: string, ms: number) => d[name].moved && Math.max(d[name].work.p95, d[name].frame.p95, d[name].each) < ms;
  check(77, 'Dragging one piece of 200 stays under 8 ms a frame on a laptop, at p95', within('loose, laptop', 8) && within('loose, laptop, 2 px to one', 8), [d['loose, laptop'], d['loose, laptop, 2 px to one']]); check(78, 'Dragging 150 joined pieces stays under 12 ms a frame at p95, and at 60 frames a second its worst does', measured.sixty.every(w => w.held === 150 && w.moved && w.worst < 12) && d['150, laptop'].held === 150 && within('150, laptop', 12) && within('150, laptop, 2 px to one', 12), [d['150, laptop'], d['150, laptop, 2 px to one'], measured.sixty]); check(79, 'Dragging on a phone at a quarter of the speed stays under 16 ms a frame, at p95', within('loose, phone, 4× slower', 16) && within('150, phone, 4× slower', 16), [d['loose, phone, 4× slower'], d['150, phone, 4× slower']]);

  const opening = async (size: Device, slow = 1) => { const list = []; for (let n = 0; n < 7; n++) { const page = await arrive(solo, base, {...size, tier: size.touch ? 'light' : 'full', kept: n % 2 ? {'sealed-sea': 'started'} : {}}); await sit(page); await wait(900); if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: slow}); await press(page, box(page, 'sealed-sea')); await wait(900);
    await page.evaluate(() => { const table = window.spaceFeature('jigsawTable'); window.opened = new Promise(done => { const step = () => table.state && document.querySelector<HTMLElement>('.puzzle-sheet')?.hidden ? requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now()))) : requestAnimationFrame(step); step(); }); }); await press(page, button(page, n % 2 ? 'Carry on with this one' : 'Open this box'));
    list.push(await page.evaluate(async () => { const at = await window.opened, entry = performance.getEntriesByType('resource').filter(r => r instanceof PerformanceResourceTiming).find(r => /sealed-sea\.webp/.test(r.name)); if (!entry) throw new Error('Missing puzzle image request'); return at - entry.responseEnd; })); await leave(page); } return spread(list); };
  measured.open = {laptop: await opening({...LAPTOP, density: 2}), 'phone, 4× slower': await opening(PHONE, 4)}; check(80, 'A box is open on a laptop within 600 ms of its picture arriving', measured.open.laptop.worst < 600, measured.open);

  // Turning 150 joined pieces repaints them all.
  measured.turn = {}; for (const [name, options] of Object.entries<Device>({'laptop': LAPTOP, 'laptop, 2 px to one': {...LAPTOP, density: 2}, 'phone, 4× slower': {...PHONE, slow: 4}})) { const page = await arrive(solo, base, {...options, tier: options.touch ? 'light' : 'full', kept: {cottage: heavy}, open: 'cottage'}); await sit(page); await wait(1200); if (options.slow) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: options.slow}); await page.focus('#puzzle-table canvas'); const at = await where(page, 87); if (!options.touch) await page.mouse.click(...at); else await page.touchscreen.tap(...at); await wait(500);
    measured.turn[name] = await page.evaluate(async () => { const s = window.__space, {drawTable} = s, worst = [], frames = [], turns = [], raf = () => new Promise(requestAnimationFrame); for (let k = 0; k < 8; k++) { let most = 0, long = 0, last = 0; s.drawTable = function() { const a = performance.now(); if (last) long = Math.max(long, a - last); last = a; drawTable.call(this); most = Math.max(most, performance.now() - a); }; await raf(); window.spaceFeature('jigsawTable').canvas.dispatchEvent(new KeyboardEvent('keydown', {key: 'r', bubbles: true, cancelable: true})); const end = performance.now() + 420; while (performance.now() < end) await raf(); worst.push(most); frames.push(long); turns.push(window.requireValue(window.spaceFeature('jigsawTable').state, 'rotated puzzle').pieces[87].turn); Reflect.deleteProperty(s, 'drawTable'); await raf(); } return {worst, frames, turns}; }).then(({worst, frames, turns}) => ({turned: turns.every((t, k) => t === (k + 1) % 4), 'longest repaint': spread(worst), 'longest frame': spread(frames)})); await leave(page); }
  check(81, 'Turning 150 joined pieces is measured', Object.keys(measured.turn).length === 3 && Object.values(measured.turn).every(t => t.turned), measured.turn);
  // At the refresh of a real screen no frame is missed while dragging.
  measured.gaps = {}; for (const [name, {group, slow, kept, ...size}] of Object.entries<Device & {group?: boolean; kept: typeof heavy}>({'loose, laptop, 2 px to one': {...LAPTOP, density: 2, kept: started}, '150, laptop, 2 px to one': {...LAPTOP, density: 2, kept: heavy, group: true}, '150, phone, 4× slower': {...PHONE, slow: 4, kept: heavy, group: true}})) {
    const page = await visit({...size, tier: size.touch ? 'light' : 'full', kept: {cottage: kept}, open: 'cottage'}); await sit(page); await wait(1200); if (slow) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {rate: slow}); const at = await where(page, group ? 87 : (await clearPieces(page))[4]), hand = size.touch ? await fingers(page) : null, to = (n: number): [number, number] => [at[0] + 30 * Math.sin(n / 9), at[1] + 20 * Math.sin(n / 7)];
    if (hand) await hand.down([at]); else { await page.mouse.move(...at); await page.mouse.down(); } await wait(300);
    const was = await savedPuzzle(page, 'cottage'), gaps = page.evaluate(() => new Promise<number[]>(done => { const list: number[] = []; let last = 0; const step = (t: number) => { if (last) list.push(t - last); last = t; if (list.length < 180) requestAnimationFrame(step); else done(list); }; requestAnimationFrame(step); })); for (let n = 0; n < 150; n++) { if (hand) await hand.move([to(n)]); else await page.mouse.move(...to(n)); await wait(12); } if (hand) await hand.up(); else await page.mouse.up(); const now = await until(page, 'cottage', r => r.rev > was.rev); measured.gaps[name] = {...spread(await gaps), moved: changed(was.state, now.state).length}; await leave(page);
  }
  check(82, 'At 60 frames a second a real mouse or finger drags without missing frames', Object.values(measured.gaps).every(g => g.worst < 25) && Object.values(measured.gaps).map(g => g.moved).join() === '1,150,150', measured.gaps);
}

// ——— 83: captures to look at beside the mockups ———

async function captures() {
  let made = 0; const sizes = {laptop: {width: 1440, height: 900}, portrait: {width: 390, height: 844, touch: true, density: 2}, landscape: {width: 844, height: 390, touch: true, density: 2}}, half = {state: (() => { const joined = mostly(), tipped = tipOut(9); const state = {order: tipped.order, pieces: tipped.pieces.map((p, i) => i % 20 < 9 && i < 100 ? {...joined.pieces[i], group: 0} : p)}; for (const [i, p] of state.pieces.entries()) if (p.group !== 0 && p.x > 29000 && p.x < 61000 && p.y > 15000 && p.y < 35000) { p.x = i % 2 ? 8000 + i * 71 % 17000 : 68000 + i * 97 % 45000; p.y = 22000 + i * 53 % 34000; } return state; })(), done: null};
  await Promise.all(Object.entries(sizes).map(async ([size, options]) => { for (const light of ['day', 'dusk', 'night', 'rain']) {
    const page = await visit({...options, tier: 'full', light, kept: {cottage: half, lanterns: 'hung'}, open: 'cottage'}), save = async (name: string) => { await page.screenshot({path: `${dir}/${size}-${light}-${name}.jpg`, quality: 88, type: 'jpeg'}); made++; }; await wait(6500); await save('room'); await from(page, AT_WALL); await save('wall'); await from(page, AT_DESK);
    await page.evaluate(() => { const button = document.querySelector<HTMLElement>('#seat-button'); if (!button) throw new Error('Missing element ' + '#seat-button'); button.click(); }); await page.waitForFunction(() => window.__space.seated?.phase === 'resting', null, {timeout: 20000}); await wait(500); await save('chair'); await usable(page); await wait(900); await save('table'); await press(page, button(page, 'Choose another box')); await wait(1200); await save('boxes'); await press(page, box(page, 'cottage')); await wait(900); await save('lid'); await leave(page);
  } })); check(83, 'Every view is captured by day, dusk, night and rain at three sizes', made === 72, {made});
}

// ——— 84–86: three small things ———

async function details() {
  const low = await shelf({width: 480, height: 270, state: 'started'}), asked: Record<string, {said: string; clear: boolean}> = {}; for (const [width, height] of [[480, 270], [427, 240]]) { await low.setViewportSize({width, height}); await wait(500); await press(low, box(low, 'cottage')); await wait(900); await press(low, button(low, 'Start again')); await wait(600);
    asked[`${width}×${height}`] = await low.evaluate(() => { const range = document.createRange(), h3 = document.querySelector('.puzzle-sheet h3'); if (!h3) throw new Error('Missing sheet title'); range.selectNodeContents(h3); const q = range.getBoundingClientRect(), all = [...document.querySelectorAll<HTMLElement>('.puzzle-actions button')].map(b => b.getBoundingClientRect()); return {top: Math.round(q.top), said: h3.textContent, clear: q.left >= 0 && q.right <= innerWidth && all.length === 2 && all.every(b => b.top >= q.bottom && b.bottom <= innerHeight)}; }); await low.keyboard.press('Escape'); await wait(600); await low.keyboard.press('Escape'); await wait(600); }
  check(84, 'In the lowest windows the question stands over its answers, all in view', Object.values(asked).every(a => a.clear && a.said === 'Tip these pieces back in the box?'), asked); await leave(low);

  const page = await visit({kept: {}}); await sit(page); await wait(700); const moving = () => page.evaluate(() => document.querySelector('#puzzle-table')?.getAnimations({subtree: true}).filter(a => a.playState === 'running').length ?? 0);
  await box(page, 'cottage').click(); const before = await moving(); await page.emulateMedia({reducedMotion: 'reduce'}); await wait(60); const after = await moving(), at = await page.locator('.puzzle-sheet').boundingBox(), lid = () => page.evaluate(() => { const q = [...document.querySelectorAll('.puzzle-sheet .puzzle-lid, .puzzle-sheet')].slice(-1)[0].getBoundingClientRect(); return [q.x, q.y, q.width].map(Math.round).join(); }), first = await lid(); await wait(900);
  check(85, 'A lid on its way up is there at once when reduced motion comes on', before > 0 && !after && !!at && first === await lid(), {before, after}); await leave(page);

  // The chosen piece, against whatever is under its outline. Two shots differ by nothing else.
  const least: Record<string, (number | null)[]> = {}; await Promise.all([{width: 1440, height: 900}, {width: 390, height: 844}].flatMap(size => ['day', 'dusk', 'night', 'rain'].map(async light => { const page = await visit({...size, light, kept: {cottage: 'started'}, open: 'cottage'}); await sit(page); await wait(2600); const all = await free(page), found = [];
    for (const i of [...new Set([all[0], all[all.length >> 1], all[all.length - 1]])]) { const [x, y] = await where(page, i), r = 46, clip = {x: Math.round(x - r), y: Math.round(y - r), width: 2 * r, height: 2 * r}; await page.mouse.click(x, y); await page.mouse.move(5, size.height / 2); await wait(400); const without = await shot(page, clip); await page.focus('#puzzle-table canvas'); await page.keyboard.press('Space'); await page.keyboard.press('Space'); await wait(500); found.push(await eye.standsOut(without, await shot(page, clip))); }
    least[`${size.width} ${light}`] = found.map(f => f && f.least); await leave(page); }))); measured.outline = least;
  check(86, 'The outline of the chosen piece stands out from anything by at least 3 to 1', Object.values(least).flat().every(v => v !== null && v >= 3), least);
}

// ——— 92 and 93: at the edges of the window ———

async function edges() {
  // Pieces low on the window, where the buttons take two rows on a phone. Turn is pressed in its middle, wherever that is.
  const tried: Record<string, {tried: number; over: number; wrong: unknown[]; errors: number}> = {}; await Promise.all([[390, 844], [320, 480], [844, 390], [768, 1024]].map(async ([width, height]) => {
    const page = await visit({width, height, touch: true, density: 2, tier: 'light', kept: {cottage: 'started'}, open: 'cottage'}), hand = await fingers(page), rect = async (node: import('playwright').Locator) => { const b = await node.boundingBox(); return b && [b.x, b.y, b.x + b.width, b.y + b.height]; }; await sit(page); await wait(400);
    const {at} = await places(page), top = await page.evaluate(() => (document.querySelector('.puzzle-tools') ?? (() => { throw new Error('Missing element ' + '.puzzle-tools'); })()).getBoundingClientRect().top), onTop = (i: number) => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', at[i]);
    const low = []; for (const i of at.map((_, i) => i).filter(i => at[i][0] > 20 && at[i][0] < width - 20 && at[i][1] > top - 90 && at[i][1] < height - 4).sort((a, b) => at[b][1] - at[a][1])) if (low.length < 8 && await onTop(i)) low.push(i);
    const out = {tried: 0, over: 0, wrong: Array<unknown[]>()}; for (const i of low) {
      if (!await onTop(i)) continue;   // beneath the last one's Turn
      out.tried++;
      const spot = (await places(page)).at[i], was = await savedPuzzle(page, 'cottage'), scale = (await places(page)).scale; await hand.tap(spot); await page.waitForSelector('.puzzle-turn:not([hidden])', {timeout: 5000}).catch(() => {}); await wait(420); const turn = await rect(page.locator('.puzzle-turn')); if (!turn) { out.wrong.push([i, spot, 'no button']); continue; }
      for (const node of await page.locator('.puzzle-tools button:visible, .puzzle-rest:visible').all()) { const b = await rect(node); if (b && turn[0] < b[2] && turn[2] > b[0] && turn[1] < b[3] && turn[3] > b[1]) out.over++; }
      await hand.tap([(turn[0] + turn[2]) / 2, (turn[1] + turn[3]) / 2]); await wait(320); if (await page.evaluate(() => !window.__space.jigsawTable?.state)) { out.wrong.push([i, spot, 'the table is gone']); break; }
      const now = await savedPuzzle(page, 'cottage'), moved = changed(was.state, now.state); if (!(moved.length === 1 && turned(was, now, moved[0], 1) && (await places(page)).scale === scale)) out.wrong.push([i, spot, turn, moved, moved.map(k => [was.state.pieces[k], now.state.pieces[k]]), await page.evaluate(() => document.querySelector<HTMLElement>('.puzzle-sheet')?.hidden)]); await wait(500);
    }
    tried[`${width}x${height}`] = {...out, errors: page.errors.length}; await leave(page);
  }));
  check(92, 'Turn stands clear of every other button for pieces low on the window, and its middle turns the piece and does nothing else', Object.values(tried).every(r => r.tried >= 3 && !r.over && !r.wrong.length && !r.errors), tried);
  // The whole table in view, slid half out of it, and a piece carried to that edge.
  const page = await visit({kept: {cottage: 'started'}, open: 'cottage'}), ways: Record<string, {slid: number; left: number}> = {}; await sit(page); await wait(300);
  for (const [name, from, by, to] of [['right', [500, 24], [540, 0], [1436, 450], 0], ['left', [900, 24], [-540, 0], [4, 450], 0]] as const) {
    await button(page, 'Whole table').click(); await wait(500); const all = await page.evaluate(() => window.requireValue(window.spaceFeature('jigsawTable').view, 'puzzle view')); await drag(page, from, [from[0] + by[0], from[1] + by[1]]); await wait(200); const slid = await page.evaluate(() => window.requireValue(window.spaceFeature('jigsawTable').view, 'puzzle view'));
    const {at} = await places(page), i = (await free(page)).find(i => at[i][0] > 100 && at[i][0] < 1340); if (i === undefined) throw new Error('No movable piece'); await drag(page, at[i], to, {drop: false});
    let back = slid; for (let n = 0, last; n < 20 && !(back.x === last?.x && n > 2); n++) { last = back; await wait(400); back = await page.evaluate(() => window.requireValue(window.spaceFeature('jigsawTable').view, 'puzzle view')); } await page.mouse.up(); await wait(300);
    ways[name] = {slid: Math.round((all.x - slid.x) * all.scale / 100), left: Math.round((all.x - back.x) * all.scale / 100)};
  }
  check(93, 'With the whole table in view but slid partly out of it, a piece held at that edge brings the rest back, and no more', Math.abs(ways.right.slid - 540) < 3 && Math.abs(ways.left.slid + 540) < 3 && Object.values(ways).every(w => Math.abs(w.left) <= 2) && !page.errors.length, {...ways, errors: page.errors}); await leave(page);
}

// ——— Running them ———

const GROUPS = {visits: [byMouse, byTouch, byKeys], finishing: [threeBoxes, lastPiece, finishedOtherwise, twoTabs], page: [pageRules, gettingUp], motion: [motion], layouts: [layouts], presses: [presses], failures: [failures], requests: [requests], details: [details], edges: [edges], captures: [captures]};
const unknown = args.filter(a => !['budgets', ...Object.keys(GROUPS)].includes(a.replace(/^--/, ''))); if (unknown.length) { console.error(`Unknown: ${unknown.join(' ')}`); process.exit(2); }
const wanted = (name: string) => !args.length || args.includes(`--${name}`), attempt = async (run: () => Promise<void>) => { try { await run(); } catch (cause) { const error = cause instanceof Error ? cause : new Error(String(cause)); stopped.push({group: run.name, error: error.message}); console.log(`STOPPED ${run.name} · ${error.message.split('\n').slice(0, 3).join(' ')}`); } }, started = Date.now(), took: Record<string, number> = {};
const timed = (name: string, runs: (() => Promise<void>)[]) => async () => { const t = Date.now(); await Promise.all(runs.map(attempt)); took[name] = Math.round((Date.now() - t) / 1000); };
const lanes = async (names: string[]) => { const queue = Object.entries(GROUPS).filter(([name]) => names.includes(name) && wanted(name)); await Promise.all([0, 1].map(async () => { for (let next; (next = queue.shift());) await timed(...next)(); })); };
await lanes(['visits', 'finishing', 'page', 'failures', 'requests', 'details']); await lanes(['motion', 'layouts', 'edges']); await lanes(['presses']); await lanes(['captures']);
let solo: Browser; if (wanted('budgets')) { solo = await chrome(['--disable-gpu-vsync', '--disable-frame-rate-limit']); await timed('budgets', [budgets])(); await solo.close(); }
await eye.close(); const version = browser.version(); await browser.close();
results.sort((a, b) => a.number - b.number); const failed = results.filter(r => !r.passed);
await writeFile(`${dir}/browser-results.json`, `${JSON.stringify({at: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 1000), took, browser: version, machine: `${cpus()[0].model}, ${cpus().length} cores`, groups: args, passed: results.length - failed.length, failed: failed.length, stopped, measured, results}, null, 1)}\n`);
console.log(`${results.length - failed.length} passed, ${failed.length} failed${stopped.length ? `, ${stopped.length} stopped` : ''} in ${Math.round((Date.now() - started) / 1000)} s`); if (failed.length || stopped.length) process.exitCode = 1;
