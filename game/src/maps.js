// The three battles of the Tidebreak campaign, as data: terrain rows (codes in terrain.js), the round the tide
// rises, a par in rounds, and where each unit of both forces starts. Every map ends when one force is gone.

const WARBAND = [
  { cls: 'warden', name: 'Oda' },
  { cls: 'harpooner', name: 'Kest' },
  { cls: 'tidecaller', name: 'Imre' },
  { cls: 'runner', name: 'Sef' },
];

export const MAPS = [
  {
    id: 'ford',
    name: 'Saltmarsh Ford',
    brief: 'The Brineborn hold the ford. Cross by the bridge or wade the shallows, and rout all six.',
    tide: { round: 4 },
    par: 8,
    rows: [
      '^^..",WW,.."".',
      '^^...,WW,.#...',
      '..."..==..."..',
      '.#..",WW,"....',
      '.#..,,WW,,.#..',
      '...""~WW~""...',
      '..."".~~.""^^.',
      '.#...,~~,..^^.',
      '....",WW,"..#.',
      '..^^.,WW,..."#',
    ],
    players: [[3, 5], [2, 2], [2, 6], [3, 7]],
    enemies: [
      { cls: 'husk', x: 9, y: 2 },
      { cls: 'husk', x: 9, y: 6 },
      { cls: 'spitter', x: 11, y: 1 },
      { cls: 'spitter', x: 12, y: 6 },
      { cls: 'shellback', x: 10, y: 4 },
      { cls: 'husk', x: 11, y: 8 },
    ],
  },
  {
    id: 'steps',
    name: 'Lantern Steps',
    brief: 'Spitters hold the terraces above the sea cliff. Climb the stairs, mind the edge, rout all seven.',
    tide: { round: 3 },
    par: 9,
    rows: [
      '..""...^^^^.WW',
      '.#.."..^^+^.WW',
      '....#..^^^^"~W',
      '^^^.^^^^..^^~W',
      '^+^.^^#^..^^.W',
      '...."..."..".W',
      '.,,,.~~...,,~W',
      ',,~~,WW,,.#.~W',
      ',~WWWWW~,,...W',
      '~WWWWWWW~,,..W',
    ],
    players: [[11, 7], [12, 8], [11, 9], [9, 6]],
    enemies: [
      { cls: 'spitter', x: 8, y: 1 },
      { cls: 'spitter', x: 2, y: 4 },
      { cls: 'spitter', x: 10, y: 0 },
      { cls: 'husk', x: 5, y: 2 },
      { cls: 'husk', x: 9, y: 3 },
      { cls: 'husk', x: 6, y: 5 },
      { cls: 'shellback', x: 3, y: 3 },
    ],
  },
  {
    id: 'causeway',
    name: 'Drowned Causeway',
    brief: 'The Reeve of the Deep waits across the causeway. Its slam hurls you toward the water. Rout all seven.',
    tide: { round: 4 },
    par: 10,
    rows: [
      'WW..".WWW..^^W',
      'W..#..===..+^W',
      '.."...WWW.#..W',
      '...",WWWWW,.".',
      '.+..=======...',
      '...,WWWWWW,"..',
      '.#",~WWWW~,.#.',
      '...,~~WW~~,...',
      'W...,~~~~,.".W',
      'WW..",,,,...WW',
    ],
    players: [[2, 4], [1, 2], [1, 5], [2, 7]],
    enemies: [
      { cls: 'reeve', x: 12, y: 4 },
      { cls: 'shellback', x: 11, y: 5 },
      { cls: 'husk', x: 11, y: 3 },
      { cls: 'husk', x: 11, y: 7 },
      { cls: 'husk', x: 9, y: 2 },
      { cls: 'spitter', x: 12, y: 0 },
      { cls: 'spitter', x: 12, y: 8 },
    ],
  },
];

/** The player's warband for a map: four named Lanternwake at the map's start tiles. */
export function warbandFor(map) {
  return map.players.map(([x, y], i) => ({ ...WARBAND[i], x, y }));
}
