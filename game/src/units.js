// Unit classes of both forces. The Lanternwake (the player) keep the lamps of a drowned coast lit; the
// Brineborn climb out of the tide to put them out. Every number the forecast shows comes from this table.

export const SIDE_PLAYER = 'lanternwake';
export const SIDE_ENEMY = 'brineborn';

export const CLASSES = {
  warden: {
    title: 'Warden', side: SIDE_PLAYER, shape: 'shield',
    hp: 16, atk: 5, def: 3, mov: 3, rmin: 1, rmax: 1, acc: 85, spd: 4, skill: 'shove',
    role: 'Front line. Shoves foes into deep water.',
  },
  harpooner: {
    title: 'Harpooner', side: SIDE_PLAYER, shape: 'harpoon',
    hp: 11, atk: 5, def: 1, mov: 4, rmin: 2, rmax: 4, acc: 80, spd: 6, skill: 'reel',
    role: 'Ranged 2–4. Drags foes across the board.',
  },
  tidecaller: {
    title: 'Tidecaller', side: SIDE_PLAYER, shape: 'hood', magic: true,
    hp: 9, atk: 4, def: 0, mov: 3, rmin: 1, rmax: 3, acc: 85, spd: 5, skill: 'brand',
    role: 'Tidecraft ignores cover. Marks foes for the kill.',
  },
  runner: {
    title: 'Runner', side: SIDE_PLAYER, shape: 'chevron',
    hp: 10, atk: 4, def: 1, mov: 5, rmin: 1, rmax: 1, acc: 90, spd: 8, skill: 'dash',
    role: 'Fast flanker. Strikes, then slips away.',
  },
  husk: {
    title: 'Husk', side: SIDE_ENEMY, shape: 'spines',
    hp: 9, atk: 4, def: 1, mov: 3, rmin: 1, rmax: 1, acc: 75, spd: 5, skill: null,
    role: 'Drowned brawler.',
  },
  spitter: {
    title: 'Spitter', side: SIDE_ENEMY, shape: 'bulb',
    hp: 7, atk: 4, def: 0, mov: 3, rmin: 2, rmax: 3, acc: 75, spd: 6, skill: null,
    role: 'Spits brine at range 2–3.',
  },
  shellback: {
    title: 'Shellback', side: SIDE_ENEMY, shape: 'shell', heavy: true,
    hp: 14, atk: 5, def: 3, mov: 2, rmin: 1, rmax: 1, acc: 75, spd: 2, skill: null,
    role: 'Anchored: cannot be pushed or pulled.',
  },
  reeve: {
    title: 'Reeve of the Deep', side: SIDE_ENEMY, shape: 'crown', heavy: true, boss: true,
    hp: 20, atk: 6, def: 2, mov: 3, rmin: 1, rmax: 1, acc: 80, spd: 4, skill: 'slam',
    role: 'Boss. Its slam hurls you toward the water.',
  },
};

/** A unit on the board: its class numbers copied in, so a battle can change them without touching the table. */
export function createUnit(id, classKey, x, y, name) {
  const c = CLASSES[classKey];
  if (!c) throw new Error(`unknown unit class ${classKey}`);
  return {
    id, classKey, name: name ?? c.title, title: c.title, side: c.side, shape: c.shape,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, mov: c.mov, rmin: c.rmin, rmax: c.rmax,
    acc: c.acc, spd: c.spd, skill: c.skill, magic: !!c.magic, heavy: !!c.heavy, boss: !!c.boss,
    x, y, alive: true, mark: null, actedRound: 0,
    stats: { dealt: 0, taken: 0, kills: 0, hits: 0, misses: 0, swept: 0 },
  };
}

/** Whether two units fight on opposite sides. */
export function isFoe(a, b) {
  return a.side !== b.side;
}
