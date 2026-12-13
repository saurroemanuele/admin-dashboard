// Vista 3D del second brain (sezione "Second brain" del pannello). Un cervello vivo: la corteccia e' fatta di particelle
// (due emisferi con circonvoluzioni e solchi, la fessura in mezzo, la scissura di Silvio, il solco centrale, il cervelletto
// e il tronco), dentro c'e' un tessuto di piccoli neuroni uniti da filamenti, con le fibre lunghe che passano dal corpo
// calloso e scendono nel tronco: le scariche corrono lungo i filamenti di continuo. Le note sono i neuroni grandi (nucleo,
// membrana, alone e i dendriti che le attaccano al tessuto), i collegamenti sono sinapsi curve con impulsi; aprendo o
// sfiorando una nota parte un'onda che arriva alle note collegate. WebGL2 puro con shader nostri, niente librerie:
// la scena va in una texture, da li' si ricava il bagliore (bloom) e si ricompone sul canvas trasparente.
// Emisfero sinistro = Yunoly, destro = NoonFrame, cervelletto = Personale; la zona dipende dal tipo di nota
// (davanti idee e decisioni, in alto procedure e preferenze, ai lati fatti e lezioni, dietro domande aperte).
// Sul telefono meno punti e particelle piu' grandi; se il dispositivo non tiene il ritmo si spegne da solo prima il bagliore
// (gli aloni delle note si allargano), poi scende la risoluzione. Con "riduci movimento" niente ingresso, onde e rotazione.
// mount(host, opts) -> { setData, setFx, select, hover, focus, reset, setAuto, destroy }. Senza WebGL2 lancia un errore.
// I testi delle note arrivano qui solo come textContent (etichette).

const TAU = Math.PI * 2;
const FOV = 40 * Math.PI / 180;
const HOME = { t: [0, -0.04, -0.06], yaw: 0.95, pitch: 0.26, dist: 3.75 };
const DMIN = 1.45, DMAX = 7.5;
const KIND_DIR = {   // direzione nell'emisfero: [verso l'esterno, alto, avanti]
  decision: [0.35, 0.55, 0.76], idea: [0.42, 0.12, 0.9], commitment: [0.62, -0.18, 0.74],
  preference: [0.3, 0.9, 0.1], sop: [0.42, 0.7, -0.45], fact: [0.88, -0.38, 0.22],
  learning: [0.86, -0.3, -0.3], open_question: [0.38, 0.22, -0.9], correction: [0.9, 0.28, -0.08], build_result: [0.86, 0.22, 0.46],
};
const EDGE_A = { supersedes: 0.85, explicit: 0.8, tag: 0.5, entity: 0.42, similarity: 0.3 };
// scritte delle zone: sopra ogni emisfero e sotto il cervelletto; n = verso dove guardano (spariscono quando le vedi da dietro)
const ZONES = [['Yunoly', [-0.42, 0.8, 0.06], [-0.8, 0.55, 0.2]], ['NoonFrame', [0.42, 0.8, 0.06], [0.8, 0.55, 0.2]], ['Personale', [0, -0.74, -0.92], [0, -0.45, -0.9]]];
// quanta roba: computer e telefono. dots = particelle, far = pulviscolo lontano, cells = neuroni piccoli del tessuto,
// com/asc/proj = fibre lunghe (corpo calloso, dentro l'emisfero, verso il tronco), paths = scariche, dend = dendriti per nota,
// dot = quanto ingrandire le particelle (sul telefono il cervello e' piu' piccolo e ha meno punti: cosi' resta pieno)
const TIER = {
  hi: { dots: 46000, far: 420, cells: 1300, com: 64, asc: 34, proj: 26, paths: 96, dend: 5, levels: 4, bloom: 0.2, dot: 1 },
  lo: { dots: 22000, far: 150, cells: 620, com: 28, asc: 16, proj: 12, paths: 46, dend: 3, levels: 3, bloom: 0.24, dot: 1.4 },
};
const WAVE = 0.5;   // secondi che l'onda impiega per arrivare a una nota collegata (uguale negli shader)

// ---------------------------------------------------------------- numeri
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function gauss(r) { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r()); }
function unit(r) { const x = gauss(r), y = gauss(r), z = gauss(r), l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hexRgb = (h) => { const n = parseInt(String(h || '#8899ff').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const dist3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function lookAt(e, c) {
  const z = norm3([e[0] - c[0], e[1] - c[1], e[2] - c[2]]);
  const x = norm3([z[2], 0, -z[0]]);   // up = (0,1,0): x = up × z
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1]);
}
function mul(a, b) {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[i + k * 4] * b[k + j * 4]; o[i + j * 4] = s; }
  return o;
}

// ---------------------------------------------------------------- forma del cervello
const center = (s) => [s * 0.27, 0.06, 0];
// punto sulla superficie di un emisfero (s = -1 sinistro, +1 destro) nella direzione d
function hemiPoint(s, d) {
  const dx = d[0], dy = d[1], dz = d[2], lat = dx * s;
  const rx = lat > 0 ? 0.5 : 0.24;
  // sopra una cupola; sotto la base del lobo frontale e' piatta e alta, l'occipitale un po' meno
  let ry = dy > 0 ? 0.62 * (1 + 0.08 * dz) : 0.36 - 0.12 * sm(0.3, 0.95, dz);
  const rz = dz > 0 ? 0.98 : 0.92;
  let x = rx * dx; const z = rz * dz; let y = ry * dy;
  const tb = Math.max(0, -dy - 0.08) * Math.sqrt(Math.max(0, lat)) * Math.exp(-((dz - 0.12) ** 2) / 0.13);   // lobo temporale: scende di lato
  x += s * 0.14 * tb; y -= 0.2 * tb;
  if (dz < 0) x *= 1 - 0.2 * dz * dz;                  // occipitale piu' stretto
  return [s * 0.27 + x, 0.06 + y, z];
}
function fold(x, y, z) {   // circonvoluzioni: i solchi sono dove questa funzione passa per lo zero
  x *= 1.2; y *= 1.2; z *= 1.2;
  return (Math.sin(x * 13.1 + 1.9 * Math.sin(y * 8.3 + z * 3.9)) + Math.sin(y * 13.7 + 1.8 * Math.sin(z * 7.9 - x * 5.1)) + Math.sin(z * 12.3 + 2.0 * Math.sin(x * 7.3 + y * 8.1))) / 3;
}
const crownAt = (x, y, z) => sm(0.15, 0.62, Math.abs(fold(x, y, z)));   // 1 in cima a una circonvoluzione, 0 nel solco
const CB = [0, -0.36, -0.64], CBR = [0.5, 0.2, 0.3];
// tipi di particella: 0 corteccia, 1 cervelletto, 2 tronco, 3 polvere dentro, 4 pulviscolo lontano (5 = neuroni del tessuto)
function buildBrain(count, far) {
  const r = rng(20261213);
  const P = [], S = [], T = [], NR = [], L = [];
  const push = (p, t, n, lum) => { P.push(p[0], p[1], p[2]); S.push(r()); T.push(t); const q = norm3(n); NR.push(q[0], q[1], q[2]); L.push(lum); };
  const nCortex = Math.round(count * 0.78), nCb = Math.round(count * 0.15), nStem = Math.round(count * 0.025), nDust = count - nCortex - nCb - nStem;
  let n = 0, guard = 0;
  while (n < nCortex && guard++ < nCortex * 40) {
    const s = r() < 0.5 ? -1 : 1, d = unit(r), lat = d[0] * s;
    if (lat < 0 && r() > 0.3) continue;                // la faccia interna si vede poco: meno punti, la fessura resta scura
    const p = hemiPoint(s, d), c = center(s);
    const af = Math.abs(fold(p[0], p[1], p[2]));
    const sylv = lat > 0.3 && p[2] > -0.4 && p[2] < 0.58 ? Math.abs(p[1] - (-0.13 + 0.28 * (0.55 - p[2]))) : 1;   // scissura di Silvio
    const cent = p[1] > 0.06 ? Math.abs(p[2] - (-0.05 + 0.35 * (0.62 - p[1]))) : 1;                               // solco centrale
    const deep = sylv < 0.034 || cent < 0.022, groove = af < 0.15;
    // nei solchi restano pochi punti, piu' in dentro e scuri: si legge la piega, non un buco
    if (deep ? r() > 0.1 : groove ? r() > 0.3 : af < 0.24 && r() < 0.35) continue;
    const crown = sm(0.15, 0.62, af);
    const k = deep ? 0.925 : groove ? 0.95 + 0.012 * r() : 1 + 0.045 * crown - r() * 0.012;
    // la normale segue il pendio della piega: con la luce di lato ogni circonvoluzione ha un fianco chiaro e uno in ombra
    const nr = norm3([(p[0] - c[0]) / 0.25, (p[1] - c[1]) / 0.36, (p[2] - c[2]) / 0.6]);
    if (!deep && !groove) {
      const E = 0.012, g = [(crownAt(p[0] + E, p[1], p[2]) - crown) / E, (crownAt(p[0], p[1] + E, p[2]) - crown) / E, (crownAt(p[0], p[1], p[2] + E) - crown) / E];
      const gn = g[0] * nr[0] + g[1] * nr[1] + g[2] * nr[2];
      for (let i = 0; i < 3; i++) nr[i] -= 0.04 * (g[i] - gn * nr[i]);
    }
    push([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k], 0, nr, deep ? 0.03 : groove ? 0.08 : 0.22 + 0.78 * crown);
    n++;
  }
  for (n = 0, guard = 0; n < nCb && guard++ < nCb * 30;) {   // cervelletto, con le lamelle orizzontali
    const d = unit(r);
    if (d[2] > 0.55 && r() > 0.2) continue;
    const x = CBR[0] * d[0], y = CBR[1] * d[1], z = CBR[2] * d[2];
    if (Math.abs(x) < 0.05 && r() < 0.75) continue;
    const ph = (y + CB[1]) * 96 + Math.sin(x * 7) * 1.5, fl = Math.sin(ph);
    if (fl < 0.05 && r() > 0.12) continue;
    const nr = norm3([x / 0.25, y / 0.1, z / 0.15]); nr[1] -= 0.4 * Math.cos(ph);   // le lamelle: stesso rilievo
    push([CB[0] + x, CB[1] + y, CB[2] + z], 1, nr, sm(0, 0.85, fl)); n++;
  }
  for (n = 0; n < nStem; n++) {                         // tronco: il ponte in alto, poi si assottiglia
    const t = r(), a = r() * TAU, pons = Math.exp(-((t - 0.2) ** 2) / 0.012), rad = 0.095 - 0.032 * t + 0.035 * pons;
    push([Math.cos(a) * rad, -0.3 - t * 0.62, -0.28 - t * 0.12 + Math.sin(a) * rad * 0.85 + 0.03 * pons], 2, [Math.cos(a), 0, Math.sin(a)], 0.6);
  }
  for (n = 0; n < nDust; n++) {                         // polvere dentro: da' volume
    const s = r() < 0.5 ? -1 : 1, p = hemiPoint(s, unit(r)), c = center(s), k = 0.25 + 0.6 * Math.cbrt(r());
    push([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k], 3, [0, 0, 1], 0.5);
  }
  for (n = 0; n < far; n++) {                           // pulviscolo lontano: quando giri si sposta piu' piano, da' profondita'
    const d = unit(r), R = 1.7 + 1.9 * r();
    push([d[0] * R, d[1] * R * 0.72, d[2] * R], 4, [0, 0, 1], r());
  }
  return { pos: new Float32Array(P), seed: new Float32Array(S), type: new Float32Array(T), nor: new Float32Array(NR), lum: new Float32Array(L), count: S.length };
}

// ---------------------------------------------------------------- il tessuto: neuroni piccoli, filamenti, scariche
// un nastro = una curva (A, C, B) con colore ai due capi, la scarica [fase, periodo, partenza, durata] e [spessore A, spessore B, tratteggio, forza]
function ribs() {
  const o = { A: [], C: [], B: [], Ca: [], Cb: [], P: [], Q: [], n: 0 };
  o.add = (a, c, b, ca, cb, p, q) => {
    o.A.push(a[0], a[1], a[2]); o.C.push(c[0], c[1], c[2]); o.B.push(b[0], b[1], b[2]);
    o.Ca.push(ca[0], ca[1], ca[2], ca[3]); o.Cb.push(cb[0], cb[1], cb[2], cb[3]);
    o.P.push(p[0], p[1], p[2], p[3]); o.Q.push(q[0], q[1], q[2], q[3]);
    return o.n++;
  };
  return o;
}
function buildTissue(q) {
  const r = rng(7331);
  const cells = [];   // [x, y, z, zona]: -1 e 1 gli emisferi, 0 il cervelletto, 2 il tronco
  const nCx = Math.round(q.cells * 0.85), nCb = q.cells - nCx;
  let guard = 0;
  while (cells.length < nCx && guard++ < nCx * 30) {
    const s = r() < 0.5 ? -1 : 1, d = unit(r), lat = d[0] * s;
    if (lat < 0.05 && r() > 0.22) continue;
    const p = hemiPoint(s, d), c = center(s), k = 0.58 + 0.38 * Math.sqrt(r());   // sotto la corteccia, piu' fitti in superficie
    cells.push([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k, s]);
  }
  for (let i = 0; i < nCb; i++) { const d = unit(r), k = 0.3 + 0.62 * Math.cbrt(r()); cells.push([CB[0] + CBR[0] * d[0] * k, CB[1] + CBR[1] * d[1] * k, CB[2] + CBR[2] * d[2] * k, 0]); }
  const stem0 = cells.length;
  for (let i = 0; i < 6; i++) cells.push([i % 2 ? 0.022 : -0.022, -0.31 - i * 0.105, -0.285 - i * 0.021, 2]);
  const zone = { '-1': [], 1: [], 0: [] };
  for (let i = 0; i < stem0; i++) zone[cells[i][3]].push(i);

  const links = [], adj = cells.map(() => []), seen = new Set();
  const link = (a, b, ctrl) => {
    if (a === b || a < 0 || b < 0) return;
    const key = a < b ? a * 65536 + b : b * 65536 + a;
    if (seen.has(key)) return;
    seen.add(key);
    const pa = cells[a], pb = cells[b], len = dist3(pa, pb);
    let c = ctrl;
    if (!c) { const j = unit(r), k = len * 0.22; c = [(pa[0] + pb[0]) / 2 + j[0] * k, (pa[1] + pb[1]) / 2 + j[1] * k, (pa[2] + pb[2]) / 2 + j[2] * k]; }
    adj[a].push(links.length); adj[b].push(links.length);
    links.push({ a, b, c, len: ctrl ? len * 1.15 : len, long: !!ctrl });
  };
  // filamenti corti: ogni neurone si attacca ai due o tre piu' vicini della sua zona
  for (let i = 0; i < stem0; i++) {
    const a = cells[i]; let b1 = -1, b2 = -1, b3 = -1, d1 = 9, d2 = 9, d3 = 9;
    for (let j = 0; j < stem0; j++) {
      if (j === i || cells[j][3] !== a[3]) continue;
      const b = cells[j], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = dx * dx + dy * dy + dz * dz;
      if (d < d1) { b3 = b2; d3 = d2; b2 = b1; d2 = d1; b1 = j; d1 = d; } else if (d < d2) { b3 = b2; d3 = d2; b2 = j; d2 = d; } else if (d < d3) { b3 = j; d3 = d; }
    }
    if (d1 < 0.09) link(i, b1);
    if (d2 < 0.09) link(i, b2);
    if (d3 < 0.09 && r() < 0.4) link(i, b3);
  }
  const nearest = (list, p) => { let best = -1, bd = 1e9; for (const i of list) { const d = dist3(cells[i], p); if (d < bd) { bd = d; best = i; } } return best; };
  const pick = (list) => list[(r() * list.length) | 0];
  for (let i = 0; i < 5; i++) link(stem0 + i, stem0 + i + 1);
  for (let k = 0; k < 4; k++) link(nearest(zone[0], [k % 2 ? 0.16 : -0.16, -0.36 - 0.03 * k, -0.42]), stem0 + 1, [0, -0.4, -0.34]);   // peduncoli del cervelletto
  // fibre lunghe: corpo calloso (da un emisfero all'altro), dentro l'emisfero, e giu' verso il tronco
  for (let k = 0; k < q.com; k++) {
    const a = pick(zone[-1]), pa = cells[a];
    if (pa[1] < -0.12) continue;
    const b = nearest(zone[1], [-pa[0], pa[1] + (r() - 0.5) * 0.14, pa[2] + (r() - 0.5) * 0.14]);
    link(a, b, [0, 0.06 * r(), (pa[2] + cells[b][2]) * 0.4]);
  }
  for (const s of [-1, 1]) {
    const c = center(s);
    for (let k = 0; k < q.asc; k++) {
      const a = pick(zone[s]), pa = cells[a];
      for (let tries = 0; tries < 14; tries++) {
        const b = pick(zone[s]), pb = cells[b], d = dist3(pa, pb);
        if (d < 0.45 || d > 1.15) continue;
        const m = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
        link(a, b, [m[0] + (c[0] - m[0]) * 0.42, m[1] + (c[1] - m[1]) * 0.42, m[2] + (c[2] - m[2]) * 0.42]);
        break;
      }
    }
    for (let k = 0; k < q.proj; k++) {
      let a = pick(zone[s]);
      for (let tries = 0; tries < 8 && cells[a][1] < 0.05; tries++) a = pick(zone[s]);
      link(a, stem0 + (r() < 0.5 ? 0 : 1), [s * 0.17, -0.02, cells[a][2] * 0.3 - 0.12]);
    }
  }
  // un nastro per filamento
  const short = ribs(), long = ribs();
  const look = (l) => {
    if (l.long) return { o: long, col: [0.6, 0.58, 1], a: 0.05 + 0.05 * r(), w: 1.1, str: 0.85 };
    const z = cells[l.a][3], v = r();
    return { o: short, col: z === 0 ? [0.3, 0.7, 1] : z === 2 ? [0.4, 0.5, 0.95] : [0.38 + 0.14 * v, 0.55 - 0.05 * v, 1], a: 0.06 + 0.08 * r(), w: 1, str: 1 };
  };
  const inst = links.map((l) => { const k = look(l); l.k = k; return k.o.add(cells[l.a], l.c, cells[l.b], [...k.col, k.a], [...k.col, k.a], [0, 1, 0, 1], [k.w, k.w, 0, 0]); });
  // le scariche: ognuna parte da un neurone e corre per qualche filamento di fila, poi dopo un po' riparte
  const used = new Uint8Array(links.length), F = new Float32Array(cells.length * 3);
  const longIds = []; links.forEach((l, i) => { if (l.long) longIds.push(i); });
  for (let k = 0; k < q.paths; k++) {
    let first = -1, cur = (r() * stem0) | 0, prev = -1, t = 0;
    if (longIds.length && r() < 0.3) { first = pick(longIds); cur = r() < 0.5 ? links[first].a : links[first].b; }
    const start = cur, steps = 4 + ((r() * 6) | 0), seq = [];
    for (let s = 0; s < steps; s++) {
      const way = adj[cur].filter((id) => id !== prev);
      if (!way.length) break;
      const id = s === 0 && first >= 0 ? first : pick(way), l = links[id], fwd = l.a === cur, tr = l.len / (l.long ? 0.95 : 0.5);
      seq.push({ id, fwd, t, tr }); t += tr; prev = id; cur = fwd ? l.b : l.a;
    }
    if (!seq.length) continue;
    const period = t + 2.5 + r() * 5.5, phase = r();
    if (!F[start * 3 + 1]) F.set([phase, period, 0], start * 3);
    for (const st of seq) {
      const l = links[st.id], o = l.k.o, p = [phase, period, st.t, st.fwd ? st.tr : -st.tr];
      if (!used[st.id]) { used[st.id] = 1; const i = inst[st.id]; o.P.splice(i * 4, 4, ...p); o.Q[i * 4 + 3] = l.k.str; }
      else o.add(cells[l.a], l.c, cells[l.b], [...l.k.col, 0], [...l.k.col, 0], p, [l.k.w, l.k.w, 0, l.k.str]);   // filamento gia' usato: solo la scarica
      const end = st.fwd ? l.b : l.a;
      if (!F[end * 3 + 1]) F.set([phase, period, st.t + st.tr], end * 3);   // il neurone lampeggia quando la scarica arriva
    }
  }
  const n = cells.length, pos = new Float32Array(n * 3), seed = new Float32Array(n), type = new Float32Array(n).fill(5), nor = new Float32Array(n * 3), lum = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) { pos.set(cells[i].slice(0, 3), i * 3); seed[i] = r(); nor[i * 3 + 2] = 1; }
  return { cells, zone, short, long, pos, seed, type, nor, lum, F, count: n };
}

// ---------------------------------------------------------------- dove sta un neurone
function sideOf(dep) { return dep === 'personal_ops' ? 0 : dep === 'noonframe' ? 1 : -1; }
function placeNode(n) {
  const r = rng(hash(String(n.id)));
  const s = sideOf(n.department);
  if (!s) {
    const d = unit(r); d[2] = -Math.abs(d[2]) * 0.8 + 0.2 * d[2];
    const k = 0.45 + 0.35 * r();
    return [CB[0] + CBR[0] * d[0] * k, CB[1] + CBR[1] * d[1] * k, CB[2] + CBR[2] * d[2] * k];
  }
  const a = KIND_DIR[n.kind] || [0.7, 0.3, 0], j = unit(r);
  let d = norm3([a[0] + j[0] * 0.38, a[1] + j[1] * 0.38, a[2] + j[2] * 0.38]);
  if (d[0] < 0.12) d[0] = 0.12;
  d = norm3([d[0] * s, d[1], d[2]]);
  const p = hemiPoint(s, d), c = center(s), k = 0.72 + 0.18 * r();
  return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k];
}
function shell(p, s) {   // tiene il neurone dentro la sua zona, appena sotto la corteccia
  if (!s) {
    const q = [(p[0] - CB[0]) / CBR[0], (p[1] - CB[1]) / CBR[1], (p[2] - CB[2]) / CBR[2]], l = Math.hypot(q[0], q[1], q[2]) || 1;
    const k = clamp(l, 0.25, 0.85) / l;
    p[0] = CB[0] + q[0] * k * CBR[0]; p[1] = CB[1] + q[1] * k * CBR[1]; p[2] = CB[2] + q[2] * k * CBR[2];
    return;
  }
  if (s * p[0] < 0.07) p[0] = s * 0.07;
  const c = center(s), v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const lat = v[0] * s, rad = [lat > 0 ? 0.5 : 0.24, v[1] > 0 ? 0.62 : 0.4, v[2] > 0 ? 0.98 : 0.92];
  const sp = hemiPoint(s, norm3([v[0] / rad[0], v[1] / rad[1], v[2] / rad[2]]));
  const full = Math.hypot(sp[0] - c[0], sp[1] - c[1], sp[2] - c[2]) || 1, now = Math.hypot(v[0], v[1], v[2]) || 1e-6;
  const k = clamp(now / full, 0.56, 0.93) * full / now;
  p[0] = c[0] + v[0] * k; p[1] = c[1] + v[1] * k; p[2] = c[2] + v[2] * k;
}
function relax(pts, sides, fixed) {
  const n = pts.length, md = 0.088;
  for (let it = 0; it < 36; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (sides[i] !== sides[j]) continue;
      const a = pts[i], b = pts[j], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= md * md) continue;
      if (d2 < 1e-10) { b[1] += 0.01; moved = true; continue; }   // due note nello stesso punto: si separano
      const d = Math.sqrt(d2), m = (md - d) / d * 0.5, wi = fixed[i] ? 0.12 : 1, wj = fixed[j] ? 0.12 : 1;
      a[0] -= dx * m * wi; a[1] -= dy * m * wi; a[2] -= dz * m * wi;
      b[0] += dx * m * wj; b[1] += dy * m * wj; b[2] += dz * m * wj;
      moved = true;
    }
    for (let i = 0; i < n; i++) shell(pts[i], sides[i]);
    if (!moved) break;
  }
}

// ---------------------------------------------------------------- shader
// all'inizio le particelle arrivano da una nuvola che gira e si stringe: il cervello si compone
const GATHER = `
uniform float uIntro;
vec3 gather(vec3 p, float seed, out float k) {
  k = clamp(uIntro * 1.6 - seed * 0.6, 0.0, 1.0);
  float f = (1.0 - k) * (1.0 - k) * (1.0 - k);
  float a = f * (0.9 + seed * 1.5), ca = cos(a), sa = sin(a);
  vec3 q = p * (1.0 + f * (0.5 + 1.4 * seed));
  return vec3(q.x * ca + q.z * sa, q.y + f * (seed - 0.5) * 0.8, q.z * ca - q.x * sa);
}`;
const VS_DOTS = `#version 300 es
in vec3 aPos; in float aSeed; in float aType; in vec3 aNor; in float aLum; in vec3 aF;
uniform mat4 uVP; uniform float uTime, uClock, uScale, uDist, uMaxPt, uGain, uFocus, uDot; uniform vec3 uEye, uLight;
${GATHER}
out vec4 vC;
void main() {
  float k = 1.0; vec3 p = aPos;
  if (aType < 3.5 || aType > 4.5) p = gather(aPos, aSeed, k);
  else { p += 0.06 * vec3(sin(uTime * 0.11 + aSeed * 40.0), cos(uTime * 0.09 + aSeed * 23.0), sin(uTime * 0.07 + aSeed * 61.0)); k = uIntro; }
  vec4 c = uVP * vec4(p, 1.0);
  gl_Position = c;
  float tw = 0.8 + 0.2 * sin(uTime * (0.5 + aSeed * 1.3) + aSeed * 60.0);
  float depth = 1.0 - smoothstep(uDist - 0.55, uDist + 0.85, c.w);        // 1 davanti, 0 dietro: i punti lontani sono piu' tenui
  vec3 nr = normalize(aNor);
  float nd = dot(nr, normalize(uEye - p));
  float rim = 1.0 - abs(nd), face = nd > 0.0 ? 1.0 : 0.4;                 // i bordi piu' luminosi: si legge la forma
  float lam = max(dot(nr, uLight), 0.0);                                  // luce dall'alto a sinistra di chi guarda: da' il rilievo
  float r2 = fract(aSeed * 7.13), r3 = fract(aSeed * 13.7), calm = 1.0 - 0.3 * uFocus;
  vec3 col; float a; float sz;
  if (aType < 0.5) {
    col = mix(vec3(0.26, 0.45, 1.0), vec3(0.6, 0.48, 1.0), r2);
    col = mix(col, vec3(0.8, 0.88, 1.0), aLum * (0.4 * rim + 0.3 * lam));
    a = 0.5 * (0.1 + 0.85 * lam + 1.05 * rim * rim) * (0.1 + 0.9 * aLum) * face * tw * calm; sz = 0.0125 * (0.72 + 0.6 * r3);
  } else if (aType < 1.5) {
    col = mix(vec3(0.18, 0.7, 0.98), vec3(0.38, 0.55, 1.0), r2);
    a = 0.44 * (0.16 + 0.6 * lam + 1.05 * rim * rim) * (0.2 + 0.8 * aLum) * face * tw * calm; sz = 0.0105 * (0.75 + 0.5 * r3);
  } else if (aType < 2.5) {
    col = vec3(0.36, 0.47, 0.95); a = 0.26 * (0.3 + 0.4 * lam + rim) * tw * calm; sz = 0.012;
  } else if (aType < 3.5) {
    col = vec3(0.42, 0.52, 1.0); a = 0.06 * tw; sz = 0.011;
  } else if (aType < 4.5) {
    col = mix(vec3(0.42, 0.55, 1.0), vec3(0.7, 0.6, 1.0), r2);
    a = (0.1 + 0.3 * aLum) * tw * smoothstep(0.5, 1.6, c.w); sz = 0.01 + 0.02 * r3; depth = 1.0;
  } else {
    float fl = 0.0;                                                       // neurone del tessuto: lampeggia quando arriva la scarica
    if (aF.y > 0.0) { float tau = mod(uClock + aF.x * aF.y, aF.y) - aF.z; fl = tau > 0.0 ? exp(-tau * 5.0) : 0.0; }
    col = mix(vec3(0.5, 0.66, 1.0), vec3(0.9, 0.96, 1.0), fl);
    a = (0.26 + 1.7 * fl) * tw * calm; sz = 0.017 * (0.8 + 0.5 * r3) * (1.0 + 0.9 * fl);
  }
  float px = sz * uDot * uScale / c.w;
  vC = vec4(col, a * mix(0.15, 1.0, depth) * k * uGain * clamp(px * 0.7, 0.25, 1.0));
  gl_PointSize = clamp(px, 1.0, uMaxPt);
}`;
const FS_DOTS = `#version 300 es
precision highp float;
in vec4 vC; out vec4 o;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float a = (1.0 - d); a *= a * vC.a; o = vec4(vC.rgb * a, a); }`;
// nastro: una curva disegnata come striscia larga qualche pixel, coi bordi sfumati; la scarica e' una cometa che la percorre
const VS_RIB = `#version 300 es
in vec2 aT; in vec3 aA; in vec3 aC; in vec3 aB; in vec4 aCa; in vec4 aCb; in vec4 aP; in vec4 aQ; in float aWv;
uniform mat4 uVP; uniform vec2 uRes; uniform float uDist, uPx, uFade;
out vec4 vC; out vec4 vL; out vec4 vP; out vec3 vQ;
void main() {
  float t = aT.x, u = 1.0 - t;
  vec3 p = u * u * aA + 2.0 * u * t * aC + t * t * aB;
  vec3 d = u * (aC - aA) + t * (aB - aC);
  vec4 c = uVP * vec4(p, 1.0);
  vec4 c2 = uVP * vec4(p + normalize(d + vec3(1e-5)) * 0.02, 1.0);
  vec2 dir = (c2.xy / c2.w - c.xy / c.w) * uRes;
  float dl = length(dir);
  dir = dl > 1e-4 ? dir / dl : vec2(1.0, 0.0);
  float hw = 0.5 * mix(aQ.x, aQ.y, t) * uPx * clamp(3.6 / c.w, 0.6, 2.0), ext = hw + 1.0;
  c.xy += vec2(-dir.y, dir.x) * aT.y * ext * 2.0 / uRes * c.w;
  gl_Position = c;
  float fade = mix(0.2, 1.0, 1.0 - smoothstep(uDist - 0.55, uDist + 0.85, c.w)) * uFade;
  vec4 col = mix(aCa, aCb, t);
  vC = vec4(col.rgb, col.a * fade);
  vL = vec4(t, aT.y * ext, hw, fade);
  vP = aP; vQ = vec3(aQ.z, aQ.w, aWv);
}`;
const FS_RIB = `#version 300 es
precision highp float;
in vec4 vC; in vec4 vL; in vec4 vP; in vec3 vQ;
uniform float uClock, uTime, uWaveT, uGain;
out vec4 o;
void main() {
  float t = vL.x, hw = vL.z;
  float cov = clamp(hw + 0.5 - abs(vL.y), 0.0, 1.0);
  if (hw < 0.5) cov *= 2.0 * hw / ((hw + 0.5) * (hw + 0.5));
  if (vQ.x > 0.5 && fract(t * 26.0) > 0.55) cov = 0.0;                    // "corregge": tratteggio
  float g = 0.0;
  if (vQ.y > 0.0) {                                                       // scarica: fronte netto, coda che si spegne
    float tr = abs(vP.w), tau = mod(uClock + vP.x * vP.y, vP.y) - vP.z - (vP.w < 0.0 ? 1.0 - t : t) * tr;
    g = vQ.y * (tau > 0.0 ? exp(-tau * 6.5) : exp(tau * 70.0));
  }
  if (vQ.z != 0.0) {                                                      // onda di attivazione dalla nota aperta o sfiorata
    float tau = uTime - uWaveT - (abs(vQ.z) > 1.5 ? ${WAVE.toFixed(2)} : 0.0) - (vQ.z < 0.0 ? 1.0 - t : t) * ${WAVE.toFixed(2)};
    g += 1.7 * (tau > 0.0 ? exp(-tau * 2.6) : exp(tau * 60.0));
  }
  vec3 col = (vC.rgb * vC.a + mix(vC.rgb, vec3(1.0), 0.55) * g * vL.w) * cov * uGain;
  o = vec4(col, min(1.0, max(col.r, max(col.g, col.b))));
}`;
// la testa della scarica: un punto di luce che corre lungo la curva
const VS_HEAD = `#version 300 es
in vec3 aA; in vec3 aC; in vec3 aB; in vec4 aCa; in vec4 aP; in vec4 aQ; in float aWv;
uniform mat4 uVP; uniform float uClock, uTime, uWaveT, uScale, uMaxPt, uDist, uFade, uGlow, uGain;
out vec4 vC;
void main() {
  float t = 0.0, pw = 0.0;
  if (aQ.w > 0.0) {
    float h = (mod(uClock + aP.x * aP.y, aP.y) - aP.z) / abs(aP.w);
    if (h >= 0.0 && h <= 1.0) { t = aP.w < 0.0 ? 1.0 - h : h; pw = aQ.w; }
  }
  if (aWv != 0.0) {
    float h = (uTime - uWaveT - (abs(aWv) > 1.5 ? ${WAVE.toFixed(2)} : 0.0)) / ${WAVE.toFixed(2)};
    if (h >= 0.0 && h <= 1.0) { t = aWv < 0.0 ? 1.0 - h : h; pw = 2.2; }
  }
  if (pw <= 0.0 || uFade <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); return; }
  float u = 1.0 - t;
  vec4 c = uVP * vec4(u * u * aA + 2.0 * u * t * aC + t * t * aB, 1.0);
  gl_Position = c;
  float fade = mix(0.25, 1.0, 1.0 - smoothstep(uDist - 0.55, uDist + 0.85, c.w));
  gl_PointSize = clamp((0.017 + 0.01 * aQ.x) * (1.0 + 0.5 * uGlow) * uScale / c.w * (0.8 + 0.25 * pw), 1.0, uMaxPt);
  vC = vec4(mix(aCa.rgb, vec3(1.0), 0.6), min(pw, 2.4) * fade * uFade * uGain);
}`;
const FS_HEAD = `#version 300 es
precision highp float;
in vec4 vC; out vec4 o;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float g = exp(-d * 5.5) * (1.0 - d) * vC.a; o = vec4(vC.rgb * g, min(1.0, g)); }`;
// nota: nucleo caldo, corpo, membrana, alone; anello quando e' aperta, cerchio che si allarga quando arriva l'onda
const VS_NODE = `#version 300 es
in vec3 aPos; in vec3 aCol; in float aSize; in float aBorn; in float aCur; in vec3 aFx; in float aWv;
uniform mat4 uVP; uniform float uTime, uScale, uHov, uSel, uMaxPt, uAnySel, uWaveT, uDist, uGlow, uGain;
out vec3 vCol; out vec4 vS; out vec3 vK;
void main() {
  float id = float(gl_VertexID);
  float g = smoothstep(0.0, 0.7, uTime - aBorn);
  float grow = g * (1.0 + 0.3 * sin(g * 3.14159));
  float sel = abs(id - uSel) < 0.5 ? 1.0 : 0.0, hov = abs(id - uHov) < 0.5 ? 1.0 : 0.0;
  float breathe = 1.0 + 0.06 * sin(uTime * 1.5 + aPos.x * 9.0 + aPos.z * 7.0);
  float tw = uTime - uWaveT - (aWv > 1.5 ? ${WAVE.toFixed(2)} : 0.0);
  float on = aWv > 0.5 && tw > 0.0 ? 1.0 : 0.0;
  float flash = on * exp(-tw * 2.4);
  float s = aSize * grow * breathe * (1.0 + 0.38 * hov + 0.26 * sel + 0.32 * flash + aFx.z * (0.2 + 0.12 * sin(uTime * 5.0)));
  vec4 c = uVP * vec4(aPos, 1.0);
  gl_Position = c;
  float px = s * uScale / c.w * 3.4;
  if (px < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);                   // non ancora nata: un punto da zero pixel verrebbe disegnato lo stesso
  gl_PointSize = clamp(px, 1.0, uMaxPt);
  float dim = mix(1.0, 0.4, uAnySel * (1.0 - max(sel, aFx.y)));
  float depth = mix(0.5, 1.0, 1.0 - smoothstep(uDist - 0.5, uDist + 0.9, c.w));
  vS = vec4(aFx.x * dim * mix(0.5, 1.0, aCur) * depth * (1.0 + 0.4 * hov) * uGain, sel, 0.35 * aFx.z + 0.5 * hov + 0.3 * sel + 1.2 * flash, on > 0.5 && tw < 1.0 ? tw : -1.0);
  vCol = mix(vec3(dot(aCol, vec3(0.333))), aCol, mix(0.22, 1.0, aCur));
  vK = vec3(aCur, uGlow, min(px, uMaxPt));
}`;
const FS_NODE = `#version 300 es
precision highp float;
in vec3 vCol; in vec4 vS; in vec3 vK;
uniform float uTime; out vec4 o;
float line(float d, float r, float w, float aa) { return 1.0 - smoothstep(w * 0.4, w + aa, abs(d - r)); }
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q);
  if (d > 1.0) discard;
  float aa = 2.0 / max(vK.z, 6.0);                                        // un pixel, in unita' dello sprite
  float halo = exp(-d * d * 7.0) * (0.3 + 0.45 * vK.y) + exp(-d * d * 34.0) * 0.45;
  float body = 1.0 - smoothstep(0.2 - aa, 0.2 + aa, d);
  float rim = line(d, 0.185, 0.022, aa);
  float nuc = exp(-d * d * 190.0);
  vec3 col = vCol * halo * (0.85 + 0.7 * vS.z)
    + vCol * body * mix(0.08, 0.42, vK.x)                                 // le versioni vecchie restano vuote: solo la membrana
    + mix(vCol, vec3(1.0), 0.35) * rim * mix(0.7, 0.55, vK.x)
    + mix(vCol, vec3(1.0), 0.75) * nuc * vK.x * (1.5 + 1.8 * vS.z);
  col *= vS.x;
  col += vec3(0.86, 0.92, 1.0) * vS.y * line(d, 0.42 + 0.012 * sin(uTime * 3.0), 0.016, aa) * 0.85;
  if (vS.w >= 0.0) { float e = 1.0 - (1.0 - vS.w) * (1.0 - vS.w); col += mix(vCol, vec3(1.0), 0.45) * (1.0 - vS.w) * line(d, mix(0.2, 0.94, e), 0.012, aa) * 0.7 * vS.x; }
  col *= 1.0 - smoothstep(0.86, 1.0, d);
  o = vec4(col, min(1.0, max(col.r, max(col.g, col.b))));
}`;
// bagliore: la scena si rimpicciolisce a gradini (tenendo solo le luci), poi risale sommandosi, e si ricompone
const VS_QUAD = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FS_DOWN = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThr; out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 4.0;
  c += texture(uTex, vUv + uTexel).rgb + texture(uTex, vUv - uTexel).rgb + texture(uTex, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture(uTex, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  c *= 0.125;
  if (uThr > 0.0) { float m = max(c.r, max(c.g, c.b)); c = min(c * smoothstep(uThr * 0.35, uThr * 1.8, m), vec3(4.0)); }
  o = vec4(c, 1.0);
}`;
const FS_UP = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; out vec4 o;
void main() {
  vec2 h = uTexel;
  vec3 c = texture(uTex, vUv + vec2(-2.0 * h.x, 0.0)).rgb + texture(uTex, vUv + vec2(2.0 * h.x, 0.0)).rgb + texture(uTex, vUv + vec2(0.0, 2.0 * h.y)).rgb + texture(uTex, vUv + vec2(0.0, -2.0 * h.y)).rgb;
  c += 2.0 * (texture(uTex, vUv + vec2(-h.x, h.y)).rgb + texture(uTex, vUv + h).rgb + texture(uTex, vUv + vec2(h.x, -h.y)).rgb + texture(uTex, vUv - h).rgb);
  o = vec4(c / 12.0, 1.0);
}`;
const FS_POST = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uScene; uniform sampler2D uBloom; uniform float uBloomK, uHdr; out vec4 o;
void main() {
  vec3 c = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * uBloomK;
  c = uHdr > 0.5 ? 1.0 - exp(-c * 1.12) : min(c, vec3(1.0));              // le luci forti si arrotondano invece di bruciarsi
  vec2 v = (vUv - 0.5) * vec2(1.0, 0.92);
  c *= mix(1.0, 0.7, smoothstep(0.38, 0.78, length(v)));                  // vignettatura leggera
  float m = max(c.r, max(c.g, c.b));
  uint h = uint(gl_FragCoord.x) * 1664525u + uint(gl_FragCoord.y) * 1013904223u;
  h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16;
  c = max(c + (float(h & 1023u) / 1023.0 - 0.5) / 255.0 * smoothstep(0.0, 0.03, m), 0.0);   // un filo di grana: niente gradini nelle sfumature
  o = vec4(c, min(1.0, max(c.r, max(c.g, c.b))));
}`;

function program(gl, vs, fs, first) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
  const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, a); gl.attachShader(p, b);
  if (first) gl.bindAttribLocation(p, 0, first);
  gl.linkProgram(p);
  gl.deleteShader(a); gl.deleteShader(b);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}
// un VAO con un buffer per attributo: { nome: [dimensione, Float32Array] }
function geometry(gl, prog, attrs) {
  const vao = gl.createVertexArray(), bufs = {};
  gl.bindVertexArray(vao);
  for (const [name, [size, data]] of Object.entries(attrs)) {
    const loc = gl.getAttribLocation(prog.p, name);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    bufs[name] = b;
    if (loc < 0) continue;
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);
  return { vao, bufs };
}
function dropGeo(gl, g) { if (!g) return; for (const b of Object.values(g.bufs)) gl.deleteBuffer(b); gl.deleteVertexArray(g.vao); }
// un insieme di nastri: gli stessi buffer servono la striscia (una copia per nastro) e le teste delle scariche (un punto per nastro)
function ribbonSet(gl, P, seg, o) {
  if (!o.n) return null;
  const T = new Float32Array((seg + 1) * 4);
  for (let i = 0; i <= seg; i++) T.set([i / seg, -1, i / seg, 1], i * 4);
  const mk = (data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; };
  const b = { T: mk(T), A: mk(new Float32Array(o.A)), C: mk(new Float32Array(o.C)), B: mk(new Float32Array(o.B)), Ca: mk(new Float32Array(o.Ca)), Cb: mk(new Float32Array(o.Cb)),
    P: mk(new Float32Array(o.P)), Q: mk(new Float32Array(o.Q)), W: mk(new Float32Array(o.n), gl.DYNAMIC_DRAW) };
  const vao = (prog, list) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [name, size, bf, div] of list) {
      const loc = gl.getAttribLocation(prog.p, name); if (loc < 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      if (div) gl.vertexAttribDivisor(loc, div);
    }
    gl.bindVertexArray(null); return v;
  };
  const strip = vao(P.rib, [['aT', 2, b.T, 0], ['aA', 3, b.A, 1], ['aC', 3, b.C, 1], ['aB', 3, b.B, 1], ['aCa', 4, b.Ca, 1], ['aCb', 4, b.Cb, 1], ['aP', 4, b.P, 1], ['aQ', 4, b.Q, 1], ['aWv', 1, b.W, 1]]);
  const head = vao(P.head, [['aA', 3, b.A, 0], ['aC', 3, b.C, 0], ['aB', 3, b.B, 0], ['aCa', 4, b.Ca, 0], ['aP', 4, b.P, 0], ['aQ', 4, b.Q, 0], ['aWv', 1, b.W, 0]]);
  return {
    n: o.n, verts: (seg + 1) * 2, strip, head,
    wave(arr) { gl.bindBuffer(gl.ARRAY_BUFFER, b.W); gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr); },
    drop() { for (const x of Object.values(b)) gl.deleteBuffer(x); gl.deleteVertexArray(strip); gl.deleteVertexArray(head); },
  };
}
// una texture su cui disegnare
function target(gl, w, h, fmt) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
  return { tex, fb, w, h, ok };
}
function dropTarget(gl, t) { if (!t) return; gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); }

// ---------------------------------------------------------------- la scena
export function mount(host, opts = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'cb3-cv'; cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Il second brain in 3D: ogni punto luminoso è una nota. Frecce per girare, più e meno per lo zoom, 0 per tornare all\'inizio.');
  const gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2');
  const labs = document.createElement('div'); labs.className = 'cb3-labs';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const Q = small ? TIER.lo : TIER.hi;
  const maxPt = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1];
  let P, brain, tissue, gDots, gCells, sShort, sLong, vaoNone;
  try {
    P = {
      dots: program(gl, VS_DOTS, FS_DOTS, 'aPos'), rib: program(gl, VS_RIB, FS_RIB, 'aT'), head: program(gl, VS_HEAD, FS_HEAD, 'aA'), node: program(gl, VS_NODE, FS_NODE, 'aPos'),
      down: program(gl, VS_QUAD, FS_DOWN), up: program(gl, VS_QUAD, FS_UP), post: program(gl, VS_QUAD, FS_POST),
    };
    brain = buildBrain(Q.dots, Q.far);
    tissue = buildTissue(Q);
    gDots = geometry(gl, P.dots, { aPos: [3, brain.pos], aSeed: [1, brain.seed], aType: [1, brain.type], aNor: [3, brain.nor], aLum: [1, brain.lum] });
    gCells = geometry(gl, P.dots, { aPos: [3, tissue.pos], aSeed: [1, tissue.seed], aType: [1, tissue.type], aNor: [3, tissue.nor], aLum: [1, tissue.lum], aF: [3, tissue.F] });
    sShort = ribbonSet(gl, P, 8, tissue.short); sLong = ribbonSet(gl, P, 24, tissue.long);
    vaoNone = gl.createVertexArray();
    brain = { count: brain.count }; tissue = { cells: tissue.cells, zone: tissue.zone, count: tissue.count };   // i numeri ora stanno sulla scheda grafica
  } catch (e) {
    const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
    throw e;
  }
  const locF = gl.getAttribLocation(P.dots.p, 'aF');
  host.append(cv, labs);
  let gNode = null, sNote = null, nNode = 0, ribMeta = [];

  // bagliore: scena in una texture (a 16 bit per canale se il dispositivo lo permette), poi sfocatura a gradini
  let hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  let bloomOn = true, fx = null, cap = 2;
  function dropFx() { if (!fx) return; dropTarget(gl, fx.scene); fx.mips.forEach((m) => dropTarget(gl, m)); fx = null; }
  function buildFx() {
    dropFx();
    let scene = target(gl, cv.width, cv.height, hdr ? gl.RGBA16F : gl.RGBA8);
    if (!scene.ok && hdr) { dropTarget(gl, scene); hdr = false; scene = target(gl, cv.width, cv.height, gl.RGBA8); }
    if (!scene.ok) { dropTarget(gl, scene); bloomOn = false; return; }
    const mips = []; let w = cv.width, h = cv.height;
    for (let i = 0; i < Q.levels; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); mips.push(target(gl, w, h, hdr ? gl.RGBA16F : gl.RGBA8)); }
    fx = { scene, mips };
  }

  // dati
  let nodes = [], edges = [], idx = new Map(), pts = [], fxVis = null, fxHits = null, sel = -1, hov = -1, extHov = -1, nb = new Set();
  const placed = new Map();   // id -> posizione: una nota non si sposta quando ne arriva una nuova
  let tData = -1e6, firstData = true;
  let wave = { src: -1, t0: -1e6 };

  // il tempo parte da qui: numeri piccoli, cosi' le animazioni restano fluide anche col pannello aperto da giorni
  const base = performance.now() / 1000;
  const clock = () => performance.now() / 1000 - base;

  // camera
  const cam = { t: HOME.t.slice(), yaw: HOME.yaw, pitch: HOME.pitch, dist: HOME.dist };
  let tween = null, vyaw = 0, lastTouch = -10, auto = !reduce, VP = new Float32Array(16), eye = [0, 0, 1], W = 1, H = 1, dpr = 1, scale = 1, now = 0, last = 0, raf = 0, lost = false;
  let onScreen = true, t0 = -1, focus = 0, drawn = false, slow = 0, light = [0, 1, 0], dead = false;
  // se il dispositivo non regge i 60 fotogrammi: prima via il bagliore, poi meno pixel. Nelle prove automatiche resta com'e'.
  let govern = !navigator.webdriver;

  // ---------------------------------------------------------- etichette
  const mk = (cls) => { const d = document.createElement('div'); d.className = cls; d.hidden = true; labs.append(d); return d; };
  const labHov = mk('cb3-lab'), labSel = mk('cb3-lab sel');
  const zones = ZONES.map(([t, p, n]) => { const d = mk('cb3-zone'); d.textContent = t; d.hidden = false; const l = Math.hypot(n[0], n[1], n[2]); return { d, p, n: n.map((v) => v / l), o: -1 }; });
  function setLab(d, i) {
    if (i < 0 || !nodes[i]) { d.hidden = true; d._i = -1; return; }
    if (d._i !== i) {
      d._i = i; d.replaceChildren();
      const dot = document.createElement('i'); dot.style.background = nodes[i]._hex;
      const b = document.createElement('b'); const t = String(nodes[i].title || ''); b.textContent = t.length > 60 ? t.slice(0, 58) + '…' : t;
      d.append(dot, b);
    }
    d.hidden = false;
  }

  // ---------------------------------------------------------- proiezione e scelta col puntatore
  function project(p) {
    const m = VP, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return { x: (x / w * 0.5 + 0.5) * W, y: (1 - (y / w * 0.5 + 0.5)) * H, w };
  }
  function pickAt(cx, cy, touch) {
    const rc = cv.getBoundingClientRect(), x = cx - rc.left, y = cy - rc.top;
    let best = -1, bd = Infinity;
    for (let i = 0; i < nNode; i++) {
      const v = fxVis ? fxVis.get(nodes[i].id) ?? 1 : 1;
      if (v < 0.2) continue;
      const q = project(pts[i]); if (q.w <= 0) continue;
      const rad = Math.max(touch ? 22 : 12, nodes[i]._size * scale / q.w / dpr * 0.9), d = Math.hypot(q.x - x, q.y - y);
      if (d < rad && d - rad * 0.3 * (q.w < cam.dist ? 1 : 0) < bd) { bd = d; best = i; }
    }
    return best;
  }

  // ---------------------------------------------------------- buffer dei dati
  const visOf = (i) => (fxVis ? fxVis.get(nodes[i].id) ?? 1 : 1);
  function buildNodes() {
    dropGeo(gl, gNode); gNode = null;
    nNode = nodes.length; if (!nNode) return;
    const pos = new Float32Array(nNode * 3), col = new Float32Array(nNode * 3), size = new Float32Array(nNode), born = new Float32Array(nNode), cur = new Float32Array(nNode);
    for (let i = 0; i < nNode; i++) {
      const n = nodes[i];
      pos.set(pts[i], i * 3); col.set(n._rgb, i * 3); size[i] = n._size; born[i] = n._born; cur[i] = n.current === false ? 0 : 1;
    }
    gNode = geometry(gl, P.node, { aPos: [3, pos], aCol: [3, col], aSize: [1, size], aBorn: [1, born], aCur: [1, cur], aFx: [3, fxArray()], aWv: [1, new Float32Array(nNode)] });
  }
  function fxArray() {
    const a = new Float32Array(nNode * 3);
    for (let i = 0; i < nNode; i++) {
      const id = nodes[i].id;
      a[i * 3] = fxVis ? (fxVis.get(id) ?? 1) : 1;
      a[i * 3 + 1] = nb.has(i) ? 1 : 0;
      a[i * 3 + 2] = fxHits && fxHits.has(id) ? 1 : 0;
    }
    return a;
  }
  function pushFx() { if (!gNode) return; gl.bindBuffer(gl.ARRAY_BUFFER, gNode.bufs.aFx); gl.bufferData(gl.ARRAY_BUFFER, fxArray(), gl.DYNAMIC_DRAW); }
  // i dendriti di una nota: verso i neuroni piccoli che ha intorno, cosi' sta dentro il tessuto e non appoggiata sopra
  function dendrites(n, p) {
    const r = rng(hash('d' + n.id)), list = tissue.zone[sideOf(n.department)], best = [];
    for (const c of list) {
      const d = dist3(tissue.cells[c], p);
      if (d < 0.035 || d > 0.3) continue;
      if (best.length < Q.dend) { best.push([d, c]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[Q.dend - 1][0]) { best[Q.dend - 1] = [d, c]; best.sort((a, b) => a[0] - b[0]); }
    }
    return best.map(([d, c]) => {
      const b = tissue.cells[c], j = unit(r), k = d * 0.26;
      return { c, k: [(p[0] + b[0]) / 2 + j[0] * k, (p[1] + b[1]) / 2 + j[1] * k, (p[2] + b[2]) / 2 + j[2] * k], ph: r(), per: 4.5 + 5 * r(), tr: (r() < 0.68 ? -1 : 1) * (d + 0.05) / 0.4 };
    });
  }
  function buildEdges() {
    if (sNote) { sNote.drop(); sNote = null; }
    ribMeta = [];
    if (!nNode) return;
    const o = ribs(), any = sel >= 0;
    for (let i = 0; i < nNode; i++) {
      const n = nodes[i], vi = visOf(i), c = n._rgb, lit = !any || i === sel || nb.has(i), old = n.current === false;
      const a = (vi < 0.2 ? 0.07 : vi) * (lit ? 0.6 : 0.2) * (old ? 0.5 : 1);
      for (const d of n._dend) {
        o.add(pts[i], d.k, tissue.cells[d.c], [c[0], c[1], c[2], a], [0.5, 0.64, 1, a * 0.2], [d.ph, d.per, 0, d.tr], [2.1 * n._w, 0.7, 0, vi < 0.5 || old ? 0 : lit ? 0.8 : 0.25]);
        ribMeta.push(i, -1);
      }
    }
    for (const e of edges) {
      if (!idx.has(e.from) || !idx.has(e.to)) continue;
      const i = idx.get(e.from), j = idx.get(e.to), a = pts[i], b = pts[j];
      const c = [(a[0] + b[0]) * 0.27, (a[1] + b[1]) * 0.27 - 0.03, (a[2] + b[2]) * 0.27];   // la curva passa dentro: fibre, non fili tesi
      const hl = any && (i === sel || j === sel), old = nodes[i].current === false || nodes[j].current === false;
      const vi = Math.min(visOf(i), visOf(j));
      const alpha = Math.min(1, (EDGE_A[e.type] || 0.2) * (vi < 0.2 ? 0.12 : vi) * (any ? (hl ? 1.7 : 0.38) : 1) * (old ? 0.6 : 1)) * 0.8;
      const dash = e.type === 'supersedes' ? 1 : 0, ca = dash ? [0.95, 0.95, 1] : nodes[i]._rgb, cb = dash ? [0.95, 0.95, 1] : nodes[j]._rgb;
      const h = hash(e.from + e.to), tr = (dist3(a, b) + 0.2) / 0.42, w = hl ? 2.2 : old ? 1.3 : 1.8;
      o.add(a, c, b, [ca[0], ca[1], ca[2], alpha], [cb[0], cb[1], cb[2], alpha],
        [(h % 1000) / 1000, tr + (hl ? 0.7 : 1.2 + ((h >> 10) % 1000) / 1000 * 3.2), 0, hl && j === sel ? -tr : tr],   // dalla nota aperta gli impulsi vanno verso fuori
        [w, w, dash, vi < 0.5 ? 0 : hl ? 1.6 : any ? 0.3 : 1]);
      ribMeta.push(i, j);
    }
    sNote = ribbonSet(gl, P, 24, o);
    pushWave();
  }
  // l'onda: 1 = la nota da cui parte, 2 = le note collegate (si accendono quando l'impulso arriva); sui nastri il segno e' il verso
  function pushWave() {
    if (!gNode) return;
    const wn = new Float32Array(nNode), src = wave.src, near = new Set();
    if (src >= 0 && src < nNode) {
      wn[src] = 1;
      for (let k = 0; k < ribMeta.length; k += 2) { const i = ribMeta[k], j = ribMeta[k + 1]; if (j < 0) continue; if (i === src && visOf(j) >= 0.2) near.add(j); else if (j === src && visOf(i) >= 0.2) near.add(i); }
      for (const j of near) wn[j] = 2;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gNode.bufs.aWv); gl.bufferData(gl.ARRAY_BUFFER, wn, gl.DYNAMIC_DRAW);
    if (!sNote) return;
    const wr = new Float32Array(sNote.n);
    for (let k = 0, m = 0; k < ribMeta.length; k += 2, m++) {
      const i = ribMeta[k], j = ribMeta[k + 1];
      wr[m] = src < 0 ? 0 : j < 0 ? (i === src ? 1 : near.has(i) ? 2 : 0) : i === src && near.has(j) ? 1 : j === src && near.has(i) ? -1 : 0;
    }
    sNote.wave(wr);
  }
  function fire(i) {
    if (i < 0 || i >= nNode || reduce) return;
    const t = clock();
    if (wave.src === i && t - wave.t0 < 0.7) return;
    wave = { src: i, t0: t };
    pushWave();
  }

  // ---------------------------------------------------------- camera
  function flyTo(to, dur) {
    tween = { t0: now, dur: dur || 0.8, from: { t: cam.t.slice(), yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }, to };
  }
  function wrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  function focusIdx(i) {
    if (i < 0) return;
    const p = pts[i], yaw = Math.atan2(p[0], p[2] + 0.0001);
    flyTo({ t: [p[0] * 0.55 + HOME.t[0] * 0.45, p[1] * 0.55 + HOME.t[1] * 0.45, p[2] * 0.55 + HOME.t[2] * 0.45], yaw: cam.yaw + wrap(yaw - cam.yaw), pitch: clamp(Math.asin(clamp(p[1] / (Math.hypot(p[0], p[1], p[2]) || 1), -1, 1)) * 0.8 + 0.12, -0.6, 0.9), dist: 2.45 });
  }
  function camUpdate(dt) {
    if (tween) {
      const k = clamp((now - tween.t0) / tween.dur, 0, 1), e = ease(k), f = tween.from, t = tween.to;
      for (let i = 0; i < 3; i++) cam.t[i] = f.t[i] + (t.t[i] - f.t[i]) * e;
      cam.yaw = f.yaw + (t.yaw - f.yaw) * e; cam.pitch = f.pitch + (t.pitch - f.pitch) * e; cam.dist = f.dist + (t.dist - f.dist) * e;
      if (k >= 1) tween = null;
    } else if (!ptrs.size) {
      if (Math.abs(vyaw) > 1e-4) { cam.yaw += vyaw; vyaw *= 0.92; }
      else if (auto && now - lastTouch > 5 && sel < 0) cam.yaw += dt * 0.07;
    }
    focus += ((sel >= 0 ? 1 : 0) - focus) * Math.min(1, dt * 5);
  }
  function matrices() {
    const cp = Math.cos(cam.pitch), e = [cam.t[0] + cam.dist * cp * Math.sin(cam.yaw), cam.t[1] + cam.dist * Math.sin(cam.pitch), cam.t[2] + cam.dist * cp * Math.cos(cam.yaw)];
    VP = mul(perspective(FOV, W / H, 0.05, 30), lookAt(e, cam.t)); eye = e;
    // la luce segue chi guarda (in alto a sinistra, un po' di fronte): il rilievo si legge da ogni lato
    const z = norm3([e[0] - cam.t[0], e[1] - cam.t[1], e[2] - cam.t[2]]), x = norm3([z[2], 0, -z[0]]), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    light = norm3([z[0] * 0.4 + y[0] * 0.8 - x[0] * 0.5, z[1] * 0.4 + y[1] * 0.8 - x[1] * 0.5, z[2] * 0.4 + y[2] * 0.8 - x[2] * 0.5]);
  }
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), r = Math.min(cap, window.devicePixelRatio || 1);
    if (w === W && h === H && r === dpr && cv.width) return;
    W = w; H = h; dpr = r;
    cv.width = Math.round(w * r); cv.height = Math.round(h * r);
    scale = cv.height / (2 * Math.tan(FOV / 2));
  }

  // ---------------------------------------------------------- disegno
  const F1 = ['uTime', 'uClock', 'uScale', 'uDist', 'uMaxPt', 'uIntro', 'uPx', 'uGain', 'uGlow', 'uWaveT', 'uFocus', 'uDot'];
  function draw() {
    if (bloomOn && (!fx || fx.scene.w !== cv.width || fx.scene.h !== cv.height)) buildFx();
    const glow = bloomOn && fx;
    const el = now - t0, intro = reduce ? 1 : clamp(el / 1.15, 0, 1);
    const val = { uTime: now, uClock: now * (reduce ? 0.4 : 1), uScale: scale, uDist: cam.dist, uMaxPt: maxPt, uIntro: intro, uPx: dpr * clamp(H / 760, 0.62, 1.12), uDot: Q.dot, uGain: glow ? 1 : 0.9, uGlow: glow ? 0 : 1, uWaveT: wave.t0, uFocus: focus };
    const use = (pr) => {
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u.uVP, false, VP);
      for (const k of F1) if (pr.u[k]) gl.uniform1f(pr.u[k], val[k]);
      if (pr.u.uEye) gl.uniform3fv(pr.u.uEye, eye);
      if (pr.u.uLight) gl.uniform3fv(pr.u.uLight, light);
      if (pr.u.uRes) gl.uniform2f(pr.u.uRes, cv.width, cv.height);
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, glow ? fx.scene.fb : null);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    // corteccia e neuroni del tessuto
    use(P.dots);
    if (locF >= 0) gl.vertexAttrib3f(locF, 0, 0, 0);
    gl.bindVertexArray(gDots.vao); gl.drawArrays(gl.POINTS, 0, brain.count);
    gl.bindVertexArray(gCells.vao); gl.drawArrays(gl.POINTS, 0, tissue.count);
    // filamenti e sinapsi, poi le teste delle scariche
    const fTis = (reduce ? 1 : sm(0.5, 1.4, el)) * (1 - 0.35 * focus), fNote = clamp((now - tData - 0.4) / 1.0, 0, 1);
    const sets = [[sShort, fTis], [sLong, fTis], [sNote, fNote]];
    use(P.rib);
    for (const [s, f] of sets) { if (!s || f <= 0) continue; gl.uniform1f(P.rib.u.uFade, f); gl.bindVertexArray(s.strip); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, s.verts, s.n); }
    use(P.head);
    for (const [s, f] of sets) { if (!s || f <= 0) continue; gl.uniform1f(P.head.u.uFade, f); gl.bindVertexArray(s.head); gl.drawArrays(gl.POINTS, 0, s.n); }
    // le note
    if (gNode) {
      use(P.node);
      gl.uniform1f(P.node.u.uSel, sel); gl.uniform1f(P.node.u.uHov, hov >= 0 ? hov : extHov); gl.uniform1f(P.node.u.uAnySel, sel >= 0 ? 1 : 0);
      gl.bindVertexArray(gNode.vao); gl.drawArrays(gl.POINTS, 0, nNode);
    }
    if (glow) post();
    gl.bindVertexArray(null);
  }
  function post() {
    const pass = (pr, dst, w, h, tex) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); gl.bindTexture(gl.TEXTURE_2D, tex); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    gl.bindVertexArray(vaoNone); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.BLEND);
    gl.useProgram(P.down.p); gl.uniform1i(P.down.u.uTex, 0);
    let src = fx.scene;
    fx.mips.forEach((m, i) => { gl.uniform2f(P.down.u.uTexel, 1 / src.w, 1 / src.h); gl.uniform1f(P.down.u.uThr, i ? 0 : (hdr ? 0.5 : 0.42)); pass(P.down, m.fb, m.w, m.h, src.tex); src = m; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(P.up.p); gl.uniform1i(P.up.u.uTex, 0);
    for (let i = fx.mips.length - 1; i > 0; i--) { const s = fx.mips[i], d = fx.mips[i - 1]; gl.uniform2f(P.up.u.uTexel, 0.5 / s.w, 0.5 / s.h); pass(P.up, d.fb, d.w, d.h, s.tex); }
    gl.disable(gl.BLEND);
    gl.useProgram(P.post.p);
    gl.uniform1i(P.post.u.uScene, 0); gl.uniform1i(P.post.u.uBloom, 1); gl.uniform1f(P.post.u.uBloomK, Q.bloom); gl.uniform1f(P.post.u.uHdr, hdr ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fx.mips[0].tex); gl.activeTexture(gl.TEXTURE0);
    pass(P.post, null, cv.width, cv.height, fx.scene.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
  }
  function placeLabels() {
    const put = (d, p, dy) => {
      const q = project(p);
      if (q.w <= 0 || q.x < -40 || q.y < -20 || q.x > W + 40 || q.y > H + 20) { d.style.visibility = 'hidden'; return; }
      d.style.visibility = ''; d.style.transform = 'translate(' + Math.round(q.x) + 'px,' + Math.round(q.y - dy) + 'px) translate(-50%,-100%)';
    };
    const hi = hov >= 0 ? hov : extHov;
    setLab(labHov, hi !== sel ? hi : -1); setLab(labSel, sel);
    if (!labHov.hidden) put(labHov, pts[labHov._i], 14);
    if (!labSel.hidden) put(labSel, pts[sel], 16);
    const vx = eye[0] - cam.t[0], vy = eye[1] - cam.t[1], vz = eye[2] - cam.t[2], vl = Math.hypot(vx, vy, vz) || 1;
    const born = reduce ? 1 : sm(0.9, 1.6, now - t0);   // le scritte arrivano quando il cervello si e' composto
    for (const z of zones) {
      const f = (z.n[0] * vx + z.n[1] * vy + z.n[2] * vz) / vl;
      let o = clamp((f + 0.12) / 0.4, 0, 1); o = o * o * (3 - 2 * o) * (sel >= 0 ? 0.45 : 1) * born;
      if (o < 0.02) { if (z.o !== 0) { z.d.style.visibility = 'hidden'; z.o = 0; } continue; }
      const q = project(z.p);
      if (q.w > 0) o *= clamp((q.y - 58) / 24, 0, 1) * clamp((H - 64 - q.y) / 24, 0, 1);   // non sotto la ricerca né sopra la legenda
      if (o < 0.02) { if (z.o !== 0) { z.d.style.visibility = 'hidden'; z.o = 0; } continue; }
      put(z.d, z.p, 0);
      if (Math.abs(o - z.o) > 0.01) { z.d.style.opacity = o.toFixed(2); z.o = o; }
    }
  }
  function watch(raw) {
    if (raw > 0.25) return;
    slow = raw > 0.036 ? slow + 1 : Math.max(0, slow - 3);
    if (slow < 45 || now - t0 < 3) return;
    slow = 0;
    if (bloomOn) { bloomOn = false; dropFx(); } else if (cap > 1.25) cap = 1.25; else govern = false;
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const tn = ts / 1000 - base, raw = tn - (last || tn);
    now = tn; last = tn;
    if (lost || !onScreen || document.hidden) { drawn = false; return; }
    if (t0 < 0) t0 = now;   // primo fotogramma: il cervello comincia a comporsi
    if (drawn && govern) watch(raw);
    resize(); camUpdate(Math.min(0.05, raw)); matrices(); draw(); placeLabels();
    drawn = true;
  }

  // ---------------------------------------------------------- puntatore, rotella, tastiera
  const ptrs = new Map(); let moved = 0, pinch0 = 0, dist0 = 0, downAt = 0;
  const touchy = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
  function onDown(e) {
    if (e.button > 0 && e.pointerType === 'mouse') return;
    try { cv.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0; downAt = now; lastTouch = now; vyaw = 0; tween = null;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y) || 1; dist0 = cam.dist; }
  }
  function onMove(e) {
    const p = ptrs.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      const i = pickAt(e.clientX, e.clientY, false);
      if (i !== hov) { hov = i; cv.style.cursor = i >= 0 ? 'pointer' : ''; if (opts.onHover) opts.onHover(i >= 0 ? nodes[i].id : null); fire(i); }
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); lastTouch = now;
    if (ptrs.size === 1) { cam.yaw -= dx * 0.0065; cam.pitch = clamp(cam.pitch + dy * 0.005, -1.25, 1.25); vyaw = -dx * 0.0065; }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1; cam.dist = clamp(dist0 * pinch0 / d, DMIN, DMAX); vyaw = 0; }
    if (hov >= 0) { hov = -1; if (opts.onHover) opts.onHover(null); }
  }
  function onUp(e) {
    if (!ptrs.has(e.pointerId)) return;
    const single = ptrs.size === 1;
    ptrs.delete(e.pointerId);
    if (e.type === 'pointerup' && single && moved < 7 && now - downAt < 0.6) {
      vyaw = 0;
      const i = pickAt(e.clientX, e.clientY, touchy(e));
      if (opts.onPick) opts.onPick(i >= 0 ? nodes[i].id : null);
    }
    if (ptrs.size < 2) pinch0 = 0;
  }
  function onLeave() { if (hov >= 0) { hov = -1; cv.style.cursor = ''; if (opts.onHover) opts.onHover(null); } }
  function onWheel(e) {
    e.preventDefault(); lastTouch = now; tween = null;
    cam.dist = clamp(cam.dist * Math.exp((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0012), DMIN, DMAX);
  }
  function onDbl(e) { const i = pickAt(e.clientX, e.clientY, false); if (i >= 0) focusIdx(i); else api.reset(); }
  function onKey(e) {
    const k = e.key; let hit = true;
    if (k === 'ArrowLeft' || k === 'a') cam.yaw += 0.15; else if (k === 'ArrowRight' || k === 'd') cam.yaw -= 0.15;
    else if (k === 'ArrowUp' || k === 'w') cam.pitch = clamp(cam.pitch + 0.1, -1.25, 1.25); else if (k === 'ArrowDown' || k === 's') cam.pitch = clamp(cam.pitch - 0.1, -1.25, 1.25);
    else if (k === '+' || k === '=') cam.dist = clamp(cam.dist * 0.88, DMIN, DMAX); else if (k === '-' || k === '_') cam.dist = clamp(cam.dist / 0.88, DMIN, DMAX);
    else if (k === '0' || k === 'Home') api.reset();
    else hit = false;
    if (hit) { e.preventDefault(); lastTouch = now; tween = null; }
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', onLeave);
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('dblclick', onDbl);
  cv.addEventListener('keydown', onKey);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (!dead && opts.onError) opts.onError('lost'); });
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { onScreen = es.some((x) => x.isIntersecting); }) : null;
  if (io) io.observe(host);
  raf = requestAnimationFrame(frame);

  // ---------------------------------------------------------- per chi usa la scena
  const linked = (id) => { const s = new Set(); for (const e of edges) { if (e.from === id && idx.has(e.to)) s.add(idx.get(e.to)); if (e.to === id && idx.has(e.from)) s.add(idx.get(e.from)); } return s; };
  const api = {
    // nodes: [{ id, kind, department, title, created_at, valid_from, confidence, current }], edges: [{ from, to, type }]; colors: { kind: '#rrggbb' }
    setData(ns, es, colors) {
      const tn = clock();
      const prevSel = sel >= 0 && nodes[sel] ? nodes[sel].id : null;
      const old = new Map(nodes.map((n) => [n.id, n]));
      nodes = (ns || []).map((n) => {
        const o = old.get(n.id), t = Date.parse(n.valid_from || n.created_at) || 0;
        const age = Math.max(0, (Date.now() - t) / 864e5), rec = Math.exp(-age / 45);
        const conf = n.confidence === 'verified' ? 1.15 : n.confidence === 'inferred' ? 0.85 : 1;
        const hex = (colors && colors[n.kind]) || '#8fa3ff', size = (0.055 + 0.04 * rec) * conf * (n.current === false ? 0.62 : 1);
        return Object.assign({}, n, { _t: t, _hex: hex, _rgb: hexRgb(hex), _size: size, _w: clamp(size / 0.075, 0.7, 1.3), _born: o ? o._born : undefined });
      });
      edges = (es || []).slice();
      idx = new Map(nodes.map((n, i) => [n.id, i]));
      const fixed = nodes.map((n) => placed.has(n.id));
      pts = nodes.map((n) => (placed.get(n.id) || placeNode(n)).slice());
      relax(pts, nodes.map((n) => sideOf(n.department)), fixed);
      placed.clear(); nodes.forEach((n, i) => { placed.set(n.id, pts[i]); n._dend = dendrites(n, pts[i]); });
      if (firstData && nodes.length) {
        // la prima volta i neuroni si accendono uno dopo l'altro, in ordine di data, appena il cervello si e' composto
        tData = reduce ? tn - 20 : Math.max(tn, (t0 < 0 ? tn : t0) + 0.75);
        const order = nodes.map((n, i) => i).sort((a, b) => nodes[a]._t - nodes[b]._t);
        order.forEach((i, k) => { nodes[i]._born = tData + (reduce ? 0 : 0.9 * k / nodes.length); });
        firstData = false;
      }
      for (const n of nodes) if (n._born === undefined) n._born = tn;
      sel = prevSel && idx.has(prevSel) ? idx.get(prevSel) : -1; hov = -1; extHov = -1;
      nb = sel >= 0 ? linked(nodes[sel].id) : new Set();
      wave = { src: -1, t0: -1e6 };
      buildNodes(); buildEdges();
    },
    // vis: Map id -> 0..1 (1 normale, 0.3 attenuata, sotto 0.2 quasi spenta); hits: Set di id che brillano (risultati della ricerca)
    setFx(vis, hits) { fxVis = vis || null; fxHits = hits && hits.size ? hits : null; pushFx(); buildEdges(); },
    select(id, fly) {
      const was = sel;
      sel = id != null && idx.has(id) ? idx.get(id) : -1;
      nb = sel >= 0 ? linked(id) : new Set();
      pushFx(); buildEdges();
      if (sel >= 0 && sel !== was) fire(sel);
      if (sel >= 0 && fly) focusIdx(sel);
    },
    hover(id) { const h = id != null && idx.has(id) ? idx.get(id) : -1; if (h !== extHov) { extHov = h; fire(h); } },
    focus(id) { if (idx.has(id)) focusIdx(idx.get(id)); },
    reset() { flyTo({ t: HOME.t.slice(), yaw: cam.yaw + wrap(HOME.yaw - cam.yaw), pitch: HOME.pitch, dist: HOME.dist }, 0.9); },
    setAuto(on) { auto = !!on && !reduce; return auto; },
    get auto() { return auto; },
    destroy() {
      dead = true;   // il contesto lo chiudiamo noi: non e' un guasto da segnalare
      cancelAnimationFrame(raf); if (io) io.disconnect();
      dropGeo(gl, gDots); dropGeo(gl, gCells); dropGeo(gl, gNode);
      for (const s of [sShort, sLong, sNote]) if (s) s.drop();
      dropFx(); gl.deleteVertexArray(vaoNone);
      for (const p of Object.values(P)) gl.deleteProgram(p.p);
      const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      cv.remove(); labs.remove();
    },
  };
  return api;
}
