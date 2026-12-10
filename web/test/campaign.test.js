const assert = require('assert');
const { OB } = require('./helpers');

const mk = (cfg) => OB.cp_new(Object.assign({ seed: 3 }, cfg));
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const fakeBattle = (cs, victory, losses = 0) => ({ over: { victory }, kills: 5, saved: 0, squads: cs.op.cfg.company.map((q, i) => ({ side: 'you', cid: q.id, men: { length: Math.max(0, q.men - (i === 0 ? losses : 0)) } })) });

{ // the map of Zona Norte: links both ways, everything reachable, the factions where they belong
  const Z = OB.CP_ZONES;
  for (const [id, z] of Object.entries(Z)) {
    for (const n of z.adj) assert(Z[n] && Z[n].adj.includes(id), `${id} <-> ${n}`);
    assert.strictEqual(z.places.length, 4, `${id} has four places for battles`);
  }
  const seen = new Set(['florida']), todo = ['florida'];
  while (todo.length) for (const n of Z[todo.pop()].adj) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  assert.strictEqual(seen.size, Object.keys(Z).length, 'one connected map');
  const cs = mk({});
  assert.strictEqual(cs.zones.florida.owner, 'you'); assert.strictEqual(cs.zones.campomayo.owner, 'military');
  assert.strictEqual(cs.zones.sanisidro.owner, 'cult'); assert.strictEqual(cs.zones.martinez.owner, 'enclave');
  assert.deepStrictEqual(cs.company.map((q) => q.type), ['line', 'shield', 'line', 'scout']);
  assert(cs.company.every((q) => q.name.includes(q.call)), 'squads named for barrios');
}
{ // day one: clear what is next door, trade with the Unicenter, or rest; no faction borders you yet
  const cs = mk({});
  const kinds = OB.cp_ops(cs).map((o) => o.kind + ':' + (o.zone || ''));
  for (const k of ['clear:olivos', 'clear:munro', 'clear:martelli', 'trade:martinez', 'rest:']) assert(kinds.includes(k), k);
  assert(!kinds.some((k) => k.startsWith('assault')));
  assert(OB.cp_choose(cs, { kind: 'assault', zone: 'pilar' }).error, 'not next door');
}
{ // a battle: your company with its names and its men, the district's places; the outcome changes the map; the night comes
  const cs = mk({});
  cs.company[0].men = 4;
  const r = OB.cp_choose(cs, { kind: 'clear', zone: 'olivos' });
  assert(r.battle && r.battle.objective === 'take' && r.battle.rivals === 'none');
  const b = OB.bt_new(r.battle);
  const mine = b.squads.filter(OB.bt_mine);
  assert.strictEqual(mine.length, 4); assert.strictEqual(mine[0].men.length, 4, 'the men it has left'); assert.strictEqual(mine[0].name, cs.company[0].name);
  assert(b.bases.some((q) => q.name === 'Puerto de Olivos'), 'the places of Olivos');
  assert(OB.cp_ops(cs).length === 0, 'nothing else while the battle is on');
  const day = cs.day, sup = cs.supplies;
  OB.cp_finish_battle(cs, fakeBattle(cs, true, 2));
  assert.strictEqual(cs.zones.olivos.owner, 'you'); assert.strictEqual(cs.zones.olivos.dead, 0);
  assert.strictEqual(cs.company[0].men, 2, 'the dead stay dead');
  assert.strictEqual(cs.day, day + 1); assert(cs.supplies > sup, 'the spoils and the districts pay');
  // a lost clearing draws more of the dead
  const l = mk({}); const d0 = l.zones.munro.dead;
  OB.cp_choose(l, { kind: 'clear', zone: 'munro' }); OB.cp_finish_battle(l, fakeBattle(l, false));
  assert.strictEqual(l.zones.munro.owner, null); assert.strictEqual(l.zones.munro.dead, Math.min(3, d0 + 1));
  // a squad with nobody left is struck off
  const w = mk({}); OB.cp_choose(w, { kind: 'clear', zone: 'munro' }); OB.cp_finish_battle(w, fakeBattle(w, true, 99));
  assert.strictEqual(w.company.length, 3);
}
{ // refitting: recruits fill the gaps; a new squad costs recruits and supplies; machine guns need Campo de Mayo
  const cs = mk({});
  cs.company[0].men = 2; cs.recruits = 3;
  assert.strictEqual(OB.cp_refill(cs, cs.company[0].id), null);
  assert.strictEqual(cs.company[0].men, 5); assert.strictEqual(cs.recruits, 0);
  cs.recruits = 20; cs.supplies = 20;
  assert(/Campo de Mayo/.test(OB.cp_raise(cs, 'heavy')));
  cs.zones.campomayo.owner = 'you';
  assert.strictEqual(OB.cp_raise(cs, 'heavy'), null);
  assert.strictEqual(cs.company.length, 5); assert.strictEqual(cs.supplies, 20 - 8);
  assert(OB.cp_raise(cs, 'scout'), 'five squads at most');
}
{ // a threat: defend it (a battle), abandon it (at once), or leave it and lose it in the night
  const cs = mk({});
  cs.zones.munro.owner = 'you'; cs.threat = { zone: 'munro', by: 'raiders' };
  const kinds = OB.cp_ops(cs).map((o) => o.kind);
  assert(kinds.includes('defend') && kinds.includes('abandon'));
  const r = OB.cp_choose(cs, { kind: 'defend', zone: 'munro' });
  assert(r.battle.defend && r.battle.rivals === 'raiders' && r.battle.rival_squads >= 2);
  const b = OB.bt_new(r.battle);
  assert(b.bases.every((q) => q.owner === 'you'), 'you start holding the district');
  OB.cp_finish_battle(cs, fakeBattle(cs, false));
  assert.strictEqual(cs.zones.munro.owner, 'raiders', 'lost to them');
  assert(cs.truce.raiders >= cs.day, 'and they need a few days before they come again');
  const a = mk({}); a.zones.munro.owner = 'you'; a.threat = { zone: 'munro', by: 'dead' };
  OB.cp_choose(a, { kind: 'abandon', zone: 'munro' });
  assert(a.zones.munro.owner === null && a.zones.munro.dead === 3 && !a.threat && a.day === 1, 'abandoning is immediate and takes no day');
  const n = mk({}); n.zones.munro.owner = 'you'; n.threat = { zone: 'munro', by: 'military' };
  OB.cp_choose(n, { kind: 'rest' });
  assert.strictEqual(n.zones.munro.owner, 'military', 'nobody stood for it');
  const h = mk({}); h.threat = { zone: 'florida', by: 'dead' };
  assert(!OB.cp_ops(h).some((o) => o.kind === 'abandon'), 'Florida cannot be abandoned');
  const r2 = OB.cp_choose(h, { kind: 'defend', zone: 'florida' });
  assert(r2.battle.objective === 'hold' && r2.battle.refuge_name === 'Gimnasio de la escuela');
  h.supplies = 10; h.recruits = 6;
  OB.cp_finish_battle(h, fakeBattle(h, false));
  assert(!h.over && h.zones.florida.owner === 'you', 'losing a defence of Florida does not end it');
  assert(h.supplies <= 5 + 4 && h.zones.florida.dead === 1 && h.log.some((l) => /Florida/.test(l.text) && /mitad/.test(l.text)), 'but it is sacked and scarred');
  const g = mk({}); g.zones.florida.dead = 2; g.threat = { zone: 'florida', by: 'dead' };
  OB.cp_choose(g, { kind: 'defend', zone: 'florida' }); OB.cp_finish_battle(g, fakeBattle(g, false));
  assert(g.over && !g.over.victory && /Florida/.test(g.over.title), 'the third time the dead have it, and it is over');
}
{ // every encounter can be met with every choice, and each changes something
  for (const e of OB.CP_EVENTS) {
    for (let seed = 1; seed <= 6; seed++) {
      const cs = mk({ seed });
      for (const id of ['munro', 'boulogne', 'olivos']) cs.zones[id].owner = 'you';            // a frontier with everybody
      cs.zones.olivos.dead = 0; cs.zones.martelli.dead = 3;
      const d = e.when(cs);
      if (!d) continue;
      cs.event = { id: e.id, data: d };
      const view = OB.cp_event_view(cs);
      assert(view.text.length > 20 && view.choices.length >= 2, e.id);
      for (let i = 0; i < view.choices.length; i++) {
        const c = JSON.parse(JSON.stringify(cs));
        const what = OB.cp_decide(c, i);
        assert(typeof what === 'string' && what.length, `${e.id} choice ${i}`);
        assert(!c.event);
      }
    }
  }
  // the horde can be led into a rival's district, which may lose it
  const cs = mk({});
  cs.zones.munro.owner = 'you'; cs.zones.boulogne.dead = 2; cs.supplies = 5;
  cs.event = { id: 'horde', data: { zone: 'munro', from: 'boulogne', lure: 'pacheco' } };
  const v = OB.cp_event_view(cs), lure = v.choices.findIndex((c) => /Llevarla a/.test(c.label));
  OB.cp_decide(cs, lure);
  assert(cs.zones.pacheco.dead >= 2 && cs.supplies === 3);
}
{ // the night: districts pay, the dead spread, factions move; one of the two ways to win
  const cs = mk({});
  const s0 = cs.supplies, r0 = cs.recruits;
  OB.cp_choose(cs, { kind: 'rest' });
  assert(cs.supplies > s0 && cs.recruits >= r0 + 3);
  const w = mk({});
  for (const id of ['olivos', 'munro', 'martelli', 'martinez', 'boulogne', 'sanisidro', 'tigre', 'carapachay', 'villaadelina']) w.zones[id].owner = 'you';
  w.story = [3, 6, 8]; w.day = 4;
  OB.cp_choose(w, { kind: 'rest' });
  assert(!w.over && w.threat && w.threat.finale && w.threat.zone === 'florida', 'ten districts bring the last night to Florida');
  const fo = OB.cp_ops(w).filter((o) => o.zone === 'florida' && o.kind === 'defend');
  assert(fo.length === 1 && fo[0].finale && OB.cp_op_words(w, fo[0]).title === 'La última noche');
  const lose = JSON.parse(JSON.stringify(w)), cfg = OB.cp_choose(w, fo[0]).battle;
  assert(cfg.finale && cfg.objective === 'hold' && cfg.turns === 10);
  assert(OB.bt_new(cfg).report.some((l) => /última noche/.test(l)));
  OB.cp_finish_battle(w, fakeBattle(w, true));
  assert(w.over && w.over.victory && w.over.title === 'Zona Norte', 'the last night held: the zona norte is yours');
  // lost: the tide goes past Florida through two barrios, and comes back when there are ten again
  OB.cp_choose(lose, OB.cp_ops(lose).find((o) => o.finale));
  OB.cp_finish_battle(lose, fakeBattle(lose, false, 2));
  assert(!lose.over && OB.cp_mine(lose).length === 8 && lose.zones.florida.owner === 'you' && lose.finale_tries === 1, 'a lost last night costs two barrios, not the campaign');
  assert(!(lose.threat && lose.threat.finale));
}
{ // the story: at three, six and eight barrios, something about what is coming, and a choice
  const cs = mk({ seed: 3 });
  cs.zones.olivos.owner = 'you'; cs.zones.munro.owner = 'you';
  OB.cp_choose(cs, { kind: 'rest' });
  assert(cs.event && cs.event.id === 'story' && cs.event.data.n === 3, 'three barrios: the radio');
  const v = OB.cp_event_view(cs);
  assert(/General Paz/.test(v.text) && v.choices.length === 2);
  const r0 = cs.recruits; OB.cp_decide(cs, 0);
  assert(cs.recruits === r0 + 3 && !cs.event);
  for (let i = 0; i < 4 && !cs.over; i++) { if (cs.event) assert(cs.event.id !== 'story' || cs.event.data.n !== 3, 'told once'), OB.cp_decide(cs, 0); else OB.cp_choose(cs, { kind: 'rest' }); }
  const six = mk({ seed: 4 });
  for (const id of ['olivos', 'munro', 'martelli', 'carapachay', 'villaadelina']) six.zones[id].owner = 'you';
  six.story = [3];
  OB.cp_choose(six, { kind: 'rest' });
  assert(six.event && six.event.data.n === 6);
  OB.cp_decide(six, 0);
  assert(six.zones.florida.fort === 1, 'the deserter shows where to wall Florida');
}
{ // deterministic, and a save goes on as if it had not been saved
  const run = (cs) => { for (let i = 0; i < 6 && !cs.over; i++) { if (cs.event) OB.cp_decide(cs, 0); else OB.cp_choose(cs, { kind: 'rest' }); } return cs; };
  const a = run(mk({ seed: 9 })), b = run(mk({ seed: 9 }));
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
  const st = memStore(); OB.cp_save(a, st); const c = OB.cp_load(st);
  run(a); run(c);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(c));
  assert(OB.cp_has_save(st) || a.over);
}
{ // every kind of operation makes a battle that can be fought to its end
  const cs = mk({});
  cs.zones.munro.owner = 'you'; cs.zones.olivos.survivors = 2;
  const cfgs = [OB.cp_battle_cfg(cs, { kind: 'clear', zone: 'olivos' }), OB.cp_battle_cfg(cs, { kind: 'assault', zone: 'boulogne', by: 'raiders' }),
    OB.cp_battle_cfg(cs, { kind: 'defend', zone: 'munro', by: 'dead' }), OB.cp_battle_cfg(cs, { kind: 'defend', zone: 'munro', by: 'cult' }), OB.cp_battle_cfg(cs, { kind: 'rescue', zone: 'olivos' })];
  for (const cfg of cfgs) { const b = OB.bt_new(cfg); for (let t = 0; t < 14 && !b.over; t++) OB.bt_run_turn(b); assert(b.over, cfg.op); }
}
{ // each district's battles are fought on its own drawn map: the river where it is, its four places as the buildings A to D
  for (const [id, z] of Object.entries(OB.CP_ZONES)) {
    const cs = mk({}); cs.zones[id].owner = null;
    for (const n of z.adj) cs.zones[n].owner = 'you';
    const cfg = OB.cp_battle_cfg(cs, { kind: 'clear', zone: id });
    assert(cfg.layout, `${id} has a map`);
    for (let seed = 1; seed <= 3; seed++) {
      const b = OB.bt_new(Object.assign({}, cfg, { seed }));
      assert.deepStrictEqual(b.bases.map((q) => q.name), z.places, `${id}: the places, in order`);
      for (const q of b.bases) assert(q.x1 >= q.x0 && q.y1 >= q.y0, `${id}: a room inside ${q.name}`);
      const north = []; for (let x = 0; x < b.w; x++) if (OB.bt_cost(b, x, 'z') !== Infinity) north.push(x);
      const fz = OB.bt_dijkstra(b, north, 'z');
      const south = OB.bt_idx(b, Math.floor(b.w / 2), b.h - 2), fh = OB.bt_dijkstra(b, [south], 'h');
      for (const q of b.bases) {
        assert(fz[OB.bt_idx(b, q.x0, q.y0)] < Infinity, `${id}: the dead can reach ${q.name}`);
        assert(fh[OB.bt_idx(b, q.x0, q.y0)] < Infinity, `${id}: your men can walk into ${q.name}`);
      }
      for (const s of b.squads) for (const m of OB.bt_squad_men(b, s)) assert(OB.bt_passable(b, m.x, m.y, 'h'), `${id}: nobody starts in the river`);
      if (z.layout.water) assert(b.tiles.includes(OB.BTILE.WATER), `${id}: the water is there`);
    }
    const ff = OB.bt_new(Object.assign({}, cfg, { objective: 'take', rivals: 'raiders', seed: 2 }));
    for (let t = 0; t < 14 && !ff.over; t++) OB.bt_run_turn(ff);
    assert(ff.over, `${id}: a fight there comes to an end`);
  }
  const cs = mk({}); const b = OB.bt_new(OB.cp_battle_cfg(cs, { kind: 'clear', zone: 'olivos' }));
  assert.strictEqual(b.squads.find(OB.bt_mine).type_name, 'Fusileros', 'the squads keep their campaign names');
}
{ // the pressure from the first night: a horde for Florida, battles cost supplies, the empty districts get worse
  const cs = mk({});
  assert.strictEqual(cs.supplies, 6); assert(cs.zones.martelli.dead === 2 && cs.zones.tigre.dead === 3 && cs.zones.escobar.dead === 3, 'next door as before, the rest worse');
  OB.cp_choose(cs, { kind: 'rest' });
  assert(cs.threat && cs.threat.zone === 'florida' && cs.threat.by === 'dead', 'the first night, a horde comes for Florida');
  if (cs.event) { cs.event = null; cs.threat = { zone: 'florida', by: 'dead' }; }
  const s0 = cs.supplies; assert(OB.cp_choose(cs, { kind: 'defend', zone: 'florida' }).battle);
  assert.strictEqual(cs.supplies, s0 - 1, 'a battle costs a supply of fuel and food');
  OB.cp_finish_battle(cs, fakeBattle(cs, true));
  const poor = mk({}); poor.supplies = 0;
  assert(/no sale nadie/.test(OB.cp_choose(poor, { kind: 'clear', zone: 'olivos' }).error), 'without a supply nobody goes out');
  assert(!OB.cp_choose(poor, { kind: 'rest' }).error, 'but resting is free');
  const e = mk({ difficulty: 'easy' });
  assert.strictEqual(e.supplies, 10); assert.strictEqual(OB.CP_DIFF.easy.cost, 0, 'easy is the gentler first version');
  const esc = mk({}); esc.zones.escobar.dead = 1;
  for (let i = 0; i < 4 && !esc.over; i++) { if (esc.event) OB.cp_decide(esc, 0); esc.threat = null; OB.cp_choose(esc, { kind: 'rest' }); }
  assert(esc.log.some((l) => /El brote empeora/.test(l.text)), 'the outbreak gets worse every few days');
}
{ // restocking in a campaign battle: never by itself, your call, one supply, inside a base you hold, once a turn
  const cs = mk({}); cs.supplies = 6;
  const r = OB.cp_choose(cs, { kind: 'clear', zone: 'olivos' });
  assert(r.battle.paid_restock && r.battle.supplies === 5, 'the battle carries what is left after the day\'s cost');
  const b = OB.bt_new(r.battle); b.zeds.length = 0; b.wave.count = 0;
  const s = b.squads.find(OB.bt_mine), q = b.bases[0];
  q.owner = 'you'; s.ammo = 10;
  assert.strictEqual(OB.bt_restock_block(b, s), 'away', 'not out in the street');
  s.anchor = [(q.x0 + q.x1 + 1) / 2, (q.y0 + q.y1 + 1) / 2];
  for (const m of OB.bt_squad_men(b, s)) { m.x = s.anchor[0]; m.y = s.anchor[1]; }
  assert.strictEqual(OB.bt_restock(b, s.id), null);
  assert(s.ammo > 10 && b.spent === 1, 'half the ammunition for one supply');
  assert.strictEqual(OB.bt_restock(b, s.id), 'done', 'once a turn');
  const before = s.ammo; s.path = [];
  OB.bt_run_turn(b);
  assert(s.ammo <= before, 'nothing restocks by itself at the end of the turn');
  b.cfg.supplies = 1; assert.strictEqual(OB.bt_restock_block(b, s), 'poor', 'not with nothing left');
  b.over = { victory: true }; const sup = cs.supplies;
  OB.cp_finish_battle(cs, b);
  assert(cs.log.some((l) => /reabastecer/.test(l.text)) && cs.supplies < sup + 2 + 10, 'the campaign pays for it');
  const free = OB.bt_new({ objective: 'take', seed: 3 });
  assert.strictEqual(OB.bt_restock_block(free, free.squads[0]), 'none', 'outside the campaign it stays automatic');
}
{ // ammunition belongs to the squad: what is not fired comes back to the campaign; reloading costs a supply a half load
  const cs = mk({});
  const q = cs.company[0], full = OB.cp_ammo_max(q);
  assert.strictEqual(OB.cp_ammo(q), full);
  const r = OB.cp_choose(cs, { kind: 'clear', zone: 'olivos' });
  assert.strictEqual(r.battle.company[0].ammo, full);
  const b = OB.bt_new(r.battle);
  b.squads.find(OB.bt_mine).ammo = 37; b.over = { victory: true };
  OB.cp_finish_battle(cs, b);
  assert.strictEqual(cs.company[0].ammo, 37, 'the rest comes back');
  if (cs.event) cs.event = null;
  const r2 = OB.cp_battle_cfg(cs, { kind: 'clear', zone: 'munro' });
  assert.strictEqual(r2.company[0].ammo, 37, 'and goes into the next fight');
  cs.supplies = 1;
  assert.strictEqual(OB.cp_reload(cs, q.id), null);
  assert(cs.company[0].ammo === 37 + Math.ceil(full / 2) && cs.supplies === 0, 'half a load for a supply');
  assert(OB.cp_reload(cs, q.id), 'not without supplies');
  const old = mk({}); delete old.company[0].ammo; assert.strictEqual(OB.cp_ammo(old.company[0]), full, 'old saves come full');
}
{ // melee: no shots, no ammunition spent; with no route the squad closes in; blows count against the head-shot dead
  const b = OB.bt_new({ objective: 'take', rivals: 'none', zombies: 'classic', seed: 4 });
  b.zeds.length = 0; b.wave.count = 0;
  const s = b.squads.find(OB.bt_mine);
  OB.bt_set(b, s.id, { stance: 'melee' });
  const z = OB.bt_spawn_zed(b, s.anchor[0], s.anchor[1] - 4, 'walker');
  const ammo = s.ammo, start = [s.anchor[0], s.anchor[1]];
  OB.bt_begin_turn(b);
  let shots = 0; for (let i = 0; i < 80 && b.phase === 'resolve'; i++) shots += OB.bt_tick(b).filter((f) => f.kind === 'shot' && Math.hypot(f.x0 - s.anchor[0], f.y0 - s.anchor[1]) < 3).length;
  assert.strictEqual(s.ammo, ammo, 'not a bullet');
  assert(!b.zeds.includes(z) || z.hp < z.max_hp, 'they got their hands on it');
  assert(Math.hypot(s.anchor[0] - start[0], s.anchor[1] - start[1]) > 0.5 || !b.zeds.includes(z), 'they went for it');
}
{ // a defence against the dead that held on the clock is graded: clean, costly, or by a hair (the dead already inside)
  const hold = (seed, integrity, inside) => {
    const cs = mk({ seed }); cs.threat = { zone: 'florida', by: 'dead' }; cs.supplies = 10; cs.recruits = 6;
    const r = OB.cp_choose(cs, { kind: 'defend', zone: 'florida' });
    const b = OB.bt_new(r.battle), R = b.refuge;
    b.zeds = []; for (let i = 0; i < inside; i++) b.zeds.push({ x: R.x0 + 0.5, y: R.y0 + 0.5, hp: 1 });
    R.integrity = integrity; b.turn = b.turns; OB.bt_check_over(b, true);
    assert(b.over && b.over.victory);
    const sup = cs.supplies, rec = cs.recruits, dead = cs.zones.florida.dead;
    OB.cp_finish_battle(cs, b);
    return { cs, b, sup, rec, dead };
  };
  const clean = hold(1, 90, 0);
  assert.strictEqual(clean.b.over.margin, 'clean'); assert(clean.cs.log.some((l) => /aguantó entera/.test(l.text)));
  const costly = hold(1, 50, 1);
  assert.strictEqual(costly.b.over.margin, 'costly'); assert(costly.cs.log.some((l) => /golpeada/.test(l.text)));
  const bare = hold(1, 8, 3);
  assert.strictEqual(bare.b.over.margin, 'barely'); assert(/de milagro/.test(bare.b.over.title) && /3 muertos adentro/.test(bare.b.over.text) && /El refugio \(Gimnasio de la escuela\)/.test(bare.b.over.text));
  assert(bare.cs.log.some((l) => /de milagro/.test(l.text) && /3 muertos adentro \(Gimnasio de la escuela, al 8%\)/.test(l.text)), 'the campaign says what happened');
  assert(bare.cs.zones.florida.dead === bare.dead + 1 && !bare.cs.over, 'Florida is scarred, but the campaign goes on');
  // the same night, held cleanly, leaves more behind than the one held by a hair
  assert(bare.cs.recruits < clean.cs.recruits && bare.cs.supplies < clean.cs.supplies);
  const worst = (() => { const cs = mk({ seed: 1 }); cs.zones.florida.dead = 2; cs.threat = { zone: 'florida', by: 'dead' };
    const b = OB.bt_new(OB.cp_choose(cs, { kind: 'defend', zone: 'florida' }).battle); b.zeds = []; b.refuge.integrity = 5; b.turn = b.turns; OB.bt_check_over(b, true);
    OB.cp_finish_battle(cs, b); return cs; })();
  assert(!worst.over && worst.zones.florida.dead === 2, 'a night that held never ends the campaign by itself');
}
{ // holding ground: hand to hand without leaving the line; the dead come to it, and it costs fewer men than a charge
  const run = (stance, seed) => {
    const b = OB.bt_new({ objective: 'take', rivals: 'none', zombies: 'classic', seed, forces: ['line'] });
    b.zeds.length = 0; b.wave.count = 0;
    const s = b.squads.find(OB.bt_mine), start = [s.anchor[0], s.anchor[1]], men = s.men.length, ammo = s.ammo;
    assert(OB.bt_set(b, s.id, { stance }) && s.stance === stance);
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28, r = 4 + (i % 3) * 2; OB.bt_spawn_zed(b, s.anchor[0] + Math.cos(a) * r, s.anchor[1] + Math.sin(a) * r, i % 4 ? 'walker' : 'runner'); }
    let moved = 0, broke = false;                                         // a squad that breaks runs, whatever its orders
    for (let t = 0; t < 3 && !b.over; t++) { OB.bt_begin_turn(b); for (let i = 0; i < 120 && b.phase === 'resolve'; i++) { OB.bt_tick(b); if (s.state === 'broken') broke = true; if (!broke) moved = Math.max(moved, Math.hypot(s.anchor[0] - start[0], s.anchor[1] - start[1])); } }
    return { lost: men - s.men.length, kills: s.kills, moved, spent: ammo - s.ammo };
  };
  let guard = 0, charge = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const g = run('guard', seed), c = run('melee', seed);
    assert.strictEqual(g.spent, 0, 'not a bullet'); assert(g.kills > 0, 'they strike what comes');
    assert(g.moved < 0.05, `the line stays where it was put (${g.moved})`);
    guard += g.lost; charge += c.lost;
  }
  assert(guard < charge, `holding ground costs fewer men than charging (${guard} vs ${charge})`);
}
{ // the factions think: each follows a plan drawn from what it is like, for a few days, and the plans differ game to game
  const plans = new Set();
  for (let seed = 1; seed <= 12; seed++) { const cs = mk({ seed }); OB.cp_choose(cs, { kind: 'rest' }); for (const f of OB.CP.HOSTILE) if (cs.ai[f]) plans.add(f + ':' + cs.ai[f].plan); }
  assert(plans.size >= 8, `a dozen games, many different first nights (${[...plans].join(' ')})`);
  for (const f of OB.CP.HOSTILE) for (const p of Object.keys(OB.CP_AI[f].plans)) assert(OB.CP_RUMOURS[p], p);
  // every plan does what it says, sooner or later
  const tryPlan = (f, plan, setup, check) => {
    for (let seed = 1; seed <= 40; seed++) {
      const cs = mk({ seed }); setup(cs); cs.ai = { [f]: { plan, until: cs.day + 9, str: 0 } };
      const fickle = OB.CP_AI[f].fickle; OB.CP_AI[f].fickle = 0;
      const before = JSON.parse(JSON.stringify(cs)); OB.cp_faction_night(cs, f); OB.CP_AI[f].fickle = fickle;
      if (check(cs, before)) return true;
    }
    return false;
  };
  assert(tryPlan('raiders', 'loot', (cs) => { cs.zones.munro.owner = 'you'; cs.supplies = 9; }, (cs, b) => cs.supplies < b.supplies && cs.log.some((l) => /emboscaron/.test(l.text))), 'loot: they hit your supply runs');
  assert(tryPlan('raiders', 'feud', (cs) => { cs.zones.sanisidro.owner = 'cult'; cs.zones.martinez.owner = 'cult'; }, (cs, b) => Object.keys(cs.zones).some((id) => b.zones[id].owner === 'cult' && cs.zones[id].owner === 'raiders') || cs.log.some((l) => /sacaron corriendo/.test(l.text))), 'feud: they fight another faction');
  assert(tryPlan('cult', 'convert', () => {}, (cs, b) => Object.keys(cs.zones).some((id) => cs.zones[id].dead > b.zones[id].dead)), 'convert: the dead let in next door');
  assert(tryPlan('military', 'regroup', () => {}, (cs) => cs.ai.military.str === 1), 'regroup: they gather people');
  assert(tryPlan('raiders', 'raid', (cs) => { cs.zones.munro.owner = 'you'; }, (cs) => cs.threat && cs.threat.by === 'raiders'), 'raid: they come for you');
  // and what they gathered shows up in the next fight against them, then it is spent
  const cs = mk({}); cs.zones.munro.owner = 'you'; cs.supplies = 20;
  const base = OB.cp_battle_cfg(cs, { kind: 'assault', zone: 'boulogne', by: 'raiders' }).rival_squads;
  cs.ai = { raiders: { plan: 'regroup', until: 9, str: 2 } };
  assert.strictEqual(OB.cp_battle_cfg(cs, { kind: 'assault', zone: 'boulogne', by: 'raiders' }).rival_squads, Math.min(5, base + 2), 'two more squads');
}
{ // a campaign saved before the west was on the map loads with the new barrios, and plays on
  const cs = mk({ seed: 4 }), st = memStore();
  for (const id of ['carapachay', 'villaadelina', 'ballester', 'sanmiguel', 'dontorcuato', 'benavidez']) delete cs.zones[id];
  delete cs.ai; OB.cp_save(cs, st);
  const c = OB.cp_load(st);
  assert(c.zones.sanmiguel && c.zones.sanmiguel.owner === 'military' && c.zones.carapachay.owner === null);
  for (let i = 0; i < 4 && !c.over; i++) { if (c.event) OB.cp_decide(c, 0); else OB.cp_choose(c, { kind: 'rest' }); }
}
{ // veterans: experience from kills and fights survived; ranks carry into battle; recruits water them down
  const cs = mk({}); cs.supplies = 20;
  const q = cs.company[0];
  assert.strictEqual(OB.cp_rank(q), 'Verdes');
  q.xp = 40; assert.strictEqual(OB.cp_vet(q), 2);
  OB.cp_choose(cs, { kind: 'clear', zone: 'olivos' });
  assert.strictEqual(cs.op.cfg.company[0].vet, 2);
  const b = OB.bt_new(cs.op.cfg), s = b.squads.find((x) => x.cid === q.id), green = b.squads.find((x) => x.cid === cs.company[2].id);
  assert(s.vet === 2 && s.morale_max === green.morale_max + 16, 'they hold their nerve');
  const fb = fakeBattle(cs, true); fb.squads[0].kills = 30;
  OB.cp_finish_battle(cs, fb);
  assert(q.xp === 74 && OB.cp_rank(q) === 'Curtidos' && cs.log.some((l) => /ya son curtidos/.test(l.text)), 'a rank earned, and told');
  q.men = 3; cs.recruits = 9; OB.cp_refill(cs, q.id);
  assert(q.men === 6 && q.xp === 37, 'half of them new: half the experience');
}
{ // the wounded: some of the fallen come back, more if you held the field; sooner with the hospital, at once with a rest
  const cs = mk({}); cs.supplies = 20;
  const q = cs.company[0], men = q.men;
  OB.cp_choose(cs, { kind: 'clear', zone: 'olivos' });
  OB.cp_finish_battle(cs, fakeBattle(cs, true, 4));
  assert.strictEqual(q.men, men - 4);
  assert.deepStrictEqual(cs.wounded.map((w) => w.n), [2], 'half of them only hurt');
  const day = cs.day; while (cs.day < day + 2 && !cs.over) { if (cs.event) OB.cp_decide(cs, 0); else OB.cp_choose(cs, { kind: 'rest' }); }
  assert(q.men >= men - 2 && !cs.wounded.length, 'back with their squad');
  const l = mk({}); l.supplies = 20; const lq = l.company[0];
  OB.cp_choose(l, { kind: 'clear', zone: 'olivos' }); OB.cp_finish_battle(l, fakeBattle(l, false, 4));
  assert.strictEqual(l.wounded[0].n, 1, 'fewer carried off a lost field');
  if (l.event) OB.cp_decide(l, 0);
  const before = lq.men; OB.cp_choose(l, { kind: 'rest' });
  assert(!l.wounded.length && lq.men === before + 1, 'a rest day gets everyone on their feet');
}
{ // fortifying: a district you hold, two levels, does not take the day; the next defence starts boarded up
  const cs = mk({}); cs.supplies = 10; cs.recruits = 4;
  assert(OB.cp_ops(cs).some((o) => o.kind === 'fortify' && o.zone === 'florida'));
  const day = cs.day;
  assert(OB.cp_choose(cs, { kind: 'fortify', zone: 'florida' }).done && cs.zones.florida.fort === 1 && cs.day === day && cs.supplies === 7 && cs.recruits === 3);
  assert(!OB.cp_ops(cs).some((o) => o.kind === 'fortify'), 'one a day');
  cs.threat = { zone: 'florida', by: 'dead' };
  const cfg = OB.cp_choose(cs, { kind: 'defend', zone: 'florida' }).battle;
  assert.strictEqual(cfg.fort, 1);
  const b = OB.bt_new(cfg), plain = OB.bt_new(Object.assign({}, cfg, { fort: 0 }));
  const boarded = Object.keys(b.barricades).map(Number);
  assert(boarded.length >= 1 && boarded.every((k) => b.tiles[k] === OB.BTILE.WINDOW) && b.barricades_left === plain.barricades_left + 2, 'the windows boarded up, two more barricades to build');
  assert(boarded.every((k) => OB.bt_cost(b, k, 'h') === Infinity && OB.bt_cost(b, k, 'z') === 14), 'nobody climbs in through a boarded window; the dead have to break it');
  const b2 = OB.bt_new(Object.assign({}, cfg, { fort: 2 }));
  assert(Object.keys(b2.barricades).some((k) => b2.tiles[k] === OB.BTILE.DOOR), 'level two boards doors as well');
  assert(OB.bt_order_move(b, b.squads[0].id, [[1.5, 1.5]]), 'and your men can still get out');
  const m = mk({}); m.zones.munro.owner = 'you'; m.zones.munro.fort = 2; m.threat = { zone: 'munro', by: 'raiders' };
  OB.cp_choose(m, { kind: 'rest' });
  assert(m.zones.munro.owner === 'raiders' && !m.zones.munro.fort, 'a district lost loses its walls');
}
{ // the dead of a place: armoured soldiers in Campo de Mayo, the drowned out of the river in Olivos
  const cs = mk({});
  const cfg = OB.cp_battle_cfg(cs, { kind: 'clear', zone: 'campomayo' });
  assert(cfg.locals && cfg.locals.mix[0][0] === 'brute');
  const count = (c, sp) => { let n = 0; for (let seed = 1; seed <= 6; seed++) { const b = OB.bt_new(Object.assign({}, c, { seed })); n += b.zeds.filter((z) => z.special === sp).length; } return n; };
  assert(count(cfg, 'brute') > count(Object.assign({}, cfg, { locals: null }), 'brute') + 3, 'more of the armoured kind');
  const ol = OB.cp_battle_cfg(cs, { kind: 'clear', zone: 'olivos' });
  assert(ol.locals.water);
  const b = OB.bt_new(ol), W = OB.BTILE.WATER;
  const spot = OB.bt_water_spot(b);
  assert(spot && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => b.tiles[OB.bt_idx(b, Math.floor(spot[0]) + dx, Math.floor(spot[1]) + dy)] === W), 'on the bank');
  assert(b.report.some((l) => /Ahogados/.test(l)), 'the battle says so');
  assert(!OB.cp_battle_cfg(cs, { kind: 'clear', zone: 'munro' }).locals, 'an ordinary barrio has the ordinary dead');
}
{ // a full company of five takes the field whatever the skirmish budget says: the campaign pays in recruits and supplies
  const cs = mk({ seed: 5 });
  cs.recruits += 40; cs.supplies += 40;
  assert(!OB.cp_raise(cs, 'line'), 'a fifth squad');
  assert(OB.bt_forces_cost(cs.company.map((q) => q.type)) > OB.BT_ARMY.budget, 'over the skirmish budget');
  const b = OB.bt_new(OB.cp_choose(cs, OB.cp_ops(cs).find((o) => o.kind === 'clear')).battle);
  assert.strictEqual(b.squads.filter(OB.bt_mine).length, 5);
}
{ // a campaign battle speaks castellano: nothing it reports, from the first line to the summary, comes out in English
  const english = /\b(the|is|are|was|were|you|your|they|squads?|turns?)\b/i, seen = [];
  const ops = [{ kind: 'clear', zone: 'munro' }, { kind: 'assault', zone: 'martinez', by: 'raiders' }, { kind: 'defend', zone: 'florida', by: 'dead' }, { kind: 'defend', zone: 'olivos', by: 'military' }, { kind: 'rescue', zone: 'munro' }];
  for (const [i, op] of ops.entries()) {
    const cs = mk({ seed: 20 + i });
    cs.zones.olivos.owner = 'you'; cs.zones.martinez.owner = 'raiders'; cs.zones.munro.survivors = 2;
    const cfg = OB.cp_battle_cfg(cs, op);
    assert.strictEqual(cfg.lang, 'es');
    const b = OB.bt_new(cfg);
    for (let t = 0; t < 14 && !b.over; t++) {
      for (const q of b.squads.filter(OB.bt_mine)) if (q.men.length) { OB.bt_set(b, q.id, { stance: t % 3 ? 'fire' : 'guard' }); OB.bt_order_move(b, q.id, [[12, 8 + t]]); }
      OB.bt_run_turn(b);
    }
    assert(b.over, op.kind);
    for (const l of b.report.concat([b.over.title, b.over.text], b.over.summary)) { seen.push(l); assert(!english.test(l), `English in a campaign battle (${op.kind}): ${l}`); }
  }
  assert(seen.length > 40);
  const sk = OB.bt_new({ objective: 'hold', seed: 3 });
  assert(english.test(sk.report[0]), 'a skirmish still speaks English');
}
{ // the company's ammunition, which nothing restocks by itself: the map warns when it is low
  const cs = mk({});
  assert.strictEqual(OB.cp_company_ammo(cs), 1);
  for (const q of cs.company) q.ammo = 0;
  assert.strictEqual(OB.cp_company_ammo(cs), 0);
  cs.supplies = 10; OB.cp_reload(cs, cs.company[0].id);
  assert(OB.cp_company_ammo(cs) > 0 && OB.cp_company_ammo(cs) < 0.4);
}
console.log('campaign tests passed');
