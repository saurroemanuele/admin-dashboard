// Ufficio 3D degli agenti (sezione "Agenti" del pannello). Modulo caricato solo quando si apre la sezione.
// Three.js e' in /vendor/three.min.js (r187, MIT, solo le parti che servono): niente CDN, la CSP resta script-src 'self'.
// Un campus su un basamento con prato e alberi: la sede Yunoly (chi coordina, sala riunioni = chat generale, il tuo ufficio,
// la teca del second brain e le isole di scrivanie) e, collegata da corridoi di vetro, un'ala per ogni app (NoonFrame: una fila
// di scrivanie per squadra, la vetrina dello Studio, il tabellone dei lavori, gli armadi dei server); a sinistra il lotto della
// prossima app. La pianta non e' fissa: si calcola dai reparti (makePlan), cosi' un reparto nuovo trova posto da solo.
// Di giorno col tema chiaro, di sera col tema scuro (luci calde accese).
// Testi delle targhette: sempre nodi di testo (textContent), mai HTML.
import * as THREE from './vendor/three.min.js';

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const STATUS = {
  spento: { c: 0xa0a6ae, t: 'Spento' },
  fermo: { c: 0xa0a6ae, t: 'In pausa' },
  attesa: { c: 0xa0a6ae, t: 'In attesa' },
  ok: { c: 0x22b573, t: 'Tutto ok' },
  lavora: { c: 0x3987e5, t: 'Al lavoro' },
  attenzione: { c: 0xe2a33e, t: 'Da vedere' },
  problema: { c: 0xe5484d, t: 'Problema' },
};
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// ---------------------------------------------------------------- pianta del campus (metri, x verso destra, z verso chi guarda)
// Nessuna scrivania ha un posto fisso: la pianta si calcola dall'elenco dei reparti (DEPTS in agenti.js). Un reparto nuovo
// trova posto da solo e gli uffici si allargano quando serve; un reparto chiuso non arriva qui e il suo posto si libera.
// - sede (l'ufficio con `hq`): a destra il nucleo fisso (riunioni, il tuo ufficio, divani, second brain, chi coordina = `lead`),
//   a sinistra le isole di scrivanie, 6 per colonna: ogni 6 reparti in più la sede cresce di una colonna verso sinistra;
// - le altre app: un'ala a destra, una dopo l'altra. Dentro, una fila per squadra (`team`), al massimo 4 scrivanie per fila;
//   in fondo a ogni fila c'è il posto per lo schermo o il mobile della squadra;
// - a sinistra della sede resta il lotto della prossima app. Tutto poggia su un basamento con prato, vialetto e alberi.
const DOOR = [0.05, 1.65];   // i corridoi entrano tutti alla stessa altezza
const DEF_OFFICES = [
  { id: 'yunoly', name: 'Yunoly', sub: 'Sede', logo: '/yunoly-logo.png', round: false, accent: 0x2061f5, hq: true },
  { id: 'noonframe', name: 'NoonFrame', sub: 'Il nostro primo tool', logo: '/apps/noonframe.png', round: true, accent: 0x3d8bff },
];
const DEF_TEAMS = [['modelli', 'Modelli nuovi', '#c98500'], ['prodotto', 'Prodotto', '#0e9aa8'], ['clienti', 'Clienti', '#d95926']];
const POD_W = 4.9, PER_COL = 6, DESK_P = 2.4, ROW_MAX = 4;
const PAD_X = 1.6, PAD_B = 2.0, PAD_F = 2.3;   // prato attorno agli uffici: ai lati, dietro (alberi), davanti (vialetto)
// i posti di una colonna della sede: isole da due, uno di fronte all'altro (x dal centro della colonna, z, verso)
const SEATS = [[-1.05, -1.05, -PI / 2], [1.05, -1.05, PI / 2], [-1.05, 2.75, -PI / 2], [1.05, 2.75, PI / 2], [-1.05, -3.55, -PI / 2], [1.05, -3.55, PI / 2]];
const rowZ = (k) => (k === 0 ? -4.05 : k === 1 ? -1.45 : 3.55 + (k - 2) * 2.6);   // le file di un'ala lasciano libero il passaggio tra le porte
const MEET = { x: 1.4, z: 1.3 };
const BRAIN = { x: -0.75, z: 4.95 };

function makePlan(depts, offices, teams) {
  const hq = offices.find((o) => o.hq) || offices[0];
  const known = new Set(offices.map((o) => o.id));
  const of = (d) => (known.has(d.office) ? d.office : hq.id);
  const layout = {}, rooms = {}, pods = [], wings = [];
  // sede
  const mine = depts.filter((d) => of(d) === hq.id);
  const lead = mine.find((d) => d.lead) || null;
  const rest = mine.filter((d) => d !== lead);
  const seated = rest.filter((d) => !d.soon).concat(rest.filter((d) => d.soon));   // i posti "in arrivo" in fondo
  const cols = Math.max(1, Math.ceil(seated.length / PER_COL));
  seated.forEach((d, i) => { const c = Math.floor(i / PER_COL), s = SEATS[i % PER_COL]; layout[d.id] = { x: -3.95 - c * POD_W + s[0], z: s[1], ry: s[2] }; });
  for (let c = 0; c < cols; c++) pods.push({ x: -3.95 - c * POD_W, n: Math.max(0, Math.min(PER_COL, seated.length - c * PER_COL)) });
  if (lead) layout[lead.id] = { x: 1.95, z: -3.45, ry: PI };
  const Y = rooms[hq.id] = { x0: -6.5 - (cols - 1) * POD_W, x1: 6.5, z0: -5, z1: 6.2 };
  // ali delle app
  const order = teams.map((t) => t[0]), rank = (t) => { const i = order.indexOf(t); return i < 0 ? 99 : i; };
  let x = Y.x1 + 1.5;
  for (const o of offices) {
    if (o === hq) continue;
    const groups = new Map();
    for (const d of depts) { if (of(d) !== o.id) continue; const t = d.team || ''; if (!groups.has(t)) groups.set(t, []); groups.get(t).push(d); }
    const rows = [];
    for (const t of [...groups.keys()].sort((a, b) => rank(a) - rank(b))) { const list = groups.get(t); for (let i = 0; i < list.length; i += ROW_MAX) rows.push({ team: t, list: list.slice(i, i + ROW_MAX), first: i === 0 }); }
    const L = Math.max(3, ...rows.map((r) => r.list.length)), nz = Math.max(3, rows.length);
    const room = rooms[o.id] = { x0: x, x1: x + 2.1 + L * DESK_P + 2.0, z0: -6, z1: Math.max(6.2, rowZ(nz - 1) + 2.65) };
    rows.forEach((r, k) => { r.z = rowZ(k); r.x0 = x + 2.1; r.list.forEach((d, i) => { layout[d.id] = { x: r.x0 + i * DESK_P, z: r.z, ry: PI }; }); });
    wings.push({ o, room, rows, xe: room.x1 - 1.65, slots: Array.from({ length: nz }, (_, k) => rowZ(k)) });
    x = room.x1 + 1.5;
  }
  const next = rooms.next = { x0: Y.x0 - 1.5 - 4.4, x1: Y.x0 - 1.5, z0: -2.2, z1: 3.9 };
  const all = Object.values(rooms);
  const front = Math.max(...all.map((r) => r.z1));
  const bounds = { x0: Math.min(...all.map((r) => r.x0)) - PAD_X, x1: Math.max(...all.map((r) => r.x1)) + PAD_X, z0: Math.min(...all.map((r) => r.z0)) - PAD_B, z1: front + PAD_F, y1: 2.9 };
  const names = {}, heights = { next: 1.3 };
  for (const o of offices) { names[o.id] = o.name; heights[o.id] = 2.9; }
  return { hq, rooms, layout, pods, wings, next, bounds, names, heights, lead, lone: seated.length % 2 ? seated.length - 1 : -1, front };
}
const SKIN = [0xf1d0b5, 0xd9a47e, 0xa8714f, 0xe8bf9d, 0x7a4b31, 0xf3d6c2, 0xc58d68, 0x8d5a3b, 0xe0b090];
const HAIR = [0x2b2118, 0x4a3426, 0x1b1b1d, 0x7b4a2a, 0x3a2a20, 0xb98a55, 0x222222, 0x5b3b25, 0x1f1a17];

function palette(dark) {
  return dark ? {
    wall: 0x353941, slab: 0x181a1f, slabSide: 0x20232a, wood: 0x76604b, leg: 0x2c2f35, metal: 0x737b87, chair: 0x24272d,
    glass: 0x9fc0ff, glassOp: 0.07, frame: 0x4b5059, pot: 0x3a3d44, leaf: 0x2e7a53, screenOff: 0x0b0c0f, sofa: 0x3b4252, cushion: 0x4a5368,
    hemiSky: 0x8fa3d6, hemiGround: 0x14151a, hemi: 0.32, sunC: 0xa9bcff, sun: 0.6, env: 0.22, lampC: 0xffc78a, lamp: 13, shade: 2.6, led: 1,
    floorA: '#39322b', floorB: '#3d362f', floorLine: 'rgba(0,0,0,.38)', conc: '#24272c', concLine: 'rgba(255,255,255,.035)', speck: 'rgba(255,255,255,.025)',
    ink: '#eef0f3', ink2: 'rgba(238,240,243,.30)', rug: '#2f3747', rug2: '#3a332c', carpet: '#30343c', shadow: 0.42, night: true,
    lawn: '#2c4236', lawn2: 'rgba(255,255,255,.04)', path: '#474d57', pathLine: 'rgba(255,255,255,.06)', isle: 0x1b1f24, trunk: 0x4a3a2c, tree: 0x25634a, hedge: 0x1f523d, rack: 0x23262c, robot: 0xc9d0d9,
  } : {
    wall: 0xf7f6f3, slab: 0xe1e4e9, slabSide: 0xd3d7de, wood: 0xd9c5aa, leg: 0xc5cad2, metal: 0xa4abb5, chair: 0x3a3e45,
    glass: 0xcfe2ff, glassOp: 0.15, frame: 0xb7bec8, pot: 0xebe5dc, leaf: 0x3e9a68, screenOff: 0x1c1f24, sofa: 0xbfc7d3, cushion: 0xdfe4ea,
    hemiSky: 0xffffff, hemiGround: 0xd9dde3, hemi: 0.5, sunC: 0xfff0dc, sun: 2.3, env: 0.5, lampC: 0xffd9a8, lamp: 2.2, shade: 0.9, led: 1,
    floorA: '#ece2d3', floorB: '#e6dac9', floorLine: 'rgba(120,90,60,.13)', conc: '#eceef1', concLine: 'rgba(0,0,0,.05)', speck: 'rgba(0,0,0,.03)',
    ink: '#111215', ink2: 'rgba(17,18,21,.26)', rug: '#e3e9f3', rug2: '#efe5d8', carpet: '#e8e4de', shadow: 0.2, night: false,
    lawn: '#d5e6cf', lawn2: 'rgba(60,110,70,.08)', path: '#f1ebdf', pathLine: 'rgba(0,0,0,.05)', isle: 0xc3cdc5, trunk: 0x9a7a5c, tree: 0x57ab7b, hedge: 0x4a9a6c, rack: 0x2b2e34, robot: 0xf4f5f7,
  };
}

// scatola con gli spigoli arrotondati (si estrude un rettangolo arrotondato verso l'alto)
function rbox(w, h, d, r) {
  r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001);
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const bev = Math.min(0.025, h / 4);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 2, curveSegments: 6 });
  g.rotateX(-PI / 2); g.translate(0, bev, 0);
  return g;
}
// numeri casuali sempre uguali (le assi del parquet non cambiano a ogni apertura)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const FONT = '"Host Grotesk", system-ui, sans-serif';

export function mount(host, opts) {
  const depts = opts.depts || [];
  // la pianta: uffici (sede + un'ala per app), squadre delle ali, posto di ogni scrivania
  const offices = opts.offices || DEF_OFFICES, teams = opts.teams || DEF_TEAMS;
  const TEAM = {}; for (const t of teams) TEAM[t[0]] = { name: t[1], color: t[2] };
  const plan = makePlan(depts, offices, teams);
  const ROOM = plan.rooms, BOUNDS = plan.bounds, LAYOUT = plan.layout, ROOM_NAMES = plan.names, ROOM_H = plan.heights;
  const BC = { x: (BOUNDS.x0 + BOUNDS.x1) / 2, z: (BOUNDS.z0 + BOUNDS.z1) / 2 };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = window.matchMedia('(max-width: 900px)').matches;
  let dark = document.documentElement.getAttribute('data-theme') === 'dark';
  let P = palette(dark);
  const themers = [];           // ogni pezzo che cambia col tema si registra qui
  const disposables = [];
  const onTheme = (f) => { themers.push(f); f(); };

  // ---------------------------------------------------------------- renderer, scena, luci
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = 'ag3-cv';
  renderer.domElement.setAttribute('aria-label', 'Ufficio degli agenti in 3D: la sede ' + plan.hq.name + ' e gli uffici delle app. Trascina per girare, frecce o tasto destro per spostarti, + e - per lo zoom, tocca una scrivania per aprire la chat del reparto');
  renderer.domElement.setAttribute('role', 'application');
  host.append(renderer.domElement);
  const labels = document.createElement('div'); labels.className = 'ag3-labs'; host.append(labels);

  const scene = new THREE.Scene();
  // luce d'ambiente "da studio fotografico": riflessi morbidi su legno, metallo e vetro
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04);
  scene.environment = envRT.texture; pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 260);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xdddddd, 0.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  {   // il sole segue la misura del campus: l'ombra copre tutto anche quando gli uffici crescono
    const dir = new THREE.Vector3(14, -22, -12).normalize(), rt = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, dir);
    const v = new THREE.Vector3(); let a = 0, b = 0, c = 0;
    for (const x of [BOUNDS.x0, BOUNDS.x1]) for (const z of [BOUNDS.z0, BOUNDS.z1]) for (const y of [-0.6, 3.2]) { v.set(x - BC.x, y, z - BC.z); a = Math.max(a, Math.abs(v.dot(rt))); b = Math.max(b, Math.abs(v.dot(up))); c = Math.max(c, Math.abs(v.dot(dir))); }
    const dist = c + 14;
    sun.position.set(BC.x - dir.x * dist, -dir.y * dist, BC.z - dir.z * dist); sun.target.position.set(BC.x, 0, BC.z); scene.add(sun.target);
    Object.assign(sun.shadow.camera, { left: -a - 1, right: a + 1, top: b + 1, bottom: -b - 1, near: 1, far: dist + c + 6 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 5;
  scene.add(sun);
  // lampade (senza ombre): pozze di luce calda, quasi invisibili di giorno, protagoniste di sera
  const lamps = [];
  const lampAt = (x, y, z, dist, k = 1) => { const l = new THREE.PointLight(0xffd9a8, 1, dist, 2); l.position.set(x, y, z); scene.add(l); lamps.push([l, k]); return l; };
  plan.pods.slice(0, phone ? 1 : 2).forEach((p) => lampAt(p.x, 2.6, 0.9, 7));
  lampAt(1.95, 2.5, -3.2, 5.5); lampAt(MEET.x, 2.6, MEET.z, 6.5, 1.2); lampAt(5, 2.4, -3.2, 5);
  plan.wings.forEach((w, wi) => {   // una lampada per fila nella prima ala; meno nelle altre e sul telefono
    const rows = wi ? w.rows.slice(1, 2) : phone ? w.rows.filter((r, k) => k % 2 === 0).slice(0, 2) : w.rows.slice(0, 3);
    for (const r of rows) lampAt(r.x0 + (r.list.length - 1) * DESK_P / 2, 2.6, r.z + 0.4, 7.5, 1.1);
  });
  if (!phone) { lampAt(2.4, 2.3, 4.9, 6, 0.8); lampAt(plan.next.x0 + 2.2, 2.2, 0.8, 5, 0.6); if (plan.wings[0]) lampAt(plan.wings[0].xe, 2.5, 0.9, 6.5, 0.9); }
  onTheme(() => {
    hemi.color.setHex(P.hemiSky); hemi.groundColor.setHex(P.hemiGround); hemi.intensity = P.hemi;
    sun.color.setHex(P.sunC); sun.intensity = P.sun; scene.environmentIntensity = P.env;
    lamps.forEach(([l, k]) => { l.color.setHex(P.lampC); l.intensity = P.lamp * k; });
  });

  // materiali condivisi (si ricolorano col tema)
  const M = {
    wall: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    slab: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    slabSide: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ roughness: 0.55 }),
    leg: new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3 }),
    metal: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.75 }),
    chair: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1f2227, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.05, metalness: 0.2, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.6 }),
    pot: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    leaf: new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    sofa: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    cushion: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    shade: new THREE.MeshStandardMaterial({ color: 0xfff4e4, emissive: new THREE.Color(0xffd9a8), roughness: 0.6 }),
    cone: new THREE.MeshStandardMaterial({ color: 0xf26b1d, roughness: 0.6 }),
    hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    isle: new THREE.MeshStandardMaterial({ roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    tree: new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }),
    hedge: new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
    rack: new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 }),
    robot: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }),
  };
  onTheme(() => {
    M.wall.color.setHex(P.wall); M.slab.color.setHex(P.slab); M.slabSide.color.setHex(P.slabSide); M.wood.color.setHex(P.wood); M.leg.color.setHex(P.leg);
    M.metal.color.setHex(P.metal); M.chair.color.setHex(P.chair); M.glass.color.setHex(P.glass); M.glass.opacity = P.glassOp; M.frame.color.setHex(P.frame);
    M.pot.color.setHex(P.pot); M.leaf.color.setHex(P.leaf); M.sofa.color.setHex(P.sofa); M.cushion.color.setHex(P.cushion);
    M.shade.emissive.setHex(P.lampC); M.shade.emissiveIntensity = P.shade;
    M.isle.color.setHex(P.isle); M.trunk.color.setHex(P.trunk); M.tree.color.setHex(P.tree); M.hedge.color.setHex(P.hedge); M.rack.color.setHex(P.rack); M.robot.color.setHex(P.robot);
  });
  const mesh = (g, m, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; disposables.push(g); return o; };
  const world = new THREE.Group(); scene.add(world);

  // ombra del campus sullo sfondo della pagina
  const groundMat = new THREE.ShadowMaterial({ opacity: 0.18 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0 + 90, BOUNDS.z1 - BOUNDS.z0 + 80), groundMat); disposables.push(ground.geometry);
  ground.rotation.x = -PI / 2; ground.position.set(BC.x, -0.53, BC.z); ground.receiveShadow = true; world.add(ground);
  onTheme(() => { groundMat.opacity = P.shadow; });

  // ---------------------------------------------------------------- texture disegnate (pavimenti, finestre, insegne)
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; disposables.push(t);
    const redraw = () => { const ctx = c.getContext('2d'); ctx.clearRect(0, 0, w, h); draw(ctx, w, h); t.needsUpdate = true; };
    onTheme(redraw);
    return { t, redraw };
  }
  const redrawOnFont = [];
  const PX = phone ? 64 : 96;   // pixel per metro delle texture dei pavimenti
  function spaced(ctx, txt, x, y, sp) { ctx.letterSpacing = sp + 'px'; ctx.fillText(txt, x, y); ctx.letterSpacing = '0px'; }

  // parquet di rovere chiaro (sede), con i tappeti disegnati sopra
  function woodFloor(R, extra) {
    const W = Math.round((R.x1 - R.x0) * PX), H = Math.round((R.z1 - R.z0) * PX);
    return canvasTex(W, H, (ctx) => {
      ctx.fillStyle = P.floorA; ctx.fillRect(0, 0, W, H);
      const r = rng(7), row = 0.26 * PX;
      for (let y = 0; y < H; y += row) {
        let x = -r() * 1.6 * PX;
        while (x < W) {
          const len = (1.1 + r() * 1.3) * PX;
          ctx.fillStyle = r() < 0.5 ? P.floorB : P.floorA; ctx.globalAlpha = 0.55 + r() * 0.45; ctx.fillRect(x, y, len, row); ctx.globalAlpha = 1;
          ctx.fillStyle = P.floorLine; ctx.fillRect(x, y, 1, row);
          x += len;
        }
        ctx.fillStyle = P.floorLine; ctx.fillRect(0, y, W, 1);
      }
      extra && extra(ctx, (x) => (x - R.x0) * PX, (z) => (z - R.z0) * PX);
    });
  }
  // cemento lucido (NoonFrame e corridoi)
  function concFloor(R, extra, seed = 3) {
    const W = Math.round((R.x1 - R.x0) * PX), H = Math.round((R.z1 - R.z0) * PX);
    return canvasTex(W, H, (ctx) => {
      ctx.fillStyle = P.conc; ctx.fillRect(0, 0, W, H);
      const r = rng(seed); ctx.fillStyle = P.speck;
      for (let i = 0; i < W * H / 90; i++) ctx.fillRect(r() * W, r() * H, 1.5, 1.5);
      ctx.fillStyle = P.concLine; const t = 1.5 * PX;
      for (let x = t; x < W; x += t) ctx.fillRect(x, 0, 1, H);
      for (let y = t; y < H; y += t) ctx.fillRect(0, y, W, 1);
      extra && extra(ctx, (x) => (x - R.x0) * PX, (z) => (z - R.z0) * PX);
    });
  }
  const rugRound = (ctx, X, Z, x, z, rad, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Z(z), rad * PX, 0, 2 * PI); ctx.fill(); };
  const rugRect = (ctx, X, Z, x, z, w, d, col, rr = 0.25) => { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(X(x - w / 2), Z(z - d / 2), w * PX, d * PX, rr * PX); ctx.fill(); };
  const floorWord = (ctx, X, Z, txt, x, z, size = 0.34, sp = 6) => { ctx.fillStyle = P.ink2; ctx.font = '600 ' + Math.round(size * PX) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; spaced(ctx, txt, X(x), Z(z), sp * PX / 64); ctx.textAlign = 'left'; };

  // finestra: cielo di giorno, citta' illuminata di sera
  const sky = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (P.night) { g.addColorStop(0, '#0d1424'); g.addColorStop(1, '#22304d'); } else { g.addColorStop(0, '#b9d6ff'); g.addColorStop(1, '#f4f8ff'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const r = rng(11); let x = 0;
    while (x < w) {
      const bw = 14 + r() * 26, bh = 40 + r() * 90;
      ctx.fillStyle = P.night ? '#141b2b' : 'rgba(150,170,200,.28)'; ctx.fillRect(x, h - bh, bw, bh);
      if (P.night) for (let wy = h - bh + 6; wy < h - 4; wy += 9) for (let wx = x + 3; wx < x + bw - 4; wx += 7) if (r() < 0.35) { ctx.fillStyle = r() < 0.7 ? '#ffd38a' : '#cfe0ff'; ctx.globalAlpha = 0.5 + r() * 0.5; ctx.fillRect(wx, wy, 3, 4); ctx.globalAlpha = 1; }
      x += bw + 2 + r() * 6;
    }
  });
  const skyMat = new THREE.MeshBasicMaterial({ map: sky.t, toneMapped: false });

  // insegne sul muro: logo + nome (i loghi sono file del pannello, stessa origine)
  const imgs = {};
  function img(src) {
    if (imgs[src]) return imgs[src];
    const i = new Image(); i.decoding = 'async'; imgs[src] = i;
    i.onload = () => { if (alive) { themers.forEach((f) => f()); wake(); } };
    i.src = src; return i;
  }
  function sign(logoSrc, name, sub, round) {
    const W = 1400, H = 360;
    const tex = canvasTex(W, H, (ctx) => {
      const im = img(logoSrc), s = 300, y0 = (H - s) / 2;
      if (im.complete && im.naturalWidth) {
        ctx.save(); ctx.beginPath();
        if (round) ctx.roundRect(10, y0, s, s, s * 0.22); else ctx.arc(10 + s / 2, H / 2, s / 2, 0, 2 * PI);
        ctx.clip(); ctx.drawImage(im, 10, y0, s, s); ctx.restore();
      }
      ctx.fillStyle = P.ink; ctx.textBaseline = 'alphabetic';
      ctx.font = '600 170px ' + FONT; ctx.fillText(name, s + 70, sub ? 214 : 240);
      if (sub) { ctx.fillStyle = P.ink2; ctx.font = '500 64px ' + FONT; spaced(ctx, sub.toUpperCase(), s + 76, 300, 10); }
    });
    redrawOnFont.push(tex.redraw);
    const m = new THREE.MeshBasicMaterial({ map: tex.t, transparent: true, depthWrite: false });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6 * H / W), m); disposables.push(o.geometry);
    return o;
  }

  // ---------------------------------------------------------------- muri, vetri, stanze
  const WALL_H = 2.7, LOW_H = 1.0, T = 0.16;
  // un muro lungo `len` sull'asse x locale, con finestre e porte; la faccia interna guarda +z locale
  function wallRun(len, h, holes, accent) {
    const g = new THREE.Group();
    const seg = (a, b, y0, y1) => { if (b - a < 0.01 || y1 - y0 < 0.01) return; const o = mesh(new THREE.BoxGeometry(b - a, y1 - y0, T), M.wall); o.position.set((a + b) / 2, (y0 + y1) / 2, 0); g.add(o); };
    let x = 0;
    for (const hl of (holes || []).slice().sort((p, q) => p.a - q.a)) {
      seg(x, hl.a, 0, h);
      if (hl.kind === 'window') {
        seg(hl.a, hl.b, 0, 0.8); seg(hl.a, hl.b, 2.2, h);
        const w = hl.b - hl.a;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.4), skyMat); disposables.push(pane.geometry); pane.position.set(hl.a + w / 2, 1.5, -0.02); g.add(pane);
        const fr = (fw, fh, fx, fy) => { const o = mesh(new THREE.BoxGeometry(fw, fh, 0.06), M.frame, false, true); o.position.set(fx, fy, 0.03); g.add(o); };
        fr(w, 0.05, hl.a + w / 2, 0.82); fr(w, 0.05, hl.a + w / 2, 2.18); fr(0.05, 1.4, hl.a + 0.025, 1.5); fr(0.05, 1.4, hl.b - 0.025, 1.5);
        for (let k = 1; k < Math.round(w / 0.9); k++) fr(0.035, 1.4, hl.a + w * k / Math.round(w / 0.9), 1.5);
        const sill = mesh(new THREE.BoxGeometry(w + 0.08, 0.04, 0.2), M.wall); sill.position.set(hl.a + w / 2, 0.81, 0.08); g.add(sill);
      } else if (h > 2.25) seg(hl.a, hl.b, 2.2, h);
      x = hl.b;
    }
    seg(x, len, 0, h);
    if (accent != null) {   // striscia di luce in alto, nel colore della stanza
      const led = new THREE.Mesh(new THREE.BoxGeometry(len - 0.2, 0.035, 0.035), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }));
      disposables.push(led.geometry); led.position.set(len / 2, h - 0.1, T / 2 + 0.02); g.add(led);
    }
    return g;
  }
  function glassRun(len, h, door) {
    const g = new THREE.Group();
    const pane = (a, b) => { const o = new THREE.Mesh(new THREE.BoxGeometry(b - a, h, 0.03), M.glass); disposables.push(o.geometry); o.position.set((a + b) / 2, h / 2, 0); o.renderOrder = 2; g.add(o);
      const top = mesh(new THREE.BoxGeometry(b - a, 0.04, 0.06), M.frame, false); top.position.set((a + b) / 2, h, 0); g.add(top);
      const bot = mesh(new THREE.BoxGeometry(b - a, 0.04, 0.06), M.frame, false); bot.position.set((a + b) / 2, 0.02, 0); g.add(bot);
      for (const px of [a, b]) { const post = mesh(new THREE.BoxGeometry(0.05, h, 0.06), M.frame, false); post.position.set(px, h / 2, 0); g.add(post); } };
    if (door) { pane(0, door[0]); pane(door[1], len); } else pane(0, len);
    return g;
  }
  // pavimento di una stanza: basamento + texture sopra
  function slabAt(R, tex, y = 0, th = 0.16) {
    const w = R.x1 - R.x0, d = R.z1 - R.z0;
    const base = mesh(new THREE.BoxGeometry(w, th, d), [M.slabSide, M.slabSide, M.slab, M.slab, M.slabSide, M.slabSide], false, true);
    base.position.set((R.x0 + R.x1) / 2, y - th / 2 - 0.005, (R.z0 + R.z1) / 2); world.add(base);
    const top = mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex.t, roughness: 0.62, metalness: 0 }), false, true);
    top.rotation.x = -PI / 2; top.position.set((R.x0 + R.x1) / 2, y, (R.z0 + R.z1) / 2); world.add(top);
    return top;
  }
  // muro nord (lungo x) e muro ovest (lungo z) di una stanza
  function northWall(R, holes, h, accent) { const g = wallRun(R.x1 - R.x0, h, holes.map((o) => ({ ...o, a: o.a - R.x0, b: o.b - R.x0 })), accent); g.position.set(R.x0, 0, R.z0 + T / 2); world.add(g); return g; }
  function westWall(R, holes, h) { const g = wallRun(R.z1 - R.z0, h, holes.map((o) => ({ ...o, a: R.z1 - o.b, b: R.z1 - o.a }))); g.rotation.y = PI / 2; g.position.set(R.x0 + T / 2, 0, R.z1); world.add(g); return g; }

  // ---------------------------------------------------------------- arredi
  function plant(x, z, s = 1, parent = world) {
    const g = new THREE.Group();
    const pot = mesh(new THREE.CylinderGeometry(0.27 * s, 0.2 * s, 0.48 * s, 24), M.pot); pot.position.y = 0.24 * s; g.add(pot);
    for (const [dx, dy, dz, r] of [[0, 0.82, 0, 0.34], [0.18, 1.05, 0.08, 0.26], [-0.16, 1.0, -0.1, 0.24], [0.04, 1.27, -0.04, 0.19], [-0.08, 0.72, 0.16, 0.2]]) {
      const l = mesh(new THREE.IcosahedronGeometry(r * s, 1), M.leaf); l.position.set(dx * s, dy * s, dz * s); g.add(l);
    }
    g.position.set(x, 0, z); parent.add(g); return g;
  }
  function chair(parent, x, z, ry) {
    const c = new THREE.Group();
    const seat = mesh(rbox(0.5, 0.08, 0.5, 0.12), M.chair); seat.position.y = 0.46; c.add(seat);
    const back = mesh(rbox(0.48, 0.55, 0.07, 0.04), M.chair); back.position.set(0, 0.56, 0.24); c.add(back);
    const post = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10), M.metal); post.position.y = 0.25; c.add(post);
    for (let i = 0; i < 5; i++) { const f = mesh(new THREE.BoxGeometry(0.035, 0.03, 0.3), M.metal); f.position.set(Math.sin(i * 2 * PI / 5) * 0.15, 0.04, Math.cos(i * 2 * PI / 5) * 0.15); f.rotation.y = i * 2 * PI / 5; c.add(f); }
    c.position.set(x, 0, z); c.rotation.y = ry || 0; parent.add(c); return c;
  }
  function deskLamp(parent, x, z) {
    const g = new THREE.Group(); g.position.set(x, 0.75, z);
    const base = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 16), M.metal); g.add(base);
    const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), M.metal); arm.position.set(0, 0.21, 0); arm.rotation.z = 0.25; g.add(arm);
    const sh = mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.1, 18, 1, true), M.shade, false, false); sh.position.set(-0.08, 0.42, 0); g.add(sh);
    parent.add(g); return g;
  }
  function sofa(parent, x, z, ry, w = 1.7) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry || 0;
    const b1 = mesh(rbox(w, 0.34, 0.78, 0.12), M.sofa); b1.position.y = 0.06; g.add(b1);
    const b2 = mesh(rbox(w, 0.46, 0.2, 0.09), M.sofa); b2.position.set(0, 0.34, 0.3); g.add(b2);
    for (const sx of [-1, 1]) { const arm = mesh(rbox(0.18, 0.5, 0.78, 0.08), M.sofa); arm.position.set(sx * (w / 2 - 0.09), 0.06, 0); g.add(arm); }
    for (const sx of [-0.28, 0.28]) { const c = mesh(rbox(w * 0.36, 0.1, 0.5, 0.08), M.cushion); c.position.set(sx * w, 0.4, -0.04); g.add(c); }
    parent.add(g); return g;
  }

  // persona seduta: maglia nel colore del reparto, testa, capelli, braccia che scrivono
  function person(color, i) {
    const g = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % SKIN.length], roughness: 0.65 });
    const hairM = new THREE.MeshStandardMaterial({ color: HAIR[i % HAIR.length], roughness: 0.9 });
    const legs = mesh(rbox(0.36, 0.14, 0.46, 0.06), M.dark); legs.position.set(0, 0.5, -0.12); g.add(legs);
    const body = mesh(new THREE.CapsuleGeometry(0.2, 0.36, 6, 14), shirt); body.position.set(0, 0.9, 0.04); g.add(body);
    const headG = new THREE.Group(); headG.position.set(0, 1.36, 0.02); g.add(headG);
    const head = mesh(new THREE.SphereGeometry(0.17, 24, 16), skin); headG.add(head);
    const hair = mesh(new THREE.SphereGeometry(0.178, 24, 12, 0, 2 * PI, 0, PI * 0.55), hairM); hair.rotation.x = 0.35; hair.position.set(0, 0.02, 0.02); headG.add(hair);
    if (i % 3 === 1) { const lng = mesh(new THREE.SphereGeometry(0.15, 16, 10), hairM); lng.scale.set(1.06, 1.25, 0.72); lng.position.set(0, -0.08, 0.085); headG.add(lng); }   // capelli lunghi
    else if (i % 3 === 2) { const bun = mesh(new THREE.SphereGeometry(0.07, 12, 8), hairM); bun.position.set(0, 0.165, 0.09); headG.add(bun); }   // chignon
    for (const ex of [-0.055, 0.055]) { const eye = mesh(new THREE.SphereGeometry(0.018, 8, 6), M.dark, false, false); eye.position.set(ex, 0.0, -0.158); headG.add(eye); }
    const arms = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(0.21 * sx, 1.05, 0.02);
      const up = mesh(new THREE.CapsuleGeometry(0.06, 0.22, 4, 8), shirt); up.position.set(0, -0.12, 0); a.add(up);
      const fore = mesh(new THREE.CapsuleGeometry(0.052, 0.22, 4, 8), skin); fore.rotation.x = PI / 2; fore.position.set(-0.03 * sx, -0.24, -0.15); a.add(fore);
      a.rotation.x = -0.25; g.add(a); arms.push(a);
    }
    g.userData = { headG, arms, body };
    return g;
  }

  // ---------------------------------------------------------------- basamento del campus: prato, vialetto, alberi
  const HQ = plan.hq, Y = ROOM[HQ.id], FRONT = plan.front, GY = -0.17;
  const hitList = [];
  {
    const B = BOUNDS, w = B.x1 - B.x0, d = B.z1 - B.z0, IPX = phone ? 24 : 40;
    const isle = canvasTex(Math.round(w * IPX), Math.round(d * IPX), (ctx, cw, ch) => {
      const X = (x) => (x - B.x0) * IPX, Z = (z) => (z - B.z0) * IPX;
      ctx.fillStyle = P.lawn; ctx.fillRect(0, 0, cw, ch);
      const r = rng(21); ctx.fillStyle = P.lawn2;
      for (let i = 0; i < cw * ch / 70; i++) ctx.fillRect(r() * cw, r() * ch, 2, 2);
      // vialetto davanti agli uffici, con un raccordo per ogni ingresso
      const pz = FRONT + 0.55, ph = 0.9;
      ctx.fillStyle = P.path;
      ctx.beginPath(); ctx.roundRect(X(B.x0 + 0.9), Z(pz), (w - 1.8) * IPX, ph * IPX, ph * IPX / 2); ctx.fill();
      for (const R of Object.values(ROOM)) { const cx = (R.x0 + R.x1) / 2; ctx.fillRect(X(cx - 0.8), Z(R.z1) - 1, 1.6 * IPX, (pz - R.z1) * IPX + 2); }
      ctx.fillStyle = P.pathLine;
      for (let x = B.x0 + 1.6; x < B.x1 - 1.4; x += 1.2) ctx.fillRect(X(x), Z(pz), 1, ph * IPX);
    });
    isle.t.repeat.set(1 / w, 1 / d); isle.t.offset.set(0.5, 0.5);   // le facce di un solido estruso hanno le coordinate in metri
    const base = mesh(rbox(w, 0.34, d, 1.4), [new THREE.MeshStandardMaterial({ map: isle.t, roughness: 1 }), M.isle], true, true);
    base.position.set((B.x0 + B.x1) / 2, GY - 0.34, (B.z0 + B.z1) / 2); world.add(base);
  }
  function tree(x, z, s = 1) {
    const g = new THREE.Group();
    const tr = mesh(new THREE.CylinderGeometry(0.06 * s, 0.09 * s, 1.05 * s, 8), M.trunk); tr.position.y = 0.52 * s; g.add(tr);
    for (const [dx, dy, dz, r] of [[0, 1.4, 0, 0.6], [0.32, 1.18, 0.12, 0.42], [-0.3, 1.22, -0.14, 0.44], [0.04, 1.84, -0.05, 0.38]]) {
      const c = mesh(new THREE.IcosahedronGeometry(r * s, 1), M.tree); c.position.set(dx * s, dy * s, dz * s); g.add(c);
    }
    g.position.set(x, GY, z); world.add(g); return g;
  }
  function bush(x, z, s = 1) {
    for (const [dx, dz, r] of [[0, 0, 0.3], [0.3, 0.06, 0.22], [-0.27, -0.04, 0.24]]) { const b = mesh(new THREE.IcosahedronGeometry(r * s, 1), M.hedge); b.position.set(x + dx * s, GY + r * s * 0.7, z + dz * s); world.add(b); }
  }
  function post(x, z) {   // lampione basso: di sera accompagna il vialetto
    const pole = mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.5, 8), M.metal); pole.position.set(x, GY + 0.75, z); world.add(pole);
    const bulb = mesh(new THREE.SphereGeometry(0.1, 14, 10), M.shade, false, false); bulb.position.set(x, GY + 1.56, z); world.add(bulb);
  }
  {
    const built = [Y, ...plan.wings.map((w) => w.room)], NX = plan.next;
    built.forEach((R, i) => { const w = R.x1 - R.x0; tree(R.x0 + w * 0.2, R.z0 - 1.15, 1.55 + (i % 2) * 0.15); tree(R.x0 + w * 0.74, R.z0 - 1.05, 1.3); if (w > 12 && !phone) tree(R.x0 + w * 0.47, R.z0 - 1.2, 1.7); });
    for (let i = 0; i + 1 < built.length; i++) { const gx = (built[i].x1 + built[i + 1].x0) / 2; tree(gx, -2.7, 0.9); bush(gx, 3.6, 1.1); }
    tree(NX.x0 + 0.5, NX.z0 - 1.5, 1.2); tree(NX.x1 - 0.4, NX.z0 - 1.9, 0.95); bush(NX.x0 + 0.7, NX.z1 + 1.1, 1.2);
    const last = built[built.length - 1]; tree(last.x1 + 0.95, -3.4, 1.1); bush(last.x1 + 0.9, 3.9, 1.15);
    // lungo il vialetto: cespugli bassi (non coprono gli uffici) e lampioni
    const pz = FRONT + 1.75;
    for (let x = BOUNDS.x0 + 2.2, k = 0; x < BOUNDS.x1 - 1.8; x += phone ? 6.4 : 4.3, k++) { if (k % 2) post(x, pz); else bush(x, pz, 0.85 + (k % 3) * 0.1); }
  }

  // ---------------------------------------------------------------- sede
  const yFloor = woodFloor(Y, (ctx, X, Z) => {
    rugRect(ctx, X, Z, 4.95, -3.3, 3.1, 3.4, P.carpet, 0.05);          // il tuo ufficio: moquette
    rugRound(ctx, X, Z, MEET.x, MEET.z, 2.45, P.rug);                    // sala riunioni
    rugRect(ctx, X, Z, 4.8, 4.95, 2.8, 2.1, P.rug2);                     // angolo divani
    rugRound(ctx, X, Z, BRAIN.x, BRAIN.z, 1.08, P.rug);                  // second brain
    floorWord(ctx, X, Z, HQ.name.toUpperCase() + (HQ.sub ? ' · ' + HQ.sub.toUpperCase() : ''), plan.pods[0].x + 0.35, 5.55);
    floorWord(ctx, X, Z, 'IL TUO UFFICIO', 4.95, -1.95, 0.2, 4);
  });
  redrawOnFont.push(yFloor.redraw);
  slabAt(Y, yFloor);
  northWall(Y, [...plan.pods.map((p) => ({ a: p.x - 1.9, b: p.x + 0.6, kind: 'window' })), { a: 1.0, b: 2.9, kind: 'window' }, { a: 4.1, b: 6.1, kind: 'window' }], WALL_H, HQ.accent);
  westWall(Y, [{ a: DOOR[0], b: DOOR[1], kind: 'door' }], LOW_H);
  { const s = sign(HQ.logo, HQ.name, HQ.sub, !!HQ.round); s.position.set(-1.2, 2.04, Y.z0 + T + 0.005); world.add(s); }
  // il tuo ufficio: vetro
  { const g1 = glassRun(Y.x1 - 3.4, 2.5, [0.15, 1.05]); g1.position.set(3.4, 0, -1.6); world.add(g1);
    const g2 = glassRun(-1.6 - (Y.z0 + T), 2.5); g2.rotation.y = PI / 2; g2.position.set(3.4, 0, -1.6); world.add(g2);
    const top = mesh(rbox(1.7, 0.06, 0.8, 0.06), M.wood); top.position.set(5.0, 0.72, -3.95); world.add(top);
    for (const sx of [4.25, 5.75]) { const leg = mesh(rbox(0.05, 0.7, 0.66, 0.02), M.leg); leg.position.set(sx, 0.01, -3.95); world.add(leg); }
    const lap = mesh(rbox(0.42, 0.02, 0.3, 0.03), M.metal); lap.position.set(5.0, 0.79, -3.85); world.add(lap);
    const scr = mesh(rbox(0.42, 0.28, 0.015, 0.02), M.dark); scr.position.set(5.0, 0.8, -4.0); scr.rotation.x = -0.25; world.add(scr);
    chair(world, 5.0, -4.6, PI);
    deskLamp(world, 5.6, -4.1);
    plant(6.05, -2.05, 0.8); plant(3.8, -4.5, 0.7);
  }
  // sala riunioni (chat generale): tavolo tondo con 8 sedie e la sfera del team al centro
  const meet = new THREE.Group(); meet.position.set(MEET.x, 0, MEET.z); world.add(meet);
  { const mTop = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.07, 64), M.wood); mTop.position.y = 0.74; meet.add(mTop);
    const mPost = mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.7, 16), M.leg); mPost.position.y = 0.37; meet.add(mPost);
    const mBase = mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.04, 32), M.leg); mBase.position.y = 0.02; meet.add(mBase);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; chair(meet, Math.sin(a) * 1.82, Math.cos(a) * 1.82, a); } }
  const holoMat = new THREE.MeshStandardMaterial({ color: HQ.accent, emissive: new THREE.Color(HQ.accent), emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.1 });
  const holo = mesh(new THREE.IcosahedronGeometry(0.2, 2), holoMat, false, false); holo.position.y = 1.25; meet.add(holo);
  const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.01, 8, 64), new THREE.MeshBasicMaterial({ color: HQ.accent, transparent: true, opacity: 0.5, toneMapped: false }));
  disposables.push(holoRing.geometry); holoRing.rotation.x = PI / 2; holoRing.position.y = 0.8; meet.add(holoRing);
  const meetHit = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2, 24), M.hit); meetHit.position.y = 1; meetHit.userData.dept = 'generale'; meet.add(meetHit); hitList.push(meetHit); disposables.push(meetHit.geometry);
  // angolo divani accanto al corridoio
  sofa(world, 4.8, 5.45, 0, 1.8);
  { const ct = mesh(rbox(1.0, 0.05, 0.55, 0.1), M.wood); ct.position.set(4.8, 0.36, 4.55); world.add(ct);
    const cl = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), M.leg); cl.position.set(4.8, 0.18, 4.55); world.add(cl); }
  plant(6.05, 4.15, 0.95); plant(Y.x0 + 0.45, 5.75, 1.05); plant(0.75, -4.5, 0.75);
  // mobile basso sotto l'insegna, con libri
  { const SX = -1.2; const sb = mesh(rbox(1.8, 0.62, 0.42, 0.04), M.wood); sb.position.set(SX, 0, Y.z0 + T + 0.24); world.add(sb);
    const cols = [0x2061f5, 0xd95926, 0x199e70, 0xc98500, 0xd55181, 0x9085e9];
    for (let k = 0; k < 6; k++) { const bk = mesh(new THREE.BoxGeometry(0.1, 0.26 + (k % 3) * 0.03, 0.22), new THREE.MeshStandardMaterial({ color: cols[k], roughness: 0.8 })); bk.position.set(SX - 0.65 + k * 0.12, 0.76 + (k % 3) * 0.015, Y.z0 + T + 0.24); world.add(bk); }
    plant(SX + 0.65, Y.z0 + T + 0.24, 0.45).position.y = 0.62; }
  // un'isola con un posto solo: dall'altra parte una pianta, finché non arriva qualcuno
  if (plan.lone >= 0) { const c = Math.floor(plan.lone / PER_COL), s = SEATS[plan.lone % PER_COL + 1]; plant(-3.95 - c * POD_W + s[0] + 0.25, s[1], 0.85); }

  // il second brain: una teca di vetro con la rete che gira (toccala per aprire la sezione)
  const BRC = 0x8f7bff, showBrain = opts.brain !== false;
  const tubeMat = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });   // vetro della teca, aperta in alto
  onTheme(() => { tubeMat.color.setHex(P.night ? 0x9f9bff : 0xb9c2ff); tubeMat.opacity = P.night ? 0.13 : 0.22; });
  const brainG = new THREE.Group(); brainG.position.set(BRAIN.x, 0, BRAIN.z); brainG.visible = showBrain; world.add(brainG);
  { const base = mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.16, 48), M.leg); base.position.y = 0.08; brainG.add(base);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.018, 8, 64), new THREE.MeshBasicMaterial({ color: BRC, toneMapped: false })); disposables.push(rim.geometry); rim.rotation.x = PI / 2; rim.position.y = 0.17; brainG.add(rim);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.3, 48, 1, true), tubeMat); disposables.push(tube.geometry); tube.position.y = 0.82; tube.renderOrder = 2; brainG.add(tube);
    const top = mesh(new THREE.TorusGeometry(0.56, 0.014, 8, 64), M.metal, false, false); top.rotation.x = PI / 2; top.position.y = 1.47; brainG.add(top); }
  const brainMat = new THREE.MeshStandardMaterial({ color: 0x2a2350, emissive: new THREE.Color(BRC), emissiveIntensity: 0.9, roughness: 0.35, flatShading: true });
  const brainCore = mesh(new THREE.IcosahedronGeometry(0.26, 1), brainMat, false, false); brainCore.position.y = 0.86; brainG.add(brainCore);
  const brainOrb = new THREE.Group(); brainOrb.position.y = 0.86; brainG.add(brainOrb);
  const brainNodes = [];
  [0x4f8ff7, 0x2fc98f, 0xf2c94c, 0x3fd0e0, 0xf2994a, 0xb07cf7, 0xf06292].forEach((c, k, all) => {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); disposables.push(n.geometry); brainOrb.add(n);
    brainNodes.push({ n, a: k * 2 * PI / all.length, r: 0.36 + (k % 3) * 0.045, tilt: (k % 4) * 0.5 - 0.7, sp: 0.5 + (k % 3) * 0.22 });
  });
  for (const [rx, rz] of [[PI / 2, 0], [PI / 2.6, 0.6], [PI / 1.7, -0.5]]) {
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.004, 6, 64), new THREE.MeshBasicMaterial({ color: BRC, transparent: true, opacity: 0.45, toneMapped: false }));
    disposables.push(o.geometry); o.rotation.set(rx, 0, rz); brainOrb.add(o);
  }
  const placeNodes = (s) => { for (const b of brainNodes) { const t = b.a + s * b.sp; b.n.position.set(Math.cos(t) * b.r, Math.sin(t) * Math.sin(b.tilt) * b.r, Math.sin(t) * Math.cos(b.tilt) * b.r); } };
  placeNodes(0);
  if (showBrain) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.7, 16), M.hit); h.position.y = 0.85; h.userData.dept = 'brain'; brainG.add(h); hitList.push(h); disposables.push(h.geometry); }

  // ---------------------------------------------------------------- corridoi di vetro
  function corridor(xa, xb) {
    const R = { x0: xa, x1: xb, z0: DOOR[0], z1: DOOR[1] };
    const tex = concFloor(R, null, 5);
    slabAt(R, tex, -0.02, 0.12);
    for (const z of [DOOR[0], DOOR[1]]) { const g = glassRun(xb - xa, 1.05); g.position.set(xa, 0, z); world.add(g); }
  }
  { let xa = Y.x1; for (const w of plan.wings) { corridor(xa, w.room.x0); xa = w.room.x1; } }
  corridor(plan.next.x1, Y.x0);

  // ---------------------------------------------------------------- gli schermi e i mobili delle squadre
  // la vetrina dello Studio (la cura il marketing)
  const studio = canvasTex(640, 360, (ctx, w, h) => {
    ctx.fillStyle = '#0d0f14'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = '600 30px ' + FONT; ctx.fillText('Studio', 28, 50);
    const tiles = [['#2061f5', '#7fb0ff'], ['#d55181', '#ffb38a'], ['#199e70', '#9fe3c4'], ['#c98500', '#ffe08a'], ['#9085e9', '#d7d2ff'], ['#d95926', '#ffc2a3']];
    tiles.forEach(([a, b], k) => { const x = 28 + (k % 3) * 198, y = 76 + Math.floor(k / 3) * 136; const g = ctx.createLinearGradient(x, y, x + 180, y + 120); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, 180, 120, 14); ctx.fill(); });
  });
  redrawOnFont.push(studio.redraw);
  function studioAt(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.3; world.add(g);
    const foot = mesh(rbox(0.7, 0.04, 0.45, 0.08), M.metal); g.add(foot);
    const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 10), M.metal); pole.position.y = 0.52; g.add(pole);
    const bez = mesh(rbox(2.0, 1.16, 0.05, 0.05), M.dark); bez.position.set(0, 0.97, 0); g.add(bez);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), new THREE.MeshBasicMaterial({ map: studio.t, toneMapped: false })); disposables.push(scr.geometry); scr.position.set(0, 1.55, 0.05); g.add(scr);
  }
  // il tabellone dei lavori: i sei passi di una modifica, con i numeri veri (li manda agenti.js con board())
  let boardData = null, boardSig = '', boardAnchor = null, boardOffice = '';
  const STEPS0 = ['Da decidere', 'Design', 'Controlli', 'Costruzione', 'Da approvare', 'Online'];
  const boardTex = canvasTex(1024, 576, (ctx, w, h) => {
    const b = boardData, steps = (b && b.steps) || STEPS0.map((label) => ({ label, n: 0 }));
    ctx.fillStyle = '#0d0f14'; ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff'; ctx.font = '600 44px ' + FONT; ctx.fillText('Lavori', 40, 76);
    const chip = !b ? 'In arrivo' : b.on ? 'Operativo acceso' : 'Operativo spento';
    ctx.font = '500 23px ' + FONT; const cw = ctx.measureText(chip).width + 58, cx = w - 40 - cw;
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.roundRect(cx, 40, cw, 46, 23); ctx.fill();
    ctx.fillStyle = b && b.on ? '#2fcf86' : '#8a9099'; ctx.beginPath(); ctx.arc(cx + 24, 63, 7, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.86)'; ctx.fillText(chip, cx + 42, 71);
    const n = steps.length, gap = 14, colW = (w - 80 - gap * (n - 1)) / n, y0 = 118, colH = h - y0 - 36;
    steps.forEach((st, i) => {
      const x = 40 + i * (colW + gap), tone = st.tone === 'tu' ? '#f5b84b' : st.tone === 'ok' ? '#3fd592' : '#ffffff';
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.roundRect(x, y0, colW, colH, 16); ctx.fill();
      ctx.fillStyle = st.n ? tone : 'rgba(255,255,255,.3)'; ctx.font = '600 62px ' + FONT; ctx.fillText(String(st.n), x + 18, y0 + 76);
      ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = '500 19px ' + FONT; ctx.fillText(String(st.label), x + 18, y0 + 110, colW - 30);
      for (let k = 0; k < Math.min(4, st.n); k++) {
        const y = y0 + 132 + k * 54;
        ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.beginPath(); ctx.roundRect(x + 12, y, colW - 24, 42, 10); ctx.fill();
        ctx.fillStyle = st.n ? tone : '#ffffff'; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(x + 30, y + 21, 5, 0, 2 * PI); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x + 44, y + 17, (colW - 74) * (0.5 + 0.45 * ((k * 7 + i * 3) % 5) / 4), 8);
      }
    });
  });
  redrawOnFont.push(boardTex.redraw);
  function boardAt(x, z, office) {
    boardAnchor = new THREE.Vector3(x + 0.05, 0.3, z + 0.12); boardOffice = office;   // la targhetta sta sotto lo schermo, tra i due piedi
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.24; world.add(g);
    for (const sx of [-0.85, 0.85]) {
      const foot = mesh(rbox(0.5, 0.04, 0.5, 0.08), M.metal); foot.position.x = sx; g.add(foot);
      const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 10), M.metal); pole.position.set(sx, 0.5, 0); g.add(pole);
    }
    const bez = mesh(rbox(2.72, 1.58, 0.06, 0.05), M.dark); bez.position.set(0, 0.92, 0); g.add(bez);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4625), new THREE.MeshBasicMaterial({ map: boardTex.t, toneMapped: false })); disposables.push(scr.geometry); scr.position.set(0, 1.71, 0.056); g.add(scr);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.5, 0.5), M.hit); hit.position.set(0, 1.25, 0); hit.userData.dept = 'lavori'; g.add(hit); hitList.push(hit); disposables.push(hit.geometry);
  }
  // gli armadi dei server: le lucine corrono quando l'Operativo costruisce
  let rackOn = false;
  const leds = [], LED_G = new THREE.BoxGeometry(0.03, 0.022, 0.01); disposables.push(LED_G);
  for (let k = 0; k < 6; k++) leds.push({ m: new THREE.MeshBasicMaterial({ color: 0x1b2a22, toneMapped: false }), ph: k * 1.7, c: k % 3 === 2 ? 0xf2b24a : 0x35e08a });
  function racksAt(x, z) {
    rackOn = true;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.12; world.add(g);
    for (let i = 0; i < 3; i++) {
      const bx = (i - 1) * 0.66;
      const body = mesh(rbox(0.62, 1.9, 0.7, 0.04), M.rack); body.position.x = bx; g.add(body);
      const door = mesh(rbox(0.54, 1.72, 0.02, 0.008), M.dark, false, false); door.position.set(bx, 0.09, 0.352); g.add(door);
      for (let u = 0; u < 6; u++) {
        const slot = mesh(new THREE.BoxGeometry(0.46, 0.012, 0.01), M.metal, false, false); slot.position.set(bx, 0.36 + u * 0.26, 0.386); g.add(slot);
        for (let k = 0; k < 2; k++) { const l = new THREE.Mesh(LED_G, leds[(i * 5 + u * 2 + k) % leds.length].m); l.position.set(bx - 0.17 + k * 0.06, 0.44 + u * 0.26, 0.388); g.add(l); }
      }
    }
  }

  // ---------------------------------------------------------------- le ali delle app: una fila di scrivanie per squadra
  plan.wings.forEach((w, wi) => {
    const o = w.o, N = w.room, cx = (N.x0 + N.x1) / 2, front = w.rows[2];
    const lounge = !front || front.list.length <= 2 ? { x: front ? front.x0 + (front.list.length - 1) * DESK_P + 2.7 : N.x0 + 3.2, z: 5.3 } : null;
    const fl = concFloor(N, (ctx, X, Z) => {
      for (const r of w.rows) {
        const xa = r.x0 - 1.25, xb = r.x0 + (r.list.length - 1) * DESK_P + 1.25, tm = TEAM[r.team];
        rugRect(ctx, X, Z, (xa + xb) / 2, r.z - 0.3, xb - xa, 2.3, P.rug, 0.2);
        if (r.first && tm) floorWord(ctx, X, Z, tm.name.toUpperCase(), r.x0, r.z + 1.03, 0.15, 3);
        // il percorso del lavoro dentro la squadra: da una scrivania alla successiva
        ctx.fillStyle = (tm && tm.color) || P.ink2; ctx.globalAlpha = 0.6;
        for (let i = 0; i + 1 < r.list.length; i++) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(X(r.x0 + i * DESK_P + 0.98 + 0.22 * k), Z(r.z + 1.03), 0.05 * PX, 0, 2 * PI); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      if (lounge) rugRect(ctx, X, Z, lounge.x, lounge.z - 0.5, 2.8, 2.1, P.rug2);
      floorWord(ctx, X, Z, o.name.toUpperCase(), N.x0 + 2.2, N.z1 - 0.45, 0.24, 5);
    }, 3 + wi * 4);
    redrawOnFont.push(fl.redraw);
    slabAt(N, fl);
    northWall(N, [{ a: N.x0 + 0.35, b: N.x0 + 2.2, kind: 'window' }, { a: N.x1 - 2.2, b: N.x1 - 0.35, kind: 'window' }], WALL_H, o.accent);
    westWall(N, [{ a: DOOR[0], b: DOOR[1], kind: 'door' }], LOW_H);
    { const s = sign(o.logo, o.name, o.sub, !!o.round); s.position.set(cx, 2.04, N.z0 + T + 0.005); world.add(s); }
    const free = w.slots.slice(), take = (z) => { const i = free.indexOf(z); if (i >= 0) free.splice(i, 1); return z; };
    const rm = w.rows.find((r) => r.team === 'modelli'), rp = w.rows.find((r) => r.team === 'prodotto');
    if (rm) studioAt(w.xe, take(rm.z) + 0.3);
    if (rp) { boardAt(w.xe - 0.1, take(rp.z) + 1.3, o.id); if (free.length) racksAt(w.xe, take(free[free.length - 1]) + 0.1); }
    if (lounge) {
      sofa(world, lounge.x, lounge.z, 0, 1.8);
      const ct = mesh(rbox(1.0, 0.05, 0.55, 0.1), M.wood); ct.position.set(lounge.x, 0.36, lounge.z - 0.9); world.add(ct);
      const cl = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), M.leg); cl.position.set(lounge.x, 0.18, lounge.z - 0.9); world.add(cl);
      plant(lounge.x + 1.55, lounge.z + 0.25, 0.9);
    }
    plant(N.x1 - 0.55, N.z0 + 0.6, 0.95); plant(N.x0 + 0.55, N.z1 - 0.6, 0.9); plant(N.x1 - 0.55, N.z1 - 0.6, 0.8);
  });

  // ---------------------------------------------------------------- il lotto della prossima app
  const X0 = plan.next;
  const nextTex = concFloor(X0, (ctx) => {
    const W = (X0.x1 - X0.x0) * PX, H = (X0.z1 - X0.z0) * PX, u = PX / 64;
    ctx.strokeStyle = P.ink2; ctx.lineWidth = 3 * u; ctx.setLineDash([16 * u, 12 * u]);
    ctx.beginPath(); ctx.roundRect(14 * u, 14 * u, W - 28 * u, H - 28 * u, 18 * u); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = P.ink2; const cx = W / 2, cy = H / 2 - 18 * u;
    ctx.fillRect(cx - 34 * u, cy - 4 * u, 68 * u, 8 * u); ctx.fillRect(cx - 4 * u, cy - 34 * u, 8 * u, 68 * u);
    ctx.font = '600 ' + Math.round(22 * u) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; spaced(ctx, 'PROSSIMA APP', cx, cy + 66 * u, 5 * u); ctx.textAlign = 'left';
  }, 9);
  redrawOnFont.push(nextTex.redraw);
  slabAt(X0, nextTex, -0.04, 0.12);
  for (const [x, z] of [[X0.x1 - 0.6, X0.z0 + 0.6], [X0.x1 - 0.6, X0.z1 - 0.6], [X0.x0 + 0.6, X0.z1 - 0.6]]) {
    const c = new THREE.Group(); c.position.set(x, -0.04, z); world.add(c);
    const b = mesh(new THREE.BoxGeometry(0.34, 0.03, 0.34), M.cone); b.position.y = 0.015; c.add(b);
    const k = mesh(new THREE.CylinderGeometry(0.025, 0.14, 0.44, 18), M.cone); k.position.y = 0.25; c.add(k);
    const band = mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.08, 18), M.paper, false); band.position.y = 0.27; c.add(band);
  }

  // ---------------------------------------------------------------- il robottino che porta le cose da un ufficio all'altro
  const robot = new THREE.Group(); world.add(robot);
  { const body = mesh(rbox(0.4, 0.34, 0.5, 0.13), M.robot); body.position.y = 0.1; robot.add(body);
    const face = mesh(rbox(0.28, 0.14, 0.02, 0.008), M.dark, false, false); face.position.set(0, 0.24, 0.25); robot.add(face);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0x7db8ff, toneMapped: false });
    for (const ex of [-0.06, 0.06]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), eyeM); disposables.push(e.geometry); e.position.set(ex, 0.31, 0.285); robot.add(e); }
    const tray = mesh(rbox(0.36, 0.03, 0.42, 0.08), M.wood); tray.position.y = 0.46; robot.add(tray);
    const doc = mesh(rbox(0.2, 0.05, 0.27, 0.02), M.paper); doc.position.set(0.02, 0.49, -0.02); doc.rotation.y = 0.2; robot.add(doc);
    for (const sx of [-0.21, 0.21]) for (const sz of [-0.15, 0.15]) { const wh = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14), M.dark); wh.rotation.z = PI / 2; wh.position.set(sx, 0.07, sz); robot.add(wh); }
    const ant = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), M.metal, false); ant.position.set(-0.13, 0.57, -0.16); robot.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshBasicMaterial({ color: HQ.accent, toneMapped: false })); disposables.push(tip.geometry); tip.position.set(-0.13, 0.69, -0.16); robot.add(tip); }
  // percorso: dalla sede, attorno alla sala riunioni, lungo il corridoio fino in fondo alla prima ala (curva morbida, passo costante)
  const route = (() => {
    const pts = [[Y.x0 + 1.1, 0.85], [-1.35, 0.85], [-1.1, 3.35], [1.4, 3.9], [3.8, 3.6], [5.3, 0.85], [Y.x1 + 0.75, 0.85]];
    const w = plan.wings[0]; if (w) pts.push([w.room.x0 + 1.0, 0.85], [w.xe - 2.1, 0.85]);
    const out = [], K = 0.28, n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
      for (let k = 0; k < 14; k++) {
        const t = k / 14, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        out.push([h00 * b[0] + h10 * K * (c[0] - a[0]) * 2 + h01 * c[0] + h11 * K * (d[0] - b[0]) * 2, h00 * b[1] + h10 * K * (c[1] - a[1]) * 2 + h01 * c[1] + h11 * K * (d[1] - b[1]) * 2]);
      }
    }
    out.push(pts[n - 1]);
    const len = [0]; for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    return { out, len, total: len[len.length - 1] };
  })();
  function placeRobot(dist, turn, back) {
    const L = route.len, O = route.out; let lo = 0, hi = L.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (L[mid] <= dist) lo = mid; else hi = mid; }
    const f = L[hi] > L[lo] ? clamp((dist - L[lo]) / (L[hi] - L[lo]), 0, 1) : 0, a = O[lo], b = O[hi];
    robot.position.set(a[0] + (b[0] - a[0]) * f, 0, a[1] + (b[1] - a[1]) * f);
    robot.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + (back ? PI : 0) + turn * PI;
  }
  let robotT = 0, robotOn = false;
  placeRobot(1.2, 0, false);

  // ---------------------------------------------------------------- scrivanie dei reparti
  // quello che c'è sugli schermi: ogni reparto ha il suo tipo di lavoro (si accende col reparto)
  const SCREEN = { coordinatore: 'schede', legale: 'testo', gdpr: 'testo', sicurezza: 'lista', segnalazioni: 'lista', email: 'lista', scout: 'griglia', marketing: 'griglia', integrazione: 'codice', operativo: 'codice', analista: 'grafico', designer: 'bozza', architetto: 'schema' };
  function screenTex(d) {
    const kind = d.screen || SCREEN[d.id] || 'codice', col = d.color;
    return canvasTex(256, 144, (ctx, w, h) => {
      const r = rng(d.id.length * 131 + d.id.charCodeAt(0)), soft = 'rgba(255,255,255,.6)', dim = 'rgba(255,255,255,.24)';
      const bar = (x, y, bw, bh, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, bw, bh, Math.min(bh / 2, 4)); ctx.fill(); };
      ctx.fillStyle = '#06070a'; ctx.fillRect(0, 0, w, h);
      bar(12, 10, 58, 8, col); bar(w - 42, 10, 30, 8, dim);
      if (kind === 'grafico') {
        for (let i = 0; i < 7; i++) bar(16 + i * 33, 124 - (18 + r() * 44), 20, 18 + r() * 44, dim);
        ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.beginPath();
        let y = 86; for (let i = 0; i < 8; i++) { y = clamp(y - 10 + r() * 14, 36, 100); if (i) ctx.lineTo(16 + i * 32, y); else ctx.moveTo(16, y); } ctx.stroke();
      } else if (kind === 'bozza') {
        ctx.strokeStyle = soft; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(22, 30, 62, 102, 9); ctx.stroke();
        bar(31, 42, 44, 26, dim); bar(31, 76, 44, 7, soft); bar(31, 90, 30, 7, dim); bar(31, 108, 44, 14, col);
        bar(104, 34, 130, 44, dim); bar(104, 88, 60, 8, soft); bar(104, 104, 96, 8, dim);
        ['#f2c94c', '#f06292', '#4f8ff7'].forEach((c, i) => bar(176 + i * 22, 116, 16, 16, c));
      } else if (kind === 'testo') {
        bar(16, 32, 120, 10, soft);
        for (let i = 0; i < 6; i++) bar(16, 54 + i * 14, 150 + r() * 70, 6, i === 3 ? col : dim);
      } else if (kind === 'lista') {
        for (let i = 0; i < 5; i++) { ctx.fillStyle = i < 2 ? col : dim; ctx.beginPath(); ctx.arc(22, 42 + i * 20, 5, 0, 2 * PI); ctx.fill(); bar(36, 38 + i * 20, 110 + r() * 90, 8, i < 2 ? soft : dim); }
      } else if (kind === 'griglia') {
        ['#4f8ff7', '#f06292', '#2fc98f', '#f2c94c', '#b07cf7', '#f2994a'].forEach((c, i) => { ctx.globalAlpha = 0.85; bar(14 + (i % 3) * 78, 30 + Math.floor(i / 3) * 54, 70, 46, c); ctx.globalAlpha = 1; });
      } else if (kind === 'schede') {
        for (let i = 0; i < 3; i++) { bar(14 + i * 78, 32, 70, 46, 'rgba(255,255,255,.1)'); bar(22 + i * 78, 42, 30, 12, i === 0 ? col : soft); bar(22 + i * 78, 62, 46, 6, dim); }
        for (let i = 0; i < 3; i++) bar(14, 92 + i * 14, 170 + r() * 60, 6, dim);
      } else if (kind === 'schema') {
        ctx.strokeStyle = dim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(74, 56); ctx.lineTo(106, 56); ctx.moveTo(160, 56); ctx.lineTo(186, 56); ctx.moveTo(133, 72); ctx.lineTo(133, 96); ctx.stroke();
        bar(18, 40, 56, 32, col); bar(106, 40, 54, 32, 'rgba(255,255,255,.2)'); bar(186, 40, 54, 32, 'rgba(255,255,255,.2)'); bar(92, 96, 82, 30, 'rgba(255,255,255,.14)');
      } else {
        const cs = [col, soft, dim, '#2fc98f', '#f2c94c'];
        for (let i = 0; i < 8; i++) { let x = 14 + (i % 3) * 12 + (r() < 0.3 ? 12 : 0); for (let k = 0; k < 3 && x < 220; k++) { const bw = 16 + r() * 52; bar(x, 30 + i * 13, bw, 6, cs[Math.floor(r() * cs.length)]); x += bw + 6; } }
      }
    }).t;
  }
  const desks = {};
  depts.forEach((d, i) => {
    const L = LAYOUT[d.id]; if (!L) return;
    const g = new THREE.Group(); g.position.set(L.x, 0, L.z); g.rotation.y = L.ry;
    const top = mesh(rbox(1.7, 0.06, 0.85, 0.06), M.wood); top.position.y = 0.72; g.add(top);
    for (const sx of [-0.78, 0.78]) { const leg = mesh(rbox(0.05, 0.7, 0.72, 0.02), M.leg); leg.position.set(sx, 0.01, 0); g.add(leg); }
    const col = new THREE.Color(d.color);
    const screenMat = new THREE.MeshStandardMaterial({ color: P.screenOff, emissive: new THREE.Color(0xffffff), emissiveMap: screenTex(d), emissiveIntensity: 0, roughness: 0.3 });
    const mon = new THREE.Group(); mon.position.set(0, 0.78, -0.2);
    const stand = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), M.metal); stand.position.y = 0.11; mon.add(stand);
    const foot = mesh(rbox(0.26, 0.02, 0.16, 0.05), M.metal); mon.add(foot);
    const bezel = mesh(rbox(0.82, 0.48, 0.035, 0.03), M.dark); bezel.position.set(0, 0.22, 0); mon.add(bezel);
    const screen = mesh(new THREE.PlaneGeometry(0.76, 0.42), screenMat, false, false); screen.position.set(0, 0.46, 0.041); mon.add(screen);
    g.add(mon);
    const kb = mesh(rbox(0.5, 0.025, 0.16, 0.03), M.metal); kb.position.set(0, 0.78, 0.12); g.add(kb);
    const mug = mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })); mug.position.set(0.55, 0.83, 0.05); g.add(mug);
    deskLamp(g, -0.62, -0.15);
    chair(g, 0, 0.82, 0);
    const p = person(col, i); p.position.set(0, 0, 0.82); g.add(p);
    // anello sul pavimento: si accende e pulsa quando il reparto lavora, ha qualcosa da farti vedere o un problema
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 64), new THREE.MeshBasicMaterial({ color: STATUS.spento.c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    disposables.push(ring.geometry); ring.rotation.x = -PI / 2; ring.position.set(0, 0.012, 0.35); g.add(ring);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2, 2.2), M.hit); hit.position.set(0, 1, 0.35); hit.userData.dept = d.id; g.add(hit); hitList.push(hit); disposables.push(hit.geometry);
    if (d.soon) { // reparto in arrivo: scrivania pronta, nessuno seduto
      p.visible = false;
      [top, mug].forEach((o) => { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.5; });
    }
    world.add(g);
    // targhetta: pallino di stato + nome; lo stato a parole compare solo passandoci sopra
    const lab = document.createElement('button'); lab.type = 'button'; lab.className = 'ag3-lab';
    const dot = document.createElement('i'); const nm = document.createElement('b'); nm.textContent = d.short || d.name;
    const st = document.createElement('small'); const un = document.createElement('em'); un.hidden = true;
    lab.append(dot, nm, st, un); lab.style.setProperty('--dc', d.color);
    lab.setAttribute('aria-label', d.name);
    lab.addEventListener('click', (e) => { e.stopPropagation(); opts.onPick && opts.onPick(d.id); });
    lab.addEventListener('pointerenter', () => setHover(d.id)); lab.addEventListener('pointerleave', () => setHover(null));
    labels.append(lab);
    desks[d.id] = { d, g, p, screenMat, ring, lab, dot, st, un, status: 'spento', phase: i * 1.7, soon: !!d.soon, msgUntil: 0 };
  });
  const meetLab = document.createElement('button'); meetLab.type = 'button'; meetLab.className = 'ag3-lab ag3-meet';
  { const b = document.createElement('b'); b.textContent = 'Chat generale'; const s = document.createElement('small'); s.textContent = 'Parla con tutti'; const u = document.createElement('em'); u.hidden = true; meetLab.append(b, s, u); }
  meetLab.addEventListener('click', (e) => { e.stopPropagation(); opts.onPick && opts.onPick('generale'); });
  meetLab.addEventListener('pointerenter', () => setHover('generale')); meetLab.addEventListener('pointerleave', () => setHover(null));
  labels.append(meetLab);
  // targhette di quello che si apre con un tocco: il second brain e il tabellone dei lavori
  function extraLab(cls, title, sub, color, id) {
    const lab = document.createElement('button'); lab.type = 'button'; lab.className = 'ag3-lab ' + cls;
    const i = document.createElement('i'), b = document.createElement('b'), sm = document.createElement('small'); b.textContent = title; sm.textContent = sub;
    lab.append(i, b, sm); lab.style.setProperty('--dc', color); i.style.background = color;
    lab.addEventListener('click', (e) => { e.stopPropagation(); opts.onPick && opts.onPick(id); });
    lab.addEventListener('pointerenter', () => setHover(id)); lab.addEventListener('pointerleave', () => setHover(null));
    labels.append(lab); return lab;
  }
  const brainLab = showBrain ? extraLab('ag3-brain', 'Second brain', 'Apri la memoria', hex(BRC), 'brain') : null;
  const boardLab = boardAnchor ? extraLab('ag3-board', 'Lavori', 'Apri i lavori', (TEAM.prodotto && TEAM.prodotto.color) || '#0e9aa8', 'lavori') : null;
  let meetPulse = 0, meetMsgUntil = 0;

  onTheme(() => { Object.values(desks).forEach((k) => { k.screenMat.color.setHex(P.screenOff); }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) { redrawOnFont.forEach((f) => f()); wake(); } });

  // ---------------------------------------------------------------- camera
  // trascinare = girare; tasto destro, Maiusc+trascina o due dita = spostarsi; rotellina o pinch = zoom verso il punto indicato;
  // doppio clic su un ufficio = entrarci (di nuovo = vedere tutto); i pulsanti del pannello chiamano goTo()
  const center = new THREE.Vector3((BOUNDS.x0 + BOUNDS.x1) / 2, 0.5, (BOUNDS.z0 + BOUNDS.z1) / 2);
  const target = center.clone();
  const cam = { az: 0.34, pol: 0.9, rad: 40, vAz: 0, vPol: 0 };
  const def = { az: cam.az, pol: cam.pol };
  let radFit = 40;
  const boxCorners = (B, y1) => { const out = []; for (const x of [B.x0, B.x1]) for (const z of [B.z0, B.z1]) for (const y of [-0.16, y1]) out.push(new THREE.Vector3(x, y, z)); return out; };
  const corners = [];   // basamento (bordo davanti in basso, alberi dietro in alto) + ogni ufficio con la sua altezza
  for (const x of [BOUNDS.x0, BOUNDS.x1]) corners.push(new THREE.Vector3(x, -0.5, BOUNDS.z1), new THREE.Vector3(x, -0.5, BOUNDS.z0), new THREE.Vector3(x, 3.0, BOUNDS.z0 + 0.9));
  for (const [id, R] of Object.entries(ROOM)) corners.push(...boxCorners(R, ROOM_H[id] || 2.9));
  const v3 = new THREE.Vector3(), gp = new THREE.Vector3();
  function placeCamAt(az, pol, rad, tg) {
    const s = Math.sin(pol);
    camera.position.set(tg.x + rad * s * Math.sin(az), tg.y + rad * Math.cos(pol), tg.z + rad * s * Math.cos(az));
    camera.lookAt(tg); camera.updateMatrixWorld();
  }
  // la distanza giusta perche' un riquadro (tutto il campus o un ufficio) entri nell'inquadratura (si cerca per bisezione)
  function fitRadius(cs = corners, tg = center, az = def.az, pol = def.pol, top = 0.9, bot = -0.9) {
    let lo = 2, hi = 160;
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2; placeCamAt(az, pol, mid, tg);
      const ok = cs.every((c) => { v3.copy(c).project(camera); return Math.abs(v3.x) <= 0.97 && v3.y <= top && v3.y >= bot && v3.z < 1; });
      if (ok) hi = mid; else lo = mid;
    }
    return hi;
  }
  // un ufficio: entra nella fascia libera sotto i pulsanti degli uffici (in alto a sinistra) e ci sta al centro
  function frameRoom(id, az, pol) {
    const R = ROOM[id], cs = boxCorners(R, ROOM_H[id] || 2.9), h = host.clientHeight || 1;
    const top = 1 - 2 * (phone ? 46 : 54) / h, bot = -0.88;
    const tg = new THREE.Vector3((R.x0 + R.x1) / 2, 0.5, (R.z0 + R.z1) / 2);
    let rad = fitRadius(cs, tg, az, pol, top, bot);
    for (let n = 0; n < 2; n++) {
      placeCamAt(az, pol, rad, tg);
      let lo = 1, hi = -1; for (const c of cs) { v3.copy(c).project(camera); lo = Math.min(lo, v3.y); hi = Math.max(hi, v3.y); }
      const dy = ((lo + hi) / 2 - (top + bot) / 2) * h / 2;   // pixel di cui abbassare la stanza
      const fz = 2 * rad * Math.tan(camera.fov * PI / 360) / h / Math.max(0.35, Math.cos(pol));
      tg.x -= dy * fz * Math.sin(az); tg.z -= dy * fz * Math.cos(az);
      rad = fitRadius(cs, tg, az, pol, top, bot);
    }
    return { tg, rad };
  }
  const clampRad = (r) => clamp(r, radFit * 0.16, radFit * 1.2);
  function clampTarget() { target.x = clamp(target.x, BOUNDS.x0 - 1, BOUNDS.x1 + 1); target.z = clamp(target.z, BOUNDS.z0 - 1.5, BOUNDS.z1 + 1.5); }
  let tween = null, roomNow = 'tutto', roomFit = null;   // roomFit: l'ufficio inquadrato da un pulsante (si rifà se il riquadro cambia misura)
  function roomAt(x, z) { for (const [id, R] of Object.entries(ROOM)) if (x >= R.x0 - 0.4 && x <= R.x1 + 0.4 && z >= R.z0 - 0.4 && z <= R.z1 + 0.4) return id; return null; }
  function setRoom(id) { if (id === roomNow) return; roomNow = id; if (opts.onRoom) opts.onRoom(id); }
  function noteRoom() { setRoom(cam.rad > radFit * 0.72 ? 'tutto' : roomAt(target.x, target.z) || 'tutto'); }
  function goTo(id, instant) {
    const R = id !== 'tutto' ? ROOM[id] : null;
    const az = R ? cam.az : def.az, pol = R ? clamp(cam.pol, 0.62, 1.02) : def.pol;
    const fr = R ? frameRoom(id, az, pol) : null;
    const tg = fr ? fr.tg : center.clone(), rad = fr ? fr.rad : radFit;
    roomFit = R ? id : null; cam.vAz = cam.vPol = 0;
    const toAz = az + Math.round((cam.az - az) / (2 * PI)) * 2 * PI;   // la strada piu' corta, anche dopo tanti giri
    if (instant || reduce) { cam.az = toAz; cam.pol = pol; cam.rad = rad; target.copy(tg); tween = null; placeCam(); }
    else tween = { t0: performance.now(), dur: 800, a: { az: cam.az, pol: cam.pol, rad: cam.rad, x: target.x, z: target.z }, b: { az: toAz, pol, rad, x: tg.x, z: tg.z } };
    setRoom(id); wake();
  }
  function fit() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const was = radFit; radFit = fitRadius();
    renderer.setSize(w, h, false);
    if (roomFit) { goTo(roomFit, true); return; }
    cam.rad = Math.abs(cam.rad - was) < 0.01 ? radFit : clampRad(cam.rad);
  }
  function placeCam() { placeCamAt(cam.az, cam.pol, cam.rad, target); }
  // punto del pavimento sotto il puntatore (all'altezza del centro della vista)
  function groundAt(cx, cy, out) {
    const r = cv.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); const o = ray.ray.origin, d = ray.ray.direction;
    if (d.y > -1e-3) return null;
    const t = (target.y - o.y) / d.y; return out.set(o.x + d.x * t, target.y, o.z + d.z * t);
  }
  function zoomAt(f, cx, cy) {
    const old = cam.rad, nr = clampRad(old * f); if (Math.abs(nr - old) < 1e-6) return;
    const p = cx != null ? groundAt(cx, cy, gp) : null;
    cam.rad = nr; tween = null; roomFit = null;
    if (f > 1 && nr > radFit * 0.8) { target.x += (center.x - target.x) * 0.25; target.z += (center.z - target.z) * 0.25; }   // allontanandosi si torna verso il centro
    else if (p) { const k = 1 - nr / old; target.x += (p.x - target.x) * k; target.z += (p.z - target.z) * k; }
    clampTarget(); noteRoom(); wake();
  }
  // spostarsi: il pavimento segue il puntatore
  function panBy(dx, dy) {
    const upp = 2 * cam.rad * Math.tan(camera.fov * PI / 360) / (host.clientHeight || 1);   // metri per pixel alla distanza del centro
    const fz = upp / Math.max(0.35, Math.cos(cam.pol)), ca = Math.cos(cam.az), sa = Math.sin(cam.az);
    target.x += -dx * upp * ca - dy * fz * sa;
    target.z += dx * upp * sa - dy * fz * ca;
    clampTarget(); tween = null; roomFit = null;
  }
  const ptrs = new Map(); let lastPinch = 0, lastMid = null, moved = 0, downAt = 0, lastTap = 0, mode = 'orbit';
  const cv = renderer.domElement;
  cv.tabIndex = 0;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  function onDown(e) {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0; downAt = performance.now(); cam.vAz = cam.vPol = 0; tween = null; lastPinch = 0; lastMid = null;
    if (ptrs.size === 1) mode = e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey || e.metaKey ? 'pan' : 'orbit';
    cv.classList.toggle('pan', mode === 'pan' && ptrs.size === 1);
    wake();
  }
  function onMove(e) {
    if (!ptrs.has(e.pointerId)) { hover(e); return; }
    const pr = ptrs.get(e.pointerId), dx = e.clientX - pr.x, dy = e.clientY - pr.y;
    pr.x = e.clientX; pr.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 1) {
      if (mode === 'pan') { panBy(dx, dy); if (moved > 8) noteRoom(); }
      else { cam.vAz = -dx * 0.005; cam.vPol = -dy * 0.0032; cam.az += cam.vAz; cam.pol = clamp(cam.pol + cam.vPol, 0.45, 1.2); roomFit = null; }
    } else if (ptrs.size === 2) {   // due dita: pinch per lo zoom e trascinamento per spostarsi
      const [a, b] = [...ptrs.values()], dist = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (lastPinch) zoomAt(lastPinch / dist, mx, my);
      if (lastMid) panBy(mx - lastMid.x, my - lastMid.y);
      lastPinch = dist; lastMid = { x: mx, y: my }; mode = 'multi';
    }
    wake();
  }
  function onUp(e) {
    const wasTap = ptrs.size === 1 && mode === 'orbit' && moved < 8 && performance.now() - downAt < 450 && e.button === 0;
    ptrs.delete(e.pointerId); if (ptrs.size < 2) { lastPinch = 0; lastMid = null; }
    if (!ptrs.size) { cv.classList.remove('pan'); if (mode !== 'orbit') noteRoom(); }
    if (wasTap) {
      const now = performance.now();
      if (now - lastTap < 320) {   // doppio tocco: dentro l'ufficio indicato, oppure di nuovo tutto
        lastTap = 0; const p = groundAt(e.clientX, e.clientY, gp), r = p && roomAt(p.x, p.z);
        goTo(r && r !== roomFit ? r : 'tutto'); return;
      }
      lastTap = now; pick(e);
    }
  }
  function onWheel(e) { e.preventDefault(); zoomAt(1 + clamp(e.deltaY, -100, 100) * 0.0012, e.clientX, e.clientY); }
  // tastiera (con l'ufficio selezionato): frecce o WASD per spostarsi, + e - per lo zoom, 0 per vedere tutto
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase(), step = 46;
    const mv = { arrowleft: [-step, 0], a: [-step, 0], arrowright: [step, 0], d: [step, 0], arrowup: [0, -step], w: [0, -step], arrowdown: [0, step], s: [0, step] }[k];
    if (mv) { e.preventDefault(); panBy(-mv[0], -mv[1]); noteRoom(); wake(); return; }
    if (k === '+' || k === '=') { e.preventDefault(); zoomAt(0.85); return; }
    if (k === '-' || k === '_') { e.preventDefault(); zoomAt(1.18); return; }
    if (k === '0' || k === 'home') { e.preventDefault(); goTo('tutto'); }
  }
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); lastPinch = 0; lastMid = null; if (!ptrs.size) cv.classList.remove('pan'); });
  cv.addEventListener('pointerleave', () => { if (!ptrs.size) setHover(null); });
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('keydown', onKey);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hitAt(e) {
    const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(hitList, false)[0];
    return h ? h.object.userData.dept : null;
  }
  function pick(e) { const id = hitAt(e); if (id && opts.onPick) opts.onPick(id); }
  let hovered = null, hoverT = 0, focusId = null, focusUntil = 0;
  function setHover(id) {
    if (id === hovered) return; hovered = id; cv.style.cursor = id ? 'pointer' : '';
    Object.values(desks).forEach((k) => k.lab.classList.toggle('hot', k.d.id === id)); meetLab.classList.toggle('hot', id === 'generale');
    if (brainLab) brainLab.classList.toggle('hot', id === 'brain'); if (boardLab) boardLab.classList.toggle('hot', id === 'lavori');
    wake();
  }
  function hover(e) { if (e.pointerType !== 'mouse') return; const now = performance.now(); if (now - hoverT < 60) return; hoverT = now; setHover(hitAt(e)); }

  // ---------------------------------------------------------------- documenti che volano tra i reparti (passaggi di lavoro)
  const flights = [];
  function deskTop(id) {
    if (id === 'generale') return new THREE.Vector3(MEET.x, 1.0, MEET.z);
    if (id === 'brain') return new THREE.Vector3(BRAIN.x, 1.1, BRAIN.z);
    const k = desks[id]; if (!k) return null;
    const v = new THREE.Vector3(0, 0.95, 0.15); k.g.localToWorld(v); return v;
  }
  function flyDoc(from, to, color) {
    const a = deskTop(from), b = deskTop(to); if (!a || !b || reduce) return;
    const g = new THREE.Group();
    const sheet = mesh(rbox(0.34, 0.02, 0.44, 0.03), M.paper); g.add(sheet);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.022, 0.08), new THREE.MeshBasicMaterial({ color: color || 0x3987e5 })); band.position.z = -0.16; g.add(band); disposables.push(band.geometry);
    const mid = a.clone().lerp(b, 0.5); mid.y = 3.2 + a.distanceTo(b) * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    world.add(g); flights.push({ g, curve, t0: performance.now(), dur: 1500 + a.distanceTo(b) * 60, band });
    wake();
  }

  // ---------------------------------------------------------------- stato dei reparti (dal server)
  function update(st) {
    st = st || {};
    for (const [id, k] of Object.entries(desks)) {
      if (k.soon) { k.st.textContent = 'In arrivo'; k.dot.style.background = hex(STATUS.spento.c); k.lab.dataset.st = 'soon'; continue; }
      const s = (st[id] && st[id].status) || 'spento';
      const S2 = STATUS[s] || STATUS.spento;
      k.status = s;
      k.ring.material.color.setHex(S2.c);
      k.st.textContent = (st[id] && st[id].label) || S2.t;
      k.dot.style.background = hex(S2.c);
      k.lab.dataset.st = s;
      const n = (st[id] && st[id].unread) || 0; k.un.hidden = !n; k.un.textContent = n > 9 ? '9+' : String(n);
      k.p.visible = s !== 'spento';
      k.screenMat.emissiveIntensity = s === 'spento' || s === 'fermo' || s === 'attesa' ? 0 : 0.95;
    }
    const gu = (st.generale && st.generale.unread) || 0; const mu = meetLab.querySelector('em'); mu.hidden = !gu; mu.textContent = gu > 9 ? '9+' : String(gu);
    if (st.generale && st.generale.pulse) meetPulse = performance.now();
    robotOn = Object.values(desks).some((k) => !k.soon && k.status !== 'spento' && k.status !== 'fermo' && k.status !== 'attesa');   // con i reparti fermi il robottino resta parcheggiato
    wake();
  }
  // il tabellone dei lavori: { on, steps: [{ label, n, tone }] } (tone: 'tu' = aspetta te, 'ok' = online); niente = "In arrivo"
  function board(data) {
    const sig = JSON.stringify(data || null); if (sig === boardSig) return;
    boardSig = sig; boardData = data || null; boardTex.redraw(); wake();
  }
  // un messaggio nuovo: la targhetta di chi ha scritto si illumina per qualche secondo (niente nuvolette di testo)
  function say(id) {
    const until = performance.now() + 6000;
    if (id === 'generale') { meetMsgUntil = until; meetPulse = performance.now(); }
    else if (desks[id]) desks[id].msgUntil = until;
    wake();
  }
  function reset() { goTo('tutto'); }
  // scrivania scelta: la targhetta resta evidenziata un attimo, la camera non gira (girare tutto a ogni tocco confonde)
  function focus(id) { focusId = id; focusUntil = performance.now() + 2200; wake(); }

  function setDark(b) { dark = !!b; P = palette(dark); themers.forEach((f) => f()); wake(); }
  const themeObs = new MutationObserver(() => { const d = document.documentElement.getAttribute('data-theme') === 'dark'; if (d !== dark) setDark(d); });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---------------------------------------------------------------- ciclo di disegno: 60 fps mentre lo tocchi, 30 a riposo, fermo se non si vede
  let alive = true, raf = 0, last = 0, lastT = 0, awakeUntil = 0, visible = true;
  function wake() { awakeUntil = performance.now() + 1500; if (!raf && alive && visible) raf = requestAnimationFrame(frame); }
  // targhette sopra le persone; se due si sovrappongono, quella piu' lontana resta solo un pallino (si allarga passandoci sopra)
  const labSize = new Map();
  function size(e, key) { let z = labSize.get(e); if (!z || z[2] !== key || !z[0]) { z = [e.offsetWidth, e.offsetHeight, key]; labSize.set(e, z); } return z; }
  const anchor = new THREE.Vector3();
  const officeOf = (id) => { if (id === 'lavori') return boardOffice; const o = desks[id] && desks[id].d.office; return o && ROOM_NAMES[o] ? o : HQ.id; };
  function positionLabels() {
    const w = host.clientWidth, h = host.clientHeight, now = performance.now(), items = [];
    const add = (lab, vec, id, msg) => {
      v3.copy(vec).project(camera);
      const off = v3.z > 1 || v3.x < -1.02 || v3.x > 1.02 || v3.y < -1.05 || v3.y > 1.05;   // fuori inquadratura: niente targhetta sul bordo
      lab.hidden = off; if (off) return;
      const hot = hovered === id || (focusId === id && now < focusUntil);
      lab.classList.toggle('hot', hot); lab.classList.toggle('msg', now < msg);
      // dentro un ufficio, i reparti degli altri uffici restano un pallino
      const away = !hot && roomNow !== 'tutto' && ROOM_NAMES[roomNow] && officeOf(id) !== roomNow;
      items.push({ lab, id, hot, away, extra: id === 'brain' || id === 'lavori' ? 1 : 0, x: (v3.x * 0.5 + 0.5) * w, y: (-v3.y * 0.5 + 0.5) * h, z: v3.z });
    };
    for (const k of Object.values(desks)) { anchor.set(0, k.soon ? 1.25 : 1.78, k.soon ? 0 : 0.82); k.g.localToWorld(anchor); add(k.lab, anchor, k.d.id, k.msgUntil); }
    anchor.set(MEET.x, 1.75, MEET.z); add(meetLab, anchor, 'generale', meetMsgUntil);
    if (brainLab) { anchor.set(BRAIN.x, 1.74, BRAIN.z); add(brainLab, anchor, 'brain', 0); }
    if (boardLab) add(boardLab, boardAnchor, 'lavori', 0);
    items.sort((a, b) => (b.hot - a.hot) || (a.extra - b.extra) || (a.z - b.z));   // prima quelle evidenziate, poi i reparti (i piu' vicini), per ultimi second brain e tabellone
    const placed = [];
    for (const it of items) {
      it.lab.classList.toggle('mini', !!it.away);
      let [lw, lh] = size(it.lab, it.lab.className + it.lab.textContent);
      // sempre dentro il riquadro; le sovrapposizioni si controllano sulla posizione finale
      const at = () => [clamp(it.x, lw / 2 + 4, w - lw / 2 - 4), Math.max(lh + 4, it.y)];
      let [lx, ly] = at();
      const hits = () => placed.some((p) => Math.abs(p.x - lx) < (p.lw + lw) / 2 + 3 && Math.abs(p.y - (ly - lh / 2)) < (p.lh + lh) / 2 + 2);
      if (!it.hot && !it.away && hits()) { it.lab.classList.add('mini'); [lw, lh] = size(it.lab, it.lab.className + it.lab.textContent); [lx, ly] = at(); }
      placed.push({ x: lx, y: ly - lh / 2, lw, lh });
      it.lab.style.transform = 'translate(-50%, -100%) translate(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px)';
      it.lab.style.zIndex = it.hot ? 3 : it.lab.classList.contains('mini') ? 1 : 2;
    }
  }
  function frame(t) {
    raf = 0; if (!alive) return;
    const busy = t < awakeUntil || ptrs.size > 0 || flights.length > 0 || !!tween;
    const anim = !reduce;
    if (!busy && !anim) { placeCam(); renderer.render(scene, camera); positionLabels(); return; }
    if (!busy && t - last < 33) { raf = requestAnimationFrame(frame); return; }   // a riposo: 30 fps
    last = t;
    const dt = Math.min(0.1, (t - (lastT || t)) / 1000); lastT = t;
    if (tween) {   // volo verso un ufficio
      const k = Math.min(1, (t - tween.t0) / tween.dur), e = ease(k), a = tween.a, b = tween.b;
      cam.az = a.az + (b.az - a.az) * e; cam.pol = a.pol + (b.pol - a.pol) * e; cam.rad = a.rad + (b.rad - a.rad) * e;
      target.x = a.x + (b.x - a.x) * e; target.z = a.z + (b.z - a.z) * e;
      if (k >= 1) tween = null;
    } else if (!ptrs.size && (Math.abs(cam.vAz) > 1e-4 || Math.abs(cam.vPol) > 1e-4)) {   // inerzia dopo il trascinamento
      cam.az += cam.vAz; cam.pol = clamp(cam.pol + cam.vPol, 0.45, 1.2); cam.vAz *= 0.92; cam.vPol *= 0.88;
    }
    placeCam();
    const s = t / 1000;
    if (anim) {
      for (const k of Object.values(desks)) {
        if (k.soon || !k.p.visible) continue;
        const u = k.p.userData, ph = s + k.phase;
        u.body.scale.y = 1 + Math.sin(ph * 1.6) * 0.012;
        if (k.status === 'lavora') {
          u.arms[0].rotation.x = -0.25 + Math.sin(ph * 14) * 0.07; u.arms[1].rotation.x = -0.25 + Math.sin(ph * 14 + 1.4) * 0.07;
          u.headG.rotation.x = 0.08 + Math.sin(ph * 2.2) * 0.04; u.headG.rotation.y = Math.sin(ph * 0.7) * 0.12;
          k.screenMat.emissiveIntensity = 0.9 + Math.sin(ph * 6) * 0.1;
        } else if (k.status === 'attenzione' || k.status === 'problema') {
          u.arms[0].rotation.x = -0.25; u.arms[1].rotation.x = -1.9 + Math.sin(ph * 3) * 0.18;   // alza la mano
          u.headG.rotation.y = Math.sin(ph * 1.2) * 0.35; u.headG.rotation.x = -0.05;
        } else if (k.status === 'fermo' || k.status === 'attesa') {   // in pausa: seduti, schermo spento, testa un po' giu'
          u.arms[0].rotation.x = -0.1; u.arms[1].rotation.x = -0.1;
          u.headG.rotation.x = 0.22 + Math.sin(ph * 0.5) * 0.03; u.headG.rotation.y = Math.sin(ph * 0.25) * 0.1;
        } else {
          u.arms[0].rotation.x = -0.25; u.arms[1].rotation.x = -0.25;
          u.headG.rotation.y = Math.sin(ph * 0.4) * 0.2; u.headG.rotation.x = Math.sin(ph * 0.9) * 0.03;
        }
        const on = k.status === 'attenzione' || k.status === 'problema' || k.status === 'lavora';
        const hp = (s * (k.status === 'problema' ? 1.4 : 0.8) + k.phase) % 1;
        k.ring.material.opacity = on ? 0.25 + (1 - hp) * 0.55 : 0;
        k.ring.scale.setScalar(on ? 0.9 + hp * 0.25 : 1);
      }
      holo.rotation.y = s * 0.6; holo.position.y = 1.25 + Math.sin(s * 1.3) * 0.05;
      const mp = Math.max(0, 1 - (t - meetPulse) / 2500);
      holoMat.emissiveIntensity = 0.7 + mp * 1.4; holoRing.scale.setScalar(1 + mp * 0.5); holoRing.material.opacity = 0.35 + mp * 0.4;
      // second brain: il nucleo gira e i nodi gli orbitano attorno
      if (showBrain) { brainCore.rotation.y = s * 0.5; brainCore.rotation.x = s * 0.23; brainOrb.rotation.y = s * 0.12; placeNodes(s); brainMat.emissiveIntensity = 0.8 + Math.sin(s * 2.1) * 0.22; }
      // armadi dei server: lucine lente, veloci quando l'Operativo costruisce
      if (rackOn) { const fast = !!desks.operativo && desks.operativo.status === 'lavora'; for (const l of leds) l.m.color.setHex(Math.sin(s * (fast ? 11 : 1.7) + l.ph) > (fast ? -0.3 : 0.45) ? l.c : 0x1b2a22); }
      // robottino: avanti e indietro tra la sede e la prima ala, con una sosta e un mezzo giro ai capolinea
      if (robotOn) robotT += dt;
      { const leg = route.total / 1.15, stop = 4, u = robotT % (2 * (leg + stop)), sm = (x) => x * x * (3 - 2 * x);
        if (u < leg) placeRobot(route.total * sm(u / leg), 0, false);
        else if (u < leg + stop) placeRobot(route.total, ease(clamp((u - leg - 1.2) / 1.4, 0, 1)), false);
        else if (u < 2 * leg + stop) placeRobot(route.total * (1 - sm((u - leg - stop) / leg)), 0, true);
        else placeRobot(0, ease(clamp((u - 2 * leg - stop - 1.2) / 1.4, 0, 1)), true); }
    }
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]; const k = Math.min(1, (t - f.t0) / f.dur), e = ease(k);
      f.curve.getPoint(e, f.g.position); f.g.rotation.y = e * PI * 2; f.g.rotation.z = Math.sin(e * PI) * 0.4;
      if (k >= 1) { world.remove(f.g); f.band.material.dispose(); flights.splice(i, 1); }
    }
    renderer.render(scene, camera);
    positionLabels();
    raf = requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(() => { fit(); placeCam(); wake(); }); ro.observe(host);
  const io = new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting) && !document.hidden; if (visible) wake(); }, { threshold: 0.02 }); io.observe(host);
  const onVis = () => { visible = !document.hidden; if (visible) wake(); };
  document.addEventListener('visibilitychange', onVis);
  fit(); cam.rad = radFit; placeCam(); update({}); wake();

  function destroy() {
    alive = false; if (raf) cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect(); themeObs.disconnect(); document.removeEventListener('visibilitychange', onVis);
    scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } });
    disposables.forEach((x) => { try { x.dispose(); } catch (e) { /* */ } });
    envRT.dispose();
    renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    cv.remove(); labels.remove();
  }
  const rooms = Object.keys(ROOM_NAMES).map((id) => ({ id, name: ROOM_NAMES[id] }));
  return { update, say, flyDoc, reset, focus, goTo, rooms, board, destroy };
}
