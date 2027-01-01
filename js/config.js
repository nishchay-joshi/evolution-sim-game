// Everything you might want to tune lives here.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});

  // The five stats. Every creature has its own value for each, from 1 to 10.
  Evo.STATS = [
    { key: 'forage', name: 'Food finding', does: 'sees food and enemies from further away' },
    { key: 'health', name: 'Health', does: 'takes more hits before dying' },
    { key: 'life', name: 'Lifespan', does: 'lives longer before old age' },
    { key: 'speed', name: 'Speed', does: 'moves faster, burns more energy' },
    { key: 'attack', name: 'Attack', does: 'bites harder in a war' },
  ];

  // Each species starts with one strong stat and the same total of 25 points.
  Evo.SPECIES = [
    { name: 'Seekers', color: '#ffd23f', base: { forage: 9, health: 4, life: 4, speed: 4, attack: 4 } },
    { name: 'Boulders', color: '#f4f1ff', base: { forage: 4, health: 9, life: 4, speed: 4, attack: 4 } },
    { name: 'Elders', color: '#c9a2ff', base: { forage: 4, health: 4, life: 9, speed: 4, attack: 4 } },
    { name: 'Darters', color: '#9be564', base: { forage: 4, health: 4, life: 4, speed: 9, attack: 4 } },
    { name: 'Fangs', color: '#ff7a66', base: { forage: 4, health: 4, life: 4, speed: 4, attack: 9 } },
  ];

  Evo.defaults = () => ({
    width: 1200,
    height: 750,
    startEach: 16,
    maxPop: 220,
    foodRate: 0.6,      // food items spawned per tick
    maxFood: 380,
    foodEnergy: 25,
    crowding: 1,        // how much harder life gets for a species that dominates (disease, competition)
    mutation: 1,        // 0 = perfect copies, 3 = chaos
    learning: true,     // creatures learn during their own life (RL)
    inheritLearned: false, // true: kids get the trained brain. false: the brain the parent was born with
    autoWars: true,
    rescue: true,       // bring extinct species back
    weights: { forage: 1, health: 1, life: 1, speed: 1, attack: 1 },
  });

  // What a stat value means in the world.
  Evo.trait = {
    vision: (s) => 50 + 15 * s.forage,
    maxHp: (s) => 40 + 16 * s.health,
    maxAge: (s) => 1200 + 380 * s.life,
    topSpeed: (s) => 0.7 + 0.2 * s.speed,
    bite: (s) => 3 + 2 * s.attack,
    radius: (s) => 6 + 0.55 * s.health,
    // Energy burned per tick just by existing. Every point in every stat costs something.
    upkeep: (s) => 0.02 + 0.0016 * (s.forage + s.health + s.life + s.speed + s.attack),
  };

  // Power rating, 10 to 100: the weighted average of all five stats, times 10.
  Evo.rating = function (stats, w) {
    let sum = 0, total = 0;
    for (const { key } of Evo.STATS) { sum += w[key] * stats[key]; total += w[key]; }
    return total > 0 ? (10 * sum) / total : 0;
  };

  // Small seeded random generator, so the same seed replays the same world.
  Evo.makeRng = function (seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(6.283185307 * next());
    return next;
  };
})(typeof window === 'undefined' ? globalThis : window);
