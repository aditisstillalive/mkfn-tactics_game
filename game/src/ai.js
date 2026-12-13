// Tactical AI: scores every tile a unit can reach against every strike and skill it could use from there
// (expected damage, kills, foes swept into deep water, counters taken, danger of the tile it ends on), and
// otherwise advances on the nearest foe. The Brineborn play with it; the screenshot scenes use it for both sides.
import { distance, distanceField, reachableTiles, terrainAt, tileKey } from './grid.js';
import { canStrike, forecastAttack } from './combat.js';
import { DASH_MOVE, previewSkill, skillCanTarget } from './skills.js';
import { isFoe, SIDE_PLAYER } from './units.js';
import { activeUnit, attackWith, checkOutcome, endTurn, moveActive, skillWith } from './battle.js';

const KILL_VALUE = 9;
const SWEEP_VALUE = 12;

/** How exposed `unit` would be standing on (x, y): foes that could reach and strike it next round, weighted. */
function dangerAt(b, unit, x, y, ignore) {
  let danger = 0;
  for (const f of b.units) {
    if (!f.alive || !isFoe(f, unit) || f === ignore) continue;
    const d = distance(x, y, f.x, f.y);
    if (d <= f.mov + f.rmax) danger += Math.max(1, f.atk - unit.def) * 0.5;
  }
  return danger;
}

function tileComfort(b, unit, x, y) {
  const t = terrainAt(b, x, y);
  let s = t.evade * 0.04;
  if (t.high && unit.rmax > 1) s += 0.8;
  if (t.floodsTo && b.map.tide && !b.tideRisen && b.map.tide.round - b.round <= 1) s -= 0.6;
  return s;
}

function scoreStrike(fc, target) {
  const p = fc.chance / 100;
  let s = p * fc.dmg;
  if (fc.kill) s += p * (KILL_VALUE + (target.boss ? 6 : 0) + (target.rmax > 1 ? 2 : 0));
  if (fc.counter) s -= (fc.counter.chance / 100) * fc.counter.dmg * 0.8;
  return s;
}

function scoreSkill(b, unit, target, x, y) {
  const pv = previewSkill(b, unit, target, x, y);
  if (!pv) return -Infinity;
  if (pv.swept) return SWEEP_VALUE + (target.boss ? 6 : 0);
  if (unit.skill === 'dash' || unit.skill === 'slam') return scoreStrike(pv.fc, target) + 0.8;
  if (unit.skill === 'brand') return target.mark ? -Infinity : 1.2 + (target.hp <= 7 ? 1.2 : 0) + (target.boss ? 2 : 0);
  let s = pv.dmg;
  if (pv.kill) s += KILL_VALUE;
  return s;
}

/**
 * The best plan for `unit` this turn: {to: {x, y}, action: {kind: 'attack' | 'skill', target} | null, score}.
 * `caution` scales how much it fears ending exposed (the Lanternwake play more carefully than the Brineborn).
 */
export function planTurn(b, unit, caution = unit.side === SIDE_PLAYER ? 0.55 : 0.2) {
  const reach = reachableTiles(b, unit);
  const foes = b.units.filter((u) => u.alive && isFoe(u, unit));
  let best = { to: { x: unit.x, y: unit.y }, action: null, score: -Infinity };
  const ox = unit.x;
  const oy = unit.y;
  for (const node of reach.values()) {
    unit.x = node.x;
    unit.y = node.y;
    const comfort = tileComfort(b, unit, node.x, node.y);
    for (const f of foes) {
      if (canStrike(b, unit, node.x, node.y, f.x, f.y)) {
        const fc = forecastAttack(b, unit, f, node.x, node.y);
        const s = scoreStrike(fc, f) + comfort - caution * dangerAt(b, unit, node.x, node.y, fc.kill ? f : null) * 0.3;
        if (s > best.score) best = { to: { x: node.x, y: node.y }, action: { kind: 'attack', target: f }, score: s };
      }
      if (unit.skill && skillCanTarget(b, unit, node.x, node.y, f)) {
        const s = scoreSkill(b, unit, f, node.x, node.y) + comfort - caution * dangerAt(b, unit, node.x, node.y, null) * 0.3;
        if (s > best.score) best = { to: { x: node.x, y: node.y }, action: { kind: 'skill', target: f }, score: s };
      }
    }
  }
  unit.x = ox;
  unit.y = oy;
  if (best.action) return best;
  return { to: approachTile(b, unit, reach, foes, caution), action: null, score: 0 };
}

/** With nothing to strike, the reachable tile that closes on the nearest foe best, ranged units stopping short. */
function approachTile(b, unit, reach, foes, caution) {
  if (foes.length === 0) return { x: unit.x, y: unit.y };
  const field = distanceField(b, foes);
  const want = unit.rmax > 1 ? unit.rmax : 1;
  let best = null;
  let bestScore = Infinity;
  for (const node of reach.values()) {
    const d = field.get(tileKey(node.x, node.y)) ?? 99;
    const s = Math.abs(d - want) * 1.0 + (d < want ? 1.5 : 0) - tileComfort(b, unit, node.x, node.y) + caution * dangerAt(b, unit, node.x, node.y, null) * 0.15;
    if (s < bestScore) {
      bestScore = s;
      best = { x: node.x, y: node.y };
    }
  }
  return best;
}

/**
 * Play the active unit's whole turn by plan with no animation (the screenshot scenes and the balance runs):
 * move, strike or use the skill, retreat after Hook & Run, end the turn. Returns {unit, plan, path, events}.
 */
export function playTurnInstantly(b) {
  const unit = activeUnit(b);
  const plan = planTurn(b, unit);
  const path = moveActive(b, plan.to.x, plan.to.y);
  let events = [];
  if (plan.action && unit.alive) {
    events = (plan.action.kind === 'attack' ? attackWith(b, plan.action.target) : skillWith(b, plan.action.target)) ?? [];
    if (unit.skill === 'dash' && plan.action.kind === 'skill' && unit.alive && !checkOutcome(b)) {
      b.phase = 'retreat';
      const r = planRetreat(b, unit);
      moveActive(b, r.x, r.y);
    }
  }
  const turnEvents = endTurn(b);
  return { unit, plan, path, events, turnEvents };
}

/** After Hook & Run strikes: the safest tile within DASH_MOVE. */
export function planRetreat(b, unit) {
  const reach = reachableTiles(b, unit, DASH_MOVE);
  let best = { x: unit.x, y: unit.y };
  let bestScore = Infinity;
  for (const node of reach.values()) {
    const s = dangerAt(b, unit, node.x, node.y, null) - tileComfort(b, unit, node.x, node.y);
    if (s < bestScore) {
      bestScore = s;
      best = { x: node.x, y: node.y };
    }
  }
  return best;
}
