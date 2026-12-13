// Ufficio 3D degli agenti (sezione "Agenti" del pannello). Modulo caricato solo quando si apre la sezione.
// Three.js e' in /vendor/three.min.js (r187, MIT, solo le parti che servono): niente CDN, la CSP resta script-src 'self'.
// Un campus: al centro la sede Yunoly (coordinatore, legale, sicurezza, GDPR, sala riunioni = chat generale, il tuo ufficio),
// collegata con un corridoio di vetro all'ufficio di NoonFrame (segnalazioni, scout, integrazione, marketing); dall'altra parte
// il lotto della prossima app. Di giorno col tema chiaro, di sera col tema scuro (luci calde accese).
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
const DOOR = [0.05, 1.65];   // i corridoi entrano tutti alla stessa altezza
const ROOM = {
  yunoly: { x0: -6.5, x1: 6.5, z0: -5, z1: 5 },
  noonframe: { x0: 8, x1: 17, z0: -4.5, z1: 4.5 },
  next: { x0: -12.4, x1: -8, z0: -2.2, z1: 3.9 },
};
const BOUNDS = { x0: -12.6, x1: 17.2, z0: -5.2, z1: 5.2, y1: 2.9 };
// uffici con un pulsante nel pannello (una app nuova: la sua stanza in ROOM e il nome qui); y1 = altezza da tenere nell'inquadratura
const ROOM_NAMES = { yunoly: 'Yunoly', noonframe: 'NoonFrame' };
const ROOM_H = { yunoly: 2.9, noonframe: 2.9, next: 1.3 };
// scrivanie: posizione (x, z) e verso (ry). La persona siede sul lato +z locale e guarda verso -z (il monitor).
const LAYOUT = {
  coordinatore: { x: 1.95, z: -3.45, ry: PI },
  legale: { x: -5.0, z: -1.05, ry: -PI / 2 },
  sicurezza: { x: -2.9, z: -1.05, ry: PI / 2 },
  gdpr: { x: -5.0, z: 2.75, ry: -PI / 2 },
  email: { x: -2.9, z: 2.75, ry: PI / 2 },
  scout: { x: 10.1, z: -2.55, ry: PI },
  integrazione: { x: 12.5, z: -2.55, ry: PI },
  marketing: { x: 14.9, z: -2.55, ry: PI },
  segnalazioni: { x: 15.25, z: 2.25, ry: PI / 2 },
  architetto: { x: 5.35, z: 0.75, ry: PI / 2 },
};
const MEET = { x: 1.4, z: 1.3 };
const SKIN = [0xf1d0b5, 0xd9a47e, 0xa8714f, 0xe8bf9d, 0x7a4b31, 0xf3d6c2, 0xc58d68, 0x8d5a3b, 0xe0b090];
const HAIR = [0x2b2118, 0x4a3426, 0x1b1b1d, 0x7b4a2a, 0x3a2a20, 0xb98a55, 0x222222, 0x5b3b25, 0x1f1a17];

function palette(dark) {
  return dark ? {
    wall: 0x353941, slab: 0x181a1f, slabSide: 0x20232a, wood: 0x76604b, leg: 0x2c2f35, metal: 0x737b87, chair: 0x24272d,
    glass: 0x9fc0ff, glassOp: 0.07, frame: 0x4b5059, pot: 0x3a3d44, leaf: 0x2e7a53, screenOff: 0x0b0c0f, sofa: 0x3b4252, cushion: 0x4a5368,
    hemiSky: 0x8fa3d6, hemiGround: 0x14151a, hemi: 0.32, sunC: 0xa9bcff, sun: 0.6, env: 0.22, lampC: 0xffc78a, lamp: 13, shade: 2.6, led: 1,
    floorA: '#39322b', floorB: '#3d362f', floorLine: 'rgba(0,0,0,.38)', conc: '#24272c', concLine: 'rgba(255,255,255,.035)', speck: 'rgba(255,255,255,.025)',
    ink: '#eef0f3', ink2: 'rgba(238,240,243,.30)', rug: '#2f3747', rug2: '#3a332c', carpet: '#30343c', shadow: 0.42, night: true,
  } : {
    wall: 0xf7f6f3, slab: 0xe1e4e9, slabSide: 0xd3d7de, wood: 0xd9c5aa, leg: 0xc5cad2, metal: 0xa4abb5, chair: 0x3a3e45,
    glass: 0xcfe2ff, glassOp: 0.15, frame: 0xb7bec8, pot: 0xebe5dc, leaf: 0x3e9a68, screenOff: 0x1c1f24, sofa: 0xbfc7d3, cushion: 0xdfe4ea,
    hemiSky: 0xffffff, hemiGround: 0xd9dde3, hemi: 0.5, sunC: 0xfff0dc, sun: 2.3, env: 0.5, lampC: 0xffd9a8, lamp: 2.2, shade: 0.9, led: 1,
    floorA: '#ece2d3', floorB: '#e6dac9', floorLine: 'rgba(120,90,60,.13)', conc: '#eceef1', concLine: 'rgba(0,0,0,.05)', speck: 'rgba(0,0,0,.03)',
    ink: '#111215', ink2: 'rgba(17,18,21,.26)', rug: '#e3e9f3', rug2: '#efe5d8', carpet: '#e8e4de', shadow: 0.2, night: false,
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
  renderer.domElement.setAttribute('aria-label', 'Ufficio degli agenti in 3D: al centro la sede Yunoly, a destra NoonFrame. Trascina per girare, frecce o tasto destro per spostarti, + e - per lo zoom, tocca una scrivania per aprire la chat del reparto');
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
  sun.position.set(-14, 22, 12); sun.target.position.set(2, 0, 0); scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 1, far: 70 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 5;
  scene.add(sun);
  // lampade (senza ombre): pozze di luce calda, quasi invisibili di giorno, protagoniste di sera
  const lamps = [];
  const lampAt = (x, y, z, dist, k = 1) => { const l = new THREE.PointLight(0xffd9a8, 1, dist, 2); l.position.set(x, y, z); scene.add(l); lamps.push([l, k]); return l; };
  lampAt(-4, 2.6, 0.9, 7); lampAt(1.95, 2.5, -3.2, 5.5); lampAt(MEET.x, 2.6, MEET.z, 6.5, 1.2); lampAt(5, 2.4, -3.2, 5); lampAt(12.5, 2.6, -2.2, 7.5, 1.1); lampAt(13.2, 2.5, 2.3, 6.5);
  if (!phone) { lampAt(4.9, 2.2, 3.6, 4.5, 0.8); lampAt(-10.2, 2.2, 0.8, 5, 0.6); }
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
  };
  onTheme(() => {
    M.wall.color.setHex(P.wall); M.slab.color.setHex(P.slab); M.slabSide.color.setHex(P.slabSide); M.wood.color.setHex(P.wood); M.leg.color.setHex(P.leg);
    M.metal.color.setHex(P.metal); M.chair.color.setHex(P.chair); M.glass.color.setHex(P.glass); M.glass.opacity = P.glassOp; M.frame.color.setHex(P.frame);
    M.pot.color.setHex(P.pot); M.leaf.color.setHex(P.leaf); M.sofa.color.setHex(P.sofa); M.cushion.color.setHex(P.cushion);
    M.shade.emissive.setHex(P.lampC); M.shade.emissiveIntensity = P.shade;
  });
  const mesh = (g, m, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; disposables.push(g); return o; };
  const world = new THREE.Group(); scene.add(world);

  // ombra del campus sullo sfondo della pagina
  const groundMat = new THREE.ShadowMaterial({ opacity: 0.18 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), groundMat); disposables.push(ground.geometry);
  ground.rotation.x = -PI / 2; ground.position.set(2, -0.16, 0); ground.receiveShadow = true; world.add(ground);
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
  const PX = 64;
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
  const floorWord = (ctx, X, Z, txt, x, z, size = 0.34, sp = 6) => { ctx.fillStyle = P.ink2; ctx.font = '600 ' + Math.round(size * PX) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; spaced(ctx, txt, X(x), Z(z), sp); ctx.textAlign = 'left'; };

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

  // ---------------------------------------------------------------- sede Yunoly
  const Y = ROOM.yunoly;
  const yFloor = woodFloor(Y, (ctx, X, Z) => {
    rugRect(ctx, X, Z, 4.95, -3.3, 3.1, 3.4, P.carpet, 0.05);          // il tuo ufficio: moquette
    rugRound(ctx, X, Z, MEET.x, MEET.z, 2.45, P.rug);                    // sala riunioni
    rugRect(ctx, X, Z, 4.8, 3.65, 2.7, 1.9, P.rug2);                     // angolo divani
    floorWord(ctx, X, Z, 'YUNOLY · SEDE', -1.2, 4.45);
    floorWord(ctx, X, Z, 'IL TUO UFFICIO', 4.95, -1.95, 0.2, 4);
  });
  redrawOnFont.push(yFloor.redraw);
  slabAt(Y, yFloor);
  const YACC = 0x2061f5, NACC = 0x3d8bff;
  northWall(Y, [{ a: -6.1, b: -3.6, kind: 'window' }, { a: 1.0, b: 2.9, kind: 'window' }, { a: 4.1, b: 6.1, kind: 'window' }], WALL_H, YACC);
  westWall(Y, [{ a: DOOR[0], b: DOOR[1], kind: 'door' }], LOW_H);
  const ySign = sign('/yunoly-logo.png', 'Yunoly', 'Sede', false); ySign.position.set(-1.2, 2.04, Y.z0 + T + 0.005); world.add(ySign);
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
  const holoMat = new THREE.MeshStandardMaterial({ color: YACC, emissive: new THREE.Color(YACC), emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.1 });
  const holo = mesh(new THREE.IcosahedronGeometry(0.2, 2), holoMat, false, false); holo.position.y = 1.25; meet.add(holo);
  const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.01, 8, 64), new THREE.MeshBasicMaterial({ color: YACC, transparent: true, opacity: 0.5, toneMapped: false }));
  disposables.push(holoRing.geometry); holoRing.rotation.x = PI / 2; holoRing.position.y = 0.8; meet.add(holoRing);
  const hitList = [];
  const meetHit = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2, 24), M.hit); meetHit.position.y = 1; meetHit.userData.dept = 'generale'; meet.add(meetHit); hitList.push(meetHit); disposables.push(meetHit.geometry);
  // angolo divani accanto al corridoio
  sofa(world, 4.8, 4.25, 0, 1.8);
  { const ct = mesh(rbox(1.0, 0.05, 0.55, 0.1), M.wood); ct.position.set(4.8, 0.36, 3.35); world.add(ct);
    const cl = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), M.leg); cl.position.set(4.8, 0.18, 3.35); world.add(cl); }
  plant(6.0, 4.5, 0.95); plant(-6.0, 4.5, 1.05); plant(0.75, -4.5, 0.75);
  // mobile basso sotto la finestra, con libri
  { const SX = -4.85; const sb = mesh(rbox(1.8, 0.62, 0.42, 0.04), M.wood); sb.position.set(SX, 0, Y.z0 + T + 0.24); world.add(sb);
    const cols = [0x2061f5, 0xd95926, 0x199e70, 0xc98500, 0xd55181, 0x9085e9];
    for (let k = 0; k < 6; k++) { const bk = mesh(new THREE.BoxGeometry(0.1, 0.26 + (k % 3) * 0.03, 0.22), new THREE.MeshStandardMaterial({ color: cols[k], roughness: 0.8 })); bk.position.set(SX - 0.65 + k * 0.12, 0.76 + (k % 3) * 0.015, Y.z0 + T + 0.24); world.add(bk); }
    plant(SX + 0.65, Y.z0 + T + 0.24, 0.45).position.y = 0.62; }

  // ---------------------------------------------------------------- corridoi di vetro
  function corridor(xa, xb) {
    const R = { x0: xa, x1: xb, z0: DOOR[0], z1: DOOR[1] };
    const tex = concFloor(R, null, 5);
    slabAt(R, tex, -0.02, 0.12);
    for (const z of [DOOR[0], DOOR[1]]) { const g = glassRun(xb - xa, 1.05); g.position.set(xa, 0, z); world.add(g); }
  }
  corridor(Y.x1, ROOM.noonframe.x0);
  corridor(ROOM.next.x1, Y.x0);

  // ---------------------------------------------------------------- ufficio NoonFrame
  const N = ROOM.noonframe;
  const nFloor = concFloor(N, (ctx, X, Z) => {
    rugRect(ctx, X, Z, 12.5, -2.0, 7.2, 2.6, P.rug, 0.2);
    floorWord(ctx, X, Z, 'NOONFRAME', 12.5, 4.0);
    // il percorso di un modello nuovo: scout -> integrazione -> marketing
    ctx.fillStyle = '#c98500'; ctx.globalAlpha = 0.55;
    for (const [a, b] of [[10.95, 11.65], [13.35, 14.05]]) for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(X(a + (b - a) * k / 3), Z(-1.3), 0.06 * PX, 0, 2 * PI); ctx.fill(); }
    ctx.globalAlpha = 1;
  });
  redrawOnFont.push(nFloor.redraw);
  slabAt(N, nFloor);
  northWall(N, [{ a: 8.35, b: 10.2, kind: 'window' }, { a: 14.8, b: 16.65, kind: 'window' }], WALL_H, NACC);
  westWall(N, [{ a: DOOR[0], b: DOOR[1], kind: 'door' }], LOW_H);
  const nSign = sign('/apps/noonframe.png', 'NoonFrame', 'Il nostro primo tool', true); nSign.position.set(12.5, 2.04, N.z0 + T + 0.005); world.add(nSign);
  // la vetrina dello Studio (la cura il marketing)
  const studio = canvasTex(640, 360, (ctx, w, h) => {
    ctx.fillStyle = '#0d0f14'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = '600 30px ' + FONT; ctx.fillText('Studio', 28, 50);
    const tiles = [['#2061f5', '#7fb0ff'], ['#d55181', '#ffb38a'], ['#199e70', '#9fe3c4'], ['#c98500', '#ffe08a'], ['#9085e9', '#d7d2ff'], ['#d95926', '#ffc2a3']];
    tiles.forEach(([a, b], k) => { const x = 28 + (k % 3) * 198, y = 76 + Math.floor(k / 3) * 136; const g = ctx.createLinearGradient(x, y, x + 180, y + 120); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, 180, 120, 14); ctx.fill(); });
  });
  redrawOnFont.push(studio.redraw);
  { const g = new THREE.Group(); g.position.set(10.9, 0, 2.2); g.rotation.y = 0.5; world.add(g);
    const foot = mesh(rbox(0.7, 0.04, 0.45, 0.08), M.metal); g.add(foot);
    const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 10), M.metal); pole.position.y = 0.52; g.add(pole);
    const bez = mesh(rbox(2.0, 1.16, 0.05, 0.05), M.dark); bez.position.set(0, 0.97, 0); g.add(bez);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), new THREE.MeshBasicMaterial({ map: studio.t, toneMapped: false })); disposables.push(scr.geometry); scr.position.set(0, 1.55, 0.03); g.add(scr); }
  plant(16.45, -3.95, 0.95); plant(8.55, 3.95, 0.9); plant(16.45, 3.95, 0.8);

  // ---------------------------------------------------------------- il lotto della prossima app
  const X0 = ROOM.next;
  const nextTex = concFloor(X0, (ctx, X, Z) => {
    const W = (X0.x1 - X0.x0) * PX, H = (X0.z1 - X0.z0) * PX;
    ctx.strokeStyle = P.ink2; ctx.lineWidth = 3; ctx.setLineDash([16, 12]);
    ctx.beginPath(); ctx.roundRect(14, 14, W - 28, H - 28, 18); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = P.ink2; const cx = W / 2, cy = H / 2 - 18;
    ctx.fillRect(cx - 34, cy - 4, 68, 8); ctx.fillRect(cx - 4, cy - 34, 8, 68);
    ctx.font = '600 22px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; spaced(ctx, 'PROSSIMA APP', cx, cy + 66, 5); ctx.textAlign = 'left';
  }, 9);
  redrawOnFont.push(nextTex.redraw);
  slabAt(X0, nextTex, -0.04, 0.12);
  for (const [x, z] of [[-8.6, -1.6], [-8.6, 3.3], [-11.8, 3.3]]) {
    const c = new THREE.Group(); c.position.set(x, -0.04, z); world.add(c);
    const b = mesh(new THREE.BoxGeometry(0.34, 0.03, 0.34), M.cone); b.position.y = 0.015; c.add(b);
    const k = mesh(new THREE.CylinderGeometry(0.025, 0.14, 0.44, 18), M.cone); k.position.y = 0.25; c.add(k);
    const band = mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.08, 18), M.paper, false); band.position.y = 0.27; c.add(band);
  }

  // ---------------------------------------------------------------- scrivanie dei reparti
  const desks = {};
  depts.forEach((d, i) => {
    const L = LAYOUT[d.id]; if (!L) return;
    const g = new THREE.Group(); g.position.set(L.x, 0, L.z); g.rotation.y = L.ry;
    const top = mesh(rbox(1.7, 0.06, 0.85, 0.06), M.wood); top.position.y = 0.72; g.add(top);
    for (const sx of [-0.78, 0.78]) { const leg = mesh(rbox(0.05, 0.7, 0.72, 0.02), M.leg); leg.position.set(sx, 0.01, 0); g.add(leg); }
    const col = new THREE.Color(d.color);
    const screenMat = new THREE.MeshStandardMaterial({ color: P.screenOff, emissive: col.clone(), emissiveIntensity: 0, roughness: 0.3 });
    const mon = new THREE.Group(); mon.position.set(0, 0.78, -0.2);
    const stand = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), M.metal); stand.position.y = 0.11; mon.add(stand);
    const foot = mesh(rbox(0.26, 0.02, 0.16, 0.05), M.metal); mon.add(foot);
    const bezel = mesh(rbox(0.82, 0.48, 0.035, 0.03), M.dark); bezel.position.set(0, 0.22, 0); mon.add(bezel);
    const screen = mesh(new THREE.PlaneGeometry(0.76, 0.42), screenMat, false, false); screen.position.set(0, 0.46, 0.025); mon.add(screen);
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
  const corners = boxCorners(BOUNDS, BOUNDS.y1);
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
    wake();
  }
  function hover(e) { if (e.pointerType !== 'mouse') return; const now = performance.now(); if (now - hoverT < 60) return; hoverT = now; setHover(hitAt(e)); }

  // ---------------------------------------------------------------- documenti che volano tra i reparti (passaggi di lavoro)
  const flights = [];
  function deskTop(id) {
    if (id === 'generale') return new THREE.Vector3(MEET.x, 1.0, MEET.z);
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
      k.screenMat.emissiveIntensity = s === 'spento' || s === 'fermo' || s === 'attesa' ? 0 : 0.6;
    }
    const gu = (st.generale && st.generale.unread) || 0; const mu = meetLab.querySelector('em'); mu.hidden = !gu; mu.textContent = gu > 9 ? '9+' : String(gu);
    if (st.generale && st.generale.pulse) meetPulse = performance.now();
    wake();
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
  let alive = true, raf = 0, last = 0, awakeUntil = 0, visible = true;
  function wake() { awakeUntil = performance.now() + 1500; if (!raf && alive && visible) raf = requestAnimationFrame(frame); }
  // targhette sopra le persone; se due si sovrappongono, quella piu' lontana resta solo un pallino (si allarga passandoci sopra)
  const labSize = new Map();
  function size(e, key) { let z = labSize.get(e); if (!z || z[2] !== key || !z[0]) { z = [e.offsetWidth, e.offsetHeight, key]; labSize.set(e, z); } return z; }
  const anchor = new THREE.Vector3();
  function positionLabels() {
    const w = host.clientWidth, h = host.clientHeight, now = performance.now(), items = [];
    const add = (lab, vec, id, msg) => {
      v3.copy(vec).project(camera);
      const off = v3.z > 1 || v3.x < -1.02 || v3.x > 1.02 || v3.y < -1.05 || v3.y > 1.05;   // fuori inquadratura: niente targhetta sul bordo
      lab.hidden = off; if (off) return;
      const hot = hovered === id || (focusId === id && now < focusUntil);
      lab.classList.toggle('hot', hot); lab.classList.toggle('msg', now < msg);
      // dentro un ufficio, i reparti degli altri uffici restano un pallino
      const away = !hot && roomNow !== 'tutto' && ROOM_NAMES[roomNow] && (id === 'generale' ? 'yunoly' : (desks[id] && desks[id].d.office) || 'yunoly') !== roomNow;
      items.push({ lab, id, hot, away, x: (v3.x * 0.5 + 0.5) * w, y: (-v3.y * 0.5 + 0.5) * h, z: v3.z });
    };
    for (const k of Object.values(desks)) { anchor.set(0, k.soon ? 1.25 : 1.78, k.soon ? 0 : 0.82); k.g.localToWorld(anchor); add(k.lab, anchor, k.d.id, k.msgUntil); }
    anchor.set(MEET.x, 1.75, MEET.z); add(meetLab, anchor, 'generale', meetMsgUntil);
    items.sort((a, b) => (b.hot - a.hot) || (a.z - b.z));   // prima quelle evidenziate, poi le piu' vicine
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
          k.screenMat.emissiveIntensity = 0.55 + Math.sin(ph * 6) * 0.12;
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
  return { update, say, flyDoc, reset, focus, goTo, rooms, destroy };
}
