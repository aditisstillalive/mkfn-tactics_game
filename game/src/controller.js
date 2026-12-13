// The player's side of a battle and its pacing: what the active unit can reach and strike (cached per state),
// what the cursor previews, the two-step confirm (first click previews, second commits), the animated
// resolution of every event, the enemy's telegraphed turns, and the campaign from briefing to victory.
import { activeUnit, attackWith, battleResult, checkOutcome, createBattle, endTurn, moveActive, skillWith, undoMove } from './battle.js';
import { canStrike, forecastAttack, attackRange } from './combat.js';
import { distance, pathTo, reachableTiles, tileKey, unitAt, inBounds } from './grid.js';
import { DASH_MOVE, previewSkill, skillCanTarget, SKILLS } from './skills.js';
import { planTurn } from './ai.js';
import { MAPS } from './maps.js';
import { SIDE_PLAYER, isFoe } from './units.js';
import { banner, burst, flash, floatText, missLabel, projectile, shake, splash } from './fx.js';
import { COLORS, tileCenter, tileName } from './layout.js';

const STEP_TIME = 0.11;

export function createController(fx, audio, announce = () => {}) {
  const ui = {
    b: null, fx, audio, announce, now: 0, timeline: [],
    hover: null, cursor: { x: 0, y: 0 }, mode: 'attack', pending: null, threat: false,
    busy: false, overlay: 'brief', mapIndex: 0, results: [], version: 0, cache: null, intent: null, seed: 1,
  };
  return ui;
}

/** Start (or restart) battle `index` of the campaign with dice seed `seed`, showing its briefing. */
export function startMap(ui, index, seed = ui.seed) {
  ui.mapIndex = index;
  ui.seed = seed;
  ui.b = createBattle(index, seed);
  ui.overlay = 'brief';
  ui.timeline = [];
  ui.pending = null;
  ui.intent = null;
  ui.mode = 'attack';
  ui.busy = false;
  touch(ui);
  const u = activeUnit(ui.b);
  ui.cursor = { x: u.x, y: u.y };
  ui.announce(`${MAPS[index].name}. ${MAPS[index].brief} Press Enter to deploy.`);
}

function touch(ui) {
  ui.version += 1;
  ui.cache = null;
}

function at(ui, delay, fn) {
  ui.timeline.push({ t: ui.now + delay, fn });
}

/** Advance the clock and run what is due; the renderer reads ui.now for every tween. */
export function updateController(ui, dt) {
  ui.now += dt;
  const due = ui.timeline.filter((e) => e.t <= ui.now);
  if (due.length === 0) return;
  ui.timeline = ui.timeline.filter((e) => e.t > ui.now);
  due.sort((a, b) => a.t - b.t);
  for (const e of due) e.fn();
}

/**
 * What the active player unit can do now, cached until the state changes: reach (tiles it can move to), targets
 * (a Map from foe id to the tile it would strike from, best first), and fringe (tiles it could strike, outlined).
 */
export function unitOptions(ui) {
  if (ui.cache) return ui.cache;
  const b = ui.b;
  const u = activeUnit(b);
  const empty = { unit: u, reach: new Map(), targets: new Map(), fringe: [] };
  if (!u || u.side !== SIDE_PLAYER || b.phase === 'over' || b.phase === 'enemy') return (ui.cache = empty);
  let reach;
  if (b.phase === 'move') reach = reachableTiles(b, u);
  else if (b.phase === 'retreat') reach = reachableTiles(b, u, DASH_MOVE);
  else reach = new Map([[tileKey(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]);
  const targets = new Map();
  const fringe = new Map();
  const skill = ui.mode === 'skill' && u.skill;
  if (b.phase !== 'retreat') {
    const ox = u.x;
    const oy = u.y;
    for (const node of reach.values()) {
      u.x = node.x;
      u.y = node.y;
      const r = skill ? { min: SKILLS[u.skill].range[0], max: SKILLS[u.skill].range[1] } : attackRange(b, u, node.x, node.y);
      for (let dy = -r.max; dy <= r.max; dy++) {
        for (let dx = -r.max; dx <= r.max; dx++) {
          const tx = node.x + dx;
          const ty = node.y + dy;
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < r.min || d > r.max || !inBounds(b, tx, ty)) continue;
          const k = tileKey(tx, ty);
          if (!reach.has(k) && !fringe.has(k)) {
            if (skill ? (!SKILLS[u.skill].line || dx === 0 || dy === 0) : canStrike(b, u, node.x, node.y, tx, ty)) fringe.set(k, { x: tx, y: ty });
          }
          const f = unitAt(b, tx, ty);
          if (!f || f === u || !isFoe(u, f)) continue;
          const ok = skill ? skillCanTarget(b, u, node.x, node.y, f) : canStrike(b, u, node.x, node.y, tx, ty);
          if (!ok) continue;
          const score = skill ? scoreSkillPreview(previewSkill(b, u, f, node.x, node.y)) : forecastAttack(b, u, f, node.x, node.y).chance;
          const prev = targets.get(f.id);
          if (!prev || score > prev.score || (score === prev.score && node.cost < prev.cost)) {
            targets.set(f.id, { target: f, x: node.x, y: node.y, score, cost: node.cost });
          }
        }
      }
    }
    u.x = ox;
    u.y = oy;
  }
  return (ui.cache = { unit: u, reach, targets, fringe: [...fringe.values()] });
}

function scoreSkillPreview(pv) {
  if (!pv) return -1;
  return (pv.swept ? 100 : 0) + (pv.kill ? 50 : 0) + pv.dmg;
}

/**
 * What the hovered tile would mean: {kind: 'target', target, from, path, fc | pv}, {kind: 'move', path},
 * or {kind: 'tile'}. A locked (pending) target wins over the hover.
 */
export function hoverPreview(ui) {
  const b = ui.b;
  if (!ui.hover || ui.busy || ui.overlay) return null;
  const u = activeUnit(b);
  if (!u || u.side !== SIDE_PLAYER) return { kind: 'tile', x: ui.hover.x, y: ui.hover.y };
  const opt = unitOptions(ui);
  const focus = ui.pending ? { x: ui.pending.target.x, y: ui.pending.target.y } : ui.hover;
  const f = unitAt(b, focus.x, focus.y);
  if (f && opt.targets.has(f.id)) {
    const t = opt.targets.get(f.id);
    const path = b.phase === 'move' ? pathTo(opt.reach, t.x, t.y) : null;
    const res = { kind: 'target', target: f, from: { x: t.x, y: t.y }, path, x: focus.x, y: focus.y };
    if (ui.mode === 'skill') res.pv = previewSkill(b, u, f, t.x, t.y);
    else res.fc = forecastAttack(b, u, f, t.x, t.y);
    return res;
  }
  const k = tileKey(focus.x, focus.y);
  if ((b.phase === 'move' || b.phase === 'retreat') && opt.reach.has(k) && !(focus.x === u.x && focus.y === u.y)) {
    return { kind: 'move', path: pathTo(opt.reach, focus.x, focus.y), x: focus.x, y: focus.y };
  }
  return { kind: 'tile', x: focus.x, y: focus.y };
}

/** Tiles the Brineborn could strike next turn (the THREAT view). */
export function threatTiles(ui) {
  const b = ui.b;
  const key = `${ui.version}`;
  if (ui.threatCache && ui.threatCache.key === key) return ui.threatCache.tiles;
  const set = new Map();
  for (const e of b.units) {
    if (!e.alive || e.side === SIDE_PLAYER) continue;
    for (const node of reachableTiles(b, e).values()) {
      const r = attackRange(b, e, node.x, node.y);
      for (let dy = -r.max; dy <= r.max; dy++) {
        for (let dx = -r.max; dx <= r.max; dx++) {
          const d = Math.abs(dx) + Math.abs(dy);
          const tx = node.x + dx;
          const ty = node.y + dy;
          if (d < r.min || d > r.max || !inBounds(b, tx, ty) || !canStrike(b, e, node.x, node.y, tx, ty)) continue;
          set.set(tileKey(tx, ty), { x: tx, y: ty });
        }
      }
    }
  }
  ui.threatCache = { key, tiles: [...set.values()] };
  return ui.threatCache.tiles;
}

// ---- input ----

export function pointAt(ui, tile) {
  ui.hover = tile;
  if (tile) ui.cursor = { ...tile };
}

/** A click (or Enter) on a board tile. */
export function clickTile(ui, x, y) {
  if (ui.overlay) return advanceOverlay(ui);
  const b = ui.b;
  if (ui.busy) return;
  const u = activeUnit(b);
  if (!u || u.side !== SIDE_PLAYER) return;
  const opt = unitOptions(ui);
  const f = unitAt(b, x, y);
  if (f && opt.targets.has(f.id)) {
    if (ui.pending && ui.pending.target === f) {
      const t = opt.targets.get(f.id);
      ui.pending = null;
      commit(ui, t.x, t.y, f);
    } else {
      ui.pending = { target: f };
      ui.audio.play('select');
      ui.announce(`${f.name} locked. Click again or press Enter to confirm.`);
    }
    return;
  }
  ui.pending = null;
  const k = tileKey(x, y);
  if ((b.phase === 'move' || b.phase === 'retreat') && opt.reach.has(k) && !(x === u.x && y === u.y)) {
    const retreat = b.phase === 'retreat';
    walk(ui, u, x, y, () => {
      ui.busy = false;
      touch(ui);
      if (retreat) finishTurn(ui);
      else if (unitOptions(ui).targets.size === 0 && skillTargetsCount(ui) === 0) ui.announce('No foe in reach from here: press 3 to wait, or Z to undo.');
    });
  }
}

function skillTargetsCount(ui) {
  const u = activeUnit(ui.b);
  if (!u.skill) return 0;
  return ui.b.units.filter((t) => skillCanTarget(ui.b, u, u.x, u.y, t)).length;
}

/** An action button or its key: attack, skill, wait, undo, threat. */
export function pressAction(ui, id) {
  if (ui.overlay) {
    if (id === 'replay') startMap(ui, ui.mapIndex, ui.seed + 1);
    else advanceOverlay(ui);
    return;
  }
  if (id === 'threat') {
    ui.threat = !ui.threat;
    ui.audio.play('click');
    return;
  }
  const b = ui.b;
  const u = activeUnit(b);
  if (ui.busy || !u || u.side !== SIDE_PLAYER) return;
  if (id === 'attack' || id === 'skill') {
    if (id === 'skill' && !u.skill) return;
    if (b.phase === 'retreat') return;
    ui.mode = id;
    ui.pending = null;
    touch(ui);
    ui.audio.play('click');
  } else if (id === 'wait') {
    ui.pending = null;
    ui.audio.play('click');
    finishTurn(ui);
  } else if (id === 'undo') {
    if (undoMove(b)) {
      ui.pending = null;
      touch(ui);
      ui.audio.play('click');
    }
  } else if (id === 'cancel') {
    ui.pending = null;
  } else if (id === 'next') {
    ui.pending = null;
    const list = [...unitOptions(ui).targets.values()];
    if (list.length === 0) return;
    const i = list.findIndex((t) => ui.hover && t.target.x === ui.hover.x && t.target.y === ui.hover.y);
    const t = list[(i + 1) % list.length].target;
    pointAt(ui, { x: t.x, y: t.y });
  }
}

/** Move the keyboard cursor by (dx, dy). */
export function moveCursor(ui, dx, dy) {
  const b = ui.b;
  const c = ui.hover ?? ui.cursor;
  pointAt(ui, { x: Math.max(0, Math.min(b.w - 1, c.x + dx)), y: Math.max(0, Math.min(b.h - 1, c.y + dy)) });
}

function advanceOverlay(ui) {
  if (ui.overlay === 'brief') {
    ui.overlay = null;
    ui.audio.play('start');
    banner(ui.fx, `ROUND ${ui.b.round}`, MAPS[ui.mapIndex].name, COLORS.gold, 1.3);
    beginActiveTurn(ui);
  } else if (ui.overlay === 'won') {
    if (ui.mapIndex < MAPS.length - 1) startMap(ui, ui.mapIndex + 1, ui.seed);
    else {
      ui.results = [];
      startMap(ui, 0, ui.seed + 7);
    }
  } else if (ui.overlay === 'lost') {
    startMap(ui, ui.mapIndex, ui.seed + 1);
  }
}

// ---- resolution ----

function walk(ui, u, x, y, then) {
  const path = moveActive(ui.b, x, y);
  if (!path) return then();
  ui.busy = true;
  const dur = Math.max(0.01, (path.length - 1) * STEP_TIME);
  u.anim = { path, start: ui.now, dur };
  if (path.length > 1) ui.audio.play('move');
  at(ui, dur, then);
}

function commit(ui, fx, fy, target) {
  const b = ui.b;
  const u = activeUnit(b);
  const mode = ui.mode;
  const go = () => {
    const before = snapshotHp(b);
    const events = mode === 'skill' ? skillWith(b, target) : attackWith(b, target);
    if (!events) {
      ui.busy = false;
      touch(ui);
      return;
    }
    const dur = presentEvents(ui, events, before);
    at(ui, dur, () => {
      clearDisplayHp(b);
      if (mode === 'skill' && u.skill === 'dash' && u.alive && !checkOutcome(b)) {
        b.phase = 'retreat';
        ui.busy = false;
        touch(ui);
        ui.announce(`Hook & Run: move up to ${DASH_MOVE} more, or press 3 to stay.`);
      } else finishTurn(ui);
    });
  };
  ui.busy = true;
  if (b.phase === 'move' && (fx !== u.x || fy !== u.y)) walk(ui, u, fx, fy, go);
  else go();
}

/** Each unit's HP and tile before an action resolves, so the playback starts from there. */
function snapshotHp(b) {
  return new Map(b.units.map((u) => [u.id, { hp: u.hp, x: u.x, y: u.y }]));
}

function clearDisplayHp(b) {
  for (const u of b.units) {
    u.dispHp = undefined;
    u.dispPos = undefined;
  }
}

/** The tile a unit is shown on during playback: where it stood until its push tween starts. */
function shownTile(u) {
  return u.dispPos ?? u;
}

/** Play a list of battle events as animation and sound; returns how long it takes (seconds). */
export function presentEvents(ui, events, before) {
  const b = ui.b;
  const fx = ui.fx;
  for (const u of b.units) {
    const s = before.get(u.id);
    u.dispHp = s.hp;
    u.dispPos = s.x !== u.x || s.y !== u.y ? { x: s.x, y: s.y } : undefined;
  }
  let t = 0;
  for (const ev of events) {
    if (ev.kind === 'strike') {
      const a = ev.att;
      const d = ev.def;
      const ta = shownTile(a);
      const td = shownTile(d);
      const pa = tileCenter(ta.x, ta.y);
      const pd = tileCenter(td.x, td.y);
      const ranged = distance(ta.x, ta.y, td.x, td.y) > 1;
      const start = t;
      at(ui, start, () => {
        if (ranged) {
          projectile(fx, pa, pd, 0.28, a.classKey === 'harpooner' ? 'harpoon' : a.magic ? 'tide' : 'brine');
          ui.audio.play('shoot');
        } else {
          const len = Math.hypot(pd.px - pa.px, pd.py - pa.py) || 1;
          a.lunge = { dx: (pd.px - pa.px) / len, dy: (pd.py - pa.py) / len, start: ui.now, dur: 0.22 };
        }
      });
      at(ui, start + (ranged ? 0.28 : 0.11), () => {
        if (ev.hit) {
          d.dispHp = Math.max(0, (d.dispHp ?? d.hp) - ev.dmg);
          flash(fx, d.id);
          shake(fx, ev.killed ? 7 : 4);
          floatText(fx, pd.px, pd.py - 30, `−${ev.dmg}`, ev.killed ? COLORS.kill : '#fff3d6', { size: 30, sub: ev.killed ? 'DEFEATED' : ev.counter ? 'COUNTER' : `${ev.fc.chance}% hit`, life: 1.4 });
          ui.audio.play(ev.killed ? 'kill' : 'hit');
          if (ev.killed) {
            d.dyingAt = ui.now;
            burst(fx, pd.px, pd.py, d.side === SIDE_PLAYER ? COLORS.gold : COLORS.enemyRim, 22);
          } else burst(fx, pd.px, pd.py, '#fff3d6', 8, 80);
        } else {
          missLabel(fx, pd.px, pd.py, ev.reason);
          ui.audio.play('miss');
        }
        ui.announce(b.log[b.log.length - 1]?.text ?? '');
      });
      t += ranged ? 0.95 : 0.8;
    } else if (ev.kind === 'damage') {
      const d = ev.unit;
      const td = shownTile(d);
      const pd = tileCenter(td.x, td.y);
      at(ui, t, () => {
        d.dispHp = Math.max(0, (d.dispHp ?? d.hp) - ev.dmg);
        flash(fx, d.id);
        shake(fx, 4);
        floatText(fx, pd.px, pd.py - 30, `−${ev.dmg}`, ev.killed ? COLORS.kill : '#fff3d6', { size: 28, sub: ev.killed ? 'DEFEATED' : ev.label, life: 1.3 });
        ui.audio.play(ev.killed ? 'kill' : 'hit');
        if (ev.killed) d.dyingAt = ui.now;
      });
      t += 0.5;
    } else if (ev.kind === 'push') {
      const d = ev.unit;
      const dur = Math.max(0.15, (ev.path.length - 1) * 0.13);
      const startAt = t;
      at(ui, startAt, () => {
        d.dispPos = undefined;
        d.anim = { path: ev.path, start: ui.now, dur };
        ui.audio.play('push');
      });
      if (ev.swept) {
        at(ui, startAt + dur, () => {
          const p = tileCenter(d.x, d.y);
          d.dispHp = 0;
          d.dyingAt = ui.now;
          splash(fx, p.px, p.py);
          shake(fx, 8);
          floatText(fx, p.px, p.py - 30, 'SWEPT AWAY', COLORS.tide, { size: 26, sub: 'into deep water', life: 1.8 });
          ui.audio.play('splash');
        });
        t += dur + 0.9;
      } else t += dur + 0.2;
    } else if (ev.kind === 'mark') {
      const pa = tileCenter(ev.by.x, ev.by.y);
      const pd = tileCenter(ev.unit.x, ev.unit.y);
      at(ui, t, () => {
        projectile(fx, pa, pd, 0.3, 'tide');
        ui.audio.play('shoot');
      });
      at(ui, t + 0.3, () => {
        floatText(fx, pd.px, pd.py - 30, 'MARKED', COLORS.skill, { size: 24, sub: '+25% hit · +2 dmg', life: 1.5 });
        ui.audio.play('mark');
      });
      t += 0.9;
    } else if (ev.kind === 'skill') {
      const pa = tileCenter(ev.unit.x, ev.unit.y);
      at(ui, t, () => floatText(fx, pa.px, pa.py - 34, SKILLS[ev.skill].name.toUpperCase(), COLORS.gold, { size: 16, life: 0.9 }));
      t += 0.2;
    }
  }
  return t + 0.15;
}

function beginActiveTurn(ui) {
  const b = ui.b;
  const u = activeUnit(b);
  ui.mode = 'attack';
  ui.pending = null;
  ui.enemyForecast = null;
  touch(ui);
  if (b.phase === 'over') return;
  if (u.side === SIDE_PLAYER) {
    ui.busy = false;
    ui.cursor = { x: u.x, y: u.y };
    ui.announce(`${u.name} the ${u.title} acts. Move, then strike or use ${SKILLS[u.skill].name}.`);
  } else {
    ui.busy = true;
    at(ui, 0.35, () => enemyTurn(ui));
  }
}

/** End the active unit's turn, show round and tide changes, and hand over to the next unit or the result. */
export function finishTurn(ui) {
  const b = ui.b;
  ui.busy = true;
  const events = endTurn(b);
  let delay = 0.05;
  const tide = events.some((e) => e.kind === 'tide');
  for (const ev of events) {
    if (ev.kind === 'round' && !tide) {
      banner(ui.fx, `ROUND ${ev.round}`, tideLine(b), COLORS.gold, 1.2);
      delay = 0.7;
    }
    if (ev.kind === 'tide') {
      banner(ui.fx, `ROUND ${b.round} · THE TIDE RISES`, `${ev.tiles.length} tideflats flood to shallows: move cost 2, +10% to be hit`, COLORS.tide, 2.2);
      ui.audio.play('tide');
      for (const tl of ev.tiles) {
        const p = tileCenter(tl.x, tl.y);
        burst(ui.fx, p.px, p.py, COLORS.tide, 4, 50);
      }
      delay = 1.6;
    }
  }
  touch(ui);
  if (b.outcome) {
    at(ui, 0.9, () => {
      ui.overlay = b.outcome;
      if (b.outcome === 'won') ui.results[ui.mapIndex] = battleResult(b);
      ui.audio.play(b.outcome === 'won' ? 'win' : 'lose');
      ui.busy = false;
    });
    return;
  }
  at(ui, delay, () => beginActiveTurn(ui));
}

function tideLine(b) {
  if (!b.map.tide || b.tideRisen) return null;
  const n = b.map.tide.round - b.round;
  return n === 1 ? 'The tide rises next round' : `The tide rises in ${n} rounds`;
}

function enemyTurn(ui) {
  const b = ui.b;
  const u = activeUnit(b);
  const plan = planTurn(b, u);
  const reach = reachableTiles(b, u);
  const path = pathTo(reach, plan.to.x, plan.to.y);
  ui.intent = { unit: u, path, target: plan.action ? plan.action.target : null };
  // The panel shows the incoming strike's forecast, from the tile the enemy is about to stand on.
  const slam = plan.action && plan.action.kind === 'skill' && u.skill === 'slam';
  ui.enemyForecast = plan.action && (plan.action.kind === 'attack' || slam) ? forecastAttack(b, u, plan.action.target, plan.to.x, plan.to.y, { counter: !slam }) : null;
  ui.cursor = { x: u.x, y: u.y };
  at(ui, 0.45, () => {
    ui.intent = null;
    walk(ui, u, plan.to.x, plan.to.y, () => {
      if (!plan.action || !plan.action.target.alive) {
        at(ui, 0.15, () => finishTurn(ui));
        return;
      }
      const before = snapshotHp(b);
      const events = plan.action.kind === 'skill' ? skillWith(b, plan.action.target) : attackWith(b, plan.action.target);
      const dur = events ? presentEvents(ui, events, before) : 0;
      at(ui, dur, () => {
        clearDisplayHp(b);
        finishTurn(ui);
      });
    });
  });
}

/** One line telling the player what to do now, for the bar under the board. */
export function hintText(ui) {
  const b = ui.b;
  if (ui.overlay === 'brief') return 'Enter or click: deploy the warband.';
  if (ui.overlay === 'won') return ui.mapIndex < MAPS.length - 1 ? 'Enter: march to the next battle · R: replay this one' : 'Enter: start a new campaign · R: replay this battle';
  if (ui.overlay === 'lost') return 'Enter: try this battle again';
  const u = activeUnit(b);
  if (!u) return '';
  if (u.side !== SIDE_PLAYER) return `Brineborn turn: ${u.name} is acting…`;
  if (ui.pending) return `${ui.pending.target.name} locked: click it again or press Enter to confirm · Esc to cancel`;
  if (b.phase === 'retreat') return `Hook & Run: pick a blue tile to slip away (up to ${DASH_MOVE}) · 3 to stay`;
  const n = unitOptions(ui).targets.size;
  const verb = ui.mode === 'skill' ? SKILLS[u.skill].name : 'strike';
  if (b.phase === 'move') return n > 0 ? `Blue: move · red ring: ${verb} (${n} in reach) · click a foe to preview, again to commit` : 'Blue: move · no foe in reach this turn · 3 to wait';
  return n > 0 ? `Pick a red-ringed foe to ${verb} (${n} in range) · Z: undo move · 3: wait` : 'No foe in range: 3 to wait · Z to undo the move';
}

export { tileName };
