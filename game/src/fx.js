// Feedback effects: floating damage and MISS labels that say why, hit flashes, particle bursts and splashes,
// projectiles, screen shake, round/tide banners, and the tweens that walk units along their paths.
import { COLORS, tileCenter } from './layout.js';

export function createFx() {
  return { texts: [], parts: [], shots: [], banners: [], flashes: new Map(), shake: 0 };
}

/** A label that pops up over (px, py), holds, then fades; `sub` is a smaller line under it (the reason for a miss). */
export function floatText(fx, px, py, text, color, { size = 26, sub = null, life = 1.5, age = 0 } = {}) {
  fx.texts.push({ px, py, text, color, size, sub, life, age });
}

/** The MISS label over a target, its reason underneath: what the game shows and the miss screenshot stages. */
export function missLabel(fx, px, py, reason, { life = 1.9, age = 0 } = {}) {
  floatText(fx, px, py - 32, 'MISS', COLORS.miss, { size: 32, sub: reason, life, age });
}

export function burst(fx, px, py, color, n = 14, speed = 120) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    fx.parts.push({ px, py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.5 + Math.random() * 0.4, age: 0, color, size: 2 + Math.random() * 3 });
  }
}

export function splash(fx, px, py) {
  burst(fx, px, py, '#d8f4ff', 22, 150);
  burst(fx, px, py, COLORS.tide, 12, 90);
}

/** A bolt from one pixel point to another over `dur` seconds: 'harpoon', 'brine' or 'tide'. */
export function projectile(fx, from, to, dur, kind) {
  fx.shots.push({ from, to, dur, age: 0, kind });
}

export function banner(fx, text, sub, color, life = 1.6) {
  fx.banners.push({ text, sub, color, life, age: 0 });
}

export function flash(fx, unitId, amount = 0.9) {
  fx.flashes.set(unitId, amount);
}

export function shake(fx, amount) {
  fx.shake = Math.max(fx.shake, amount);
}

export function updateFx(fx, dt) {
  for (const t of fx.texts) t.age += dt;
  fx.texts = fx.texts.filter((t) => t.age < t.life);
  for (const p of fx.parts) {
    p.age += dt;
    p.px += p.vx * dt;
    p.py += p.vy * dt;
    p.vy += 260 * dt;
  }
  fx.parts = fx.parts.filter((p) => p.age < p.life);
  for (const s of fx.shots) s.age += dt;
  fx.shots = fx.shots.filter((s) => s.age < s.dur);
  for (const bn of fx.banners) bn.age += dt;
  fx.banners = fx.banners.filter((bn) => bn.age < bn.life);
  for (const [id, v] of fx.flashes) {
    const nv = v - dt * 3;
    if (nv <= 0) fx.flashes.delete(id);
    else fx.flashes.set(id, nv);
  }
  fx.shake = Math.max(0, fx.shake - dt * 30);
}

function outlinedText(ctx, text, x, y, color, size, weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 6);
  ctx.strokeStyle = 'rgba(8,14,16,0.92)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Particles, projectiles and floating labels, drawn over the units. */
export function drawFx(ctx, fx) {
  for (const p of fx.parts) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.px - p.size / 2, p.py - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  for (const s of fx.shots) {
    const k = Math.min(1, s.age / s.dur);
    const x = s.from.px + (s.to.px - s.from.px) * k;
    const y = s.from.py + (s.to.py - s.from.py) * k - Math.sin(k * Math.PI) * (s.kind === 'brine' ? 30 : 8);
    if (s.kind === 'harpoon') {
      ctx.strokeStyle = 'rgba(240,230,200,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s.from.px, s.from.py);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = s.kind === 'tide' ? COLORS.tide : '#b8ff8a';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(x - 2, y - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const t of fx.texts) {
    const rise = Math.min(1, t.age / 0.25);
    const fade = t.age > t.life - 0.35 ? (t.life - t.age) / 0.35 : 1;
    const pop = t.age < 0.12 ? 0.7 + (t.age / 0.12) * 0.45 : t.age < 0.22 ? 1.15 - ((t.age - 0.12) / 0.1) * 0.15 : 1;
    ctx.globalAlpha = Math.max(0, fade);
    const y = t.py - 18 * rise;
    outlinedText(ctx, t.text, t.px, y, t.color, Math.round(t.size * pop));
    if (t.sub) {
      ctx.font = '700 15px system-ui, sans-serif';
      const w = ctx.measureText(t.sub).width + 14;
      const sy = y + t.size * 0.82;
      ctx.fillStyle = 'rgba(8,14,16,0.85)';
      ctx.beginPath();
      ctx.roundRect(t.px - w / 2, sy - 11, w, 22, 6);
      ctx.fill();
      outlinedText(ctx, t.sub, t.px, sy, COLORS.text, 15, 700);
    }
  }
  ctx.globalAlpha = 1;
}

/** Round and tide banners across the middle of the board. */
export function drawBanners(ctx, fx, cx, cy) {
  for (const bn of fx.banners) {
    const k = bn.age / bn.life;
    const a = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,16,20,0.78)';
    ctx.fillRect(cx - 300, cy - 38, 600, bn.sub ? 76 : 56);
    ctx.fillStyle = bn.color;
    ctx.fillRect(cx - 300, cy - 38, 600, 3);
    outlinedText(ctx, bn.text, cx, cy - 12, bn.color, 30);
    if (bn.sub) outlinedText(ctx, bn.sub, cx, cy + 20, COLORS.text, 15, 600);
  }
  ctx.globalAlpha = 1;
}

/** Where to draw a unit now: along its walk tween if it has one, nudged by an attack lunge, else its tile. */
export function unitDrawPosition(unit, now) {
  // dispPos holds a pushed unit on its old tile while the strike before the push plays out.
  let pos = unit.dispPos ? tileCenter(unit.dispPos.x, unit.dispPos.y) : tileCenter(unit.x, unit.y);
  const a = unit.anim;
  if (a && a.path.length > 1 && now < a.start + a.dur) {
    const k = Math.max(0, (now - a.start) / a.dur);
    const segs = a.path.length - 1;
    const f = k * segs;
    const i = Math.min(segs - 1, Math.floor(f));
    const local = f - i;
    const p0 = tileCenter(a.path[i].x, a.path[i].y);
    const p1 = tileCenter(a.path[i + 1].x, a.path[i + 1].y);
    pos = { px: p0.px + (p1.px - p0.px) * local, py: p0.py + (p1.py - p0.py) * local - Math.sin(local * Math.PI) * 4 };
  }
  const l = unit.lunge;
  if (l && now < l.start + l.dur && now >= l.start) {
    const k = Math.sin(((now - l.start) / l.dur) * Math.PI);
    pos = { px: pos.px + l.dx * k * 14, py: pos.py + l.dy * k * 14 };
  }
  return pos;
}
