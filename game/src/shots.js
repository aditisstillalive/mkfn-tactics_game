// The screenshot scenes behind ?shot=cover|combo|miss|victory. Each plays real battles forward with the AI on
// both sides from a seed until it reaches the moment it wants (a ranged strike with several modifiers, a foe
// that can be swept into deep water, an enemy strike that missed for a reason, a campaign won), then stages the
// hover or the resting labels on that state. Nothing is drawn that the game's own rules did not produce.
import { activeUnit, attackWith, battleResult, createBattle, endTurn, livingOf, moveActive } from './battle.js';
import { planTurn, playTurnInstantly } from './ai.js';
import { createController, hoverPreview, unitOptions } from './controller.js';
import { createFx, missLabel } from './fx.js';
import { silentAudio } from './audio.js';
import { tileCenter } from './layout.js';
import { SIDE_ENEMY, SIDE_PLAYER } from './units.js';
import { MAPS } from './maps.js';

const MAX_TURNS = 400;

function controllerFor(b) {
  const ui = createController(createFx(), silentAudio);
  ui.b = b;
  ui.mapIndex = b.mapIndex;
  ui.overlay = null;
  ui.now = 1.2;
  return ui;
}

/**
 * The best-scoring moment of one seeded battle: every turn start up to `maxRound` is offered to `score(b)`
 * ({score, ...} or null), then the battle is replayed from the same seed to the winning turn.
 */
function bestMoment(mapIndex, seed, maxRound, score) {
  const probe = createBattle(mapIndex, seed);
  let best = null;
  for (let i = 0; i < MAX_TURNS && !probe.outcome && probe.round <= maxRound; i++) {
    const found = score(probe);
    if (found && (!best || found.score > best.found.score)) best = { turn: i, found };
    playTurnInstantly(probe);
  }
  if (!best) throw new Error(`no staged moment on map ${mapIndex}`);
  const b = createBattle(mapIndex, seed);
  for (let i = 0; i < best.turn; i++) playTurnInstantly(b);
  const target = b.units.find((u) => u.id === best.found.targetId);
  return { b, target };
}

/** The cover: a ranged Lanternwake unit about to move and strike, its forecast itemising the most modifiers. */
function stageCover(seed) {
  const { b, target } = bestMoment(0, seed, 4, (b) => {
    const u = activeUnit(b);
    if (u.side !== SIDE_PLAYER || u.rmax < 2 || b.phase !== 'move' || livingOf(b, SIDE_PLAYER).length < 4) return null;
    const ui = controllerFor(b);
    let best = null;
    for (const t of unitOptions(ui).targets.values()) {
      ui.hover = { x: t.target.x, y: t.target.y };
      const pv = hoverPreview(ui);
      if (!pv || !pv.fc || pv.fc.chance < 45 || pv.fc.chance > 97) continue;
      const rich = pv.fc.mods.filter((m) => m.value !== 0).length;
      if (rich < 2) continue;
      const synergy = pv.fc.mods.filter((m) => /Pincer|Mark/.test(m.label)).length;
      const score = rich * 3 + synergy * 4 + (pv.fc.kill ? 2 : 0) + (pv.path && pv.path.length >= 2 ? 4 : 0) + livingOf(b, SIDE_ENEMY).length;
      if (!best || score > best.score) best = { score, targetId: t.target.id };
    }
    return best;
  });
  const ui = controllerFor(b);
  ui.hover = { x: target.x, y: target.y };
  return ui;
}

/** An ability combo: Shove or Harpoon Reel previewing a foe swept into deep water. */
function stageCombo(seed) {
  const { b, target } = bestMoment(2, seed, 5, (b) => {
    const u = activeUnit(b);
    if (u.side !== SIDE_PLAYER || !['shove', 'reel'].includes(u.skill) || b.phase !== 'move') return null;
    const ui = controllerFor(b);
    ui.mode = 'skill';
    for (const t of unitOptions(ui).targets.values()) {
      ui.hover = { x: t.target.x, y: t.target.y };
      const pv = hoverPreview(ui);
      if (pv && pv.pv && pv.pv.swept && pv.path && pv.path.length >= 2) {
        return { score: livingOf(b, SIDE_ENEMY).length + livingOf(b, SIDE_PLAYER).length + b.round * 0.5, targetId: t.target.id };
      }
    }
    return null;
  });
  const ui = controllerFor(b);
  ui.mode = 'skill';
  ui.hover = { x: target.x, y: target.y };
  ui.pending = { target };
  return ui;
}

/** How telling an enemy miss is: cover beats uphill beats long range beats plain odds; busier boards score more. */
function missScore(b, ev) {
  if (!ev || ev.kind !== 'strike' || ev.hit || !ev.def.alive) return null;
  const worst = ev.fc.mods.reduce((w, m) => (m.value < (w?.value ?? 0) ? m : w), null);
  if (!worst) return null;
  const why = /cover/.test(worst.label) ? 6 : /uphill/i.test(worst.label) ? 4 : 2;
  return why + b.units.filter((v) => v.alive).length * 0.8;
}

/** Play the active enemy's turn up to its strike (not ending the turn): {events, path}, or null if it will not strike. */
function enemyStrike(b) {
  const u = activeUnit(b);
  const plan = planTurn(b, u);
  if (!plan.action || plan.action.kind !== 'attack') return null;
  const path = moveActive(b, plan.to.x, plan.to.y);
  return { events: attackWith(b, plan.action.target) ?? [], path };
}

/** The enemy's turn resolved: its strike missed, and the label over the target names the reason. */
function stageMiss(seed) {
  const probe = createBattle(1, seed);
  let best = null;
  for (let i = 0; i < MAX_TURNS && !probe.outcome && probe.round <= 6; i++) {
    const u = activeUnit(probe);
    const strike = u.side !== SIDE_PLAYER && probe.round >= 2 ? enemyStrike(probe) : null;
    if (!strike) {
      playTurnInstantly(probe);
      continue;
    }
    const score = missScore(probe, strike.events[0]);
    if (score !== null && (!best || score > best.score)) best = { turn: i, score };
    endTurn(probe);
  }
  if (!best) throw new Error('no staged miss');
  const b = createBattle(1, seed);
  for (let i = 0; i < best.turn; i++) playTurnInstantly(b);
  const { events } = enemyStrike(b);
  const first = events[0];
  const ui = controllerFor(b);
  ui.enemyForecast = first.fc;
  const p = tileCenter(first.def.x, first.def.y);
  missLabel(ui.fx, p.px, p.py, first.reason, { life: 99, age: 0.5 });
  return ui;
}

/** Victory: the whole campaign autoplayed from the seed, three battles in a row, ending on the last one won. */
function stageVictory(seed) {
  for (let s = seed; s < seed + 300; s++) {
    let last = null;
    let ok = true;
    const results = [];
    for (let m = 0; m < MAPS.length && ok; m++) {
      const b = createBattle(m, s + m * 1000);
      for (let i = 0; i < MAX_TURNS && !b.outcome; i++) playTurnInstantly(b);
      ok = b.outcome === 'won';
      results.push(battleResult(b));
      last = b;
    }
    if (ok && last.units.filter((u) => u.side === SIDE_PLAYER && u.alive).length >= 3) {
      const ui = controllerFor(last);
      ui.overlay = 'won';
      ui.results = results;
      return ui;
    }
  }
  throw new Error('no won campaign');
}

/** Stage the named scene from `seed`; returns a controller ready for drawFrame. */
export function stageShot(name, seed) {
  if (name === 'combo') return stageCombo(seed);
  if (name === 'miss') return stageMiss(seed);
  if (name === 'victory') return stageVictory(seed);
  return stageCover(seed);
}
