// Everything you might want to tune lives here.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});

  // The five stats. Every creature has its own value for each, from 1 to 10.
  Evo.STATS = [
    { key: 'forage', name: 'Food finding', does: 'sees further and gets more out of each meal' },
    { key: 'health', name: 'Health', does: 'takes more hits before dying' },
    { key: 'life', name: 'Lifespan', does: 'lives longer, burns energy slower and bites harder with age' },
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

  // Upgrades a species can buy with points in game mode.
  Evo.PERKS = {
    venom: { name: 'Venom', cost: 40, does: 'Bites keep hurting for a few seconds' },
    armor: { name: 'Armor', cost: 40, does: 'Take 30% less damage from bites' },
    pack: { name: 'Pack hunting', cost: 45, does: 'Bite harder with friends nearby, up to +50%' },
    camo: { name: 'Camouflage', cost: 35, does: 'Enemies only notice you up close' },
    split: { name: 'Splitting', cost: 60, does: 'Half of those killed in war split into two young' },
    thrift: { name: 'Slow burn', cost: 50, does: 'Burn 20% less energy' },
    frenzy: { name: 'Bloodlust', cost: 45, does: 'A kill restores full health' },
    immune: { name: 'Toxin proof', cost: 30, does: 'Toxic water and plague do nothing to you' },
  };

  Evo.ZONES = {
    desert: { name: 'Desert', speed: 1.15 },  // hardly any food, easy to cross
    jungle: { name: 'Jungle', speed: 0.75 },  // lots of food, slow going
    toxic: { name: 'Toxic', speed: 1 },       // hurts, but food is worth double
  };

  // How two species can stand with each other, from worst to best.
  Evo.RELATIONS = {
    war: { name: 'War', does: 'Creatures bite, nests can be captured' },
    ceasefire: { name: 'Ceasefire', does: 'No fighting for a while. If they still hate each other when it ends, war resumes' },
    neutral: { name: 'Neutral', does: 'No deal. Crowding around the same food can start a war' },
    peace: { name: 'Peace', does: 'A treaty: no wars over food while it lasts' },
    ally: { name: 'Allies', does: 'Join wars, share nests, and earn points from trade' },
  };

  // God powers. Costs apply in game mode; the sandbox is free.
  Evo.POWERS = {
    look: { name: 'Look', cost: 0, does: 'Click a creature to inspect it, drag to move around' },
    rally: { name: 'Rally', cost: 0, does: 'Call your species to a spot. Click the flag to cancel' },
    food: { name: 'Food', cost: 15, does: 'Drop a meal for whoever gets there first' },
    grab: { name: 'Grab', cost: 8, does: 'Drag a creature and let go to throw it' },
    rock: { name: 'Rock', cost: 10, does: 'Block the way for a while' },
    bolt: { name: 'Lightning', cost: 25, does: 'Hits everyone in the blast, yours too' },
    plague: { name: 'Plague', cost: 35, does: 'A sickness that spreads by touch' },
  };

  const A = ['Go', 'Mi', 'Za', 'Ru', 'Ke', 'Bo', 'Ti', 'Va', 'No', 'Lu', 'Dra', 'Shi', 'Pa', 'Oz', 'Fe', 'Gri'];
  const B = ['rak', 'lo', 'zu', 'mi', 'ven', 'dor', 'ka', 'ri', 'bex', 'na', 'th', 'gus', 'ly', 'mok', 'ra', 'pip'];
  Evo.makeName = (rng) => A[Math.floor(rng() * A.length)] + B[Math.floor(rng() * B.length)] + (rng() < 0.25 ? B[Math.floor(rng() * B.length)] : '');

  Evo.defaults = () => ({
    terrain: true,      // deserts, jungles, toxic water and nests
    boss: true,         // the Leviathan visits now and then
    alliances: true,
    player: -1,         // species led by a person, -1 in the sandbox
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
    maxHp: (s) => 64 + 10 * s.health,
    maxAge: (s) => 1200 + 380 * s.life,
    topSpeed: (s) => 0.7 + 0.2 * s.speed,
    bite: (s) => 3 + 2 * s.attack,
    radius: (s) => 6.6 + 0.4 * s.health,
    // Energy burned per tick just by existing. Every point in every stat costs something.
    upkeep: (s) => 0.02 + 0.0016 * (s.forage + s.health + s.life + s.speed + s.attack),
    thrift: (s) => 1.24 - 0.06 * s.life,    // long-lived creatures burn slower
    veteran: (age, s) => 1 + (age / 11000) * (s.life / 4), // experience: older creatures bite harder
    digest: (s) => 0.82 + 0.045 * s.forage, // good foragers get more out of each meal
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
