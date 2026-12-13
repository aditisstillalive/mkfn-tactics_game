// Boot and the frame loop for Tidebreak: fit the 1280×800 logical screen into the window (letterboxed, sharp
// on high-DPI screens), wire input, advance the controller's clock and effects, and draw. ?seed=N fixes the
// dice; ?map=N starts on another battle; ?shot=cover|combo|miss|victory stages a screenshot scene instead and
// sets window.__shotReady once it is painted.
import { createController, startMap, updateController } from './controller.js';
import { createFx, updateFx } from './fx.js';
import { createAudio } from './audio.js';
import { attachInput } from './input.js';
import { drawFrame } from './render.js';
import { stageShot } from './shots.js';
import { SCREEN_H, SCREEN_W } from './layout.js';
import { MAPS } from './maps.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 100000);
const mapParam = Number.parseInt(params.get('map') ?? '0', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const view = { scale: 1, ox: 0, oy: 0, dpr: 1 };

function resize() {
  view.dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * view.dpr);
  canvas.height = Math.round(window.innerHeight * view.dpr);
  view.scale = Math.min(canvas.width / SCREEN_W, canvas.height / SCREEN_H);
  view.ox = (canvas.width - SCREEN_W * view.scale) / 2;
  view.oy = (canvas.height - SCREEN_H * view.scale) / 2;
}

function paint(ui) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#060d10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  drawFrame(ctx, ui);
}

function runShot(name) {
  const ui = stageShot(name, Number.isInteger(seedParam) ? seedParam : 1);
  let frames = 0;
  const frame = () => {
    paint(ui);
    frames += 1;
    if (frames < 2) requestAnimationFrame(frame);
    else window.__shotReady = true;
  };
  requestAnimationFrame(frame);
}

function runGame() {
  const audio = createAudio();
  const ui = createController(createFx(), audio, (message) => {
    status.textContent = message;
  });
  startMap(ui, Number.isInteger(mapParam) && mapParam >= 0 && mapParam < MAPS.length ? mapParam : 0, seed);
  attachInput(canvas, ui, () => view, () => audio.unlock());
  window.__tidebreak = ui; // for play-testing from the console
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    updateController(ui, dt);
    updateFx(ui.fx, dt);
    paint(ui);
  };
  requestAnimationFrame(frame);
}

resize();
window.addEventListener('resize', resize);
if (shot) runShot(shot);
else runGame();
