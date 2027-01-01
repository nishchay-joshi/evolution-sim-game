const test = require('node:test');
const assert = require('node:assert');
require('../js/config.js'); require('../js/brain.js'); require('../js/world.js');
const run = (w, n) => { for (let i = 0; i < n; i++) w.step(); return w; };

test('rating is the weighted average of all five stats, times 10', () => {
  const s = { forage: 9, health: 4, life: 4, speed: 4, attack: 4 };
  assert.equal(Evo.rating(s, { forage: 1, health: 1, life: 1, speed: 1, attack: 1 }), 50);
  assert.equal(Evo.rating(s, { forage: 2, health: 0, life: 0, speed: 0, attack: 0 }), 90);
  assert.equal(Evo.rating(s, { forage: 0, health: 0, life: 0, speed: 0, attack: 0 }), 0);
});

test('every species starts with one strong stat and equal totals', () => {
  for (const s of Evo.SPECIES) {
    const v = Object.values(s.base);
    assert.equal(v.reduce((a, b) => a + b), 25);
    assert.equal(v.filter((x) => x === 9).length, 1);
  }
});

test('each stat changes the thing it says it changes', () => {
  const t = Evo.trait, lo = { forage: 2, health: 2, life: 2, speed: 2, attack: 2 };
  for (const [key, fn] of [['forage', t.vision], ['health', t.maxHp], ['life', t.maxAge], ['speed', t.topSpeed], ['attack', t.bite]])
    assert.ok(fn({ ...lo, [key]: 9 }) > fn(lo), key);
});

test('same seed, same world', () => {
  const a = run(new Evo.World({}, 7), 1500), b = run(new Evo.World({}, 7), 1500);
  assert.deepEqual(a.totals, b.totals);
  assert.equal(a.creatures[0].x, b.creatures[0].x);
});

test('nobody is killed without a war, and wars do kill', () => {
  const calm = run(new Evo.World({ autoWars: false }, 3), 3000);
  assert.equal(calm.totals.killed, 0);
  const w = new Evo.World({ autoWars: false }, 3);
  assert.ok(w.declareWar(0, 4));
  assert.equal(w.declareWar(4, 0), false, 'already at war');
  w.wars[0].until = Infinity;
  run(w, 4000);
  assert.ok(w.totals.killed > 0);
});

test('moving a stat slider shifts living creatures', () => {
  const w = new Evo.World({}, 2), before = w.averages(1).speed;
  w.setBase(1, 'speed', 7);
  assert.ok(Math.abs(w.averages(1).speed - before - 3) < 0.3);
});

test('extinct species come back only when rescue is on', () => {
  for (const rescue of [true, false]) {
    const w = new Evo.World({ rescue, autoWars: false }, 5);
    w.creatures = w.creatures.filter((c) => c.species !== 2);
    run(w, 480);
    assert.equal(w.count(2) > 0, rescue);
  }
});

test('learning changes a brain during life, and turning it off does not', () => {
  for (const learning of [true, false]) {
    const w = new Evo.World({ learning }, 4), c = w.creatures[0];
    run(w, 200);
    const moved = c.brain.w2.some((v, i) => v !== c.brain.born2[i]);
    assert.equal(moved, learning);
  }
});

test('long run stays healthy: no NaN, population under control', () => {
  const w = run(new Evo.World({}, 11), 8000);
  assert.ok(w.creatures.length > 10 && w.creatures.length <= 260);
  for (const c of w.creatures) assert.ok(Number.isFinite(c.x + c.energy + c.hp + c.brain.w1[0] + c.brain.v[0]));
});
