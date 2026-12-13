// Attacks: who can hit whom from where, the forecast the player reads before committing (hit chance with
// every modifier named, damage, kill, counterattack), and the roll that resolves it with a reason for a miss.
import { distance, hasLineOfSight, inBounds, terrainAt, unitAt } from './grid.js';
import { isFoe } from './units.js';

export const HIGH_GROUND_HIT = 15;
export const UPHILL_HIT = -15;
export const LONG_SHOT_HIT = -10;
export const PINCER_HIT = 20;
export const MARK_HIT = 25;
export const MARK_DAMAGE = 2;
export const PINCER_DAMAGE = 1;

/** The attack range of `unit` standing on (x, y): high ground adds 1 to a ranged unit's reach. */
export function attackRange(b, unit, x = unit.x, y = unit.y) {
  const high = terrainAt(b, x, y).high && unit.rmax > 1;
  return { min: unit.rmin, max: unit.rmax + (high ? 1 : 0) };
}

/** Whether `unit`, standing on (x, y), can strike (tx, ty): in range, and with sight for anything beyond adjacent. */
export function canStrike(b, unit, x, y, tx, ty) {
  const d = distance(x, y, tx, ty);
  const r = attackRange(b, unit, x, y);
  if (d < r.min || d > r.max) return false;
  return d <= 1 || hasLineOfSight(b, x, y, tx, ty);
}

/** An ally of the attacker on the far side of the target, as seen from (fx, fy): the target is caught in a pincer. */
export function pincerPartner(b, att, def, fx, fy) {
  const dx = def.x - fx;
  const dy = def.y - fy;
  const sx = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
  const sy = Math.abs(dx) >= Math.abs(dy) ? 0 : Math.sign(dy);
  const ox = def.x + sx;
  const oy = def.y + sy;
  if (!inBounds(b, ox, oy)) return null;
  const ally = unitAt(b, ox, oy);
  return ally && ally !== att && !isFoe(ally, att) ? ally : null;
}

/**
 * The forecast of `att` striking `def` from (fx, fy): the hit chance as base accuracy plus named modifiers,
 * damage with its modifiers, whether it kills, and the counterattack it draws (melee against melee only).
 */
export function forecastAttack(b, att, def, fx = att.x, fy = att.y, { counter = true } = {}) {
  const tDef = terrainAt(b, def.x, def.y);
  const tAtt = terrainAt(b, fx, fy);
  const d = distance(fx, fy, def.x, def.y);
  const mods = [];
  if (tDef.evade > 0 && att.magic) mods.push({ label: `${tDef.name} cover ignored`, value: 0 });
  else if (tDef.evade > 0) mods.push({ label: `${tDef.name} cover`, value: -tDef.evade });
  else if (tDef.evade < 0) mods.push({ label: `Target in ${tDef.name.toLowerCase()}`, value: -tDef.evade });
  if (tAtt.high && !tDef.high) mods.push({ label: 'High ground', value: HIGH_GROUND_HIT });
  else if (!tAtt.high && tDef.high) mods.push({ label: 'Striking uphill', value: UPHILL_HIT });
  if (att.rmax > 1 && d >= 4) mods.push({ label: 'Long shot', value: LONG_SHOT_HIT });
  const partner = pincerPartner(b, att, def, fx, fy);
  if (partner) mods.push({ label: `Pincer with ${partner.name}`, value: PINCER_HIT });
  if (def.mark) mods.push({ label: 'Brine Mark', value: MARK_HIT });
  const chance = Math.max(5, Math.min(99, att.acc + mods.reduce((s, m) => s + m.value, 0)));

  const dmgMods = [];
  if (tDef.defMod) dmgMods.push({ label: tDef.defMod < 0 ? 'Off-footed in water' : `${tDef.name} shelter`, value: -tDef.defMod });
  if (partner) dmgMods.push({ label: 'Pincer', value: PINCER_DAMAGE });
  if (def.mark) dmgMods.push({ label: 'Brine Mark', value: MARK_DAMAGE });
  const baseDmg = Math.max(1, att.atk - def.def);
  const dmg = Math.max(1, baseDmg + dmgMods.reduce((s, m) => s + m.value, 0));
  const kill = dmg >= def.hp;

  let counterFc = null;
  if (counter && d === 1 && def.rmin === 1 && !kill) {
    const saved = { x: att.x, y: att.y };
    att.x = fx;
    att.y = fy;
    counterFc = forecastAttack(b, def, att, def.x, def.y, { counter: false });
    att.x = saved.x;
    att.y = saved.y;
  }
  return { att, def, fx, fy, chance, base: att.acc, mods, dmg, baseDmg, dmgMods, kill, counter: counterFc };
}

/** Why a roll missed, in words the player can act on: the biggest penalty in the forecast, else plain odds. */
export function missReason(fc) {
  let worst = null;
  for (const m of fc.mods) if (m.value < 0 && (!worst || m.value < worst.value)) worst = m;
  if (worst) return `${worst.label} −${-worst.value}%`;
  return `${100 - fc.chance}% miss chance`;
}

/** Deal `amount` to `def` from `att`, keeping both units' tallies; returns whether it died. */
export function applyDamage(b, att, def, amount) {
  const dealt = Math.min(def.hp, amount);
  def.hp -= amount;
  if (att) att.stats.dealt += dealt;
  def.stats.taken += dealt;
  if (def.hp <= 0) {
    def.hp = 0;
    def.alive = false;
    if (att) att.stats.kills += 1;
    return true;
  }
  return false;
}

/**
 * Roll `att` against `def` from where `att` stands, then the counter if it draws one. Returns the events in
 * order: each {kind: 'strike', att, def, fc, roll, hit, dmg, killed, reason, counter}.
 */
export function resolveAttack(b, att, def, rng, { counter = true } = {}) {
  const fc = forecastAttack(b, att, def, att.x, att.y, { counter });
  const roll = rng.roll100();
  const hit = roll < fc.chance;
  const ev = { kind: 'strike', att, def, fc, roll, hit, dmg: 0, killed: false, reason: '', counter: !counter };
  if (hit) {
    att.stats.hits += 1;
    ev.dmg = fc.dmg;
    if (def.mark) def.mark = null;
    ev.killed = applyDamage(b, att, def, fc.dmg);
  } else {
    att.stats.misses += 1;
    ev.reason = missReason(fc);
  }
  const events = [ev];
  if (counter && fc.counter && def.alive && att.alive) {
    events.push(...resolveAttack(b, def, att, rng, { counter: false }));
  }
  return events;
}
