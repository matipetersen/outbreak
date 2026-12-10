// ================================================================ OUTBREAK: the battle front-end (WEGO squads, see battle.js)
// Plan: tap a squad (or its card), then tap where it should go or drag a route from it; set its stance, pace and special
// action; EXECUTE. Resolve: the turn plays out on its own (x1, x2, x4 or skip), then the report and the next plan.
(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const UI = window.OB_UI;
function el(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined && content !== null) for (const c of (Array.isArray(content) ? content : [content])) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
const btn = (cls, label, onclick) => { const b = el('button', cls, label); b.type = 'button'; if (onclick) b.addEventListener('click', onclick); return b; };
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
const SQUAD_COL = ['#d99a2b', '#55b3c4', '#c79bf2', '#7fd18b', '#e2573f'];
const TILE_COL = { 0: '#16241a', 1: '#262d30', 2: '#1b2225', 3: '#394249', 4: '#0f2016', 5: '#12271a', 6: '#2a2724', 7: '#16241a', 8: '#0d2a40', 9: '#3a2c1a', 10: '#394249', 11: '#2a2724' };
const TILE_SPR = { 0: ['grass_a', 'grass_b'], 1: ['road'], 2: ['floor_a', 'floor_b'], 3: ['wall'], 4: ['tree', 'tree_b'], 5: ['brush'], 6: ['rubble'], 7: ['fence'], 8: ['water'], 9: ['floor_a'], 10: ['wall'], 11: ['floor_a'] };

let b = null, sel = null, mode = null, speed = 2, playing = false, cardsAt = 0, lastT = 0, acc = 0, prev = new Map(), fxs = [], decals = [], vis = null, report = [], sndAt = 0;
let coach = null;                                                       // the guide for a first battle, while it runs (see bt_coach)
let cv = null, ctx = null, view = { ox: 0, oy: 0, ts: 16 }, drag = null, raf = 0, setupCfg = null, ro = null;

// ---------------------------------------------------------------- setup screen
function setup() {
  UI.hideAll();
  const s = $('#newgame'); s.hidden = false;
  setupCfg = setupCfg || Object.assign({ era: 'modern', zombies: 'classic', objective: 'hold', difficulty: 'normal', seed: null }, UI.lsGet('outbreak.battlecfg', {}), { seed: null });
  const render = () => {
    s.innerHTML = '';
    const w = el('div', 'wrap form'), head = el('h2', 'logo', 'Battle'); head.style.fontSize = '40px';
    w.append(el('div', 'fileno', 'Field orders · squads against the dead'), head);
    w.append(el('p', 'note', setupCfg.realtime ? 'Real time with pause: the battle runs on, and you can pause it, give orders and go on whenever you want.' : 'Turn based, and both sides move at once: give every squad its orders, then watch the turn play out. You cannot change anything until it ends.'));
    const group = (title, key, items, blurb, cols) => {
      w.append(el('h3', null, title));
      const box = el('div', 'opts' + (cols ? ' cols' : ''));
      for (const [id, name, sub] of items) {
        const o = el('button', 'opt' + (setupCfg[key] === id ? ' on' : ''), [el('b', null, name), sub ? el('small', null, sub) : null]); o.type = 'button';
        o.addEventListener('click', () => { setupCfg[key] = id; render(); });
        box.append(o);
      }
      w.append(box);
      if (blurb) w.append(el('div', 'blurb', blurb()));
    };
    group('Objective', 'objective', Object.entries(BT_OBJECTIVES).map(([id, o]) => [id, o.name, `${o.turns} turns`]), () => BT_OBJECTIVES[setupCfg.objective].blurb, true);
    if (setupCfg.objective === 'take') {
      setupCfg.rivals = BT_RIVALS[setupCfg.rivals] ? setupCfg.rivals : 'raiders';
      const fs = CONTENT.eras[setupCfg.era].factions;
      group('Who you are up against', 'rivals', Object.keys(BT_RIVALS).map((id) => [id, fs[id][0], null]), () => `${fs[setupCfg.rivals][1]} ${BT_RIVALS[setupCfg.rivals].words}`, true);
    }
    group('When', 'era', Object.values(CONTENT.eras).map((e) => [e.id, `${e.year} · ${(e.name.split(' - ')[1] || e.name)}`, null]), null);
    armyBuilder(w, render);
    const pz = CONTENT.presets[setupCfg.zombies];
    group('The dead', 'zombies', Object.values(CONTENT.presets).map((z) => [z.id, z.name.split(' - ')[0], z.inspired_by]), () => pz.blurb + ' ' + bt_preset_note(pz));
    group('Pace', 'realtime', [[false, 'Turns', 'Orders, then ten seconds you watch'], [true, 'Real time', 'Runs on; pause to give orders']], null, true);
    group('Weather', 'weather', [['clear', 'Clear', null], ['rain', 'Rain', 'Covers noise, spoils aim'], ['fog', 'Fog', 'Nobody sees far'], ['random', 'Random', null]], null, true);
    group('Difficulty', 'difficulty', ['easy', 'normal', 'hard'].map((d) => [d, d[0].toUpperCase() + d.slice(1), null]), null, true);
    w.append(el('h3', null, 'Seed (optional)'));
    const row = el('div', 'seed'), inp = el('input'); inp.type = 'number'; inp.placeholder = 'random'; inp.inputMode = 'numeric'; inp.value = setupCfg.seed === null ? '' : setupCfg.seed;
    inp.addEventListener('input', () => { setupCfg.seed = inp.value === '' ? null : Math.abs(parseInt(inp.value, 10)) % 1073741824; });
    row.append(inp); w.append(row);
    const go = el('div', 'sticky'), forces = companyOf(), err = bt_forces_error(forces);
    const deploy = btn('btn main', err ? err : 'DEPLOY', () => { UI.lsSet('outbreak.battlecfg', Object.assign({}, setupCfg, { seed: null })); start(bt_new(Object.assign({}, setupCfg, { forces }))); });
    deploy.disabled = !!err;
    go.append(deploy);
    w.append(go, btn('btn', 'Back', UI.showTitle));
    s.append(w); s.scrollTop = 0;
  };
  render();
}

// The company: the standard one for the objective until the player changes it, then theirs (kept between battles).
const ROLE = { line: 'Steady fire at range.', shield: 'Holds a doorway in close combat; builds barricades.', heavy: 'Huge firepower once set up. Loud, and hungry for ammunition.', scout: 'Fast and quiet, sees farther, throws lures. Set up in cover, a hidden sniper.' };
const companyOf = () => (setupCfg.forces ? setupCfg.forces.slice() : BT_OBJECTIVES[setupCfg.objective].forces.slice());
function armyBuilder(w, render) {
  const era = BT_ERAS[setupCfg.era] || BT_ERAS.modern, forces = companyOf(), spent = bt_forces_cost(forces), left = BT_ARMY.budget - spent;
  const edit = (next) => { setupCfg.forces = next; render(); };
  w.append(el('h3', null, `Your company · ${spent}/${BT_ARMY.budget} points · ${forces.length}/${BT_ARMY.max} squads`));
  const list = el('div', 'bt-army');
  forces.forEach((t, i) => {
    const st = bt_type_stats(setupCfg.era, t);
    const row = el('div', 'bt-arow', [el('span', 'bt-dot'), el('div', 'bt-amain', [el('b', null, era.names[t]), el('small', null, `${st.men} men · ${era.weapons[t]}`)]), el('span', 'bt-acost', `${BT_ARMY.cost[t]}`)]);
    row.querySelector('.bt-dot').style.background = SQUAD_COL[i % SQUAD_COL.length];
    const x = btn('bt-ax', '×', () => { const n = forces.slice(); n.splice(i, 1); edit(n); });
    x.setAttribute('aria-label', 'remove ' + era.names[t]); x.disabled = forces.length <= 1;
    row.append(x); list.append(row);
  });
  w.append(list);
  const add = el('div', 'opts cols');
  for (const t of Object.keys(BT_TYPES)) {
    const st = bt_type_stats(setupCfg.era, t), c = BT_ARMY.cost[t];
    const o = el('button', 'opt', [el('b', null, `+ ${era.names[t]} · ${c}`), el('small', null, `${st.men} men${st.range ? `, range ${st.range}` : ', close combat'}. ${ROLE[t]}`)]); o.type = 'button';
    o.disabled = c > left || forces.length >= BT_ARMY.max;
    o.addEventListener('click', () => edit(forces.concat([t])));
    add.append(o);
  }
  w.append(add);
  const std = btn('btn', 'Standard company', () => edit(null)); std.style.marginTop = '8px'; std.disabled = !setupCfg.forces;
  w.append(std);
  w.append(el('div', 'blurb', 'The first squads take the posts nearest the danger. ' + (forces.includes('shield') ? '' : 'Without a shield squad you cannot build barricades. ') + (forces.includes('scout') ? '' : 'Without scouts you have no lures.')));
}

// What the preset changes on a battlefield, in one line.
function bt_preset_note(p) {
  const out = [];
  if (p.kill_rule === 'head') out.push('Only head shots kill: most hits only slow them.');
  if (p.turn_on_death) out.push('Your dead get up again.');
  if (p.incubation < 100) out.push('A bite turns a man within seconds.');
  if (p.swarm) out.push('Fences do not stop them; barricades fall fast.');
  if (p.sun_burn) out.push('They burn in daylight and hide in buildings; at dusk they come out fast.');
  if (p.vector === 'spore') out.push('Closed rooms are full of spores.');
  if (p.smell) out.push('They smell you through walls.');
  if (p.mutates >= 1) out.push('Worse things come out every turn.');
  return out.join(' ');
}

// Real time with pause: the turns run on by themselves, orders can be given at any moment, and the big button pauses.
const rt = () => !!(b && b.cfg.realtime);
// The battle's language: a campaign battle speaks castellano (cfg.lang, see bt_es in battle.js).
const T = (en, es) => (b && bt_es(b) ? es : en);
const WAVE_ES = { 'a few': 'unos pocos', 'a crowd': 'un montón', 'a horde': 'una horda', 'a tide': 'una marea' }, SIDE_ES = { north: 'norte', west: 'oeste', east: 'este' };
const WEATHER_ES = { rain: 'lluvia', fog: 'niebla' };

// The guide is shown once in English (skirmish) and once in castellano (campaign); the menu brings it back.
const coachKey = () => 'outbreak.coached.' + (bt_es(b) ? 'es' : 'en');
const coached = () => !!UI.lsGet(coachKey(), false);
function coachBox() {
  if (!coach || b.over) return null;
  const c = bt_coach(b, coach);
  if (!c) { if (coach.i >= BT_COACH.length) { UI.lsSet(coachKey(), true); coach = null; } return null; }
  const box = el('div', 'bt-coach', [el('div', 'bt-ctext', [el('small', null, `${T('Guide', 'Guía')} ${c.step}/${c.of}`), c.text])]);
  if (c.ok) box.append(btn('bt-seg', T('OK', 'Entendido'), () => { coach.ok[c.id] = true; renderPanel(); }));
  box.append(btn('bt-seg', '×', () => { UI.lsSet(coachKey(), true); coach = null; renderPanel(); }));
  box.lastChild.setAttribute('aria-label', T('Close the guide', 'Cerrar la guía'));
  return box;
}

// ---------------------------------------------------------------- the battle screen
function resume() { const saved = bt_load(); if (saved) start(saved); else UI.showTitle(); }

function start(battle) {
  b = battle; sel = (b.squads.find((s) => bt_mine(s) && s.men.length) || {}).id || null; mode = null; playing = false; prev = new Map(); fxs = []; decals = []; report = b.report.slice();
  coach = !coached() && b.turn === 1 && b.phase === 'plan' ? { i: 0, picked: false, ok: {} } : null;   // once in each language, in the first battle
  UI.hideAll();
  const s = $('#battle'); s.hidden = false; s.innerHTML = '';
  s.append(el('div', 'bt-top', [el('div', 'bt-status', ''), btn('bt-menu', T('Menu', 'Menú'), openMenu)]));
  const field = el('div', 'bt-field'); cv = el('canvas'); field.append(cv); s.append(field);
  s.append(el('div', 'bt-panel'));
  ctx = cv.getContext('2d');
  bindInput();
  if (b.phase === 'plan') bt_save(b);
  renderPanel();
  if (ro) ro.disconnect();
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(field); } else window.addEventListener('resize', resize);
  resize();
  cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
}

function stop() {
  playing = false; cancelAnimationFrame(raf); raf = 0; b = null;
  if (ro) { ro.disconnect(); ro = null; }
  window.removeEventListener('resize', resize);
}
function leave() { stop(); UI.showTitle(); }
// A campaign battle hands its result back to the campaign map.
function backToMap() { const done = b; stop(); window.OB_CAMPAIGN.battleOver(done); }

function resize() {
  if (!cv || !b) return;
  const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
  const ts = Math.max(8, Math.min(r.width / b.w, r.height / b.h));
  view = { ts, ox: (r.width - ts * b.w) / 2, oy: (r.height - ts * b.h) / 2, dpr, W: r.width, H: r.height };
  vis = bt_visibility(b);
}

// ---------------------------------------------------------------- the panel: squads, their orders, the turn button
function stateWord(s) { return !s.men.length ? T('lost', 'perdida') : s.state === 'broken' ? T('broken', 'quebrada') : s.state === 'shaken' ? T('shaken', 'nerviosa') : T('steady', 'firme'); }
const ABILITY_ES = { lure: 'bengala', barricade: 'barricada' };
function bar(frac, col) { const t = el('div', 'bt-bar'), f = el('div', 'bt-fill'); f.style.width = Math.round(100 * Math.max(0, Math.min(1, frac))) + '%'; f.style.background = col; t.append(f); return t; }

function renderPanel(into) {
  if (!b) return;
  const p = into || $('#battle .bt-panel'); p.innerHTML = '';
  renderStatus();
  if (b.over) return;
  const cb = coachBox(); if (cb) p.append(cb);
  // squad cards (read-only while the turn plays)
  const cards = el('div', 'bt-cards');
  b.squads.filter(bt_mine).forEach((s, i) => {
    const st = bt_type_stats(b.era, s.type);
    const c = el('button', 'bt-card' + (s.id === sel ? ' on' : '') + (s.men.length ? '' : ' lost'));
    c.type = 'button'; c.style.borderColor = s.id === sel ? SQUAD_COL[i % SQUAD_COL.length] : '';
    const pips = '●'.repeat(s.men.length) + '○'.repeat(Math.max(0, st.men - s.men.length));
    c.append(el('div', 'bt-cname', [el('span', 'bt-dot'), s.call || s.name]), el('div', 'bt-ctype', (s.type_name || BT_ERAS[b.era].names[s.type]) + (s.vet ? ' ' + '★'.repeat(s.vet) : '')), el('div', 'bt-pips', pips),
      s.ammo_max ? bar(s.ammo / s.ammo_max, '#d99a2b') : el('div', 'bt-bar none'), bar(s.morale / 100, s.state === 'broken' ? '#e2573f' : s.state === 'shaken' ? '#d4a52a' : '#58b878'),
      el('div', 'bt-cstate', `${stateWord(s)}${bt_settled(b, s) ? T(' · hidden', ' · oculta') : bt_sneaking(b, s) ? T(' · sneaking', ' · sigilosa') : ''}${b.civs.some((q) => q.follow === s.id) ? ` · +${b.civs.filter((q) => q.follow === s.id).length} ${T('survivors', 'vecinos')}` : ''}${s.path.length ? T(' · moving', ' · en marcha') : ''}${s.ability ? ' · ' + T(s.ability.kind, ABILITY_ES[s.ability.kind] || s.ability.kind) : ''}`));
    c.querySelector('.bt-dot').style.background = SQUAD_COL[i % SQUAD_COL.length];
    c.addEventListener('click', () => { if (playing && !rt()) return; sel = s.id; mode = null; if (coach) coach.picked = true; renderPanel(); });
    cards.append(c);
  });
  p.append(cards);
  if (rt()) {
    const row = el('div', 'bt-row');
    for (const v of [1, 2]) row.append(btn('bt-seg' + (speed === v ? ' on' : ''), `x${v}`, () => { speed = v; renderPanel(); }));
    p.append(row);
  }
  if (playing && !rt()) {
    const row = el('div', 'bt-row');
    for (const v of [1, 2, 4]) row.append(btn('bt-seg' + (speed === v ? ' on' : ''), `x${v}`, () => { speed = v; renderPanel(); }));
    row.append(btn('bt-seg', T('Skip', 'Saltar'), skip));
    p.append(row, el('div', 'bt-feed', report.slice(-4).map((l) => el('div', null, l))));
    return;
  }
  const s = b.squads.find((q) => q.id === sel);
  if (s && s.men.length) {
    const row = el('div', 'bt-row');
    row.append(btn('bt-seg' + (s.stance === 'fire' ? ' on' : ''), T('Fire at will', 'Fuego a discreción'), () => { bt_set(b, s.id, { stance: 'fire' }); renderPanel(); }),
      btn('bt-seg' + (s.stance === 'hold' ? ' on' : ''), T('Hold fire', 'No tirar'), () => { bt_set(b, s.id, { stance: 'hold' }); renderPanel(); }),
      btn('bt-seg' + (s.stance === 'melee' ? ' on' : ''), T('Charge', 'Carga'), () => { bt_set(b, s.id, { stance: 'melee' }); renderPanel(); }),
      btn('bt-seg' + (s.stance === 'guard' ? ' on' : ''), T('Hold ground', 'Mantener la línea'), () => { bt_set(b, s.id, { stance: 'guard' }); renderPanel(); }));
    p.append(row);
    const rowp = el('div', 'bt-row');
    rowp.append(btn('bt-seg' + (s.pace === 'walk' ? ' on' : ''), T('Walk', 'Caminar'), () => { bt_set(b, s.id, { pace: 'walk' }); renderPanel(); }),
      btn('bt-seg' + (s.pace === 'run' ? ' on' : ''), T('Run', 'Correr'), () => { bt_set(b, s.id, { pace: 'run' }); renderPanel(); }),
      btn('bt-seg' + (s.pace === 'sneak' ? ' on' : ''), T('Sneak', 'Sigilo'), () => { bt_set(b, s.id, { pace: 'sneak' }); renderPanel(); }));
    p.append(rowp);
    const row2 = el('div', 'bt-row');
    const kind = BT_TYPES[s.type].ability, era = BT_ERAS[b.era];
    if (kind === 'lure') row2.append(btn('bt-seg' + (mode === 'ability' ? ' on' : ''), T(`Lure: ${era.lure} (${s.lures_left})`, `Bengala (${s.lures_left})`), () => { mode = mode === 'ability' ? null : 'ability'; renderPanel(); }));
    if (kind === 'barricade') row2.append(btn('bt-seg' + (mode === 'ability' ? ' on' : ''), T(`Barricade (${b.barricades_left} left)`, `Barricada (quedan ${b.barricades_left})`), () => { mode = mode === 'ability' ? null : 'ability'; renderPanel(); }));
    row2.append(btn('bt-seg' + (mode === 'face' ? ' on' : ''), T('Face', 'Mirar'), () => { mode = mode === 'face' ? null : 'face'; renderPanel(); }));
    const why = bt_restock_block(b, s);                                   // campaign only: restocking costs supplies, and it is your call
    if (why !== 'none' && why !== 'away') {
      const left = (b.cfg.supplies || 0) - (b.spent || 0);
      const label = why === 'full' ? 'Munición completa' : why === 'done' ? 'Ya reabastecida este turno' : why === 'poor' ? 'Sin suministros' : `Reabastecer (−${BT_RESTOCK.cost} · quedan ${left})`;
      const r = btn('bt-seg' + (why ? '' : ' on'), label, () => { if (!bt_restock(b, s.id)) { audio_play('pickup'); report = b.report.slice(); renderPanel(); } });
      r.disabled = !!why; row2.append(r);
    }
    row2.append(btn('bt-seg', T('Retreat', 'Replegarse'), () => { const why = bt_retreat(b, s.id); if (why) flash(why); else { mode = null; audio_play('order'); } renderPanel(); }));
    row2.append(btn('bt-seg', T('Stop', 'Alto'), () => { bt_clear(b, s.id); mode = null; renderPanel(); }));
    p.append(row2);
    p.append(el('div', 'bt-hint', bt_es(b) ? hintEs(s, kind) : mode === 'face' ? 'Tap the side they should watch. Fire from behind them hurts most; when they are on the move, they turn when they arrive.' : mode === 'ability' ? (kind === 'lure' ? 'Tap where the lure should go (within 10 tiles). The dead go to the noise for two turns.' : 'Tap a tile within 3 tiles of where the squad stops. They need 4 quiet seconds there to build it. It stops the dead; your own people can climb over it, slowly.')
      : s.state === 'broken' ? 'Broken: they run for safety and ignore orders until they rally. Anyone following them is left behind.'
      : b.civs.some((q) => q.follow === s.id) ? `${b.civs.filter((q) => q.follow === s.id).length} survivors follow this squad. Lead them into the green EXIT at the bottom; near it they run the last stretch themselves. They are slow: the squad waits for them.`
      : b.objective === 'rescue' && b.civs.some((q) => q.follow === null) ? `${cap(era.weapons[s.type])}. Send a squad to the door of a house marked SURVIVORS: they come out and follow it, and the noise draws the dead.`
      : `${cap(era.weapons[s.type])}${bt_type_stats(b.era, s.type).range ? '' : ', close combat only'}. ${s.type === 'scout' ? ' Left still in brush or a building, they snipe unseen.' : ''} Tap the map to move them, or drag a route from the squad.`));
  }
  if (report.length) p.append(el('div', 'bt-feed', report.slice(-4).map((l) => el('div', null, l))));
  if (rt()) {
    p.append(btn('btn main bt-go', playing ? T('PAUSE', 'PAUSA') : b.phase === 'plan' && b.turn === 1 ? T('START', 'EMPEZAR') : T('GO ON', 'SEGUIR'), execute));
    return;
  }
  const go = btn('btn main bt-go', T(`EXECUTE TURN ${b.turn}`, `EJECUTAR TURNO ${b.turn}`), execute);
  p.append(go);
}

function renderStatus() {
  const st = $('#battle .bt-status'); if (!st || !b) return;
  const h = bt_hour(b) % 24, hh = String(Math.floor(h)).padStart(2, '0'), mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
  const light = bt_dark(b) ? T('dark', 'de noche') : (h >= 18.75 && h < 19.5) || (h >= 6 && h < 6.75) ? T('dim', 'penumbra') : T('day', 'de día');
  let goal = '';
  if (b.refuge) goal = `${T('Refuge', 'Refugio')} ${Math.round(b.refuge.integrity)}%`;
  else if (b.bases.length) goal = `Bases ${b.bases.filter((q) => q.owner === 'you').length}–${b.bases.filter((q) => q.owner === 'rival').length}`;
  else { const f = b.civs.filter((q) => q.follow !== null).length; goal = `${T('Out', 'A salvo')} ${b.saved}/${b.civ_total}${f ? ` · ${f} ${T('follow', 'siguen')}` : ''}${b.civ_lost ? ` · ${b.civ_lost} ${T('lost', 'perdidos')}` : ''}`; }
  let wave = '';
  if (b.phase === 'plan' && b.reinf && b.reinf.coming) wave = b.reinf.coming > 1 ? T(`A column of ${bt_rival_name(b)} is on the north road`, `Una columna de ${bt_rival_name(b)} viene por el camino del norte`) : T(`A column of ${bt_rival_name(b)} arrives from the north`, `Llega una columna de ${bt_rival_name(b)} por el norte`);
  else if (b.phase === 'plan' && b.wave) wave = bt_es(b) ? (b.wave.inside ? `Ahora: ${WAVE_ES[b.wave.words]} despertando en los edificios` : `Ahora: ${WAVE_ES[b.wave.words]} desde el ${b.wave.sides.map((x) => SIDE_ES[x]).join(' y el ')}`)
    : b.wave.inside ? `Next: ${b.wave.words} waking in the buildings` : `Next: ${b.wave.words} from the ${b.wave.sides.join(' and ')}`;
  st.innerHTML = '';
  if (b.cfg.paid_restock) goal += ` · Sum. ${(b.cfg.supplies || 0) - (b.spent || 0)}`;
  const sky = b.cfg.weather && b.cfg.weather !== 'clear' ? ` ${T(b.cfg.weather, WEATHER_ES[b.cfg.weather])}` : '';
  st.append(el('div', 'bt-l1', [el('b', null, `${T('Turn', 'Turno')} ${Math.min(b.turn, b.turns)}/${b.turns}`), ` · ${hh}:${mm} ${light}${sky} · `, el('b', null, goal)]), el('div', 'bt-l2', wave || (rt() ? (playing ? T('Real time: orders go out at once.', 'Tiempo real: las órdenes salen al toque.') : T('Paused.', 'En pausa.')) : playing ? T('Orders locked.', 'Órdenes trabadas.') : '')));
}

// ---------------------------------------------------------------- the turn
function execute() {
  if (rt() && b && !b.over) {                                          // pause, or go on
    if (playing) { playing = false; bt_save(b); renderPanel(); return; }
    if (b.phase === 'plan' && !bt_begin_turn(b)) return;
    report = b.report.slice(); playing = true; acc = 0; lastT = performance.now(); mode = null; renderPanel(); return;
  }
  if (!b || playing || b.over) return;
  mode = null;
  if (!bt_begin_turn(b)) return;
  report = b.report.slice();
  playing = true; acc = 0; lastT = performance.now();
  renderPanel();
}
function skip() { while (b && b.phase === 'resolve' && !b.over) step(); finishTurn(); }

function step() {
  prev = new Map();
  for (const u of b.men) prev.set(u.id, [u.x, u.y]);
  for (const u of b.zeds) prev.set(u.id, [u.x, u.y]);
  for (const u of b.civs) prev.set(u.id, [u.x, u.y]);
  const out = bt_tick(b), now = performance.now();
  let shot = false, kill = false;
  for (const f of out) {
    f.at = now;
    if (f.kind === 'shot') { shot = true; if (fxs.length < 400) fxs.push(f); }
    else if (f.kind === 'zdie' || f.kind === 'mdie' || f.kind === 'burn') { kill = true; decals.push({ x: f.x, y: f.y, man: f.kind === 'mdie' }); if (decals.length > 300) decals.shift(); fxs.push(f); }
    else fxs.push(f);
    if (f.kind === 'scream') audio_play('scream');
    if (f.kind === 'turn' || f.kind === 'broke') audio_play('stinger');
    if (f.kind === 'break' || f.kind === 'burst' || f.kind === 'glass') audio_play('smash');
    if (f.kind === 'build' || f.kind === 'saved') audio_play('good');
    if (f.kind === 'taken') audio_play('warn');
  }
  if (shot && now - sndAt > 110) { audio_play('shoot'); sndAt = now; }
  if (kill) audio_play('kill');
  if (b.report.length !== report.length) { report = b.report.slice(); if (playing) refresh(); }
}

function finishTurn() {
  playing = false; prev = new Map();
  report = b.report.slice();
  vis = bt_visibility(b);
  if (b.over) {                                                        // a campaign keeps the result until the map has counted it
    if (b.cfg.campaign) bt_save(b); else bt_delete_save();
    audio_play(b.over.victory ? 'win' : 'lose'); showResult(); return;
  }
  if (!b.squads.some((s) => s.id === sel && s.men.length)) sel = (b.squads.find((s) => bt_mine(s) && s.men.length) || {}).id || null;
  bt_save(b);
  if (rt() && bt_begin_turn(b)) { report = b.report.slice(); playing = true; lastT = performance.now(); acc = 0; }   // the next turn runs straight on
  renderPanel();
}
// While a real-time battle runs, rebuilding the whole panel would swallow taps on its buttons: only the squad cards and
// the feed are redrawn, and not too often.
function refresh() {
  if (!rt()) { renderPanel(); return; }
  const now = performance.now();
  if (now - cardsAt < 700) return;
  cardsAt = now;
  const p = $('#battle .bt-panel'); if (!p) return;
  const tmp = el('div'); renderPanel(tmp);
  const oc = p.querySelector('.bt-coach'), nc = tmp.querySelector('.bt-coach');
  if (oc && nc) oc.replaceWith(nc); else if (nc) p.prepend(nc); else if (oc) oc.remove();
  for (const cls of ['.bt-cards', '.bt-feed']) {
    const old = p.querySelector(cls), nu = tmp.querySelector(cls);
    if (old && nu) old.replaceWith(nu); else if (nu && !old) p.querySelector('.bt-cards') && p.querySelector('.bt-cards').after(nu);
  }
}

function showResult() {
  renderPanel();
  const s = $('#battle'), o = el('div', 'bt-result');
  const box = el('div', 'bt-rbox');
  box.append(el('div', 'fileno', b.over.victory ? T('Field report · success', 'Parte de combate · éxito') : T('Field report · failure', 'Parte de combate · fracaso')), el('h2', 'end-title ' + (b.over.victory ? 'win' : 'lose'), b.over.title), el('p', 'end-text', b.over.text),
    el('div', 'sum', b.over.summary.map((l) => el('div', null, l))));
  const m = el('div', 'menu');
  const cfg = Object.assign({}, b.cfg);
  if (b.cfg.campaign) m.append(btn('btn main', 'Volver al mapa', backToMap));
  else m.append(btn('btn main', 'Same battle again', () => start(bt_new(cfg))), btn('btn', 'New battle', setup), btn('btn', 'Title screen', leave));
  box.append(m); o.append(box); s.append(o);
}

function openMenu() {
  if (!b) return;
  if (rt() && playing) { playing = false; renderPanel(); }             // the menu pauses a real-time battle
  const s = $('#battle'), o = el('div', 'bt-result'), box = el('div', 'bt-rbox');
  const close = () => o.remove();
  box.append(el('h2', 'end-title', T('Orders', 'Órdenes')), el('div', 'sum', bt_es(b) ? HELP_ES.map((l) => el('div', null, l)) : [
    el('div', null, 'Each turn: give orders, then EXECUTE. Ten seconds of battle play out and you cannot intervene.'),
    el('div', null, 'Tap a squad, then tap a tile to send it there, or drag a route from it. Orders carry over to the next turn.'),
    el('div', null, 'Fire at will kills, but every shot is noise and noise brings the dead. Hold fire to stay quiet. Charge: hand to hand, no ammunition, no shots; with no route the squad closes in on the nearest enemy it can see and each man goes for the closest one, formation or not. Hold ground: hand to hand without leaving the line; nobody chases, and a man in his place strikes first (a longer reach), harder, and is harder to pull down. Blows always count, even against the dead that only die to a head shot. A squad out of ammunition fights like this anyway. Retreat: the squad runs back to the refuge, the nearest base you hold, or your own edge of the map, and turns to face what it left; pick Walk after it to fall back firing.'),
    el('div', null, 'Running is fast, but nobody shoots while running. Machine guns need a moment to set up.'),
    el('div', null, 'Morale falls when men die or the dead swarm a squad. A broken squad runs for safety until it rallies.'),
    el('div', null, 'Red arrows: where the dead you can see are heading. Red edge marks: where the next wave comes in.'),
    el('div', null, 'In the dark you see, and shoot, only five tiles away.'),
    el('div', null, 'Windows let sight and shots through but not people. Someone behind a window is hard to hit. The dead smash them in; a broken window can be climbed or barricaded.'),
    el('div', null, 'Sneak: half speed, and nobody notices the squad until it is close or opens fire. The dead that have not seen you are easier to drop with a head shot, and go down quietly in close combat. Rivals shot from behind (their chevron points where they look) lose heart fast.'),
    el('div', null, 'Wipe out the rivals and they send a column from the north with what they had left behind, never more than they started with: half their squads two turns later on easy, three quarters the next turn on normal, all of them on hard. One column on easy, two on normal, three on hard. The amber band on the north edge means it is on its way.'),
    el('div', null, 'In the campaign nothing restocks by itself: a squad inside the refuge or a base you hold can Reabastecer, once a turn, half its ammunition for one supply.'),
    el('div', null, 'Face: tap the side a squad should watch. The arrow at each squad shows it. The rivals see what their men see, and when they spot your men holding a base they send a squad round behind them, sneaking.'),
    el('div', null, 'Scouts that stay still for two seconds in brush or inside a building are set up as snipers: longer range, better aim, and nobody sees them until they are close.'),
    el('div', null, 'Take the town: a base (A to D) is yours after four seconds with your men inside and nobody else, living or dead. Blue outline: yours. Red: theirs. Bases you hold restock your ammunition. Hold all of them through a whole turn to win.'),
  ]));
  const m = el('div', 'menu');
  m.append(btn('btn main', T('Back to the battle', 'Volver a la batalla'), close),
    btn('btn', T('Show the guide again', 'Ver la guía de nuevo'), () => { coach = { i: 0, picked: false, ok: {} }; close(); renderPanel(); }), btn('btn', T('Save and quit', 'Guardar y salir'), () => { if (b.phase === 'plan' || rt()) bt_save(b); leave(); }),
    b.cfg.campaign ? btn('btn danger', 'Retirarse', () => {             // in a campaign, a retreat is a lost battle: the dead stay dead
      bt_delete_save(); b.over = { victory: false, title: 'Retirada', text: 'Sacaste a tu gente.', summary: bt_summary(b) }; backToMap();
    }) : btn('btn danger', 'Abandon the battle', () => { bt_delete_save(); leave(); }));
  box.append(m); o.append(box); s.append(o);
}

// The hint under a squad's orders, in castellano.
function hintEs(s, kind) {
  const W = BT_ES.weapons[s.type], follow = b.civs.filter((q) => q.follow === s.id).length;
  if (mode === 'face') return 'Tocá el lado que tienen que vigilar. Lo que les tiran por la espalda es lo que más duele; si están en marcha, giran cuando llegan.';
  if (mode === 'ability') return kind === 'lure' ? 'Tocá dónde va la bengala (hasta 10 casilleros). Los muertos van al ruido durante dos turnos.' : 'Tocá un casillero a 3 o menos de donde para la escuadra. Necesitan 4 segundos tranquilos ahí para levantarla. Frena a los muertos; los tuyos la trepan, despacio.';
  if (s.state === 'broken') return 'Quebrados: corren a ponerse a salvo y no escuchan órdenes hasta que se rehacen. El que los venía siguiendo queda atrás.';
  if (follow) return `${follow} vecinos siguen a esta escuadra. Llevalos a la SALIDA verde de abajo; cerca de ella corren solos el último tramo. Son lentos: la escuadra los espera.`;
  if (b.objective === 'rescue' && b.civs.some((q) => q.follow === null)) return `${cap(W)}. Mandá una escuadra a la puerta de una casa marcada VECINOS: salen y la siguen, y el ruido atrae a los muertos.`;
  return `${cap(W)}${bt_type_stats(b.era, s.type).range ? '' : ', solo cuerpo a cuerpo'}.${s.type === 'scout' ? ' Quietos entre los yuyos o en un edificio, tiran sin que los vean.' : ''} Tocá el mapa para moverlos, o arrastrá un camino desde la escuadra.`;
}
const HELP_ES = [
  'Cada turno: das órdenes y después EJECUTAR. Se juegan diez segundos de batalla y no podés intervenir. En tiempo real la batalla corre sola: pausá cuando quieras para dar órdenes.',
  'Tocá una escuadra y después un casillero para mandarla ahí, o arrastrá un camino desde ella. Las órdenes siguen al turno siguiente.',
  'Fuego a discreción mata, pero cada tiro es ruido y el ruido trae muertos. No tirar: quedarse callados. Carga: cuerpo a cuerpo, sin munición ni tiros; sin camino, la escuadra va al enemigo más cercano que vea y cada uno se tira al que tiene más cerca, con formación o sin ella. Mantener la línea: cuerpo a cuerpo sin romper la fila; nadie persigue, y el que está en su lugar pega primero, más fuerte, y cuesta más voltearlo. Los golpes siempre cuentan, aunque sean muertos que solo caen con un tiro en la cabeza. Una escuadra sin munición pelea así igual. Replegarse: la escuadra corre al refugio, a la base tuya más cercana o a tu borde del mapa, y se da vuelta a mirar lo que dejó; elegí Caminar después para replegarse tirando.',
  'Corriendo se va rápido, pero nadie tira mientras corre. La ametralladora necesita un momento para armarse.',
  'La moral baja cuando caen hombres o los muertos rodean a una escuadra. Una escuadra quebrada corre a salvarse hasta que se rehace.',
  'Flechas rojas: adónde van los muertos que ves. Marcas rojas en el borde: por dónde entra la próxima oleada.',
  'De noche ves, y tirás, a cinco casilleros nomás. Con niebla, todavía menos; la lluvia tapa el ruido pero se tira peor.',
  'Por las ventanas pasan la vista y los tiros, no la gente. Al que está atrás de una ventana cuesta pegarle. Los muertos las rompen; una ventana rota se puede trepar o barricar, y una tapiada no la cruza nadie.',
  'Sigilo: mitad de velocidad, y nadie nota a la escuadra hasta que está cerca o abre fuego. A los muertos que no te vieron es más fácil voltearlos de un tiro en la cabeza, y caen sin ruido cuerpo a cuerpo. A los rivales que les tiran por la espalda (su flechita apunta adonde miran) se les va el ánimo rápido.',
  'Si liquidás a los rivales mandan una columna desde el norte con lo que les quedaba, nunca más de lo que trajeron. La franja ámbar en el borde norte quiere decir que ya viene.',
  'En la campaña nada se reabastece solo: una escuadra adentro del refugio o de una base tuya puede Reabastecer, una vez por turno, media carga por un suministro.',
  'Mirar: tocá el lado que tiene que vigilar una escuadra. La flechita de cada escuadra lo muestra. Los rivales ven lo que ven sus hombres, y cuando ven a los tuyos en una base mandan una escuadra a rodearlos, en sigilo.',
  'Los exploradores que se quedan quietos dos segundos entre los yuyos o adentro de un edificio son francotiradores: más alcance, mejor puntería, y nadie los ve hasta que está cerca.',
  'Tomar el barrio: una base (de la A a la D) es tuya después de cuatro segundos con tus hombres adentro y nadie más, ni vivo ni muerto. Borde azul: tuya. Rojo: de ellos. Las bases tuyas te reabastecen. Aguantalas todas un turno entero y ganaste.',
];

// ---------------------------------------------------------------- input
function toTile(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left - view.ox) / view.ts, (e.clientY - r.top - view.oy) / view.ts];
}
function squadAt(x, y) {
  let best = null, bd = 0.9;
  for (const s of b.squads.filter(bt_mine)) for (const m of bt_squad_men(b, s)) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = s; } }
  return best;
}
function bindInput() {
  cv.addEventListener('pointerdown', (e) => {
    if (!b || (playing && !rt()) || b.over) return;
    const [x, y] = toTile(e);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    drag = { id: e.pointerId, sx: x, sy: y, pts: [], squad: null, moved: false };
    const s = squadAt(x, y);
    if (s && mode !== 'ability' && mode !== 'face') { drag.squad = s.id; if (coach && !coach.picked) { coach.picked = true; renderPanel(); } if (sel !== s.id) { sel = s.id; renderPanel(); } }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const [x, y] = toTile(e);
    if (Math.hypot(x - drag.sx, y - drag.sy) > 0.8) drag.moved = true;
    if (drag.squad && drag.moved) {
      const last = drag.pts[drag.pts.length - 1];
      if (!last || Math.hypot(last[0] - x, last[1] - y) >= 1.5) drag.pts.push([x, y]);
    }
  });
  const end = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = null;
    if (!b || (playing && !rt()) || b.over || e.type === 'pointercancel') return;
    const [x, y] = toTile(e);
    const s = b.squads.find((q) => q.id === sel);
    if (mode === 'face' && s) {
      if (bt_face(b, s.id, x, y)) { mode = null; audio_play('order'); } else flash(T('Tap a little farther from the squad.', 'Tocá un poco más lejos de la escuadra.'));
      renderPanel(); return;
    }
    if (mode === 'ability' && s) {
      const err = bt_set_ability(b, s.id, x, y);
      if (err) flash(err); else { mode = null; audio_play('order'); }
      renderPanel(); return;
    }
    if (d.squad && d.moved && d.pts.length) {                                  // a drawn route
      d.pts.push([x, y]);
      if (!bt_order_move(b, d.squad, d.pts)) flash(T('They cannot get there.', 'No pueden llegar ahí.')); else audio_play('order');
      renderPanel(); return;
    }
    if (d.squad) return;                                                        // a tap on a squad selects it
    if (s && s.men.length) {
      if (s.state === 'broken') { flash(T(`${s.name} is broken and will not listen.`, `${s.name} están quebrados y no escuchan.`)); return; }
      if (!bt_order_move(b, s.id, [[x, y]])) flash(T('They cannot get there.', 'No pueden llegar ahí.')); else audio_play('order');
      renderPanel();
    }
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
}
let flashTimer = 0;
function flash(text) {
  const p = $('#battle .bt-panel .bt-hint');
  if (p) { p.textContent = text; p.classList.add('warn'); clearTimeout(flashTimer); flashTimer = setTimeout(() => p && p.classList.remove('warn'), 1600); }
  audio_play('warn');
}

// ---------------------------------------------------------------- drawing
function frame(now) {
  raf = requestAnimationFrame(frame);
  if (!b) return;
  let alpha = 1;
  if (playing) {
    const tickMs = 100 / speed;
    acc += Math.min(250, now - lastT); lastT = now;
    let n = 0;
    while (acc >= tickMs && b.phase === 'resolve' && !b.over && n < 8) { step(); acc -= tickMs; n++; }
    if (n) { vis = bt_visibility(b); if (b.t % 5 === 0) refresh(); }
    alpha = Math.min(1, acc / tickMs);
    if (b.phase !== 'resolve' || b.over) finishTurn();
    renderStatus();
  }
  draw(now, alpha);
}

const pos = (u, alpha) => { const p = prev.get(u.id); return p ? [p[0] + (u.x - p[0]) * alpha, p[1] + (u.y - p[1]) * alpha] : [u.x, u.y]; };

function draw(now, alpha) {
  const { ts, ox, oy, dpr } = view, c = ctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#0a0e0f'; c.fillRect(0, 0, view.W, view.H);
  const P = (x) => ox + x * ts, Q = (y) => oy + y * ts;
  // terrain
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const t = b.tiles[y * b.w + x], px = P(x), py = Q(y);
    const names = TILE_SPR[t], name = names[(x * 7 + y * 13) % names.length];
    if (!UI.sprite(c, b.era, name, px, py, ts)) { c.fillStyle = TILE_COL[t]; c.fillRect(px, py, ts + 0.5, ts + 0.5); }
    if (t === BTILE.DOOR) { c.fillStyle = 'rgba(122,85,40,.85)'; c.fillRect(px + ts * .15, py + ts * .15, ts * .7, ts * .7); }
    else if (t === BTILE.WINDOW) {
      const hp = b.windows[y * b.w + x];
      c.fillStyle = 'rgba(140,200,225,.85)'; c.fillRect(px + ts * .18, py + ts * .18, ts * .64, ts * .64);
      c.strokeStyle = '#2b383d'; c.lineWidth = 1; c.beginPath(); c.moveTo(px + ts / 2, py + ts * .18); c.lineTo(px + ts / 2, py + ts * .82); c.moveTo(px + ts * .18, py + ts / 2); c.lineTo(px + ts * .82, py + ts / 2); c.stroke();
      if (hp !== undefined && hp < 20) { c.strokeStyle = '#e2573f'; c.beginPath(); c.moveTo(px + ts * .25, py + ts * .3); c.lineTo(px + ts * .7, py + ts * .75); c.stroke(); }
    } else if (t === BTILE.BROKEN) {
      c.fillStyle = 'rgba(140,200,225,.6)';
      for (const [a, d] of [[.2, .3], [.6, .25], [.45, .65], [.75, .7]]) c.fillRect(px + a * ts, py + d * ts, ts * .1, ts * .1);
    }
  }
  // blood
  for (const d of decals) { c.fillStyle = d.man ? 'rgba(170,30,30,.55)' : 'rgba(90,20,20,.45)'; c.beginPath(); c.arc(P(d.x), Q(d.y), ts * .22, 0, 7); c.fill(); }
  // barricades
  for (const [k, hp] of Object.entries(b.barricades)) {
    const x = +k % b.w, y = Math.floor(+k / b.w), px = P(x), py = Q(y);
    c.fillStyle = '#6b4a22'; c.fillRect(px + 1, py + ts * .2, ts - 2, ts * .6);
    c.strokeStyle = '#c9a060'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px + 2, py + ts * .25); c.lineTo(px + ts - 2, py + ts * .75); c.moveTo(px + ts - 2, py + ts * .25); c.lineTo(px + 2, py + ts * .75); c.stroke();
    c.fillStyle = '#000'; c.fillRect(px + 2, py + ts - 4, ts - 4, 3); c.fillStyle = '#d99a2b'; c.fillRect(px + 2, py + ts - 4, (ts - 4) * Math.min(1, hp / 160), 3);
  }
  // fog: the map is known, the dead are only seen where your people can see
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!vis[y * b.w + x]) { c.fillStyle = 'rgba(4,6,8,.55)'; c.fillRect(P(x), Q(y), ts + 0.5, ts + 0.5); }
  if (bt_dark(b)) { c.fillStyle = 'rgba(10,14,40,.22)'; c.fillRect(P(0), Q(0), b.w * ts, b.h * ts); }
  drawWeather(now);
  // places that matter, over the fog so they are never lost: what to defend, whom to fetch, what to take
  if (b.refuge) place(b.refuge, `${T('REFUGE', 'REFUGIO')} ${Math.round(b.refuge.integrity)}%`, '#55b3c4', b.refuge.integrity < 50 && Math.sin(now / 160) > 0);
  (b.houses || []).forEach((h, i) => {
    const inside = b.civs.filter((q) => q.follow === null && (q.house || 0) === i && bt_in_house(b, Math.floor(q.x), Math.floor(q.y), 0)).length;
    if (inside) place(h, `${T('SURVIVORS', 'VECINOS')} ${inside}`, '#55b3c4', false);
  });
  if (b.exit) {                                                         // the way out, drawn over the fog: where the survivors must end up
    const e = b.exit, x = P(e.x0), y = Q(e.y0), w = (e.x1 - e.x0 + 1) * ts, h = (e.y1 - e.y0 + 1) * ts;
    c.fillStyle = 'rgba(88,184,120,.32)'; c.fillRect(x, y, w, h);
    c.strokeStyle = '#58b878'; c.lineWidth = 2; c.setLineDash([6, 4]); c.strokeRect(x + 1, y + 1, w - 2, h - 2); c.setLineDash([]);
    label(T('EXIT', 'SALIDA'), x + w / 2, y - 1, '#58b878');
  }
  for (const q of b.bases) {
    const col = q.owner === 'you' ? '#55b3c4' : q.owner === 'rival' ? '#e2573f' : '#c9c2ae';
    place(q, q.letter, col, false);
    if (q.by) { const w = (q.x1 - q.x0 + 1) * ts; c.fillStyle = '#000'; c.fillRect(P(q.x0), Q(q.y1 + 1) - 5, w, 4); c.fillStyle = q.by === 'you' ? '#55b3c4' : '#e2573f'; c.fillRect(P(q.x0), Q(q.y1 + 1) - 5, w * Math.min(1, q.prog / 4), 4); }
  }
  // lures
  for (const l of b.lures) { const r = ts * (0.6 + 0.4 * Math.sin(now / 200)); c.strokeStyle = 'rgba(240,196,122,.9)'; c.lineWidth = 2; c.beginPath(); c.arc(P(l.x), Q(l.y), r, 0, 7); c.stroke(); }
  // plan overlays: the next wave, orders, threat arrows
  if ((!playing && b.phase === 'plan') || rt()) {
    if (b.phase === 'plan') drawWave(now);
    b.squads.filter(bt_mine).forEach((s, i) => drawOrders(s, SQUAD_COL[i % SQUAD_COL.length], s.id === sel));
  }
  // people and the dead
  for (const z of b.zeds) {
    if (!vis[Math.floor(z.y) * b.w + Math.floor(z.x)]) continue;
    const [x, y] = pos(z, alpha), sz = ts * (z.special === 'brute' ? 1.05 : 0.85);
    if (!UI.sprite(c, b.era, 'z_' + z.special, P(x) - sz / 2, Q(y) - sz / 2, sz) && !UI.sprite(c, b.era, 'z_walker', P(x) - sz / 2, Q(y) - sz / 2, sz)) {
      c.fillStyle = '#b94a3c'; c.beginPath(); c.arc(P(x), Q(y), ts * .3, 0, 7); c.fill();
    }
    if (z.hp < z.max_hp) { c.fillStyle = '#000'; c.fillRect(P(x) - ts * .35, Q(y) + ts * .38, ts * .7, 2); c.fillStyle = '#e2573f'; c.fillRect(P(x) - ts * .35, Q(y) + ts * .38, ts * .7 * Math.max(0, z.hp / z.max_hp), 2); }
    if (!playing) {
      const to = bt_intent(b, z);
      if (to) arrow(P(z.x), Q(z.y), P(to[0]), Q(to[1]), 'rgba(226,87,63,.75)', ts);
    }
  }
  for (const cv2 of b.civs) {
    const [x, y] = pos(cv2, alpha), sz = ts * .8;
    c.fillStyle = 'rgba(85,179,196,.55)'; c.beginPath(); c.ellipse(P(x), Q(y) + ts * .3, ts * .3, ts * .1, 0, 0, 7); c.fill();
    if (!UI.sprite(c, b.era, 'human', P(x) - sz / 2, Q(y) - sz / 2, sz)) { c.fillStyle = '#55b3c4'; c.beginPath(); c.arc(P(x), Q(y), ts * .28, 0, 7); c.fill(); }
    if (cv2.bitten >= 0) { c.fillStyle = '#6a9a32'; c.beginPath(); c.arc(P(x) + ts * .3, Q(y) - ts * .3, ts * .1, 0, 7); c.fill(); }
    const esc = cv2.follow !== null ? bt_squad(b, cv2.follow) : null, mine = b.squads.filter(bt_mine);
    if (esc) {
      c.strokeStyle = SQUAD_COL[mine.indexOf(esc) % SQUAD_COL.length]; c.globalAlpha = .55; c.lineWidth = 1; c.setLineDash([2, 3]);
      c.beginPath(); c.moveTo(P(x), Q(y)); c.lineTo(P(esc.anchor[0]), Q(esc.anchor[1])); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    } else if (!bt_in_house(b, Math.floor(cv2.x), Math.floor(cv2.y), 0)) label('?', P(x), Q(y) - ts * .45, '#55b3c4');
  }
  for (const s of b.squads.filter((q) => !bt_mine(q))) for (const m of bt_squad_men(b, s)) {
    if (!vis[Math.floor(m.y) * b.w + Math.floor(m.x)]) continue;
    const [x, y] = pos(m, alpha), sz = ts * .82;
    c.fillStyle = 'rgba(226,87,63,.55)'; c.beginPath(); c.ellipse(P(x), Q(y) + ts * .3, ts * .32, ts * .12, 0, 0, 7); c.fill();
    if (!UI.sprite(c, b.era, 'raider', P(x) - sz / 2, Q(y) - sz / 2, sz)) { c.fillStyle = '#c9992a'; c.beginPath(); c.arc(P(x), Q(y), ts * .28, 0, 7); c.fill(); }
    if (m.hp < m.max_hp) { c.fillStyle = '#000'; c.fillRect(P(x) - ts * .35, Q(y) - ts * .5, ts * .7, 2); c.fillStyle = '#e2573f'; c.fillRect(P(x) - ts * .35, Q(y) - ts * .5, ts * .7 * Math.max(0, m.hp / m.max_hp), 2); }
    const ang = Math.atan2(s.facing[1], s.facing[0]), r = ts * .5, cx = P(x), cy = Q(y);       // where they are looking: come from the other side
    c.strokeStyle = 'rgba(255,190,160,.85)'; c.lineWidth = 1.6; c.beginPath();
    c.moveTo(cx + Math.cos(ang + 0.6) * r, cy + Math.sin(ang + 0.6) * r); c.lineTo(cx + Math.cos(ang) * (r + 4), cy + Math.sin(ang) * (r + 4)); c.lineTo(cx + Math.cos(ang - 0.6) * r, cy + Math.sin(ang - 0.6) * r); c.stroke();
  }
  b.squads.filter(bt_mine).forEach((s, i) => {
    const col = SQUAD_COL[i % SQUAD_COL.length];
    for (const m of bt_squad_men(b, s)) {
      const [x, y] = pos(m, alpha), sz = ts * .82;
      c.globalAlpha = bt_hidden(b, m) ? 0.55 : 1;
      c.strokeStyle = col; c.lineWidth = s.id === sel && (!playing || rt()) ? 2.2 : 1.4; c.beginPath(); c.ellipse(P(x), Q(y) + ts * .3, ts * .32, ts * .12, 0, 0, 7); c.stroke();
      if (!UI.sprite(c, b.era, 'soldier', P(x) - sz / 2, Q(y) - sz / 2, sz)) { c.fillStyle = col; c.beginPath(); c.arc(P(x), Q(y), ts * .28, 0, 7); c.fill(); }
      if (m.hp < m.max_hp) { c.fillStyle = '#000'; c.fillRect(P(x) - ts * .35, Q(y) - ts * .5, ts * .7, 2); c.fillStyle = '#58b878'; c.fillRect(P(x) - ts * .35, Q(y) - ts * .5, ts * .7 * Math.max(0, m.hp / m.max_hp), 2); }
      if (m.bitten >= 0) { c.fillStyle = '#6a9a32'; c.beginPath(); c.arc(P(x) + ts * .3, Q(y) - ts * .3, ts * .11, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    }
    if (s.men.length && (!playing || rt())) {
      const f = s.path.length ? (s.face_to || null) : s.facing, at = s.path.length ? s.path[s.path.length - 1] : s.anchor;
      if (f) { const ax = P(at[0]), ay = Q(at[1]); arrow(ax, ay, ax + f[0] * ts * 1.6, ay + f[1] * ts * 1.6, col, ts); }
    }
    if (s.men.length && s.state !== 'steady') {
      c.font = `bold ${Math.max(9, Math.floor(ts * .55))}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = s.state === 'broken' ? '#e2573f' : '#d4a52a'; c.fillText(s.state === 'broken' ? '!!' : '!', P(s.anchor[0]), Q(s.anchor[1]) - ts * .9);
    }
  });
  // effects
  for (let i = fxs.length - 1; i >= 0; i--) {
    const f = fxs[i], age = Math.max(0, (now - f.at) / 1000);
    const life = f.kind === 'shot' ? 0.14 : f.kind === 'noise' ? 0.6 : 0.45;
    if (age > life) { fxs.splice(i, 1); continue; }
    const a = 1 - age / life;
    if (f.kind === 'shot') {
      c.strokeStyle = f.heavy ? `rgba(255,200,90,${a})` : `rgba(255,236,170,${a * .9})`; c.lineWidth = f.heavy ? 1.6 : 1;
      c.beginPath(); c.moveTo(P(f.x0), Q(f.y0)); c.lineTo(P(f.x1), Q(f.y1)); c.stroke();
    } else if (f.kind === 'noise') {
      c.strokeStyle = `rgba(240,196,122,${a * .12})`; c.lineWidth = 1; c.beginPath(); c.arc(P(f.x), Q(f.y), ts * f.r * (age / life), 0, 7); c.stroke();
    } else if (f.kind === 'aoe' || f.kind === 'burst') {
      c.fillStyle = f.kind === 'aoe' ? `rgba(255,140,40,${a * .55})` : `rgba(120,170,60,${a * .5})`; c.beginPath(); c.arc(P(f.x), Q(f.y), ts * f.r, 0, 7); c.fill();
    } else if (f.kind === 'scream') {
      c.strokeStyle = `rgba(212,165,42,${a})`; c.lineWidth = 2; c.beginPath(); c.arc(P(f.x), Q(f.y), ts * (1 + 3 * (1 - a)), 0, 7); c.stroke();
    } else if (f.kind === 'turn' || f.kind === 'rise' || f.kind === 'bitten') {
      c.fillStyle = `rgba(106,154,50,${a * .7})`; c.beginPath(); c.arc(P(f.x), Q(f.y), ts * .6, 0, 7); c.fill();
    } else if (f.kind === 'caught') {
      c.strokeStyle = `rgba(255,236,170,${a})`; c.lineWidth = 2; c.beginPath(); c.arc(P(f.x), Q(f.y), ts * (0.5 + 1.2 * (1 - a)), 0, 7); c.stroke();
    } else if (f.kind === 'taken') {
      c.strokeStyle = `rgba(226,87,63,${a})`; c.lineWidth = 2; c.strokeRect(P(f.x) - ts, Q(f.y) - ts, ts * 2, ts * 2);
    } else if (f.kind === 'build' || f.kind === 'saved') {
      c.strokeStyle = `rgba(88,184,120,${a})`; c.lineWidth = 2; c.strokeRect(P(f.x) - ts / 2, Q(f.y) - ts / 2, ts, ts);
    } else if (f.kind === 'break' || f.kind === 'hurt') {
      c.fillStyle = `rgba(226,87,63,${a * (f.kind === 'hurt' ? .35 : .7)})`; c.beginPath(); c.arc(P(f.x), Q(f.y), ts * (f.kind === 'hurt' ? .35 : .7), 0, 7); c.fill();
    }
  }
  // the route being drawn
  if (drag && drag.squad && drag.pts.length) {
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.setLineDash([3, 4]); c.beginPath();
    c.moveTo(P(drag.sx), Q(drag.sy)); for (const p of drag.pts) c.lineTo(P(p[0]), Q(p[1])); c.stroke(); c.setLineDash([]);
  }
}

// A place on the map: a solid outline and a name tag above it.
function place(r, text, col, blink) {
  const c = ctx, { ts, ox, oy } = view, x = ox + r.x0 * ts, y = oy + r.y0 * ts, w = (r.x1 - r.x0 + 1) * ts, h = (r.y1 - r.y0 + 1) * ts;
  c.strokeStyle = blink ? '#e2573f' : col; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
  c.fillStyle = col; c.globalAlpha = 0.1; c.fillRect(x, y, w, h); c.globalAlpha = 1;
  label(text, x + w / 2, y - 1, col);
}
function label(text, x, y, col) {
  const c = ctx, fs = Math.max(9, Math.floor(view.ts * .6));
  c.font = `600 ${fs}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'bottom';
  const w = c.measureText(text).width + 8;
  c.fillStyle = 'rgba(10,14,15,.85)'; c.fillRect(x - w / 2, y - fs - 3, w, fs + 4);
  c.fillStyle = col; c.fillText(text, x, y);
}

function arrow(x0, y0, x1, y1, col, ts) {
  const c = ctx, dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
  if (d < 2) return;
  const L = Math.min(d, ts * 1.1), ux = dx / d, uy = dy / d, ex = x0 + ux * L, ey = y0 + uy * L;
  c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0 + ux * ts * .3, y0 + uy * ts * .3); c.lineTo(ex, ey);
  c.moveTo(ex, ey); c.lineTo(ex - ux * 5 - uy * 3.5, ey - uy * 5 + ux * 3.5); c.moveTo(ex, ey); c.lineTo(ex - ux * 5 + uy * 3.5, ey - uy * 5 - ux * 3.5); c.stroke();
}

function drawOrders(s, col, on) {
  if (!s.men.length) return;
  const c = ctx, { ts, ox, oy } = view, P = (x) => ox + x * ts, Q = (y) => oy + y * ts;
  if (s.path.length) {
    c.strokeStyle = col; c.globalAlpha = on ? 0.95 : 0.45; c.lineWidth = on ? 2.2 : 1.5; c.setLineDash([5, 4]);
    c.beginPath(); c.moveTo(P(s.anchor[0]), Q(s.anchor[1])); for (const p of s.path) c.lineTo(P(p[0]), Q(p[1])); c.stroke(); c.setLineDash([]);
    const end = s.path[s.path.length - 1];
    c.beginPath(); c.arc(P(end[0]), Q(end[1]), ts * .25, 0, 7); c.stroke();
    const r = bt_reach(b, s);                                          // where they will be when the turn ends
    c.fillStyle = col; c.beginPath(); c.arc(P(r[0]), Q(r[1]), ts * .2, 0, 7); c.fill();
    c.globalAlpha = 1;
  }
  if (s.ability) {
    const x = P(s.ability.x), y = Q(s.ability.y);
    c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([2, 2]);
    if (s.ability.kind === 'barricade') c.strokeRect(x + 1, y + 1, ts - 2, ts - 2); else { c.beginPath(); c.arc(x + ts / 2, y + ts / 2, ts * .45, 0, 7); c.stroke(); }
    c.setLineDash([]);
  }
  const tag = { hold: 'quiet', melee: 'charge', guard: 'hold' }[s.stance];
  if (on && tag) {
    c.font = `${Math.max(9, Math.floor(ts * .5))}px ${MONO}`; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(tag, P(s.anchor[0]), Q(s.anchor[1]) - ts * .9);
  }
}

// Rain: slanted streaks drifting down; fog: pale banks that breathe.
function drawWeather(now) {
  const w = b.cfg.weather, c = ctx, { ts, ox, oy } = view, W = b.w * ts, H = b.h * ts, P = (x) => ox + x * ts, Q = (y) => oy + y * ts;
  if (w === 'rain') {
    c.strokeStyle = 'rgba(180,200,225,.55)'; c.lineWidth = 1.2; c.beginPath();
    for (let i = 0; i < 140; i++) {
      const x = ((i * 97.3 + now * 0.05) % W), y = ((i * 53.7 + now * 0.4) % H);
      c.moveTo(P(0) + x, Q(0) + y); c.lineTo(P(0) + x - 3, Q(0) + y + 9);
    }
    c.stroke();
    c.fillStyle = 'rgba(20,30,45,.12)'; c.fillRect(P(0), Q(0), W, H);
  } else if (w === 'fog') {
    for (let i = 0; i < 5; i++) {
      const y = (i + 0.5) * H / 5, a = 0.12 + 0.06 * Math.sin(now / 1500 + i);
      c.fillStyle = `rgba(200,205,210,${a.toFixed(3)})`; c.fillRect(P(0), Q(0) + y - H / 10, W, H / 5);
    }
  }
}

function drawWave(now) {
  const c = ctx, { ts, ox, oy } = view, pulse = 0.45 + 0.35 * Math.sin(now / 260);
  if (b.reinf && b.reinf.coming) { c.fillStyle = `rgba(226,170,50,${0.35 + pulse * 0.6})`; c.fillRect(ox, oy, b.w * ts, ts * .7); label(T('REINFORCEMENTS', 'REFUERZOS'), ox + b.w * ts / 2, oy + ts * 1.8, '#e2aa32'); }     // the rival column, along the whole north edge
  const w = b.wave; if (!w || !w.entries) return;
  c.fillStyle = `rgba(226,87,63,${pulse})`;
  for (const e of w.entries) {
    if (e.side === 'north') c.fillRect(ox + (e.at - 2.5) * ts, oy, ts * 6, ts * .35);
    else if (e.side === 'west') c.fillRect(ox, oy + (e.at - 2.5) * ts, ts * .35, ts * 6);
    else c.fillRect(ox + b.w * ts - ts * .35, oy + (e.at - 2.5) * ts, ts * .35, ts * 6);
  }
}

window.OB_BATTLE = { setup, resume, start, get battle() { return b; } };
})();
