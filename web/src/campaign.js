// ---------------------------------------------------------------- campaign: Zona Norte (web only)
// A campaign over the northern suburbs of Buenos Aires, 2026, written in Rioplatense Spanish (the rest of the game is in
// English). You start with a company holding one barrio (Florida, in Vicente López) and grow from there. Every day you pick
// one operation on the map: clear a district of the dead, assault a faction's district, rescue survivors, defend a district
// under threat. Operations are fought as battles (battle.js) with your own company, whose losses stay lost; a district's
// battles are fought on a drawn map of it. Every night the map moves: your districts produce supplies and recruits, the
// dead spread, the factions expand and come for you, and something happens that asks you to decide. What you decide
// changes the map. The state is plain JSON with its own random stream, like a battle.

const CP = { SAVE_KEY: 'outbreak.campaign.v1', WIN_ZONES: 10, HOSTILE: ['raiders', 'military', 'cult'] };

// Every faction's name is a plural, so the sentences read the same for all of them.
const CP_FACTIONS = {
  you: { name: 'Los tuyos', color: '#55b3c4' },
  raiders: { name: 'Los Segadores', color: '#e2573f', blurb: 'Bandas que se quedaron con la Panamericana cuando se fue la policía. Saquean, tiran, y se borran cuando la cosa se pone fea.' },
  military: { name: 'Los Milicos', color: '#7fa05a', blurb: 'Lo que queda de la Fuerza de Tareas Conjunta, atrincherada en Campo de Mayo. Entrenados, bien armados, y cumpliendo órdenes que ya nadie da.' },
  cult: { name: 'Los Renacidos', color: '#b87ad0', blurb: 'Creen que los infectados ascendieron, y tienen la catedral. Mal armados, pero no aflojan nunca.' },
  enclave: { name: 'Los del Unicenter', color: '#d99a2b', blurb: 'Familias atrincheradas en el shopping. Comercian, y se acuerdan de los favores.' },
};
// How each faction thinks at night. Every faction follows a plan for a few days, drawn at random from what it is like,
// and sometimes changes its mind early; rumours of a new plan reach you when it borders you. expand: take an empty
// barrio next door; raid: come for one of yours; feud: fight another faction for a barrio; loot: hit your supply runs;
// dig: clean its streets and fortify; regroup: gather people (a bigger company next time you meet); convert: let the dead
// into a neighbour's streets. days: how long a plan lasts; fickle: the nightly chance it drops a plan early.
const CP_AI = {
  raiders: { plans: { expand: 3, raid: 4, feud: 2, loot: 3, regroup: 1 }, days: [1, 2], fickle: 0.3 },
  military: { plans: { expand: 3, raid: 2, feud: 2, dig: 3, regroup: 2 }, days: [3, 4], fickle: 0.1 },
  cult: { plans: { expand: 3, raid: 3, feud: 1, dig: 1, regroup: 2, convert: 3 }, days: [2, 3], fickle: 0.2 },
};
const CP_RUMOURS = {
  expand: (f) => `Dicen que ${f} quieren más calles: se los vio midiendo los barrios vacíos.`,
  raid: (f) => `Dicen que ${f} están mirando para tu lado.`,
  feud: (f) => `Dicen que ${f} andan buscando pelea con los vecinos.`,
  loot: (f) => `Dicen que ${f} salen de noche a cortar caminos.`,
  dig: (f) => `Dicen que ${f} se están atrincherando.`,
  regroup: (f) => `Dicen que ${f} están juntando gente.`,
  convert: (f) => `Dicen que ${f} van a abrirles las puertas a los muertos.`,
};

// The squad types, as the campaign calls them.
const CP_TYPES = { line: 'Fusileros', shield: 'Escudos', heavy: 'Ametralladora', scout: 'Exploradores' };

// The map: positions are approximate (0-100, north up; the river and the Delta are to the east and north-east), the links
// follow the real neighbours closely enough to play. `layout` is the district drawn for its battles (see bt_paint_layout):
// a 24 x 32 grid, north up, its four `bases` in the order of `places`.
const CP_ZONES = {
  olivos: { name: 'Olivos', partido: 'Vicente López', x: 80, y: 80, adj: ['florida', 'martinez'], refuge: 'Club náutico',
    places: ['Puerto de Olivos', 'Estación Maipú', 'Quinta de Olivos', 'Estación de servicio Libertador'],
    layout: { water: [[20, 0, 23, 31], [17, 5, 19, 9]], roads: [[9, 0, 10, 31], [0, 15, 19, 15]], rails: [[18, 17, 18, 31]], parks: [[0, 22, 8, 26]],
              fences: [[0, 21, 3, 21], [5, 21, 8, 21]], bases: [[11, 4, 16, 9, 'ws'], [13, 19, 17, 23, 'we'], [2, 17, 6, 20, 'ns'], [3, 5, 7, 8, 'e']] } },
  florida: { name: 'Florida', partido: 'Vicente López', x: 64, y: 84, adj: ['olivos', 'munro', 'martelli', 'martinez'], refuge: 'Gimnasio de la escuela',
    places: ['Estación Florida', 'Súper de Av. Maipú', 'Salón parroquial', 'Gimnasio de la escuela'],
    layout: { roads: [[16, 0, 17, 31], [0, 9, 15, 9]], rails: [[0, 16, 23, 16]], parks: [[9, 3, 13, 7]],
              bases: [[7, 17, 12, 20, 'n'], [18, 4, 22, 8, 'w'], [2, 3, 6, 7, 's'], [3, 21, 9, 25, 'n']] } },
  martelli: { name: 'Villa Martelli', partido: 'Vicente López', x: 50, y: 93, adj: ['florida', 'munro', 'carapachay'], refuge: 'Terminal de colectivos',
    places: ['Tecnópolis', 'Puente de General Paz', 'Terminal de colectivos', 'Salita'],
    layout: { roads: [[0, 25, 23, 26], [12, 0, 12, 24]], parks: [[2, 11, 10, 14]],
              bases: [[2, 4, 10, 10, 'se'], [14, 20, 18, 23, 's'], [15, 6, 21, 11, 'w'], [3, 16, 7, 20, 'e']] } },
  munro: { name: 'Munro', partido: 'Vicente López', x: 48, y: 79, adj: ['florida', 'martelli', 'boulogne', 'martinez', 'carapachay', 'villaadelina'], refuge: 'Club',
    places: ['Puente de la Panamericana', 'Ferretería', 'Club', 'Panadería'],
    layout: { roads: [[1, 0, 3, 31], [4, 17, 23, 17], [14, 0, 14, 16]], parks: [[16, 10, 22, 13]],
              bases: [[5, 11, 8, 15, 'w'], [16, 19, 20, 22, 'n'], [16, 3, 22, 8, 'ws'], [7, 20, 11, 23, 'n']] } },
  martinez: { name: 'Martínez', partido: 'San Isidro', x: 70, y: 68, adj: ['olivos', 'florida', 'munro', 'sanisidro', 'boulogne'], refuge: 'Unicenter',
    places: ['Unicenter', 'Cine', 'Estacionamiento', 'Hipermercado'],
    layout: { roads: [[0, 0, 1, 31], [2, 16, 23, 16], [13, 0, 13, 15]],
              bases: [[3, 4, 11, 11, 'se'], [15, 4, 20, 8, 'w'], [15, 10, 20, 14, 'ws'], [5, 19, 11, 23, 'n']] } },
  sanisidro: { name: 'San Isidro', partido: 'San Isidro', x: 78, y: 56, adj: ['martinez', 'boulogne', 'sanfernando'], refuge: 'Catedral',
    places: ['Catedral', 'Tribunas del Hipódromo', 'Estación San Isidro', 'Viejo municipio'],
    layout: { water: [[21, 0, 23, 31]], fields: [[18, 0, 20, 31]], rails: [[10, 0, 10, 31]], roads: [[0, 13, 17, 13], [14, 0, 14, 12]], parks: [[11, 4, 13, 9], [1, 8, 8, 11]],
              bases: [[15, 4, 19, 9, 'w'], [2, 3, 8, 7, 's'], [11, 17, 15, 20, 'w'], [2, 18, 7, 22, 'e']] } },
  boulogne: { name: 'Boulogne', partido: 'San Isidro', x: 54, y: 62, adj: ['munro', 'martinez', 'sanisidro', 'campomayo', 'pacheco', 'villaadelina', 'dontorcuato'], refuge: 'Galpón',
    places: ['Peaje de la Panamericana', 'Galpón', 'Escuela', 'Estación de servicio'],
    layout: { roads: [[10, 0, 12, 31], [0, 18, 9, 18]], fields: [[16, 3, 22, 12]],
              bases: [[13, 8, 16, 11, 'w'], [2, 6, 8, 12, 'e'], [16, 15, 21, 19, 'w'], [13, 21, 17, 24, 'w']] } },
  sanfernando: { name: 'San Fernando', partido: 'San Fernando', x: 78, y: 42, adj: ['sanisidro', 'tigre', 'pacheco'], refuge: 'Hospital', feature: 'hospital',
    places: ['Hangares del aeropuerto', 'Astillero', 'Hospital', 'Esclusas del canal'],
    layout: { water: [[21, 0, 23, 31], [8, 15, 20, 16]], roads: [[1, 9, 10, 10], [6, 0, 6, 31]],
              bases: [[1, 3, 9, 7, 's'], [14, 4, 19, 8, 's'], [9, 21, 15, 25, 'w'], [14, 18, 18, 21, 'w']] } },
  tigre: { name: 'Tigre', partido: 'Tigre', x: 72, y: 28, adj: ['sanfernando', 'pacheco', 'nordelta'], refuge: 'Club de remo',
    places: ['Puerto de Frutos', 'Estación Delta', 'Entrada del Parque de la Costa', 'Club de remo'],
    layout: { water: [[11, 0, 12, 31]], roads: [[0, 14, 23, 14]], rails: [[21, 15, 21, 31]], parks: [[14, 9, 22, 12]],
              bases: [[3, 4, 9, 9, 'e'], [14, 18, 19, 22, 'n'], [15, 4, 20, 8, 's'], [3, 17, 9, 21, 'e']] } },
  pacheco: { name: 'General Pacheco', partido: 'Tigre', x: 54, y: 40, adj: ['boulogne', 'sanfernando', 'tigre', 'nordelta', 'campomayo', 'escobar', 'dontorcuato', 'benavidez'], refuge: 'Planta Ford', feature: 'depot',
    places: ['Planta Ford', 'Playa de carga', 'Comedor', 'Depósito de repuestos'],
    layout: { roads: [[0, 15, 23, 15], [12, 16, 12, 31]], fences: [[0, 13, 13, 13]],
              bases: [[1, 3, 12, 11, 'se'], [14, 4, 21, 9, 'w'], [3, 18, 8, 22, 'n'], [15, 19, 21, 23, 'w']] } },
  campomayo: { name: 'Campo de Mayo', partido: 'San Miguel', x: 34, y: 54, adj: ['boulogne', 'pacheco', 'pilar', 'ballester', 'sanmiguel', 'dontorcuato'], refuge: 'Cuadras', feature: 'armory',
    places: ['Cuadras', 'Arsenal', 'Aeródromo', 'Parque automotor'],
    layout: { fields: [[0, 4, 23, 26]], roads: [[2, 14, 21, 15]], fences: [[0, 12, 9, 12], [13, 12, 23, 12]],
              bases: [[2, 4, 8, 9, 's'], [15, 4, 19, 8, 's'], [14, 18, 17, 21, 'n'], [3, 18, 10, 23, 'n']] } },
  nordelta: { name: 'Nordelta', partido: 'Tigre', x: 60, y: 20, adj: ['tigre', 'pacheco', 'escobar', 'benavidez'], refuge: 'Garita de entrada',
    places: ['Garita de entrada', 'Club del lago', 'Paseo comercial', 'Colegio'],
    layout: { water: [[8, 10, 15, 18], [17, 20, 21, 24]], roads: [[3, 0, 3, 26], [0, 26, 23, 26]], parks: [[16, 2, 22, 7]],
              bases: [[10, 21, 13, 24, 's'], [16, 11, 20, 15, 'n'], [4, 12, 7, 18, 'w'], [5, 3, 10, 7, 's']] } },
  escobar: { name: 'Escobar', partido: 'Escobar', x: 42, y: 10, adj: ['nordelta', 'pacheco', 'pilar', 'benavidez'], refuge: 'Cooperativa',
    places: ['Mercado de flores', 'Cruce de la Panamericana', 'Cooperativa', 'Iglesia'],
    layout: { roads: [[11, 0, 12, 31], [0, 13, 10, 13]], fields: [[14, 3, 22, 8], [1, 15, 9, 16]],
              bases: [[2, 4, 8, 9, 's'], [13, 11, 16, 14, 'w'], [15, 20, 21, 24, 'w'], [3, 18, 7, 22, 'e']] } },
  pilar: { name: 'Pilar', partido: 'Pilar', x: 18, y: 24, adj: ['campomayo', 'escobar', 'sanmiguel'], refuge: 'Frigorífico',
    places: ['Parque industrial', 'Frigorífico', 'Playa ferroviaria', 'Capilla'],
    layout: { roads: [[0, 13, 23, 13], [8, 0, 8, 12]], rails: [[0, 16, 23, 16]],
              bases: [[1, 3, 6, 8, 'e'], [16, 3, 22, 9, 'w'], [11, 18, 17, 22, 'n'], [2, 20, 6, 24, 'e']], extra: [[10, 3, 14, 7, 's']] } },
  // the west: the far side of the Panamericana and the General Paz, toward San Martín and San Miguel
  carapachay: { name: 'Carapachay', partido: 'Vicente López', x: 36, y: 86, adj: ['munro', 'martelli', 'villaadelina', 'ballester'], refuge: 'Escuela técnica',
    places: ['Estación Carapachay', 'Galpones de la avenida', 'Escuela técnica', 'Parroquia'],
    layout: { roads: [[0, 10, 23, 10], [15, 11, 15, 31]], rails: [[6, 0, 6, 9]],
              bases: [[1, 13, 8, 18, 'ne'], [17, 13, 22, 18, 'w'], [8, 22, 13, 26, 'n'], [16, 2, 21, 7, 's']] } },
  villaadelina: { name: 'Villa Adelina', partido: 'San Isidro', x: 38, y: 71, adj: ['munro', 'boulogne', 'carapachay', 'ballester'], refuge: 'Club Atlético',
    places: ['Estación Villa Adelina', 'Club Atlético', 'Supermercado', 'Capilla'],
    layout: { rails: [[12, 0, 12, 31]], roads: [[0, 20, 11, 20], [13, 8, 23, 8]], parks: [[15, 22, 21, 27]],
              bases: [[2, 4, 9, 9, 'se'], [15, 11, 21, 16, 'n'], [3, 23, 9, 27, 'n'], [14, 1, 20, 5, 's']] } },
  ballester: { name: 'Villa Ballester', partido: 'General San Martín', x: 20, y: 78, adj: ['carapachay', 'villaadelina', 'campomayo', 'sanmiguel'], refuge: 'Club social',
    places: ['Estación Villa Ballester', 'Club social', 'Mercado municipal', 'Iglesia'],
    layout: { rails: [[0, 14, 23, 14]], roads: [[10, 0, 10, 13], [10, 15, 10, 31]],
              bases: [[1, 3, 8, 8, 'e'], [13, 3, 20, 9, 'w'], [2, 18, 8, 23, 'e'], [13, 19, 21, 25, 'w']] } },
  sanmiguel: { name: 'San Miguel', partido: 'San Miguel', x: 12, y: 54, adj: ['campomayo', 'pilar', 'ballester'], refuge: 'Cuartel de bomberos',
    places: ['Estación San Miguel', 'Hospital', 'Galería comercial', 'Cuartel de bomberos'],
    layout: { roads: [[0, 12, 23, 13], [17, 14, 17, 31]], rails: [[5, 0, 5, 11]], parks: [[8, 2, 14, 7]],
              bases: [[16, 2, 22, 8, 'sw'], [1, 16, 7, 21, 'e'], [9, 17, 14, 22, 'e'], [18, 23, 22, 28, 'w']] } },
  dontorcuato: { name: 'Don Torcuato', partido: 'Tigre', x: 42, y: 44, adj: ['campomayo', 'pacheco', 'boulogne'], refuge: 'Corralón',
    places: ['Viejo aeródromo', 'Estación Don Torcuato', 'Corralón', 'Escuela'],
    layout: { fields: [[1, 2, 22, 9]], roads: [[0, 12, 23, 12], [11, 13, 11, 31]],
              bases: [[3, 3, 8, 7, 's'], [15, 3, 20, 7, 's'], [2, 16, 8, 21, 'e'], [14, 17, 20, 22, 'w']] } },
  benavidez: { name: 'Benavídez', partido: 'Tigre', x: 50, y: 28, adj: ['pacheco', 'nordelta', 'escobar'], refuge: 'Vivero',
    places: ['Rotonda de Benavídez', 'Vivero', 'Barrio cerrado', 'Capilla'],
    layout: { water: [[0, 0, 3, 10]], roads: [[5, 16, 23, 16], [14, 0, 14, 15]], fences: [[16, 18, 23, 18]], parks: [[17, 1, 22, 6]],
              bases: [[6, 3, 11, 8, 'e'], [16, 9, 21, 13, 'w'], [3, 19, 9, 23, 'e'], [15, 21, 21, 26, 'n']] } },
};
// The dead of a place: what the district was before shows in what walks it now (more of one kind of the special dead,
// and the drowned that climb out of the river in the districts on the water).
const CP_LOCALS = {
  river: { mix: [['crawler', 4, 1]], water: true, es: 'Ahogados: salen del agua, arrastrándose.', en: 'The drowned crawl out of the water here.' },
  barracks: { mix: [['brute', 3, 1]], es: 'Soldados muertos con chaleco: cuesta tirarlos.', en: 'Dead soldiers in body armour: hard to put down.' },
  hospital: { mix: [['screamer', 3, 1]], es: 'Pacientes que gritan y llaman a los demás.', en: 'Dead patients who scream and call the others.' },
  plant: { mix: [['bloater', 3, 1]], es: 'Hinchados de químicos: revientan.', en: 'Swollen with chemicals: they burst.' },
  open: { mix: [['leaper', 3, 1]], es: 'Saltadores en el descampado.', en: 'Leapers on the open ground.' },
};
const CP_ZONE_LOCALS = { olivos: 'river', sanisidro: 'river', tigre: 'river', nordelta: 'river', sanfernando: 'hospital', sanmiguel: 'hospital',
  campomayo: 'barracks', pacheco: 'plant', pilar: 'plant', dontorcuato: 'open', escobar: 'open', benavidez: 'open' };

const CP_START = {
  florida: ['you', 0], martinez: ['enclave', 0], sanisidro: ['cult', 1], boulogne: ['raiders', 1], pacheco: ['raiders', 1],
  campomayo: ['military', 0], pilar: ['military', 1], olivos: [null, 1], martelli: [null, 2], munro: [null, 1],
  sanfernando: [null, 2], tigre: [null, 3], nordelta: [null, 2], escobar: [null, 2],
  carapachay: [null, 1], villaadelina: [null, 2], ballester: [null, 2], sanmiguel: ['military', 1], dontorcuato: [null, 2], benavidez: [null, 2],
};
const CP_FEATURES = {
  hospital: 'Hospital: dos reclutas más por día mientras lo tengas.',
  depot: 'Depósito: tres suministros más por día mientras lo tengas.',
  armory: 'Arsenal: mientras lo tengas, podés armar equipos de ametralladora.',
};
// How hard the campaign pushes. Normal is meant to be hard from the first night; easy is the gentler first version.
// supplies/recruits: to start with; dead: added to the empty districts at the start; cost: supplies every battle takes
// (fuel and food; without them nobody goes out that day); clear: density and turns of a clearing; rivals: extra squads a
// faction fields; truce: days a faction needs after a clash; threat/horde: nightly chances; horde_at: how infested a
// neighbour must be to send a horde; escalate: every so many days the empty districts get worse; first: a horde comes
// for Florida on the first night.
const CP_DIFF = {
  easy: { supplies: 10, recruits: 4, dead: 0, cost: 0, clear: [0.55, 10], rivals: -1, truce: 2, threat: 0.35, horde: 0.3, horde_at: 3, escalate: 0, first: false },
  normal: { supplies: 6, recruits: 2, dead: 1, cost: 1, clear: [0.6, 8], rivals: 0, truce: 1, threat: 0.5, horde: 0.45, horde_at: 3, escalate: 5, first: true },
  hard: { supplies: 4, recruits: 1, dead: 1, cost: 2, clear: [0.75, 8], rivals: 1, truce: 1, threat: 0.6, horde: 0.55, horde_at: 2, escalate: 3, first: true },
};
const cp_diff = (cs) => CP_DIFF[cs.difficulty] || CP_DIFF.normal;

// Squads are named for the barrios their people come from.
const CP_CALLS = ['Florida', 'Carapachay', 'La Lucila', 'Villa Adelina', 'Olivos', 'Munro', 'Martelli', 'Boulogne', 'Beccar', 'Victoria', 'Don Torcuato', 'Benavídez'];

// ---------------------------------------------------------------- state
function cp_rand(cs) {
  cs.rng = (cs.rng + 0x6D2B79F5) >>> 0;
  let t = cs.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const cp_pick = (cs, arr) => arr[Math.floor(cp_rand(cs) * arr.length)];

function cp_new(cfg) {
  cfg = Object.assign({ zombies: 'classic', difficulty: 'normal', seed: null, realtime: false }, cfg || {});
  if (!CONTENT.presets[cfg.zombies]) throw new Error('unknown zombies ' + cfg.zombies);
  if (!CONTENT.difficulties[cfg.difficulty]) throw new Error('unknown difficulty ' + cfg.difficulty);
  const seed = cfg.seed !== null && cfg.seed !== undefined ? cfg.seed >>> 0 : Math.floor(Math.random() * 1073741824);
  const cs = {
    v: 1, seed, rng: (seed ^ 0xC0A57) >>> 0 || 1, day: 1, zombies: cfg.zombies, difficulty: cfg.difficulty, realtime: !!cfg.realtime,
    zones: {}, company: [], next_id: 1, supplies: CP_DIFF[cfg.difficulty].supplies, recruits: CP_DIFF[cfg.difficulty].recruits, rep: { enclave: 0 }, truce: { raiders: 0, military: 0, cult: 0 },
    threat: null, event: null, op: null, traded: false, log: [], over: null, ai: {}, stats: { battles: 0, won: 0, kills: 0, lost: 0, saved: 0 },
  };
  for (const [id, [owner, dead]] of Object.entries(CP_START)) cs.zones[id] = { owner, dead: owner === null && !CP_ZONES.florida.adj.includes(id) ? Math.min(3, dead + CP_DIFF[cfg.difficulty].dead) : dead, survivors: 0, cache: false };   // next door stays as it was: the rest is worse
  for (const type of ['line', 'shield', 'line', 'scout']) cp_add_squad(cs, type);
  cp_log(cs, 'Florida es tuya: el gimnasio de la escuela, el súper, la estación. Pasando Av. Maipú todo es de otro, o de los muertos.');
  return cs;
}

function cp_log(cs, text) { cs.log.push({ day: cs.day, text }); if (cs.log.length > 200) cs.log.shift(); }
const cp_zone = (cs, id) => cs.zones[id];
const cp_mine = (cs) => Object.keys(cs.zones).filter((id) => cs.zones[id].owner === 'you');
const cp_held_by = (cs, f) => Object.keys(cs.zones).filter((id) => cs.zones[id].owner === f);
const cp_hostile = (f) => CP.HOSTILE.includes(f);
// Districts next to yours (the frontier), not yours.
function cp_frontier(cs) {
  const out = new Set();
  for (const id of cp_mine(cs)) for (const n of CP_ZONES[id].adj) if (cs.zones[n].owner !== 'you') out.add(n);
  return [...out];
}
function cp_borders(cs, a, owner) { return CP_ZONES[a].adj.some((n) => cs.zones[n].owner === owner); }

function cp_add_squad(cs, type) {
  const used = new Set(cs.company.map((q) => q.call));
  const call = CP_CALLS.find((c) => !used.has(c)) || `Escuadra ${cs.next_id}`;
  const st = bt_type_stats('modern', type);
  const q = { id: cs.next_id++, type, men: st.men, ammo: st.ammo, call, name: `${call} · ${CP_TYPES[type]}` };
  cs.company.push(q);
  return q;
}

// Veterans: a squad earns experience with every kill and every fight it comes back from. Each rank aims and hits better
// and holds its nerve longer; green recruits sent to fill its gaps water it down.
const CP_RANKS = [{ xp: 0, name: 'Verdes' }, { xp: 12, name: 'Fogueados' }, { xp: 35, name: 'Veteranos' }, { xp: 70, name: 'Curtidos' }];
const cp_vet = (q) => { let r = 0; CP_RANKS.forEach((k, i) => { if ((q.xp || 0) >= k.xp) r = i; }); return r; };
const cp_rank = (q) => CP_RANKS[cp_vet(q)].name;
// Fortifying a district you hold: walls up the refuge or the buildings, two levels. It does not take the day.
const CP_FORT = { max: 2, supplies: 3, recruits: 1 };

// ---------------------------------------------------------------- the company between battles
const cp_squad_max = (q) => bt_type_stats('modern', q.type).men;
// Fill a squad's empty places from the recruits: one recruit a man.
function cp_refill(cs, id) {
  const q = cs.company.find((x) => x.id === id);
  if (!q) return 'Esa escuadra no existe.';
  const need = cp_squad_max(q) - q.men;
  if (need <= 0) return 'Ya están completos.';
  if (cs.recruits <= 0) return 'No hay reclutas para mandarles.';
  const n = Math.min(need, cs.recruits);
  if (q.xp) q.xp = Math.floor(q.xp * q.men / (q.men + n));            // new faces water the veterans down
  q.men += n; cs.recruits -= n;
  return null;
}
// Ammunition is the squad's own: what it does not fire comes back with it. Reloading between battles costs what it costs in
// the field: one supply for half a load.
const cp_ammo_max = (q) => bt_type_stats('modern', q.type).ammo;
const cp_ammo = (q) => (q.ammo === undefined ? cp_ammo_max(q) : q.ammo);
function cp_reload(cs, id) {
  const q = cs.company.find((x) => x.id === id);
  if (!q) return 'Esa escuadra no existe.';
  if (!cp_ammo_max(q)) return 'Pelean cuerpo a cuerpo: no usan munición.';
  if (cp_ammo(q) >= cp_ammo_max(q)) return 'Ya tienen la munición completa.';
  if (cs.supplies < BT_RESTOCK.cost) return 'No hay suministros.';
  cs.supplies -= BT_RESTOCK.cost;
  q.ammo = Math.min(cp_ammo_max(q), cp_ammo(q) + Math.ceil(cp_ammo_max(q) * BT_RESTOCK.share));
  return null;
}

// How much ammunition the company carries, as a share of full (squads that fight hand to hand do not count).
function cp_company_ammo(cs) {
  const qs = cs.company.filter((q) => q.men > 0 && cp_ammo_max(q));
  return qs.length ? qs.reduce((a, q) => a + cp_ammo(q), 0) / qs.reduce((a, q) => a + cp_ammo_max(q), 0) : 1;
}

// Raise a new squad: recruits for every man, and supplies for their weapons. Machine guns need the armoury.
function cp_raise_cost(type) { return { recruits: BT_TYPES[type].men, supplies: BT_ARMY.cost[type] * 2 }; }
function cp_raise(cs, type) {
  if (!BT_TYPES[type]) return 'Escuadra desconocida.';
  if (cs.company.length >= BT_ARMY.max) return 'Cinco escuadras es todo lo que puede manejar una compañía.';
  if (type === 'heavy' && cs.zones.campomayo.owner !== 'you') return 'Las ametralladoras salen del arsenal de Campo de Mayo.';
  const c = cp_raise_cost(type);
  if (cs.recruits < c.recruits) return `Hacen falta ${c.recruits} reclutas.`;
  if (cs.supplies < c.supplies) return `Hacen falta ${c.supplies} suministros.`;
  cs.recruits -= c.recruits; cs.supplies -= c.supplies;
  const q = cp_add_squad(cs, type);
  cp_log(cs, `Se arma ${q.name}.`);
  return null;
}

// ---------------------------------------------------------------- what you can do today
// Every operation you could choose now. Battles take the day; abandoning, trading and refitting do not.
function cp_ops(cs) {
  if (cs.over || cs.event || cs.op) return [];
  const ops = [];
  if (cs.threat) {
    ops.push({ kind: 'defend', zone: cs.threat.zone, by: cs.threat.by, finale: !!cs.threat.finale });
    if (cs.threat.zone !== 'florida') ops.push({ kind: 'abandon', zone: cs.threat.zone, by: cs.threat.by });
  }
  for (const id of cp_frontier(cs)) {
    const z = cs.zones[id];
    if (z.owner === null) ops.push({ kind: 'clear', zone: id });
    else if (cp_hostile(z.owner) && cs.truce[z.owner] < cs.day) ops.push({ kind: 'assault', zone: id, by: z.owner });
    else if (z.owner === 'enclave' && !cs.traded) ops.push({ kind: 'trade', zone: id });
  }
  for (const id of Object.keys(cs.zones)) if (cs.zones[id].survivors > 0 && (cs.zones[id].owner === 'you' || cp_frontier(cs).includes(id))) ops.push({ kind: 'rescue', zone: id });
  if (!cs.fortified) for (const id of cp_mine(cs)) if ((cs.zones[id].fort || 0) < CP_FORT.max) ops.push({ kind: 'fortify', zone: id });
  ops.push({ kind: 'rest' });
  return ops;
}
function cp_op_words(cs, op) {
  const w = cp_op_words_base(cs, op), cost = cp_diff(cs).cost;
  if (['clear', 'assault', 'defend', 'rescue'].includes(op.kind) && cost) w.sub += cs.supplies >= cost ? ` Cuesta ${cost === 1 ? 'un suministro' : `${cost} suministros`} de nafta y comida.` : ` Sin ${cost === 1 ? 'un suministro' : `${cost} suministros`} no sale nadie.`;
  return w;
}
function cp_op_words_base(cs, op) {
  const z = op.zone ? CP_ZONES[op.zone] : null, f = op.by && CP_FACTIONS[op.by];
  switch (op.kind) {
    case 'clear': return { title: `Limpiar ${z.name}`, sub: `Recuperar cuatro edificios de los muertos (${['casi ninguno', 'unos pocos', 'muchos', 'una marea'][cs.zones[op.zone].dead]}).${cs.zones[op.zone].cache ? ' Ahí adentro hay un arsenal de la policía.' : ''}` };
    case 'assault': return { title: `Atacar ${z.name}`, sub: `Sacársela a ${f.name}. Tienen ${cp_held_by(cs, op.by).length} barrios: cuantos más tienen, más gente mandan.` };
    case 'defend': if (op.finale) return { title: 'La última noche', sub: 'Lo que viene de Capital llega hoy a Florida. Aguantá el gimnasio hasta el amanecer y la zona norte es tuya. Si no, la marea pasa de largo arrasando barrios, y vuelve.' };
      return { title: `Defender ${z.name}`, sub: op.by === 'dead' ? 'Viene una horda. Aguantá el refugio toda la noche.' : `${f.name} vienen a buscarla. Quedate con más edificios que ellos.` };
    case 'abandon': return { title: `Abandonar ${z.name}`, sub: 'Sacás a todos. Perdés el barrio, salvás a la compañía. No gasta el día.' };
    case 'rescue': return { title: `Rescate en ${z.name}`, sub: 'Hay gente encerrada en tres casas. Cada uno que saques es un recluta.' };
    case 'fortify': { const lv = (cs.zones[op.zone].fort || 0) + 1; return { title: `Fortificar ${z.name}`, sub: `${lv === 1 ? `Tapiar las ventanas del ${z.refuge.toLowerCase()}: los muertos tienen que entrar por las puertas, donde los esperás` : 'Tapiar también dos puertas, con tablones más gruesos'} (nivel ${lv}/${CP_FORT.max}). En la próxima defensa arrancás así, con ${2 * lv} barricadas más para poner, y a los que vienen a buscarla les cuesta más decidirse. ${CP_FORT.supplies} suministros y ${CP_FORT.recruits} recluta. No gasta el día.` }; }
    case 'trade': return { title: `Comerciar con ${CP_FACTIONS.enclave.name}`, sub: 'Tres suministros a cambio de su buena voluntad. No gasta el día.' };
    case 'rest': return { title: 'Descansar', sub: `Hoy no se pelea: dos reclutas más, y los heridos vuelven todos de la enfermería.${cs.zones.florida.dead ? ' En Florida limpian un nivel de muertos.' : ''}` };
    default: return { title: op.kind, sub: '' };
  }
}

// The weather of the day, known in the morning: mostly clear, rain one day in four, fog off the river now and then.
function cp_weather(cs) { const r = cp_rand(cs); return r < 0.6 ? 'clear' : r < 0.85 ? 'rain' : 'fog'; }
const CP_WEATHER_WORDS = { clear: 'despejado', rain: 'lluvia', fog: 'niebla' };

// The battle an operation is fought as: your company, the district's drawn map and places, the enemy it belongs to.
function cp_battle_cfg(cs, op) {
  const zid = op.zone, z = cs.zones[zid], meta = CP_ZONES[zid];
  const cfg = { era: 'modern', lang: 'es', zombies: cs.zombies, difficulty: cs.difficulty, realtime: !!cs.realtime, weather: cs.weather || 'clear', seed: Math.floor(cp_rand(cs) * 1073741824), campaign: true, zone: zid, op: op.kind,
                company: cs.company.filter((q) => q.men > 0).map((q) => ({ id: q.id, type: q.type, men: q.men, ammo: cp_ammo(q), name: q.name, call: q.call, type_name: CP_TYPES[q.type], vet: cp_vet(q) })),
                places: meta.places, refuge_name: meta.refuge, layout: meta.layout, locals: CP_LOCALS[CP_ZONE_LOCALS[zid]] || null };
  const held = (f) => cp_held_by(cs, f).length, left = (f) => Math.max(0, Math.min(2, held(f) - 1));
  const str = (f) => (cs.ai && cs.ai[f] ? cs.ai[f].str : 0);           // the people a faction gathered while you were busy
  const D = cp_diff(cs), diff = D.rivals;
  if (op.kind === 'clear') Object.assign(cfg, { objective: 'take', rivals: 'none', density: D.clear[0] + 0.3 * z.dead, turns: D.clear[1] });
  // the size of a faction's company follows the territory behind it
  else if (op.kind === 'assault') Object.assign(cfg, { objective: 'take', rivals: op.by, rival_name: CP_FACTIONS[op.by].name, rival_squads: Math.max(2, Math.min(5, 1 + Math.ceil(held(op.by) / 2) + diff + str(op.by))), reinforcements: left(op.by), density: 0.4 + 0.2 * z.dead });
  else if (op.kind === 'defend' && op.finale) Object.assign(cfg, { objective: 'hold', turns: 10, finale: true, density: CP_FINALE.density[cs.difficulty] });
  else if (op.kind === 'defend' && op.by === 'dead') Object.assign(cfg, { objective: 'hold', turns: 8, density: 0.5 + 0.15 * Math.max(...meta.adj.map((n) => cs.zones[n].dead)) });
  else if (op.kind === 'defend') Object.assign(cfg, { objective: 'take', rivals: op.by, rival_name: CP_FACTIONS[op.by].name, defend: true, turns: 8, rival_squads: Math.max(2, Math.min(5, held(op.by) + (diff < 0 ? 0 : 1) + str(op.by))), reinforcements: Math.min(1, left(op.by)), density: 0.5 });
  else if (op.kind === 'rescue') Object.assign(cfg, { objective: 'rescue', density: 0.5 + 0.3 * z.dead });
  if (op.kind === 'defend' && z.fort) cfg.fort = z.fort;               // what you built there is already standing
  return cfg;
}

// Choose an operation. Battles return their battle config (and wait for cp_finish_battle); the rest happen at once.
function cp_choose(cs, op) {
  if (cs.over || cs.event || cs.op) return { error: 'Ahora no.' };
  const real = cp_ops(cs).find((o) => o.kind === op.kind && o.zone === op.zone);
  if (!real) return { error: 'Eso hoy no se puede.' };
  op = real;
  const z = op.zone ? cs.zones[op.zone] : null;
  if (op.kind === 'abandon') {
    const by = cs.threat.by;
    z.owner = by === 'dead' ? null : by; if (by === 'dead') z.dead = 3;
    cp_log(cs, `Sacaste a todos de ${CP_ZONES[op.zone].name}. ${by === 'dead' ? 'Ahora es de los muertos.' : `Entran ${CP_FACTIONS[by].name}.`}`);
    cs.threat = null;
    return { done: true };
  }
  if (op.kind === 'trade') {
    if (cs.supplies < 3) return { error: 'Para comerciar te hacen falta tres suministros.' };
    cs.supplies -= 3; cs.rep.enclave += 1; cs.traded = true;
    cp_log(cs, `Comerciaste con ${CP_FACTIONS.enclave.name}. No se lo olvidan.`);
    cp_check_alliance(cs);
    return { done: true };
  }
  if (op.kind === 'fortify') {
    if (cs.supplies < CP_FORT.supplies || cs.recruits < CP_FORT.recruits) return { error: `Hacen falta ${CP_FORT.supplies} suministros y ${CP_FORT.recruits} recluta.` };
    cs.supplies -= CP_FORT.supplies; cs.recruits -= CP_FORT.recruits; z.fort = (z.fort || 0) + 1; cs.fortified = true;
    cp_log(cs, `${CP_ZONES[op.zone].name} está más firme: ${z.fort === 1 ? 'tapiaron las ventanas del ' + CP_ZONES[op.zone].refuge.toLowerCase() : 'muros, troneras y una guardia fija'}.`);
    return { done: true };
  }
  if (op.kind === 'rest') {
    cs.recruits += 2;
    cp_heal(cs, true);
    const fl = cs.zones.florida, scar = fl.dead > 0;
    if (scar) fl.dead--;                                               // a quiet day to clean the streets of home
    cp_log(cs, `Un día sin tiros: dos más se suman a la compañía.${scar ? ' En Florida limpiaron las calles.' : ''}`);
    cp_end_day(cs);
    return { done: true };
  }
  if (!cs.company.some((q) => q.men > 0)) return { error: 'No tenés a quién mandar. Armá una escuadra primero.' };
  if (cs.supplies < cp_diff(cs).cost) return { error: `Sin ${cp_diff(cs).cost === 1 ? 'un suministro' : `${cp_diff(cs).cost} suministros`} para nafta y comida no sale nadie. Descansá: tus barrios producen esta noche.` };
  cs.op = Object.assign({}, op);
  const cfg = cp_battle_cfg(cs, op), cost = cp_diff(cs).cost;
  cs.supplies -= cost;                                                 // fuel and food for the day
  cfg.paid_restock = true; cfg.supplies = cs.supplies;                 // restocking in the field comes out of what is left
  cs.op.cfg = cfg;
  return { battle: cfg };
}

// A battle is over: the company counts its dead, and the map changes with the outcome. Then the night comes.
function cp_finish_battle(cs, b) {
  const op = cs.op;
  if (!op) return;
  const won = !!(b && b.over && b.over.victory);
  const z = cs.zones[op.zone], name = CP_ZONES[op.zone].name;
  cs.stats.battles++; if (won) cs.stats.won++;
  if (b) {
    if (b.spent) { cs.supplies = Math.max(0, cs.supplies - b.spent); cp_log(cs, `En el combate se gastaron ${b.spent} suministros en reabastecer.`); }
    cs.stats.kills += b.kills; cs.stats.saved += b.saved || 0;
    cs.wounded = cs.wounded || [];
    for (const s of b.squads.filter((x) => x.side !== 'rival')) {
      const q = cs.company.find((x) => x.id === s.cid);
      if (!q) continue;
      const down = q.men - s.men.length, hurt = Math.floor(down * (won ? 0.5 : 0.3));   // some of the fallen were only hurt, if you held the field to carry them off
      cs.stats.lost += down - hurt;
      if (hurt) cs.wounded.push({ q: q.id, n: hurt, back: cs.day + (cs.zones.sanfernando.owner === 'you' ? 1 : 2) });
      const rank = cp_vet(q);
      if (s.men.length) q.xp = (q.xp || 0) + (s.kills || 0) + (won ? 4 : 2);
      q.men = s.men.length; q.ammo = s.ammo;                            // what was not fired comes back
      if (cp_vet(q) > rank) cp_log(cs, `${q.name} ya son ${cp_rank(q).toLowerCase()}.`);
    }
    const hurt = cs.wounded.filter((w) => w.back > cs.day).reduce((a, w) => a + w.n, 0);
    if (hurt) cp_log(cs, `Hay ${hurt} herido${hurt > 1 ? 's' : ''} en la enfermería${cs.zones.sanfernando.owner === 'you' ? ' del hospital de San Fernando' : ''}.`);
  }
  for (const q of cs.company.filter((x) => x.men <= 0)) cp_log(cs, `${q.name} ya no existe. No volvió nadie.`);
  cs.company = cs.company.filter((q) => q.men > 0);
  const f = op.by && CP_FACTIONS[op.by];
  if (cs.ai && cs.ai[op.by]) cs.ai[op.by].str = 0;                     // what they had gathered, they threw at you
  let pyrrhic = false;
  if (op.kind === 'clear') {
    if (won) { z.owner = 'you'; z.dead = 0; cp_log(cs, `${name} es tuya.${z.cache ? ' En el arsenal de la policía había munición: ocho suministros.' : ''}`); if (z.cache) { cs.supplies += 8; z.cache = false; } }
    else { z.dead = Math.min(3, z.dead + 1); cp_log(cs, `Te replegaste de ${name}. Con tanto ruido vinieron más.`); }
  } else if (op.kind === 'assault') {
    if (won) {
      z.owner = 'you'; z.dead = Math.max(0, z.dead - 1); cs.truce[op.by] = Math.max(cs.truce[op.by], cs.day + cp_diff(cs).truce);
      cp_log(cs, `${name} es tuya. ${f.name} se repliegan a lamerse las heridas.`);
      if (!cp_held_by(cs, op.by).length) cp_log(cs, `${f.name} están liquidados: ya no tienen nada.`);
    } else {
      cp_log(cs, `El ataque a ${name} fracasó.`);
      const target = cp_mine(cs).find((id) => CP_ZONES[id].adj.includes(op.zone));
      if (target && !cs.threat && cp_rand(cs) < 0.5) { cs.threat = { zone: target, by: op.by }; cp_log(cs, `${f.name} olieron la debilidad: van por ${CP_ZONES[target].name}.`); }
    }
  } else if (op.kind === 'defend') {
    cs.threat = null;
    if (op.by !== 'dead') cs.truce[op.by] = Math.max(cs.truce[op.by], cs.day + cp_diff(cs).truce);
    else cs.calm = cs.day + 2;                                           // a horde spent: two quiet nights before the next    // win or lose, they need days to come again
    if (op.finale) { if (won) { cs.finale_won = true; cp_held_refuge(cs, op.zone, b); } else cp_finale_lost(cs); }
    else if (won && op.by === 'dead') pyrrhic = cp_held_refuge(cs, op.zone, b) === 'barely';
    else if (won) cp_log(cs, `${name} aguantó.`);
    else cp_lose_zone(cs, op.zone, op.by);
  } else if (op.kind === 'rescue') {
    const n = b ? b.saved || 0 : 0;
    cs.recruits += n; z.survivors = 0;
    cp_log(cs, n ? `Sacaste a ${n} de ${name}. Quieren pelear.` : `De ${name} no salió nadie con vida.`);
    if (won) { cs.rep.enclave += 1; cp_check_alliance(cs); }
  }
  if (won && !pyrrhic) cs.supplies += 2;                                // what the winners pick up (nothing, after a night like that)
  cs.op = null;
  cp_end_day(cs);
}

// The refuge held against the dead, but how well. A win on the clock with the dead already inside is not the same
// night as a clean one: the people who were in there pay for it, and so does the barrio.
function cp_held_refuge(cs, id, b) {
  const z = cs.zones[id], name = CP_ZONES[id].name;
  const m = b && b.refuge ? bt_hold_margin(b) : { margin: 'clean', inside: 0, integrity: 100 };
  const pct = Math.round(m.integrity), refuge = CP_ZONES[id].refuge || 'El refugio';
  if (m.margin === 'clean') { cp_log(cs, `${name} aguantó entera: ${refuge} amaneció con ${pct}% en pie.`); return m.margin; }
  if (m.margin === 'costly') {
    const sup = Math.min(cs.supplies, 2), rec = m.inside ? Math.min(cs.recruits, 1) : 0;
    cs.supplies -= sup; cs.recruits -= rec;
    cp_log(cs, `${name} aguantó, pero golpeada: ${refuge} quedó al ${pct}%${m.inside ? ` y al amanecer había ${m.inside} muertos adentro` : ''}. `
      + `Arreglarlo costó ${sup} suministros${rec ? ', y uno de los que estaban adentro no la contó' : ''}.`);
    return m.margin;
  }
  // barely: one more turn and everybody inside was dead. It held on the clock, not on its own.
  const sup = Math.min(cs.supplies, 3), rec = Math.min(cs.recruits, Math.max(1, Math.ceil(cs.recruits / 3)));
  cs.supplies -= sup; cs.recruits -= rec;
  z.dead = Math.min(2, z.dead + 1);                                     // scarred, but a night that held does not lose the barrio (nor end the campaign)
  cp_log(cs, `${name} aguantó de milagro. Cuando salió el sol había ${m.inside ? `${m.inside} muertos adentro` : 'más agujeros que paredes'} (${refuge}, al ${pct}%): `
    + `un rato más y no quedaba nadie.${m.inside ? ' Los sacaron a cuchillo, sala por sala.' : ''} ${rec === 1 ? 'Murió uno' : `Murieron ${rec}`} de los que se habían refugiado, `
    + `se perdieron ${sup} suministros y el barrio quedó marcado (muertos ${z.dead}/3). No hay botín de una noche así.`);
  return m.margin;
}

// A district falls. Florida is home: it is sacked and scarred instead (half the supplies and recruits, one more level of
// the dead), and only when the dead overrun it is the campaign over.
function cp_lose_zone(cs, id, by) {
  const z = cs.zones[id], name = CP_ZONES[id].name;
  if (id === 'florida') {
    cs.supplies = Math.floor(cs.supplies / 2); cs.recruits = Math.floor(cs.recruits / 2); z.dead = Math.min(3, z.dead + 1);
    cp_log(cs, by === 'dead' ? `Los muertos entraron a Florida. La recuperaron calle por calle, pero se perdió la mitad de todo.${z.dead >= 3 ? '' : ` Otra así y no queda nada (${z.dead}/3).`}`
      : `${CP_FACTIONS[by].name} saquearon Florida: se llevaron la mitad de todo, y en el desorden entraron muertos (${z.dead}/3).`);
    return;
  }
  z.owner = by === 'dead' ? null : by; if (by === 'dead') z.dead = 3; z.fort = 0;
  cp_log(cs, `Perdiste ${name}${by === 'dead' ? ': ahora es de los muertos' : ` a manos de ${CP_FACTIONS[by].name}`}.`);
}

function cp_check_alliance(cs) {
  const home = cp_held_by(cs, 'enclave');
  if (cs.rep.enclave >= 4 && home.length) {
    for (const id of home) cs.zones[id].owner = 'you';
    cp_log(cs, `${CP_FACTIONS.enclave.name} se juegan con vos. ${home.map((id) => CP_ZONES[id].name).join(', ')} es tuyo.`);
  }
}

// ---------------------------------------------------------------- the night: the map moves
function cp_end_day(cs) {
  // a threat nobody answered: they take it
  if (cs.threat) {
    const t = cs.threat;
    cp_log(cs, `Nadie salió a defender ${CP_ZONES[t.zone].name}.`);
    cp_lose_zone(cs, t.zone, t.by);
    cs.threat = null;
  }
  if (cp_check_over(cs)) return;
  // what your districts give
  const mine = cp_mine(cs);
  const supplies = mine.length + (cs.zones.pacheco.owner === 'you' ? 3 : 0), recruits = 1 + Math.floor(mine.length / 2) + (cs.zones.sanfernando.owner === 'you' ? 2 : 0);     // the more barrios, the more people to draw on
  cs.supplies += supplies; cs.recruits += recruits;
  for (const id of Object.keys(cs.zones)) if (cs.zones[id].survivors > 0) cs.zones[id].survivors--;
  // the dead spread out of the worst districts
  for (const id of Object.keys(cs.zones)) {
    if (cs.zones[id].dead < 3 || cp_rand(cs) > 0.5) continue;
    const next = CP_ZONES[id].adj.filter((n) => cs.zones[n].owner !== 'you' && cs.zones[n].dead < 3);
    if (!next.length) continue;
    const n = cp_pick(cs, next), nz = cs.zones[n];
    nz.dead++;
    if (nz.dead >= 3 && nz.owner && nz.owner !== 'you' && cp_rand(cs) < 0.25) { cp_log(cs, `Los muertos arrasaron ${CP_ZONES[n].name}. ${CP_FACTIONS[nz.owner].name} la perdieron.`); nz.owner = null; }
  }
  // the factions keep their own streets clean, more or less
  for (const id of Object.keys(cs.zones)) { const z = cs.zones[id]; if (z.owner && z.owner !== 'you' && z.dead > 0 && cp_rand(cs) < 0.5) z.dead--; }
  // the factions move, each after its own plan
  for (const f of CP.HOSTILE) cp_faction_night(cs, f);
  // a horde building up next door
  if (!cs.threat && !(cs.calm > cs.day)) {
    const exposed = mine.filter((id) => CP_ZONES[id].adj.some((n) => cs.zones[n].dead >= cp_diff(cs).horde_at));
    if (exposed.length && cp_rand(cs) < cp_diff(cs).horde) {
      const t = cp_pick(cs, exposed);                                  // the dead do not care about walls: they come anyway
      cs.threat = { zone: t, by: 'dead' };
      cp_log(cs, `Se está juntando una horda en el borde de ${CP_ZONES[t].name}. Mañana a la noche viene.`);
    }
  }
  cs.day++; cs.traded = false; cs.fortified = false; cs.weather = cp_weather(cs);   // tomorrow's sky, known in the morning
  cp_heal(cs, false);
  // the first night: a horde comes up from the General Paz for Florida
  if (cs.day === 2 && cp_diff(cs).first && !cs.threat) {
    cs.threat = { zone: 'florida', by: 'dead' }; cs.weather = 'clear';   // the first night is hard enough under a clear sky
    cp_log(cs, 'Una horda sube desde la General Paz, derecho a Florida. Hoy a la noche llega.');
  }
  // the outbreak gets worse: every few days the empty districts fill up
  const esc = cp_diff(cs).escalate;
  if (esc && cs.day % esc === 0) {
    for (const z of Object.values(cs.zones)) if (z.owner === null && z.dead < 2) z.dead++;        // the worst only comes from next door
    cp_log(cs, 'El brote empeora: en los barrios de nadie hay cada vez más muertos.');
  }
  if (cp_check_over(cs)) return;
  // the story: what is coming from Capital, and when it gets here
  const story = cp_story_due(cs);
  if (story) { cs.story = (cs.story || []).concat(story); cs.event = { id: 'story', data: { n: story } }; return; }
  if (cp_mine(cs).length >= CP.WIN_ZONES && !cs.threat && !cs.finale_won) {
    cs.threat = { zone: 'florida', by: 'dead', finale: true };
    cp_log(cs, (cs.finale_tries ? 'Vuelve la marea de Capital. ' : '') + 'Lo que rompió la General Paz llega esta noche a Florida. Es la última noche: si el gimnasio aguanta, la zona norte es tuya.');
    return;
  }
  // and something happens that asks you to decide
  if (cp_rand(cs) < 0.6) cp_roll_event(cs);
}

// The wounded come back: to their own squad while it has room (and still exists), the rest to the recruits. A rest day
// gets everyone on their feet.
function cp_heal(cs, all) {
  if (!cs.wounded || !cs.wounded.length) return;
  let n = 0;
  cs.wounded = cs.wounded.filter((w) => {
    if (!all && w.back > cs.day) return true;
    const q = cs.company.find((x) => x.id === w.q);
    const room = q ? Math.min(w.n, cp_squad_max(q) - q.men) : 0;
    if (room) q.men += room;
    cs.recruits += w.n - room; n += w.n;
    return false;
  });
  if (n) cp_log(cs, `Volvieron ${n === 1 ? 'un herido' : `${n} heridos`} de la enfermería.`);
}

// One faction's night: keep its plan or draw a new one, then act on it.
function cp_faction_night(cs, f) {
  cs.ai = cs.ai || {};
  const held = cp_held_by(cs, f), F = CP_FACTIONS[f], A = CP_AI[f];
  if (!held.length) return;
  const me = cs.ai[f] = cs.ai[f] || { plan: null, until: 0, str: 0 };
  if (!me.plan || cs.day >= me.until || cp_rand(cs) < A.fickle) {
    const was = me.plan, total = Object.values(A.plans).reduce((x, y) => x + y, 0);
    let r = cp_rand(cs) * total;
    for (const [plan, w] of Object.entries(A.plans)) { r -= w; if (r < 0) { me.plan = plan; break; } }
    me.until = cs.day + A.days[0] + Math.floor(cp_rand(cs) * (A.days[1] - A.days[0] + 1));
    if (me.plan !== was && cp_mine(cs).some((id) => CP_ZONES[id].adj.some((n) => cs.zones[n].owner === f))) cp_log(cs, CP_RUMOURS[me.plan](F.name));
  }
  const cand = [...new Set(held.flatMap((id) => CP_ZONES[id].adj))];
  const open = cand.filter((n) => cs.zones[n].owner === null && cs.zones[n].dead <= (f === 'cult' ? 2 : 1));   // the cult walks among the dead
  const yours = cand.filter((n) => cs.zones[n].owner === 'you');
  const expand = () => {
    if (!open.length) return false;
    const t = cp_pick(cs, open);
    cs.zones[t].owner = f; cp_log(cs, `${F.name} se metieron en ${CP_ZONES[t].name}.`);
    return true;
  };
  const raid = () => {
    if (!yours.length || cs.threat || cs.truce[f] >= cs.day + 1) return false;
    const soft = yours.filter((n) => cp_rand(cs) < 1 / (1 + (cs.zones[n].fort || 0)));   // walls make them think twice
    if (!soft.length) return false;
    const t = cp_pick(cs, soft);
    cs.threat = { zone: t, by: f };
    cp_log(cs, `${F.name} se están juntando para quedarse con ${CP_ZONES[t].name}. Defendela mañana, o la perdés.${t === 'florida' ? ' Si entran a Florida, la saquean.' : ''}`);
    return true;
  };
  switch (me.plan) {
    case 'expand': if (cp_rand(cs) < 0.75 && !expand()) { if (cp_rand(cs) < cp_diff(cs).threat) raid(); } break;
    case 'raid': if (!(cp_rand(cs) < cp_diff(cs).threat + 0.2 && raid()) && cp_rand(cs) < 0.3) expand(); break;
    case 'feud': {
      const foes = cand.filter((n) => cs.zones[n].owner && cs.zones[n].owner !== f && cs.zones[n].owner !== 'you');
      if (!foes.length || cp_rand(cs) > 0.6) { if (cp_rand(cs) < 0.4) expand(); break; }
      const t = cp_pick(cs, foes), g = cs.zones[t].owner, G = CP_FACTIONS[g];
      const p = Math.max(0.25, Math.min(0.75, held.length / (held.length + cp_held_by(cs, g).length) + 0.1 * (me.str - ((cs.ai[g] && cs.ai[g].str) || 0))));
      if (cp_rand(cs) < p) { cs.zones[t].owner = f; cp_log(cs, `${F.name} le sacaron ${CP_ZONES[t].name} a ${G.name}.`); if (cs.ai[g]) cs.ai[g].str = Math.max(0, cs.ai[g].str - 1); }
      else { cp_log(cs, `${F.name} atacaron a ${G.name} en ${CP_ZONES[t].name} y los sacaron corriendo.`); me.str = Math.max(0, me.str - 1); }
      if (g === 'enclave' && cs.zones[t].owner === f) cp_log(cs, `${G.name} perdieron su refugio: ya no hay con quién comerciar ahí.`);
      break;
    }
    case 'loot':
      if (yours.length && cs.supplies > 0 && cp_rand(cs) < 0.6) { const n = Math.min(cs.supplies, 1 + Math.floor(cp_rand(cs) * 2)); cs.supplies -= n; cp_log(cs, `${F.name} emboscaron una de tus recorridas: se llevaron ${n === 1 ? 'un suministro' : `${n} suministros`}.`); }
      else if (cp_rand(cs) < 0.4) expand();
      break;
    case 'dig':
      for (const id of held) cs.zones[id].dead = Math.max(0, cs.zones[id].dead - 1);
      me.str = Math.min(2, me.str + (cp_rand(cs) < 0.5 ? 1 : 0));
      break;
    case 'regroup': me.str = Math.min(2, me.str + 1); break;
    case 'convert': {
      const near = cand.filter((n) => cs.zones[n].owner !== f && cs.zones[n].dead < 3);
      if (near.length && cp_rand(cs) < 0.5) { const t = cp_pick(cs, near); cs.zones[t].dead++; cp_log(cs, `${F.name} abrieron las puertas a los muertos en ${CP_ZONES[t].name}.`); }
      else expand();
      break;
    }
  }
}

// ---------------------------------------------------------------- the story
// Three moments on the way to ten barrios, told by what you hold: Capital goes silent, a deserter says what is behind the
// General Paz, and the General Paz falls. At ten, it comes up Av. Maipú for Florida: the last night (see cp_end_day).
const CP_STORY = [3, 6, 8];
const CP_FINALE = { density: { easy: 0.85, normal: 0.75, hard: 0.6 } };   // ten turns of it: a passive company of five wins about two nights in three on normal, under half on hard
function cp_story_due(cs) {
  const mine = cp_mine(cs).length, seen = cs.story || [];
  return CP_STORY.find((n) => mine >= n && !seen.includes(n)) || null;
}
const CP_STORY_TEXT = {
  3: 'A la noche, la radio del gimnasio agarra una frecuencia militar. Una voz cansada, en loop: "Capital está perdida. Se cierra la General Paz. Repito: se cierra la General Paz." Después, estática. Los que estaban escuchando te miran a vos.',
  6: 'Un desertor de los Milicos cruza Av. Maipú con las manos en alto. Dice que la General Paz no es un muro, son contenedores y alambre, y que del otro lado hay más muertos que gente hubo nunca en Capital. "Cuando ceda, suben por Maipú y por la Panamericana. Y lo primero que encuentran es Florida."',
  8: 'Esta madrugada se vio el humo desde el puente de la estación: cayó la General Paz. Los perros no paran de ladrar para el sur. Tenés días, no semanas. Cuando seas dueño de diez barrios ya no va a haber dónde más esconderse: va a venir por Florida.',
};
function cp_finale_lost(cs) {
  // the tide went past the gym and through the barrios behind it; it will gather and come again
  cs.finale_tries = (cs.finale_tries || 0) + 1;
  const fl = cs.zones.florida; fl.dead = Math.min(2, fl.dead + 1);
  const lost = [];
  for (let i = 0; i < 2; i++) {
    const c = cp_mine(cs).filter((id) => id !== 'florida');
    if (!c.length) break;
    const id = cp_pick(cs, c); cs.zones[id].owner = null; cs.zones[id].dead = 3; cs.zones[id].fort = 0; lost.push(CP_ZONES[id].name);
  }
  cs.supplies = Math.floor(cs.supplies / 2);
  cp_log(cs, `Florida no aguantó la marea, pero tampoco se la quedó: los muertos pasaron de largo, arrasando ${lost.join(' y ') || 'lo que encontraron'}. Se perdió la mitad de los suministros y Florida quedó marcada (${fl.dead}/3). La marea se dispersa y se vuelve a juntar: cuando tengas de nuevo ${CP.WIN_ZONES} barrios, vuelve.`);
}

function cp_check_over(cs) {
  if (cs.over) return true;
  const mine = cp_mine(cs).length, hostiles = CP.HOSTILE.filter((f) => cp_held_by(cs, f).length);
  if (cs.zones.florida.owner !== 'you' || cs.zones.florida.dead >= 3) cs.over = { victory: false, title: 'Cayó Florida', text: 'El gimnasio, la estación, la gente que confió en vos. Sin Florida no hay adónde volver.' };
  else if (!cs.company.some((q) => q.men > 0) && cs.recruits < 4) cs.over = { victory: false, title: 'No queda nadie', text: 'La compañía ya no existe, y no hay gente para armar otra.' };
  else if (cs.finale_won) cs.over = { victory: true, title: 'Zona Norte', text: `Amaneció, y Florida seguía en pie. Lo que subió de Capital se rompió contra el gimnasio y se desparramó por las vías. ${mine} barrios te responden, del río a la Panamericana. No es el mundo que era, pero es tuyo.` };
  else if (!hostiles.length && mine >= 5) cs.over = { victory: true, title: 'No queda contra quién pelear', text: 'Los Segadores, los Milicos y los Renacidos ya no están. Quedan vos, el río y los muertos.' };
  if (cs.over) cs.over.summary = cp_summary(cs);
  return !!cs.over;
}
function cp_summary(cs) {
  return [`Día ${cs.day}. Barrios propios: ${cp_mine(cs).length} de ${Object.keys(cs.zones).length}.`,
    `Batallas: ${cs.stats.battles}, ganadas ${cs.stats.won}. Muertos que volviste a matar: ${cs.stats.kills}.`,
    `Tus caídos: ${cs.stats.lost}. Gente rescatada: ${cs.stats.saved}.`,
    'Compañía: ' + (cs.company.length ? cs.company.map((q) => `${q.name} (${q.men})`).join(', ') : 'ninguna') + '.'];
}

// ---------------------------------------------------------------- encounters: decisions that move the map
// Each returns its data when it can happen now (or null), a text, and choices; a choice changes the state and says what happened.
const CP_EVENTS = [
  { id: 'story', when: () => null,                                     // never drawn: cp_end_day puts it up at 3, 6 and 8 barrios
    text: (cs, d) => CP_STORY_TEXT[d.n],
    choices: (cs, d) => d.n === 3 ? [
      { label: 'Contarle a todos', sub: '+3 reclutas: los que dudaban saben que es ahora o nunca.', go: (cs) => { cs.recruits += 3; return 'Se lo decís en el patio del gimnasio. Nadie llora. A la mañana hay tres más haciendo fila para un fusil.'; } },
      { label: 'Callártelo', sub: '+3 suministros: nadie se pone a acaparar.', go: (cs) => { cs.supplies += 3; return 'Apagás la radio. El súper sigue abierto, la gente sigue haciendo cola. Vos ya no dormís igual.'; } },
    ] : d.n === 6 ? [
      { label: 'Que te muestre por dónde', sub: 'Florida queda fortificada un nivel más.', go: (cs) => { const z = cs.zones.florida; z.fort = Math.min(CP_FORT.max, (z.fort || 0) + 1); return `Con sus planos tapian las bocacalles que dan a Maipú. Florida está fortificada (nivel ${z.fort}/${CP_FORT.max}).`; } },
      { label: 'Que se sume', sub: '+2 reclutas, y sabe tirar.', go: (cs) => { cs.recruits += 2; return 'Se queda, y trae a su compañero, que estaba esperando del otro lado de la vía.'; } },
    ] : [
      { label: 'Juntar a todos en Florida', sub: '+4 reclutas: los barrios mandan gente.', go: (cs) => { cs.recruits += 4; return 'De cada barrio que te responde baja gente a Florida con lo que tiene. Cuatro se quedan para pelear.'; } },
      { label: 'Vaciar los depósitos', sub: '+5 suministros.', go: (cs) => { cs.supplies += 5; return 'Todo lo que había guardado en los barrios va para el gimnasio. Si no aguanta Florida, de qué te sirve.'; } },
    ] },
  { id: 'refugees', when: (cs) => ({}),
    text: () => 'A la noche llegó caminando por las vías del Mitre un grupo desde Capital. Cuarenta personas, con chicos, y nadie les revisó si tienen mordidas.',
    choices: (cs) => [
      { label: 'Recibirlos', sub: '+4 reclutas, -2 suministros. Alguno puede venir mordido.', go: (cs) => {
        cs.recruits += 4; cs.supplies = Math.max(0, cs.supplies - 2);
        if (cp_rand(cs) < 0.35) {
          const id = cp_pick(cs, cp_mine(cs)); cs.zones[id].dead = Math.min(3, cs.zones[id].dead + 1);
          if (!cs.threat && cs.zones[id].dead >= 2) cs.threat = { zone: id, by: 'dead' };
          return `Uno venía mordido, y se dio vuelta en ${CP_ZONES[id].name}.${cs.threat && cs.threat.zone === id ? ' Hay muertos sueltos ahí: hay que aguantarla.' : ''}`;
        }
        return 'Los revisan, les dan de comer y les dan laburo. No se dio vuelta nadie.';
      } },
      cp_held_by(cs, 'enclave').length ? { label: `Mandarlos con ${CP_FACTIONS.enclave.name}`, sub: 'Sube su buena voluntad.', go: (cs) => { cs.rep.enclave++; cp_check_alliance(cs); return `${CP_FACTIONS.enclave.name} los reciben, y se acuerdan de quién se los mandó.`; } } : null,
      { label: 'Rechazarlos', sub: 'No ganás nada, no arriesgás nada.', go: (cs) => { if (cs.rep.enclave > 0) cs.rep.enclave--; return 'Siguen caminando para el norte. Se corre la voz.'; } },
    ] },
  { id: 'truce', when: (cs) => { const z = cp_mine(cs).filter((id) => id !== 'florida' && cp_borders(cs, id, 'military')); return z.length && cs.truce.military < cs.day ? { zone: z[0] } : null; },
    text: (cs, d) => `Se acerca un oficial con bandera blanca. Si les entregás ${CP_ZONES[d.zone].name}, te dejan tranquilo una semana, y encima te tiran un cajón de munición.`,
    choices: (cs, d) => [
      { label: `Entregarles ${CP_ZONES[d.zone].name}`, sub: '+6 suministros y una semana de paz con ellos. El barrio pasa a ser de ellos.', go: (cs) => { cs.zones[d.zone].owner = 'military'; cs.supplies += 6; cs.truce.military = cs.day + 7; return `${CP_ZONES[d.zone].name} ahora es de ellos. El cajón es de verdad.`; } },
      { label: 'Negarte', sub: 'Van a ir a buscarla.', go: (cs) => { if (!cs.threat) cs.threat = { zone: d.zone, by: 'military' }; return `El oficial hace la venia y se va. ${CP_FACTIONS.military.name} van por ${CP_ZONES[d.zone].name}.`; } },
    ] },
  { id: 'toll', when: (cs) => { const z = cp_mine(cs).filter((id) => cp_borders(cs, id, 'raiders')); return z.length && cs.truce.raiders < cs.day ? { zone: cp_pick(cs, z) } : null; },
    text: () => 'Los Segadores pusieron una cadena en la Panamericana y mandaron a un pibe con una nota: cuatro suministros por semana, o vienen a buscarlos.',
    choices: () => [
      { label: 'Pagar el peaje', sub: '-4 suministros, cuatro días tranquilos con ellos.', go: (cs) => { if (cs.supplies < 4) return 'No te alcanza. Lo toman como un no.'; cs.supplies -= 4; cs.truce.raiders = cs.day + 4; return 'Pagás. La cadena baja por un tiempo.'; } },
      { label: 'Mandar al pibe de vuelta con las manos vacías', sub: 'Van a venir.', go: (cs, d) => { if (!cs.threat) cs.threat = { zone: d.zone, by: 'raiders' }; return `Los Segadores van por ${CP_ZONES[d.zone].name}.`; } },
    ] },
  { id: 'preachers', when: (cs) => (cp_held_by(cs, 'cult').length ? { zone: cp_pick(cs, cp_mine(cs)) } : null),
    text: (cs, d) => `Hay predicadores de los Renacidos en ${CP_ZONES[d.zone].name}, diciendo que a los mordidos hay que recibirlos, no matarlos.`,
    choices: () => [
      { label: 'Echarlos', sub: 'Los Renacidos no lo van a perdonar.', go: (cs, d) => { const t = cp_mine(cs).find((id) => cp_borders(cs, id, 'cult')); if (t && !cs.threat) { cs.threat = { zone: t, by: 'cult' }; return `Se van, y los Renacidos marchan sobre ${CP_ZONES[t].name}.`; } return 'Se van, maldiciéndote.'; } },
      { label: 'Dejarlos hablar', sub: 'Cinco días de paz con los Renacidos. Algunos los escuchan.', go: (cs, d) => { cs.truce.cult = cs.day + 5; cs.zones[d.zone].dead = Math.min(3, cs.zones[d.zone].dead + 1); cs.recruits = Math.max(0, cs.recruits - 1); return `Algunos escuchan. Una familia de ${CP_ZONES[d.zone].name} esconde a un hijo mordido. Uno de tus reclutas se va con los predicadores.`; } },
    ] },
  { id: 'medicine', when: (cs) => (cp_held_by(cs, 'enclave').length ? {} : null),
    text: () => 'Los del Unicenter tienen una sala con fiebre y no les quedan antibióticos. Te piden el equivalente a tres suministros.',
    choices: () => [
      { label: 'Dárselos', sub: '-3 suministros; no se lo van a olvidar.', go: (cs) => { if (cs.supplies < 3) return 'No tenés para dar.'; cs.supplies -= 3; cs.rep.enclave += 2; cp_check_alliance(cs); return 'La fiebre baja en la sala.'; } },
      { label: 'Negárselos', sub: 'De eso también se van a acordar.', go: (cs) => { cs.rep.enclave = Math.max(0, cs.rep.enclave - 1); return 'Esa semana entierran a dos.'; } },
    ] },
  { id: 'horde', when: (cs) => {
      if (cs.threat) return null;
      for (const id of cp_mine(cs)) for (const n of CP_ZONES[id].adj) if (cs.zones[n].dead >= 2 && cs.zones[n].owner !== 'you') return { zone: id, from: n, lure: CP_ZONES[n].adj.find((m) => cp_hostile(cs.zones[m].owner)) || null };
      return null; },
    text: (cs, d) => `Una horda baja por Av. del Libertador desde ${CP_ZONES[d.from].name}, para el lado de ${CP_ZONES[d.zone].name}.`,
    choices: (cs, d) => [
      { label: `Esperarla en ${CP_ZONES[d.zone].name}`, sub: 'Una defensa nocturna mañana.', go: (cs) => { cs.threat = { zone: d.zone, by: 'dead' }; return `Todo el que puede agarrar un arma va para ${CP_ZONES[d.zone].name}.`; } },
      { label: 'Cortar la avenida', sub: '-4 suministros: autos, alambre y un bondi prendido fuego atravesado en Libertador. Ahí se frena.', go: (cs) => {
        if (cs.supplies < 4) { cs.threat = { zone: d.zone, by: 'dead' }; return 'No hay con qué armarla. La horda sigue viniendo.'; }
        cs.supplies -= 4; cs.zones[d.from].dead = Math.max(1, cs.zones[d.from].dead - 1); return 'La horda se estrella contra los fierros en Libertador y se desparrama para el norte.';
      } },
      d.lure ? { label: `Llevarla a ${CP_ZONES[d.lure].name}`, sub: `-2 suministros (bengalas, una alarma de auto y un loco al volante). La horda les cae a ${CP_FACTIONS[cs.zones[d.lure].owner].name}.`, go: (cs) => {
        if (cs.supplies < 2) { cs.threat = { zone: d.zone, by: 'dead' }; return 'Sin suministros no hay señuelo. La horda sigue viniendo.'; }
        cs.supplies -= 2; const lz = cs.zones[d.lure], owner = lz.owner; lz.dead = Math.min(3, lz.dead + 2);
        if (lz.dead >= 3) { lz.owner = null; return `La horda dobla para ${CP_ZONES[d.lure].name} y se queda. ${CP_FACTIONS[owner].name} la perdieron.`; }
        return `La horda dobla para ${CP_ZONES[d.lure].name}. ${CP_FACTIONS[owner].name} van a estar ocupados un rato.`;
      } } : null,
      d.zone !== 'florida' ? { label: `Evacuar ${CP_ZONES[d.zone].name}`, sub: 'Perdés el barrio; no perdés a nadie.', go: (cs) => { cs.zones[d.zone].owner = null; cs.zones[d.zone].dead = 3; return `${CP_ZONES[d.zone].name} queda para la horda.`; } } : null,
    ] },
  { id: 'signal', when: (cs) => { const z = cp_frontier(cs).filter((id) => cs.zones[id].survivors === 0 && cs.zones[id].dead >= 1); return z.length ? { zone: cp_pick(cs, z) } : null; },
    text: (cs, d) => `Desde una terraza de ${CP_ZONES[d.zone].name} brilla un espejo, tres veces, y después tres más. Hay alguien vivo ahí.`,
    choices: () => [
      { label: 'Marcarlo para un rescate', sub: 'Durante tres días se puede rescatar ahí.', go: (cs, d) => { cs.zones[d.zone].survivors = 3; return `El rescate en ${CP_ZONES[d.zone].name} está en el mapa.`; } },
      { label: 'No hay a quién mandar', sub: 'No pasa nada.', go: () => 'El espejo brilla dos días más, y después para.' },
    ] },
  { id: 'deserters', when: (cs) => { const f = CP.HOSTILE.filter((x) => cp_held_by(cs, x).length); return f.length ? { by: cp_pick(cs, f) } : null; },
    text: (cs, d) => `Tres desertores de ${CP_FACTIONS[d.by].name} están en tu barricada, armados, pidiendo sumarse.`,
    choices: () => [
      { label: 'Sumarlos', sub: '+3 reclutas. Sus viejos amigos van a querer recuperarlos.', go: (cs, d) => {
        cs.recruits += 3; const t = cp_mine(cs).find((id) => cp_borders(cs, id, d.by));
        if (t && !cs.threat) { cs.threat = { zone: t, by: d.by }; return `Ya están adentro. ${CP_FACTIONS[d.by].name} vienen a ${CP_ZONES[t].name} a buscarlos.`; }
        return 'Ya están adentro.';
      } },
      { label: 'Mandarlos a otro lado', sub: 'Sin problemas.', go: () => 'Se van. Capaz que los agarra otro.' },
    ] },
  { id: 'cache', when: (cs) => { const z = cp_frontier(cs).filter((id) => cs.zones[id].owner === null && !cs.zones[id].cache); return z.length ? { zone: cp_pick(cs, z) } : null; },
    text: (cs, d) => `Uno jura que en ${CP_ZONES[d.zone].name} hay un arsenal de la policía, intacto, debajo de los muertos.`,
    choices: () => [
      { label: 'Marcarlo', sub: 'Limpiar el barrio te da ocho suministros.', go: (cs, d) => { cs.zones[d.zone].cache = true; return `El arsenal de ${CP_ZONES[d.zone].name} está en el mapa.`; } },
      { label: 'Son versiones', sub: 'Nada.', go: () => 'Esa historia ya la escuchaste.' },
    ] },
];

function cp_roll_event(cs) {
  const recent = cs.log.slice(-12).map((l) => l.event).filter(Boolean);
  const pool = [];
  for (const e of CP_EVENTS) { if (recent.includes(e.id)) continue; const d = e.when(cs); if (d) pool.push([e, d]); }
  if (!pool.length) return;
  const [e, d] = cp_pick(cs, pool);
  cs.event = { id: e.id, data: d };
}
function cp_event_view(cs) {
  if (!cs.event) return null;
  const e = CP_EVENTS.find((x) => x.id === cs.event.id), d = cs.event.data;
  return { text: e.text(cs, d), choices: e.choices(cs, d).filter(Boolean).map((c) => ({ label: c.label, sub: c.sub })) };
}
function cp_decide(cs, i) {
  if (!cs.event) return null;
  const e = CP_EVENTS.find((x) => x.id === cs.event.id), d = cs.event.data, c = e.choices(cs, d).filter(Boolean)[i];
  if (!c) return null;
  const what = c.go(cs, d);
  cs.event = null;
  cs.log.push({ day: cs.day, text: what, event: e.id });
  cp_check_over(cs);
  return what;
}

// ---------------------------------------------------------------- save
function cp_store(store) { return store || (typeof localStorage !== 'undefined' ? localStorage : null); }
function cp_save(cs, store) { store = cp_store(store); if (store) store.setItem(CP.SAVE_KEY, JSON.stringify(cs)); }
function cp_load(store) {
  store = cp_store(store);
  const raw = store && store.getItem(CP.SAVE_KEY);
  if (!raw) return null;
  const cs = JSON.parse(raw);
  if (!cs || cs.v !== 1) return null;
  for (const [id, [owner, dead]] of Object.entries(CP_START)) if (!cs.zones[id]) cs.zones[id] = { owner, dead: owner === null ? Math.min(3, dead + 1) : dead, survivors: 0, cache: false };   // barrios added since the save
  cs.ai = cs.ai || {};
  return cs;
}
function cp_has_save(store) { try { const cs = cp_load(store); return !!(cs && !cs.over); } catch (e) { return false; } }
function cp_delete_save(store) { try { store = cp_store(store); if (store) store.removeItem(CP.SAVE_KEY); } catch (e) { /* ignore */ } }
