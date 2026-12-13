// Screen geometry and palette: the 1280×800 logical canvas, where the board, the panels and the buttons sit,
// and the colours every renderer shares. Input hit-tests against the same rectangles the HUD draws.

export const SCREEN_W = 1280;
export const SCREEN_H = 800;
export const TILE = 56;
export const BOARD_X = 20;
export const BOARD_Y = 80;
export const BOARD_COLS = 14;
export const BOARD_ROWS = 10;
export const PANEL = { x: 820, y: 80, w: 444, h: 712 };
export const BOTTOM = { x: 20, y: 652, w: 784, h: 140 };

/** Action buttons under the board: key, label and rectangle. */
export const BUTTONS = [
  { id: 'attack', key: '1', label: 'ATTACK', x: 20, y: 656, w: 132, h: 40 },
  { id: 'skill', key: '2', label: 'SKILL', x: 158, y: 656, w: 222, h: 40 },
  { id: 'wait', key: '3', label: 'WAIT', x: 386, y: 656, w: 112, h: 40 },
  { id: 'undo', key: 'Z', label: 'UNDO', x: 504, y: 656, w: 112, h: 40 },
  { id: 'threat', key: 'T', label: 'THREAT', x: 622, y: 656, w: 182, h: 40 },
];

export const COLORS = {
  bg: '#0b171c',
  bgDeep: '#08120f',
  panel: '#12232a',
  panelEdge: '#2b4852',
  panelHead: '#183039',
  text: '#ece4cf',
  dim: '#93a9aa',
  faint: '#5f7a7d',
  gold: '#f2c14e',
  goldDeep: '#b8862a',
  playerDisc: '#1f4668',
  playerRim: '#f2c14e',
  playerBody: '#f6ecd4',
  enemyDisc: '#b5423a',
  enemyRim: '#ff8a6e',
  enemyBody: '#2a0f1d',
  move: '#64bdff',
  attack: '#ff6250',
  skill: '#c48dff',
  hp: '#6ad17a',
  hpEnemy: '#ff7a5c',
  hpLost: '#ffe08a',
  miss: '#9fd4ff',
  kill: '#ff4d3a',
  tide: '#5fd3d0',
};

export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

/** The board tile under a logical screen point, or null off the board. */
export function tileAtPoint(lx, ly) {
  const x = Math.floor((lx - BOARD_X) / TILE);
  const y = Math.floor((ly - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= BOARD_COLS || y >= BOARD_ROWS) return null;
  return { x, y };
}

/** The action button under a logical screen point, or null. */
export function buttonAtPoint(lx, ly) {
  return BUTTONS.find((b) => lx >= b.x && lx < b.x + b.w && ly >= b.y && ly < b.y + b.h) ?? null;
}

/** Column letter and row number of a tile, as the board edges label it (A1 top left). */
export function tileName(x, y) {
  return `${String.fromCharCode(65 + x)}${y + 1}`;
}
