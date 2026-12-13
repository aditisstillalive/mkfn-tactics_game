// Seeded randomness for Tidebreak: every hit roll comes from here, so one seed replays one battle.
// mulberry32: small, fast and good enough for dice.

/** A random source from a 32-bit seed: next() in [0, 1), roll100() an integer 0..99, int(n) 0..n-1. */
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    int: (n) => Math.floor(next() * n),
    roll100: () => Math.floor(next() * 100),
  };
}
