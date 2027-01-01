// All the drawing: the tank, creatures, population chart and brain view.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const { SPECIES, trait, Brain } = Evo;
  const DARK = '#06343c';

  function fit(canvas, w, h) { // match the canvas to its size on screen, then draw in w x h units
    const dpr = root.devicePixelRatio || 1, box = canvas.getBoundingClientRect();
    const pw = Math.round(box.width * dpr), ph = Math.round(box.height * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    const g = canvas.getContext('2d');
    w = w || box.width; h = h || box.height;
    g.setTransform(pw / w, 0, 0, ph / h, 0, 0);
    return { g, w, h };
  }

  // Each species has its own silhouette, so you can tell them apart without color.
  function body(g, species, r, t) {
    const col = SPECIES[species].color, wag = Math.sin(t) * 0.35;
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = Math.max(1.6, r * 0.2);
    const blob = (rx, ry, x) => { g.beginPath(); g.ellipse(x || 0, 0, rx, ry, 0, 0, 7); g.fill(); };
    const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };
    let eye = 0.22;
    if (species === 0) { // Seekers: antennae and huge eyes
      for (const s of [-1, 1]) { line(r * 0.6, s * r * 0.4, r * 1.4, s * r * 0.5, r * 1.7, s * r * (1 + wag * 0.4)); blob2(g, r * 1.7, s * r * (1 + wag * 0.4), r * 0.18); }
      blob(r, r * 0.8); eye = 0.36;
    } else if (species === 1) { // Boulders: plated shell
      blob(r * 1.1, r * 1.05); g.strokeStyle = 'rgba(6,52,60,.4)';
      for (const x of [-0.6, -0.15, 0.3]) line(x * r, -r * 0.8, (x - 0.3) * r, 0, x * r, r * 0.8);
    } else if (species === 2) { // Elders: long trailing whiskers
      for (const s of [-1, 0, 1]) line(-r * 0.6, s * r * 0.4, -r * 1.5, s * r * 0.7 + wag * r, -r * 2.3, s * r * 0.5 - wag * r);
      blob(r, r * 0.85);
    } else if (species === 3) { // Darters: slim with a tail fin
      g.save(); g.translate(-r, 0); g.rotate(wag); g.beginPath(); g.moveTo(r * 0.3, 0); g.lineTo(-r, -r * 0.75); g.lineTo(-r * 0.6, 0); g.lineTo(-r, r * 0.75); g.fill(); g.restore();
      blob(r * 1.35, r * 0.6); eye = 0.18;
    } else { // Fangs: spiky back and open jaws
      g.beginPath();
      for (let i = 0; i < 14; i++) { const a = 0.7 + (i / 13) * (6.283 - 1.4), q = i % 2 ? r * 0.9 : r * 1.35; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      g.lineTo(r * 1.35, -r * 0.3); g.lineTo(r * 0.45, 0); g.lineTo(r * 1.35, r * 0.3); g.fill();
    }
    const ex = species === 3 ? r * 0.7 : species === 4 ? r * 0.2 : r * 0.45, ey = species === 3 ? 0.25 : 0.42;
    for (const s of [-1, 1]) { blob2(g, ex, s * r * ey, r * eye, '#fff'); blob2(g, ex + r * eye * 0.3, s * r * ey, r * eye * 0.6, DARK); }
  }
  function blob2(g, x, y, r, col) { if (col) g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

  Evo.drawIcon = function (canvas, species) {
    const { g, w, h } = fit(canvas); g.clearRect(0, 0, w, h); g.translate(w / 2, h / 2); body(g, species, w * 0.26, 0);
  };

  Evo.drawWorld = function (canvas, world, picked) {
    const { width: W, height: H } = world.cfg, { g } = fit(canvas, W, H), ice = world.tick < world.iceUntil;
    const sea = g.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, ice ? '#8fc4d6' : '#17919a'); sea.addColorStop(1, ice ? '#3f8299' : '#0a5d6b');
    g.fillStyle = sea; g.fillRect(0, 0, W, H);
    for (const p of world.patches) for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { // fertile patches
      const x = p.x + ox, y = p.y + oy;
      if (x < -200 || x > W + 200 || y < -200 || y > H + 200) continue;
      const c = g.createRadialGradient(x, y, 10, x, y, 180);
      c.addColorStop(0, 'rgba(160,240,190,.26)'); c.addColorStop(1, 'rgba(160,240,190,0)');
      g.fillStyle = c; g.fillRect(x - 180, y - 180, 360, 360);
    }
    g.fillStyle = '#c9ffd9';
    for (const f of world.food) { g.beginPath(); g.arc(f.x, f.y, 2.6, 0, 7); g.fill(); }

    if (picked && !picked.dead) {
      g.fillStyle = 'rgba(255,255,255,.1)'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(picked.x, picked.y, trait.vision(picked.stats), 0, 7); g.fill(); g.stroke();
    }
    for (const c of world.creatures) {
      const r = trait.radius(c.stats) * Math.min(1, 0.55 + c.age / 450);
      g.save(); g.translate(c.x, c.y);
      g.fillStyle = 'rgba(3,38,46,.28)'; g.beginPath(); g.ellipse(2, 5, r, r * 0.8, 0, 0, 7); g.fill();
      g.rotate(c.angle); g.globalAlpha = 0.55 + 0.45 * Math.min(1, c.energy / 60);
      body(g, c.species, r, world.tick * 0.25 + c.id);
      if (c.hurt) { g.globalAlpha = c.hurt / 20; g.fillStyle = '#ff2d1a'; g.beginPath(); g.arc(0, 0, r * 1.1, 0, 7); g.fill(); }
      g.restore();
      const hp = c.hp / trait.maxHp(c.stats);
      if (hp < 0.95) { g.fillStyle = DARK; g.fillRect(c.x - 9, c.y - r - 9, 18, 3.5); g.fillStyle = hp < 0.4 ? '#ff7a66' : '#fff'; g.fillRect(c.x - 9, c.y - r - 9, 18 * Math.max(0, hp), 3.5); }
    }
    g.lineWidth = 2.5; g.lineCap = 'round';
    for (const e of world.effects) { // bites and kills
      const p = e.age / 24, R = (e.kill ? 30 : 13) * (0.4 + p);
      g.strokeStyle = e.kill ? '#fff' : '#ffb3a6'; g.globalAlpha = 1 - p; g.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * 0.785; g.moveTo(e.x + Math.cos(a) * R * 0.6, e.y + Math.sin(a) * R * 0.6); g.lineTo(e.x + Math.cos(a) * R, e.y + Math.sin(a) * R); }
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  // history: [{ tick, n: [5 counts], war }]
  Evo.drawChart = function (canvas, history) {
    const { g, w, h } = fit(canvas); g.clearRect(0, 0, w, h);
    if (history.length < 2) return;
    const L = 30, B = 22, R = 70, t0 = history[0].tick, t1 = history[history.length - 1].tick;
    const top = Math.max(20, Math.ceil(Math.max(...history.map((p) => Math.max(...p.n))) / 20) * 20);
    const X = (t) => L + ((t - t0) / (t1 - t0)) * (w - L - R), Y = (n) => h - B - (n / top) * (h - B - 8);
    g.font = '13px Nunito, sans-serif'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,122,102,.2)';
    for (let i = 1; i < history.length; i++) if (history[i].war) { const x = X(history[i - 1].tick); g.fillRect(x, 8, X(history[i].tick) - x + 0.5, h - B - 8); }
    g.strokeStyle = '#1d6a73'; g.lineWidth = 1; g.fillStyle = '#a9d3d1';
    for (const n of [0, top / 2, top]) { g.beginPath(); g.moveTo(L, Y(n)); g.lineTo(w - R, Y(n)); g.stroke(); g.textAlign = 'right'; g.fillText(n, L - 6, Y(n)); }
    g.textAlign = 'left'; g.fillText('Shaded: at war', L, h - 7);
    const ends = SPECIES.map((s, i) => {
      g.strokeStyle = s.color; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
      for (const p of history) g.lineTo(X(p.tick), Y(p.n[i]));
      g.stroke();
      return { i, y: Y(history[history.length - 1].n[i]) };
    }).sort((a, b) => a.y - b.y);
    // Keep the name labels from overlapping: push down, then push back up off the floor.
    for (let k = 1; k < 5; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 16);
    ends[4].y = Math.min(ends[4].y, h - B);
    for (let k = 3; k >= 0; k--) ends[k].y = Math.min(ends[k].y, ends[k + 1].y - 16);
    for (const e of ends) { g.fillStyle = SPECIES[e.i].color; g.fillText(SPECIES[e.i].name, w - R + 8, e.y); }
  };

  Evo.drawBrain = function (canvas, brain) {
    const { g, w, h } = fit(canvas); g.clearRect(0, 0, w, h); g.font = '13px Nunito, sans-serif'; g.textBaseline = 'middle';
    const col = [130, (130 + w - 60) / 2, w - 60];
    const at = (n, i) => 10 + (i * (h - 20)) / (n - 1), outY = (k) => h * (0.33 + 0.34 * k);
    const link = (x1, y1, x2, y2, v) => {
      if (Math.abs(v) < 0.12) return;
      g.strokeStyle = v > 0 ? '#ffd23f' : '#ff7a66'; g.globalAlpha = Math.min(0.9, Math.abs(v) * 0.6); g.lineWidth = Math.min(3, Math.abs(v) * 1.6);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    };
    for (let j = 0; j < Brain.H; j++) {
      for (let i = 0; i < Brain.I; i++) link(col[0], at(Brain.I, i), col[1], at(Brain.H, j), brain.w1[j * Brain.I + i] * brain.x[i]);
      for (let k = 0; k < Brain.O; k++) link(col[1], at(Brain.H, j), col[2], outY(k), brain.w2[k * Brain.H + j] * brain.h[j]);
    }
    g.globalAlpha = 1;
    const dot = (x, y, v) => { g.fillStyle = DARK; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = v >= 0 ? '#ffd23f' : '#ff7a66'; g.beginPath(); g.arc(x, y, 1.5 + 4 * Math.min(1, Math.abs(v)), 0, 7); g.fill(); };
    Brain.INPUTS.forEach((t, i) => { dot(col[0], at(Brain.I, i), brain.x[i]); g.fillStyle = '#effaf7'; g.textAlign = 'right'; g.fillText(t, col[0] - 11, at(Brain.I, i)); });
    for (let j = 0; j < Brain.H; j++) dot(col[1], at(Brain.H, j), brain.h[j]);
    Brain.OUTPUTS.forEach((t, k) => { dot(col[2], outY(k), brain.out[k]); g.fillStyle = '#effaf7'; g.textAlign = 'left'; g.fillText(t, col[2] + 11, outY(k)); });
  };
})(window);
