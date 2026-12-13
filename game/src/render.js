// Composes one frame: top bar, the board with its overlays (move, strike reach, threat, path, push traces,
// enemy intent), the units in depth order with damage previews, effects and banners, then the side panel,
// the action bar and any briefing or result screen. The game loop and the screenshot scenes both call drawFrame.
import { activeUnit } from './battle.js';
import { BOARD_X, BOARD_Y, COLORS, SCREEN_H, SCREEN_W, TILE, tileCenter } from './layout.js';
import { drawPath, drawPushTrace, drawRegion, drawTerrain, drawTileCursor } from './render-board.js';
import { drawUnitBadge, drawUnitToken } from './render-units.js';
import { SKILLS } from './skills.js';
import { drawActionBar, drawBriefing, drawPanel, drawResult, drawTopBar } from './render-hud.js';
import { drawBanners, drawFx, unitDrawPosition } from './fx.js';
import { hintText, hoverPreview, threatTiles, unitOptions } from './controller.js';
import { SIDE_PLAYER } from './units.js';

const MOVE_STYLE = { fill: 'rgba(100,189,255,0.20)', stroke: 'rgba(150,215,255,0.95)', width: 2 };
const STRIKE_STYLE = { fill: 'rgba(255,98,80,0.035)', stroke: 'rgba(255,110,90,0.9)', width: 2, dash: [6, 4] };
const SKILL_STYLE = { fill: 'rgba(196,141,255,0.04)', stroke: 'rgba(210,170,255,0.9)', width: 2, dash: [6, 4] };

/** Where a w×h tag near (px, py) covers no unit's disc: above, below, right, then left of it; else above. */
function placeTag(units, px, py, w, h, skip) {
  const clamp = (x, y) => ({
    x: Math.max(BOARD_X + 2, Math.min(BOARD_X + 14 * TILE - w - 2, x)),
    y: Math.max(BOARD_Y + 2, Math.min(BOARD_Y + 10 * TILE - h - 2, y)),
  });
  const spots = [clamp(px - w / 2, py - 30 - h), clamp(px - w / 2, py + 34), clamp(px + 30, py - h / 2), clamp(px - 30 - w, py - h / 2)];
  const hits = (r) => units.some((u) => {
    if (u === skip) return false;
    const c = tileCenter(u.x, u.y);
    return c.px + 24 > r.x && c.px - 24 < r.x + w && c.py + 26 > r.y && c.py - 26 < r.y + h;
  });
  return spots.find((r) => !hits(r)) ?? spots[0];
}

function tagBox(ctx, px, py, lines, color, units = [], skip = null) {
  ctx.font = '900 15px system-ui, sans-serif';
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18;
  const h = lines.length * 18 + 8;
  const { x, y } = placeTag(units, px, py, w, h, skip);
  ctx.fillStyle = 'rgba(8,16,20,0.9)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => {
    ctx.fillStyle = i === 0 ? color : COLORS.text;
    ctx.font = i === 0 ? '900 15px system-ui, sans-serif' : '700 12px system-ui, sans-serif';
    ctx.fillText(l, x + w / 2, y + 13 + i * 18);
  });
}

/** The forecast pinned on the board over the target, and a ghost of the attacker on the tile it would strike from. */
function drawTargetTag(ctx, ui, preview) {
  if (!preview || preview.kind !== 'target') return;
  const u = activeUnit(ui.b);
  const from = tileCenter(preview.from.x, preview.from.y);
  if (preview.from.x !== u.x || preview.from.y !== u.y) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    drawUnitBadge(ctx, u, from.px, from.py - 2, 22);
    ctx.restore();
  }
  const p = tileCenter(preview.target.x, preview.target.y);
  const units = [...ui.b.units.filter((v) => v.alive), { x: preview.from.x, y: preview.from.y }];
  if (preview.fc) {
    const fc = preview.fc;
    const head = fc.kill ? `${fc.chance}% · KILL` : `${fc.chance}% · −${fc.dmg}`;
    tagBox(ctx, p.px, p.py, [head, fc.counter ? `counter ${fc.counter.chance}% · −${fc.counter.dmg}` : 'no counter'], fc.kill ? COLORS.kill : COLORS.attack, units, preview.target);
  } else if (preview.pv) {
    tagBox(ctx, p.px, p.py, [preview.pv.headline, preview.pv.swept ? 'no roll · no counter' : SKILLS[u.skill].name], preview.pv.swept ? COLORS.tide : COLORS.skill, units, preview.target);
  }
}
const THREAT_STYLE = { fill: 'rgba(255,70,50,0.14)', stroke: 'rgba(255,90,70,0.7)', width: 1.5, dash: [3, 4] };

function drawBoardOverlays(ctx, ui, preview, time) {
  const b = ui.b;
  const u = activeUnit(b);
  if (ui.threat) drawRegion(ctx, threatTiles(ui), THREAT_STYLE);
  if (!u || ui.overlay) return;
  if (u.side === SIDE_PLAYER && !ui.busy) {
    const opt = unitOptions(ui);
    // Once a target is locked only its path and outcome stay on the board.
    if (b.phase !== 'retreat' && !ui.pending) drawRegion(ctx, opt.fringe, ui.mode === 'skill' ? SKILL_STYLE : STRIKE_STYLE);
    if ((b.phase === 'move' || b.phase === 'retreat') && !ui.pending) drawRegion(ctx, [...opt.reach.values()], MOVE_STYLE);
  }
  if (preview && preview.path) drawPath(ctx, preview.path);
  if (preview && preview.kind === 'target') {
    if (preview.pv && preview.pv.trace) drawPushTrace(ctx, preview.pv.trace, preview.pv.swept ? COLORS.tide : COLORS.skill);
    drawTileCursor(ctx, preview.x, preview.y, ui.mode === 'skill' ? COLORS.skill : COLORS.attack, time);
  } else if (preview) drawTileCursor(ctx, preview.x, preview.y, preview.kind === 'move' ? COLORS.move : 'rgba(236,228,207,0.8)', time);
  if (ui.intent) {
    if (ui.intent.path) drawPath(ctx, ui.intent.path, COLORS.enemyRim);
    if (ui.intent.target) drawTileCursor(ctx, ui.intent.target.x, ui.intent.target.y, COLORS.attack, time);
  }
}

function drawUnits(ctx, ui, preview, time) {
  const b = ui.b;
  const active = activeUnit(b);
  const opt = !ui.busy && !ui.overlay && active && active.side === SIDE_PLAYER ? unitOptions(ui) : null;
  const shown = b.units.filter((u) => u.alive || (u.dispHp ?? 0) > 0 || (u.dyingAt !== undefined && time - u.dyingAt < 0.6));
  const placed = shown.map((u) => ({ u, pos: unitDrawPosition(u, time) })).sort((p, q) => p.pos.py - q.pos.py);
  for (const { u, pos } of placed) {
    let lose = 0;
    if (preview && preview.kind === 'target' && preview.target === u) lose = preview.fc ? preview.fc.dmg : preview.pv.dmg;
    const dying = !u.alive && (u.dispHp ?? 0) <= 0 && u.dyingAt !== undefined;
    drawUnitToken(ctx, u, pos.px, pos.py, {
      time,
      active: u === active && b.phase !== 'over' && !ui.overlay,
      done: u.alive && u !== active && u.actedRound === b.round && b.phase !== 'over',
      target: !!(opt && opt.targets.has(u.id)),
      targetColor: ui.mode === 'skill' ? COLORS.skill : COLORS.attack,
      lose,
      hp: u.dispHp ?? u.hp,
      flash: ui.fx.flashes.get(u.id) ?? 0,
      alpha: dying ? Math.max(0, 1 - (time - u.dyingAt) / 0.6) : 1,
    });
  }
}

/** Draw the whole screen for the controller's current state at its clock. */
export function drawFrame(ctx, ui) {
  const time = ui.now;
  const preview = hoverPreview(ui);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  drawTopBar(ctx, ui);
  ctx.save();
  if (ui.fx.shake > 0) ctx.translate((Math.random() - 0.5) * ui.fx.shake, (Math.random() - 0.5) * ui.fx.shake);
  drawTerrain(ctx, ui.b, time);
  drawBoardOverlays(ctx, ui, preview, time);
  drawUnits(ctx, ui, preview, time);
  drawTargetTag(ctx, ui, preview);
  drawFx(ctx, ui.fx);
  drawBanners(ctx, ui.fx, BOARD_X + (14 * TILE) / 2, BOARD_Y + (10 * TILE) / 2);
  ctx.restore();
  drawPanel(ctx, ui, preview);
  drawActionBar(ctx, ui, hintText(ui));
  if (ui.overlay === 'brief') drawBriefing(ctx, ui);
  else if (ui.overlay === 'won' || ui.overlay === 'lost') drawResult(ctx, ui);
}
