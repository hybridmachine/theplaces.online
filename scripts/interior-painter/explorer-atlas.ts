import type {Butterfly, Illustrations, StarChart} from './illustrations.ts';
import {context2d} from '../shared-painter/canvas.ts';
// Deterministic procedural cartography, celestial star chart, botanical/alpine field plate,
// entomology butterfly specimen case, brass instrument dials, and composited maritime storm-ship
// oil painting atlas (`explorer-atlas.webp`, 2048×2048).
// Runs offline inside headless Chromium via scripts/prepare-interior-assets.ts.

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paperBase(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rand: () => number, {base = [234, 222, 196], warm = 14, stain = .16} = {}) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(x, y, w, h);
  // Subtle tea-stained watercolor washes and edge aging.
  for (let i = 0; i < 24; i++) {
    const cx = x + rand() * w, cy = y + rand() * h, r = (0.14 + rand() * 0.28) * Math.max(w, h);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    const d = (rand() - .45) * warm;
    gr.addColorStop(0, `rgba(${Math.round(base[0] - 28 + d)},${Math.round(base[1] - 34 + d)},${Math.round(base[2] - 46 + d)},${(0.04 + rand() * 0.06).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(180,155,115,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  // Fine paper fibre speckles.
  for (let i = 0; i < Math.round(w * h / 520); i++) {
    const px = x + rand() * w, py = y + rand() * h;
    const dark = rand() > .45;
    g.fillStyle = dark ? `rgba(92,72,48,${(0.04 + rand() * 0.07).toFixed(3)})` : `rgba(255,250,240,${(0.05 + rand() * 0.08).toFixed(3)})`;
    g.fillRect(px, py, 1 + rand() * 1.4, 1);
  }
  // Gentle edge vignette.
  const vig = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * .28, x + w / 2, y + h / 2, Math.hypot(w, h) * .56);
  vig.addColorStop(0, 'rgba(120,90,54,0)');
  vig.addColorStop(1, `rgba(116,84,48,${stain})`);
  g.fillStyle = vig; g.fillRect(x, y, w, h);
  g.restore();
}

function drawCompassRose(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, {points = 16, ink = '#4a3622', gold = '#b88b3c', accent = '#8b3a2b'} = {}) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = ink; g.lineWidth = Math.max(.8, r * .035);
  g.beginPath(); g.arc(0, 0, r * .92, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(0, 0, r * .76, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2 - Math.PI / 2;
    const isCard = i % (points / 4) === 0;
    const isInter = !isCard && i % (points / 8) === 0;
    const len = isCard ? r * 1.04 : isInter ? r * .78 : r * .55;
    const halfW = isCard ? r * .17 : isInter ? r * .12 : r * .07;
    const aL = a - Math.PI / 2, aR = a + Math.PI / 2;
    // Left half (lit/gold)
    g.beginPath(); g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    g.lineTo(Math.cos(aL) * halfW, Math.sin(aL) * halfW);
    g.closePath();
    g.fillStyle = isCard && i === 0 ? accent : gold; g.fill();
    // Right half (ink)
    g.beginPath(); g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    g.lineTo(Math.cos(aR) * halfW, Math.sin(aR) * halfW);
    g.closePath();
    g.fillStyle = ink; g.fill();
  }
  g.beginPath(); g.arc(0, 0, r * .13, 0, Math.PI * 2);
  g.fillStyle = '#e8d7b2'; g.fill(); g.stroke();
  g.restore();
}

function subdivideCoast(pts: number[][], rand: () => number, levels = 3, rough = .16) {
  let cur = pts;
  for (let l = 0; l < levels; l++) {
    const next = [];
    const amp = rough * Math.pow(.54, l);
    for (let i = 0; i < cur.length; i++) {
      const a = cur[i], b = cur[(i + 1) % cur.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      const disp = (rand() - .5) * 2 * amp * len;
      next.push(a, [(a[0] + b[0]) / 2 - (dy / (len || 1)) * disp, (a[1] + b[1]) / 2 + (dx / (len || 1)) * disp]);
    }
    cur = next;
  }
  return cur;
}

function drawPolygon(g: CanvasRenderingContext2D, pts: number[][], ox: number, oy: number, sx: number, sy: number) {
  g.beginPath();
  pts.forEach(([px, py], i) => {
    const x = ox + px * sx, y = oy + py * sy;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.closePath();
}

// ── Region A: Vintage World & Ocean Chart (0..1024, 0..512) ──
function paintWorldMap(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rand: () => number) {
  paperBase(g, x, y, w, h, rand, {base: [232, 220, 192], warm: 16, stain: .20});
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const pad = 24, mx = x + pad, my = y + pad, mw = w - pad * 2, mh = h - pad * 2;

  // Delicate pale antique-sea tint inside neatline.
  const sea = g.createLinearGradient(mx, my, mx, my + mh);
  sea.addColorStop(0, 'rgba(182,199,198,0.22)');
  sea.addColorStop(.5, 'rgba(196,210,204,0.16)');
  sea.addColorStop(1, 'rgba(176,192,194,0.24)');
  g.fillStyle = sea; g.fillRect(mx, my, mw, mh);

  // Graticule (lat/lon lines) and tropics.
  g.strokeStyle = 'rgba(84,64,42,0.22)'; g.lineWidth = 1;
  for (let i = 1; i < 12; i++) {
    const gx = mx + (mw * i) / 12;
    g.beginPath(); g.moveTo(gx, my); g.lineTo(gx, my + mh); g.stroke();
  }
  for (let j = 1; j < 6; j++) {
    const gy = my + (mh * j) / 6;
    g.beginPath(); g.moveTo(mx, gy); g.lineTo(mx + mw, gy); g.stroke();
  }
  // Equator & Tropics (dashed).
  g.save();
  g.strokeStyle = 'rgba(126,64,42,0.34)'; g.lineWidth = 1.2; g.setLineDash([6, 4]);
  for (const frac of [.28, .52, .74]) {
    g.beginPath(); g.moveTo(mx, my + mh * frac); g.lineTo(mx + mw, my + mh * frac); g.stroke();
  }
  g.restore();

  // Rhumb lines radiating from Atlantic & Indian Ocean rose hubs.
  const hubs = [[mx + mw * .38, my + mh * .58], [mx + mw * .71, my + mh * .69]];
  g.strokeStyle = 'rgba(104,78,52,0.14)'; g.lineWidth = .8;
  for (const [hx, hy] of hubs) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * mw * .9, hy + Math.sin(a) * mw * .9); g.stroke();
    }
  }

  // Hand-plotted continent polygons with organic fractal coastline subdivision.
  const lands = [
    // North America
    {col: '#cbb688', pts: [[.07,.16],[.13,.12],[.21,.13],[.27,.16],[.31,.21],[.30,.27],[.26,.31],[.25,.37],[.22,.40],[.19,.44],[.16,.48],[.18,.51],[.15,.51],[.12,.45],[.11,.38],[.09,.31],[.06,.23]]},
    // Greenland
    {col: '#d2c29a', pts: [[.31,.09],[.37,.08],[.41,.13],[.38,.20],[.34,.21],[.31,.16]]},
    // South America
    {col: '#c6b081', pts: [[.20,.52],[.25,.53],[.30,.58],[.33,.64],[.31,.72],[.27,.80],[.24,.88],[.21,.87],[.21,.76],[.19,.66],[.18,.57]]},
    // Europe
    {col: '#cdb88b', pts: [[.45,.18],[.50,.14],[.56,.13],[.61,.17],[.60,.25],[.57,.31],[.53,.33],[.48,.34],[.45,.30],[.46,.24]]},
    // British Isles
    {col: '#c8b284', pts: [[.43,.22],[.45,.21],[.455,.26],[.435,.27]]},
    // Africa
    {col: '#c4ab7a', pts: [[.45,.37],[.52,.36],[.58,.39],[.62,.46],[.64,.53],[.60,.62],[.58,.72],[.54,.80],[.50,.79],[.48,.69],[.47,.58],[.43,.50],[.42,.43]]},
    // Madagascar
    {col: '#c2a978', pts: [[.625,.66],[.645,.66],[.64,.74],[.62,.73]]},
    // Asia & Middle East
    {col: '#cbb587', pts: [[.60,.15],[.68,.12],[.78,.13],[.88,.16],[.93,.22],[.90,.30],[.85,.36],[.83,.44],[.79,.48],[.75,.45],[.72,.51],[.68,.49],[.65,.43],[.60,.41],[.58,.34],[.61,.26]]},
    // Japan / Pacific islands
    {col: '#c8b284', pts: [[.89,.31],[.915,.29],[.92,.35],[.895,.37]]},
    {col: '#c4ae80', pts: [[.80,.53],[.84,.54],[.85,.57],[.80,.56]]},
    // Australia
    {col: '#c7ae7d', pts: [[.79,.64],[.86,.62],[.91,.67],[.91,.75],[.86,.79],[.80,.77],[.78,.71]]},
    // New Zealand
    {col: '#c6b082', pts: [[.94,.77],[.96,.76],[.955,.83],[.935,.82]]},
    // Antarctica
    {col: '#d9ceb2', pts: [[.05,.93],[.25,.91],[.48,.92],[.72,.91],[.94,.93],[.96,.98],[.04,.98]]},
  ].map(l => ({...l, pts: subdivideCoast(l.pts, rand, 3, .14)}));

  // Coastal water-ripple halo around each landmass.
  for (const land of lands) {
    drawPolygon(g, land.pts, mx, my, mw, mh);
    g.strokeStyle = 'rgba(92,118,122,0.22)'; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
    g.strokeStyle = 'rgba(92,118,122,0.16)'; g.lineWidth = 3; g.stroke();
  }
  // Land fill + warm coastal tint + sepia ink coastline.
  for (const land of lands) {
    drawPolygon(g, land.pts, mx, my, mw, mh);
    g.fillStyle = land.col; g.fill();
    g.save(); g.clip();
    g.strokeStyle = 'rgba(138,104,64,0.26)'; g.lineWidth = 10; g.stroke();
    g.restore();
    drawPolygon(g, land.pts, mx, my, mw, mh);
    g.strokeStyle = '#533c26'; g.lineWidth = 1.4; g.lineJoin = 'round'; g.stroke();
  }

  // Tiny mountain ridge hachures on major ranges.
  const ridges = [
    [[.11,.24],[.14,.33],[.17,.41]],
    [[.22,.58],[.23,.68],[.23,.79]],
    [[.49,.27],[.53,.28],[.57,.27]],
    [[.69,.32],[.75,.34],[.81,.32]],
  ];
  g.strokeStyle = 'rgba(92,66,42,0.52)'; g.lineWidth = 1.1;
  for (const r of ridges) {
    for (let i = 0; i < r.length - 1; i++) {
      for (let s = 0; s < 5; s++) {
        const t = s / 5;
        const px = mx + (r[i][0] + (r[i + 1][0] - r[i][0]) * t) * mw;
        const py = my + (r[i][1] + (r[i + 1][1] - r[i][1]) * t) * mh;
        g.beginPath(); g.moveTo(px - 4, py + 3); g.lineTo(px, py - 3.5); g.lineTo(px + 4, py + 3); g.stroke();
      }
    }
  }

  // Historic maritime expedition voyage tracks (dashed crimson-sepia curves).
  g.save();
  g.strokeStyle = 'rgba(138,52,36,0.68)'; g.lineWidth = 1.6; g.setLineDash([7, 5]);
  const routes = [
    [[.44,.28],[.36,.35],[.26,.44],[.23,.50]],
    [[.45,.34],[.39,.52],[.44,.70],[.54,.84],[.68,.64],[.75,.52]],
    [[.22,.89],[.10,.82],[.03,.66]],
    [[.97,.66],[.90,.55],[.82,.58]],
  ];
  for (const rt of routes) {
    g.beginPath();
    rt.forEach(([rx, ry], i) => {
      const px = mx + rx * mw, py = my + ry * mh;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    });
    g.stroke();
  }
  g.restore();

  // Ornate compass roses in open Atlantic & Indian oceans.
  drawCompassRose(g, mx + mw * .38, my + mh * .58, 30);
  drawCompassRose(g, mx + mw * .71, my + mh * .69, 22, {points: 8});

  // Vintage title cartouche (lower-left Pacific).
  const cx = mx + mw * .045, cy = my + mh * .64, cw = 132, ch = 64;
  g.fillStyle = 'rgba(238,228,202,0.92)';
  g.strokeStyle = '#533c26'; g.lineWidth = 1.8;
  g.fillRect(cx, cy, cw, ch); g.strokeRect(cx, cy, cw, ch);
  g.lineWidth = .9; g.strokeRect(cx + 4, cy + 4, cw - 8, ch - 8);
  g.fillStyle = '#4a3520'; g.textAlign = 'center';
  g.font = 'bold 12px Georgia, serif'; g.fillText('ORBIS TABULA', cx + cw / 2, cy + 26);
  g.font = 'italic 9.5px Georgia, serif'; g.fillText('Terra et Mare', cx + cw / 2, cy + 42);
  g.font = '8px Georgia, serif'; g.fillText('MDCCCLXXXIV', cx + cw / 2, cy + 54);

  // Outer neatline & alternating degree-block border.
  g.strokeStyle = '#4a3622'; g.lineWidth = 2.2;
  g.strokeRect(mx, my, mw, mh);
  g.lineWidth = 1.2;
  g.strokeRect(mx - 8, my - 8, mw + 16, mh + 16);
  const segX = 24, segY = 12;
  for (let i = 0; i < segX; i++) {
    if (i % 2 === 0) {
      g.fillStyle = '#5c442c';
      g.fillRect(mx + (mw * i) / segX, my - 7, mw / segX, 6);
      g.fillRect(mx + (mw * i) / segX, my + mh + 1, mw / segX, 6);
    }
  }
  for (let j = 0; j < segY; j++) {
    if (j % 2 === 0) {
      g.fillStyle = '#5c442c';
      g.fillRect(mx - 7, my + (mh * j) / segY, 6, mh / segY);
      g.fillRect(mx + mw + 1, my + (mh * j) / segY, 6, mh / segY);
    }
  }
  g.restore();
}

// ── Regions B & C: Celestial Hemisphere Star Charts (256×256 each) ──
function paintStarChart(g: CanvasRenderingContext2D, x: number, y: number, size: number, rand: () => number, {title, constellations, milkyAngle}: StarChart) {
  paperBase(g, x, y, size, size, rand, {base: [232, 222, 198], warm: 12, stain: .16});
  g.save();
  g.beginPath(); g.rect(x, y, size, size); g.clip();
  const cx = x + size / 2, cy = y + size * .472, r = size * .372;

  // Parchment mat border & title.
  g.strokeStyle = '#533d28'; g.lineWidth = 1.5;
  g.strokeRect(x + 10, y + 10, size - 20, size - 20);
  g.lineWidth = .7;
  g.strokeRect(x + 14, y + 14, size - 28, size - 28);

  // Deep Prussian-indigo sky dome.
  const sky = g.createRadialGradient(cx, cy, r * .1, cx, cy, r);
  sky.addColorStop(0, '#213654');
  sky.addColorStop(.72, '#172740');
  sky.addColorStop(1, '#101c30');
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = sky; g.fill();

  // Clip inside sky circle.
  g.save();
  g.beginPath(); g.arc(cx, cy, r - 1, 0, Math.PI * 2); g.clip();

  // Milky Way translucent dusty band.
  g.save();
  g.translate(cx, cy); g.rotate(milkyAngle);
  const mwGrad = g.createLinearGradient(0, -r * .36, 0, r * .36);
  mwGrad.addColorStop(0, 'rgba(195,212,235,0)');
  mwGrad.addColorStop(.5, 'rgba(195,212,235,0.16)');
  mwGrad.addColorStop(1, 'rgba(195,212,235,0)');
  g.fillStyle = mwGrad; g.fillRect(-r, -r * .36, r * 2, r * .72);
  g.restore();

  // Celestial coordinate grid (concentric declinations + RA spokes).
  g.strokeStyle = 'rgba(194,168,108,0.22)'; g.lineWidth = .75;
  for (const f of [.28, .56, .82]) { g.beginPath(); g.arc(cx, cy, r * f, 0, Math.PI * 2); g.stroke(); }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke();
  }
  // Golden ecliptic arc.
  g.strokeStyle = 'rgba(218,180,96,0.52)'; g.lineWidth = 1.1; g.setLineDash([4, 3]);
  g.beginPath(); g.ellipse(cx, cy + r * .08, r * .86, r * .52, -.25, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);

  // Field stars (background pinpoints).
  for (let i = 0; i < 140; i++) {
    const rad = Math.sqrt(rand()) * (r - 5), ang = rand() * Math.PI * 2;
    const sx = cx + Math.cos(ang) * rad, sy = cy + Math.sin(ang) * rad;
    const sr = .4 + rand() * 1.1;
    g.fillStyle = `rgba(246,238,214,${(0.35 + rand() * 0.55).toFixed(2)})`;
    g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
  }

  // Named constellations (golden connect lines + bright stars).
  for (const con of constellations) {
    g.strokeStyle = 'rgba(228,196,120,0.68)'; g.lineWidth = 1.05;
    g.beginPath();
    con.lines.forEach(([i, j]) => {
      const a = con.pts[i], b = con.pts[j];
      g.moveTo(cx + a[0] * r, cy + a[1] * r);
      g.lineTo(cx + b[0] * r, cy + b[1] * r);
    });
    g.stroke();
    for (const [px, py, mag = 2.1] of con.pts) {
      const sx = cx + px * r, sy = cy + py * r;
      g.fillStyle = 'rgba(255,244,205,0.30)';
      g.beginPath(); g.arc(sx, sy, mag * 1.8, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff9e6';
      g.beginPath(); g.arc(sx, sy, mag * .82, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();

  // Graduated brass outer ring.
  g.strokeStyle = '#9c7838'; g.lineWidth = 3.2;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#4a3622'; g.lineWidth = 1.1;
  g.beginPath(); g.arc(cx, cy, r + 4.5, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    const len = k % 3 === 0 ? 4.5 : 2.5;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * (r + 1));
    g.lineTo(cx + Math.cos(a) * (r + 1 + len), cy + Math.sin(a) * (r + 1 + len));
    g.stroke();
  }
  g.fillStyle = '#4a3622'; g.font = 'bold 8.5px Georgia, serif'; g.textAlign = 'center';
  g.fillText(title, cx, y + size - 19);
  g.restore();
}

// ── Region D: Coastal & Archipelago Expedition Chart (0..256, 768..1024) ──
function paintCoastalChart(g: CanvasRenderingContext2D, x: number, y: number, size: number, rand: () => number) {
  paperBase(g, x, y, size, size, rand, {base: [232, 221, 194], warm: 15, stain: .19});
  g.save();
  g.beginPath(); g.rect(x, y, size, size); g.clip();
  const pad = 16, mx = x + pad, my = y + pad, ms = size - pad * 2;

  g.fillStyle = 'rgba(176,202,202,0.28)'; g.fillRect(mx, my, ms, ms);
  // Subtle sounding grid.
  g.strokeStyle = 'rgba(84,64,42,0.18)'; g.lineWidth = .8;
  for (let i = 1; i < 6; i++) {
    g.beginPath(); g.moveTo(mx + ms * i / 6, my); g.lineTo(mx + ms * i / 6, my + ms); g.stroke();
    g.beginPath(); g.moveTo(mx, my + ms * i / 6); g.lineTo(mx + ms, my + ms * i / 6); g.stroke();
  }

  // Archipelago & headland polygons with fractal coastlines & elevation contours.
  const islands = [
    [[.04,.06],[.38,.05],[.45,.16],[.36,.28],[.24,.34],[.15,.44],[.04,.46]],
    [[.56,.20],[.72,.18],[.80,.28],[.76,.42],[.62,.45],[.52,.36]],
    [[.32,.56],[.46,.53],[.54,.64],[.48,.76],[.34,.75],[.28,.66]],
    [[.68,.62],[.86,.60],[.93,.74],[.84,.88],[.70,.85],[.64,.74]],
  ].map(pts => subdivideCoast(pts, rand, 3, .16));
  for (const pts of islands) {
    drawPolygon(g, pts, mx, my, ms, ms);
    g.strokeStyle = 'rgba(88,120,122,0.28)'; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#c8b689'; g.fill();
    g.strokeStyle = '#4e3924'; g.lineWidth = 1.5; g.stroke();
    // Inner contour ring.
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const inner = pts.map(([px, py]) => [cx + (px - cx) * .56, cy + (py - cy) * .56]);
    drawPolygon(g, inner, mx, my, ms, ms);
    g.fillStyle = '#b9a374'; g.fill();
    g.strokeStyle = 'rgba(82,60,38,0.45)'; g.lineWidth = .9; g.stroke();
  }

  // Dashed crimson voyage track weaving through channel.
  g.strokeStyle = 'rgba(142,48,34,0.75)'; g.lineWidth = 1.6; g.setLineDash([5, 4]);
  g.beginPath();
  [[.08,.76],[.22,.62],[.44,.46],[.54,.38],[.78,.52],[.94,.46]].forEach(([px, py], i) => {
    if (i === 0) g.moveTo(mx + px * ms, my + py * ms); else g.lineTo(mx + px * ms, my + py * ms);
  });
  g.stroke(); g.setLineDash([]);

  drawCompassRose(g, mx + ms * .20, my + ms * .83, 22, {points: 8});
  g.strokeStyle = '#4a3622'; g.lineWidth = 2; g.strokeRect(mx, my, ms, ms);
  g.lineWidth = .9; g.strokeRect(mx - 4, my - 4, ms + 8, ms + 8);
  g.restore();
}

// ── Region E-left: Botanical Field Plate (256..384, 768..1024) ──
function paintBotanicalPlate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rand: () => number) {
  paperBase(g, x, y, w, h, rand, {base: [238, 232, 214], warm: 10, stain: .14});
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.strokeStyle = '#5c4934'; g.lineWidth = 1.2; g.strokeRect(x + 10, y + 10, w - 20, h - 20);

  // Botanical fern & wildflower stem study.
  const cx = x + w * .50, baseY = y + h * .82;
  g.strokeStyle = '#475c38'; g.lineWidth = 2.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx, baseY); g.quadraticCurveTo(cx - 8, y + h * .50, cx + 4, y + h * .20); g.stroke();
  // Paired botanical leaves along stem.
  for (let i = 0; i < 6; i++) {
    const t = .16 + i * .115;
    const sy = baseY - (baseY - (y + h * .22)) * t;
    const sx = cx + Math.sin(t * 3.1) * 4;
    const len = (1 - t * .45) * 34;
    for (const dir of [-1, 1]) {
      g.save();
      g.translate(sx, sy); g.rotate(dir * (.62 - t * .18));
      g.beginPath(); g.moveTo(0, 0);
      g.quadraticCurveTo(dir * len * .5, -9, dir * len, -2);
      g.quadraticCurveTo(dir * len * .5, 8, 0, 0);
      g.fillStyle = i % 2 === 0 ? '#5b7548' : '#6c8454'; g.fill();
      g.strokeStyle = '#364928'; g.lineWidth = .9; g.stroke();
      g.restore();
    }
  }
  // Wild lakeside blue-violet blossoms at crest.
  const blooms = [[cx + 4, y + h * .19, 13], [cx - 14, y + h * .28, 10], [cx + 16, y + h * .30, 10]];
  for (const [bx, by, br] of blooms) {
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
      g.beginPath(); g.ellipse(bx + Math.cos(a) * br * .58, by + Math.sin(a) * br * .58, br * .46, br * .28, a, 0, Math.PI * 2);
      g.fillStyle = '#536e94'; g.fill(); g.strokeStyle = '#314460'; g.lineWidth = .7; g.stroke();
    }
    g.beginPath(); g.arc(bx, by, br * .26, 0, Math.PI * 2); g.fillStyle = '#d4aa4a'; g.fill();
  }
  // Fine root tendrils & specimen caption.
  g.strokeStyle = '#73583a'; g.lineWidth = 1;
  for (let r = -2; r <= 2; r++) {
    g.beginPath(); g.moveTo(cx, baseY); g.quadraticCurveTo(cx + r * 9, baseY + 12, cx + r * 14, baseY + 22); g.stroke();
  }
  g.fillStyle = '#4c3a28'; g.font = 'italic 8.5px Georgia, serif'; g.textAlign = 'center';
  g.fillText('Fig. IV · Flora', cx, y + h - 18);
  g.restore();
}

// ── Region E-right: Alpine Peak Topographic Plate (384..512, 768..1024) ──
function paintAlpinePlate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rand: () => number) {
  paperBase(g, x, y, w, h, rand, {base: [236, 229, 210], warm: 12, stain: .15});
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const pad = 12, mx = x + pad, my = y + pad, mw = w - pad * 2, mh = h - pad * 2;

  // Pale sky watercolor wash.
  const sky = g.createLinearGradient(mx, my, mx, my + mh * .62);
  sky.addColorStop(0, 'rgba(154,180,196,0.42)');
  sky.addColorStop(1, 'rgba(232,226,208,0.12)');
  g.fillStyle = sky; g.fillRect(mx, my, mw, mh * .62);

  // Distant sunlit alpine peak.
  g.beginPath();
  g.moveTo(mx, my + mh * .66);
  g.lineTo(mx + mw * .24, my + mh * .36);
  g.lineTo(mx + mw * .46, my + mh * .44);
  g.lineTo(mx + mw * .64, my + mh * .20);
  g.lineTo(mx + mw * .84, my + mh * .42);
  g.lineTo(mx + mw, my + mh * .34);
  g.lineTo(mx + mw, my + mh * .76);
  g.lineTo(mx, my + mh * .76);
  g.closePath();
  g.fillStyle = '#8b999c'; g.fill();
  g.strokeStyle = '#3f484a'; g.lineWidth = 1.2; g.stroke();

  // Snow-lit east face of central peak.
  g.beginPath();
  g.moveTo(mx + mw * .64, my + mh * .20);
  g.lineTo(mx + mw * .78, my + mh * .44);
  g.lineTo(mx + mw * .60, my + mh * .48);
  g.closePath();
  g.fillStyle = '#eee8d9'; g.fill();

  // Midground forested ridge.
  g.beginPath();
  g.moveTo(mx, my + mh * .60);
  g.quadraticCurveTo(mx + mw * .35, my + mh * .50, mx + mw * .68, my + mh * .64);
  g.lineTo(mx + mw, my + mh * .58);
  g.lineTo(mx + mw, my + mh * .86);
  g.lineTo(mx, my + mh * .86);
  g.closePath();
  g.fillStyle = '#5c7258'; g.fill();
  g.strokeStyle = '#364633'; g.lineWidth = 1; g.stroke();

  // Foreground lake reflection strip & sepia elevation notes.
  g.fillStyle = 'rgba(138,166,174,0.45)'; g.fillRect(mx, my + mh * .76, mw, mh * .10);
  g.strokeStyle = '#54402c'; g.lineWidth = 1.2; g.strokeRect(mx, my, mw, mh);
  g.fillStyle = '#4c3a28'; g.font = 'italic 8.5px Georgia, serif'; g.textAlign = 'center';
  g.fillText('Elev. 2,840 m', x + w / 2, y + h - 18);
  g.restore();
}

// ── Region F: Framed Butterfly Specimen Case Plate (512..1024, 512..896) ──
function drawButterfly(g: CanvasRenderingContext2D, cx: number, cy: number, scale: number, spec: Butterfly) {
  g.save();
  g.translate(cx, cy);
  g.scale(scale, scale);

  // Soft pinning shadow on linen board.
  g.save();
  g.translate(2.5, 4);
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    g.fillStyle = 'rgba(65,52,36,0.18)';
    g.beginPath(); g.moveTo(2, -3); g.bezierCurveTo(18, -32, 48, -30, 44, -4); g.bezierCurveTo(40, 8, 18, 8, 2, 4); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(2, 4); g.bezierCurveTo(22, 6, 36, 20, 26, 34); g.bezierCurveTo(16, 40, 6, 28, 2, 14); g.closePath(); g.fill();
    g.restore();
  }
  g.restore();

  // Symmetrical left & right wings.
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);

    // Forewing
    g.beginPath();
    g.moveTo(2, -4);
    g.bezierCurveTo(18, -34, 50, -32, 46, -4);
    g.bezierCurveTo(42, 9, 18, 9, 2, 4);
    g.closePath();
    const fg = g.createRadialGradient(14, -10, 4, 24, -12, 40);
    fg.addColorStop(0, spec.inner);
    fg.addColorStop(.72, spec.mid);
    fg.addColorStop(1, spec.edge);
    g.fillStyle = fg; g.fill();
    g.strokeStyle = spec.edge; g.lineWidth = 3.2; g.stroke();

    // Hindwing (with optional swallowtail tip).
    g.beginPath();
    g.moveTo(2, 4);
    g.bezierCurveTo(24, 6, 38, 20, 26, 34);
    if (spec.tail) { g.lineTo(24, 44); g.lineTo(19, 35); }
    g.bezierCurveTo(13, 38, 6, 28, 2, 14);
    g.closePath();
    const hg = g.createRadialGradient(12, 16, 3, 18, 20, 28);
    hg.addColorStop(0, spec.inner);
    hg.addColorStop(.74, spec.mid);
    hg.addColorStop(1, spec.edge);
    g.fillStyle = hg; g.fill();
    g.strokeStyle = spec.edge; g.lineWidth = 2.6; g.stroke();

    // Wing venation / tiger stripes.
    g.strokeStyle = spec.vein; g.lineWidth = spec.stripe ? 2.2 : 1.1;
    for (const [vx, vy] of [[38, -20], [42, -10], [36, 0], [28, 16], [20, 28]]) {
      g.beginPath(); g.moveTo(4, vy > 5 ? 6 : -2); g.quadraticCurveTo(vx * .52, vy * .58, vx, vy); g.stroke();
    }

    // Marginal dots or vivid eyespots (ocelli).
    if (spec.eyespot) {
      g.beginPath(); g.arc(28, -14, 6.2, 0, Math.PI * 2); g.fillStyle = spec.spotBg; g.fill();
      g.beginPath(); g.arc(28, -14, 3.6, 0, Math.PI * 2); g.fillStyle = spec.spotCore; g.fill();
      g.beginPath(); g.arc(26.5, -15.5, 1.3, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
      g.beginPath(); g.arc(19, 22, 4.6, 0, Math.PI * 2); g.fillStyle = spec.spotBg; g.fill();
      g.beginPath(); g.arc(19, 22, 2.5, 0, Math.PI * 2); g.fillStyle = spec.spotCore; g.fill();
    } else {
      g.fillStyle = spec.dots ?? '#f7f3e8';
      for (const [dx, dy] of [[42, -17], [44, -9], [41, -1], [29, 24], [22, 31]]) {
        g.beginPath(); g.arc(dx, dy, 1.8, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }

  // Thorax, abdomen, antennae & brass entomology pin head.
  g.fillStyle = '#241c16';
  g.beginPath(); g.ellipse(0, -1, 3.2, 7.5, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(0, 12, 2.3, 9.5, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2b221a'; g.lineWidth = 1.1;
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * 1.5, -7); g.quadraticCurveTo(s * 7, -19, s * 13, -24); g.stroke();
    g.beginPath(); g.arc(s * 13, -24, 1.3, 0, Math.PI * 2); g.fill();
  }
  g.beginPath(); g.arc(0, -2, 1.8, 0, Math.PI * 2); g.fillStyle = '#d4af52'; g.fill();
  g.restore();
}

function paintButterflyCase(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rand: () => number) {
  paperBase(g, x, y, w, h, rand, {base: [238, 233, 220], warm: 8, stain: .13});
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();

  // Subtle woven linen grain & inner shadowbox recess border.
  g.strokeStyle = 'rgba(130,116,96,0.16)'; g.lineWidth = 1;
  for (let gx = x + 16; gx < x + w; gx += 16) { g.beginPath(); g.moveTo(gx, y); g.lineTo(gx, y + h); g.stroke(); }
  for (let gy = y + 16; gy < y + h; gy += 16) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x + w, gy); g.stroke(); }
  g.strokeStyle = 'rgba(84,66,44,0.45)'; g.lineWidth = 2;
  g.strokeRect(x + 12, y + 12, w - 24, h - 24);

  // Museum title header.
  g.fillStyle = '#4c3c2a'; g.font = 'bold 11px Georgia, serif'; g.textAlign = 'center';
  g.fillText('LEPIDOPTERA · SPECIMINA COLLECTA', x + w / 2, y + 32);

  // 6 jewel-like pinned butterflies in a 3×2 curated arrangement.
  const species: Butterfly[] = [
    {name: 'Morpho menelaus', inner: '#4cb5f5', mid: '#1c6ec4', edge: '#181c26', vein: 'rgba(14,32,68,0.55)', dots: '#eef6ff'},
    {name: 'Papilio glaucus', inner: '#f8df6e', mid: '#e0b330', edge: '#1e1915', vein: '#221c16', stripe: true, tail: true, dots: '#f9e38c'},
    {name: 'Danaus plexippus', inner: '#f08b2d', mid: '#d65e18', edge: '#1c1816', vein: '#1c1816', stripe: true, dots: '#fff8ec'},
    {name: 'Ornithoptera priamus', inner: '#56cf7a', mid: '#218a4e', edge: '#171c19', vein: '#152019', dots: '#e8d468'},
    {name: 'Aglais io', inner: '#c44b34', mid: '#8e281d', edge: '#2d1c18', vein: 'rgba(40,18,14,0.45)', eyespot: true, spotBg: '#e4c668', spotCore: '#2c4688'},
    {name: 'Parnassius apollo', inner: '#f6f2e2', mid: '#dfd8be', edge: '#46423a', vein: 'rgba(62,56,46,0.48)', eyespot: true, spotBg: '#b83228', spotCore: '#f6f0e0'},
  ];

  species.forEach((sp, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const bx = x + 92 + col * 164, by = y + 114 + row * 164;
    drawButterfly(g, bx, by, 1.32, sp);
    // Tiny cream specimen label card pinned below each butterfly.
    const lw = 114, lh = 17, lx = bx - lw / 2, ly = by + 56;
    g.fillStyle = '#f5efe0'; g.fillRect(lx, ly, lw, lh);
    g.strokeStyle = '#6c5840'; g.lineWidth = .9; g.strokeRect(lx, ly, lw, lh);
    g.fillStyle = '#3b2d1e'; g.font = 'italic 9px Georgia, serif'; g.textAlign = 'center';
    g.fillText(sp.name, bx, ly + 11.5);
  });
  g.restore();
}

// ── Region G: Four 128×128 Brass Instrument & Journal Faces (512..1024, 896..1024) ──
function paintBarometerDial(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const cx = x + s / 2, cy = y + s / 2, r = s * .46;
  g.fillStyle = '#e7ddc4'; g.fillRect(x, y, s, s);
  const gr = g.createRadialGradient(cx, cy, r * .1, cx, cy, r);
  gr.addColorStop(0, '#f4ecda'); gr.addColorStop(1, '#dfd2b2');
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
  g.strokeStyle = '#4a3822'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.arc(cx, cy, r * .84, 0, Math.PI * 2); g.lineWidth = 1; g.stroke();
  for (let i = 0; i <= 30; i++) {
    const a = (-215 + i * (250 / 30)) * Math.PI / 180;
    const len = i % 5 === 0 ? 9 : 4.5;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (r * .84), cy + Math.sin(a) * (r * .84));
    g.lineTo(cx + Math.cos(a) * (r * .84 - len), cy + Math.sin(a) * (r * .84 - len));
    g.stroke();
  }
  g.fillStyle = '#3a2c1c'; g.font = 'bold 7.5px Georgia, serif'; g.textAlign = 'center';
  g.fillText('BAROMETER', cx, cy - 12);
  g.font = '6.5px Georgia, serif';
  g.fillText('CHANGE', cx, cy - 26);
  g.fillText('RAIN', cx - 22, cy - 6);
  g.fillText('FAIR', cx + 22, cy - 6);
  // Blued-steel indicator hand + brass reference pointer.
  g.strokeStyle = '#b48a34'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 26, cy - 24); g.stroke();
  g.strokeStyle = '#1b283c'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(cx - 10, cy + 8); g.lineTo(cx + 22, cy - 30); g.stroke();
  g.beginPath(); g.arc(cx, cy, 4.5, 0, Math.PI * 2); g.fillStyle = '#b88e3a'; g.fill();
}

function paintClockDial(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const cx = x + s / 2, cy = y + s / 2, r = s * .46;
  g.fillStyle = '#ece6d6'; g.fillRect(x, y, s, s);
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = '#f6f1e4'; g.fill();
  g.strokeStyle = '#342c22'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.arc(cx, cy, r * .88, 0, Math.PI * 2); g.lineWidth = .9; g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const len = i % 5 === 0 ? 5.5 : 2.5;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r * .88, cy + Math.sin(a) * r * .88);
    g.lineTo(cx + Math.cos(a) * (r * .88 - len), cy + Math.sin(a) * (r * .88 - len));
    g.stroke();
  }
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.fillStyle = '#241e18'; g.font = 'bold 9.5px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  numerals.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.fillText(n, cx + Math.cos(a) * r * .67, cy + Math.sin(a) * r * .67);
  });
  g.textBaseline = 'alphabetic';
  // Blued-steel hands set to 10:10.
  g.strokeStyle = '#182438'; g.lineCap = 'round';
  g.lineWidth = 3.2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 20, cy - 14); g.stroke();
  g.lineWidth = 2.1; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 26, cy - 22); g.stroke();
  g.beginPath(); g.arc(cx, cy, 3.8, 0, Math.PI * 2); g.fillStyle = '#b48a34'; g.fill();
}

function paintCompassDial(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const cx = x + s / 2, cy = y + s / 2, r = s * .46;
  g.fillStyle = '#e5d8b8'; g.fillRect(x, y, s, s);
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = '#f2e8ce'; g.fill();
  g.strokeStyle = '#4a3620'; g.lineWidth = 2; g.stroke();
  drawCompassRose(g, cx, cy, r * .76, {points: 16});
  g.fillStyle = '#4a3620'; g.font = 'bold 9px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('N', cx, cy - r * .86); g.fillText('S', cx, cy + r * .86);
  g.fillText('E', cx + r * .86, cy); g.fillText('W', cx - r * .86, cy);
  g.textBaseline = 'alphabetic';
}

function paintJournalSpread(g: CanvasRenderingContext2D, x: number, y: number, s: number, rand: () => number) {
  paperBase(g, x, y, s, s, rand, {base: [238, 229, 206], warm: 10, stain: .12});
  // Center binding gutter shadow.
  const gut = g.createLinearGradient(x + s * .44, y, x + s * .56, y);
  gut.addColorStop(0, 'rgba(90,68,42,0)');
  gut.addColorStop(.5, 'rgba(72,52,32,0.34)');
  gut.addColorStop(1, 'rgba(90,68,42,0)');
  g.fillStyle = gut; g.fillRect(x + s * .44, y, s * .12, s);
  // Left page: mini celestial circle + manuscript lines.
  const lx = x + s * .25, ly = y + s * .34;
  g.beginPath(); g.arc(lx, ly, 20, 0, Math.PI * 2); g.fillStyle = '#1e324e'; g.fill();
  g.strokeStyle = '#8b6a32'; g.lineWidth = 1.4; g.stroke();
  g.strokeStyle = 'rgba(235,208,136,0.75)'; g.lineWidth = .8;
  g.beginPath(); g.moveTo(lx - 11, ly - 5); g.lineTo(lx - 2, ly - 9); g.lineTo(lx + 7, ly - 2); g.lineTo(lx + 11, ly + 8); g.stroke();
  g.strokeStyle = 'rgba(84,64,44,0.48)'; g.lineWidth = 1;
  for (let row = 0; row < 6; row++) {
    const ry = y + s * .60 + row * 8;
    g.beginPath(); g.moveTo(x + 10, ry); g.lineTo(x + s * .44 - (row === 5 ? 14 : 0), ry); g.stroke();
  }
  // Right page: tiny ship sketch & expedition log lines.
  g.strokeStyle = '#533d26'; g.lineWidth = 1.2;
  const rx = x + s * .75, ry = y + s * .30;
  g.beginPath(); g.moveTo(rx - 18, ry + 8); g.lineTo(rx + 18, ry + 8); g.lineTo(rx + 13, ry + 15); g.lineTo(rx - 14, ry + 15); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(rx, ry + 8); g.lineTo(rx, ry - 16); g.moveTo(rx - 10, ry + 8); g.lineTo(rx - 10, ry - 10); g.stroke();
  g.beginPath(); g.moveTo(rx - 7, ry - 11); g.quadraticCurveTo(rx + 2, ry - 5, rx - 7, ry + 3); g.stroke();
  g.strokeStyle = 'rgba(84,64,44,0.48)'; g.lineWidth = 1;
  for (let row = 0; row < 7; row++) {
    const ly2 = y + s * .52 + row * 8;
    g.beginPath(); g.moveTo(x + s * .56, ly2); g.lineTo(x + s - 10 - (row % 3 === 2 ? 12 : 0), ly2); g.stroke();
  }
}

function paintStormShip(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, img: HTMLImageElement | null) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (img) {
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    // Cover-crop source painting cleanly into [x, y, w, h] preserving aspect ratio.
    const srcRatio = img.naturalWidth / img.naturalHeight;
    const dstRatio = w / h;
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (srcRatio > dstRatio) {
      sw = Math.round(img.naturalHeight * dstRatio);
      sx = Math.round((img.naturalWidth - sw) / 2);
    } else {
      sh = Math.round(img.naturalWidth / dstRatio);
      sy = Math.round((img.naturalHeight - sh) / 2);
    }
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  } else {
    // Graceful procedural stormy sea fallback if plate is absent.
    const sky = g.createLinearGradient(x, y, x, y + h);
    sky.addColorStop(0, '#182230'); sky.addColorStop(.55, '#3b4a56'); sky.addColorStop(.68, '#16343a'); sky.addColorStop(1, '#0c1c22');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
  }
  g.restore();
}

export function paintExplorerAtlas(size = 2048, seed = 167, extra: Illustrations | null = null) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = context2d(c);
  const rand = mulberry32(seed);

  g.fillStyle = '#e6dac0';
  g.fillRect(0, 0, size, size);

  const S = size / 2048;
  g.save();
  g.scale(S, S);

  // Region S: Storm-at-Sea Tall Ship Oil Painting (0..1024, 0..640)
  paintStormShip(g, 0, 0, 1024, 640, extra?.stormShip ?? null);

  // Region A: Vintage Mercator World & Ocean Chart (1024..2048, 0..640)
  paintWorldMap(g, 1024, 0, 1024, 640, rand);

  // Regions B & C: Northern & Southern Celestial Hemispheres (0..512 & 512..1024, 640..1152 at 2× crispness)
  g.save();
  g.translate(0, 640); g.scale(2, 2);
  paintStarChart(g, 0, 0, 256, rand, {
    title: 'HEMISPHAERIUM BOREALE',
    milkyAngle: -.45,
    constellations: [
      {pts: [[-.52,-.26,2.3],[-.36,-.22,2.2],[-.24,-.12,2.1],[-.12,-.08,2.0],[-.08,.06,2.0],[.08,.04,2.1],[.10,-.10,2.3]], lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]]}, // Ursa Major
      {pts: [[0,0,2.7],[.04,.16,1.8],[.10,.28,1.7],[.22,.34,1.9],[.28,.24,1.9]], lines: [[0,1],[1,2],[2,3],[3,4],[4,2]]}, // Ursa Minor + Polaris
      {pts: [[-.58,.24,2.1],[-.44,.34,2.2],[-.34,.22,2.2],[-.20,.32,2.0],[-.10,.20,2.1]], lines: [[0,1],[1,2],[2,3],[3,4]]}, // Cassiopeia
      {pts: [[.36,-.44,2.5],[.54,-.36,2.2],[.44,-.18,2.1],[.48,-.16,2.1],[.52,-.14,2.1],[.38,.08,2.2],[.60,.02,2.6]], lines: [[0,2],[1,4],[2,3],[3,4],[2,5],[4,6],[0,1],[5,6]]}, // Orion
      {pts: [[-.18,-.58,2.4],[-.04,-.46,2.0],[.12,-.36,2.0],[-.24,-.38,1.9],[.16,-.56,1.9]], lines: [[0,1],[1,2],[3,1],[1,4]]}, // Cygnus
    ],
  });
  paintStarChart(g, 256, 0, 256, rand, {
    title: 'HEMISPHAERIUM AUSTRALE',
    milkyAngle: .52,
    constellations: [
      {pts: [[.04,-.12,2.7],[.02,.16,2.5],[-.12,.02,2.2],[.16,.00,2.2]], lines: [[0,1],[2,3]]}, // Crux
      {pts: [[-.44,-.38,2.6],[-.28,-.26,2.2],[-.18,-.38,2.0],[-.34,-.08,2.1],[-.50,-.12,2.0]], lines: [[0,1],[1,2],[1,3],[3,4]]}, // Centaurus
      {pts: [[.32,-.44,2.3],[.44,-.32,2.1],[.50,-.18,2.5],[.46,.02,2.0],[.38,.18,2.0],[.50,.30,2.1],[.62,.24,2.0]], lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]]}, // Scorpius
      {pts: [[-.46,.32,2.7],[-.26,.40,2.1],[-.10,.30,2.0],[-.22,.56,2.0]], lines: [[0,1],[1,2],[1,3]]}, // Carina
      {pts: [[.20,.44,2.5],[.34,.52,2.0],[.14,.62,1.9]], lines: [[0,1],[0,2]]}, // Canis Major
    ],
  });
  // Region D: Coastal & Archipelago Chart (0..512, 1152..1664) & Region E: Botanical/Alpine Plates (512..1024, 1152..1664)
  paintCoastalChart(g, 0, 256, 256, rand);
  paintBotanicalPlate(g, 256, 256, 128, 256, rand);
  paintAlpinePlate(g, 384, 256, 128, 256, rand);
  // Region F: Framed Butterfly Specimen Case Plate (1024..2048, 640..1408)
  paintButterflyCase(g, 512, 0, 512, 384, rand);
  g.restore();

  // Region G: Four 256×256 Brass Instrument & Journal Faces (0..1024, 1792..2048 at 2× crispness)
  g.save();
  g.translate(0, 1792); g.scale(2, 2);
  paintBarometerDial(g, 0, 0, 128);
  paintClockDial(g, 128, 0, 128);
  paintCompassDial(g, 256, 0, 128);
  paintJournalSpread(g, 384, 0, 128, rand);
  g.restore();

  g.restore();
  return c;
}
