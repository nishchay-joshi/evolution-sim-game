// Does learning actually help? Run: npm run compare
require('../js/config.js'); require('../js/brain.js'); require('../js/world.js');
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

// 1. One lifetime, no evolution: immortal creatures with random brains. Food eaten early vs late.
function lifetime(learning, seed) {
  const w = new Evo.World({ learning, autoWars: false, maxPop: 0, foodRate: 3, crowding: 0, terrain: false, boss: false }, seed);
  const run = (n) => { const from = w.totals.eaten; for (let i = 0; i < n; i++) { for (const c of w.creatures) { c.age = 0; c.energy = 100; } w.step(); } return w.totals.eaten - from; };
  const early = run(1000); run(3000); return [early, run(1000)];
}
// 2. Full evolution: food needed is fixed, so count how many creatures get by on it (tick 2000 to 12000).
function evolve(opts, seed) {
  const w = new Evo.World(opts, seed); const pop = []; let starved = 0;
  for (let i = 0; i < 12000; i++) { w.step(); if (i === 2000) starved = w.totals.starved; if (i > 2000 && i % 50 === 0) pop.push(w.creatures.length); }
  return [avg(pop), w.totals.starved - starved];
}
for (const learning of [false, true]) {
  const r = SEEDS.map((s) => lifetime(learning, s));
  console.log(`One lifetime, learning ${learning ? 'on ' : 'off'}: food per 1000 ticks goes from ${avg(r.map((x) => x[0])).toFixed(0)} to ${avg(r.map((x) => x[1])).toFixed(0)}`);
}
for (const [name, o] of [['evolution only', { learning: false }], ['evolution + RL', { learning: true }], ['evolution + RL, kids inherit learning', { learning: true, inheritLearned: true }]]) {
  const r = SEEDS.slice(0, 5).map((s) => evolve(o, s));
  console.log(`${name}: average population ${avg(r.map((x) => x[0])).toFixed(0)}, starved ${avg(r.map((x) => x[1])).toFixed(0)}`);
}
