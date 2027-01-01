// A tiny neural network that is also an online actor-critic RL agent.
//   actor:  11 inputs -> 8 hidden (tanh) -> 2 outputs (turn, throttle)
//   critic: a linear guess at future reward from the inputs and hidden layer
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const I = 11, H = 8, O = 2;
  const SIGMA = 0.3;    // how much a learner experiments
  const GAMMA = 0.95;   // how much it cares about later reward
  const LAMBDA = 0.8;   // how far back credit for a reward reaches
  const CRITIC_LR = 0.01;
  const MAX_W = 5;
  const clamp = (v, m) => (v > m ? m : v < -m ? -m : v);

  class Brain {
    constructor(w1, w2, lr) {
      this.w1 = w1; this.w2 = w2; this.lr = lr;
      this.born1 = w1.slice(); this.born2 = w2.slice(); // brain at birth, before any learning
      this.v = new Float32Array(I + H);
      this.e1 = new Float32Array(I * H); this.e2 = new Float32Array(H * O); this.ev = new Float32Array(I + H);
      this.x = new Float32Array(I); this.h = new Float32Array(H); this.out = new Float32Array(O);
      this.value = 0; this.started = false;
    }

    static random(rng) {
      const w1 = new Float32Array(I * H).map(() => rng.gauss() * 0.7);
      const w2 = new Float32Array(H * O).map(() => rng.gauss() * 0.7);
      return new Brain(w1, w2, 0.002 * Math.exp(rng.gauss() * 0.4));
    }

    static from(data) { return new Brain(Float32Array.from(data.w1), Float32Array.from(data.w2), data.lr); }

    child(rng, mutation, useLearned) {
      const copy = (src) => src.map((w) => (rng() < 0.15 ? clamp(w + rng.gauss() * 0.35 * mutation, MAX_W) : w));
      const lr = Math.min(0.02, Math.max(0.0001, this.lr * Math.exp(rng.gauss() * 0.15 * mutation)));
      return new Brain(copy(useLearned ? this.w1 : this.born1), copy(useLearned ? this.w2 : this.born2), lr);
    }

    // Look at the world, pick an action. With learning on, first learn from the reward since last time.
    think(input, reward, learning, rng) {
      const { w1, w2, h, out, v, x } = this;
      const nh = new Float32Array(H);
      for (let j = 0; j < H; j++) {
        let s = 0;
        for (let i = 0; i < I; i++) s += w1[j * I + i] * input[i];
        nh[j] = Math.tanh(s);
      }

      if (learning) {
        let nv = 0;
        for (let i = 0; i < I; i++) nv += v[i] * input[i];
        for (let j = 0; j < H; j++) nv += v[I + j] * nh[j];
        if (this.started) this.learn(reward, nv);
        this.value = nv;
      }

      x.set(input); h.set(nh);
      for (let k = 0; k < O; k++) {
        let z = 0;
        for (let j = 0; j < H; j++) z += w2[k * H + j] * h[j];
        const mean = Math.tanh(z);
        if (!learning) { out[k] = mean; continue; }
        const noise = rng.gauss();
        out[k] = clamp(mean + SIGMA * noise, 1);
        // Gradient of log-probability, added to the traces: "what I just did, and how to do more of it"
        const g = (noise / SIGMA) * (1 - mean * mean);
        for (let j = 0; j < H; j++) {
          const at = k * H + j;
          this.e2[at] = this.e2[at] * GAMMA * LAMBDA + g * h[j];
          const back = g * w2[at] * (1 - h[j] * h[j]);
          const keep = k === 0 ? GAMMA * LAMBDA : 1;
          for (let i = 0; i < I; i++) this.e1[j * I + i] = this.e1[j * I + i] * keep + back * x[i];
        }
      }
      if (learning) {
        for (let i = 0; i < I; i++) this.ev[i] = this.ev[i] * GAMMA * LAMBDA + x[i];
        for (let j = 0; j < H; j++) this.ev[I + j] = this.ev[I + j] * GAMMA * LAMBDA + h[j];
      }
      this.started = learning;
      if (!learning) { this.e1.fill(0); this.e2.fill(0); this.ev.fill(0); }
      return out;
    }

    // Surprise = what happened minus what I expected. Good surprise reinforces recent actions.
    learn(reward, nextValue) {
      const surprise = clamp(reward + GAMMA * nextValue - this.value, 1.5);
      const a = this.lr * surprise, c = CRITIC_LR * surprise;
      for (let i = 0; i < this.w1.length; i++) this.w1[i] = clamp(this.w1[i] + a * this.e1[i], MAX_W);
      for (let i = 0; i < this.w2.length; i++) this.w2[i] = clamp(this.w2[i] + a * this.e2[i], MAX_W);
      for (let i = 0; i < this.v.length; i++) this.v[i] = clamp(this.v[i] + c * this.ev[i], MAX_W);
    }
  }

  Brain.I = I; Brain.H = H; Brain.O = O;
  Brain.INPUTS = ['Food closeness', 'Food left/right', 'Food ahead', 'Enemy closeness', 'Enemy left/right', 'Enemy ahead', 'Outranks enemy', 'Energy', 'Health', 'Toxic water', 'Always on'];
  Brain.OUTPUTS = ['Turn', 'Speed'];
  Evo.Brain = Brain;
})(typeof window === 'undefined' ? globalThis : window);
