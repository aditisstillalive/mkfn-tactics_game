// One battle's state and the actions that change it: whose turn it is, moving, striking, using a skill,
// waiting, the round and tide, the combat log and the win or loss. The player's input, the enemy AI and the
// screenshot scenes all play through these same functions.
import { MAPS, warbandFor } from './maps.js';
import { parseTiles } from './terrain.js';
import { createUnit, SIDE_ENEMY, SIDE_PLAYER } from './units.js';
import { pathTo, reachableTiles } from './grid.js';
import { resolveAttack, canStrike } from './combat.js';
import { DASH_MOVE, resolveSkill, skillCanTarget } from './skills.js';
import { startRound } from './turns.js';
import { createRandom } from './random.js';

export const LOG_KEEP = 40;

/** A fresh battle on map `mapIndex`, its dice seeded by `seed`, at the first unit's turn of round 1. */
export function createBattle(mapIndex, seed) {
  const map = MAPS[mapIndex];
  const tiles = parseTiles(map.rows);
  const b = {
    map, mapIndex, seed, rng: createRandom(seed),
    w: tiles[0].length, h: tiles.length, tiles,
    units: [], round: 0, order: [], turnIndex: 0, tideRisen: false,
    phase: 'move', moved: false, start: null, outcome: null, log: [],
  };
  let id = 1;
  for (const p of warbandFor(map)) b.units.push(createUnit(id++, p.cls, p.x, p.y, p.name));
  for (const e of map.enemies) b.units.push(createUnit(id++, e.cls, e.x, e.y));
  addLog(b, `${map.name}: rout all ${map.enemies.length} Brineborn. Par ${map.par} rounds.`, 'win');
  addLog(b, `The tide rises on round ${map.tide.round}: tideflats (hatched) flood to shallows.`, 'tide');
  const events = startRound(b);
  narrate(b, events);
  beginTurn(b);
  return b;
}

export function activeUnit(b) {
  const id = b.order[b.turnIndex];
  return b.units.find((u) => u.id === id) ?? null;
}

export function livingOf(b, side) {
  return b.units.filter((u) => u.alive && u.side === side);
}

/** Set up the active unit's turn: the player's units start in the move phase, the Brineborn's in 'enemy'. */
export function beginTurn(b) {
  const u = activeUnit(b);
  b.moved = false;
  b.start = { x: u.x, y: u.y };
  b.phase = u.side === SIDE_PLAYER ? 'move' : 'enemy';
}

/** Win when the Brineborn are all gone, lose when the Lanternwake are; sets b.outcome and b.phase. */
export function checkOutcome(b) {
  if (b.outcome) return b.outcome;
  if (livingOf(b, SIDE_ENEMY).length === 0) b.outcome = 'won';
  else if (livingOf(b, SIDE_PLAYER).length === 0) b.outcome = 'lost';
  if (b.outcome) {
    b.phase = 'over';
    addLog(b, b.outcome === 'won' ? `Victory at ${b.map.name} in ${b.round} rounds.` : 'The lamps go dark. Defeat.', b.outcome === 'won' ? 'win' : 'kill');
  }
  return b.outcome;
}

/** Stars for a won battle: one for the win, one within par, one with the whole warband standing. */
export function battleStars(b) {
  if (b.outcome !== 'won') return 0;
  return 1 + (b.round <= b.map.par ? 1 : 0) + (livingOf(b, SIDE_PLAYER).length === 4 ? 1 : 0);
}

/** What the campaign keeps of a won battle. */
export function battleResult(b) {
  return { rounds: b.round, par: b.map.par, standing: livingOf(b, SIDE_PLAYER).length, stars: battleStars(b), foes: b.units.filter((u) => u.side === SIDE_ENEMY).length };
}

/** Move the active unit to (x, y) along its cheapest path; returns the path, or null if (x, y) is out of reach. */
export function moveActive(b, x, y) {
  const u = activeUnit(b);
  const budget = b.phase === 'retreat' ? DASH_MOVE : u.mov;
  const path = pathTo(reachableTiles(b, u, budget), x, y);
  if (!path) return null;
  u.x = x;
  u.y = y;
  b.moved = true;
  if (b.phase === 'move') b.phase = 'act';
  return path;
}

/** Put a moved player unit back where its turn began (before it has acted). */
export function undoMove(b) {
  const u = activeUnit(b);
  if (b.phase !== 'act' || !b.moved) return false;
  u.x = b.start.x;
  u.y = b.start.y;
  b.moved = false;
  b.phase = 'move';
  return true;
}

/** The active unit strikes `target` from where it stands; returns the strike events (and counter). */
export function attackWith(b, target) {
  const u = activeUnit(b);
  if (!canStrike(b, u, u.x, u.y, target.x, target.y)) return null;
  const events = resolveAttack(b, u, target, b.rng);
  narrate(b, events);
  return events;
}

/** The active unit uses its skill on `target`; Hook & Run leaves it a short retreat move. */
export function skillWith(b, target) {
  const u = activeUnit(b);
  if (!skillCanTarget(b, u, u.x, u.y, target)) return null;
  const events = resolveSkill(b, u, target, b.rng);
  narrate(b, events);
  return events;
}

/** End the active unit's turn and start the next living unit's, rolling into a new round when this one is done. */
export function endTurn(b) {
  const events = [];
  const u = activeUnit(b);
  if (u) u.actedRound = b.round;
  if (checkOutcome(b)) return events;
  do {
    b.turnIndex += 1;
    if (b.turnIndex >= b.order.length) events.push(...startRound(b));
  } while (!activeUnit(b) || !activeUnit(b).alive);
  narrate(b, events);
  beginTurn(b);
  return events;
}

export function addLog(b, text, tone = 'info') {
  b.log.push({ text, tone, round: b.round });
  if (b.log.length > LOG_KEEP) b.log.shift();
}

/** Write a list of events into the combat log, each with the reason behind it. */
export function narrate(b, events) {
  for (const ev of events) {
    const mine = (u) => (u.side === SIDE_PLAYER ? 'player' : 'enemy');
    switch (ev.kind) {
      case 'round':
        addLog(b, `— Round ${ev.round} —`, 'round');
        break;
      case 'tide':
        addLog(b, `The tide rises: ${ev.tiles.length} tideflats flood to shallows.`, 'tide');
        break;
      case 'strike': {
        const who = ev.counter ? `${ev.att.name} counters` : ev.att.name;
        if (ev.hit) addLog(b, `${who}: hits ${ev.def.name} for ${ev.dmg} (rolled ${ev.roll} < ${ev.fc.chance}%)`, mine(ev.att));
        else addLog(b, `${who}: MISS on ${ev.def.name}: ${ev.reason} (rolled ${ev.roll}, needed < ${ev.fc.chance})`, 'miss');
        if (ev.killed) addLog(b, `${ev.def.name} falls.`, 'kill');
        break;
      }
      case 'skill':
        break;
      case 'damage':
        addLog(b, `${ev.label}: ${ev.unit.name} takes ${ev.dmg}.`, mine(ev.by));
        if (ev.killed) addLog(b, `${ev.unit.name} falls.`, 'kill');
        break;
      case 'push':
        if (ev.swept) addLog(b, `${ev.unit.name} is swept away by the deep water!`, 'kill');
        else if (!ev.slam) addLog(b, `${ev.by.name} moves ${ev.unit.name} ${ev.path.length - 1} tile${ev.path.length === 2 ? '' : 's'}.`, mine(ev.by));
        break;
      case 'mark':
        addLog(b, `${ev.by.name} brands ${ev.unit.name}: next hit +25%, +2.`, 'player');
        break;
      default:
        break;
    }
  }
}
