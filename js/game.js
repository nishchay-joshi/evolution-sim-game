// Game mode: you lead one species, rivals lead the others, last one standing wins.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const { SPECIES, PERKS, POWERS, STATS, World } = Evo;
  const LEVELS = { easy: { name: 'Easy', rivals: 0.55 }, normal: { name: 'Normal', rivals: 0.9 }, hard: { name: 'Hard', rivals: 1.35 } };
  const MAX_ENERGY = 100, HUNGER_FROM = 9000, FINAL_WAR = 13000;

  class Game {
    constructor({ player, level, seed, tutorial }) {
      this.player = player; this.level = level || 'normal';
      this.world = new World({ player, rescue: false, crowding: 0.5, inheritLearned: true, startEach: 18, maxPop: 240 }, seed, Evo.STARTERS);
      this.energy = 60; this.state = 'playing'; this.boosts = SPECIES.map(() => 0); this.asked = -9999;
      this.me.points = 20; this.uses = {}; for (const id in POWERS) this.uses[id] = 0;
      this.tutorial = !!tutorial;
      if (tutorial) this.setUpPractice();
      this.world.log(`Lead the ${SPECIES[player].name}. Be the last species standing`, player);
    }
    get me() { return this.world.teams[this.player]; }
    get finalIn() { return Math.max(0, FINAL_WAR - this.world.tick); }

    step() {
      if (this.state !== 'playing') return this.world.step();
      if (this.tutorial) return this.practise();
      const w = this.world;
      w.step();
      this.energy = Math.min(MAX_ENERGY, this.energy + 1 / 14);
      if (w.tick % 120 === 0) w.teams.forEach((t, s) => { if (w.count(s)) t.points += 1 + w.nests.filter((n) => n.owner === s).length; });
      if (w.tick % 150 === 0) for (let s = 0; s < SPECIES.length; s++) if (s !== this.player && w.count(s)) this.runRival(s, LEVELS[this.level].rivals);
      if (w.tick === HUNGER_FROM) { w.log('Food is running out'); w.shout('Food is running out'); w.sound('war'); }
      if (w.tick > HUNGER_FROM) w.foodScale = Math.max(0.3, 1 - (w.tick - HUNGER_FROM) / 9000);
      if (w.tick === FINAL_WAR) this.finalWar();
      if (w.tick % 10 === 0) this.checkEnd();
    }

    // ---- tutorial: a calm world where nobody starves and rivals don't plot ----
    setUpPractice() {
      const w = this.world, left = SPECIES.map(() => 0);
      Object.assign(w.cfg, { autoWars: false, alliances: false, boss: false, maxPop: 110 });
      w.creatures = w.creatures.filter((c) => c.species === this.player || ++left[c.species] <= 6);
    }
    practise() {
      const w = this.world;
      w.step();
      this.energy = Math.max(50, Math.min(MAX_ENERGY, this.energy + 1 / 14));
      for (const c of w.creatures) { c.energy = Math.max(c.energy, c.species === this.player ? 90 : 60); c.age = Math.min(c.age, 900); }
      for (const x of w.wars) x.until = Infinity;
    }

    finalWar() {
      const w = this.world;
      w.finalWar = true; w.allies = []; w.cfg.crowding = 0;
      for (let a = 0; a < SPECIES.length; a++) for (let b = a + 1; b < SPECIES.length; b++) if (w.count(a) && w.count(b) && !w.war(a, b)) w.wars.push({ a, b, start: w.tick, until: Infinity, dead: [0, 0] });
      w.log('The final war: everyone against everyone'); w.shout('The final war begins'); w.sound('boss');
    }

    checkEnd() {
      const left = this.world.alive();
      if (!left.includes(this.player)) this.state = 'lost';
      else if (left.length === 1) this.state = 'won';
      if (this.state !== 'playing') { this.endTick = this.world.tick; this.world.sound(this.state); }
    }

    // ---- spending points ----
    boostCost(s) { return 15 + 5 * this.boosts[s === undefined ? this.player : s]; }
    buy(id, s, discount) {
      if (s === undefined) s = this.player;
      const t = this.world.teams[s], cost = PERKS[id].cost / (discount || 1);
      if (t.perks[id] || t.points < cost) return false;
      t.points -= cost; t.perks[id] = true;
      this.world.log(`${SPECIES[s].name} evolve ${PERKS[id].name.toLowerCase()}`, s);
      if (s === this.player) this.world.sound('buy');
      return true;
    }
    boost(key, s, discount) {
      if (s === undefined) s = this.player;
      const t = this.world.teams[s], cost = this.boostCost(s) / (discount || 1), now = this.world.base[s][key];
      if (t.points < cost || now >= 10) return false;
      t.points -= cost; this.boosts[s]++;
      this.world.setBase(s, key, Math.min(10, now + 1));
      if (s === this.player) this.world.sound('buy');
      return true;
    }

    // ---- diplomacy. Returns a sentence to show the player. ----
    askAlliance(s) {
      const w = this.world, name = SPECIES[s].name;
      if (w.finalWar) return 'Too late for friends.';
      if (w.tick - this.asked < 600) return 'Wait a little before asking again.';
      this.asked = w.tick;
      const chance = (w.shareEnemy(this.player, s) ? 0.9 : 0.35) - (w.war(this.player, s) ? 0.2 : 0);
      if (w.rng() < chance) { w.ally(this.player, s); return `${name} accept.`; }
      return `${name} say no. Sharing an enemy helps.`;
    }

    // ---- rivals ----
    runRival(s, strength) {
      const w = this.world, t = w.teams[s], r = w.rng;
      // Shopping: save up for a mutation, or strengthen a stat.
      if (!t.want) { const left = Object.keys(PERKS).filter((k) => !t.perks[k]); t.want = left.length && r() < 0.65 ? left[Math.floor(r() * left.length)] : 'boost'; }
      const done = t.want === 'boost' ? this.boost(STATS[Math.floor(r() * 5)].key, s, strength) : this.buy(t.want, s, strength);
      if (done) t.want = null;
      // Orders: defend a nest under attack, else go for the nearest enemy nest.
      const mine = w.nests.filter((n) => n.owner === s), threat = mine.find((n) => n.progress > 0);
      const army = w.creatures.filter((c) => c.species === s);
      if (threat) { t.rally = { x: threat.x, y: threat.y }; return; }
      t.rally = null;
      if (army.length < 10) return;
      const targets = w.nests.filter((n) => n.owner !== s && (n.owner < 0 || w.war(s, n.owner)));
      const score = (n) => army.reduce((sum, c) => sum + w.dist(n, c), 0);
      if (targets.length && r() < 0.6) { const n = targets.reduce((a, b) => (score(a) < score(b) ? a : b)); t.rally = { x: n.x, y: n.y }; }
      else if (w.finalWar) { const foe = w.creatures.find((c) => c.species !== s); if (foe) t.rally = { x: foe.x, y: foe.y }; }
    }

    // ---- god powers ----
    canUse(id) { return this.state === 'playing' && this.energy >= POWERS[id].cost; }
    pay(id) { if (!this.canUse(id)) return false; this.energy -= POWERS[id].cost; this.uses[id]++; return true; }
  }

  Game.LEVELS = LEVELS; Game.MAX_ENERGY = MAX_ENERGY;
  Evo.Game = Game;
})(typeof window === 'undefined' ? globalThis : window);
