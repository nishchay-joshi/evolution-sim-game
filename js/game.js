// Game mode: you lead one species, rivals lead the others, last one standing wins.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});
  const { SPECIES, PERKS, POWERS, STATS, World } = Evo;
  const LEVELS = { easy: { name: 'Easy', rivals: 0.55 }, normal: { name: 'Normal', rivals: 0.9 }, hard: { name: 'Hard', rivals: 1.35 } };
  const GIFT = 10, TRIBUTE = 15;
  const MAX_ENERGY = 100, HUNGER_FROM = 9000, FINAL_WAR = 13000;

  class Game {
    constructor({ player, level, seed, tutorial }) {
      this.player = player; this.level = level || 'normal';
      this.world = new World({ player, rescue: false, crowding: 0.5, inheritLearned: true, startEach: 18, maxPop: 240 }, seed, Evo.STARTERS);
      this.energy = 60; this.state = 'playing'; this.boosts = SPECIES.map(() => 0); this.offer = null; this.nextOffer = 900;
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
      if (w.tick % 120 === 0) w.teams.forEach((t, s) => { if (w.count(s)) t.points += 1 + w.nests.filter((n) => n.owner === s).length + w.alliesOf(s).length; });
      this.updateOffers();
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
      w.finalWar = true; w.allies = []; w.pacts = []; this.offer = null; w.cfg.crowding = 0;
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

    // ---- diplomacy. Each returns a sentence to show the player. ----
    propose(s, type) { // ceasefire, peace or ally
      const w = this.world, name = SPECIES[s].name, a = w.answer(this.player, s, type);
      if (!a.yes) { w.shift(this.player, s, -2); return `${name} refuse: ${a.why}`; }
      w.setRelation(this.player, s, type);
      return `${name} accept`;
    }
    gift(s) {
      if (this.me.points < GIFT) return `A gift costs ${GIFT} points`;
      this.me.points -= GIFT; this.world.teams[s].points += GIFT; this.world.shift(this.player, s, 20);
      return `${SPECIES[s].name} are pleased`;
    }
    demand(s) {
      const w = this.world, t = w.teams[s], name = SPECIES[s].name, scared = w.count(s) < w.count(this.player) * 0.6;
      w.shift(this.player, s, -18);
      if (!scared) return `${name} are not afraid of you`;
      if (t.points < 1) return `${name} have nothing to give`;
      const pay = Math.min(TRIBUTE, Math.floor(t.points)); t.points -= pay; this.me.points += pay;
      return `${name} pay you ${pay} points`;
    }
    callToWar(s) {
      const w = this.world, name = SPECIES[s].name, foes = w.enemiesOf(this.player).filter((f) => !w.war(s, f));
      if (!foes.length) return 'You have no enemy they are not fighting already';
      const ok = foes.filter((f) => !w.allied(s, f));
      if (!ok.length) return `${name} will not fight their own ally`;
      if (w.mood[this.player][s] < 20) return `${name} do not like you enough`;
      w.shift(this.player, s, -10);
      ok.forEach((f) => w.declareWar(s, f, `to help ${SPECIES[this.player].name}`));
      return `${name} join your war`;
    }

    // Rivals come to you, too.
    updateOffers() {
      const w = this.world, me = this.player;
      if (this.offer && (w.tick > this.offer.until || !w.count(this.offer.from))) this.reply(false);
      if (this.offer || w.finalWar || w.tick < this.nextOffer) return;
      const mine = w.count(me), wishes = [];
      for (let s = 0; s < SPECIES.length; s++) {
        const n = w.count(s); if (s === me || !n) continue;
        const now = w.relation(me, s), name = SPECIES[s].name;
        const foe = w.enemiesOf(s).find((f) => f !== me && !w.war(me, f) && !w.allied(me, f) && w.count(f));
        if (now === 'war' && n < mine) wishes.push({ from: s, type: 'ceasefire', text: `${name} ask for a ceasefire` });
        if (now === 'ceasefire' && w.answer(me, s, 'peace').yes) wishes.push({ from: s, type: 'peace', text: `${name} offer a peace treaty` });
        if (now !== 'ally' && w.answer(me, s, 'ally').yes) wishes.push({ from: s, type: 'ally', text: `${name} want to be your allies` });
        if (now === 'neutral' && n > mine * 1.3) wishes.push({ from: s, type: 'tribute', text: `${name} demand ${TRIBUTE} points, or war` });
        if (now === 'ally' && foe !== undefined) wishes.push({ from: s, type: 'help', foe, text: `${name} ask you to join their war on ${SPECIES[foe].name}` });
      }
      if (!wishes.length) return;
      this.offer = Object.assign(wishes[Math.floor(w.rng() * wishes.length)], { until: w.tick + 900 });
      w.sound('offer');
    }
    reply(yes) {
      const o = this.offer, w = this.world, me = this.player; if (!o) return '';
      const name = SPECIES[o.from].name;
      if (yes && o.type === 'tribute' && this.me.points < TRIBUTE) return 'You do not have enough points';
      this.offer = null; this.nextOffer = w.tick + 900;
      if (yes) {
        if (o.type === 'tribute') { this.me.points -= TRIBUTE; w.teams[o.from].points += TRIBUTE; w.shift(me, o.from, 15); w.setRelation(me, o.from, 'peace'); return `You pay. ${name} promise peace`; }
        if (o.type === 'help') { w.declareWar(me, o.foe, `to help ${name}`); w.shift(me, o.from, 25); return `${name} will remember this`; }
        w.setRelation(me, o.from, o.type); w.shift(me, o.from, 10);
        return `Agreed with ${name}`;
      }
      if (o.type === 'tribute' && w.count(o.from) && w.relation(me, o.from) === 'neutral') { w.declareWar(o.from, me, 'over unpaid tribute'); return `${name} attack`; }
      w.shift(me, o.from, o.type === 'help' ? -20 : -5);
      return `You turn ${name} down`;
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

  Game.LEVELS = LEVELS; Game.MAX_ENERGY = MAX_ENERGY; Game.GIFT = GIFT; Game.TRIBUTE = TRIBUTE;
  Evo.Game = Game;
})(typeof window === 'undefined' ? globalThis : window);
