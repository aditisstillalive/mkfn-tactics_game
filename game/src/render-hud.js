// Draws everything around the board: the top bar (map, round, tide countdown, turn-order strip), the side
// panel (unit card, strike or skill forecast with every modifier itemised, goal, combat log), the action bar
// with its hint line, and the briefing, victory and defeat screens.
import { activeUnit, battleStars, livingOf } from './battle.js';
import { BOARD_X, BOARD_Y, BOTTOM, BUTTONS, COLORS, PANEL, SCREEN_W, TILE, tileName } from './layout.js';
import { drawHpBar, drawSilhouette, drawUnitBadge, sideColors } from './render-units.js';
import { upcomingTurns, tideCountdown } from './turns.js';
import { SKILLS } from './skills.js';
import { MAPS } from './maps.js';
import { SIDE_ENEMY, SIDE_PLAYER } from './units.js';
import { attackRange } from './combat.js';
import { terrainAt } from './grid.js';
import { TERRAIN } from './terrain.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';
const TERRAIN_SWATCH = { reeds: '#8d9a5c', cliff: '#a59474', shallows: '#4a9aa1', flats: '#a39a7c', deep: '#174a63', rock: '#5d6468' };

export function font(size, weight = 600) {
  return `${weight} ${size}px ${FONT}`;
}

/** Split `text` into lines no wider than `width` in the current font. */
export function wrapText(ctx, text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? `${line} ${w}` : w;
    if (ctx.measureText(tryLine).width > width && line) {
      lines.push(line);
      line = w;
    } else line = tryLine;
  }
  if (line) lines.push(line);
  return lines;
}

function text(ctx, s, x, y, color, size, weight = 600, align = 'left') {
  ctx.font = font(size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function box(ctx, x, y, w, h, title, accent = COLORS.panelEdge) {
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = accent;
    ctx.fillRect(x + 12, y + 10, 3, 13);
    text(ctx, title, x + 21, y + 21, COLORS.dim, 11, 800);
  }
}

// ---- top bar ----

/** Map name, battle number, round, tide countdown and the initiative strip of the next turns. */
export function drawTopBar(ctx, ui) {
  const b = ui.b;
  ctx.fillStyle = '#0f1f25';
  ctx.fillRect(0, 0, SCREEN_W, 66);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(0, 66, SCREEN_W, 1);
  text(ctx, 'TIDEBREAK', 20, 24, COLORS.gold, 13, 900);
  text(ctx, `BATTLE ${b.mapIndex + 1}/${MAPS.length}`, 112, 24, COLORS.dim, 11, 800);
  text(ctx, b.map.name, 20, 52, COLORS.text, 22, 800);

  // Initiative strip.
  const x0 = 262;
  text(ctx, 'TURN', x0, 36, COLORS.dim, 10, 900);
  text(ctx, 'ORDER', x0, 49, COLORS.dim, 10, 900);
  text(ctx, '▸', x0 + 36, 44, COLORS.gold, 14, 900);
  if (b.phase === 'over') {
    text(ctx, b.outcome === 'won' ? `BATTLE WON IN ${b.round} ROUNDS` : 'BATTLE LOST', x0 + 56, 48, b.outcome === 'won' ? COLORS.gold : COLORS.kill, 20, 900);
    drawRoundAndTide(ctx, b);
    return;
  }
  const list = upcomingTurns(b, 12);
  let x = x0 + 52;
  let lastRound = b.round;
  list.forEach((entry, i) => {
    if (entry.round !== lastRound) {
      lastRound = entry.round;
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(x + 1, 20, 2, 42);
      const tideHere = b.map.tide && !b.tideRisen && b.map.tide.round === entry.round;
      text(ctx, `R${entry.round}`, x + 6, 15, tideHere ? COLORS.tide : COLORS.gold, 10, 900);
      if (tideHere) text(ctx, '≈ TIDE', x + 26, 15, COLORS.tide, 10, 900);
      x += 8;
    }
    const big = i === 0;
    const w = big ? 46 : 38;
    const h = big ? 44 : 38;
    const y = big ? 19 : 22;
    const c = sideColors(entry.unit);
    ctx.fillStyle = big ? '#203a44' : '#16292f';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = big ? COLORS.gold : entry.unit.side === SIDE_PLAYER ? 'rgba(242,193,78,0.35)' : 'rgba(255,138,110,0.45)';
    ctx.lineWidth = big ? 2.5 : 1.5;
    ctx.stroke();
    drawUnitBadge(ctx, entry.unit, x + w / 2, y + h / 2 - 2, big ? 16 : 13);
    ctx.fillStyle = c.rim;
    ctx.fillRect(x + 6, y + h - 4, w - 12, 2);
    x += w + 4;
  });
  drawRoundAndTide(ctx, b);
}

function drawRoundAndTide(ctx, b) {
  const rx = 1010;
  text(ctx, `ROUND ${b.round}`, rx, 30, COLORS.text, 22, 900);
  text(ctx, `PAR ${b.map.par}`, rx + 132, 30, COLORS.dim, 12, 800);
  const n = tideCountdown(b);
  const tideText = n === null ? (b.map.tide ? 'TIDE IS HIGH: flats are shallows' : 'No tide here') : n <= 0 ? 'THE TIDE RISES NOW' : `TIDE RISES IN ${n} ROUND${n === 1 ? '' : 'S'} (R${b.map.tide.round})`;
  drawWave(ctx, rx + 8, 48, COLORS.tide);
  text(ctx, tideText, rx + 24, 53, n !== null && n <= 1 ? COLORS.tide : '#9fcfcc', 12, 800);
}

function drawWave(ctx, x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const px = x - 8 + i * 1.4;
    const py = y + Math.sin(i * 0.9) * 2.5;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

// ---- side panel ----

function statChip(ctx, x, y, label, value, w = 62) {
  ctx.fillStyle = '#0d1b20';
  roundRect(ctx, x, y, w, 34, 5);
  ctx.fill();
  text(ctx, label, x + w / 2, y + 13, COLORS.dim, 9, 800, 'center');
  text(ctx, value, x + w / 2, y + 29, COLORS.text, 14, 800, 'center');
}

/** The focused unit (hovered, else active): silhouette, name, HP, stats, skill, the terrain it stands on. */
function drawUnitCard(ctx, ui, unit, x, y, w, h, heading = null) {
  const b = ui.b;
  const active = unit === activeUnit(b) && b.phase !== 'over';
  const side = unit.side === SIDE_PLAYER ? 'LANTERNWAKE' : 'BRINEBORN';
  box(ctx, x, y, w, h, heading ?? `${side}${active ? ' · ACTING NOW' : ''}`, unit.side === SIDE_PLAYER ? COLORS.gold : COLORS.enemyRim);
  drawUnitBadge(ctx, unit, x + 46, y + 68, 30);
  text(ctx, unit.name === unit.title ? unit.title : `${unit.name}`, x + 88, y + 54, COLORS.text, 20, 800);
  if (unit.name !== unit.title) {
    ctx.font = font(20, 800);
    const nw = ctx.measureText(unit.name).width;
    text(ctx, unit.title, x + 96 + nw, y + 54, unit.side === SIDE_PLAYER ? COLORS.gold : COLORS.enemyRim, 14, 700);
  }
  drawHpBar(ctx, unit, x + 88 + 110, y + 66, 220, unit.dispHp ?? unit.hp, 0);
  text(ctx, `${unit.dispHp ?? unit.hp}/${unit.maxHp} HP`, x + 318, y + 74, COLORS.text, 12, 800);
  const r = attackRange(b, unit);
  const stats = [['ATK', unit.atk], ['DEF', unit.def], ['MOV', unit.mov], ['RNG', r.min === r.max ? `${r.max}` : `${r.min}–${r.max}`], ['ACC', unit.acc], ['SPD', unit.spd]];
  stats.forEach(([l, v], i) => statChip(ctx, x + 12 + i * 70, y + 96, l, String(v), 64));
  const t = terrainAt(b, unit.x, unit.y);
  ctx.font = font(12, 600);
  const skill = unit.skill ? SKILLS[unit.skill] : null;
  const line = skill ? `${skill.name}: ${skill.desc}` : `${unit.heavy ? 'Anchored: cannot be pushed or pulled. ' : ''}${unit.rmax > 1 ? 'Spits from range.' : 'Brawls up close.'}`;
  const lines = wrapText(ctx, line, w - 24).slice(0, 2);
  lines.forEach((l, i) => text(ctx, l, x + 12, y + 148 + i * 15, i === 0 ? COLORS.text : COLORS.dim, 12, 600));
  text(ctx, `On ${t.name.toLowerCase()} · ${tileName(unit.x, unit.y)}${unit.mark ? ' · BRINE-MARKED' : ''}`, x + 12, y + h - 8, unit.mark ? COLORS.skill : COLORS.faint, 11, 700);
}

function modLine(ctx, x, y, w, label, value, color) {
  text(ctx, label, x, y, COLORS.text, 13, 600);
  text(ctx, value, x + w, y, color, 13, 800, 'right');
}

function signed(v) {
  return v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0';
}

function hitColor(chance) {
  return chance >= 75 ? '#7be08a' : chance >= 50 ? COLORS.gold : '#ff8a6e';
}

/** The strike forecast: hit chance with base and each named modifier, damage sum, HP before and after, counter. */
export function drawForecast(ctx, ui, fc, x, y, w, h, title = 'STRIKE FORECAST') {
  box(ctx, x, y, w, h, title, COLORS.attack);
  const a = fc.att;
  const d = fc.def;
  drawUnitBadge(ctx, a, x + 30, y + 52, 15);
  text(ctx, a.name, x + 52, y + 57, COLORS.text, 14, 800);
  ctx.font = font(14, 800);
  const aw = ctx.measureText(a.name).width;
  text(ctx, '→', x + 60 + aw, y + 57, COLORS.dim, 14, 800);
  drawUnitBadge(ctx, d, x + 90 + aw, y + 52, 15);
  text(ctx, `${d.name} on ${TERRAIN[ui.b.tiles[d.y][d.x]].name.toLowerCase()}`, x + 112 + aw, y + 57, COLORS.text, 14, 800);

  // Big numbers.
  text(ctx, 'HIT', x + 14, y + 92, COLORS.dim, 12, 800);
  text(ctx, `${fc.chance}%`, x + 14, y + 128, hitColor(fc.chance), 38, 900);
  text(ctx, 'DAMAGE', x + 150, y + 92, COLORS.dim, 12, 800);
  text(ctx, `${fc.dmg}`, x + 150, y + 128, '#fff3d6', 38, 900);
  text(ctx, d.name.toUpperCase().length > 12 ? 'TARGET HP' : `${d.name.toUpperCase()} HP`, x + 250, y + 92, COLORS.dim, 12, 800);
  const hp = d.dispHp ?? d.hp;
  text(ctx, fc.kill ? 'KILL' : `${hp} → ${hp - fc.dmg}`, x + 250, y + 128, fc.kill ? COLORS.kill : COLORS.text, fc.kill ? 34 : 30, 900);

  // Breakdown.
  let ly = y + 158;
  const cw = w - 28;
  modLine(ctx, x + 14, ly, cw, `Base accuracy (${a.title})`, `${fc.base}`, COLORS.dim);
  for (const m of fc.mods) {
    ly += 18;
    modLine(ctx, x + 14, ly, cw, m.label, signed(m.value), m.value > 0 ? '#7be08a' : m.value < 0 ? '#ff8a6e' : COLORS.dim);
  }
  ly += 18;
  modLine(ctx, x + 14, ly, cw, `Damage: ATK ${a.atk} − DEF ${d.def}${fc.dmgMods.map((m) => ` ${m.value >= 0 ? '+' : '−'} ${m.label.toLowerCase()} ${Math.abs(m.value)}`).join('')}`, `= ${fc.dmg}`, COLORS.text);
  ly += 22;
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(x + 14, ly - 14, cw, 1);
  if (fc.counter) text(ctx, `Counter: ${d.name} strikes back ${fc.counter.chance}% for ${fc.counter.dmg}`, x + 14, ly + 2, '#ffb59f', 13, 700);
  else text(ctx, fc.kill ? 'No counter: the target falls' : 'No counter: out of its reach', x + 14, ly + 2, '#9fe0b0', 13, 700);
}

/** The skill preview: what the skill does to this target on this board (swept, slam, drag, mark). */
function drawSkillPreview(ctx, ui, unit, hp, x, y, w, h) {
  const pv = hp.pv;
  const skill = SKILLS[unit.skill];
  box(ctx, x, y, w, h, `SKILL FORECAST · ${skill.name.toUpperCase()}`, COLORS.skill);
  drawUnitBadge(ctx, unit, x + 30, y + 52, 15);
  drawUnitBadge(ctx, hp.target, x + 70, y + 52, 15);
  text(ctx, `${unit.name} → ${hp.target.name}`, x + 94, y + 57, COLORS.text, 14, 800);
  const color = pv.swept ? COLORS.tide : pv.kill ? COLORS.kill : COLORS.skill;
  text(ctx, pv.headline, x + 14, y + 112, color, pv.headline.length > 12 ? 30 : 36, 900);
  ctx.font = font(14, 700);
  let ly = y + 142;
  for (const l of wrapText(ctx, pv.detail, w - 28)) {
    text(ctx, l, x + 14, ly, COLORS.text, 14, 700);
    ly += 19;
  }
  ly += 6;
  ctx.font = font(12, 600);
  for (const l of wrapText(ctx, skill.desc, w - 28)) {
    text(ctx, l, x + 14, ly, COLORS.dim, 12, 600);
    ly += 16;
  }
  if (pv.swept) text(ctx, 'Deep water does the work: no roll, no counter.', x + 14, y + h - 14, COLORS.tide, 12, 800);
}

/** With nothing targeted: what the hovered tile is and how to read the overlays. */
function drawTileInfo(ctx, ui, x, y, w, h) {
  const b = ui.b;
  box(ctx, x, y, w, h, 'FIELD', COLORS.move);
  const tile = ui.hover ?? ui.cursor;
  const t = terrainAt(b, tile.x, tile.y);
  text(ctx, `${tileName(tile.x, tile.y)} · ${t.name}`, x + 14, y + 52, COLORS.text, 18, 800);
  text(ctx, t.note, x + 14, y + 72, COLORS.dim, 13, 600);
  const legend = [
    [COLORS.move, 'Blue: tiles the acting unit can move to'],
    [COLORS.attack, 'Red edge: tiles it can strike from there'],
    [COLORS.gold, 'Gold arrow: the path it will walk'],
    [COLORS.skill, 'Violet: skill reach (press 2)'],
  ];
  legend.forEach(([c, s], i) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x + 16, y + 92 + i * 24, 14, 14);
    text(ctx, s, x + 40, y + 104 + i * 24, COLORS.text, 13, 600);
  });
  ctx.font = font(13, 600);
  const tip = 'Hover a red-ringed foe: the forecast shows hit chance, every modifier, damage and the counter before you commit.';
  wrapText(ctx, tip, w - 28).forEach((l, i) => text(ctx, l, x + 14, y + 206 + i * 17, '#cfe3e0', 13, 600));
}

function drawGoal(ctx, ui, x, y, w, h) {
  const b = ui.b;
  box(ctx, x, y, w, h, null);
  const left = livingOf(b, SIDE_ENEMY).length;
  const total = b.units.filter((u) => u.side === SIDE_ENEMY).length;
  text(ctx, 'GOAL', x + 14, y + 22, COLORS.gold, 11, 900);
  text(ctx, `Rout the Brineborn: ${left} of ${total} remain`, x + 56, y + 22, COLORS.text, 14, 800);
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < total - left ? '#3a4a4f' : COLORS.enemyDisc;
    ctx.beginPath();
    ctx.arc(x + 20 + i * 18, y + 41, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  const mine = livingOf(b, SIDE_PLAYER).length;
  text(ctx, `Warband ${mine}/4 standing · par ${b.map.par} rounds`, x + 24 + total * 18, y + 46, COLORS.dim, 12, 700);
}

const TONES = { player: '#f6dc9a', enemy: '#ffab95', miss: COLORS.miss, kill: '#ff7a66', tide: COLORS.tide, round: COLORS.faint, win: COLORS.gold, info: COLORS.dim };

/** The newest combat-log lines that fit, wrapped, newest at the bottom. */
function drawLog(ctx, ui, x, y, w, h) {
  box(ctx, x, y, w, h, 'COMBAT LOG', COLORS.dim);
  ctx.font = font(12, 600);
  const rows = [];
  for (const entry of ui.b.log) for (const [i, l] of wrapText(ctx, entry.text, w - 28).entries()) rows.push({ l, tone: entry.tone, cont: i > 0 });
  const fit = Math.floor((h - 36) / 15);
  rows.slice(-fit).forEach((r, i) => text(ctx, r.l, x + (r.cont ? 22 : 14), y + 44 + i * 15, TONES[r.tone] ?? COLORS.text, 12, r.tone === 'kill' || r.tone === 'miss' ? 700 : 600));
}

/** The whole side panel. `preview` is the hover preview; ui.enemyForecast shows an incoming enemy strike. */
export function drawPanel(ctx, ui, preview) {
  const b = ui.b;
  const x = PANEL.x;
  const w = PANEL.w;
  let focus = activeUnit(b);
  if (preview && preview.kind === 'tile') {
    const u = b.units.find((v) => v.alive && v.x === preview.x && v.y === preview.y);
    if (u) focus = u;
  }
  const fy = 270;
  const fh = 262;
  const actor = activeUnit(b);
  if (ui.overlay === 'won' || ui.overlay === 'lost') {
    const players = b.units.filter((u) => u.side === SIDE_PLAYER);
    const mvp = players.reduce((m, u) => (u.stats.dealt + u.stats.kills * 4 > m.stats.dealt + m.stats.kills * 4 ? u : m), players[0]);
    drawUnitCard(ctx, ui, mvp, x, 80, w, 182, `MOST VALUABLE · ${mvp.stats.dealt} DAMAGE · ${mvp.stats.kills} KILLS`);
  } else if (focus) drawUnitCard(ctx, ui, focus, x, 80, w, 182);
  if (ui.overlay) drawCampaign(ctx, ui, x, fy, w, fh);
  else if (preview && preview.kind === 'target' && preview.fc) drawForecast(ctx, ui, preview.fc, x, fy, w, fh);
  else if (preview && preview.kind === 'target' && preview.pv) drawSkillPreview(ctx, ui, actor, preview, x, fy, w, fh);
  else if (ui.enemyForecast && actor && actor.side === SIDE_ENEMY) drawForecast(ctx, ui, ui.enemyForecast, x, fy, w, fh, 'INCOMING · BRINEBORN STRIKE');
  else drawTileInfo(ctx, ui, x, fy, w, fh);
  drawGoal(ctx, ui, x, 540, w, 56);
  drawLog(ctx, ui, x, 604, w, 188);
}

// ---- action bar ----

/** The action buttons with their keys, the hint line and the hovered tile's terrain. */
export function drawActionBar(ctx, ui, hint) {
  const b = ui.b;
  const u = activeUnit(b);
  const mine = u && u.side === SIDE_PLAYER && !ui.overlay;
  for (const bt of BUTTONS) {
    let label = bt.label;
    if (bt.id === 'skill' && u && u.skill) label = `SKILL · ${SKILLS[u.skill].name.toUpperCase()}`;
    // ATTACK and SKILL light up only while the player can actually use them; THREAT works any time.
    const usable = mine && !ui.busy && b.phase !== 'retreat' && b.phase !== 'over';
    const on = (usable && bt.id === 'attack' && ui.mode === 'attack') || (usable && bt.id === 'skill' && ui.mode === 'skill') || (bt.id === 'threat' && ui.threat);
    const enabled = bt.id === 'threat' || (bt.id === 'undo' ? mine && !ui.busy && b.phase === 'act' && b.moved : bt.id === 'wait' ? mine && !ui.busy : usable);
    ctx.globalAlpha = enabled ? 1 : 0.45;
    ctx.fillStyle = on ? (bt.id === 'skill' ? '#3a2752' : bt.id === 'threat' ? '#4a2320' : '#3b3016') : '#152a31';
    roundRect(ctx, bt.x, bt.y, bt.w, bt.h, 7);
    ctx.fill();
    ctx.strokeStyle = on ? (bt.id === 'skill' ? COLORS.skill : bt.id === 'threat' ? COLORS.attack : COLORS.gold) : COLORS.panelEdge;
    ctx.lineWidth = on ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#0b1518';
    roundRect(ctx, bt.x + 7, bt.y + 9, 22, 22, 4);
    ctx.fill();
    text(ctx, bt.key, bt.x + 18, bt.y + 25, COLORS.gold, 13, 900, 'center');
    ctx.font = font(13, 800);
    let shown = label;
    while (ctx.measureText(shown).width > bt.w - 44 && shown.length > 4) shown = `${shown.slice(0, -2)}…`;
    text(ctx, shown, bt.x + 37, bt.y + 26, COLORS.text, 13, 800);
    ctx.globalAlpha = 1;
  }
  ctx.font = font(14, 700);
  const lines = wrapText(ctx, hint, BOTTOM.w - 8).slice(0, 2);
  lines.forEach((l, i) => text(ctx, l, BOTTOM.x + 2, 720 + i * 18, '#e9dcb4', 14, 700));
  // Terrain key: the rules each tile brings, so the board explains itself.
  const keys = [['reeds', 'Reeds −20% hit'], ['cliff', 'High +15% · +1 rng'], ['shallows', 'Shallows +10% · −1 DEF'], ['flats', 'Tideflat: floods'], ['deep', 'Deep: swept away'], ['rock', 'Rock: blocks sight']];
  let kx = BOTTOM.x + 2;
  for (const [k, label] of keys) {
    ctx.fillStyle = TERRAIN_SWATCH[k];
    roundRect(ctx, kx, 748, 12, 12, 3);
    ctx.fill();
    ctx.font = font(11, 700);
    text(ctx, label, kx + 16, 758, COLORS.dim, 11, 700);
    kx += 22 + ctx.measureText(label).width + 10;
  }
  text(ctx, 'Mouse or keys: arrows move cursor · Enter select · 1 attack · 2 skill · 3 wait · Z undo · Tab next foe · T threat', BOTTOM.x + 2, 784, COLORS.faint, 12, 600);
}

// ---- overlays ----

function overlayPanel(ctx, w, h) {
  const cx = BOARD_X + (14 * TILE) / 2;
  const cy = BOARD_Y + (10 * TILE) / 2;
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.fillStyle = 'rgba(6,12,14,0.55)';
  ctx.fillRect(BOARD_X, BOARD_Y, 14 * TILE, 10 * TILE);
  ctx.fillStyle = 'rgba(15,30,36,0.96)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, cx };
}

/** The briefing before a battle: its name, goal, tide, par, the warband and the controls. */
export function drawBriefing(ctx, ui) {
  const b = ui.b;
  const { x, y, cx } = overlayPanel(ctx, 600, 392);
  text(ctx, `TIDEBREAK · BATTLE ${b.mapIndex + 1} OF ${MAPS.length}`, cx, y + 36, COLORS.gold, 13, 900, 'center');
  text(ctx, b.map.name, cx, y + 76, COLORS.text, 34, 900, 'center');
  ctx.font = font(15, 600);
  wrapText(ctx, b.map.brief, 540).forEach((l, i) => text(ctx, l, cx, y + 108 + i * 20, '#d9e6e2', 15, 600, 'center'));
  const enemies = b.units.filter((u) => u.side === SIDE_ENEMY).length;
  const facts = [`Goal: rout all ${enemies} Brineborn`, `Tide rises on round ${b.map.tide.round}`, `Par: ${b.map.par} rounds`];
  facts.forEach((f, i) => text(ctx, f, x + 40 + i * 180, y + 168, i === 1 ? COLORS.tide : COLORS.gold, 13, 800));
  const players = b.units.filter((u) => u.side === SIDE_PLAYER);
  players.forEach((u, i) => {
    const px = x + 80 + i * 146;
    drawUnitBadge(ctx, u, px, y + 214, 22);
    text(ctx, u.name, px, y + 254, COLORS.text, 14, 800, 'center');
    text(ctx, u.title, px, y + 270, COLORS.gold, 12, 700, 'center');
  });
  ctx.font = font(13, 600);
  const how = 'Click a blue tile to move. Click a red-ringed foe to preview the strike, click again to commit. 2 switches to the unit\'s skill. Push and drag foes into deep water to sweep them away.';
  wrapText(ctx, how, 540).forEach((l, i) => text(ctx, l, cx, y + 304 + i * 18, COLORS.dim, 13, 600, 'center'));
  text(ctx, 'ENTER OR CLICK TO DEPLOY', cx, y + 372, COLORS.gold, 15, 900, 'center');
}

function stars(ctx, x, y, n, of = 3, s = 1) {
  for (let i = 0; i < of; i++) {
    ctx.fillStyle = i < n ? COLORS.gold : '#33474d';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = (k % 2 ? 7 : 16) * s;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const px = x + i * 40 * s + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

/** The campaign so far, battle by battle: rounds against par, units standing, stars. */
function drawCampaign(ctx, ui, x, y, w, h) {
  box(ctx, x, y, w, h, 'CAMPAIGN · THE DROWNED COAST', COLORS.gold);
  MAPS.forEach((m, i) => {
    const r = ui.results[i];
    const ry = y + 58 + i * 62;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 12, ry - 22, w - 24, 54);
    text(ctx, `${i + 1}. ${m.name}`, x + 24, ry, r ? COLORS.text : COLORS.dim, 16, 800);
    if (r) {
      text(ctx, `${r.rounds} rounds (par ${r.par}) · ${r.standing}/4 standing · ${r.foes} routed`, x + 24, ry + 21, COLORS.dim, 12, 700);
      stars(ctx, x + w - 104, ry + 4, r.stars, 3, 0.55);
    } else text(ctx, i === ui.mapIndex ? 'in progress' : 'ahead', x + 24, ry + 21, COLORS.faint, 12, 700);
  });
  const total = ui.results.reduce((s, r) => s + (r ? r.stars : 0), 0);
  text(ctx, `Stars ${total}/${MAPS.length * 3} · ★ win · ★ within par · ★ no one falls`, x + 14, y + h - 14, COLORS.gold, 12, 800);
}

/** Victory or defeat: result, stars, each Lanternwake unit's tally, and the campaign track. */
export function drawResult(ctx, ui) {
  const b = ui.b;
  const won = b.outcome === 'won';
  const { x, y, cx } = overlayPanel(ctx, 640, 420);
  text(ctx, won ? 'VICTORY' : 'DEFEAT', cx, y + 58, won ? COLORS.gold : COLORS.kill, 46, 900, 'center');
  const standing = livingOf(b, SIDE_PLAYER).length;
  text(ctx, `${b.map.name} · ${won ? 'cleared' : 'lost'} in ${b.round} rounds (par ${b.map.par}) · ${standing}/4 standing`, cx, y + 88, COLORS.text, 15, 700, 'center');
  if (won) stars(ctx, cx - 40, y + 118, battleStars(b));
  else text(ctx, 'The Brineborn hold the shore. Try a new approach: high ground, pincers, the water.', cx, y + 124, COLORS.dim, 13, 700, 'center');
  const top = y + 150;
  const cols = [['UNIT', 70], ['DEALT', 300], ['KILLS', 372], ['SWEPT', 444], ['HIT RATE', 530]];
  cols.forEach(([h, cxo]) => text(ctx, h, x + cxo, top, COLORS.dim, 11, 900, cxo === 70 ? 'left' : 'center'));
  const players = b.units.filter((u) => u.side === SIDE_PLAYER);
  const mvp = players.reduce((m, u) => (u.stats.dealt + u.stats.kills * 4 > m.stats.dealt + m.stats.kills * 4 ? u : m), players[0]);
  players.forEach((u, i) => {
    const ry = top + 34 + i * 40;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 24, ry - 22, 592, 36);
    drawUnitBadge(ctx, u, x + 46, ry - 4, 14, u.alive ? 1 : 0.4);
    text(ctx, `${u.name} · ${u.title}`, x + 70, ry + 1, u.alive ? COLORS.text : COLORS.faint, 14, 800);
    if (!u.alive) text(ctx, 'FELL', x + 226, ry + 1, COLORS.kill, 11, 900);
    if (u === mvp && won) text(ctx, 'MVP', x + 260, ry + 1, COLORS.gold, 11, 900);
    const tries = u.stats.hits + u.stats.misses;
    text(ctx, String(u.stats.dealt), x + 300, ry + 1, COLORS.text, 15, 800, 'center');
    text(ctx, String(u.stats.kills), x + 372, ry + 1, COLORS.text, 15, 800, 'center');
    text(ctx, String(u.stats.swept), x + 444, ry + 1, u.stats.swept ? COLORS.tide : COLORS.text, 15, 800, 'center');
    text(ctx, tries ? `${Math.round((100 * u.stats.hits) / tries)}% (${u.stats.hits}/${tries})` : '—', x + 530, ry + 1, COLORS.text, 14, 800, 'center');
  });
  // Campaign track.
  const ty = y + 360;
  MAPS.forEach((m, i) => {
    const px = cx - 200 + i * 200;
    if (i > 0) {
      ctx.fillStyle = '#33474d';
      ctx.fillRect(px - 186, ty - 2, 172, 4);
    }
    const done = i < b.mapIndex || (i === b.mapIndex && won);
    ctx.fillStyle = done ? COLORS.gold : i === b.mapIndex ? COLORS.kill : '#33474d';
    ctx.beginPath();
    ctx.arc(px, ty, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, m.name, px, ty + 26, done ? COLORS.text : COLORS.dim, 12, 800, 'center');
  });
  const next = won ? (b.mapIndex < MAPS.length - 1 ? `ENTER: MARCH ON TO ${MAPS[b.mapIndex + 1].name.toUpperCase()}` : 'THE COAST IS LIT AGAIN · ENTER: NEW CAMPAIGN') : 'ENTER: TRY AGAIN';
  text(ctx, next, cx, y + 408, COLORS.gold, 14, 900, 'center');
}

export { drawSilhouette };
