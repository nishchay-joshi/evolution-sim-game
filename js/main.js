// Controls, game loop and everything around the tank.
(function () {
  const { STATS, SPECIES, World } = Evo;
  const $ = (id) => document.getElementById(id);
  const KEY = 'evolution-sim';
  const WORLD_SLIDERS = [
    ['foodRate', 'Food', 0.1, 2, 0.1], ['mutation', 'Mutation', 0, 3, 0.1], ['crowding', 'Crowding', 0, 3, 0.1], ['maxPop', 'Max creatures', 50, 400, 10],
  ];
  const CHECKS = ['autoWars', 'learning', 'inheritLearned', 'rescue'];

  // ---- settings, remembered between visits ----
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage blocked: use defaults */ }
  let cfg = Object.assign(Evo.defaults(), saved.cfg);
  let bases = saved.bases || SPECIES.map((s) => Object.assign({}, s.base));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cfg, bases })); } catch (e) { /* fine */ } };

  let world, history, picked = null, open = 0, playing = true, speed = 1;

  function newWorld() {
    world = new World(cfg, Date.now());
    cfg = world.cfg; // share one object, so sliders act on the running world
    bases.forEach((b, s) => STATS.forEach(({ key }) => { if (b[key] !== world.base[s][key]) world.setBase(s, key, b[key]); }));
    for (const c of world.creatures) c.hp = Evo.trait.maxHp(c.stats);
    bases = world.base;
    history = []; picked = null;
    world.log('A new world: everyone starts with a random brain');
    refresh();
  }

  // ---- build the controls ----
  const slide = (id, label, min, max, step, value, tint, tip) =>
    `<label class="slide" title="${tip || ''}" style="${tint ? `--tint:${tint}` : ''}"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output>${value}</output></label>`;
  const onSlide = (box, fn) => box.addEventListener('input', (e) => {
    if (e.target.type !== 'range') return;
    e.target.nextElementSibling.value = e.target.value;
    fn(e.target.id, Number(e.target.value)); save(); refresh();
  });

  function buildSpecies() {
    $('species').innerHTML = SPECIES.map((s, i) => `
      <button class="kind" data-i="${i}" aria-expanded="${i === open}"><canvas></canvas><span>${s.name}</span><small></small><b title="Power rating"></b></button>
      ${i === open ? `<div class="stats">${STATS.map((t) => slide(`stat-${t.key}`, t.name, 1, 10, 0.5, bases[i][t.key], s.color, `Higher ${t.name.toLowerCase()}: ${t.does}`)).join('')}<p class="now"></p></div>` : ''}`).join('');
    document.querySelectorAll('.kind canvas').forEach((c, i) => Evo.drawIcon(c, i));
    refresh();
  }
  $('species').addEventListener('click', (e) => { const b = e.target.closest('.kind'); if (!b) return; const i = Number(b.dataset.i); open = open === i ? -1 : i; buildSpecies(); });
  onSlide($('species'), (id, v) => world.setBase(open, id.slice(5), v));

  function buildSettings() {
    $('weights').innerHTML = STATS.map((t) => slide(`w-${t.key}`, t.name, 0, 5, 0.5, cfg.weights[t.key])).join('');
    $('sliders').innerHTML = WORLD_SLIDERS.map(([k, n, a, b, s]) => slide(`set-${k}`, n, a, b, s, cfg[k])).join('');
    CHECKS.forEach((k) => { $(k).checked = cfg[k]; });
  }
  onSlide($('weights'), (id, v) => { cfg.weights[id.slice(2)] = v; });
  onSlide($('sliders'), (id, v) => { cfg[id.slice(4)] = v; });
  CHECKS.forEach((k) => $(k).addEventListener('change', (e) => { cfg[k] = e.target.checked; save(); }));

  const options = SPECIES.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');
  $('warA').innerHTML = $('warB').innerHTML = options; $('warA').value = 4; $('warB').value = 1;
  $('declare').onclick = () => { world.declareWar(Number($('warA').value), Number($('warB').value), 'on your orders'); refresh(); };
  $('wars').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const w = world.war(Number(b.dataset.a), Number(b.dataset.b)); if (w) world.makePeace(w); refresh(); } });
  $('ice').onclick = () => { world.iceAge(); refresh(); };
  $('plague').onclick = () => { world.plague(); refresh(); };
  $('restart').onclick = newWorld;
  $('defaults').onclick = () => { cfg = Evo.defaults(); bases = SPECIES.map((s) => Object.assign({}, s.base)); newWorld(); save(); buildSettings(); buildSpecies(); };
  $('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', playing); };
  const SPEEDS = [1, 4, 16];
  const showSpeeds = () => { $('speeds').innerHTML = SPEEDS.map((n) => `<button data-n="${n}" aria-pressed="${n === speed}">${n}x</button>`).join(''); };
  $('speeds').addEventListener('click', (e) => { const n = Number(e.target.dataset.n); if (n) { speed = n; showSpeeds(); } });

  $('world').addEventListener('click', (e) => {
    const b = $('world').getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * cfg.width, y = ((e.clientY - b.top) / b.height) * cfg.height;
    let best = null, bd = 30;
    for (const c of world.creatures) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } }
    picked = best; $('inspect').innerHTML = ''; refresh();
  });

  // ---- text that follows the simulation ----
  const at = (t) => t.toLocaleString();
  let lastLog = '';
  function refresh() {
    const rows = document.querySelectorAll('.kind'), W = cfg.weights;
    rows.forEach((row, i) => {
      const a = world.averages(i);
      row.querySelector('small').textContent = a.n ? `${a.n} alive` : 'extinct';
      row.querySelector('b').textContent = Evo.rating(a, W).toFixed(0);
      if (i === open) document.querySelector('.now').textContent = 'Evolved average now: ' + STATS.map((t) => `${t.name.toLowerCase()} ${a[t.key].toFixed(1)}`).join(', ');
    });
    const total = STATS.reduce((s, t) => s + W[t.key], 0);
    $('formula').textContent = total ? `Rating = 10 × (${STATS.filter((t) => W[t.key]).map((t) => `${W[t.key]} × ${t.name.toLowerCase()}`).join(' + ')}) ÷ ${total}` : 'All weights are zero, so everyone is rated 0.';
    $('clock').textContent = `Tick ${at(world.tick)}, ${world.creatures.length} alive, generation ${world.creatures.reduce((m, c) => Math.max(m, c.gen), 0)}`;

    const wars = world.wars.map((w) => `<div class="war"><span>${SPECIES[w.a].name} vs ${SPECIES[w.b].name}<br><span class="now">Lost ${w.dead[0]} and ${w.dead[1]}</span></span><button data-a="${w.a}" data-b="${w.b}">Make peace</button></div>`).join('') || '<p class="hint">No wars right now.</p>';
    if ($('wars').dataset.html !== wars) { $('wars').innerHTML = wars; $('wars').dataset.html = wars; }
    const banner = world.wars.map((w) => `<span>War: ${SPECIES[w.a].name} vs ${SPECIES[w.b].name}</span>`).join('') + (world.tick < world.iceUntil ? '<span class="ice">Ice age</span>' : '');
    if ($('banner').dataset.html !== banner) { $('banner').innerHTML = banner; $('banner').dataset.html = banner; }

    $('inspect').hidden = !picked; $('log').hidden = !!picked;
    $('sideTitle').textContent = picked ? `${SPECIES[picked.species].name} #${picked.id}` : "What's happening";
    if (picked) inspect(picked);
    else {
      const log = world.events.slice().reverse().map((e) => `<li><time>${at(e.tick)}</time>${e.text}</li>`).join('');
      if (log !== lastLog) { $('log').innerHTML = log; lastLog = log; }
    }
  }

  function inspect(c) {
    const box = $('inspect');
    if (!box.firstChild) box.innerHTML = '<dl></dl><canvas aria-label="What this creature\'s brain is doing right now"></canvas><div class="row"><button id="back">Back to events</button></div>';
    const how = { starved: 'Starved', old: 'Died of old age', killed: 'Killed in war' };
    const facts = [['Rating', world.rating(c).toFixed(0)], ['Generation', c.gen], ['Energy', Math.max(0, c.energy).toFixed(0)], ['HP', `${Math.max(0, c.hp).toFixed(0)} / ${Evo.trait.maxHp(c.stats).toFixed(0)}`],
      ['Eaten', c.eaten], ['Kids', c.kids], ['Kills', c.kills], ['Age', c.dead ? how[c.how] || 'Died in the plague' : `${c.age} / ${Evo.trait.maxAge(c.stats).toFixed(0)}`]].concat(STATS.map((t) => [t.name, c.stats[t.key].toFixed(1)]));
    box.querySelector('dl').innerHTML = facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    Evo.drawBrain(box.querySelector('canvas'), c.brain);
  }
  $('inspect').addEventListener('click', (e) => { if (e.target.id === 'back') { picked = null; refresh(); } });

  // ---- loop: fixed 60 ticks per second times speed, whatever the screen's refresh rate ----
  let last = 0, owed = 0, lastText = 0;
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    if (playing) {
      owed += (dt * 60 * speed) / 1000;
      const stop = performance.now() + 24; // never let fast-forward freeze the page
      while (owed >= 1 && performance.now() < stop) {
        world.step(); owed--;
        if (world.tick % 30 === 0) {
          history.push({ tick: world.tick, n: SPECIES.map((_, s) => world.count(s)), war: world.wars.length > 0 });
          if (history.length > 600) history = history.filter((_, i) => i % 2 === 1); // thin out, keep the whole story
        }
      }
      if (owed >= 1) owed = 0;
    }
    Evo.drawWorld($('world'), world, picked);
    if (now - lastText > 200) { lastText = now; refresh(); Evo.drawChart($('chart'), history); }
    requestAnimationFrame(frame);
  }

  newWorld(); buildSettings(); buildSpecies(); showSpeeds();
  requestAnimationFrame(frame);
})();
