// Every sound is made on the spot with WebAudio, so there are no audio files.
(function () {
  let ctx = null, out = null, hiss = null;
  const last = {};
  const GAP = { bite: 90, die: 80, birth: 160 }; // ms between repeats, so big fights don't turn to mush

  function tone(type, from, to, time, vol, delay) {
    const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(out); o.start(t); o.stop(t + time + 0.05);
  }
  function noise(freq, time, vol) {
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(80, t + time);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + time);
  }
  const tune = (notes, step, type, vol) => notes.forEach((n, i) => tone(type, n, n, step * 1.6, vol, i * step));
  const play = {
    bite: () => noise(1800, 0.06, 0.12),
    die: () => { tone('triangle', 420, 90, 0.16, 0.14); noise(900, 0.1, 0.1); },
    birth: () => tone('sine', 620, 980, 0.1, 0.06),
    chomp: () => { noise(700, 0.25, 0.4); tone('square', 120, 50, 0.2, 0.15); },
    fall: () => { tone('sawtooth', 300, 60, 0.6, 0.2); noise(600, 0.5, 0.3); },
    war: () => tune([196, 196, 262], 0.16, 'sawtooth', 0.1),
    capture: () => tune([392, 523, 659], 0.1, 'triangle', 0.18),
    boss: () => { tone('sawtooth', 70, 42, 1.3, 0.35); noise(300, 1.2, 0.35); },
    bossdown: () => { noise(1200, 1, 0.5); tune([262, 330, 392, 523], 0.13, 'triangle', 0.2); },
    bolt: () => { noise(6000, 0.7, 0.6); tone('square', 90, 30, 0.4, 0.2); },
    food: () => tune([660, 880], 0.07, 'sine', 0.14),
    rock: () => noise(240, 0.25, 0.7),
    plague: () => tone('sawtooth', 180, 70, 0.5, 0.12),
    offer: () => tune([587, 494], 0.14, 'sine', 0.18),
    buy: () => tune([523, 784, 1047], 0.07, 'square', 0.06),
    extinct: () => tune([330, 262, 196], 0.2, 'triangle', 0.18),
    throw: () => tone('sine', 300, 900, 0.18, 0.15),
    no: () => tone('square', 160, 120, 0.12, 0.08),
    won: () => tune([523, 659, 784, 1047, 784, 1047], 0.15, 'triangle', 0.25),
    lost: () => tune([392, 370, 330, 262], 0.28, 'triangle', 0.25),
  };

  Evo.sound = {
    on: true,
    wake() { // browsers only allow sound after a click
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC(); out = ctx.createGain(); out.gain.value = 0.6; out.connect(ctx.destination);
        hiss = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
        const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
    },
    play(name) {
      if (!this.on || !ctx || !play[name]) return;
      const now = performance.now();
      if (now - (last[name] || -1e9) < (GAP[name] || 30)) return;
      last[name] = now; play[name]();
    },
  };
})();
