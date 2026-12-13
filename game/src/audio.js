// Sound effects synthesised with Web Audio at play time (no sound files): blips, thuds, whooshes, splashes
// and short fanfares. Silent until the first click or key press, as browsers require.

const SOUNDS = {
  click: [{ f: 660, d: 0.05, type: 'square', v: 0.05 }],
  select: [{ f: 520, d: 0.06, type: 'triangle', v: 0.12 }, { f: 780, d: 0.08, type: 'triangle', v: 0.1, at: 0.05 }],
  move: [{ f: 300, d: 0.05, type: 'triangle', v: 0.08 }, { f: 340, d: 0.05, type: 'triangle', v: 0.06, at: 0.09 }],
  shoot: [{ f: 900, to: 300, d: 0.18, type: 'sawtooth', v: 0.05 }],
  hit: [{ f: 160, to: 60, d: 0.16, type: 'square', v: 0.14 }, { noise: true, d: 0.08, v: 0.12 }],
  kill: [{ f: 220, to: 40, d: 0.35, type: 'square', v: 0.16 }, { noise: true, d: 0.2, v: 0.14 }],
  miss: [{ noise: true, d: 0.22, v: 0.08, hp: 1800 }, { f: 500, to: 700, d: 0.12, type: 'sine', v: 0.05 }],
  push: [{ f: 120, to: 90, d: 0.14, type: 'triangle', v: 0.14 }],
  splash: [{ noise: true, d: 0.45, v: 0.2, hp: 500 }, { f: 260, to: 80, d: 0.4, type: 'sine', v: 0.1 }],
  mark: [{ f: 440, d: 0.1, type: 'sine', v: 0.1 }, { f: 660, d: 0.14, type: 'sine', v: 0.09, at: 0.08 }],
  tide: [{ noise: true, d: 1.0, v: 0.12, hp: 300 }, { f: 110, to: 160, d: 0.9, type: 'sine', v: 0.1 }],
  start: [{ f: 392, d: 0.12, type: 'triangle', v: 0.1 }, { f: 523, d: 0.16, type: 'triangle', v: 0.1, at: 0.1 }],
  win: [392, 494, 587, 784].map((f, i) => ({ f, d: 0.22, type: 'triangle', v: 0.12, at: i * 0.13 })),
  lose: [330, 262, 196].map((f, i) => ({ f, d: 0.3, type: 'triangle', v: 0.12, at: i * 0.2 })),
};

export function createAudio() {
  let ctx = null;
  let noiseBuffer = null;
  function unlock() {
    if (ctx) return;
    try {
      ctx = new AudioContext();
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
    }
  }
  function voice(s) {
    const t0 = ctx.currentTime + (s.at ?? 0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(s.v, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + s.d);
    gain.connect(ctx.destination);
    if (s.noise) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = s.hp ?? 800;
      src.connect(filter);
      filter.connect(gain);
      src.start(t0);
      src.stop(t0 + s.d);
    } else {
      const osc = ctx.createOscillator();
      osc.type = s.type;
      osc.frequency.setValueAtTime(s.f, t0);
      if (s.to) osc.frequency.exponentialRampToValueAtTime(s.to, t0 + s.d);
      osc.connect(gain);
      osc.start(t0);
      osc.stop(t0 + s.d);
    }
  }
  return {
    unlock,
    play(name) {
      if (!ctx || !SOUNDS[name]) return;
      for (const s of SOUNDS[name]) voice(s);
    },
  };
}

/** A silent stand-in for the screenshot scenes. */
export const silentAudio = { unlock() {}, play() {} };
