const test = require('node:test');
const assert = require('node:assert');
for (const f of ['config', 'brain', 'world', 'starters', 'game']) require(`../js/${f}.js`);
const { World, Game } = Evo;
const newGame = (o) => new Game(Object.assign({ player: 0, level: 'normal', seed: 1 }, o));

test('mutations cost points, work once, and never go into debt', () => {
  const g = newGame(); g.me.points = 45;
  assert.ok(g.buy('venom')); assert.equal(g.me.points, 5);
  assert.equal(g.buy('venom'), false); assert.equal(g.buy('armor'), false); assert.equal(g.me.points, 5);
});
test('strengthening a stat gets pricier and stops at 10', () => {
  const g = newGame(); g.me.points = 1000;
  assert.ok(g.boost('forage')); assert.equal(g.world.base[0].forage, 10);
  assert.equal(g.boostCost(), 20); assert.equal(g.boost('forage'), false);
});
test('powers need god energy, which refills', () => {
  const g = newGame(); g.energy = 20;
  assert.equal(g.pay('bolt'), false); assert.ok(g.pay('food')); assert.equal(g.energy, 5);
  for (let i = 0; i < 300; i++) g.step();
  assert.ok(g.energy > 20);
});
test('you lose when your species dies out and win when only it is left', () => {
  const a = newGame(); a.world.creatures = a.world.creatures.filter((c) => c.species !== 0);
  const b = newGame(); b.world.creatures = b.world.creatures.filter((c) => c.species === 0);
  for (let i = 0; i < 10; i++) { a.step(); b.step(); }
  assert.equal(a.state, 'lost'); assert.equal(b.state, 'won');
});
test('every match ends', () => {
  const g = newGame({ seed: 5 });
  while (g.state === 'playing' && g.world.tick < 40000) g.step();
  assert.notEqual(g.state, 'playing');
});
test('a nest is captured only by an enemy at war', () => {
  const w = new World({ autoWars: false, boss: false, alliances: false }, 2), nest = w.nests[1];
  const siege = (ticks) => { for (let i = 0; i < ticks; i++) { w.creatures = w.creatures.filter((c) => c.species !== 1 || w.dist(nest, c) > 90); for (const c of w.creatures) if (c.species === 0) { c.x = nest.x; c.y = nest.y; c.energy = 100; } w.step(); } };
  siege(200); assert.equal(nest.owner, 1);
  w.declareWar(0, 1); siege(200); assert.equal(nest.owner, 0);
});
test('allies do not fight, and attacking one is a betrayal', () => {
  const w = new World({ autoWars: false }, 2);
  w.declareWar(0, 1); assert.ok(w.setRelation(0, 1, 'ally')); assert.equal(w.war(0, 1), undefined);
  w.declareWar(0, 1); assert.equal(w.allied(0, 1), undefined); assert.ok(w.teams[0].ambush > w.tick);
});
test('ceasefire pauses a war, and hatred restarts it', () => {
  const w = new World({ boss: false, alliances: false }, 2);
  w.declareWar(0, 1); w.setRelation(0, 1, 'ceasefire');
  assert.equal(w.relation(0, 1), 'ceasefire');
  w.shift(0, 1, -200); w.pacts[0].until = w.tick + 10;
  for (let i = 0; i < 40; i++) w.step();
  assert.equal(w.relation(0, 1), 'war');
});
test('gifts win friends, friends become allies, betrayal upsets everyone', () => {
  const g = newGame(), w = g.world; g.me.points = 100;
  assert.match(g.propose(1, 'ally'), /refuse/);
  g.gift(1); g.gift(1); assert.equal(g.me.points, 80);
  assert.match(g.propose(1, 'ally'), /accept/); assert.equal(w.relation(0, 1), 'ally');
  const before = w.mood[0][2]; w.declareWar(0, 1);
  assert.ok(w.mood[0][2] < before); assert.match(g.propose(1, 'ally'), /refuse/);
});
test('refusing tribute means war, paying means peace', () => {
  for (const pay of [true, false]) {
    const g = newGame(); g.me.points = 20;
    g.offer = { from: 2, type: 'tribute', text: '', until: 1e9 }; g.reply(pay);
    assert.equal(g.world.relation(0, 2), pay ? 'peace' : 'war'); assert.equal(g.me.points, pay ? 5 : 20);
  }
});
test('kills, losses and killers are recorded, and the dead stay in the ranking', () => {
  const w = new World({ boss: false }, 3), a = w.creatures.find((c) => c.species === 0), b = w.creatures.find((c) => c.species === 1);
  b.kids = 1; w.kill(a, b); w.sweep();
  assert.equal(a.kills, 1); assert.equal(b.killer.name, a.name); assert.equal(w.teams[1].lost, 1);
  assert.equal(w.ranking('kills', -1)[0], a); assert.ok(w.ranking('kids', 1).includes(b));
});
test('lightning hurts only what is close, and the Leviathan pays out', () => {
  const w = new World({ boss: false }, 3), c = w.creatures[0], far = w.creatures.find((o) => w.dist(c, o) > 200), hp = far.hp;
  w.bolt(c.x, c.y); assert.ok(c.dead || c.hp < w.maxHp(c)); assert.equal(far.hp, hp);
  w.callBoss(); w.hitBoss(99999, 2); assert.equal(w.boss, null); assert.equal(w.teams[2].points, 60);
});
test('tutorial: every step can be completed, in order', () => {
  require('../js/tutorial.js');
  let tab = 'perks', picked = null;
  const g = newGame({ tutorial: true, level: 'easy' }), w = g.world, t = new Evo.Tutorial(g, { tab: () => tab, picked: () => picked });
  const run = (n) => { for (let i = 0; i < n; i++) { g.step(); t.check(); } };
  const expect = (title) => assert.equal(t.step.title, title);
  run(100); expect('This is your species'); t.next();
  picked = w.creatures.find((c) => c.species === 0); run(1); expect('Give an order');
  g.me.rally = t.mark; run(900); expect('Feed them');
  g.pay('food'); run(1); expect('Throw a rival'); assert.ok(t.mark);
  g.pay('grab'); run(1); expect('Strike with lightning');
  g.pay('bolt'); run(1); expect('Evolve'); assert.ok(g.me.points >= 60);
  g.buy('venom'); run(1); expect('Start a war');
  const foe = w.nests.find((n) => n.owner !== 0).owner; w.declareWar(0, foe); run(1); expect('Take their nest');
  g.me.rally = t.mark; run(3000); expect('You are ready');
  assert.equal(g.state, 'playing');
});
