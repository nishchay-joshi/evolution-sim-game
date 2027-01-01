// Evolves brains in the sandbox and saves good ones to js/starters.js for game mode. Run: npm run train
require('../js/config.js'); require('../js/brain.js'); require('../js/world.js');
const pool = [];
for (let seed = 1; seed <= 6; seed++) {
  const w = new Evo.World({ inheritLearned: true }, seed);
  for (let i = 0; i < 14000; i++) w.step();
  const top = w.creatures.filter((c) => c.age > 600).sort((a, b) => b.eaten / b.age - a.eaten / a.age).slice(0, 3);
  pool.push(...top.map((c) => c.brain));
}
const round = (a) => Array.from(a, (v) => Math.round(v * 1000) / 1000);
const data = pool.map((b) => ({ w1: round(b.w1), w2: round(b.w2), lr: round([b.lr * 1000])[0] / 1000 }));
require('fs').writeFileSync(require('path').join(__dirname, '../js/starters.js'),
  '// Made by tools/train.js. Brains that already know how to find food.\n(typeof window === \'undefined\' ? globalThis : window).Evo.STARTERS = [\n' + data.map((d) => '  ' + JSON.stringify(d)).join(',\n') + ',\n];\n');
console.log('saved', data.length, 'brains');
