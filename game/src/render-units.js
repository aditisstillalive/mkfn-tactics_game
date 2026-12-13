// Draws the units: a distinct silhouette per class (shield, harpoon, hood, chevron for the Lanternwake; spines,
// bulb, shell and crown for the Brineborn) on a disc in the side's colours, with HP pips, a damage preview cut
// out of the bar, marks, the active ring and the dimming of units that have acted this round.
import { COLORS } from './layout.js';
import { SIDE_PLAYER } from './units.js';

function path(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** One class silhouette centred at (cx, cy), `s` times its 36-pixel design size, in `body` with `accent` details. */
export function drawSilhouette(ctx, shape, cx, cy, s, body, accent) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = body;
  ctx.strokeStyle = body;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (shape) {
    case 'shield': {
      ctx.beginPath();
      ctx.arc(0, -11, 6.5, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-6.5, -11, 13, 3);
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(12, -6);
      ctx.quadraticCurveTo(12, 8, 0, 17);
      ctx.quadraticCurveTo(-12, 8, -12, -6);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(0, 11);
      ctx.moveTo(-7, 1);
      ctx.lineTo(7, 1);
      ctx.stroke();
      break;
    }
    case 'harpoon': {
      ctx.beginPath();
      ctx.arc(-4, -11, 5, 0, Math.PI * 2);
      ctx.fill();
      path(ctx, [[-10, -4], [3, -4], [5, 16], [-12, 16]]);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-15, 15);
      ctx.lineTo(13, -15);
      ctx.stroke();
      ctx.fillStyle = accent;
      path(ctx, [[18, -20], [9, -16], [14, -11]]);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(11, -13);
      ctx.lineTo(7, -9);
      ctx.stroke();
      break;
    }
    case 'hood': {
      ctx.beginPath();
      ctx.moveTo(-2, -18);
      ctx.quadraticCurveTo(10, -12, 10, 0);
      ctx.lineTo(13, 16);
      ctx.lineTo(-14, 16);
      ctx.lineTo(-10, 0);
      ctx.quadraticCurveTo(-11, -13, -2, -18);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(-1, -7, 4.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = body;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(15, 16);
      ctx.lineTo(15, -4);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(15, -8, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'chevron': {
      ctx.beginPath();
      ctx.arc(6, -10, 5, 0, Math.PI * 2);
      ctx.fill();
      path(ctx, [[-4, -5], [10, -2], [2, 6], [10, 16], [2, 16], [-8, 6]]);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(2, -6);
      ctx.quadraticCurveTo(-10, -8, -17, -2);
      ctx.moveTo(2, -4);
      ctx.quadraticCurveTo(-8, 0, -15, 6);
      ctx.stroke();
      // Twin hook-blades crossed in front: an X where the Harpooner has one long shaft.
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(9, -7);
      ctx.lineTo(19, 3);
      ctx.moveTo(9, 3);
      ctx.lineTo(19, -7);
      ctx.stroke();
      break;
    }
    case 'spines': {
      ctx.beginPath();
      ctx.ellipse(0, 5, 14, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        const bx = -10 + i * 6;
        path(ctx, [[bx - 3, -2], [bx + 1, -16 + Math.abs(i - 1.5) * 3], [bx + 4, -2]]);
        ctx.fill();
      }
      ctx.fillRect(-12, 12, 5, 6);
      ctx.fillRect(7, 12, 5, 6);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(6, 3, 2.2, 0, Math.PI * 2);
      ctx.arc(11, 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bulb': {
      ctx.beginPath();
      ctx.arc(-1, 3, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(4, -5);
      ctx.quadraticCurveTo(10, -14, 16, -15);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-8 + i * 7, 12);
        ctx.quadraticCurveTo(-10 + i * 7, 16, -7 + i * 7, 19);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(16, -15, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-4, 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'shell': {
      const hex = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        hex.push([Math.cos(a) * 15, Math.sin(a) * 12 + 2]);
      }
      path(ctx, hex);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(15, 5, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.lineTo(0, 2);
      ctx.lineTo(8, -6);
      ctx.moveTo(0, 2);
      ctx.lineTo(0, 13);
      ctx.moveTo(-12, 6);
      ctx.lineTo(0, 2);
      ctx.lineTo(12, 6);
      ctx.stroke();
      break;
    }
    case 'crown': {
      path(ctx, [[-6, -8], [6, -8], [12, 18], [-12, 18]]);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -11, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      path(ctx, [[-8, -14], [-9, -23], [-4, -17], [0, -25], [4, -17], [9, -23], [8, -14]]);
      ctx.fill();
      ctx.strokeStyle = body;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(15, 18);
      ctx.lineTo(15, -18);
      ctx.moveTo(10, -14);
      ctx.lineTo(10, -20);
      ctx.moveTo(20, -14);
      ctx.lineTo(20, -20);
      ctx.moveTo(10, -14);
      ctx.lineTo(20, -14);
      ctx.stroke();
      break;
    }
    default:
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
  }
  ctx.restore();
}

/** The side's colours for a unit: disc, rim, silhouette body and detail accent. */
export function sideColors(unit) {
  return unit.side === SIDE_PLAYER
    ? { disc: COLORS.playerDisc, rim: COLORS.playerRim, body: COLORS.playerBody, accent: '#f2c14e' }
    : { disc: COLORS.enemyDisc, rim: COLORS.enemyRim, body: COLORS.enemyBody, accent: '#ffd36b' };
}

/** A unit's disc and silhouette at (px, py), radius `r`. */
export function drawUnitBadge(ctx, unit, px, py, r, alpha = 1) {
  const c = sideColors(unit);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = c.disc;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = c.rim;
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.stroke();
  drawSilhouette(ctx, unit.shape, px, py + r * 0.02, (r / 23) * 0.95, c.body, c.accent);
  ctx.restore();
}

/** The HP bar under a unit, one notch per point (per two on big units), with `lose` points shown about to go. */
export function drawHpBar(ctx, unit, px, py, w, hp, lose = 0, time = 0) {
  const h = 7;
  const x0 = px - w / 2;
  ctx.fillStyle = 'rgba(8,14,16,0.85)';
  ctx.fillRect(x0 - 2, py - 2, w + 4, h + 4);
  const per = w / unit.maxHp;
  const keep = Math.max(0, hp - lose);
  ctx.fillStyle = unit.side === SIDE_PLAYER ? COLORS.hp : COLORS.hpEnemy;
  ctx.fillRect(x0, py, keep * per, h);
  if (lose > 0) {
    const blink = 0.55 + Math.sin(time * 9) * 0.35;
    ctx.fillStyle = `rgba(255,236,150,${blink})`;
    ctx.fillRect(x0 + keep * per, py, Math.min(lose, hp) * per, h);
  }
  const step = unit.maxHp > 16 ? 2 : 1;
  ctx.fillStyle = 'rgba(8,14,16,0.75)';
  for (let i = step; i < unit.maxHp; i += step) ctx.fillRect(Math.round(x0 + i * per), py, 1, h);
}

/**
 * A unit on the board at pixel centre (px, py). opts: {active, done, lose (preview damage), time, alpha, target}.
 */
export function drawUnitToken(ctx, unit, px, py, opts = {}) {
  const t = opts.time ?? 0;
  const r = unit.boss ? 25 : 22;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(px, py + r - 2, r * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (opts.active) {
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py - 2, r + 5 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (opts.target) {
    ctx.strokeStyle = opts.targetColor ?? COLORS.attack;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -t * 20;
    ctx.beginPath();
    ctx.arc(px, py - 2, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  drawUnitBadge(ctx, unit, px, py - 2, r, opts.done ? 0.62 : 1);
  if (opts.flash) {
    ctx.fillStyle = `rgba(255,255,255,${opts.flash})`;
    ctx.beginPath();
    ctx.arc(px, py - 2, r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawHpBar(ctx, unit, px, py + r - 1, 44, opts.hp ?? unit.hp, opts.lose ?? 0, t);
  if (unit.mark) {
    ctx.fillStyle = COLORS.skill;
    ctx.strokeStyle = '#1b0f2a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + r - 2, py - r - 4);
    ctx.lineTo(px + r + 5, py - r + 3);
    ctx.lineTo(px + r - 2, py - r + 10);
    ctx.lineTo(px + r - 9, py - r + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (opts.done) {
    ctx.fillStyle = 'rgba(10,18,20,0.85)';
    ctx.beginPath();
    ctx.arc(px - r + 3, py - r + 3, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.dim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - r - 0.5, py - r + 3);
    ctx.lineTo(px - r + 2.5, py - r + 6);
    ctx.lineTo(px - r + 7, py - r);
    ctx.stroke();
  }
  ctx.restore();
}
