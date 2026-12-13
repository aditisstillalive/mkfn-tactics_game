// Unit abilities and how they combine with the board: Shove and Harpoon Reel move foes (into deep water they
// are swept away), Brine Mark sets up the next hit, Hook & Run strikes then slips off, and the Reeve's Undertow
// Slam turns the same water against the player. Each skill can preview its outcome before it is used.
import { distance, hasLineOfSight, inBounds, terrainAt, unitAt } from './grid.js';
import { applyDamage, forecastAttack, resolveAttack } from './combat.js';
import { isFoe } from './units.js';

export const SLAM_DAMAGE = 3;
export const REEL_DAMAGE = 2;
export const REEL_PULL = 2;
export const DASH_MOVE = 2;

export const SKILLS = {
  shove: { name: 'Shove', range: [1, 1], desc: 'Push an adjacent foe 1 tile. Into deep water it is swept away; into rock or a unit it takes 3.' },
  reel: { name: 'Harpoon Reel', range: [2, 4], line: true, desc: 'Hook a foe in a straight line, 2 damage, and drag it 2 tiles toward you. Dragged into deep water, it is swept away.' },
  brand: { name: 'Brine Mark', range: [1, 4], desc: 'Mark a foe for two rounds: the next hit on it gets +25% to hit and +2 damage.' },
  dash: { name: 'Hook & Run', range: [1, 1], desc: 'Strike an adjacent foe, then move up to 2 tiles more.' },
  slam: { name: 'Undertow Slam', range: [1, 1], desc: 'Strike (no counter) and hurl the target 1 tile away. Into deep water it is swept away.' },
};

/** Whether `unit` on (x, y) can aim its skill at `target`. */
export function skillCanTarget(b, unit, x, y, target) {
  const s = SKILLS[unit.skill];
  if (!s || !target.alive || !isFoe(unit, target)) return false;
  const d = distance(x, y, target.x, target.y);
  if (d < s.range[0] || d > s.range[1]) return false;
  if (s.line && x !== target.x && y !== target.y) return false;
  return d <= 1 || hasLineOfSight(b, x, y, target.x, target.y);
}

/** The foes `unit` could aim its skill at from (x, y). */
export function skillTargets(b, unit, x = unit.x, y = unit.y) {
  return b.units.filter((t) => skillCanTarget(b, unit, x, y, t));
}

/** Where a unit pushed `steps` tiles along (dx, dy) ends up, step by step: stops at blockers, swept in deep water. */
export function tracePush(b, target, dx, dy, steps) {
  const path = [{ x: target.x, y: target.y }];
  let x = target.x;
  let y = target.y;
  if (target.heavy) return { path, x, y, anchored: true, swept: false, slam: false, blocker: null };
  for (let i = 0; i < steps; i++) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(b, nx, ny)) return { path, x, y, swept: false, slam: true, blocker: 'the edge' };
    const t = terrainAt(b, nx, ny);
    const other = unitAt(b, nx, ny);
    if (other && other !== target) return { path, x, y, swept: false, slam: true, blocker: other.name };
    if (t.deep) {
      path.push({ x: nx, y: ny });
      return { path, x: nx, y: ny, swept: true, slam: false, blocker: null };
    }
    if (!t.passable) return { path, x, y, swept: false, slam: true, blocker: t.name.toLowerCase() };
    x = nx;
    y = ny;
    path.push({ x, y });
  }
  return { path, x, y, swept: false, slam: false, blocker: null };
}

function pushDirection(from, target) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
}

/**
 * What the skill would do to `target` if `unit` used it from (fx, fy): {headline, detail, dmg, kill, swept, trace, fc}.
 * The headline is the line the board shows over the target; detail the panel's explanation.
 */
export function previewSkill(b, unit, target, fx = unit.x, fy = unit.y) {
  const from = { x: fx, y: fy };
  switch (unit.skill) {
    case 'shove': {
      const [dx, dy] = pushDirection(from, target);
      const trace = tracePush(b, target, dx, dy, 1);
      if (trace.anchored) return { headline: 'ANCHORED · 2', detail: `${target.name} is anchored: no push, 2 damage.`, dmg: 2, kill: target.hp <= 2, swept: false, trace };
      if (trace.swept) return { headline: 'SWEPT AWAY', detail: `Into deep water: ${target.name} is swept away.`, dmg: target.hp, kill: true, swept: true, trace };
      if (trace.slam) return { headline: `SLAM · ${SLAM_DAMAGE}`, detail: `Rammed into ${trace.blocker}: ${SLAM_DAMAGE} damage.`, dmg: SLAM_DAMAGE, kill: target.hp <= SLAM_DAMAGE, swept: false, trace };
      const t = terrainAt(b, trace.x, trace.y);
      return { headline: 'PUSH', detail: `Pushed 1 tile onto ${t.name.toLowerCase()}.`, dmg: 0, kill: false, swept: false, trace };
    }
    case 'reel': {
      const [dx, dy] = pushDirection(target, from);
      const trace = tracePush(b, target, dx, dy, Math.min(REEL_PULL, distance(fx, fy, target.x, target.y) - 1));
      const kill = target.hp <= REEL_DAMAGE;
      if (trace.anchored) return { headline: `ANCHORED · ${REEL_DAMAGE}`, detail: `${target.name} is anchored: ${REEL_DAMAGE} damage, no drag.`, dmg: REEL_DAMAGE, kill, swept: false, trace };
      if (trace.swept && !kill) return { headline: 'DRAGGED UNDER', detail: `Dragged into deep water: ${target.name} is swept away.`, dmg: target.hp, kill: true, swept: true, trace };
      const t = terrainAt(b, trace.x, trace.y);
      if (kill) return { headline: `REEL · ${REEL_DAMAGE} · KILL`, detail: `${REEL_DAMAGE} damage: ${target.name} falls to the hook.`, dmg: REEL_DAMAGE, kill, swept: false, trace };
      return { headline: `REEL · ${REEL_DAMAGE}`, detail: `${REEL_DAMAGE} damage, dragged ${trace.path.length - 1} onto ${t.name.toLowerCase()}.`, dmg: REEL_DAMAGE, kill, swept: false, trace };
    }
    case 'brand':
      return { headline: 'MARKED', detail: `Next hit on ${target.name}: +25% hit, +2 damage.`, dmg: 0, kill: false, swept: false, trace: null };
    case 'dash':
    case 'slam': {
      const fc = forecastAttack(b, unit, target, fx, fy, { counter: unit.skill !== 'slam' });
      if (unit.skill === 'dash') return { headline: `${fc.chance}% · ${fc.dmg}`, detail: `Strike (${fc.chance}% for ${fc.dmg}), then move up to ${DASH_MOVE}.`, dmg: fc.dmg, kill: fc.kill, swept: false, trace: null, fc };
      const [dx, dy] = pushDirection(from, target);
      const trace = tracePush(b, target, dx, dy, 1);
      return { headline: trace.swept ? 'HURLED UNDER' : `${fc.chance}% · ${fc.dmg}`, detail: `Slam ${fc.chance}% for ${fc.dmg}, then hurl 1 tile.`, dmg: trace.swept ? target.hp : fc.dmg, kill: fc.kill || trace.swept, swept: trace.swept, trace, fc };
    }
    default:
      return null;
  }
}

function moveAlong(b, target, trace, by) {
  const ev = { kind: 'push', unit: target, path: trace.path, swept: trace.swept, slam: trace.slam, by };
  target.x = trace.x;
  target.y = trace.y;
  if (trace.swept) {
    target.hp = 0;
    target.alive = false;
    target.swept = true;
    if (by) {
      by.stats.kills += 1;
      by.stats.swept += 1;
    }
  }
  return ev;
}

/** Use `unit`'s skill on `target` from where `unit` stands; returns the events in order, as resolveAttack does. */
export function resolveSkill(b, unit, target, rng) {
  const events = [{ kind: 'skill', unit, target, skill: unit.skill }];
  switch (unit.skill) {
    case 'shove': {
      const [dx, dy] = pushDirection(unit, target);
      const trace = tracePush(b, target, dx, dy, 1);
      if (trace.anchored) {
        const killed = applyDamage(b, unit, target, 2);
        events.push({ kind: 'damage', unit: target, dmg: 2, killed, by: unit, label: 'Anchored' });
      } else if (trace.slam) {
        const killed = applyDamage(b, unit, target, SLAM_DAMAGE);
        events.push({ kind: 'push', unit: target, path: trace.path, slam: true, by: unit });
        events.push({ kind: 'damage', unit: target, dmg: SLAM_DAMAGE, killed, by: unit, label: 'Slammed' });
      } else {
        events.push(moveAlong(b, target, trace, unit));
      }
      break;
    }
    case 'reel': {
      const killed = applyDamage(b, unit, target, REEL_DAMAGE);
      events.push({ kind: 'damage', unit: target, dmg: REEL_DAMAGE, killed, by: unit, label: 'Hooked' });
      if (!killed && !target.heavy) {
        const [dx, dy] = pushDirection(target, unit);
        const trace = tracePush(b, target, dx, dy, Math.min(REEL_PULL, distance(unit.x, unit.y, target.x, target.y) - 1));
        events.push(moveAlong(b, target, trace, unit));
      }
      break;
    }
    case 'brand':
      target.mark = { by: unit.id, round: b.round };
      events.push({ kind: 'mark', unit: target, by: unit });
      break;
    case 'dash':
      events.push(...resolveAttack(b, unit, target, rng));
      break;
    case 'slam': {
      const strikes = resolveAttack(b, unit, target, rng, { counter: false });
      events.push(...strikes);
      if (strikes[0].hit && target.alive) {
        const [dx, dy] = pushDirection(unit, target);
        const trace = tracePush(b, target, dx, dy, 1);
        if (trace.slam) {
          const killed = applyDamage(b, unit, target, 1);
          events.push({ kind: 'damage', unit: target, dmg: 1, killed, by: unit, label: 'Slammed' });
        } else events.push(moveAlong(b, target, trace, unit));
      }
      break;
    }
    default:
      break;
  }
  return events;
}
