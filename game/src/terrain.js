// Terrain rules: what each kind of tile costs to cross, how much cover it gives and what the tide does to it.
// Maps are written as rows of one-character codes (TILE_CODES); every rule below reads this table.

export const TERRAIN = {
  sand: { key: 'sand', name: 'Sand', cost: 1, evade: 0, defMod: 0, passable: true, sight: true, note: 'Open ground' },
  reeds: { key: 'reeds', name: 'Reeds', cost: 1, evade: 20, defMod: 0, passable: true, sight: true, note: 'Cover: −20% to be hit' },
  flats: { key: 'flats', name: 'Tideflat', cost: 1, evade: 0, defMod: 0, passable: true, sight: true, floodsTo: 'shallows', note: 'Floods to shallows when the tide rises' },
  shallows: { key: 'shallows', name: 'Shallows', cost: 2, evade: -10, defMod: -1, passable: true, sight: true, note: 'Move cost 2 · +10% to be hit · −1 DEF' },
  deep: { key: 'deep', name: 'Deep water', cost: Infinity, evade: 0, defMod: 0, passable: false, sight: true, deep: true, note: 'Impassable · pushed units are swept away' },
  rock: { key: 'rock', name: 'Rock', cost: Infinity, evade: 0, defMod: 0, passable: false, sight: false, note: 'Impassable · blocks line of sight' },
  cliff: { key: 'cliff', name: 'High ground', cost: 2, evade: 0, defMod: 0, passable: true, sight: true, high: true, note: 'Move cost 2 · +15% hit downhill · +1 range' },
  bridge: { key: 'bridge', name: 'Bridge', cost: 1, evade: 0, defMod: 0, passable: true, sight: true, note: 'Planks over deep water' },
  ruin: { key: 'ruin', name: 'Lantern ruin', cost: 1, evade: 10, defMod: 1, passable: true, sight: true, note: 'Cover: −10% to be hit · +1 DEF' },
};

/** The map-text code of each terrain. */
export const TILE_CODES = {
  '.': 'sand',
  '"': 'reeds',
  ',': 'flats',
  '~': 'shallows',
  W: 'deep',
  '#': 'rock',
  '^': 'cliff',
  '=': 'bridge',
  '+': 'ruin',
};

/** Rows of codes to rows of terrain keys; throws on a code it does not know, so a typo in a map fails loudly. */
export function parseTiles(rows) {
  return rows.map((row, y) =>
    [...row].map((code, x) => {
      const key = TILE_CODES[code];
      if (!key) throw new Error(`unknown tile code ${code} at ${x},${y}`);
      return key;
    }),
  );
}
