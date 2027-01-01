// A hands-on tutorial. Each step waits until you have really done the thing.
(function (root) {
  const Evo = (root.Evo = root.Evo || {});

  // ui: { tab(), picked() } tells the tutorial what the player has open.
  Evo.Tutorial = class {
    constructor(game, ui) {
      this.game = game; this.ui = ui; this.at = 0;
      const w = game.world, me = game.player, home = w.nests.find((n) => n.owner === me);
      const inward = Math.atan2(w.cfg.height / 2 - home.y, w.cfg.width / 2 - home.x);
      const spot = { x: home.x + Math.cos(inward) * 150, y: home.y + Math.sin(inward) * 150, r: 70 };
      const closest = (list) => list.reduce((a, b) => (!a || w.dist(home, b) < w.dist(home, a) ? b : a), null);
      const mine = (p, r) => w.near(p.x, p.y, r).filter((c) => c.species === me).length;
      const rival = () => { const c = closest(w.creatures.filter((o) => o.species !== me)); return c && { x: c.x, y: c.y, r: 30 }; };
      const power = (id) => `#powers [data-k="${id}"]`;
      const inTab = (id, target) => (ui.tab() === id ? target : `#tabs [data-tab="${id}"]`);

      this.steps = [
        { title: 'This is your species', text: 'The creatures with a white ring are yours. They eat, breed and fight by themselves. Your job is to guide them.', mark: () => ({ x: home.x, y: home.y, r: 75 }) },
        { title: 'Meet one of them', text: 'Press Look, then click one of your creatures. Its stats, family and brain open on the right.', target: () => power('look'), done: () => ui.picked() && ui.picked().species === me },
        { title: 'Give an order', text: 'Press Rally, then click the marked circle. Your species will swim there.', target: () => power('rally'), mark: () => spot, done: () => { const r = game.me.rally; return r && w.dist(r, spot) < 90 && mine(spot, 110) >= 5; } },
        { title: 'Feed them', text: 'God powers use the yellow energy bar, which refills by itself. Press Food and drop some on your creatures. Well-fed creatures have kids.', target: () => power('food'), before: () => { game.me.rally = null; }, done: () => game.uses.food > 0 },
        { title: 'Throw a rival', text: 'Press Grab. Then drag the marked rival and let go while moving to throw it.', target: () => power('grab'), mark: rival, done: () => game.uses.grab > 0 && !w.creatures.some((c) => c.held) },
        { title: 'Strike with lightning', text: 'Press Lightning and click the marked rival. It hits everyone in the blast, so keep your own species clear.', target: () => power('bolt'), mark: rival, done: () => game.uses.bolt > 0 },
        { title: 'Evolve', text: 'Births, kills and nests earn points. Here are 60 to spend. Open Mutate and buy any mutation.', target: () => inTab('perks', '#perks'), before: () => { game.me.points = Math.max(60, game.me.points); }, done: () => Object.keys(game.me.perks).length > 0 },
        { title: 'Start a war', text: 'Creatures only bite during a war. Open Diplomacy, pick a rival and declare war. That is also where you ask for peace or an alliance: a tick means they would say yes.', target: () => inTab('rivals', '#rivals'), done: () => w.wars.some((x) => x.a === me || x.b === me) },
        { title: 'Take their nest', text: 'Nests heal you and hatch young. Press Rally and click the marked nest. You capture it by outnumbering its defenders.', target: () => power('rally'),
          mark: () => { const n = closest(w.nests.filter((o) => o.owner !== me && (o.owner < 0 || w.war(me, o.owner)))); return n && { x: n.x, y: n.y, r: 66 }; },
          done: () => w.nests.filter((n) => n.owner === me).length > 1 },
        { title: 'You are ready', text: 'In a real match the last species alive wins. Food runs low later on, then a final war begins. Watch out for the Leviathan: it eats anyone.', last: true },
      ];
    }
    get step() { return this.steps[this.at]; }
    get mark() { return this.step.mark ? this.step.mark() : null; }
    next() { if (this.at < this.steps.length - 1) { this.at++; if (this.step.before) this.step.before(); } }
    // True when the current step was just completed.
    check() { if (!this.step.done || !this.step.done()) return false; this.next(); return true; }
  };
})(typeof window === 'undefined' ? globalThis : window);
