// Draws a page of the visitor's map as one SVG, and says the same in words. Ink on the site's paper, with a wash where
// the visitor has been. Everything is a presentation attribute, since the site's policy allows no inline styles.
import {areaAt, type Explored, type Standing} from '../../../shared/explored.ts';
import type {MapPlan, Point} from '../../../shared/map-plan.ts';
import {writeNames, wide, type Box, type Written} from './names.ts';

/** `note` says which turn of the Heartwood stair a marker is on. `home` is an object that was found, and is back in its place. */
export interface Marker {at: Point; kind: 'you' | 'left'; yaw?: number; id?: string; label: string; note?: string; home?: boolean; ringed?: boolean}

const INK = '#2f4038', PAPER = '#f3f0e6', WASH = '#ebd9b5', STAIR = '#e3cda2', TREAD = '#b89f73', TRUNK = '#b8996a';
const LEADER = '#857552', ROOF = '#cfae83';
const RED = '#b3432b', GOLD = '#c1983a', WATER = '#ccd8d2', RIPPLE = '#93aaa4', LEAVES = '#c5cda4', LEAF_EDGE = '#6f7f57', SAND = '#dcc79b', SOIL = '#cdb287';

const SERIF = `font-family="Georgia,'Times New Roman',serif"`;
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const round = (n: number) => Math.round(n * 10) / 10 || 0;

// A hand is never quite straight. The drift depends only on where the pen is, so a wall two rooms share and the edge
// of the wash beside it drift together.
const drift = ([x, y]: Point): Point => [x + .7 * Math.sin(x * .061 + y * .083) + .45 * Math.sin(y * .23 - x * .05), y + .7 * Math.sin(x * .079 - y * .057 + 2) + .45 * Math.sin(x * .21 + y * .04)];
function pen(line: readonly Point[], closed = false) {
  const points = closed ? [...line, line[0]] : line, out = [drift(points[0])];
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 7));
    for (let k = 1; k <= n; k++) out.push(drift([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]));
  }
  return 'M' + out.map(([x, y]) => `${round(x)} ${round(y)}`).join('L') + (closed ? 'Z' : '');
}
const shape = (d: string, fill: string, stroke = 'none', thick = 1) => `<path d="${d}" fill="${fill}"${stroke === 'none' ? '' : ` stroke="${stroke}" stroke-width="${thick}"`}/>`;

function yard({ground}: MapPlan, put: (p: Point) => Point, scale: number, thick: number) {
  const line = (points: readonly Point[], colour: string, width: number) => `<path d="${pen(points)}" fill="none" stroke="${colour}" stroke-width="${round(width)}"/>`;
  return ground.map(({kind, line: raw, closed}) => {
    const points = raw.map(put), d = pen(points, closed);
    if (kind === 'lake') {
      // The last two points close it below the page, and only the shore is inked.
      const shore = points.slice(0, -2), ripples = [1.6, 3].map(far => line(shore.map(([x, y]): Point => [x, y + far * scale]), RIPPLE, 1));
      return shape(d, WATER) + ripples.join('') + line(shore, INK, thick);
    }
    if (kind === 'wall') return line(points, INK, thick);
    if (kind === 'path') return line(points, INK, 1.1 * scale + 2 * thick) + line(points, SAND, 1.1 * scale);
    if (kind === 'canopy') return shape(d, LEAVES, LEAF_EDGE, thick);
    return shape(d, {oak: TRUNK, bed: SOIL, cottage: ROOF}[kind], INK, thick);
  }).join('');
}

const text = ({lines, at: [x, y], size, turned}: Written) => {
  const top = -(lines.length - 1) * size * 1.12 / 2 + size * .33;
  return `<text transform="translate(${round(x)} ${round(y)})${turned ? ' rotate(-90)' : ''}" font-size="${size}">` +
    lines.map((line, i) => `<tspan x="0" y="${round(top + i * size * 1.12)}">${escape(line)}</tspan>`).join(' ') + '</text>';
};

// Where rooms come out small there is blank paper above and below for the names that don't fit in them.
const margin = (plan: MapPlan, scale: number) => plan.page !== 'yard' && scale < 16 ? 26 : 0;

/** The widest the page can be drawn without being higher than `height`. */
export function widthWithin(plan: MapPlan, height: number) {
  const [west, south, east, north] = plan.bounds, deep = north - south;
  return (east - west) * (height - 2 * margin(plan, height / deep)) / deep;
}

// The least height a page is drawn in, however low the window, and what the rest of the panel takes of a taller one.
const LOWEST = 340, AROUND = 350;

/** How wide a page is drawn, and the height kept for it, in a panel with `across` pixels for it and a window `tall` pixels high.
 * Where there is room every page takes the same height, so the tabs stay put as the pages are turned. */
export function sheet(plan: MapPlan, across: number, tall: number) {
  const height = Math.max(0, Math.min(tall - AROUND, across));
  return {width: Math.floor(Math.min(across, widthWithin(plan, Math.max(LOWEST, height)))), height};
}

/** `width` is how many CSS pixels wide the page will be shown, so that lines and letters come out the size they are drawn. */
export function pageSvg(plan: MapPlan, markers: readonly Marker[], width = 340): string {
  const [west, south, east, north] = plan.bounds, scale = width / (east - west), above = margin(plan, scale);
  const height = Math.round((north - south) * scale) + 2 * above;
  const put = ([x, y]: Point): Point => [(x - west) * scale, (north - y) * scale + above];
  const thick = width < 500 ? 1.2 : 1.6, areas = plan.areas.map(a => ({...a, outline: a.outline.map(put)}));
  const walls = plan.walls.map(line => line.map(put)), treads = plan.treads.map(line => line.map(put)), trunk = plan.trunk?.map(put);
  const size = Math.round(Math.max(10, Math.min(13, 10 + (width - 340) / 100)) * 2) / 2;

  const dots = markers.map(m => put(m.at)), note = markers.find(m => m.note)?.note, well = put([0, .45]);
  const avoid = dots.map(([x, y]): Box => [x - 9, y - 9, x + 9, y + 9]);
  if (note) avoid.push([well[0] - wide(note, size) / 2, well[1] - size, well[0] + wide(note, size) / 2, well[1] + 4]);
  // In the yard a name may lie on the grass, but on nothing else that isn't its own.
  const ground = plan.ground.map(g => ({...g, line: g.line.map(put)}));
  const names = writeNames([
    ...areas.flatMap(({name, label, outline}) => name && label ? [{name, outline, at: put(label)}] : []),
    ...ground.flatMap(({name, label, line}) => name && label ? [{name, outline: line, at: put(label)}] : []),
  ], {width, height, size, avoid, lines: [...walls, ...treads, ...ground.filter(g => g.kind !== 'canopy').map(g => g.line)],
    areas: [...areas.filter(a => a.id !== 'yard'), ...ground.filter(g => g.closed)].map(a => 'outline' in a ? a.outline : a.line),
    ways: areas.filter(a => !a.name && !a.stair).map(a => a.outline), solid: [...areas.filter(a => a.stair).map(a => a.outline), ...trunk ? [trunk] : []]});

  const parts = [
    // Floors that lie over one another each show their edge.
    ...areas.map(a => shape(pen(a.outline, true), a.stair ? STAIR : WASH, plan.page === 'oak-heartwood' ? TREAD : 'none')),
    yard(plan, put, scale, thick),
    trunk ? shape(pen(trunk, true), TRUNK) : '',
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${treads.map(line => pen(line)).join('')}" stroke="${TREAD}" stroke-width="1"/>` +
      `<path d="${walls.map(line => pen(line)).join('')}" stroke="${INK}" stroke-width="${thick}"/></g>`,
    ...names.flatMap(({leader}) => leader ? [`<path d="M${leader[0].map(round).join(' ')}L${leader[1].map(round).join(' ')}" stroke="${LEADER}" stroke-width="1"/>` +
      `<circle cx="${round(leader[1][0])}" cy="${round(leader[1][1])}" r="1.8" fill="${LEADER}"/>`] : []),
    `<g fill="${INK}" text-anchor="middle" ${SERIF}>${names.map(text).join('')}</g>`,
    // The turn is written in the well of the stair, where nothing else is drawn.
    note ? `<text x="${round(well[0])}" y="${round(well[1])}" text-anchor="middle" ${SERIF} font-style="italic" font-size="${size}" fill="${RED}">${escape(note)}</text>` : '',
    ...markers.map((marker, i) => {
      const id = marker.id === undefined ? '' : ` data-id="${escape(marker.id)}"`, [x, y] = dots[i].map(round);
      const drawn = marker.kind === 'left' ? `<circle r="5" fill="${GOLD}" stroke="${INK}" stroke-width="1"/>${marker.ringed ? `<circle r="10.5" fill="none" stroke="${RED}" stroke-width="2"/>` : ''}`
        : `<g transform="rotate(${round((marker.yaw ?? 0) * 180 / Math.PI)})"><path d="M0-15.5L5-7H-5Z" fill="${RED}" stroke="${PAPER}" stroke-width="1"/><circle r="5.5" fill="${RED}" stroke="${PAPER}" stroke-width="2"/></g>`;
      return `<g data-kind="${marker.kind}"${id}${marker.ringed ? ' data-ringed=""' : ''} transform="translate(${x} ${y})"><title>${escape(marker.label)}</title>${drawn}</g>`;
    }),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

/** What the picture shows. A way through without a name isn't given one, and nothing is said of what is missing. */
export function pageWords(plan: MapPlan, markers: readonly Marker[]): string {
  const names = plan.areas.flatMap(a => a.name ?? []), said: string[] = [];
  if (plan.page === 'yard') said.push(`In sight from the start: ${plan.ground.flatMap(g => g.name ?? []).join(', ')}.`);
  else if (plan.areas.length) said.push(`Explored here: ${names.join(', ') || 'a way through, with no name'}.`);
  const things = (home: boolean) => markers.filter(m => m.kind === 'left' && !!m.home === home).map(m => m.label).join(', '), you = markers.find(m => m.kind === 'you');
  if (things(false)) said.push(`Left here: ${things(false)}.`);
  if (things(true)) said.push(`Back in place: ${things(true)}.`);
  if (you) said.push(`You are ${you.label}.`);
  return said.join(' ');
}

const TURNS = ['first turn', 'second turn', 'third turn'], turnOf = (surface = '') => TURNS[['30:0', '30:1', '30:2'].indexOf(surface)];
// Floors of the Heartwood that lie over one another on the page are told apart by how far down they are.
const DOWN: Record<string, string> = {'29': 'at the top of the stair', green: 'on the first turn', listening: 'on the first turn',
  knothole: 'one turn down', keeper: 'two turns down', '31': 'three turns down'};

/** Which turn of the Heartwood stair someone is on, if they are. */
export const turnWords = (at: Standing): string | undefined => at.place === 'treehouse' ? turnOf(at.surface) : undefined;

/** Where someone is, to follow "You are". */
export function standingWords(at: Standing): string {
  const area = areaAt(at), turn = turnWords(at);
  if (!area) return 'between rooms';
  if (turn) return `on the ${turn} of the stair`;
  if (area.name === null) return area.pages.length > 1 || area.id === 'cabin:stair' ? 'on the stairs' : 'in a passage';
  const name = area.id === 'yard' ? 'yard' : area.name;
  const where = /lookout|crown|shelves/i.test(name) ? 'at' : /deck|bridge|landing|crossing|walk|porch/i.test(name) ? 'on' : 'in';
  const down = at.place === 'treehouse' && Object.hasOwn(DOWN, at.surface ?? '') ? `, ${DOWN[at.surface ?? '']}` : '';
  return `${where} the ${name}${down}`;
}

const UP = /^(cottage-up|oak-canopy|oak-crown)$/, UNDER = /^(oak-heartwood|ship-hold)$/;
/** Where something was left, to follow its name. Null if the visitor's map doesn't have the place, which is then not to be named. */
export function leftWords(at: Standing, {areas}: Explored): string | null {
  const area = areaAt(at), page = area?.pages[0] ?? '';
  if (!area || area.id !== 'yard' && !areas.has(area.id)) return null;
  return `${UP.test(page) || area.id === 'ship:lookout' ? 'up ' : UNDER.test(page) ? 'down ' : ''}${standingWords(at)}`;
}
