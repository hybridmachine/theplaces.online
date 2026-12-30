// The captain's chess set aboard the Celestial, tried as a visitor would: by mouse, by touch and by keys. Start a server on a throwaway database first.
// Every check has a number of its own, whatever is run. Name one or more groups to run only those:
//   --games --saving --swallow --page --failures --layouts --motion --requests --captures --budgets
// CHESS_ONLY=byKeys,hints runs only the parts of a group with these names, for whoever is working on one. A name that no chosen group has is refused.
// Whatever is run, 113 is asked last: nobody's page may have had an error or a warning that no planted failure accounts for.
// The parts of a group run two at a time, and none has more than two pages at work, so that the machine keeps up. The groups run one after another. --budgets runs last and alone, so keep the machine quiet for it.
import {mkdir, writeFile} from 'node:fs/promises';
import {cpus, loadavg} from 'node:os';
import {chromium} from 'playwright';
import {budgets} from './chess-budgets-browser.ts';
import {failures, requests} from './chess-faults-browser.ts';
import {games} from './chess-games-browser.ts';
import {captures, layouts, motion} from './chess-look-browser.ts';
import {saving} from './chess-saving-browser.ts';
import {pages} from './chess-page-browser.ts';
import {senses} from './chess-senses-browser.ts';
import {swallow} from './chess-swallow-browser.ts';
import {each, leave, visit, type Kit, type VisitPage} from './chess-visitor.ts';

const base = process.env.SKY_PREVIEW_URL ?? 'http://127.0.0.1:4190', dir = process.env.CHESS_VALIDATION_DIR ?? 'docs/chess-validation';
const args = process.argv.slice(2), only = process.env.CHESS_ONLY?.split(','), results: {number: number; name: string; passed: boolean; detail: unknown}[] = [], stopped: {group: string; error: string}[] = [];
const wrong: Kit['wrong'] = {}, measured: Kit['measured'] = {}, launch = () => chromium.launch({headless: true, args: ['--use-gl=angle', '--mute-audio', ...process.env.SKY_GPU === 'metal' ? ['--use-angle=metal'] : []], ...process.env.BROWSER_EXECUTABLE && {executablePath: process.env.BROWSER_EXECUTABLE}});
const browser = await launch(), kit: Kit = {
  browser, base, dir, wrong, measured,
  check(number, name, passed, detail = '') { results.push({number, name, passed: !!passed, detail}); console.log(`${passed ? 'PASS' : 'FAIL'} ${number} ${name}${passed ? '' : ` · ${JSON.stringify(detail)}`}`); },
  async come(options) { const page = await visit(browser, base, options); there.add(page); return page; },
  async gone(page, name, allowed) { look(page, name, allowed); await leave(page); }
};
/** Everybody whose page hasn't been looked over yet. */
const there = new Set<VisitPage>();
/** Drivers remark on pictures being read back, which only a check does. Anything else has to be `allowed`, by whoever planted the failure that causes it. */
function look(page: VisitPage, name: string, allowed?: RegExp) {
  there.delete(page); const odd = [...page.errors, ...page.warnings].filter(text => !/GPU stall|ReadPixels|WebGL.*performance/i.test(text) && !allowed?.test(text));
  if (odd.length) wrong[name] = [...wrong[name] ?? [], ...odd];
}

const GROUPS = {games: games(kit), saving: saving(kit), swallow: swallow(kit), page: [...pages(kit), ...senses(kit)], failures: failures(kit), requests: requests(kit), layouts: layouts(kit), motion: motion(kit), captures: captures(kit)};
const unknown = args.filter(arg => !['budgets', ...Object.keys(GROUPS)].includes(arg.replace(/^--/, ''))); if (unknown.length) { console.error(`Unknown: ${unknown.join(' ')}`); process.exit(2); }
const alone = budgets(kit), started = Date.now(), took: Record<string, number> = {}, wanted = (name: string) => !args.length || args.includes(`--${name}`);
const parts = Object.entries({...GROUPS, budgets: alone}).flatMap(([name, runs]) => wanted(name) ? runs.map(run => run.name) : []), nobody = only?.filter(name => !parts.includes(name)) ?? [];
if (nobody.length) { console.error(`CHESS_ONLY names no part of what was chosen: ${nobody.join(', ')}. There are ${parts.join(', ')}.`); process.exit(2); }
await mkdir(dir, {recursive: true});
const attempt = async (group: string, run: () => Promise<void>) => {
  const late = new Promise<never>((_, fail) => { setTimeout(() => { fail(new Error('Not over after eight minutes')); }, 480_000).unref(); });
  try { await Promise.race([run(), late]); } catch (cause) { const error = cause instanceof Error ? cause.stack ?? cause.message : String(cause); stopped.push({group: `${group}: ${run.name}`, error}); console.log(`STOPPED ${group}: ${run.name} · ${error.split('\n').filter(line => !/node_modules|node:internal/.test(line)).slice(0, 5).join(' ')}`); }
};
for (const [name, runs] of Object.entries(GROUPS)) if (wanted(name)) { const since = Date.now(); await each(runs.filter(run => !only || only.includes(run.name)), run => attempt(name, run)); took[name] = Math.round((Date.now() - since) / 1000); }

if (wanted('budgets')) {
  const since = Date.now(), load = loadavg().map(v => +v.toFixed(1)); measured.loadBefore = load;
  for (const run of alone) if (!only || only.includes(run.name)) { await attempt('budgets', run); for (const context of browser.contexts()) await context.close(); }   // or a part that is late would go on, and slow the next
  took.budgets = Math.round((Date.now() - since) / 1000);
}
for (const page of there) look(page, `left behind: ${page.url()}`);   // by a part that stopped, or forgot them
kit.check(113, 'No page had an error or a warning of its own, but for those that a failure planted there causes', !Object.keys(wrong).length, wrong);
const version = browser.version(); await browser.close();
results.sort((a, b) => a.number - b.number); const failed = results.filter(({passed}) => !passed), seconds = Math.round((Date.now() - started) / 1000);
await writeFile(`${dir}/browser-results.json`, `${JSON.stringify({at: new Date(started).toISOString(), seconds, took, browser: version, machine: `${cpus()[0].model}, ${cpus().length} cores`, load: loadavg().map(v => +v.toFixed(1)), groups: args, passed: results.length - failed.length, failed: failed.length, stopped, wrong, measured, results}, null, 1)}\n`);
console.log(`${results.length - failed.length} passed, ${failed.length} failed, ${stopped.length} stopped in ${seconds} s`, took, wrong); if (failed.length || stopped.length) process.exitCode = 1;
