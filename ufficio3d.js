// Ufficio 3D degli agenti (sezione "Agenti" del pannello). Modulo caricato solo quando si apre la sezione.
// Three.js e' in /vendor/three.min.js (r187, MIT, solo le parti che servono): niente CDN, la CSP resta script-src 'self'.
// Ogni reparto ha una scrivania con il suo omino, il monitor e una luce di stato; la sala riunioni e' la chat generale.
// Testi delle etichette: sempre nodi di testo (textContent), mai HTML.
import * as THREE from './vendor/three.min.js';

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const STATUS = {
  spento: { c: 0x9aa0a8, t: 'Spento' },
  attesa: { c: 0x9aa0a8, t: 'In attesa' },   // seduti alla scrivania, server non ancora acceso
  ok: { c: 0x22b573, t: 'Tutto ok' },
  lavora: { c: 0x3987e5, t: 'Al lavoro' },
  attenzione: { c: 0xe2a33e, t: 'Da vedere' },
  problema: { c: 0xe5484d, t: 'Problema' },
};

// Dove sta ogni reparto: posizione della scrivania (x, z) e verso (ry). La persona guarda verso -z locale.
const LAYOUT = {
  coordinatore: { x: -3.6, z: -5.2, ry: 0 },
  legale: { x: -10.1, z: 0.5, ry: -PI / 2 },
  sicurezza: { x: -7.9, z: 0.5, ry: PI / 2 },
  gdpr: { x: -10.1, z: 4.5, ry: -PI / 2 },
  segnalazioni: { x: -7.9, z: 4.5, ry: PI / 2 },
  scout: { x: 7.6, z: -2.6, ry: PI / 2 },
  integrazione: { x: 7.6, z: 0.9, ry: PI / 2 },
  marketing: { x: 7.6, z: 4.4, ry: PI / 2 },
  email: { x: 3.6, z: -5.6, ry: 0 },
};
const SKIN = [0xf1d0b5, 0xd9a47e, 0xa8714f, 0xe8bf9d, 0x7a4b31, 0xf3d6c2, 0xc58d68, 0x8d5a3b, 0xe0b090];
const HAIR = [0x2b2118, 0x4a3426, 0x1b1b1d, 0x7b4a2a, 0x3a2a20, 0xb98a55, 0x222222, 0x5b3b25, 0x1f1a17];

function palette(dark) {
  return dark ? {
    floor: 0x1a1c21, slab: 0x121317, rug: 0x23262d, wood: 0x3a3532, woodLeg: 0x2a2c31, metal: 0x5b616b, chair: 0x2b2e35,
    screenOff: 0x0d0e11, wall: 0x9fc0ff, frame: 0x6b717c, pot: 0x34373e, leaf: 0x2f7d55, text: '#c9ced6', hemiSky: 0x9fb7ff, hemiGround: 0x1a1a22,
    hemi: 0.55, sun: 1.4, amb: 0.18, glow: 1.6,
  } : {
    floor: 0xf2f3f5, slab: 0xe2e5ea, rug: 0xe8eaee, wood: 0xd9c7b0, woodLeg: 0xc9ced6, metal: 0xaab1bb, chair: 0x3b3f46,
    screenOff: 0x1c1f24, wall: 0xcfe2ff, frame: 0xb7bec8, pot: 0xe9e3da, leaf: 0x3e9a68, text: '#5b616b', hemiSky: 0xffffff, hemiGround: 0xd8dde4,
    hemi: 1.05, sun: 1.9, amb: 0.25, glow: 1.0,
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

function textTexture(txt, color, size = 64, weight = 600) {
  const c = document.createElement('canvas'); const ctx = c.getContext('2d');
  const font = weight + ' ' + size + 'px "Host Grotesk", system-ui, sans-serif';
  ctx.font = font; const w = Math.ceil(ctx.measureText(txt).width) + 24;
  c.width = Math.max(64, w); c.height = Math.ceil(size * 1.5);
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(txt, 12, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, ratio: c.width / c.height };
}

export function mount(host, opts) {
  const depts = opts.depts || [];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = window.matchMedia('(max-width: 900px)').matches;
  let dark = document.documentElement.getAttribute('data-theme') === 'dark';
  let P = palette(dark);

  // ---------------------------------------------------------------- renderer, scena, camera
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = 'ag3-cv';
  renderer.domElement.setAttribute('aria-label', 'Ufficio degli agenti in 3D: trascina per girare, tocca una scrivania per aprire la chat del reparto');
  renderer.domElement.setAttribute('role', 'img');
  host.append(renderer.domElement);
  const labels = document.createElement('div'); labels.className = 'ag3-labs'; host.append(labels);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const hemi = new THREE.HemisphereLight(P.hemiSky, P.hemiGround, P.hemi); scene.add(hemi);
  const amb = new THREE.AmbientLight(0xffffff, P.amb); scene.add(amb);
  const sun = new THREE.DirectionalLight(0xffffff, P.sun);
  sun.position.set(-8, 18, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  scene.add(sun);

  // materiali condivisi (si ricolorano quando cambia il tema)
  const M = {
    floor: new THREE.MeshStandardMaterial({ color: P.floor, roughness: 0.92 }),
    slab: new THREE.MeshStandardMaterial({ color: P.slab, roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: P.wood, roughness: 0.65 }),
    leg: new THREE.MeshStandardMaterial({ color: P.woodLeg, roughness: 0.5, metalness: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: P.metal, roughness: 0.35, metalness: 0.6 }),
    chair: new THREE.MeshStandardMaterial({ color: P.chair, roughness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24272d, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: P.wall, transparent: true, opacity: dark ? 0.1 : 0.16, roughness: 0.1, metalness: 0.1, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ color: P.frame, roughness: 0.4, metalness: 0.5 }),
    pot: new THREE.MeshStandardMaterial({ color: P.pot, roughness: 0.8 }),
    leaf: new THREE.MeshStandardMaterial({ color: P.leaf, roughness: 0.8 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  };
  const rugMats = [];
  const disposables = [];
  const mesh = (g, m, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; disposables.push(g); return o; };

  // ---------------------------------------------------------------- pavimento e zone
  const world = new THREE.Group(); scene.add(world);
  const slab = mesh(rbox(27, 0.35, 19, 0.9), M.slab, false, true); slab.position.y = -0.36; world.add(slab);
  const floor = mesh(rbox(26.4, 0.02, 18.4, 0.7), M.floor, false, true); floor.position.y = -0.02; world.add(floor);
  function rug(x, z, w, d, tint, round) {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.rug).lerp(new THREE.Color(tint), dark ? 0.16 : 0.1), roughness: 1 });
    rugMats.push([m, tint]);
    const g = round ? new THREE.CylinderGeometry(w, w, 0.02, 64) : rbox(w, 0.02, d, 0.5);
    const o = mesh(g, m, false, true); o.position.set(x, round ? 0.01 : 0, z); world.add(o); return o;
  }
  rug(-9, 2.5, 6.2, 7.6, 0xe66767);
  rug(7.9, 0.9, 4.6, 10.4, 0xc98500);
  rug(0, 0.6, 3.4, 0, 0x3987e5, true);
  const floorTexts = [];
  function floorText(txt, x, z, rot, h = 0.42) {
    const { t, ratio } = textTexture(txt, P.text, 64, 600);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(h * ratio, h), m); disposables.push(o.geometry, t);
    o.rotation.x = -PI / 2; o.rotation.z = rot || 0; o.position.set(x, 0.035, z); world.add(o); floorTexts.push([o, txt, h]);
  }
  floorText('CONTROLLI', -9, -1.75, 0);
  floorText('NUOVI MODELLI', 7.9, -4.65, 0);
  floorText('SALA RIUNIONI', 0, 4.45, 0);
  floorText('IL TUO UFFICIO', -9.5, -3.75, 0);

  // freccette sul pavimento: il percorso di un modello nuovo (scout -> integrazione -> marketing)
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0xc98500, transparent: true, opacity: 0.55, depthWrite: false });
  for (const [z0, z1] of [[-1.7, 0.0], [1.8, 3.5]]) {
    for (let i = 0; i < 4; i++) {
      const z = z0 + (z1 - z0) * (i / 3);
      const a = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), arrowMat); disposables.push(a.geometry);
      a.rotation.x = -PI / 2; a.position.set(6.25, 0.04, z); world.add(a);
    }
  }

  // ---------------------------------------------------------------- arredi
  function plant(x, z, s = 1) {
    const g = new THREE.Group();
    const pot = mesh(new THREE.CylinderGeometry(0.28 * s, 0.22 * s, 0.5 * s, 20), M.pot); pot.position.y = 0.25 * s; g.add(pot);
    for (const [dx, dy, dz, r] of [[0, 0.85, 0, 0.36], [0.18, 1.08, 0.08, 0.27], [-0.16, 1.02, -0.1, 0.25], [0.04, 1.3, -0.04, 0.2]]) {
      const l = mesh(new THREE.IcosahedronGeometry(r * s, 1), M.leaf); l.position.set(dx * s, dy * s, dz * s); g.add(l);
    }
    g.position.set(x, 0, z); world.add(g); return g;
  }
  function chair(parent, x, z, ry) {
    const c = new THREE.Group();
    const seat = mesh(rbox(0.5, 0.08, 0.5, 0.1), M.chair); seat.position.y = 0.46; c.add(seat);
    const back = mesh(rbox(0.48, 0.55, 0.07, 0.04), M.chair); back.position.set(0, 0.56, 0.24); c.add(back);
    const post = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 10), M.metal); post.position.y = 0.25; c.add(post);
    for (let i = 0; i < 5; i++) { const f = mesh(new THREE.BoxGeometry(0.04, 0.03, 0.3), M.metal); f.position.set(Math.sin(i * 2 * PI / 5) * 0.15, 0.04, Math.cos(i * 2 * PI / 5) * 0.15); f.rotation.y = i * 2 * PI / 5; c.add(f); }
    c.position.set(x, 0, z); c.rotation.y = ry || 0; parent.add(c); return c;
  }

  // persona seduta: corpo nel colore del reparto, testa, capelli, braccia che scrivono
  function person(color, i) {
    const g = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % SKIN.length], roughness: 0.7 });
    const hairM = new THREE.MeshStandardMaterial({ color: HAIR[i % HAIR.length], roughness: 0.9 });
    const legs = mesh(rbox(0.36, 0.14, 0.46, 0.06), M.dark); legs.position.set(0, 0.5, -0.12); g.add(legs);
    const body = mesh(new THREE.CapsuleGeometry(0.2, 0.36, 6, 14), shirt); body.position.set(0, 0.9, 0.04); g.add(body);
    const headG = new THREE.Group(); headG.position.set(0, 1.36, 0.02); g.add(headG);
    const head = mesh(new THREE.SphereGeometry(0.17, 22, 16), skin); headG.add(head);
    const hair = mesh(new THREE.SphereGeometry(0.178, 22, 12, 0, 2 * PI, 0, PI * 0.55), hairM); hair.rotation.x = 0.35; hair.position.set(0, 0.02, 0.02); headG.add(hair);
    for (const ex of [-0.055, 0.055]) { const eye = mesh(new THREE.SphereGeometry(0.018, 8, 6), M.dark, false, false); eye.position.set(ex, 0.0, -0.158); headG.add(eye); }
    const arms = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(0.21 * sx, 1.05, 0.02);
      const up = mesh(new THREE.CapsuleGeometry(0.06, 0.22, 4, 8), shirt); up.position.set(0, -0.12, 0); a.add(up);
      const fore = mesh(new THREE.CapsuleGeometry(0.052, 0.22, 4, 8), skin); fore.rotation.x = PI / 2; fore.position.set(-0.03 * sx, -0.24, -0.15); a.add(fore);
      a.rotation.x = -0.25; g.add(a); arms.push(a);
    }
    g.userData = { headG, arms, body, mats: [shirt, skin, hairM] };
    return g;
  }

  // scrivania di un reparto: piano, gambe, monitor (lo schermo si accende nel colore del reparto), tastiera, sedia, persona, luce
  const desks = {};
  const hitList = [];
  depts.forEach((d, i) => {
    const L = LAYOUT[d.id]; if (!L) return;
    const g = new THREE.Group(); g.position.set(L.x, 0, L.z); g.rotation.y = L.ry;
    const top = mesh(rbox(1.7, 0.06, 0.85, 0.06), M.wood); top.position.y = 0.72; g.add(top);
    for (const sx of [-0.78, 0.78]) { const leg = mesh(rbox(0.05, 0.7, 0.72, 0.02), M.leg); leg.position.set(sx, 0.01, 0); g.add(leg); }
    const col = new THREE.Color(d.color);
    const screenMat = new THREE.MeshStandardMaterial({ color: P.screenOff, emissive: col.clone(), emissiveIntensity: 0, roughness: 0.3 });
    const mon = new THREE.Group(); mon.position.set(0, 0.78, -0.2);
    const stand = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 10), M.metal); stand.position.y = 0.11; mon.add(stand);
    const foot = mesh(rbox(0.26, 0.02, 0.16, 0.05), M.metal); mon.add(foot);
    const bezel = mesh(rbox(0.82, 0.48, 0.04, 0.03), M.dark); bezel.rotation.x = PI / 2; bezel.position.set(0, 0.46, 0); mon.add(bezel);
    const screen = mesh(new THREE.PlaneGeometry(0.76, 0.42), screenMat, false, false); screen.position.set(0, 0.46, 0.03); mon.add(screen);
    g.add(mon);
    const kb = mesh(rbox(0.5, 0.025, 0.16, 0.03), M.metal); kb.position.set(0, 0.78, 0.12); g.add(kb);
    const mug = mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })); mug.position.set(0.55, 0.83, 0.05); g.add(mug);
    chair(g, 0, 0.82, 0);
    const p = person(col, i); p.position.set(0, 0, 0.82); g.add(p);
    // luce di stato sopra il monitor
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(STATUS.spento.c), emissiveIntensity: 1.2, roughness: 0.3 });
    const lamp = mesh(new THREE.SphereGeometry(0.075, 18, 12), lampMat, false, false); lamp.position.set(0, 1.62, -0.2); g.add(lamp);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 32), new THREE.MeshBasicMaterial({ color: STATUS.spento.c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    disposables.push(halo.geometry); halo.position.copy(lamp.position); g.add(halo);
    // area di tocco (piu' grande della scrivania, invisibile)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2, 2.3), M.hit); hit.position.set(0, 1, 0.35); hit.userData.dept = d.id; g.add(hit); hitList.push(hit); disposables.push(hit.geometry);
    if (d.soon) { // reparto in arrivo: scrivania pronta, nessuno seduto
      p.visible = false; lamp.visible = false; halo.visible = false;
      [top, mug].forEach((o) => { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.5; });
    }
    world.add(g);
    // etichetta HTML che segue la scrivania
    const lab = document.createElement('button'); lab.type = 'button'; lab.className = 'ag3-lab';
    const dot = document.createElement('i'); const nm = document.createElement('b'); nm.textContent = d.short || d.name; const st = document.createElement('small');
    lab.append(dot, nm, st); lab.style.setProperty('--dc', d.color);
    lab.addEventListener('click', (e) => { e.stopPropagation(); opts.onPick && opts.onPick(d.id); });
    const bub = document.createElement('div'); bub.className = 'ag3-bub'; bub.hidden = true;
    labels.append(lab, bub);
    desks[d.id] = { d, g, p, screenMat, lampMat, halo, lab, dot, st, bub, status: 'spento', phase: i * 1.7, bubUntil: 0, soon: !!d.soon };
  });

  // tavolo della sala riunioni (chat generale) con 8 sedie
  const meet = new THREE.Group(); meet.position.set(0, 0, 0.6); world.add(meet);
  const mTop = mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.07, 56), M.wood); mTop.position.y = 0.74; meet.add(mTop);
  const mPost = mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 16), M.leg); mPost.position.y = 0.37; meet.add(mPost);
  const mBase = mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.04, 32), M.leg); mBase.position.y = 0.02; meet.add(mBase);
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; chair(meet, Math.sin(a) * 2.05, Math.cos(a) * 2.05, a); }
  const holoMat = new THREE.MeshStandardMaterial({ color: 0x3987e5, emissive: new THREE.Color(0x3987e5), emissiveIntensity: 0.6, transparent: true, opacity: 0.85, roughness: 0.2 });
  const holo = mesh(new THREE.IcosahedronGeometry(0.26, 1), holoMat, false, false); holo.position.y = 1.35; meet.add(holo);
  const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.012, 8, 64), new THREE.MeshBasicMaterial({ color: 0x3987e5, transparent: true, opacity: 0.5 }));
  disposables.push(holoRing.geometry); holoRing.rotation.x = PI / 2; holoRing.position.y = 0.8; meet.add(holoRing);
  const meetHit = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 2, 24), M.hit); meetHit.position.y = 1; meetHit.userData.dept = 'generale'; meet.add(meetHit); hitList.push(meetHit); disposables.push(meetHit.geometry);
  const meetLab = document.createElement('button'); meetLab.type = 'button'; meetLab.className = 'ag3-lab ag3-meet';
  { const b = document.createElement('b'); b.textContent = 'Chat generale'; const s = document.createElement('small'); s.textContent = 'Parla con tutti'; meetLab.append(b, s); }
  meetLab.addEventListener('click', (e) => { e.stopPropagation(); opts.onPick && opts.onPick('generale'); });
  const meetBub = document.createElement('div'); meetBub.className = 'ag3-bub'; meetBub.hidden = true;
  labels.append(meetLab, meetBub);
  let meetPulse = 0, meetBubUntil = 0;

  // il tuo ufficio di vetro (angolo in fondo a sinistra)
  const office = new THREE.Group(); office.position.set(-9.5, 0, -6.6); world.add(office);
  const W = 5.6, D = 3.6, H = 2.3;
  for (const [w, d, x, z] of [[W, 0.04, 0, D / 2], [0.04, D, W / 2, 0]]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), M.glass); disposables.push(pane.geometry); pane.position.set(x, H / 2, z); office.add(pane);
    const rail = mesh(new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04), M.frame); rail.position.set(x, H, z); office.add(rail);
  }
  for (const [x, z] of [[-W / 2, D / 2], [W / 2, D / 2], [W / 2, -D / 2]]) { const post = mesh(new THREE.BoxGeometry(0.06, H, 0.06), M.frame); post.position.set(x, H / 2, z); office.add(post); }
  const oTop = mesh(rbox(2.0, 0.07, 0.95, 0.08), M.wood); oTop.position.set(-0.4, 0.72, -0.5); office.add(oTop);
  for (const sx of [-1.3, 0.5]) { const leg = mesh(rbox(0.05, 0.7, 0.8, 0.02), M.leg); leg.position.set(sx, 0.01, -0.5); office.add(leg); }
  const lap = mesh(rbox(0.42, 0.02, 0.3, 0.03), M.metal); lap.position.set(-0.4, 0.79, -0.4); office.add(lap);
  chair(office, -0.4, 0.25, PI);
  const sofa = new THREE.Group(); sofa.position.set(1.5, 0, 0.6); sofa.rotation.y = -PI / 2; office.add(sofa);
  { const sm = new THREE.MeshStandardMaterial({ color: 0x8a94a3, roughness: 0.9 }); rugMats.push([sm, null]);
    const b1 = mesh(rbox(1.6, 0.36, 0.7, 0.12), sm); b1.position.y = 0.06; sofa.add(b1);
    const b2 = mesh(rbox(1.6, 0.5, 0.18, 0.08), sm); b2.position.set(0, 0.3, 0.3); sofa.add(b2); }
  plant(-2.4, -1.3, 0.9);

  // piante e scaffali per dare vita all'ufficio
  [[-12.2, 8.2, 1.1], [12.2, 8.2, 1.05], [12.2, -8.2, 1.15], [-5.6, 7.9, 0.85], [2.6, 7.9, 0.8], [-12.2, -1.6, 0.9], [4.9, -7.9, 0.85]].forEach(([x, z, s]) => plant(x, z, s));
  for (const [x, z, ry] of [[12.6, -4.4, -PI / 2], [-1.8, -8.6, 0]]) {
    const sh = new THREE.Group(); sh.position.set(x, 0, z); sh.rotation.y = ry; world.add(sh);
    const fr = mesh(rbox(2.2, 1.6, 0.4, 0.04), M.leg); sh.add(fr);
    for (let k = 0; k < 6; k++) { const bk = mesh(new THREE.BoxGeometry(0.12, 0.34, 0.26), new THREE.MeshStandardMaterial({ color: [0x3987e5, 0xd95926, 0x199e70, 0xc98500, 0xd55181, 0x9085e9][k], roughness: 0.8 })); bk.position.set(-0.8 + k * 0.17, 1.78, 0); sh.add(bk); }
  }

  // ---------------------------------------------------------------- camera: si gira trascinando, pinch o rotellina per lo zoom
  const target = new THREE.Vector3(-0.4, 0.4, 0.2);
  const cam = { az: PI / 4.6, pol: 0.98, rad: 34, vAz: 0, vPol: 0 };
  const def = { az: cam.az, pol: cam.pol };
  let radFit = 34;
  function fit() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    // tutto il pavimento in vista: piu' lontano quando lo schermo e' stretto (telefono in verticale)
    const vfov = camera.fov * PI / 180, hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    radFit = Math.max(15.5 / Math.tan(hfov / 2), 9.5 / Math.tan(vfov / 2)) * (camera.aspect < 1 ? 1.0 : 0.9);
    cam.rad = clamp(cam.rad, radFit * 0.45, radFit * 1.25);
    renderer.setSize(w, h, false);
  }
  function placeCam() {
    const s = Math.sin(cam.pol);
    camera.position.set(target.x + cam.rad * s * Math.sin(cam.az), target.y + cam.rad * Math.cos(cam.pol), target.z + cam.rad * s * Math.cos(cam.az));
    camera.lookAt(target);
  }
  const ptrs = new Map(); let lastPinch = 0, moved = 0, downAt = 0, lastTap = 0;
  const cv = renderer.domElement;
  function onDown(e) { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; downAt = performance.now(); cam.vAz = cam.vPol = 0; wake(); }
  function onMove(e) {
    if (!ptrs.has(e.pointerId)) { hover(e); return; }
    const pr = ptrs.get(e.pointerId), dx = e.clientX - pr.x, dy = e.clientY - pr.y;
    pr.x = e.clientX; pr.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 1) {
      cam.vAz = -dx * 0.0055; cam.vPol = -dy * 0.0035;
      cam.az += cam.vAz; cam.pol = clamp(cam.pol + cam.vPol, 0.5, 1.22);
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastPinch) cam.rad = clamp(cam.rad * (lastPinch / dist), radFit * 0.45, radFit * 1.25);
      lastPinch = dist;
    }
    wake();
  }
  function onUp(e) {
    const wasTap = ptrs.size === 1 && moved < 8 && performance.now() - downAt < 450;
    ptrs.delete(e.pointerId); if (ptrs.size < 2) lastPinch = 0;
    if (wasTap) {
      const now = performance.now();
      if (now - lastTap < 320) { reset(); lastTap = 0; return; }
      lastTap = now; pick(e);
    }
  }
  function onWheel(e) { e.preventDefault(); cam.rad = clamp(cam.rad * (1 + clamp(e.deltaY, -100, 100) * 0.0012), radFit * 0.45, radFit * 1.25); wake(); }
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); lastPinch = 0; });
  cv.addEventListener('pointerleave', () => { if (!ptrs.size) setHover(null); });
  cv.addEventListener('wheel', onWheel, { passive: false });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hitAt(e) {
    const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(hitList, false)[0];
    return h ? h.object.userData.dept : null;
  }
  function pick(e) { const id = hitAt(e); if (id && opts.onPick) opts.onPick(id); }
  let hovered = null, hoverT = 0;
  function setHover(id) {
    if (id === hovered) return; hovered = id; cv.style.cursor = id ? 'pointer' : '';
    Object.values(desks).forEach((k) => k.lab.classList.toggle('hot', k.d.id === id)); meetLab.classList.toggle('hot', id === 'generale');
    wake();
  }
  function hover(e) { if (e.pointerType !== 'mouse') return; const now = performance.now(); if (now - hoverT < 60) return; hoverT = now; setHover(hitAt(e)); }

  // ---------------------------------------------------------------- documenti che volano tra i reparti (passaggi di lavoro)
  const flights = [];
  function deskTop(id) {
    if (id === 'generale') return new THREE.Vector3(0, 1.0, 0.6);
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
      if (k.soon) { k.st.textContent = 'In arrivo'; k.dot.style.background = '#9aa0a8'; continue; }
      const s = (st[id] && st[id].status) || 'spento';
      const S2 = STATUS[s] || STATUS.spento;
      k.status = s;
      k.lampMat.emissive.setHex(S2.c); k.halo.material.color.setHex(S2.c);
      k.st.textContent = (st[id] && st[id].label) || S2.t;
      k.dot.style.background = '#' + S2.c.toString(16).padStart(6, '0');
      k.lab.dataset.st = s;
      k.p.visible = s !== 'spento';
      k.screenMat.emissiveIntensity = s === 'spento' ? 0 : 0.55 * P.glow;
    }
    if (st.generale && st.generale.pulse) meetPulse = performance.now();
    wake();
  }
  function say(id, text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(); if (!t) return;
    const short = t.length > 110 ? t.slice(0, 107) + '…' : t;
    if (id === 'generale') { meetBub.textContent = short; meetBubUntil = performance.now() + 9000; meetPulse = performance.now(); }
    else if (desks[id]) { desks[id].bub.textContent = short; desks[id].bubUntil = performance.now() + 9000; }
    wake();
  }
  function reset() { cam.az = def.az; cam.pol = def.pol; cam.rad = radFit; cam.vAz = cam.vPol = 0; wake(); }
  function focus(id) {
    const k = desks[id]; if (!k) return;
    const want = Math.atan2(k.g.position.x - target.x, k.g.position.z - target.z);
    cam.az = cam.az + (((want - cam.az + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI) * 0.5; wake();
  }

  function setDark(b) {
    dark = !!b; P = palette(dark);
    M.floor.color.setHex(P.floor); M.slab.color.setHex(P.slab); M.wood.color.setHex(P.wood); M.leg.color.setHex(P.woodLeg);
    M.metal.color.setHex(P.metal); M.chair.color.setHex(P.chair); M.glass.color.setHex(P.wall); M.glass.opacity = dark ? 0.1 : 0.16;
    M.frame.color.setHex(P.frame); M.pot.color.setHex(P.pot); M.leaf.color.setHex(P.leaf);
    rugMats.forEach(([m, tint]) => { if (tint) m.color.copy(new THREE.Color(P.rug).lerp(new THREE.Color(tint), dark ? 0.16 : 0.1)); });
    hemi.color.setHex(P.hemiSky); hemi.groundColor.setHex(P.hemiGround); hemi.intensity = P.hemi; sun.intensity = P.sun; amb.intensity = P.amb;
    floorTexts.forEach(([o, txt, h]) => { const { t, ratio } = textTexture(txt, P.text, 64, 600); o.material.map.dispose(); o.material.map = t; o.geometry.dispose(); o.geometry = new THREE.PlaneGeometry(h * ratio, h); disposables.push(t, o.geometry); });
    Object.values(desks).forEach((k) => { k.screenMat.color.setHex(P.screenOff); k.screenMat.emissiveIntensity = k.status === 'spento' ? 0 : 0.55 * P.glow; });
    wake();
  }
  const themeObs = new MutationObserver(() => { const d = document.documentElement.getAttribute('data-theme') === 'dark'; if (d !== dark) setDark(d); });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) setDark(dark); });

  // ---------------------------------------------------------------- ciclo di disegno: 60 fps mentre lo tocchi, 30 a riposo, fermo se non si vede
  let alive = true, raf = 0, last = 0, awakeUntil = 0, visible = true;
  const v3 = new THREE.Vector3();
  function wake() { awakeUntil = performance.now() + 1500; if (!raf && alive && visible) raf = requestAnimationFrame(frame); }
  // etichette sopra le persone; se due si toccano sullo schermo, quella piu' lontana sale sopra l'altra
  const labSize = new Map();
  function size(e) { let z = labSize.get(e); if (!z || z[2] !== e.textContent || !z[0]) { z = [e.offsetWidth, e.offsetHeight, e.textContent]; labSize.set(e, z); } return z; }
  const anchor = new THREE.Vector3();
  function positionLabels() {
    const w = host.clientWidth, h = host.clientHeight, now = performance.now(), items = [];
    const add = (lab, bub, vec, show) => {
      v3.copy(vec).project(camera);
      const off = v3.z > 1 || v3.x < -1.15 || v3.x > 1.15 || v3.y < -1.2 || v3.y > 1.2;
      lab.hidden = off; bub.hidden = true;
      if (off) return;
      const [lw, lh] = size(lab);
      items.push({ lab, bub, show, x: (v3.x * 0.5 + 0.5) * w, y: (-v3.y * 0.5 + 0.5) * h, lw, lh, z: v3.z });
    };
    for (const k of Object.values(desks)) { anchor.set(0, 1.9, 0.45); k.g.localToWorld(anchor); add(k.lab, k.bub, anchor, now < k.bubUntil); }
    anchor.set(0, 2.0, 0.6); add(meetLab, meetBub, anchor, now < meetBubUntil);
    items.sort((a, b) => a.z - b.z);
    const placed = [];
    for (const it of items) {
      for (let n = 0; n < 10; n++) {
        const hit = placed.find((p) => Math.abs(p.x - it.x) < (p.lw + it.lw) / 2 + 4 && Math.abs(p.y - it.y) < (p.lh + it.lh) / 2 + 2);
        if (!hit) break;
        it.y = hit.y - (hit.lh + it.lh) / 2 - 4;
      }
      placed.push(it);
      it.lab.style.transform = 'translate(-50%, -100%) translate(' + it.x.toFixed(1) + 'px,' + it.y.toFixed(1) + 'px)';
      if (it.show) { it.bub.hidden = false; it.bub.style.transform = 'translate(-50%, -100%) translate(' + it.x.toFixed(1) + 'px,' + (it.y - it.lh - 8).toFixed(1) + 'px)'; }
    }
  }
  function frame(t) {
    raf = 0; if (!alive) return;
    const busy = t < awakeUntil || ptrs.size > 0 || flights.length > 0;
    const anim = !reduce;
    if (!busy && !anim) { positionLabels(); renderer.render(scene, camera); return; }
    if (!busy && t - last < 33) { raf = requestAnimationFrame(frame); return; }   // a riposo: 30 fps
    last = t;
    // inerzia della camera dopo il trascinamento
    if (!ptrs.size && (Math.abs(cam.vAz) > 1e-4 || Math.abs(cam.vPol) > 1e-4)) {
      cam.az += cam.vAz; cam.pol = clamp(cam.pol + cam.vPol, 0.5, 1.22); cam.vAz *= 0.92; cam.vPol *= 0.88;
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
          k.screenMat.emissiveIntensity = (0.5 + Math.sin(ph * 6) * 0.12) * P.glow;
        } else if (k.status === 'attenzione' || k.status === 'problema') {
          u.arms[0].rotation.x = -0.25; u.arms[1].rotation.x = -1.9 + Math.sin(ph * 3) * 0.18;   // alza la mano
          u.headG.rotation.y = Math.sin(ph * 1.2) * 0.35; u.headG.rotation.x = -0.05;
        } else {
          u.arms[0].rotation.x = -0.25; u.arms[1].rotation.x = -0.25;
          u.headG.rotation.y = Math.sin(ph * 0.4) * 0.2; u.headG.rotation.x = Math.sin(ph * 0.9) * 0.03;
        }
        const blink = k.status === 'problema' ? (Math.sin(s * 6) > 0 ? 1.8 : 0.3) : k.status === 'lavora' ? 1 + Math.sin(s * 3) * 0.5 : 1.2;
        k.lampMat.emissiveIntensity = blink;
        const hp = (s * 0.9 + k.phase) % 1;
        k.halo.material.opacity = (k.status === 'attenzione' || k.status === 'problema' || k.status === 'lavora') ? (1 - hp) * 0.6 : 0;
        k.halo.scale.setScalar(1 + hp * 1.6); k.halo.lookAt(camera.position);
      }
      holo.rotation.y = s * 0.6; holo.position.y = 1.35 + Math.sin(s * 1.3) * 0.05;
      const mp = Math.max(0, 1 - (t - meetPulse) / 2500);
      holoMat.emissiveIntensity = 0.6 + mp * 1.4; holoRing.scale.setScalar(1 + mp * 0.5); holoRing.material.opacity = 0.35 + mp * 0.4;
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
    renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    cv.remove(); labels.remove();
  }
  return { update, say, flyDoc, reset, focus, destroy };
}
