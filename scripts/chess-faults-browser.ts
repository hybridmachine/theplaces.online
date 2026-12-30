// What goes wrong around the captain's chess set, and what is asked of the server for it, for check-chess-browser.ts --failures and --requests.
import {eyes, shot, type VisitPage} from './puzzle-visitor.ts';
import {OPEN, SIZES, answered, atBox, card, each, fold, headed, heading, heard, kept, move, openBox, panel, pose, press, pressBox, reaches, save, saved, settled, spoken, spots, stage, toast, toasted, trouble, turn, wait, words, type Kit} from './chess-visitor.ts';
import {boardClip} from './chess-saving-browser.ts';

const SHUT = 'The chess set won\'t open just now.', STOPPED = 'The computer can\'t go on just now. Your game is kept.', GAME = {moves: 'e2e4 e7e5 g1f3 b8c6'};
const LAST = {moves: 'e2e4 e7e5 d1h5 b8c6 f1c4 a7a6'};
/** Still in the great cabin where they stood, with the box shut and its button there to be pressed again. */
const inCabin = async (page: VisitPage, before: string) => await stage(page) === null && await pose(page) === before && await page.locator(OPEN).isVisible() && await page.locator(OPEN).isEnabled() && !await page.locator('#chess-board').count();

/** How the page tells of a chess set that won't open, and why. */
const unavailable = (why: string) => new RegExp(`^The chess set is unavailable\\. (${why})`);

export function failures(kit: Kit) {
  const {check, come, gone, browser} = kit;

  async function shut() {
    const found: Record<string, unknown> = {}; await each([['load', /missing\.css|style sheet could not be loaded/], ['worker', unavailable('Error: Chess needs a Worker')], ['scene', unavailable('Error: Asked to fail')]] as const, async ([fail, tells]) => {
      const page = await come({...SIZES.laptop, fail, game: GAME}), before = await pose(page), text = await kept(page); await pressBox(page); const told = await toasted(page, SHUT); await reaches(page, null, 5000).catch(() => {}); await wait(300); const back = await inCabin(page, before);
      await wait(5000); await pressBox(page); const again = await toasted(page, SHUT); await reaches(page, null, 5000).catch(() => {}); await page.locator('#ship-actions button', {hasText: 'Sit at the windows'}).click(); await wait(500); const sits = await page.evaluate(() => window.__space.shipPreview?.controls.state.mode) !== 'walking';
      found[fail] = told && back && again && sits && await kept(page) === text || {told, back, again, sits}; await gone(page, `chessFail=${fail}`, tells);
    });
    check(80, 'If the code, the scene or the workers can\'t be had, a visitor stays in the cabin, reads that it won\'t open just now, and may try again. The game that waited is untouched', Object.values(found).every(v => v === true), found);
  }

  async function network() {
    const found: Record<string, unknown> = {}; await each(([['the visit', /space\/chess-visit\.js/], ['the page\'s part', /\/chess-page\.js/], ['the world', /space\/chess\/index\.js/], ['a part of it', /space\/chess\/pieces\.js/], ['the rules', /shared\/chess\/play|shared\/chess\/game\.js/], ['the styles', /chess\.css/], ['the worker', /engine-worker\.js/]] as const), async ([name, pattern]) => {
      const page = await come({...SIZES.laptop}), before = await pose(page), net = await trouble(page, pattern, 'blocked'); await pressBox(page); const told = await toasted(page, SHUT); await reaches(page, null, 5000).catch(() => {}); const back = await inCabin(page, before); net.over(); await wait(400);
      await openBox(page).catch(() => {}); const opens = await heading(page) === 'Set up a game'; if (opens) { await press(page, 'Begin'); await headed(page, 'Your move'); await turn(page, 'e2e4'); } found[name] = net.asked.length > 0 && told && back && opens && (await save(page)).count === 2 || {asked: net.asked, told, back, opens}; await gone(page, `blocked: ${name}`, new RegExp(`Failed to load resource: net::ERR_FAILED \\S*(${pattern.source})|${unavailable('TypeError: Failed to fetch dynamically|Error: The chess style sheet could not|Error: the engine stopped working').source}`));
    });
    check(81, 'If any file of it can\'t be fetched the same is said, and once the connection is back the box opens and can be played', Object.values(found).every(v => v === true), found);
    const never: Record<string, unknown> = {}; await each(([['the visit', /space\/chess-visit\.js/], ['a part of the world', /space\/chess\/pieces\.js/], ['the styles', /chess\.css/], ['the worker', /engine-worker\.js/], ['the letters\' fonts', /\.woff2/]] as const), async ([name, pattern]) => {
      const page = await come({...SIZES.laptop, still: true}), before = await pose(page), net = await trouble(page, pattern, 'held'), since = Date.now(); await pressBox(page);
      if (name.includes('fonts')) { await reaches(page, 'inside', 40_000).catch(() => {}); never[name] = await heading(page) === 'Set up a game' || await stage(page); } else { await wait(2000); const says = await page.locator('#ship-button').textContent(), told = await toasted(page, SHUT, 45_000), took = Date.now() - since; await reaches(page, null, 5000).catch(() => {}); never[name] = told && /Cancel/.test(says ?? '') && await inCabin(page, before) && took < 40_000 || {told, says, took}; }
      net.over(); await gone(page, `never answered: ${name}`, unavailable('Error: The (way into the chess set|chess style sheet|chess engine) never came'));
    });
    check(82, 'If a file never comes, the wait can be cancelled, and is given up after half a minute with the same words', Object.values(never).every(v => v === true), never);
  }

  async function engine() {
    const once = await come({...SIZES.laptop, fail: 'engine', game: GAME}); await openBox(once); await press(once, 'Carry on'); await settled(); await heard(once); await turn(once, 'f1c4'); const quiet = !await toast(once) && await stage(once) === 'inside', {count} = await save(once), said = spoken(await heard(once)); await gone(once, 'the engine stops once');
    check(83, 'If the engine stops once it is started again without a word, and the reply comes', quiet && count === 6 && said.length === 2, {quiet, count, said});
    const page = await come({...SIZES.portrait, fail: 'engine-twice', game: GAME}), before = await pose(page); await openBox(page); await press(page, 'Carry on'); await settled(); await move(page, 'f1c4'); const told = await toasted(page, STOPPED); await reaches(page, null); await wait(500); const at = await saved(page), back = await inCabin(page, before); await wait(4000); await openBox(page); const waits = await card(page); await gone(page, 'the engine stops twice', /^The chess engine stopped\. Error: the engine stopped working|^The chess set is unavailable\. Stopped: /);
    check(84, 'If it stops again the box is folded, a line says why, and the game waits with the move that was made', told && back && at?.moves === `${GAME.moves} f1c4` && /Carry on/.test(waits), {told, back, moves: at?.moves, waits});
  }

  async function dimmed() {
    const search = await come({...SIZES.laptop, still: true, fail: 'search', game: {...GAME, warnings: true}}); await openBox(search); await press(search, 'Carry on'); const told: string[] = []; for (const ask of ['What should I play?', 'What is dark up to?']) { await press(search, 'Ask the swallow'); await press(search, ask); await search.waitForFunction(() => /can't see clearly/.test(document.querySelector('.chess-swallow')?.textContent ?? ''), null, {timeout: 20_000}).catch(() => {}); told.push(await search.innerText('.chess-swallow')); await panel(search, 'Thank you').or(panel(search, 'Never mind')).first().click(); await settled(); }
    await turn(search, 'f3e5'); const plays = await save(search); await press(search, 'Ask the swallow'); await press(search, /^What does (a|this)/); await wait(500); const card1 = await heading(search); await gone(search, 'the search fails', /^The swallow could not answer\. Error: Asked to fail/);
    check(85, 'If the swallow\'s search fails it says so, a move isn\'t held up for a warning, and play goes on', told.every(text => /I can't see clearly just now/.test(text)) && plays.count === 6 && card1 === 'Which piece?', {told, count: plays.count, card1});
    const eye = await eyes(browser), CROWDED = {moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 a7a6'}, page = await come({...SIZES.laptop, tier: 'light', light: 'day', still: true, fail: 'texture', game: CROWDED}); await openBox(page); await press(page, 'Carry on'); await page.mouse.move(640, 5); await wait(900);
    const heads = await spots(page, ['a2', 'd1', 'b2', 'c8', 'd8', 'f7'], true), tones = await Promise.all(heads.map(async ({x, y}) => eye.tone(await shot(page, {x: x - 6, y: y + 6, width: 12, height: 12})))), light = tones.slice(0, 3), dark = tones.slice(3); await page.screenshot({path: `${kit.dir}/no-textures.png`}); const plain = await boardClip(page), whole = await shot(page, plain); await turn(page, 'a2a4'); const {count} = await save(page), warned = page.warnings.length; await eye.close(); await gone(page, 'no textures', /^A texture of the chess set could not be painted\. Error: Asked to fail/);
    const bright = (all: typeof tones) => all.map(({light}) => light); check(86, 'Without its pictures the set has plain colours, light and dark are easy to tell apart, and it can be played', Math.min(...bright(light)) > 1.8 * Math.max(...bright(dark)) && whole.length > 0 && count === 14 && warned > 0, {light: bright(light).map(Math.round), dark: bright(dark).map(Math.round), count, warned});
  }

  async function lost() {
    const page = await come({...SIZES.laptop, fail: 'context', game: {...GAME, minutes: 10, left: [500_000, 400_000]}}); await openBox(page); await press(page, 'Carry on'); await settled(); await move(page, 'f1c4'); await page.waitForFunction(() => window.__space.failed, null, {timeout: 20_000}); await wait(1500);
    const at = await saved(page), left = await page.evaluate(() => ({board: !!document.querySelector('#chess-board'), painting: document.querySelector('#world')?.checkVisibility() ?? false, stage: window.__space.chessStage, inside: document.body.classList.contains('at-chess')})), told = await words(page); await page.screenshot({path: `${kit.dir}/view-lost.png`}); await gone(page, 'the view lost');
    check(87, 'If the 3D view is lost in a game, the painting appears in its place and the game has been kept', at?.moves === `${GAME.moves} f1c4` && !left.board && left.painting && left.stage === null && !left.inside && !/chess/i.test(told), {moves: at?.moves, left, told});
  }

  async function aboard() {
    const found: Record<string, unknown> = {}; for (const [name, act] of [['its box can\'t be fetched', async (page: VisitPage) => { await page.route(/ship\/chess-box\.js/, route => route.abort()); }], ['its box never comes', async (page: VisitPage) => { await page.route(/ship\/chess-box\.js/, () => { /* never answered */ }); }],
      ['its box can\'t be built', async (page: VisitPage) => { await page.route(/ship\/chess-box\.js/, async route => { const answer = await route.fetch(); await route.fulfill({response: answer, body: (await answer.text()).replace(/(new THREE\.Group\(\))/, '(() => { throw new Error("broken"); })()')}); }); }]] as const) {
      const page = await come({...SIZES.laptop, ready: false, game: GAME, before: act}), arrives = await page.waitForFunction(() => '__space' in window && window.__space.shipPreview && !window.__space.openingShip && window.__space.state.place === 'ship', null, {timeout: 60_000}).then(() => true, () => false); await wait(1500);
      const offered = await page.locator('#ship-actions button:visible').allTextContents(); found[name] = arrives && !page.errors.length && !offered.includes('Open the chess set') && offered.includes('Sit at the windows') || {arrives, offered, errors: page.errors, warnings: page.warnings}; await gone(page, name, /Failed to load resource: \S+ \S*ship\/chess-box\.js|^The chess box (could not be loaded|never came)|^The chess box is not on the window seat\. Error: broken/);
    }
    check(88, 'If the box itself can\'t be had or built, the ship is as it was without it', Object.values(found).every(v => v === true), found);
  }

  async function offline() {
    const page = await come({...SIZES.laptop, still: true, game: LAST}); await openBox(page); await page.context().setOffline(true); await press(page, 'Carry on'); await press(page, 'Ask the swallow'); await press(page, 'What should I play?'); await page.waitForFunction(() => { const play = window.__space.chess?.world?.play; return play?.saying && !play.wondering; }, null, {timeout: 20_000}); const hint = await card(page); await press(page, 'That\'s enough'); await settled();
    await turn(page, 'b1c3'); await press(page, 'Take back'); await wait(700); await move(page, 'h5f7'); await headed(page, 'The game is over'); await press(page, 'Look back'); await page.waitForFunction(() => window.__space.chess?.world?.play.saying && !window.__space.chess.world.play.review?.looking, null, {timeout: 30_000}); const back = await card(page); await page.keyboard.press('Escape'); await settled(); await press(page, 'Set up again'); await press(page, 'Begin'); await headed(page, 'Your move'); await settled(); await turn(page, 'd2d4'); const {count} = await save(page); await fold(page); const over = !page.errors.length;
    check(89, 'Once it is open, whole games can be played without a connection, with hints and the look back', /idea/.test(hint) && back.length > 30 && count === 2 && over, {hint, back, count});
    await wait(500); const before = await pose(page); await pressBox(page); const reopened = await Promise.race([toasted(page, SHUT).then(told => told ? 'told' : 'nothing'), reaches(page, 'inside', 45_000).then(() => 'opened')]); await wait(800); const at = reopened === 'opened' || await inCabin(page, before); await page.context().setOffline(false); if (reopened === 'told') { await wait(4500); await openBox(page); } const goes = await card(page);
    check(90, 'Folded without a connection, it opens again or says that it won\'t just now, and opens with the game once there is one', at && /Your game is waiting/.test(goes), {reopened, goes}); kit.measured.reopenedOffline = reopened; await gone(page, 'offline', new RegExp(`net::ERR_INTERNET_DISCONNECTED|${unavailable('Error: the engine stopped working').source}`));
  }
  return [shut, network, engine, dimmed, lost, aboard, offline];
}

export function requests(kit: Kit) {
  const {check, come, gone, measured} = kit;
  async function asked() {
    interface Asked {path: string; url: string; method: string; host: string; body: boolean; size: number; status: number; stage: string}
    const all: Asked[] = [], {host} = new URL(kit.base); let stage1 = 'on the way aboard';
    const page = await come({...SIZES.laptop, tier: 'full', before: (page, context) => {
      page.on('websocket', socket => { all.push({path: 'a socket', url: socket.url(), method: 'SOCKET', host: '', body: true, size: 0, status: 0, stage: stage1}); });
      context.on('request', request => {
        const url = new URL(request.url()), row = {path: url.pathname, url: request.url(), method: request.method(), host: url.host, body: request.postDataBuffer() !== null, size: 0, status: 0, stage: stage1}; if (!url.protocol.startsWith('http')) return;
        all.push(row); void request.response().then(async answer => { row.status = answer?.status() ?? 0; row.size = answer ? (await request.sizes().catch(() => ({responseBodySize: 0}))).responseBodySize : 0; }).catch(() => {});
      }); return Promise.resolve();
    }});
    await wait(2500); const before = all.filter(({path}) => /chess/i.test(path)).map(({path}) => path); stage1 = 'opening'; await openBox(page); await press(page, 'Begin'); await headed(page, 'Your move'); await settled(); await wait(1500); stage1 = 'playing'; await turn(page, 'e2e4'); await press(page, 'Ask the swallow'); await press(page, 'What should I play?'); await wait(4000); await page.keyboard.press('Escape'); await settled(); await answered(page, 2); await fold(page); await wait(1500);
    const opening = all.filter(({stage, path}) => stage === 'opening' && !path.startsWith('/api/')), playing = all.filter(({stage, path}) => stage === 'playing' && !path.startsWith('/api/')), unpacked = (await Promise.all(opening.map(async ({path}) => (await page.request.get(kit.base + path)).body()))).reduce((sum, body) => sum + body.length, 0), sent = opening.reduce((sum, {size}) => sum + size, 0);
    measured.requests = {before, opening: opening.length, sent, unpacked, playing: playing.map(({path}) => path), largest: [...opening].sort((a, b) => b.size - a.size).slice(0, 6).map(({path, size}) => [path, size])};
    check(91, 'Before the box is opened nothing is asked for but the box itself and its measurements', [...before].sort().join() === '/shared/lakeside-chess.js,/space/ship/chess-box.js', before);
    check(92, 'All that is fetched to open it comes to less than a megabyte, even unpacked, and nothing more is fetched while one plays', unpacked < 1_000_000 && opening.length > 10 && !playing.length, measured.requests);
    // With the game kept, somebody comes aboard again.
    stage1 = 'back again'; await page.reload(); await atBox(page); await wait(2500);
    // What was asked for before there was a game can't tell of one. After that a file is asked for by its bare name, and there has to be such a file.
    const known = new Set(all.filter(({stage}) => stage === 'on the way aboard').map(({url}) => url)), plain = ({url, path, method, host: to, body, status}: Asked) => method === 'GET' && !body && (known.has(url) || to === host && !/[?#]/.test(url) && (['/api/world', '/api/stream'].includes(path) || [200, 304].includes(status)));
    const odd = all.filter(row => row.stage !== 'on the way aboard' && !plain(row)); check(93, 'Nothing about the game is sent anywhere, while one plays or on coming back: every request is a plain one for a file or for the world, to this server, with nothing added', !odd.length && all.some(({stage}) => stage === 'back again'), odd); await gone(page, 'requests');
    const yard: string[] = []; for (const place of [null, {place: 'cabin', floor: 0, position: [1.93, 3], yaw: 0, pitch: 0}]) { const other = await come({...SIZES.laptop, place, ready: false, before: page => { page.on('request', r => { if (/chess/i.test(r.url().replace(/[?].*/, ''))) yard.push(r.url()); }); return Promise.resolve(); }}); await wait(4000); await gone(other, 'elsewhere'); }
    check(94, 'In the yard and the cottage nothing at all is asked for', !yard.length, yard);
  }
  return [asked];
}
