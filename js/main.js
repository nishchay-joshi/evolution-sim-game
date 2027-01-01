// Screens, controls and the game loop.
(function () {
  const { STATS, SPECIES, PERKS, POWERS, World, Game, Tutorial, RELATIONS, sound } = Evo;
  const $ = (id) => document.getElementById(id);
  const KEY = 'evolution-sim';
  const WORLD_SLIDERS = [
    ['foodRate', 'Food', 0.1, 2, 0.1], ['mutation', 'Mutation', 0, 3, 0.1], ['crowding', 'Crowding', 0, 3, 0.1], ['maxPop', 'Max creatures', 50, 400, 10],
  ];
  const CHECKS = ['autoWars', 'alliances', 'learning', 'inheritLearned', 'terrain', 'boss', 'rescue'];
  const TABS = {
    game: [['perks', 'Mutate'], ['stats', 'Boost'], ['rivals', 'Diplomacy'], ['ranking', 'Stats'], ['activity', 'Activity']],
    sandbox: [['species', 'Species'], ['rules', 'Rules'], ['war', 'Diplomacy'], ['world', 'World'], ['ranking', 'Stats'], ['activity', 'Activity']],
  };
  const RANGE = { food: 30, rock: 24, bolt: 48, plague: 70, grab: 26 };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- remembered between visits ----
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage blocked: use defaults */ }
  let cfg = Object.assign(Evo.defaults(), saved.cfg, { player: -1 });
  let bases = saved.bases || SPECIES.map((s) => Object.assign({}, s.base));
  const wins = saved.wins || {};
  let pick = saved.pick || 0, level = Game.LEVELS[saved.level] ? saved.level : 'easy';
  let taught = !!saved.taught; // has finished the tutorial once
  sound.on = saved.sound !== false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cfg, bases, wins, pick, level, taught, sound: sound.on })); } catch (e) { /* fine */ } };

  let world, game = null, lesson = null, tab = '', history = [], picked = null, follow = false, open = 0, playing = true, speed = 1, tool = 'look';
  let shake = 0, slowUntil = 0, cursor = null, held = null, drag = null;
  let rival = 0, duo = [1, 4], rankSort = 'kills'; // what is open in Diplomacy and Stats
  const cam = { x: 600, y: 375, z: 1 };

  // ---- tabs, so everything fits on one screen ----
  const drawIcons = () => document.querySelectorAll('canvas[data-icon]').forEach((c) => Evo.drawIcon(c, Number(c.dataset.icon)));
  function showTab(id) {
    tab = id;
    document.querySelectorAll('[data-page]').forEach((p) => { p.hidden = p.dataset.page !== id; });
    document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === id));
    drawIcons();
    Evo.drawChart($('chart'), history);
  }
  $('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { showTab(b.dataset.tab); refresh(); } };
  addEventListener('resize', drawIcons);

  // ---- starting and ending ----
  function reset() {
    history = []; picked = null; follow = false; held = null; drag = null; shake = 0; slowUntil = 0; lastLog = '';
    cam.z = 1; aimCamera(600, 375); setTool('look'); setPlaying(true);
    $('mine').hidden = $('energy').hidden = !game;
    $('end').hidden = true; $('coach').hidden = !lesson;
    const list = game ? TABS.game : TABS.sandbox;
    $('tabs').innerHTML = list.map(([k, n]) => `<button role="tab" data-tab="${k}">${n}</button>`).join('');
    showTab(list[0][0]);
  }
  function newSandbox() {
    game = null; lesson = null;
    world = new World(cfg, Date.now());
    cfg = world.cfg; // share one object, so sliders act on the running world
    bases.forEach((b, s) => STATS.forEach(({ key }) => { if (b[key] !== world.base[s][key]) world.setBase(s, key, b[key]); }));
    for (const c of world.creatures) c.hp = world.maxHp(c);
    bases = world.base;
    world.log('A new world: everyone starts with a random brain');
    reset(); buildSettings(); buildSpecies();
  }
  function newTutorial() { newGame(true); }
  function newGame(tutorial) {
    tutorial = tutorial === true; // also called by click handlers, which pass an event
    sound.wake(); save();
    game = new Game({ player: pick, level: tutorial ? 'easy' : level, seed: Date.now(), tutorial });
    world = game.world;
    lesson = tutorial ? new Tutorial(game, { tab: () => tab, picked: () => picked }) : null;
    $('start').hidden = true;
    speed = 1; showSpeeds(); reset(); $('end').hidden = true; setTool(tutorial ? 'look' : 'rally'); buildGame(); refresh();
  }
  function endGame() {
    const won = game.state === 'won', you = SPECIES[pick].name, t = game.me, l = world.legend;
    if (won) { wins[game.level] = (wins[game.level] || 0) + 1; save(); }
    $('endTitle').textContent = won ? `${you} rule the world` : `${you} are extinct`;
    $('endText').textContent = won ? 'Every rival is gone.' : `Still alive: ${world.alive().map((s) => SPECIES[s].name).join(', ') || 'nobody'}.`;
    const facts = [['Ticks survived', world.tick.toLocaleString()], ['Your kills', t.kills], ['Your births', t.births], ['Biggest population', t.peak], ['Deadliest creature', l ? `${l.name}, ${l.kills} kills` : 'None']];
    $('endFacts').innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('end').hidden = false; $('again').focus();
  }
  function showMenu() { $('end').hidden = true; $('start').hidden = false; buildMenu(); ($('resume').hidden ? $('go') : $('resume')).focus(); }

  function buildMenu() {
    $('picks').innerHTML = SPECIES.map((s, i) => `<button role="radio" aria-checked="${i === pick}" data-i="${i}"><canvas data-icon="${i}"></canvas>${s.name}<small>Best at ${STATS.find((t) => s.base[t.key] === 9).name.toLowerCase()}</small></button>`).join('');
    drawIcons();
    $('levels').innerHTML = Object.entries(Game.LEVELS).map(([k, l]) => `<button data-k="${k}" aria-pressed="${k === level}">${l.name}</button>`).join('');
    const won = Object.entries(wins).map(([k, n]) => `${n} on ${Game.LEVELS[k].name}`).join(', ');
    const live = !!game && game.state === 'playing'; // a match is waiting behind the menu
    $('resume').hidden = !live; $('resume').textContent = lesson ? 'Resume tutorial' : 'Resume';
    $('go').textContent = live && !lesson ? 'New game' : 'Start game';
    $('go').classList.toggle('hot', !live && taught); $('learn').classList.toggle('hot', !live && !taught);
    $('learn').textContent = taught ? 'Replay tutorial' : 'Tutorial';
    $('record').textContent = won ? `Wins so far: ${won}` : '';
  }
  $('picks').onclick = (e) => { const b = e.target.closest('button'); if (b) { pick = Number(b.dataset.i); buildMenu(); $('picks').children[pick].focus(); } };
  $('levels').onclick = (e) => { const b = e.target.closest('button'); if (b) { level = b.dataset.k; buildMenu(); } };
  $('go').onclick = $('again').onclick = newGame;
  $('learn').onclick = newTutorial;
  $('resume').onclick = () => { $('start').hidden = true; drawIcons(); };
  $('change').onclick = $('menu').onclick = showMenu;
  $('sandbox').onclick = () => { sound.wake(); save(); $('start').hidden = true; if (game) newSandbox(); };

  // ---- sandbox controls ----
  const slide = (id, label, min, max, step, value, tint, tip) =>
    `<label class="slide" title="${tip || ''}" style="${tint ? `--tint:${tint}` : ''}"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output>${value}</output></label>`;
  const onSlide = (box, fn) => box.addEventListener('input', (e) => {
    if (e.target.type !== 'range') return;
    e.target.nextElementSibling.value = e.target.value;
    fn(e.target.id, Number(e.target.value)); save(); refresh();
  });
  function buildSpecies() {
    $('species').innerHTML = SPECIES.map((s, i) => `
      <button class="kind" data-i="${i}" aria-expanded="${i === open}"><canvas data-icon="${i}"></canvas><span>${s.name}</span><small></small><b title="Power rating"></b></button>
      ${i === open ? `<div class="stats">${STATS.map((t) => slide(`stat-${t.key}`, t.name, 1, 10, 0.5, bases[i][t.key], s.color, `Higher ${t.name.toLowerCase()}: ${t.does}`)).join('')}<p class="now"></p></div>` : ''}`).join('');
    drawIcons();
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
  CHECKS.forEach((k) => $(k).addEventListener('change', (e) => { cfg[k] = e.target.checked; save(); if (k === 'terrain') newSandbox(); }));
  // Sandbox diplomacy: a grid of every pair, and a button for each state.
  $('matrix').onclick = (e) => { const b = e.target.closest('button'); if (b) { duo = [Number(b.dataset.a), Number(b.dataset.b)]; refresh(); } };
  $('states').innerHTML = Object.entries(RELATIONS).map(([k, r]) => `<button data-k="${k}" title="${r.does}">${r.name}</button>`).join('');
  $('states').onclick = (e) => { const b = e.target.closest('button'); if (b) { world.setRelation(duo[0], duo[1], b.dataset.k); refresh(); } };
  function refreshMatrix() {
    const cell = (a, b) => {
      if (a === b) return '<span></span>';
      const r = world.relation(a, b), on = duo.includes(a) && duo.includes(b);
      return `<button class="state ${r}" data-a="${a}" data-b="${b}" aria-pressed="${on}" aria-label="${SPECIES[a].name} and ${SPECIES[b].name}: ${RELATIONS[r].name}">${RELATIONS[r].name}</button>`;
    };
    const icon = (i) => `<canvas data-icon="${i}"></canvas>`;
    const html = '<span></span>' + SPECIES.map((_, i) => icon(i)).join('') + SPECIES.map((_, a) => icon(a) + SPECIES.map((__, b) => cell(a, b)).join('')).join('');
    if ($('matrix').dataset.html !== html) { put('matrix', html); drawIcons(); }
    const [a, b] = duo, r = world.relation(a, b), w = world.war(a, b), pact = world.pair(world.pacts, a, b);
    $('pairText').textContent = `${SPECIES[a].name} and ${SPECIES[b].name}: ${RELATIONS[r].name.toLowerCase()}, feelings ${Math.round(world.mood[a][b])}.` + (w ? ` ${world.losses(w)}.` : '') + (pact ? ` ${Math.ceil((pact.until - world.tick) / 60)}s left.` : '');
    for (const x of $('states').children) x.setAttribute('aria-pressed', x.dataset.k === r);
  }

  // ---- stats: kills and deaths, per species and per creature ----
  const FATE = { starved: 'Starved', old: 'Old age', killed: 'Killed', poisoned: 'Poisoned', struck: 'Lightning', boss: 'Leviathan' };
  const fate = (c) => (!c.dead ? 'Alive' : c.killer ? `Killed by ${c.killer.name}` : FATE[c.how]);
  $('rankWho').innerHTML = '<option value="-1">Everyone</option>' + SPECIES.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');
  $('rankWho').onchange = () => refresh();
  const showSort = () => { $('rankSort').innerHTML = [['kills', 'Kills'], ['kids', 'Kids'], ['age', 'Age']].map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === rankSort}">${n}</button>`).join(''); };
  $('rankSort').onclick = (e) => { const b = e.target.closest('button'); if (b) { rankSort = b.dataset.k; showSort(); refresh(); } };
  showSort();
  const openCreature = (e) => {
    const b = e.target.closest('button'); if (!b || (e.type === 'click' && e.detail)) return; // click is for the keyboard only
    const c = world.creatures.concat(world.fallen).find((x) => x.id === Number(b.dataset.id)); if (!c) return;
    e.preventDefault(); picked = c; follow = false; $('inspect').innerHTML = ''; showTab('activity'); refresh();
  };
  $('rank').addEventListener('pointerdown', openCreature); // rows move while you aim, so react at once
  $('rank').addEventListener('click', openCreature);
  function refreshRanking() {
    const ratio = (t) => (t.lost ? t.kills / t.lost : t.kills).toFixed(1), dot = (s) => `<i style="background:${SPECIES[s].color}"></i>`;
    put('teamStats', '<div class="line head"><span>Species</span><span>Kills</span><span>Lost</span><span>K/D</span><span>Born</span></div>'
      + SPECIES.map((_, i) => i).sort((a, b) => world.teams[b].kills - world.teams[a].kills).map((i) => { const t = world.teams[i]; return `<div class="line"><span>${dot(i)}${SPECIES[i].name}</span><span>${t.kills}</span><span>${t.lost}</span><span>${ratio(t)}</span><span>${t.births}</span></div>`; }).join(''));
    const room = $('pages').clientHeight - $('teamStats').offsetHeight - $('rankBar').offsetHeight - 64; // show as many rows as fit
    const list = world.ranking(rankSort, Number($('rankWho').value)).slice(0, Math.max(3, Math.floor(room / 28)));
    put('rank', '<div class="line head"><span>Creature</span><span>Kills</span><span>Kids</span><span>Age</span><span>Fate</span></div>'
      + list.map((c) => `<button class="line ${c.dead ? 'gone' : ''}" data-id="${c.id}"><span>${dot(c.species)}${c.champ ? '♛ ' : ''}${c.name}</span><span>${c.kills}</span><span>${c.kids}</span><span>${Math.floor(c.age / 60)}s</span><span>${fate(c)}</span></button>`).join(''));
  }

  $('ice').onclick = () => { world.iceAge(); refresh(); };
  $('plagueAll').onclick = () => { world.plague(); refresh(); };
  $('callBoss').onclick = () => { if (world.boss) toast('It is already here'); else world.callBoss(); refresh(); };
  $('restart').onclick = newSandbox;
  $('defaults').onclick = () => { cfg = Evo.defaults(); bases = SPECIES.map((s) => Object.assign({}, s.base)); newSandbox(); save(); };

  // ---- game panel ----
  function buildGame() {
    $('mine').innerHTML = `<canvas data-icon="${pick}"></canvas><h2>${SPECIES[pick].name}</h2><p class="points" title="Births earn 1 point, kills 3, nests 15, the Leviathan 60"></p><p class="facts"></p>`;
    $('perks').innerHTML = Object.entries(PERKS).map(([k, p]) => `<button data-k="${k}">${p.name}<small>${p.cost}</small><span>${p.does}</span></button>`).join('');
    $('boosts').innerHTML = STATS.map((t) => `<button data-k="${t.key}" title="${t.does}"></button>`).join('');
    rival = SPECIES.findIndex((_, i) => i !== pick);
    $('rivals').innerHTML = SPECIES.map((s, i) => (i === pick ? '' : `<div class="rival" data-i="${i}"><button class="who"><canvas data-icon="${i}"></canvas><span><b>${s.name}</b><small></small></span><em></em></button><div class="deal"></div></div>`)).join('');
    drawIcons();
  }
  $('perks').onclick = (e) => { const b = e.target.closest('button'); if (b && game.buy(b.dataset.k)) { toast(`${PERKS[b.dataset.k].name} evolved`); refresh(); } };
  $('boosts').onclick = (e) => { const b = e.target.closest('button'); if (b && game.boost(b.dataset.k)) refresh(); };
  // What you can do from each state. Offers need a yes from the other side.
  const DEALS = {
    war: ['ceasefire', 'peace', 'gift'], ceasefire: ['peace', 'ally', 'gift', 'war'], neutral: ['peace', 'ally', 'gift', 'demand', 'war'],
    peace: ['ally', 'gift', 'demand', 'war'], ally: ['call', 'gift', 'leave', 'war'],
  };
  const DEAL_NAME = { ceasefire: 'Ceasefire', peace: 'Peace', ally: 'Ally', gift: `Gift ${Game.GIFT}`, demand: `Demand ${Game.TRIBUTE}`, call: 'Call to war', leave: 'End alliance' };
  const DEAL_TIP = { gift: 'Give points to improve how they feel about you', demand: 'Works on a species much smaller than yours. They will resent it', call: 'Ask them to fight your enemies', leave: 'Part as friends, with a peace treaty' };
  const moodWord = (m) => (m < -50 ? 'Hates you' : m < -20 ? 'Angry' : m < 15 ? 'Indifferent' : m < 50 ? 'Friendly' : 'Trusts you');
  const names = (list) => list.map((s) => SPECIES[s].name).join(' and ');
  $('rivals').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const s = Number(b.closest('.rival').dataset.i), d = b.dataset.do;
    if (!d) rival = s;
    else if (d === 'war') world.declareWar(pick, s, 'on your orders');
    else if (d === 'leave') world.setRelation(pick, s, 'peace');
    else toast(d === 'gift' ? game.gift(s) : d === 'demand' ? game.demand(s) : d === 'call' ? game.callToWar(s) : game.propose(s, d));
    refresh();
  };
  $('offerYes').onclick = () => { toast(game.reply(true)); refresh(); };
  $('offerNo').onclick = () => { toast(game.reply(false)); refresh(); };
  const fill = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } }; // only touch the page when something changed

  function refreshRivals() {
    for (const r of $('rivals').children) {
      const s = Number(r.dataset.i), n = world.count(s), now = world.relation(pick, s), mood = Math.round(world.mood[pick][s]), pact = world.pair(world.pacts, pick, s);
      r.querySelector('.who').setAttribute('aria-expanded', s === rival);
      r.querySelector('small').textContent = n ? `${n} alive, ${nestText(world.nests.filter((x) => x.owner === s).length)}. ${moodWord(mood)}` : 'Extinct';
      const tag = r.querySelector('em'); tag.className = `state ${n ? now : ''}`;
      tag.textContent = n ? RELATIONS[now].name + (pact ? ` ${Math.ceil((pact.until - world.tick) / 60)}s` : '') : '';
      if (s !== rival || !n) { fill(r.querySelector('.deal'), ''); continue; }
      const perks = Object.keys(world.teams[s].perks).map((k) => PERKS[k].name.toLowerCase()).join(', ');
      const foes = world.enemiesOf(s).filter((x) => x !== pick), pals = world.alliesOf(s).filter((x) => x !== pick), about = [], why = [];
      if (foes.length) about.push(`At war with ${names(foes)}.`);
      if (pals.length) about.push(`Allied with ${names(pals)}.`);
      if (perks) about.push(`Has ${perks}.`);
      const buttons = DEALS[now].map((d) => {
        const ask = ['ceasefire', 'peace', 'ally'].includes(d) ? world.answer(pick, s, d) : null;
        if (ask && !ask.yes) why.push(`${DEAL_NAME[d]}: ${ask.why}.`);
        const label = d === 'war' ? { ally: 'Betray', peace: 'Break treaty', ceasefire: 'Attack' }[now] || 'Declare war' : DEAL_NAME[d];
        const off = world.finalWar || (d === 'gift' && game.me.points < Game.GIFT);
        return `<button data-do="${d}" class="${d === 'war' ? 'hot' : ask && ask.yes ? 'yes' : ''}" title="${DEAL_TIP[d] || RELATIONS[d].does}"${off ? ' disabled' : ''}>${label}${ask && ask.yes ? ' ✓' : ''}</button>`;
      }).join('');
      fill(r.querySelector('.deal'), `<div class="mood" title="How they feel about you"><i style="left:${(mood + 100) / 2}%"></i></div><p>${about.join(' ')}</p><div class="row">${buttons}</div><p class="why">${why.join(' ') || RELATIONS[now].does + '.'}</p>`);
    }
    $('offer').hidden = !game.offer || game.state !== 'playing';
    if (game.offer) $('offer').querySelector('p').textContent = `${game.offer.text} (${Math.max(0, Math.ceil((game.offer.until - world.tick) / 60))}s)`;
  }

  function refreshGame() {
    const me = game.me, a = world.averages(pick), nests = (s) => world.nests.filter((n) => n.owner === s).length;
    $('mine').querySelector('.facts').textContent = `${a.n} alive, ${nestText(nests(pick))}, rating ${Evo.rating(a, world.cfg.weights).toFixed(0)}`;
    $('mine').querySelector('.points').textContent = `${Math.floor(me.points)} points`;
    for (const b of $('perks').children) { const p = PERKS[b.dataset.k], own = !!me.perks[b.dataset.k]; b.classList.toggle('owned', own); b.disabled = own || me.points < p.cost; b.querySelector('small').textContent = own ? 'Yours' : p.cost; }
    const cost = game.boostCost();
    $('boostHint').textContent = `+1 for everyone you lead. Costs ${cost} points, and gets pricier each time.`;
    [...$('boosts').children].forEach((b, i) => { const now = world.base[pick][STATS[i].key]; b.textContent = `${STATS[i].name} ${now}`; b.disabled = me.points < cost || now >= 10; });
    refreshRivals();
    $('energy').querySelector('i').style.width = `${game.energy}%`;
    $('energy').querySelector('span').textContent = `${Math.floor(game.energy)} god energy`;
  }

  // ---- god powers ----
  const TOOLS = Object.keys(POWERS);
  function setTool(id) {
    tool = id;
    $('world').className = id === 'look' ? '' : id === 'grab' ? 'grab' : 'aim';
    $('powers').innerHTML = TOOLS.map((k, i) => `<button data-k="${k}" aria-pressed="${k === id}" title="Key ${i + 1}">${POWERS[k].name}${game && POWERS[k].cost ? `<small>${POWERS[k].cost}</small>` : ''}</button>`).join('');
    $('powerHint').textContent = id === 'rally' && !game ? 'Calls the species open in the panel to a spot. Click the flag to cancel.' : `${POWERS[id].does}.`;
  }
  $('powers').onclick = (e) => { const b = e.target.closest('button'); if (b) setTool(b.dataset.k); };
  const spend = (id) => { if (!game || game.pay(id)) return true; toast('Not enough god energy'); sound.play('no'); return false; };
  const nearest = (p, r) => { let best = null, bd = r; for (const c of world.creatures) { const d = world.dist(p, c); if (d < bd) { bd = d; best = c; } } return best; };

  function usePower(p) {
    if (tool === 'rally') {
      const team = world.teams[game ? pick : Math.max(0, open)];
      const off = team.rally && Math.hypot(team.rally.x + 10 - p.x, team.rally.y - 18 - p.y) < 30;
      team.rally = off ? null : { x: p.x, y: p.y };
      sound.play('food');
    } else if (tool === 'food') { if (spend('food')) world.dropFood(p.x, p.y); }
    else if (tool === 'rock') { if (spend('rock')) world.addRock(p.x, p.y); }
    else if (tool === 'bolt') { if (spend('bolt')) world.bolt(p.x, p.y); }
    else if (tool === 'plague') { if (spend('plague')) world.infect(p.x, p.y); }
  }

  // ---- mouse, touch and camera ----
  const W = () => world.cfg.width, H = () => world.cfg.height;
  function aimCamera(x, y) { const hw = 600 / cam.z, hh = 375 / cam.z; cam.x = Math.min(1200 - hw, Math.max(hw, x)); cam.y = Math.min(750 - hh, Math.max(hh, y)); }
  function screen(e) { const b = $('world').getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * W(), y: ((e.clientY - b.top) / b.height) * H() }; }
  function toWorld(s) { return { x: (s.x - W() / 2) / cam.z + cam.x, y: (s.y - H() / 2) / cam.z + cam.y }; }
  function zoomAt(s, k) { const p = toWorld(s); cam.z = Math.min(4, Math.max(1, cam.z * k)); aimCamera(p.x - (s.x - W() / 2) / cam.z, p.y - (s.y - H() / 2) / cam.z); }
  const view = $('world');
  view.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(screen(e), e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  $('zoomIn').onclick = () => zoomAt({ x: 600, y: 375 }, 1.5);
  $('zoomOut').onclick = () => { zoomAt({ x: 600, y: 375 }, 1 / 1.5); if (cam.z === 1) follow = false; };
  view.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    sound.wake(); view.setPointerCapture(e.pointerId);
    const s = screen(e), p = toWorld(s);
    cursor = p;
    if (tool === 'look') drag = { s, x: cam.x, y: cam.y, moved: false };
    else if (tool === 'grab') {
      const c = nearest(p, 30);
      if (c && spend('grab')) { held = { c, path: [{ x: p.x, y: p.y, t: performance.now() }] }; c.held = true; }
    } else { usePower(p); refresh(); }
  });
  view.addEventListener('pointermove', (e) => {
    const s = screen(e), p = toWorld(s);
    cursor = p;
    if (drag) {
      if (Math.hypot(s.x - drag.s.x, s.y - drag.s.y) > 8) drag.moved = true;
      if (drag.moved) { follow = false; aimCamera(drag.x - (s.x - drag.s.x) / cam.z, drag.y - (s.y - drag.s.y) / cam.z); }
    }
    if (held) { held.c.x = p.x; held.c.y = p.y; world.wrap(held.c); held.path.push({ x: p.x, y: p.y, t: performance.now() }); if (held.path.length > 6) held.path.shift(); }
  });
  const letGo = () => {
    if (drag && !drag.moved && cursor) { picked = nearest(cursor, 30 / cam.z + 8); follow = false; $('inspect').innerHTML = ''; if (picked) showTab('activity'); refresh(); }
    if (held) {
      const a = held.path[0], b = held.path[held.path.length - 1], ms = Math.max(16, performance.now() - a.t), k = 16 / ms;
      const cap = (v) => Math.max(-22, Math.min(22, v));
      held.c.held = false; held.c.vx = cap((b.x - a.x) * k); held.c.vy = cap((b.y - a.y) * k);
      sound.play('throw');
    }
    drag = null; held = null;
  };
  view.addEventListener('pointerup', letGo);
  view.addEventListener('pointercancel', letGo);
  view.addEventListener('pointerleave', () => { if (!held && !drag) cursor = null; });

  // ---- header and keys ----
  function setPlaying(on) { playing = on; $('play').textContent = on ? 'Pause' : 'Play'; }
  $('play').onclick = () => setPlaying(!playing);
  const showSpeeds = () => { $('speeds').innerHTML = [1, 2, 4, 16].map((n) => `<button data-n="${n}" aria-pressed="${n === speed}">${n}x</button>`).join(''); };
  $('speeds').onclick = (e) => {
    const n = Number(e.target.dataset.n); if (!n) return;
    // On small screens only the current speed shows, so pressing it moves to the next.
    speed = n === speed && matchMedia('(max-width: 1000px)').matches ? { 1: 2, 2: 4, 4: 16, 16: 1 }[n] : n;
    showSpeeds();
  };
  const showMute = () => { $('mute').textContent = sound.on ? 'Sound' : 'Muted'; $('mute').setAttribute('aria-pressed', sound.on); };
  $('mute').onclick = () => { sound.on = !sound.on; sound.wake(); showMute(); save(); };
  addEventListener('keydown', (e) => {
    if (/INPUT|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || !$('start').hidden || !$('end').hidden) return;
    if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'Escape') setTool('look');
    else if (TOOLS[Number(e.key) - 1]) setTool(TOOLS[Number(e.key) - 1]);
  });
  let toastTimer;
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2200); }

  // ---- text that follows the simulation ----
  const at = (t) => t.toLocaleString();
  const nestText = (n) => `${n} nest${n === 1 ? '' : 's'}`;
  let lastLog = '';
  const put = (id, html) => { const el = $(id); if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } };
  function refreshSandbox() {
    const w = cfg.weights;
    document.querySelectorAll('.kind').forEach((row, i) => {
      const a = world.averages(i);
      row.querySelector('small').textContent = a.n ? `${a.n} alive` : 'extinct';
      row.querySelector('b').textContent = Evo.rating(a, w).toFixed(0);
      if (i === open) $('species').querySelector('.now').textContent = 'Evolved average now: ' + STATS.map((t) => `${t.name.toLowerCase()} ${a[t.key].toFixed(1)}`).join(', ');
    });
    const total = STATS.reduce((s, t) => s + w[t.key], 0);
    $('formula').textContent = total ? `Rating = 10 × (${STATS.filter((t) => w[t.key]).map((t) => `${w[t.key]} × ${t.name.toLowerCase()}`).join(' + ')}) ÷ ${total}` : 'All weights are zero, so everyone is rated 0.';
    if (tab === 'war') refreshMatrix();
  }
  function refresh() {
    if (game) refreshGame(); else { refreshSandbox(); $('offer').hidden = true; }
    if (tab === 'ranking') refreshRanking();
    const left = game ? Math.ceil(game.finalIn / 60) : 0;
    $('clock').textContent = lesson ? 'Practice world' : game ? (left ? `Final war in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Final war')
      : `Tick ${at(world.tick)}, ${world.creatures.length} alive, generation ${world.creatures.reduce((m, c) => Math.max(m, c.gen), 0)}`;
    const ours = (x) => !game || x.a === pick || x.b === pick; // in a match, only show what involves you
    const vs = (x) => `${SPECIES[x.a].name} vs ${SPECIES[x.b].name}`;
    put('banner', (world.finalWar ? '<span>Final war: everyone against everyone</span>' : world.wars.filter(ours).map((x) => `<span>War: ${vs(x)}</span>`).join(''))
      + world.allies.filter(ours).map((x) => `<span class="pact">Allies: ${SPECIES[x.a].name} and ${SPECIES[x.b].name}</span>`).join('') + (world.tick < world.iceUntil ? '<span class="ice">Ice age</span>' : ''));
    put('feed', lesson ? '' : world.feed.filter((f) => world.tick - f.tick < 420).slice(-4).map((f) => `<span style="color:${f.species === undefined ? '#fff' : SPECIES[f.species].color}">${f.text}</span>`).join(''));
    $('inspect').hidden = !picked; $('general').hidden = !!picked;
    if (picked) inspect(picked);
    else {
      const log = world.events.slice().reverse().map((e) => `<li><time>${at(e.tick)}</time>${e.text}</li>`).join('');
      if (log !== lastLog) { $('log').innerHTML = log; lastLog = log; }
    }
  }

  function inspect(c) {
    const box = $('inspect');
    if (!box.firstChild) box.innerHTML = '<h2></h2><div class="row"><button id="follow"></button><button id="back">Back to events</button></div><dl></dl><p class="family"></p><canvas aria-label="What this creature\'s brain is doing right now"></canvas>';
    box.querySelector('h2').textContent = `${world.title(c)} (${SPECIES[c.species].name})`;
    const facts = [['Rating', world.rating(c).toFixed(0)], ['Energy', Math.max(0, c.energy).toFixed(0)], ['HP', `${Math.max(0, c.hp).toFixed(0)} / ${world.maxHp(c).toFixed(0)}`],
      ['Kills', c.kills], ['Kids', c.kids], ['Eaten', c.eaten], ['Age', c.dead ? c.age : `${c.age} / ${Evo.trait.maxAge(c.stats).toFixed(0)}`]].concat(STATS.map((t) => [t.name, c.stats[t.key].toFixed(1)]), [['Generation', c.gen]]);
    box.querySelector('dl').innerHTML = facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    const tag = (r) => `<span class="${r.alive ? '' : 'gone'}">${r.name}${r.kills ? ` (${r.kills} kills)` : ''}</span>`;
    const line = []; for (let r = c.rec.parent; r && line.length < 5; r = r.parent) line.push(tag(r));
    const kids = c.rec.kids.slice(-8).map(tag).join(', ');
    const hits = c.victims.slice(-8).map((v) => `<span style="color:${SPECIES[v.species].color}">${v.name}</span>`).join(', ');
    const end = c.dead ? `<b>${fate(c)}${c.killer ? ` (${SPECIES[c.killer.species].name})` : ''}</b><br>` : '';
    box.querySelector('.family').innerHTML = `${end}Killed: ${hits || 'nobody'}<br>Ancestors: ${line.join(' ← ') || 'none, first of the line'}<br>Kids: ${kids || 'none yet'}`;
    $('follow').textContent = follow ? 'Stop following' : 'Follow'; $('follow').hidden = c.dead;
    Evo.drawBrain(box.querySelector('canvas'), c.brain);
  }
  $('inspect').addEventListener('click', (e) => {
    if (e.target.id === 'back') { picked = null; follow = false; }
    else if (e.target.id === 'follow') { follow = !follow; if (follow) cam.z = Math.max(cam.z, 2.4); }
    refresh();
  });

  // ---- tutorial card ----
  function coach() {
    const s = lesson.step, low = lesson.mark && lesson.mark.y > world.cfg.height / 2;
    $('coach').classList.toggle('top', !!low); // stay out of the way of what it points at
    $('coachStep').textContent = `Step ${lesson.at + 1} of ${lesson.steps.length}`;
    $('coachTitle').textContent = s.title; $('coachText').textContent = s.text;
    $('coachNext').hidden = !!s.done; $('coachNext').textContent = s.last ? 'Start a real match' : 'Next';
    $('coachSkip').hidden = !s.done; $('coachReplay').hidden = !s.last; $('coachExit').textContent = s.last ? 'Menu' : 'Exit';
    const spot = s.target && document.querySelector(s.target());
    document.querySelectorAll('.spot').forEach((e) => { if (e !== spot) e.classList.remove('spot'); });
    if (spot) spot.classList.add('spot');
  }
  function teach() {
    if (!lesson) return document.querySelectorAll('.spot').forEach((e) => e.classList.remove('spot'));
    if (lesson.check()) { sound.play('capture'); toast('Nice!'); }
    if (lesson.step.last && !taught) { taught = true; save(); }
    coach();
  }
  $('coachNext').onclick = () => { if (lesson.step.last) newGame(); else { lesson.next(); coach(); } };
  $('coachSkip').onclick = () => { lesson.next(); coach(); };
  $('coachReplay').onclick = newTutorial;
  $('coachExit').onclick = () => { if (!lesson.step.last) { taught = true; save(); } newSandbox(); showMenu(); };

  // ---- loop: fixed 60 ticks per second times speed, whatever the screen's refresh rate ----
  const SHAKE = { bolt: 16, boss: 14, bossdown: 26, fall: 10, chomp: 7 };
  function juice(now) {
    const quiet = !$('start').hidden;
    for (const s of world.sounds) {
      if (!quiet) sound.play(s);
      if (calm.matches || quiet) continue;
      if (SHAKE[s]) shake = Math.max(shake, SHAKE[s]);
      if ((s === 'bossdown' || s === 'fall') && speed <= 2) slowUntil = now + (s === 'fall' ? 450 : 1100);
    }
    world.sounds.length = 0;
  }
  let last = 0, owed = 0, lastText = 0;
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    const waiting = game && !$('start').hidden; // the menu pauses a match
    if (playing && !waiting && !(game && game.state !== 'playing')) {
      owed += ((dt * 60 * speed) / 1000) * (now < slowUntil ? 0.25 : 1);
      const stop = performance.now() + 24; // never let fast-forward freeze the page
      while (owed >= 1 && performance.now() < stop) {
        (game || world).step(); owed--;
        if (world.tick % 30 === 0) {
          history.push({ tick: world.tick, n: SPECIES.map((_, s) => world.count(s)), war: world.wars.length > 0 });
          if (history.length > 600) history = history.filter((_, i) => i % 2 === 1); // thin out, keep the whole story
        }
        if (game && game.state !== 'playing') { refresh(); endGame(); break; }
      }
      if (owed >= 1) owed = 0;
    }
    juice(now);
    shake = shake < 0.5 ? 0 : shake * 0.9;
    if (picked && picked.dead) follow = false;
    if (follow && picked) aimCamera(picked.x, picked.y);
    Evo.drawWorld(view, world, { cam, shake, picked, player: game ? pick : -1, cursor, range: RANGE[tool], mark: lesson && $('start').hidden ? lesson.mark : null });
    if (now - lastText > 200) { lastText = now; refresh(); teach(); Evo.drawChart($('chart'), history); }
    requestAnimationFrame(frame);
  }

  newSandbox(); showSpeeds(); showMute(); buildMenu();
  requestAnimationFrame(frame);
})();
