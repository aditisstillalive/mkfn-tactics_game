// Mouse and keyboard: pointer positions are mapped from the window into the 1280×800 logical screen (through
// the letterbox the renderer uses), and keys are turned into game commands for the controller.
import { buttonAtPoint, tileAtPoint } from './layout.js';
import { clickTile, moveCursor, pointAt, pressAction } from './controller.js';

const KEY_ACTIONS = {
  1: 'attack', a: 'attack', 2: 'skill', s: 'skill', 3: 'wait', w: 'wait', z: 'undo', u: 'undo', t: 'threat',
  Escape: 'cancel', Tab: 'next', r: 'replay',
};
const KEY_MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** Wire `canvas` and the window to the controller `ui`; `view()` returns the current {scale, ox, oy, dpr}. */
export function attachInput(canvas, ui, view, onFirstGesture) {
  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    const v = view();
    return { lx: ((e.clientX - r.left) * v.dpr - v.ox) / v.scale, ly: ((e.clientY - r.top) * v.dpr - v.oy) / v.scale };
  };
  canvas.addEventListener('pointermove', (e) => {
    const { lx, ly } = toLogical(e);
    const tile = tileAtPoint(lx, ly);
    if (tile) pointAt(ui, tile);
    else ui.hover = null;
    canvas.style.cursor = tile || buttonAtPoint(lx, ly) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerdown', (e) => {
    onFirstGesture();
    const { lx, ly } = toLogical(e);
    if (e.button === 2) {
      pressAction(ui, 'cancel');
      return;
    }
    const bt = buttonAtPoint(lx, ly);
    if (bt) return pressAction(ui, bt.id);
    const tile = tileAtPoint(lx, ly);
    if (tile) {
      pointAt(ui, tile);
      clickTile(ui, tile.x, tile.y);
    } else if (ui.overlay) clickTile(ui, 0, 0);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    onFirstGesture();
    if (KEY_MOVES[e.key]) {
      e.preventDefault();
      const [dx, dy] = KEY_MOVES[e.key];
      moveCursor(ui, dx, dy);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const c = ui.hover ?? ui.cursor;
      clickTile(ui, c.x, c.y);
      return;
    }
    const action = KEY_ACTIONS[e.key] ?? KEY_ACTIONS[e.key.toLowerCase()];
    if (action) {
      e.preventDefault();
      if (action === 'replay' && ui.overlay !== 'won') return;
      pressAction(ui, action);
    }
  });
}
