// Turn order: every round each living unit acts once, fastest first (SPD; the Lanternwake win ties). The
// round counter drives the tide, which floods tideflats into shallows on the map's tide round, and marks expire.
import { TERRAIN } from './terrain.js';
import { SIDE_PLAYER } from './units.js';

/** This round's initiative: living units by speed, the player's first on a tie, then by id. */
export function initiativeOrder(units) {
  return units
    .filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.side === SIDE_PLAYER ? -1 : 0) - (b.side === SIDE_PLAYER ? -1 : 0) || a.id - b.id)
    .map((u) => u.id);
}

/** Flood every tideflat on the board; returns the tiles that changed. */
export function raiseTide(b) {
  const flooded = [];
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const to = TERRAIN[b.tiles[y][x]].floodsTo;
      if (to) {
        b.tiles[y][x] = to;
        flooded.push({ x, y });
      }
    }
  }
  return flooded;
}

/** Rounds until the tide rises (0 on the round it rises), or null once it has. */
export function tideCountdown(b) {
  if (!b.map.tide || b.tideRisen) return null;
  return b.map.tide.round - b.round;
}

/** Begin the next round: count it, raise the tide when due, drop old marks and order the units. Returns its events. */
export function startRound(b) {
  b.round += 1;
  const events = [{ kind: 'round', round: b.round }];
  if (b.map.tide && !b.tideRisen && b.round >= b.map.tide.round) {
    b.tideRisen = true;
    events.push({ kind: 'tide', tiles: raiseTide(b) });
  }
  for (const u of b.units) if (u.mark && u.mark.round < b.round - 1) u.mark = null;
  b.order = initiativeOrder(b.units);
  b.turnIndex = 0;
  return events;
}

/**
 * The units due to act, in order, from the one acting now: the rest of this round, then the next round's order
 * as it stands. Each entry {unit, round}; at most `count`.
 */
export function upcomingTurns(b, count) {
  const byId = new Map(b.units.map((u) => [u.id, u]));
  const list = [];
  for (let i = b.turnIndex; i < b.order.length && list.length < count; i++) {
    const u = byId.get(b.order[i]);
    if (u.alive) list.push({ unit: u, round: b.round });
  }
  const next = initiativeOrder(b.units);
  for (let r = 1; list.length < count && next.length > 0; r++) {
    for (const id of next) {
      if (list.length >= count) break;
      list.push({ unit: byId.get(id), round: b.round + r });
    }
  }
  return list;
}
