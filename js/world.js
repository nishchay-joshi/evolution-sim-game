// The world: food, creatures, evolution and wars. No drawing in here.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const { STATS, SPECIES, trait, Brain } = Evo;
  const N = SPECIES.length;
  const THINK_EVERY = 4, START_ENERGY = 70, MAX_ENERGY = 200;
  const BREED_AT = 130, KID_COST = 65, ADULT_AGE = 200;
  const limit = (v) => Math.min(10, Math.max(1, v));

  class World {
    constructor(settings, seed) {
      this.cfg = Object.assign(Evo.defaults(), settings);
      this.rng = Evo.makeRng(seed === undefined ? 1 : seed);
      this.base = SPECIES.map((s) => Object.assign({}, s.base));
      this.tick = 0; this.nextId = 1;
      this.creatures = []; this.food = []; this.effects = []; this.events = [];
      this.tension = Array.from({ length: N }, () => new Float32Array(N));
      this.truce = Array.from({ length: N }, () => new Float64Array(N));
      this.wars = []; this.calmUntil = 1200; this.iceUntil = 0;
      this.best = Array(N).fill(null);       // most successful creature of each species, for rescues
      this.deadSince = Array(N).fill(-1);
      this.totals = { births: 0, starved: 0, killed: 0, old: 0, eaten: 0 };
      this.patches = Array.from({ length: 6 }, () => ({ x: this.rng() * this.cfg.width, y: this.rng() * this.cfg.height, a: this.rng() * 6.283 }));
      for (let i = 0; i < 200; i++) this.spawnFood();
      for (let s = 0; s < N; s++) for (let i = 0; i < this.cfg.startEach; i++) this.add(s, this.mutate(this.base[s]), Brain.random(this.rng));
    }

    // ---- helpers ----
    log(text, species) { this.events.push({ tick: this.tick, text, species }); if (this.events.length > 60) this.events.shift(); }
    dx(a, b) { const w = this.cfg.width; let d = b.x - a.x; if (d > w / 2) d -= w; else if (d < -w / 2) d += w; return d; }
    dy(a, b) { const h = this.cfg.height; let d = b.y - a.y; if (d > h / 2) d -= h; else if (d < -h / 2) d += h; return d; }
    wrap(o) { const { width: w, height: h } = this.cfg; o.x = (o.x + w) % w; o.y = (o.y + h) % h; }
    rating(c) { return Evo.rating(c.stats, this.cfg.weights); }
    count(s) { let n = 0; for (const c of this.creatures) if (c.species === s) n++; return n; }
    war(a, b) { return this.wars.find((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a)); }

    mutate(stats) {
      const out = {};
      for (const { key } of STATS) out[key] = limit(stats[key] + this.rng.gauss() * 0.3 * this.cfg.mutation);
      return out;
    }

    add(species, stats, brain, parent) {
      const r = this.rng;
      const c = {
        id: this.nextId++, species, stats, brain,
        x: parent ? parent.x + r.gauss() * 12 : r() * this.cfg.width,
        y: parent ? parent.y + r.gauss() * 12 : r() * this.cfg.height,
        angle: r() * 6.283, turn: 0, throttle: 0.5,
        energy: START_ENERGY, hp: trait.maxHp(stats), age: 0,
        gen: parent ? parent.gen + 1 : 1, reward: 0, eaten: 0, kills: 0, kids: 0, cooldown: 0, hurt: 0, dead: false,
      };
      this.wrap(c);
      this.creatures.push(c);
      return c;
    }

    spawnFood() {
      if (this.food.length >= this.cfg.maxFood) return;
      const r = this.rng;
      let f;
      if (r() < 0.7) {
        const p = this.patches[Math.floor(r() * this.patches.length)];
        f = { x: p.x + r.gauss() * 70, y: p.y + r.gauss() * 70 };
      } else f = { x: r() * this.cfg.width, y: r() * this.cfg.height };
      this.wrap(f);
      this.food.push(f);
    }

    // Move a stat for a whole species: everyone alive shifts, and so do future rescues.
    setBase(species, key, value) {
      const delta = value - this.base[species][key];
      this.base[species][key] = value;
      for (const c of this.creatures) if (c.species === species) {
        const before = trait.maxHp(c.stats);
        c.stats[key] = limit(c.stats[key] + delta);
        if (key === 'health') c.hp *= trait.maxHp(c.stats) / before;
      }
      if (this.best[species]) this.best[species].stats[key] = limit(this.best[species].stats[key] + delta);
    }

    averages(species) {
      const sum = { n: 0 };
      for (const { key } of STATS) sum[key] = 0;
      for (const c of this.creatures) if (c.species === species) { sum.n++; for (const { key } of STATS) sum[key] += c.stats[key]; }
      for (const { key } of STATS) sum[key] = sum.n ? sum[key] / sum.n : this.base[species][key];
      return sum;
    }

    // ---- wars ----
    declareWar(a, b, why) {
      if (a === b || this.war(a, b)) return false;
      this.wars.push({ a, b, start: this.tick, until: this.tick + 900 + this.rng() * 900, dead: [0, 0] });
      this.log(`${SPECIES[a].name} and ${SPECIES[b].name} go to war${why ? ' ' + why : ''}`, a);
      return true;
    }

    makePeace(w, why) {
      this.wars = this.wars.filter((o) => o !== w);
      this.calmUntil = this.tick + 1200; // nobody starts a new war right away
      this.tension[w.a][w.b] = this.tension[w.b][w.a] = 0;
      this.truce[w.a][w.b] = this.truce[w.b][w.a] = this.tick + 4000;
      const lost = `${SPECIES[w.a].name} lost ${w.dead[0]}, ${SPECIES[w.b].name} lost ${w.dead[1]}`;
      this.log(`${why || 'Peace'}: ${lost}`, w.a);
    }

    updateWars() {
      const alive = SPECIES.map((_, s) => this.count(s));
      for (const w of this.wars.slice()) {
        if (!alive[w.a] || !alive[w.b]) this.makePeace(w, `${SPECIES[alive[w.a] ? w.b : w.a].name} wiped out`);
        else if (this.tick > w.until) this.makePeace(w);
      }
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        this.tension[a][b] = Math.max(0, this.tension[a][b] - 1.2);
        if (this.cfg.autoWars && this.tick > this.calmUntil && this.tension[a][b] > 100 && this.tick > this.truce[a][b] && this.wars.length < 2 && alive[a] > 5 && alive[b] > 5) this.declareWar(a, b, 'over food');
      }
    }

    // Two species feeding in the same spot build up tension.
    quarrel(c) {
      for (const o of this.creatures) {
        if (o.species === c.species || Math.abs(o.x - c.x) > 45 || Math.abs(o.y - c.y) > 45) continue;
        const a = Math.min(o.species, c.species), b = Math.max(o.species, c.species);
        if (!this.war(a, b)) this.tension[a][b] = Math.min(120, this.tension[a][b] + 1.5);
      }
    }

    // ---- disasters ----
    iceAge() { this.iceUntil = this.tick + 1800; this.log('Ice age: food drops to a quarter'); }
    plague() {
      let n = 0;
      for (const c of this.creatures) { c.hp -= 75 + this.rng() * 50; c.hurt = 20; if (c.hp <= 0) { c.dead = true; n++; this.totals.killed++; } }
      this.creatures = this.creatures.filter((c) => !c.dead);
      this.log(`Plague: ${n} died, healthier creatures pulled through`);
    }

    // ---- one tick ----
    sense(c, enemies) {
      const see = trait.vision(c.stats), inp = this.inp || (this.inp = new Float32Array(Brain.I));
      const look = (list, skip) => {
        let best = null, bd = see * see;
        for (const o of list) {
          if (skip && !skip[o.species]) continue;
          const dx = this.dx(c, o), dy = this.dy(c, o), d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = o; }
        }
        return best && { o: best, near: 1 - Math.sqrt(bd) / see, a: Math.atan2(this.dy(c, best), this.dx(c, best)) - c.angle };
      };
      const f = look(this.food), e = enemies ? look(this.creatures, enemies) : null;
      inp[0] = f ? f.near : 0; inp[1] = f ? Math.sin(f.a) : 0; inp[2] = f ? Math.cos(f.a) : 0;
      inp[3] = e ? e.near : 0; inp[4] = e ? Math.sin(e.a) : 0; inp[5] = e ? Math.cos(e.a) : 0;
      inp[6] = e ? Math.max(-1, Math.min(1, (this.rating(c) - this.rating(e.o)) / 20)) : 0;
      inp[7] = c.energy / MAX_ENERGY; inp[8] = c.hp / trait.maxHp(c.stats); inp[9] = 1;
      return inp;
    }

    step() {
      const { cfg, rng } = this;
      this.tick++;
      for (const p of this.patches) { p.a += rng.gauss() * 0.05; p.x += Math.cos(p.a) * 0.25; p.y += Math.sin(p.a) * 0.25; this.wrap(p); }
      let drops = cfg.foodRate * (this.tick < this.iceUntil ? 0.25 : 1);
      while (drops > 0) { if (rng() < drops) this.spawnFood(); drops--; }
      if (this.tick % 20 === 0) this.updateWars();

      const foes = SPECIES.map((_, s) => {
        const mine = this.wars.filter((w) => w.a === s || w.b === s);
        if (!mine.length) return null;
        const set = Array(N).fill(false);
        for (const w of mine) set[w.a === s ? w.b : w.a] = true;
        return set;
      });

      // A species above its fair share burns more energy, and a rare one burns less.
      // Without this, one species always takes over.
      const total = this.creatures.length || 1;
      this.crowd = SPECIES.map((_, s) => Math.max(0.5, 1 + cfg.crowding * 2.5 * (this.count(s) / total - 1 / N)));

      for (const c of this.creatures.slice()) if (!c.dead) this.live(c, foes[c.species]);
      this.creatures = this.creatures.filter((c) => !c.dead);
      this.effects = this.effects.filter((e) => ++e.age < 24);
      this.checkExtinct();
    }

    live(c, foes) {
      const { cfg, rng } = this, s = c.stats;
      if ((this.tick + c.id) % THINK_EVERY === 0) {
        const out = c.brain.think(this.sense(c, foes), c.reward, cfg.learning, rng);
        c.reward = 0;
        c.turn = out[0] * 0.16;
        c.throttle = (out[1] + 1) / 2;
      }
      const v = c.throttle * trait.topSpeed(s);
      c.angle += c.turn;
      c.x += Math.cos(c.angle) * v; c.y += Math.sin(c.angle) * v;
      this.wrap(c);

      const burn = (trait.upkeep(s) + 0.014 * v * v) * this.crowd[c.species];
      c.energy -= burn; c.reward -= burn / 20;
      c.age++;
      if (c.cooldown) c.cooldown--;
      if (c.hurt) c.hurt--;
      const full = trait.maxHp(s);
      if (c.hp < full && c.energy > 40) c.hp = Math.min(full, c.hp + 0.05);

      // eat
      const reach = trait.radius(s) + 4;
      for (let i = this.food.length - 1; i >= 0; i--) {
        const f = this.food[i];
        if (Math.abs(f.x - c.x) > reach || Math.abs(f.y - c.y) > reach) continue;
        this.food[i] = this.food[this.food.length - 1]; this.food.pop();
        const gain = Math.min(cfg.foodEnergy, MAX_ENERGY - c.energy);
        c.energy += gain; c.reward += gain / 20; c.eaten++; this.totals.eaten++;
        this.quarrel(c);
        break;
      }

      if (foes && !c.cooldown) this.bite(c, foes);

      if (c.energy > BREED_AT && c.age > ADULT_AGE && this.creatures.length < cfg.maxPop) {
        c.energy -= KID_COST; c.kids++; this.totals.births++;
        this.add(c.species, this.mutate(s), c.brain.child(rng, cfg.mutation, cfg.inheritLearned), c);
        const b = this.best[c.species];
        if (!b || c.kids >= b.kids) this.best[c.species] = { kids: c.kids, stats: Object.assign({}, s), brain: c.brain };
      }

      if (c.energy <= 0) this.die(c, 'starved');
      else if (c.age > trait.maxAge(s)) this.die(c, 'old');
    }

    bite(c, foes) {
      for (const o of this.creatures) {
        if (o.dead || !foes[o.species]) continue;
        const dx = this.dx(c, o), dy = this.dy(c, o), reach = trait.radius(c.stats) + trait.radius(o.stats) + 3;
        if (dx * dx + dy * dy > reach * reach) continue;
        // The power rating decides the edge: an even match is x1, a much stronger biter gets up to x1.5.
        const mine = this.rating(c), theirs = this.rating(o);
        const edge = mine + theirs > 0 ? 0.5 + mine / (mine + theirs) : 1;
        const hit = trait.bite(c.stats) * edge;
        o.hp -= hit; o.hurt = 10; o.reward -= hit / 20;
        c.cooldown = 18;
        this.effects.push({ x: o.x, y: o.y, age: 0, kill: o.hp <= 0 });
        if (o.hp <= 0) {
          const loot = Math.min(MAX_ENERGY - c.energy, 40 + Math.max(0, o.energy) / 2);
          c.energy += loot; c.reward += loot / 20; c.kills++;
          const w = this.war(c.species, o.species);
          if (w) w.dead[w.a === o.species ? 0 : 1]++;
          this.die(o, 'killed');
        }
        return;
      }
    }

    die(c, how) { c.dead = true; c.how = how; this.totals[how]++; }

    checkExtinct() {
      if (this.tick % 20) return;
      for (let s = 0; s < N; s++) {
        if (this.count(s)) { this.deadSince[s] = -1; continue; }
        if (this.deadSince[s] < 0) { this.deadSince[s] = this.tick; this.log(`${SPECIES[s].name} are extinct`, s); }
        else if (this.cfg.rescue && this.tick - this.deadSince[s] > 400) this.revive(s);
      }
    }

    revive(s) {
      const b = this.best[s];
      for (let i = 0; i < 12; i++) this.add(s, this.mutate(b ? b.stats : this.base[s]), b ? b.brain.child(this.rng, this.cfg.mutation, this.cfg.inheritLearned) : Brain.random(this.rng));
      this.deadSince[s] = -1;
      this.log(`${SPECIES[s].name} return`, s);
    }
  }

  Evo.World = World;
})(typeof window === 'undefined' ? globalThis : window);
