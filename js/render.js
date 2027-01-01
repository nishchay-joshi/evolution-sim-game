// All the drawing: the tank, creatures, population chart and brain view.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const { SPECIES, trait, Brain } = Evo;
  const DARK = '#06343c';

  const hidden = (canvas) => !canvas.offsetWidth;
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
    if (hidden(canvas)) return;
    const { g, w, h } = fit(canvas); g.clearRect(0, 0, w, h); g.translate(w / 2, h / 2); body(g, species, w * 0.26, 0);
  };

  // ---- terrain: painted once per world, then reused every frame ----
  const ZONE_LOOK = { desert: ['#dcbc7c', '#c9a55f'], jungle: ['#23935f', '#187a4c'], toxic: ['#a3b92a', '#7f9416'] };
  function paintTerrain(world) {
    const { width: W, height: H } = world.cfg, c = document.createElement('canvas'), k = 1.6;
    c.width = W * k; c.height = H * k;
    const g = c.getContext('2d'); g.scale(k, k);
    const sea = g.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#17919a'); sea.addColorStop(1, '#0a5d6b');
    g.fillStyle = sea; g.fillRect(0, 0, W, H);
    for (const z of world.zones) for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
      const x = z.x + ox, y = z.y + oy, [col, dark] = ZONE_LOOK[z.type];
      if (x < -z.r * 1.2 || x > W + z.r * 1.2 || y < -z.r * 1.2 || y > H + z.r * 1.2) continue;
      const edge = (q) => { g.beginPath(); for (let a = 0; a < 6.283; a += 0.08) { const r = z.r * q * (1 + 0.05 * Math.sin(3 * a + z.x) + 0.03 * Math.sin(7 * a + z.y)); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
      g.save();
      g.globalAlpha = 0.25; g.fillStyle = col; edge(1.1); g.fill();
      g.globalAlpha = 0.85; edge(1); g.fill(); g.clip(); g.globalAlpha = 1;
      const rnd = Evo.makeRng(Math.floor(z.x * 13 + z.y)); g.strokeStyle = dark; g.fillStyle = dark; g.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const a = rnd() * 6.283, d = Math.sqrt(rnd()) * z.r * 0.92, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (z.type === 'desert') { g.lineWidth = 2.5; g.beginPath(); g.arc(px, py + 16, 18, 4.1, 5.3); g.stroke(); }
        else if (z.type === 'jungle') for (const s of [-1, 0, 1]) { g.lineWidth = 3; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + s * 4, py - 9, px + s * 9, py - 15 + Math.abs(s) * 3); g.stroke(); }
        else { g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, 2 + rnd() * 6, 0, 7); if (i % 3) g.stroke(); else g.fill(); }
      }
      g.restore();
      g.font = "700 15px 'Baloo 2', Nunito, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(6,52,60,.75)'; g.fillText(Evo.ZONES[z.type].name, x, y);
    }
    return c;
  }

  function drawNest(g, world, n) {
    const col = n.owner >= 0 ? SPECIES[n.owner].color : '#7fa9ab', R = Evo.World.NEST_RADIUS;
    g.globalAlpha = 0.16; g.fillStyle = col; g.beginPath(); g.arc(n.x, n.y, R, 0, 7); g.fill();
    g.globalAlpha = 0.8; g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([7, 7]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = '#6b4a33'; g.beginPath(); g.ellipse(n.x, n.y + 3, 24, 17, 0, 0, 7); g.fill();
    g.fillStyle = '#8d6546'; g.beginPath(); g.ellipse(n.x, n.y, 24, 16, 0, 0, 7); g.fill();
    g.fillStyle = '#4a3122'; g.beginPath(); g.ellipse(n.x, n.y, 16, 10, 0, 0, 7); g.fill();
    for (const [x, y] of [[-7, 1], [7, 1], [0, -3]]) { g.fillStyle = col; g.beginPath(); g.ellipse(n.x + x, n.y + y, 5, 6.5, 0, 0, 7); g.fill(); }
    if (n.progress > 0 && n.by >= 0) { g.strokeStyle = SPECIES[n.by].color; g.lineWidth = 6; g.beginPath(); g.arc(n.x, n.y, 34, -1.57, -1.57 + (6.283 * Math.min(100, n.progress)) / 100); g.stroke(); }
  }

  function drawBoss(g, world) {
    const b = world.boss, t = world.tick, W = world.cfg.width, H = world.cfg.height;
    for (let i = b.trail.length - 1; i > 0; i -= 7) {
      const p = b.trail[i], q = 1 - i / 118, r = 8 + 22 * q;
      g.fillStyle = '#3c1f4f'; g.beginPath(); g.arc(p.x, p.y + 4, r, 0, 7); g.fill();
      g.fillStyle = b.hurt ? '#c05c8a' : i % 14 < 7 ? '#6a3a86' : '#7d489c'; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
    }
    g.save(); g.translate(b.x, b.y); g.rotate(b.angle);
    const jaw = 0.25 + 0.25 * Math.abs(Math.sin(t * 0.12));
    g.fillStyle = b.hurt ? '#c05c8a' : '#7d489c'; g.beginPath(); g.moveTo(8, 0); g.arc(0, 0, 36, jaw, 6.283 - jaw); g.closePath(); g.fill();
    g.fillStyle = '#fff';
    for (const s of [-1, 1]) for (const d of [16, 24, 32]) { const a = jaw * s, x = Math.cos(a) * d, y = Math.sin(a) * d; g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.lineTo(x, y - s * 8); g.fill(); }
    for (const s of [-1, 1]) { blob2(g, 2, s * 19, 8, '#ffe36b'); blob2(g, 4, s * 19, 3.5, DARK); }
    g.restore();
    const x = Math.min(W - 60, Math.max(60, b.x)), y = Math.max(24, b.y - 54);
    g.fillStyle = DARK; g.fillRect(x - 52, y, 104, 9); g.fillStyle = '#ff7a66'; g.fillRect(x - 50, y + 2, 100 * Math.max(0, b.hp / b.max), 5);
  }

  // view: { cam: {x, y, z}, shake, picked, player, cursor, range, mark }
  Evo.drawWorld = function (canvas, world, view) {
    const { width: W, height: H } = world.cfg, { g } = fit(canvas, W, H), { cam, picked } = view;
    if (!world.painted) world.painted = paintTerrain(world);
    const sh = view.shake || 0;
    g.fillStyle = '#0a5d6b'; g.fillRect(0, 0, W, H);
    g.translate(W / 2 + (Math.random() - 0.5) * sh, H / 2 + (Math.random() - 0.5) * sh); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
    g.drawImage(world.painted, 0, 0, W, H);
    for (const p of world.patches) { // fertile patches
      const c = g.createRadialGradient(p.x, p.y, 10, p.x, p.y, 180);
      c.addColorStop(0, 'rgba(160,240,190,.2)'); c.addColorStop(1, 'rgba(160,240,190,0)');
      g.fillStyle = c; g.fillRect(p.x - 180, p.y - 180, 360, 360);
    }
    if (world.tick < world.iceUntil) { g.fillStyle = 'rgba(205,238,250,.45)'; g.fillRect(0, 0, W, H); }
    for (const n of world.nests) drawNest(g, world, n);
    for (const f of world.food) { g.fillStyle = f.rich ? '#fff27a' : '#c9ffd9'; g.beginPath(); g.arc(f.x, f.y, f.rich ? 3.6 : 2.6, 0, 7); g.fill(); }
    for (const k of world.rocks) {
      g.fillStyle = '#2c4a50'; g.beginPath(); g.arc(k.x + 2, k.y + 5, k.r, 0, 7); g.fill();
      g.fillStyle = '#7b959a'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i * 0.698, r = k.r * (0.92 + 0.12 * Math.sin(i * 5 + k.x)); g.lineTo(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r); } g.fill();
      g.fillStyle = '#a3b8bb'; g.beginPath(); g.ellipse(k.x - 5, k.y - 7, k.r * 0.5, k.r * 0.32, -0.4, 0, 7); g.fill();
    }

    if (picked && !picked.dead) {
      g.fillStyle = 'rgba(255,255,255,.1)'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(picked.x, picked.y, trait.vision(picked.stats), 0, 7); g.fill(); g.stroke();
    }
    for (const c of world.creatures) {
      const r = world.radius(c) * Math.min(1, 0.55 + c.age / 450) * (c.held ? 1.4 : 1);
      const hp = c.hp / world.maxHp(c);
      if (c.species === view.player) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(c.x, c.y, r + 5, 0, 7); g.stroke(); }
      g.save(); g.translate(c.x, c.y);
      g.fillStyle = 'rgba(3,38,46,.28)'; g.beginPath(); g.ellipse(2, c.held ? 16 : 5, r, r * 0.8, 0, 0, 7); g.fill();
      g.rotate(c.angle); g.globalAlpha = 0.55 + 0.45 * Math.min(1, c.energy / 60);
      body(g, c.species, r, world.tick * 0.25 + c.id);
      if (c.hurt) { g.globalAlpha = Math.min(0.6, c.hurt / 20); g.fillStyle = '#ff2d1a'; g.beginPath(); g.arc(0, 0, r * 1.1, 0, 7); g.fill(); }
      g.restore();
      if (c.sick || c.venom) { g.fillStyle = c.sick ? '#b6e336' : '#e08bff'; for (let i = 0; i < 3; i++) { const a = i * 2.1 + world.tick * 0.08; g.beginPath(); g.arc(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 2.2, 0, 7); g.fill(); } }
      if (c.champ) {
        const y = c.y - r - 5; g.fillStyle = '#ffd23f'; g.strokeStyle = DARK; g.lineWidth = 1;
        g.beginPath(); g.moveTo(c.x - 9, y); g.lineTo(c.x - 10, y - 10); g.lineTo(c.x - 4, y - 5); g.lineTo(c.x, y - 12); g.lineTo(c.x + 4, y - 5); g.lineTo(c.x + 10, y - 10); g.lineTo(c.x + 9, y); g.closePath(); g.fill(); g.stroke();
        g.font = '700 13px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 3; g.strokeText(c.name, c.x, y - 16); g.fillStyle = '#fff'; g.fillText(c.name, c.x, y - 16);
      }
      if (hp < 0.95) { const y = c.y + r + 6; g.fillStyle = DARK; g.fillRect(c.x - 9, y, 18, 3.5); g.fillStyle = hp < 0.4 ? '#ff7a66' : '#fff'; g.fillRect(c.x - 9, y, 18 * Math.max(0, hp), 3.5); }
    }
    if (world.boss) drawBoss(g, world);
    world.teams.forEach((t, s) => {
      if (!t.rally || (view.player >= 0 && s !== view.player)) return; // rivals' orders stay secret
      const { x, y } = t.rally, wave = Math.sin(world.tick * 0.15) * 3;
      g.strokeStyle = DARK; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 38); g.stroke();
      g.fillStyle = SPECIES[s].color; g.beginPath(); g.moveTo(x, y - 38); g.quadraticCurveTo(x + 14, y - 42 + wave, x + 27, y - 34); g.lineTo(x + 27, y - 18); g.quadraticCurveTo(x + 14, y - 26 + wave, x, y - 21); g.fill();
    });
    drawEffects(g, world);
    if (view.mark) { // tutorial pointer
      const { x, y, r } = view.mark, b = Math.sin(performance.now() / 180) * 5;
      g.strokeStyle = '#ffd23f'; g.fillStyle = '#ffd23f'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, r + b, 0, 7); g.stroke();
      const up = y - r > 70 ? 1 : -1, tip = y - up * (r + 14 + b);
      g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, tip); g.lineTo(x - 15, tip - up * 24); g.lineTo(x - 6, tip - up * 24); g.lineTo(x - 6, tip - up * 44); g.lineTo(x + 6, tip - up * 44); g.lineTo(x + 6, tip - up * 24); g.lineTo(x + 15, tip - up * 24); g.closePath(); g.fill(); g.stroke();
    }
    if (view.cursor && view.range) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.arc(view.cursor.x, view.cursor.y, view.range, 0, 7); g.stroke(); g.setLineDash([]); }
  };

  function drawEffects(g, world) {
    g.lineCap = 'round';
    for (const e of world.effects) {
      const p = e.age / e.life, out = 1 - p;
      g.globalAlpha = out;
      if (e.type === 'bite') {
        const R = 13 * (0.4 + p); g.strokeStyle = '#ffb3a6'; g.lineWidth = 2.5; g.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * 0.785; g.moveTo(e.x + Math.cos(a) * R * 0.6, e.y + Math.sin(a) * R * 0.6); g.lineTo(e.x + Math.cos(a) * R, e.y + Math.sin(a) * R); }
        g.stroke();
      } else if (e.type === 'boom') {
        const n = e.big ? 26 : e.quiet ? 5 : 12; g.fillStyle = e.color;
        for (let i = 0; i < n; i++) { const a = i * 2.4 + e.x, d = (1 - out * out) * (12 + ((i * 7) % 11) * (e.big ? 7 : 3)); g.beginPath(); g.arc(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, (1.5 + (i % 4)) * out + 0.5, 0, 7); g.fill(); }
      } else if (e.type === 'ring') {
        g.strokeStyle = e.color; g.lineWidth = 5 * out + 1; g.beginPath(); g.arc(e.x, e.y, 12 + 70 * (1 - out * out), 0, 7); g.stroke();
      } else if (e.type === 'bolt') {
        g.fillStyle = '#fff'; g.globalAlpha = out * 0.5; g.beginPath(); g.arc(e.x, e.y, 48 * (0.6 + p), 0, 7); g.fill();
        g.globalAlpha = out; g.strokeStyle = '#fffbd0'; g.lineWidth = 7 * out + 1; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(e.x + 30, e.y - 420);
        for (let i = 1; i < 9; i++) g.lineTo(e.x + 30 * (1 - i / 9) + (i % 2 ? 16 : -16), e.y - 420 + i * 46.6);
        g.lineTo(e.x, e.y); g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  // history: [{ tick, n: [5 counts], war }]
  Evo.drawChart = function (canvas, history) {
    if (hidden(canvas)) return;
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
    if (hidden(canvas)) return;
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
