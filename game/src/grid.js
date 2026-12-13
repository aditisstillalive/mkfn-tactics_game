// The square grid: bounds, terrain lookup, movement ranges (Dijkstra over terrain cost), paths and
// line of sight. Pure functions over a battle's tiles and units, shared by the player, the AI and the shots.
import { TERRAIN } from './terrain.js';

export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function inBounds(b, x, y) {
  return x >= 0 && y >= 0 && x < b.w && y < b.h;
}

export function terrainAt(b, x, y) {
  return TERRAIN[b.tiles[y][x]];
}

export function unitAt(b, x, y) {
  for (const u of b.units) if (u.alive && u.x === x && u.y === y) return u;
  return null;
}

export function distance(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export const tileKey = (x, y) => y * 64 + x;

/**
 * Every tile `unit` can end its move on with `mov` points: a Map from tileKey to {x, y, cost, prev}.
 * It walks through allies but never through foes, and never ends on an occupied tile (its own excepted).
 */
export function reachableTiles(b, unit, mov = unit.mov) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(tileKey(unit.x, unit.y), start);
  const open = [start];
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[bi].cost) bi = i;
    const cur = open.splice(bi, 1)[0];
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(b, nx, ny)) continue;
      const t = terrainAt(b, nx, ny);
      if (!t.passable) continue;
      const other = unitAt(b, nx, ny);
      if (other && other.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > mov) continue;
      const k = tileKey(nx, ny);
      const seen = best.get(k);
      if (seen && seen.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, prev: cur };
      best.set(k, node);
      open.push(node);
    }
  }
  for (const [k, node] of best) {
    const other = unitAt(b, node.x, node.y);
    if (other && other !== unit) best.delete(k);
  }
  return best;
}

/** The steps from the mover's tile to (x, y) through a reachableTiles result, start included; null if unreachable. */
export function pathTo(reach, x, y) {
  let node = reach.get(tileKey(x, y));
  if (!node) return null;
  const path = [];
  while (node) {
    path.push({ x: node.x, y: node.y });
    node = node.prev;
  }
  return path.reverse();
}

/** Clear sight between two tile centres: no rock on any tile the line passes through, the ends excepted. */
export function hasLineOfSight(b, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 4;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
    if (!terrainAt(b, x, y).sight) return false;
  }
  return true;
}

/** Walking distance (in move points) from every tile to the nearest of `targets`, ignoring units: for AI approach. */
export function distanceField(b, targets) {
  const field = new Map();
  const open = [];
  for (const t of targets) {
    field.set(tileKey(t.x, t.y), 0);
    open.push({ x: t.x, y: t.y, d: 0 });
  }
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].d < open[bi].d) bi = i;
    const cur = open.splice(bi, 1)[0];
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(b, nx, ny)) continue;
      const t = terrainAt(b, nx, ny);
      if (!t.passable) continue;
      const d = cur.d + t.cost;
      const k = tileKey(nx, ny);
      if (field.has(k) && field.get(k) <= d) continue;
      field.set(k, d);
      open.push({ x: nx, y: ny, d });
    }
  }
  return field;
}
