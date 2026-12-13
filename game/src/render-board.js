// Draws the battlefield: each terrain painted in code (sand, reeds, tideflats, shallows, deep water, rock, high
// ground, bridges, lantern ruins), shore foam, the grid with its edge labels, and the overlays on top of it:
// move and attack regions drawn as light fills with crisp outlines so the board always shows through, and paths.
import { BOARD_COLS, BOARD_ROWS, BOARD_X, BOARD_Y, COLORS, TILE, tileCenter } from './layout.js';
import { TERRAIN } from './terrain.js';

function hash(x, y, k = 0) {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const BASE = {
  sand: '#cdb68a', reeds: '#8d9a5c', flats: '#a39a7c', shallows: '#4a9aa1', deep: '#174a63',
  rock: '#c4ad82', cliff: '#a59474', bridge: '#174a63', ruin: '#c2ab80',
};

function key(b, x, y) {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return null;
  return b.tiles[y][x];
}

function isWater(k) {
  return k === 'deep' || k === 'shallows' || k === 'bridge';
}

function drawSand(ctx, x0, y0, x, y, base) {
  ctx.fillStyle = base;
  ctx.fillRect(x0, y0, TILE, TILE);
  ctx.fillStyle = 'rgba(90,70,40,0.18)';
  for (let i = 0; i < 7; i++) {
    const px = x0 + 4 + hash(x, y, i) * (TILE - 8);
    const py = y0 + 4 + hash(x, y, i + 9) * (TILE - 8);
    ctx.fillRect(px, py, 2, 2);
  }
  // Wind ripples, and now and then a shell or a few pebbles, so open ground is not flat.
  ctx.strokeStyle = 'rgba(255,240,205,0.28)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 2; i++) {
    const py = y0 + 16 + i * 20 + hash(x, y, i + 90) * 6;
    ctx.beginPath();
    ctx.moveTo(x0 + 8, py);
    ctx.quadraticCurveTo(x0 + TILE / 2, py - 5, x0 + TILE - 8, py);
    ctx.stroke();
  }
  const r = hash(x, y, 99);
  if (r > 0.84) {
    const sx = x0 + 12 + hash(x, y, 101) * 30;
    const sy = y0 + 14 + hash(x, y, 102) * 26;
    ctx.fillStyle = '#f1e6cf';
    ctx.beginPath();
    ctx.arc(sx, sy, 4, Math.PI, 0);
    ctx.lineTo(sx, sy + 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,110,80,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 3);
    ctx.lineTo(sx - 3, sy - 2);
    ctx.moveTo(sx, sy + 3);
    ctx.lineTo(sx + 3, sy - 2);
    ctx.stroke();
  } else if (r > 0.7) {
    ctx.fillStyle = 'rgba(105,95,85,0.55)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(x0 + 14 + hash(x, y, 110 + i) * 28, y0 + 14 + hash(x, y, 120 + i) * 28, 2.5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawReeds(ctx, x0, y0, x, y) {
  ctx.fillStyle = BASE.reeds;
  ctx.fillRect(x0, y0, TILE, TILE);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const px = x0 + 6 + hash(x, y, i) * (TILE - 12);
    const py = y0 + 18 + hash(x, y, i + 20) * (TILE - 22);
    const h = 12 + hash(x, y, i + 40) * 12;
    const lean = (hash(x, y, i + 60) - 0.5) * 8;
    ctx.strokeStyle = i % 2 ? '#56693a' : '#6f8446';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + lean * 0.3, py - h * 0.6, px + lean, py - h);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.fillStyle = '#5b3d22';
      ctx.beginPath();
      ctx.ellipse(px + lean, py - h, 2, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFlats(ctx, x0, y0, x, y, time) {
  ctx.fillStyle = BASE.flats;
  ctx.fillRect(x0, y0, TILE, TILE);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, TILE, TILE);
  ctx.clip();
  ctx.strokeStyle = 'rgba(60,140,150,0.32)';
  ctx.lineWidth = 2;
  for (let i = -TILE; i < TILE; i += 12) {
    ctx.beginPath();
    ctx.moveTo(x0 + i, y0 + TILE);
    ctx.lineTo(x0 + i + TILE, y0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(90,170,180,0.35)';
  ctx.beginPath();
  ctx.ellipse(x0 + 14 + hash(x, y, 3) * 26, y0 + 14 + hash(x, y, 4) * 26, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWater(ctx, x0, y0, x, y, time, deep) {
  ctx.fillStyle = deep ? BASE.deep : BASE.shallows;
  ctx.fillRect(x0, y0, TILE, TILE);
  ctx.strokeStyle = deep ? 'rgba(120,190,220,0.28)' : 'rgba(210,245,240,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const py = y0 + 12 + i * 16 + hash(x, y, i) * 4;
    const phase = time * (deep ? 1.4 : 2) + x * 0.9 + i * 2.1;
    ctx.beginPath();
    for (let s = 0; s <= 8; s++) {
      const px = x0 + 6 + s * ((TILE - 12) / 8);
      const wy = py + Math.sin(phase + s * 0.8) * 2;
      if (s === 0) ctx.moveTo(px, wy);
      else ctx.lineTo(px, wy);
    }
    ctx.stroke();
  }
  if (!deep) {
    ctx.fillStyle = 'rgba(200,180,130,0.25)';
    ctx.fillRect(x0 + 8 + hash(x, y, 7) * 30, y0 + 30 + hash(x, y, 8) * 14, 6, 3);
  }
}

function drawRock(ctx, x0, y0, x, y) {
  drawSand(ctx, x0, y0, x, y, BASE.rock);
  const cx = x0 + TILE / 2;
  const cy = y0 + TILE / 2 + 2;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 14, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 18 + hash(x, y, i) * 6;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8]);
  }
  ctx.fillStyle = '#5d6468';
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7d878b';
  ctx.beginPath();
  ctx.moveTo(pts[4][0], pts[4][1]);
  ctx.lineTo(pts[5][0], pts[5][1]);
  ctx.lineTo(pts[6][0], pts[6][1]);
  ctx.lineTo(pts[7][0], pts[7][1]);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2f3437';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.stroke();
}

function drawCliff(ctx, b, x0, y0, x, y) {
  const below = key(b, x, y + 1);
  const above = key(b, x, y - 1);
  // A stone plateau: mottled top, lit rim on the north edge, a jagged rock face where it drops to the south.
  ctx.fillStyle = BASE.cliff;
  ctx.fillRect(x0, y0, TILE, TILE);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(80,70,50,0.22)' : 'rgba(255,245,220,0.25)';
    const r = 2 + hash(x, y, i + 30) * 4;
    ctx.beginPath();
    ctx.arc(x0 + 5 + hash(x, y, i) * (TILE - 10), y0 + 5 + hash(x, y, i + 11) * (TILE - 20), r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(110,140,70,0.55)';
  for (let i = 0; i < 3; i++) ctx.fillRect(x0 + 8 + hash(x, y, i + 50) * 36, y0 + 8 + hash(x, y, i + 60) * 26, 5, 2);
  if (above !== 'cliff') {
    ctx.fillStyle = 'rgba(255,244,214,0.5)';
    ctx.fillRect(x0, y0, TILE, 3);
  }
  for (const [dx, side] of [[-1, 0], [1, TILE - 4]]) {
    if (key(b, x + dx, y) !== 'cliff') {
      ctx.fillStyle = dx < 0 ? 'rgba(255,244,214,0.25)' : 'rgba(60,45,25,0.45)';
      ctx.fillRect(x0 + side, y0, 4, TILE);
    }
  }
  if (below !== 'cliff') {
    ctx.fillStyle = '#6a5436';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + TILE);
    for (let i = 0; i <= 7; i++) ctx.lineTo(x0 + (i * TILE) / 7, y0 + TILE - 11 - hash(x, y, i + 70) * 5);
    ctx.lineTo(x0 + TILE, y0 + TILE);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4a3a24';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 5; i++) {
      const cx = x0 + i * 11 + hash(x, y, i + 80) * 4;
      ctx.beginPath();
      ctx.moveTo(cx, y0 + TILE - 12);
      ctx.lineTo(cx + 2, y0 + TILE - 5);
      ctx.lineTo(cx, y0 + TILE);
      ctx.stroke();
    }
  }
  // A small chevron marks high ground at a glance.
  ctx.strokeStyle = 'rgba(255,245,215,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0 + TILE - 16, y0 + 13);
  ctx.lineTo(x0 + TILE - 11, y0 + 8);
  ctx.lineTo(x0 + TILE - 6, y0 + 13);
  ctx.stroke();
}

function drawBridge(ctx, b, x0, y0, x, y, time) {
  drawWater(ctx, x0, y0, x, y, time, true);
  const horizontal = TERRAIN[key(b, x - 1, y)]?.passable || TERRAIN[key(b, x + 1, y)]?.passable;
  ctx.fillStyle = '#4a3420';
  if (horizontal) {
    ctx.fillRect(x0, y0 + 9, TILE, TILE - 18);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? '#94704a' : '#a47d52';
      ctx.fillRect(x0 + 1 + i * 8, y0 + 10, 7, TILE - 20);
    }
    ctx.fillStyle = '#3a2817';
    ctx.fillRect(x0, y0 + 8, TILE, 3);
    ctx.fillRect(x0, y0 + TILE - 11, TILE, 3);
  } else {
    ctx.fillRect(x0 + 9, y0, TILE - 18, TILE);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? '#94704a' : '#a47d52';
      ctx.fillRect(x0 + 10, y0 + 1 + i * 8, TILE - 20, 7);
    }
    ctx.fillStyle = '#3a2817';
    ctx.fillRect(x0 + 8, y0, 3, TILE);
    ctx.fillRect(x0 + TILE - 11, y0, 3, TILE);
  }
}

function drawRuin(ctx, x0, y0, x, y, time) {
  drawSand(ctx, x0, y0, x, y, BASE.ruin);
  ctx.fillStyle = '#8d8574';
  ctx.fillRect(x0 + 6, y0 + 30, 14, 18);
  ctx.fillRect(x0 + 34, y0 + 34, 16, 14);
  ctx.fillStyle = '#a69e8b';
  ctx.fillRect(x0 + 6, y0 + 28, 14, 4);
  ctx.fillRect(x0 + 34, y0 + 32, 16, 4);
  ctx.fillStyle = '#7c7464';
  ctx.fillRect(x0 + 22, y0 + 10, 10, 30);
  const glow = 0.55 + Math.sin(time * 2.4 + x) * 0.15;
  const g = ctx.createRadialGradient(x0 + 27, y0 + 10, 1, x0 + 27, y0 + 10, 16);
  g.addColorStop(0, `rgba(255,210,110,${glow})`);
  g.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x0 + 8, y0 - 6, 38, 34);
  ctx.fillStyle = '#ffd77a';
  ctx.fillRect(x0 + 24, y0 + 6, 6, 6);
}

function drawShoreFoam(ctx, b, x0, y0, x, y, time) {
  const k = key(b, x, y);
  if (k !== 'deep' && k !== 'shallows') return;
  ctx.strokeStyle = `rgba(235,250,245,${0.45 + Math.sin(time * 2 + x + y) * 0.12})`;
  ctx.lineWidth = 2;
  const sides = [[0, -1, x0, y0, x0 + TILE, y0], [0, 1, x0, y0 + TILE, x0 + TILE, y0 + TILE], [-1, 0, x0, y0, x0, y0 + TILE], [1, 0, x0 + TILE, y0, x0 + TILE, y0 + TILE]];
  for (const [dx, dy, ax, ay, bx, by] of sides) {
    const n = key(b, x + dx, y + dy);
    if (n === null || isWater(n)) continue;
    ctx.beginPath();
    ctx.moveTo(ax + (bx - ax) * 0.05 + dy * 0, ay + (by - ay) * 0.05);
    ctx.lineTo(bx - (bx - ax) * 0.05, by - (by - ay) * 0.05);
    ctx.stroke();
  }
}

/** Paint every tile of the battle's board, the grid lines and the A–N / 1–10 edge labels. */
export function drawTerrain(ctx, b, time) {
  ctx.fillStyle = '#0e2129';
  ctx.fillRect(BOARD_X - 4, BOARD_Y - 4, BOARD_COLS * TILE + 8, BOARD_ROWS * TILE + 8);
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const x0 = BOARD_X + x * TILE;
      const y0 = BOARD_Y + y * TILE;
      const k = b.tiles[y][x];
      if (k === 'sand') drawSand(ctx, x0, y0, x, y, BASE.sand);
      else if (k === 'reeds') drawReeds(ctx, x0, y0, x, y);
      else if (k === 'flats') drawFlats(ctx, x0, y0, x, y, time);
      else if (k === 'shallows') drawWater(ctx, x0, y0, x, y, time, false);
      else if (k === 'deep') drawWater(ctx, x0, y0, x, y, time, true);
      else if (k === 'rock') drawRock(ctx, x0, y0, x, y);
      else if (k === 'cliff') drawCliff(ctx, b, x0, y0, x, y);
      else if (k === 'bridge') drawBridge(ctx, b, x0, y0, x, y, time);
      else if (k === 'ruin') drawRuin(ctx, x0, y0, x, y, time);
      drawShoreFoam(ctx, b, x0, y0, x, y, time);
    }
  }
  // High ground casts a short shadow onto the tile below it.
  for (let y = 0; y < b.h - 1; y++) {
    for (let x = 0; x < b.w; x++) {
      if (b.tiles[y][x] !== 'cliff' || b.tiles[y + 1][x] === 'cliff') continue;
      const g = ctx.createLinearGradient(0, BOARD_Y + (y + 1) * TILE, 0, BOARD_Y + (y + 1) * TILE + 12);
      g.addColorStop(0, 'rgba(0,0,0,0.30)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(BOARD_X + x * TILE, BOARD_Y + (y + 1) * TILE, TILE, 12);
    }
  }
  // A soft inner vignette frames the board.
  const W = b.w * TILE;
  const H = b.h * TILE;
  for (const [x, y, w, h, gx0, gy0, gx1, gy1] of [
    [BOARD_X, BOARD_Y, W, 26, 0, BOARD_Y, 0, BOARD_Y + 26],
    [BOARD_X, BOARD_Y + H - 26, W, 26, 0, BOARD_Y + H, 0, BOARD_Y + H - 26],
    [BOARD_X, BOARD_Y, 26, H, BOARD_X, 0, BOARD_X + 26, 0],
    [BOARD_X + W - 26, BOARD_Y, 26, H, BOARD_X + W, 0, BOARD_X + W - 26, 0],
  ]) {
    const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    g.addColorStop(0, 'rgba(4,12,16,0.35)');
    g.addColorStop(1, 'rgba(4,12,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(10,22,26,0.30)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= b.w; x++) {
    ctx.moveTo(BOARD_X + x * TILE + 0.5, BOARD_Y);
    ctx.lineTo(BOARD_X + x * TILE + 0.5, BOARD_Y + b.h * TILE);
  }
  for (let y = 0; y <= b.h; y++) {
    ctx.moveTo(BOARD_X, BOARD_Y + y * TILE + 0.5);
    ctx.lineTo(BOARD_X + b.w * TILE, BOARD_Y + y * TILE + 0.5);
  }
  ctx.stroke();
  ctx.fillStyle = COLORS.faint;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let x = 0; x < b.w; x++) ctx.fillText(String.fromCharCode(65 + x), BOARD_X + x * TILE + TILE / 2, BOARD_Y - 9);
  for (let y = 0; y < b.h; y++) ctx.fillText(String(y + 1), BOARD_X - 11, BOARD_Y + y * TILE + TILE / 2);
}

/**
 * Shade a set of tiles ({x, y} list) lightly and trace only the region's outer edge, so the terrain under it stays
 * readable. `style`: {fill, stroke, dash, width}.
 */
export function drawRegion(ctx, tiles, style) {
  const set = new Set(tiles.map((t) => t.y * 64 + t.x));
  ctx.fillStyle = style.fill;
  for (const t of tiles) ctx.fillRect(BOARD_X + t.x * TILE, BOARD_Y + t.y * TILE, TILE, TILE);
  ctx.save();
  ctx.strokeStyle = style.stroke;
  ctx.lineWidth = style.width ?? 2;
  ctx.setLineDash(style.dash ?? []);
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const t of tiles) {
    const x0 = BOARD_X + t.x * TILE;
    const y0 = BOARD_Y + t.y * TILE;
    const i = 1.5;
    if (!set.has((t.y - 1) * 64 + t.x)) { ctx.moveTo(x0 + i, y0 + i); ctx.lineTo(x0 + TILE - i, y0 + i); }
    if (!set.has((t.y + 1) * 64 + t.x)) { ctx.moveTo(x0 + i, y0 + TILE - i); ctx.lineTo(x0 + TILE - i, y0 + TILE - i); }
    if (!set.has(t.y * 64 + t.x - 1)) { ctx.moveTo(x0 + i, y0 + i); ctx.lineTo(x0 + i, y0 + TILE - i); }
    if (!set.has(t.y * 64 + t.x + 1)) { ctx.moveTo(x0 + TILE - i, y0 + i); ctx.lineTo(x0 + TILE - i, y0 + TILE - i); }
  }
  ctx.stroke();
  ctx.restore();
}

/** A corner-bracket cursor on one tile. */
export function drawTileCursor(ctx, x, y, color, time) {
  const x0 = BOARD_X + x * TILE;
  const y0 = BOARD_Y + y * TILE;
  const p = 2 + Math.sin(time * 6) * 1.2;
  const l = 13;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [cx, cy, sx, sy] of [[x0 + p, y0 + p, 1, 1], [x0 + TILE - p, y0 + p, -1, 1], [x0 + p, y0 + TILE - p, 1, -1], [x0 + TILE - p, y0 + TILE - p, -1, -1]]) {
    ctx.moveTo(cx, cy + sy * l);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * l, cy);
  }
  ctx.stroke();
}

/** The planned walk: a gold line through tile centres with a ring at the start and an arrowhead at the end. */
export function drawPath(ctx, path, color = COLORS.gold) {
  if (!path || path.length < 2) return;
  const pts = path.map((p) => tileCenter(p.x, p.y));
  for (const [w, c] of [[9, 'rgba(10,20,24,0.65)'], [5, color]]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.px, p.py) : ctx.moveTo(p.px, p.py)));
    ctx.stroke();
  }
  const a = pts[pts.length - 1];
  const z = pts[pts.length - 2];
  const ang = Math.atan2(a.py - z.py, a.px - z.px);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(10,20,24,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.px + Math.cos(ang) * 12, a.py + Math.sin(ang) * 12);
  ctx.lineTo(a.px + Math.cos(ang + 2.4) * 12, a.py + Math.sin(ang + 2.4) * 12);
  ctx.lineTo(a.px + Math.cos(ang - 2.4) * 12, a.py + Math.sin(ang - 2.4) * 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** The dashed line of a push or drag: from the target along its trace, ending in a ring (or a splash mark if swept). */
export function drawPushTrace(ctx, trace, color) {
  if (!trace || trace.path.length < 2) return;
  const pts = trace.path.map((p) => tileCenter(p.x, p.y));
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.px, p.py) : ctx.moveTo(p.px, p.py)));
  ctx.stroke();
  ctx.restore();
  const end = pts[pts.length - 1];
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(end.px, end.py, 15, 0, Math.PI * 2);
  ctx.stroke();
  if (trace.swept) {
    ctx.beginPath();
    ctx.moveTo(end.px - 9, end.py - 9);
    ctx.lineTo(end.px + 9, end.py + 9);
    ctx.moveTo(end.px + 9, end.py - 9);
    ctx.lineTo(end.px - 9, end.py + 9);
    ctx.stroke();
  }
}
