// The world: food, creatures, evolution, wars, nests and the boss. No drawing and no player in here.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const { STATS, SPECIES, ZONES, trait, Brain } = Evo;
  const N = SPECIES.length, TAU = Math.PI * 2;
  const THINK_EVERY = 4, START_ENERGY = 70, MAX_ENERGY = 200;
  const BREED_AT = 130, KID_COST = 65, ADULT_AGE = 200;
  const CHAMPION_KILLS = 5, NEST_RADIUS = 62, HATCH_EVERY = 700;
  const limit = (v) => Math.min(10, Math.max(1, v));

  class World {
    constructor(settings, seed, starters) {
      this.cfg = Object.assign(Evo.defaults(), settings);
      this.rng = Evo.makeRng(seed === undefined ? 1 : seed);
      this.starters = starters || null;      // pre-trained brains, used by game mode
      this.base = SPECIES.map((s) => Object.assign({}, s.base));
      this.tick = 0; this.nextId = 1; this.foodScale = 1;
      this.creatures = []; this.food = []; this.rocks = []; this.boss = null; this.nextBoss = 5000;
      this.effects = []; this.events = []; this.feed = []; this.sounds = [];
      this.teams = SPECIES.map(() => ({ perks: {}, points: 0, rally: null, ambush: 0, kills: 0, lost: 0, births: 0, peak: 0 }));
      this.tension = Array.from({ length: N }, () => new Float32Array(N));
      this.mood = Array.from({ length: N }, () => new Float32Array(N)); // -100 hate to 100 love
      this.pacts = [];                       // ceasefires and peace treaties, with an end date
      this.wars = []; this.allies = []; this.calmUntil = 1200; this.iceUntil = 0;
      this.best = Array(N).fill(null);       // most successful parent of each species, for rescues
      this.deadSince = Array(N).fill(-1);
      this.fallen = [];                      // dead creatures worth remembering
      this.legend = null;                    // deadliest creature so far
      this.totals = { births: 0, starved: 0, killed: 0, old: 0, eaten: 0, poisoned: 0, struck: 0, boss: 0 };
      this.buildTerrain();
      this.patches = Array.from({ length: 6 }, () => ({ x: this.rng() * this.cfg.width, y: this.rng() * this.cfg.height, a: this.rng() * TAU }));
      for (let i = 0; i < 200; i++) this.spawnFood();
      for (let s = 0; s < N; s++) for (let i = 0; i < this.cfg.startEach; i++) this.add(s, this.mutate(this.base[s]), this.freshBrain(), null, this.nests[s]);
    }

    buildTerrain() {
      const { width: w, height: h, terrain } = this.cfg, r = this.rng;
      this.zones = []; this.nests = [];
      if (!terrain) return;
      const turn = r() * TAU;
      for (let s = 0; s < N; s++) {
        const a = turn + (s / N) * TAU;
        this.nests.push({ x: w / 2 + Math.cos(a) * w * 0.36, y: h / 2 + Math.sin(a) * h * 0.34, owner: s, by: -1, progress: 0, hatch: 0 });
      }
      for (const type of ['jungle', 'desert', 'toxic', 'jungle', 'desert', 'toxic']) {
        for (let tries = 0; tries < 60; tries++) {
          const z = { type, x: r() * w, y: r() * h, r: (type === 'toxic' ? 65 : 95) + r() * 40 };
          const clear = this.zones.every((o) => this.dist(o, z) > o.r + z.r + 10) && this.nests.every((n) => this.dist(n, z) > z.r + 45);
          if (clear) { this.zones.push(z); break; }
        }
      }
    }

    // ---- helpers ----
    log(text, species) { this.events.push({ tick: this.tick, text, species }); if (this.events.length > 60) this.events.shift(); }
    shout(text, species) { this.feed.push({ tick: this.tick, text, species }); if (this.feed.length > 5) this.feed.shift(); }
    sound(name) { if (this.sounds.length < 12) this.sounds.push(name); }
    effect(type, x, y, more) { if (this.effects.length < 160) this.effects.push(Object.assign({ type, x, y, age: 0, life: 24 }, more)); }
    dx(a, b) { const w = this.cfg.width; let d = b.x - a.x; if (d > w / 2) d -= w; else if (d < -w / 2) d += w; return d; }
    dy(a, b) { const h = this.cfg.height; let d = b.y - a.y; if (d > h / 2) d -= h; else if (d < -h / 2) d += h; return d; }
    dist(a, b) { return Math.hypot(this.dx(a, b), this.dy(a, b)); }
    wrap(o) { const { width: w, height: h } = this.cfg; o.x = ((o.x % w) + w) % w; o.y = ((o.y % h) + h) % h; }
    rating(c) { return Evo.rating(c.stats, this.cfg.weights); }
    maxHp(c) { return trait.maxHp(c.stats) * (c.champ ? 1.25 : 1); }
    radius(c) { return trait.radius(c.stats) * (c.champ ? 1.35 : 1); }
    count(s) { let n = 0; for (const c of this.creatures) if (c.species === s) n++; return n; }
    alive() { return SPECIES.map((_, s) => s).filter((s) => this.count(s) > 0); }
    pair(list, a, b) { return list.find((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a)); }
    war(a, b) { return this.pair(this.wars, a, b); }
    allied(a, b) { return this.pair(this.allies, a, b); }
    zoneAt(o) { for (const z of this.zones) if (this.dist(z, o) < z.r) return z.type; return null; }
    near(x, y, r) { const p = { x, y }; return this.creatures.filter((c) => !c.dead && this.dist(p, c) < r); }
    title(c) { return c.kills >= 3 ? `${c.name}, slayer of ${c.kills}` : c.kids >= 6 ? `${c.name}, parent of ${c.kids}` : c.name; }

    freshBrain() {
      const s = this.starters;
      return s && s.length ? Brain.from(s[Math.floor(this.rng() * s.length)]).child(this.rng, 0.5, false) : Brain.random(this.rng);
    }

    mutate(stats) {
      const out = {};
      for (const { key } of STATS) out[key] = limit(stats[key] + this.rng.gauss() * 0.3 * this.cfg.mutation);
      return out;
    }

    add(species, stats, brain, parent, place) {
      const r = this.rng, from = parent || place, spread = parent ? 12 : 45;
      const c = {
        id: this.nextId++, name: Evo.makeName(r), species, stats, brain,
        x: from ? from.x + r.gauss() * spread : r() * this.cfg.width,
        y: from ? from.y + r.gauss() * spread : r() * this.cfg.height,
        angle: r() * TAU, turn: 0, throttle: 0.5, vx: 0, vy: 0,
        energy: START_ENERGY, hp: trait.maxHp(stats), age: 0,
        gen: parent ? parent.gen + 1 : 1, reward: 0, eaten: 0, kills: 0, kids: 0, cooldown: 0, hurt: 0, victims: [],
        venom: 0, sick: 0, hadPlague: false, champ: false, small: false, held: false, dead: false,
      };
      // A light record that outlives the creature, so family trees work.
      c.rec = { name: c.name, id: c.id, gen: c.gen, parent: parent ? parent.rec : null, kids: [], kills: 0, alive: true };
      if (parent) parent.rec.kids.push(c.rec);
      this.wrap(c);
      this.creatures.push(c);
      return c;
    }

    spawnFood() {
      if (this.food.length >= this.cfg.maxFood) return;
      const r = this.rng, jungles = this.zones.filter((z) => z.type === 'jungle'), roll = r();
      let f;
      if (jungles.length && roll < 0.3) {
        const z = jungles[Math.floor(r() * jungles.length)], a = r() * TAU, d = Math.sqrt(r()) * z.r;
        f = { x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d };
      } else if (roll < 0.75) {
        const p = this.patches[Math.floor(r() * this.patches.length)];
        f = { x: p.x + r.gauss() * 70, y: p.y + r.gauss() * 70 };
      } else f = { x: r() * this.cfg.width, y: r() * this.cfg.height };
      this.wrap(f);
      const zone = this.zoneAt(f);
      if (zone === 'desert' && r() < 0.8) return;
      f.rich = zone === 'toxic';
      this.food.push(f);
    }

    // Move a stat for a whole species: everyone alive shifts, and so do future rescues.
    setBase(species, key, value) {
      const delta = value - this.base[species][key];
      this.base[species][key] = value;
      for (const c of this.creatures) if (c.species === species) {
        const before = this.maxHp(c);
        c.stats[key] = limit(c.stats[key] + delta);
        if (key === 'health') c.hp *= this.maxHp(c) / before;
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

    // ---- wars and alliances ----
    relation(a, b) { return this.war(a, b) ? 'war' : this.allied(a, b) ? 'ally' : (this.pair(this.pacts, a, b) || { type: 'neutral' }).type; }
    shift(a, b, by) { this.mood[a][b] = this.mood[b][a] = Math.max(-100, Math.min(100, this.mood[a][b] + by)); }
    alliesOf(s) { return this.allies.filter((p) => p.a === s || p.b === s).map((p) => (p.a === s ? p.b : p.a)); }
    enemiesOf(s) { return this.wars.filter((p) => p.a === s || p.b === s).map((p) => (p.a === s ? p.b : p.a)); }
    clearDeals(a, b) {
      const keep = (p) => !((p.a === a && p.b === b) || (p.a === b && p.b === a));
      this.wars = this.wars.filter(keep); this.allies = this.allies.filter(keep); this.pacts = this.pacts.filter(keep);
      this.tension[a][b] = this.tension[b][a] = 0;
    }

    // Put two species in a given state. Every change of relations goes through here or declareWar.
    setRelation(a, b, type) {
      if (a === b || this.relation(a, b) === type) return false;
      if (type === 'war') return this.declareWar(a, b);
      const w = this.war(a, b);
      this.clearDeals(a, b);
      if (w) this.calmUntil = this.tick + (this.cfg.player >= 0 ? 500 : 1200); // nobody starts a new war right away
      if (type === 'ally') this.allies.push({ a, b, start: this.tick });
      else if (type !== 'neutral') this.pacts.push({ a, b, type, until: this.tick + (type === 'peace' ? 4500 : 1500) });
      const what = { ally: 'are now allies', peace: 'sign a peace treaty', ceasefire: 'agree to a ceasefire', neutral: 'go their separate ways' }[type];
      this.log(`${SPECIES[a].name} and ${SPECIES[b].name} ${what}` + (w ? `. ${this.losses(w)}` : ''), a);
      return true;
    }
    losses(w) { return `${SPECIES[w.a].name} lost ${w.dead[0]}, ${SPECIES[w.b].name} lost ${w.dead[1]}`; }

    declareWar(a, b, why) {
      if (a === b || this.war(a, b)) return false;
      const was = this.relation(a, b), A = SPECIES[a].name, B = SPECIES[b].name;
      const offend = (by) => { for (let s = 0; s < N; s++) if (s !== a && s !== b) this.shift(a, s, by); };
      this.clearDeals(a, b);
      if (was === 'ally') { // a short surprise bonus, but nobody forgets
        this.teams[a].ambush = this.tick + 400;
        this.shift(a, b, -90); offend(-25);
        this.log(`${A} betray ${B}!`, a); this.shout(`${A} betrayed ${B}`, a);
      } else if (was !== 'neutral') {
        this.shift(a, b, -50); offend(-12);
        this.log(`${A} break their ${was === 'peace' ? 'peace treaty' : 'ceasefire'} with ${B}`, a); this.shout(`${A} broke a promise to ${B}`, a);
      } else { this.shift(a, b, -35); this.log(`${A} and ${B} go to war${why ? ' ' + why : ''}`, a); }
      this.wars.push({ a, b, start: this.tick, until: this.tick + 900 + this.rng() * 900, dead: [0, 0] });
      this.sound('war');
      // Friends of the one being attacked may join in.
      for (const friend of this.alliesOf(b)) if (friend !== a && friend !== this.cfg.player && !this.allied(friend, a) && !this.war(friend, a) && this.mood[friend][b] > 0) this.declareWar(friend, a, `to help ${B}`);
      return true;
    }

    // Would b say yes if a asked? The same situation always gets the same answer, with a reason.
    answer(a, b, type) {
      const mood = this.mood[a][b], w = this.war(a, b), mine = this.count(a), theirs = this.count(b);
      const no = (why) => ({ yes: false, why }), yes = { yes: true, why: '' };
      if (this.finalWar) return no('this is the final war');
      if (type === 'ceasefire') {
        if (!w) return no('you are not at war');
        const [lost, killed] = w.a === b ? w.dead : [w.dead[1], w.dead[0]];
        return lost > killed || this.tick - w.start > 700 || theirs < mine * 0.7 ? yes : no('they are not losing this war');
      }
      if (type === 'peace') {
        if (theirs < mine * 0.5) return yes; // outnumbered
        return mood >= -20 ? yes : no('they are still angry with you');
      }
      if (w) return no('you are at war');
      if (this.alliesOf(a).length >= 2) return no('you already have two allies');
      if (this.alliesOf(b).length >= 2) return no('they already have two allies');
      if (this.alliesOf(a).some((s) => this.war(s, b)) || this.alliesOf(b).some((s) => this.war(s, a))) return no('your friends are at war with theirs');
      return mood >= (this.shareEnemy(a, b) ? 5 : 35) ? yes : no('they do not trust you enough');
    }

    shareEnemy(a, b) { return SPECIES.some((_, s) => s !== a && s !== b && this.war(a, s) && this.war(b, s)); }

    updateWars() {
      const n = SPECIES.map((_, s) => this.count(s));
      for (const w of this.wars.slice()) {
        if (!n[w.a] || !n[w.b]) { this.clearDeals(w.a, w.b); this.log(`${SPECIES[n[w.a] ? w.b : w.a].name} wiped out. ${this.losses(w)}`, w.a); }
        else if (this.tick > w.until && !this.finalWar) this.setRelation(w.a, w.b, 'ceasefire'); // both sides are tired
      }
      this.allies = this.allies.filter((p) => n[p.a] && n[p.b]);
      this.pacts = this.pacts.filter((p) => n[p.a] && n[p.b]);
      for (const p of this.pacts.slice()) if (this.tick > p.until) {
        this.clearDeals(p.a, p.b);
        if (p.type === 'ceasefire' && this.cfg.autoWars && this.mood[p.a][p.b] < -50) this.declareWar(p.a, p.b, 'again, the ceasefire is over');
        else this.log(`The ${p.type === 'peace' ? 'peace treaty' : 'ceasefire'} between ${SPECIES[p.a].name} and ${SPECIES[p.b].name} runs out`, p.a);
      }
      const most = this.cfg.player >= 0 ? 3 : 2;
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        this.tension[a][b] = Math.max(0, this.tension[a][b] - 1.2);
        if (this.cfg.autoWars && this.tick > this.calmUntil && this.tension[a][b] > 100 && this.wars.length < most && this.relation(a, b) === 'neutral' && n[a] > 5 && n[b] > 5) this.declareWar(a, b, 'over food');
      }
      if (!this.finalWar && this.tick % 100 === 0) this.diplomacy(n);
    }

    // Feelings drift, and species led by the computer make deals with each other.
    diplomacy(n) {
      const you = this.cfg.player, r = this.rng, DRIFT = { war: 0, ceasefire: 3, neutral: 0.5, peace: 1.5, ally: 1 };
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        if (!n[a] || !n[b]) continue;
        const now = this.relation(a, b), mood = this.mood[a][b];
        this.shift(a, b, now === 'neutral' && mood > 0 ? -0.3 : DRIFT[now]); // without contact, good feelings fade
        if (this.shareEnemy(a, b)) this.shift(a, b, 2.5);
        if (!this.cfg.alliances) continue;
        if (now === 'ally') { // the stronger one may turn on a weaker friend it isn't fond of
          const [x, y] = n[a] >= n[b] ? [a, b] : [b, a];
          if (x !== you && this.tick - this.allied(a, b).start > 1500 && mood < 70 && r() < (n[x] > n[y] * 1.6 ? 0.06 : 0.015)) this.declareWar(x, y);
          continue;
        }
        if (a === you || b === you) continue;
        const [x, y] = r() < 0.5 ? [a, b] : [b, a];
        if (now === 'war') { if (r() < 0.08 && n[x] < n[y] && this.answer(x, y, 'ceasefire').yes) this.setRelation(x, y, 'ceasefire'); }
        else if (this.allies.length < 2 && r() < 0.15 && this.answer(x, y, 'ally').yes) this.setRelation(x, y, 'ally');
        else if (now !== 'peace' && r() < (now === 'ceasefire' ? 0.08 : 0.01) && this.answer(x, y, 'peace').yes) this.setRelation(x, y, 'peace');
      }
    }

    // Everyone alive plus the remembered dead, best first.
    ranking(sort, species) {
      const score = { kills: (c) => c.kills * 1000 + c.kids, kids: (c) => c.kids * 1000 + c.kills, age: (c) => c.age }[sort];
      return this.creatures.concat(this.fallen).filter((c) => species < 0 || c.species === species).sort((a, b) => score(b) - score(a));
    }

    // Two species feeding in the same spot build up tension.
    quarrel(c) {
      for (const o of this.creatures) {
        if (o.species === c.species || Math.abs(o.x - c.x) > 45 || Math.abs(o.y - c.y) > 45) continue;
        const a = Math.min(o.species, c.species), b = Math.max(o.species, c.species);
        if (this.relation(a, b) === 'neutral') { this.tension[a][b] = Math.min(120, this.tension[a][b] + 1.5); this.shift(a, b, -0.15); }
      }
    }

    // ---- nests: heal and hatch for the owner, captured during wars ----
    updateNests() {
      for (const nest of this.nests) {
        const here = Array(N).fill(0);
        for (const c of this.creatures) if (!c.dead && this.dist(nest, c) < NEST_RADIUS) {
          here[c.species]++;
          if (c.species === nest.owner || (nest.owner >= 0 && this.allied(c.species, nest.owner))) c.hp = Math.min(this.maxHp(c), c.hp + 3);
        }
        if (nest.owner >= 0 && !this.count(nest.owner)) { nest.owner = -1; nest.progress = 0; }
        let top = -1;
        for (let s = 0; s < N; s++) if (s !== nest.owner && here[s] && (nest.owner < 0 || this.war(s, nest.owner)) && (top < 0 || here[s] > here[top])) top = s;
        const defenders = nest.owner >= 0 ? here.reduce((n, k, s) => n + (s === nest.owner || this.allied(s, nest.owner) ? k : 0), 0) : 0;
        if (top >= 0 && here[top] > defenders) {
          if (nest.by !== top) { nest.by = top; nest.progress = 0; }
          nest.progress += 4 + 3 * (here[top] - defenders);
          if (nest.progress >= 100) {
            const was = nest.owner;
            nest.owner = top; nest.by = -1; nest.progress = 0; nest.hatch = 0;
            this.teams[top].points += 15;
            this.log(`${SPECIES[top].name} take ${was >= 0 ? `a nest from ${SPECIES[was].name}` : 'an empty nest'}`, top);
            this.shout(`${SPECIES[top].name} captured a nest`, top);
            this.effect('ring', nest.x, nest.y, { life: 50, color: SPECIES[top].color });
            this.sound('capture');
          }
        } else nest.progress = Math.max(0, nest.progress - 8);
        if (nest.owner >= 0 && (nest.hatch += 20) >= HATCH_EVERY) {
          nest.hatch = 0;
          if (this.creatures.length < this.cfg.maxPop) {
            const b = this.best[nest.owner];
            this.add(nest.owner, this.mutate(b ? b.stats : this.base[nest.owner]), b ? b.brain.child(this.rng, this.cfg.mutation, this.cfg.inheritLearned) : this.freshBrain(), null, nest);
          }
        }
      }
    }

    // ---- the Leviathan ----
    callBoss() {
      const r = this.rng, side = r() < 0.5;
      this.boss = { x: side ? 0 : r() * this.cfg.width, y: side ? r() * this.cfg.height : 0, angle: r() * TAU, hp: 1500, max: 1500, until: this.tick + 1800, bite: 0, hurt: 0, ate: 0, damage: Array(N).fill(0), trail: [] };
      this.log('The Leviathan rises'); this.shout('The Leviathan rises'); this.sound('boss');
      return this.boss;
    }

    updateBoss() {
      if (!this.boss) { if (this.cfg.boss && this.tick >= this.nextBoss) this.callBoss(); return; }
      const b = this.boss;
      let prey = null, pd = 1e9;
      for (const c of this.creatures) if (!c.dead) { const d = this.dist(b, c); if (d < pd) { pd = d; prey = c; } }
      if (prey) {
        const a = Math.atan2(this.dy(b, prey), this.dx(b, prey)) - b.angle;
        b.angle += Math.max(-0.035, Math.min(0.035, Math.atan2(Math.sin(a), Math.cos(a)))) + Math.sin(this.tick * 0.07) * 0.02;
      }
      b.x += Math.cos(b.angle) * 1.5; b.y += Math.sin(b.angle) * 1.5; this.wrap(b);
      b.trail.unshift({ x: b.x, y: b.y }); if (b.trail.length > 110) b.trail.pop();
      if (b.bite) b.bite--;
      if (b.hurt) b.hurt--;
      if (prey && pd < 34 && !b.bite) { b.bite = 32; b.ate++; this.effect('bite', prey.x, prey.y); this.sound('chomp'); this.die(prey, 'boss'); }
      if (this.tick > b.until) { this.log(`The Leviathan leaves, having eaten ${b.ate}`); this.endBoss(); }
    }

    hitBoss(amount, species) {
      const b = this.boss;
      b.hp -= amount; b.hurt = 6;
      if (species >= 0) b.damage[species] += amount;
      if (b.hp > 0) return;
      const hero = b.damage.indexOf(Math.max(...b.damage));
      this.teams[hero].points += 60;
      this.log(`${SPECIES[hero].name} bring down the Leviathan`, hero);
      this.shout(`${SPECIES[hero].name} killed the Leviathan`, hero);
      for (let i = 0; i < 45; i++) { const f = { x: b.x + this.rng.gauss() * 55, y: b.y + this.rng.gauss() * 55, rich: true }; this.wrap(f); this.food.push(f); }
      this.effect('boom', b.x, b.y, { life: 60, color: '#ffffff', big: true });
      this.sound('bossdown');
      this.endBoss();
    }
    endBoss() { this.boss = null; this.nextBoss = this.tick + 5000; }

    // ---- disasters and god powers ----
    iceAge() { this.iceUntil = this.tick + 1800; this.log('Ice age: food drops to a quarter'); }
    plague() { // everywhere at once
      let n = 0;
      for (const c of this.creatures.slice()) {
        if (this.teams[c.species].perks.immune) continue;
        c.hp -= 75 + this.rng() * 50; c.hurt = 20;
        if (c.hp <= 0) { this.die(c, 'poisoned'); n++; }
      }
      this.sweep();
      this.log(`Plague: ${n} died, healthier creatures pulled through`);
    }
    dropFood(x, y) {
      for (let i = 0; i < 14; i++) { const f = { x: x + this.rng.gauss() * 20, y: y + this.rng.gauss() * 20, rich: false }; this.wrap(f); this.food.push(f); }
      this.effect('ring', x, y, { color: '#c9ffd9' }); this.sound('food');
    }
    bolt(x, y) {
      this.effect('bolt', x, y, { life: 30, big: true }); this.sound('bolt');
      let n = 0;
      for (const c of this.near(x, y, 48)) { c.hp -= 95; c.hurt = 10; if (c.hp <= 0) { this.die(c, 'struck'); n++; } }
      if (this.boss && this.dist({ x, y }, this.boss) < 70) this.hitBoss(150, this.cfg.player);
      this.sweep();
      return n;
    }
    addRock(x, y) { this.rocks.push({ x, y, r: 24, until: this.tick + 3000 }); if (this.rocks.length > 24) this.rocks.shift(); this.sound('rock'); }
    infect(x, y) { this.effect('ring', x, y, { life: 40, color: '#b6e336' }); this.sound('plague'); for (const c of this.near(x, y, 70)) this.makeSick(c); }
    makeSick(c) { if (!c.hadPlague && !this.teams[c.species].perks.immune) { c.sick = 360; c.hadPlague = true; } }
    sweep() { this.creatures = this.creatures.filter((c) => !c.dead); }

    // ---- one tick ----
    sense(c, enemies, zone) {
      const see = trait.vision(c.stats), inp = this.inp || (this.inp = new Float32Array(Brain.I));
      const look = (list, skip) => {
        let best = null, bd = see * see;
        for (const o of list) {
          if (skip && (o.dead || !skip[o.species])) continue;
          const dx = this.dx(c, o), dy = this.dy(c, o);
          let d = dx * dx + dy * dy;
          if (skip && this.teams[o.species].perks.camo) d *= 6.25; // looks 2.5 times further away
          if (d < bd) { bd = d; best = o; }
        }
        return best && { o: best, near: 1 - Math.sqrt(bd) / see, a: Math.atan2(this.dy(c, best), this.dx(c, best)) - c.angle };
      };
      const f = look(this.food);
      let e = enemies ? look(this.creatures, enemies) : null, gap = 0;
      if (e) gap = Math.max(-1, Math.min(1, (this.rating(c) - this.rating(e.o)) / 20));
      if (this.boss) { // everyone is scared of the same thing
        const d = this.dist(c, this.boss), near = 1 - d / (see * 1.3);
        if (near > 0 && (!e || near > e.near)) { e = { near, a: Math.atan2(this.dy(c, this.boss), this.dx(c, this.boss)) - c.angle }; gap = -1; }
      }
      inp[0] = f ? f.near : 0; inp[1] = f ? Math.sin(f.a) : 0; inp[2] = f ? Math.cos(f.a) : 0;
      inp[3] = e ? e.near : 0; inp[4] = e ? Math.sin(e.a) : 0; inp[5] = e ? Math.cos(e.a) : 0;
      inp[6] = gap; inp[7] = c.energy / MAX_ENERGY; inp[8] = c.hp / this.maxHp(c); inp[9] = zone === 'toxic' ? 1 : 0; inp[10] = 1;
      return inp;
    }

    step() {
      const { cfg, rng } = this;
      this.tick++;
      for (const p of this.patches) { p.a += rng.gauss() * 0.05; p.x += Math.cos(p.a) * 0.25; p.y += Math.sin(p.a) * 0.25; this.wrap(p); }
      let drops = cfg.foodRate * this.foodScale * (this.tick < this.iceUntil ? 0.25 : 1);
      while (drops > 0) { if (rng() < drops) this.spawnFood(); drops--; }
      if (this.tick % 20 === 0) { this.updateWars(); this.updateNests(); this.rocks = this.rocks.filter((r) => r.until > this.tick); }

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
      this.crowd = SPECIES.map((_, s) => {
        const n = this.count(s);
        this.teams[s].peak = Math.max(this.teams[s].peak, n);
        return Math.max(0.5, 1 + cfg.crowding * 2.5 * (n / total - 1 / N));
      });

      for (const c of this.creatures.slice()) if (!c.dead) this.live(c, foes[c.species]);
      this.updateBoss();
      this.sweep();
      this.effects = this.effects.filter((e) => ++e.age < e.life);
      this.checkExtinct();
    }

    live(c, foes) {
      if (c.held) return; // in the player's hand
      const { cfg, rng } = this, s = c.stats, team = this.teams[c.species], perks = team.perks;
      const zone = this.zones.length ? this.zoneAt(c) : null;
      if ((this.tick + c.id) % THINK_EVERY === 0) {
        const out = c.brain.think(this.sense(c, foes, zone), c.reward, cfg.learning, rng);
        c.reward = 0;
        c.turn = out[0] * 0.16;
        c.throttle = (out[1] + 1) / 2;
      }
      let turn = c.turn, throttle = c.throttle;
      if (team.rally && c.energy > 65) { // answer the call, unless hungry
        const d = this.dist(c, team.rally);
        if (d > 60) {
          const a = Math.atan2(this.dy(c, team.rally), this.dx(c, team.rally)) - c.angle;
          turn = turn * 0.45 + Math.max(-0.11, Math.min(0.11, Math.atan2(Math.sin(a), Math.cos(a)) * 0.2));
          throttle = Math.max(0.75, throttle);
        }
      }
      const v = throttle * trait.topSpeed(s) * (zone ? ZONES[zone].speed : 1);
      c.angle += turn;
      c.x += Math.cos(c.angle) * v + c.vx; c.y += Math.sin(c.angle) * v + c.vy;
      c.vx *= 0.93; c.vy *= 0.93;
      for (const k of this.rocks) {
        const d = this.dist(k, c), gap = k.r + this.radius(c) * 0.8;
        if (d < gap) { const a = Math.atan2(this.dy(k, c), this.dx(k, c)); c.x = k.x + Math.cos(a) * gap; c.y = k.y + Math.sin(a) * gap; }
      }
      this.wrap(c);

      const burn = (trait.upkeep(s) + 0.014 * v * v) * trait.thrift(s) * this.crowd[c.species] * (perks.thrift ? 0.8 : 1);
      c.energy -= burn; c.reward -= burn / 20;
      c.age++;
      if (c.cooldown) c.cooldown--;
      if (c.hurt) c.hurt--;

      let pain = 0;
      if (zone === 'toxic' && !perks.immune) pain += 0.14;
      if (c.venom) { c.venom--; pain += 0.2; }
      if (c.sick) {
        c.sick--; pain += 0.25;
        if (c.sick % 20 === 0) for (const o of this.near(c.x, c.y, 24)) if (rng() < 0.3) this.makeSick(o);
      }
      const full = this.maxHp(c);
      if (pain) { c.hp -= pain; c.reward -= pain / 20; if (c.hp <= 0) return c.venom && !c.venomBy.dead ? this.kill(c.venomBy, c) : this.die(c, 'poisoned'); }
      else if (c.hp < full && c.energy > 40) c.hp = Math.min(full, c.hp + 0.05);

      // eat
      const reach = this.radius(c) + 4;
      for (let i = this.food.length - 1; i >= 0; i--) {
        const f = this.food[i];
        if (Math.abs(f.x - c.x) > reach || Math.abs(f.y - c.y) > reach) continue;
        this.food[i] = this.food[this.food.length - 1]; this.food.pop();
        const gain = Math.min(cfg.foodEnergy * trait.digest(s) * (f.rich ? 2 : 1), MAX_ENERGY - c.energy);
        c.energy += gain; c.reward += gain / 20; c.eaten++; this.totals.eaten++;
        this.quarrel(c);
        break;
      }

      if (!c.cooldown && this.boss && this.dist(c, this.boss) < 40 + this.radius(c)) { this.hitBoss(trait.bite(s), c.species); c.cooldown = 18; }
      else if (foes && !c.cooldown) this.bite(c, foes);

      if (c.energy > BREED_AT && c.age > ADULT_AGE && this.creatures.length < cfg.maxPop) {
        c.energy -= KID_COST; c.kids++; this.totals.births++; team.births++; team.points += 1;
        this.add(c.species, this.mutate(s), c.brain.child(rng, cfg.mutation, cfg.inheritLearned), c);
        if (c.species === cfg.player) this.sound('birth');
        const b = this.best[c.species];
        if (!b || c.kids >= b.kids) this.best[c.species] = { kids: c.kids, stats: Object.assign({}, s), brain: c.brain };
      }

      if (c.energy <= 0) this.die(c, 'starved');
      else if (c.age > trait.maxAge(s)) this.die(c, 'old');
    }

    bite(c, foes) {
      const mine = this.teams[c.species];
      for (const o of this.creatures) {
        if (o.dead || o.held || !foes[o.species]) continue;
        const dx = this.dx(c, o), dy = this.dy(c, o), reach = this.radius(c) + this.radius(o) + 3;
        if (dx * dx + dy * dy > reach * reach) continue;
        // The power rating decides the edge: an even match is x1, a much stronger biter gets up to x1.5.
        const a = this.rating(c), b = this.rating(o), his = this.teams[o.species].perks;
        let hit = trait.bite(c.stats) * (a + b > 0 ? 0.5 + a / (a + b) : 1);
        hit *= trait.veteran(c.age, c.stats);
        if (c.champ) hit *= 1.2;
        if (mine.perks.pack) hit *= 1 + Math.min(0.5, 0.1 * (this.near(c.x, c.y, 70).filter((m) => m.species === c.species).length - 1));
        if (mine.ambush > this.tick) hit *= 1.5;
        if (his.armor) hit *= 0.7;
        if (mine.perks.venom) { o.venom = 120; o.venomBy = c; }
        o.hp -= hit; o.hurt = 10; o.reward -= hit / 20;
        c.cooldown = 18;
        this.effect('bite', o.x, o.y);
        this.sound('bite');
        if (o.hp <= 0) this.kill(c, o);
        return;
      }
    }

    kill(c, o) {
      const team = this.teams[c.species];
      const loot = Math.min(MAX_ENERGY - c.energy, 40 + Math.max(0, o.energy) / 2);
      c.energy += loot; c.reward += loot / 20;
      c.kills++; c.rec.kills++; team.kills++; team.points += o.champ ? 10 : 3;
      c.victims.push({ name: o.name, species: o.species });
      o.killer = { name: c.name, species: c.species };
      this.teams[o.species].lost++;
      this.shift(c.species, o.species, -1.5);
      if (team.perks.frenzy) c.hp = this.maxHp(c);
      const w = this.war(c.species, o.species);
      if (w) w.dead[w.a === o.species ? 0 : 1]++;
      if (o.champ) { this.shout(`${c.name} took down ${this.title(o)}`, c.species); this.sound('fall'); }
      if (!c.champ && c.kills >= CHAMPION_KILLS) {
        c.champ = true; c.hp = this.maxHp(c);
        this.shout(`${c.name} is now a champion`, c.species);
        this.effect('ring', c.x, c.y, { life: 40, color: '#ffd23f' });
      }
      if (!this.legend || c.kills > this.legend.kills) this.legend = { name: c.name, species: c.species, kills: c.kills };
      this.die(o, 'killed');
    }

    die(c, how) {
      if (c.dead) return;
      c.dead = true; c.how = how; c.rec.alive = false; this.totals[how]++;
      if (c.kills || c.kids) {
        this.fallen.push(c);
        if (this.fallen.length > 160) this.fallen = this.fallen.sort((a, b) => b.kills * 3 + b.kids - a.kills * 3 - a.kids).slice(0, 100);
      }
      const violent = how !== 'starved' && how !== 'old';
      this.effect('boom', c.x, c.y, { life: violent ? 34 : 18, color: SPECIES[c.species].color, big: c.champ, quiet: !violent });
      if (violent) this.sound('die');
      if (how === 'killed' && this.teams[c.species].perks.split && !c.small && this.rng() < 0.5) {
        for (let i = 0; i < 2; i++) { const k = this.add(c.species, this.mutate(c.stats), c.brain.child(this.rng, this.cfg.mutation, this.cfg.inheritLearned), c); k.small = true; k.hp *= 0.6; k.energy = 50; }
      }
    }

    checkExtinct() {
      if (this.tick % 20) return;
      for (let s = 0; s < N; s++) {
        if (this.count(s)) { this.deadSince[s] = -1; continue; }
        if (this.deadSince[s] < 0) { this.deadSince[s] = this.tick; this.log(`${SPECIES[s].name} are extinct`, s); this.shout(`${SPECIES[s].name} are extinct`, s); this.sound('extinct'); }
        else if (this.cfg.rescue && this.tick - this.deadSince[s] > 400) this.revive(s);
      }
    }

    revive(s) {
      const b = this.best[s];
      const home = this.nests.find((n) => n.owner < 0) || null;
      if (home) { home.owner = s; home.progress = 0; }
      for (let i = 0; i < 12; i++) this.add(s, this.mutate(b ? b.stats : this.base[s]), b ? b.brain.child(this.rng, this.cfg.mutation, this.cfg.inheritLearned) : this.freshBrain(), null, home);
      this.deadSince[s] = -1;
      this.log(`${SPECIES[s].name} return`, s);
    }
  }

  World.NEST_RADIUS = NEST_RADIUS;
  Evo.World = World;
})(typeof window === 'undefined' ? globalThis : window);
