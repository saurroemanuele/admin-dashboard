// Vista 3D del second brain (sezione "Second brain" del pannello). Un cervello fatto di particelle: due emisferi con le
// circonvoluzioni, la fessura in mezzo, la scissura di Silvio e il solco centrale, il cervelletto e il tronco. Le note sono
// neuroni che si accendono, i collegamenti sono sinapsi con impulsi di luce che viaggiano. WebGL2 puro con shader nostri,
// niente librerie. Emisfero sinistro = Yunoly, destro = NoonFrame, cervelletto = Personale; la zona dipende dal tipo di nota
// (davanti idee e decisioni, in alto procedure e preferenze, ai lati fatti e lezioni, dietro domande aperte).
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
  return (Math.sin(x * 13.1 + 1.9 * Math.sin(y * 8.3 + z * 3.9)) + Math.sin(y * 13.7 + 1.8 * Math.sin(z * 7.9 - x * 5.1)) + Math.sin(z * 12.3 + 2.0 * Math.sin(x * 7.3 + y * 8.1))) / 3;
}
const CB = [0, -0.36, -0.64], CBR = [0.5, 0.2, 0.3];
function buildBrain(count) {
  const r = rng(20261213);
  const P = [], S = [], T = [], NR = [], L = [];
  const push = (p, t, n, lum) => { P.push(p[0], p[1], p[2]); S.push(r()); T.push(t); const q = norm3(n); NR.push(q[0], q[1], q[2]); L.push(lum); };
  const nCortex = Math.round(count * 0.78), nCb = Math.round(count * 0.13), nStem = Math.round(count * 0.03), nDust = count - nCortex - nCb - nStem;
  let n = 0, guard = 0;
  while (n < nCortex && guard++ < nCortex * 20) {
    const s = r() < 0.5 ? -1 : 1, d = unit(r), lat = d[0] * s;
    if (lat < 0 && r() > 0.3) continue;                // la faccia interna si vede poco: meno punti, la fessura resta scura
    const p = hemiPoint(s, d);
    const af = Math.abs(fold(p[0], p[1], p[2]));
    if (af < 0.15 || (af < 0.24 && r() < 0.6)) continue;   // solchi: linee scure tra le circonvoluzioni
    if (lat > 0.3 && p[2] > -0.4 && p[2] < 0.58 && Math.abs(p[1] - (-0.13 + 0.28 * (0.55 - p[2]))) < 0.04) continue;   // scissura di Silvio
    if (p[1] > 0.06 && Math.abs(p[2] - (-0.05 + 0.35 * (0.62 - p[1]))) < 0.026) continue;   // solco centrale
    const c = center(s), k = 1 + 0.04 * sm(0.15, 0.7, af) - r() * 0.015;
    push([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k], 0, [(p[0] - c[0]) / 0.25, (p[1] - c[1]) / 0.36, (p[2] - c[2]) / 0.6], sm(0.15, 0.65, af));
    n++;
  }
  for (n = 0, guard = 0; n < nCb && guard++ < nCb * 20;) {   // cervelletto, con le lamelle orizzontali
    const d = unit(r);
    if (d[2] > 0.55 && r() > 0.2) continue;
    const x = CBR[0] * d[0], y = CBR[1] * d[1], z = CBR[2] * d[2];
    if (Math.abs(x) < 0.05 && r() < 0.75) continue;
    const fl = Math.sin((y + CB[1]) * 70 + Math.sin(x * 7) * 1.5);
    if (fl < -0.2) continue;
    push([CB[0] + x, CB[1] + y, CB[2] + z], 1, [x / 0.25, y / 0.1, z / 0.15], sm(-0.2, 0.8, fl)); n++;
  }
  for (n = 0; n < nStem; n++) {                         // tronco
    const t = r(), a = r() * TAU, rad = 0.1 - 0.03 * t;
    push([Math.cos(a) * rad, -0.3 - t * 0.62, -0.28 - t * 0.12 + Math.sin(a) * rad * 0.8], 2, [Math.cos(a), 0, Math.sin(a)], 0.6);
  }
  for (n = 0; n < nDust; n++) {                         // polvere dentro: da' volume
    const s = r() < 0.5 ? -1 : 1, p = hemiPoint(s, unit(r)), c = center(s), k = 0.25 + 0.6 * Math.cbrt(r());
    push([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k], 3, [0, 0, 1], 0.5);
  }
  return { pos: new Float32Array(P), seed: new Float32Array(S), type: new Float32Array(T), nor: new Float32Array(NR), lum: new Float32Array(L), count: S.length };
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
const VS_DOTS = `#version 300 es
in vec3 aPos; in float aSeed; in float aType; in vec3 aNor; in float aLum;
uniform mat4 uVP; uniform float uTime, uScale, uDist, uMaxPt; uniform vec3 uEye;
out vec4 vC;
void main() {
  vec4 c = uVP * vec4(aPos, 1.0);
  gl_Position = c;
  float tw = 0.75 + 0.25 * sin(uTime * (0.6 + aSeed * 1.4) + aSeed * 60.0);
  float fade = mix(0.3, 1.0, smoothstep(uDist + 0.9, uDist - 0.7, c.w));
  float rim = 1.0 - abs(dot(normalize(aNor), normalize(uEye - aPos)));   // bordi piu' luminosi: si legge la forma
  float lit = (0.5 + 0.95 * rim * rim) * (0.22 + 0.78 * aLum);
  vec3 col; float a; float sz;
  if (aType < 0.5) { col = mix(vec3(0.3, 0.5, 1.0), vec3(0.66, 0.5, 1.0), aSeed); a = 0.34 * lit; sz = 0.015; }
  else if (aType < 1.5) { col = mix(vec3(0.22, 0.78, 0.98), vec3(0.42, 0.58, 1.0), aSeed); a = 0.34 * lit; sz = 0.012; }
  else if (aType < 2.5) { col = vec3(0.35, 0.45, 0.85); a = 0.22 * (0.5 + rim); sz = 0.014; }
  else { col = vec3(0.45, 0.55, 1.0); a = 0.08; sz = 0.012; }
  vC = vec4(col, a * tw * fade);
  gl_PointSize = clamp(sz * uScale / c.w, 1.0, uMaxPt);
}`;
const FS_DOTS = `#version 300 es
precision highp float;
in vec4 vC; out vec4 o;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float a = (1.0 - d); a *= a * vC.a; o = vec4(vC.rgb * a, a); }`;
const VS_EDGE = `#version 300 es
in vec3 aPos; in vec4 aCol; in vec2 aT;
uniform mat4 uVP; uniform float uDist, uEdge;
out vec4 vC; out vec2 vT;
void main() {
  vec4 c = uVP * vec4(aPos, 1.0);
  gl_Position = c;
  float fade = mix(0.45, 1.0, smoothstep(uDist + 1.0, uDist - 0.8, c.w));
  vC = vec4(aCol.rgb, aCol.a * fade * uEdge); vT = aT;
}`;
const FS_EDGE = `#version 300 es
precision highp float;
in vec4 vC; in vec2 vT; uniform float uTime; out vec4 o;
void main() {
  if (vT.y > 0.5 && fract(vT.x * 26.0) > 0.55) discard;   // "corregge": tratteggio
  float a = vC.a * (0.7 + 0.3 * sin(uTime * 2.4 - vT.x * 12.0));
  o = vec4(vC.rgb * a, a);
}`;
const VS_PULSE = `#version 300 es
in vec3 aA; in vec3 aC; in vec3 aB; in vec3 aCol; in vec3 aP;
uniform mat4 uVP; uniform float uTime, uScale, uMaxPt, uEdge;
out vec3 vCol; out float vA;
void main() {
  if (aP.z <= 0.0 || uEdge <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vCol = aCol; return; }
  float t = fract(uTime * aP.y + aP.x), u = 1.0 - t;
  vec3 p = u * u * aA + 2.0 * u * t * aC + t * t * aB;
  vec4 c = uVP * vec4(p, 1.0);
  gl_Position = c;
  gl_PointSize = clamp(0.03 * uScale / c.w * (0.7 + 0.5 * min(aP.z, 1.6)), 1.0, uMaxPt);
  vCol = aCol; vA = sin(t * 3.14159) * min(aP.z, 1.6) * uEdge;
}`;
const FS_PULSE = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; out vec4 o;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float g = exp(-d * 5.0) * vA; o = vec4(mix(vCol, vec3(1.0), 0.5) * g, g); }`;
const VS_NODE = `#version 300 es
in vec3 aPos; in vec3 aCol; in float aSize; in float aBorn; in float aCur; in vec3 aFx;
uniform mat4 uVP; uniform float uTime, uScale, uHov, uSel, uMaxPt, uAnySel;
out vec3 vCol; out float vA; out float vRing; out float vCore;
void main() {
  float id = float(gl_VertexID);
  float g = smoothstep(0.0, 0.8, uTime - aBorn);
  float grow = g * (1.0 + 0.35 * sin(g * 3.14159));
  float sel = abs(id - uSel) < 0.5 ? 1.0 : 0.0, hov = abs(id - uHov) < 0.5 ? 1.0 : 0.0;
  float breathe = 1.0 + 0.08 * sin(uTime * 1.7 + aPos.x * 9.0 + aPos.z * 7.0);
  float s = aSize * grow * breathe * (1.0 + 0.45 * hov + 0.3 * sel + aFx.z * (0.25 + 0.15 * sin(uTime * 5.0)));
  vec4 c = uVP * vec4(aPos, 1.0);
  gl_Position = c;
  gl_PointSize = clamp(s * uScale / c.w * 2.6, 0.0, uMaxPt);
  float dim = mix(1.0, 0.42, uAnySel * (1.0 - max(sel, aFx.y)));
  vA = aFx.x * dim * mix(0.42, 1.0, aCur) * (1.0 + 0.5 * hov);
  vCol = mix(vec3(dot(aCol, vec3(0.333))), aCol, mix(0.25, 1.0, aCur));
  vRing = sel; vCore = 0.6 + 0.4 * aFx.z + 0.4 * hov;
}`;
const FS_NODE = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; in float vRing; in float vCore;
uniform float uTime; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q);
  if (d > 1.0) discard;
  float halo = exp(-d * d * 7.0) * 0.9;
  float core = smoothstep(0.3, 0.12, d);
  float ring = vRing * 0.8 * smoothstep(0.05, 0.0, abs(d - (0.5 + 0.03 * sin(uTime * 4.0))));
  vec3 col = (vCol * halo + mix(vCol, vec3(1.0), 0.55) * core * vCore) * vA + vec3(ring * 0.9);
  o = vec4(col, (halo * 0.8 + core) * vA + ring);
}`;

function program(gl, vs, fs) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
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

// ---------------------------------------------------------------- la scena
export function mount(host, opts = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'cb3-cv'; cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Il second brain in 3D: ogni punto luminoso è una nota. Frecce per girare, più e meno per lo zoom, 0 per tornare all\'inizio.');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2');
  const labs = document.createElement('div'); labs.className = 'cb3-labs';
  host.append(cv, labs);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const maxPt = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1];
  const P = {
    dots: program(gl, VS_DOTS, FS_DOTS), edge: program(gl, VS_EDGE, FS_EDGE), pulse: program(gl, VS_PULSE, FS_PULSE), node: program(gl, VS_NODE, FS_NODE),
  };
  const brain = buildBrain(small ? 12000 : 22000);
  const gDots = geometry(gl, P.dots, { aPos: [3, brain.pos], aSeed: [1, brain.seed], aType: [1, brain.type], aNor: [3, brain.nor], aLum: [1, brain.lum] });
  let gNode = null, gEdge = null, gPulse = null, nNode = 0, nEdgeV = 0, nPulse = 0;

  // dati
  let nodes = [], edges = [], idx = new Map(), pts = [], fxVis = null, fxHits = null, sel = -1, hov = -1, extHov = -1, nb = new Set();
  const placed = new Map();   // id -> posizione: una nota non si sposta quando ne arriva una nuova
  let tData = -1, firstData = true;

  // camera
  const cam = { t: HOME.t.slice(), yaw: HOME.yaw, pitch: HOME.pitch, dist: HOME.dist };
  let tween = null, vyaw = 0, lastTouch = -10, auto = !reduce, VP = new Float32Array(16), eye = [0, 0, 1], W = 1, H = 1, dpr = 1, scale = 1, now = 0, last = 0, raf = 0, lost = false;
  let onScreen = true, dirty = true;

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
  function buildNodes() {
    dropGeo(gl, gNode); gNode = null;
    nNode = nodes.length; if (!nNode) return;
    const pos = new Float32Array(nNode * 3), col = new Float32Array(nNode * 3), size = new Float32Array(nNode), born = new Float32Array(nNode), cur = new Float32Array(nNode);
    const order = nodes.map((n, i) => i).sort((a, b) => nodes[a]._t - nodes[b]._t);
    order.forEach((i, k) => { born[i] = nodes[i]._born ?? (tData + (firstData ? 0.25 + 1.5 * k / Math.max(1, nNode) : 0)); nodes[i]._born = born[i]; });
    for (let i = 0; i < nNode; i++) {
      const n = nodes[i], c = hexRgb(n._hex);
      pos.set(pts[i], i * 3); col.set(c, i * 3); size[i] = n._size; cur[i] = n.current === false ? 0 : 1;
    }
    gNode = geometry(gl, P.node, { aPos: [3, pos], aCol: [3, col], aSize: [1, size], aBorn: [1, born], aCur: [1, cur], aFx: [3, fxArray()] });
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
  function buildEdges() {
    dropGeo(gl, gEdge); dropGeo(gl, gPulse); gEdge = gPulse = null; nEdgeV = nPulse = 0;
    const E = edges.filter((e) => idx.has(e.from) && idx.has(e.to));
    if (!E.length) return;
    const SEG = 16, nv = E.length * SEG * 2;
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), tt = new Float32Array(nv * 2);
    const pA = new Float32Array(E.length * 3), pC = new Float32Array(E.length * 3), pB = new Float32Array(E.length * 3), pCol = new Float32Array(E.length * 3), pP = new Float32Array(E.length * 3);
    const any = sel >= 0;
    let v = 0;
    E.forEach((e, k) => {
      const i = idx.get(e.from), j = idx.get(e.to), a = pts[i], b = pts[j];
      const c = [(a[0] + b[0]) * 0.27, (a[1] + b[1]) * 0.27 - 0.03, (a[2] + b[2]) * 0.27];   // la curva passa dentro: fibre, non fili tesi
      const ca = hexRgb(nodes[i]._hex), cb = hexRgb(nodes[j]._hex);
      const hl = any && (i === sel || j === sel);
      const vi = fxVis ? Math.min(fxVis.get(nodes[i].id) ?? 1, fxVis.get(nodes[j].id) ?? 1) : 1;
      const alpha = (EDGE_A[e.type] || 0.2) * (vi < 0.2 ? 0.12 : vi) * (any ? (hl ? 2.3 : 0.38) : 1) * (nodes[i].current === false || nodes[j].current === false ? 0.6 : 1);
      const dash = e.type === 'supersedes' ? 1 : 0;
      const at = (t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], u * u * a[2] + 2 * u * t * c[2] + t * t * b[2]]; };
      for (let s = 0; s < SEG; s++) {
        for (const t of [s / SEG, (s + 1) / SEG]) {
          const p = at(t);
          pos.set(p, v * 3);
          const m = dash ? [0.95, 0.95, 1] : [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t];
          col.set([m[0], m[1], m[2], Math.min(1, alpha)], v * 4); tt.set([t, dash], v * 2);
          v++;
        }
      }
      pA.set(a, k * 3); pC.set(c, k * 3); pB.set(b, k * 3); pCol.set(hl ? [1, 1, 1] : ca, k * 3);
      const h = hash(e.from + e.to), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + 0.2;
      pP.set([(h % 1000) / 1000, (0.1 + ((h >> 10) % 100) / 400) / len * (reduce ? 0.4 : 1), vi < 0.5 ? 0 : (hl ? 1.6 : any ? 0.3 : 1)], k * 3);
    });
    nEdgeV = v; nPulse = E.length;
    gEdge = geometry(gl, P.edge, { aPos: [3, pos], aCol: [4, col], aT: [2, tt] });
    gPulse = geometry(gl, P.pulse, { aA: [3, pA], aC: [3, pC], aB: [3, pB], aCol: [3, pCol], aP: [3, pP] });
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
      dirty = true;
    } else if (!ptrs.size) {
      if (Math.abs(vyaw) > 1e-4) { cam.yaw += vyaw; vyaw *= 0.92; dirty = true; }
      else if (auto && now - lastTouch > 5 && sel < 0) cam.yaw += dt * 0.07;
    }
  }
  function matrices() {
    const cp = Math.cos(cam.pitch), e = [cam.t[0] + cam.dist * cp * Math.sin(cam.yaw), cam.t[1] + cam.dist * Math.sin(cam.pitch), cam.t[2] + cam.dist * cp * Math.cos(cam.yaw)];
    VP = mul(perspective(FOV, W / H, 0.05, 30), lookAt(e, cam.t)); eye = e;
  }
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), r = Math.min(2, window.devicePixelRatio || 1);
    if (w === W && h === H && r === dpr && cv.width) return;
    W = w; H = h; dpr = r;
    cv.width = Math.round(w * r); cv.height = Math.round(h * r);
    scale = cv.height / (2 * Math.tan(FOV / 2));
  }

  // ---------------------------------------------------------- disegno
  function draw() {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const edgeIn = tData < 0 ? 0 : clamp((now - tData - (firstData ? 0.9 : 0)) / 1.2, 0, 1);
    const u = (pr) => { gl.useProgram(pr.p); gl.uniformMatrix4fv(pr.u.uVP, false, VP); if (pr.u.uTime) gl.uniform1f(pr.u.uTime, now); if (pr.u.uScale) gl.uniform1f(pr.u.uScale, scale); if (pr.u.uDist) gl.uniform1f(pr.u.uDist, cam.dist); if (pr.u.uMaxPt) gl.uniform1f(pr.u.uMaxPt, maxPt); if (pr.u.uEdge) gl.uniform1f(pr.u.uEdge, edgeIn); if (pr.u.uEye) gl.uniform3fv(pr.u.uEye, eye); };
    u(P.dots); gl.bindVertexArray(gDots.vao); gl.drawArrays(gl.POINTS, 0, brain.count);
    if (gEdge) { u(P.edge); gl.bindVertexArray(gEdge.vao); gl.drawArrays(gl.LINES, 0, nEdgeV); }
    if (gPulse) { u(P.pulse); gl.bindVertexArray(gPulse.vao); gl.drawArrays(gl.POINTS, 0, nPulse); }
    if (gNode) {
      u(P.node);
      gl.uniform1f(P.node.u.uSel, sel); gl.uniform1f(P.node.u.uHov, hov >= 0 ? hov : extHov); gl.uniform1f(P.node.u.uAnySel, sel >= 0 ? 1 : 0);
      gl.bindVertexArray(gNode.vao); gl.drawArrays(gl.POINTS, 0, nNode);
    }
    gl.bindVertexArray(null);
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
    for (const z of zones) {
      const f = (z.n[0] * vx + z.n[1] * vy + z.n[2] * vz) / vl;
      let o = clamp((f + 0.12) / 0.4, 0, 1); o = o * o * (3 - 2 * o) * (sel >= 0 ? 0.45 : 1);
      if (o < 0.02) { if (z.o !== 0) { z.d.style.visibility = 'hidden'; z.o = 0; } continue; }
      const q = project(z.p);
      if (q.w > 0) o *= clamp((q.y - 58) / 24, 0, 1) * clamp((H - 64 - q.y) / 24, 0, 1);   // non sotto la ricerca né sopra la legenda
      if (o < 0.02) { if (z.o !== 0) { z.d.style.visibility = 'hidden'; z.o = 0; } continue; }
      put(z.d, z.p, 0);
      if (Math.abs(o - z.o) > 0.01) { z.d.style.opacity = o.toFixed(2); z.o = o; }
    }
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    now = ts / 1000; const dt = Math.min(0.05, now - (last || now)); last = now;
    if (lost || !onScreen || document.hidden) return;
    resize(); camUpdate(dt); matrices(); draw(); placeLabels();
    dirty = false;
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
      if (i !== hov) { hov = i; cv.style.cursor = i >= 0 ? 'pointer' : ''; if (opts.onHover) opts.onHover(i >= 0 ? nodes[i].id : null); }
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
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (opts.onError) opts.onError('lost'); });
  const ro = new ResizeObserver(() => { dirty = true; }); ro.observe(host);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { onScreen = es.some((x) => x.isIntersecting); }) : null;
  if (io) io.observe(host);
  raf = requestAnimationFrame(frame);

  // ---------------------------------------------------------- per chi usa la scena
  const api = {
    // nodes: [{ id, kind, department, title, created_at, valid_from, confidence, current }], edges: [{ from, to, type }]; colors: { kind: '#rrggbb' }
    setData(ns, es, colors) {
      const t0 = now || performance.now() / 1000;
      const prevSel = sel >= 0 && nodes[sel] ? nodes[sel].id : null;
      const old = new Map(nodes.map((n) => [n.id, n]));
      nodes = (ns || []).map((n) => {
        const o = old.get(n.id), t = Date.parse(n.valid_from || n.created_at) || 0;
        const age = Math.max(0, (Date.now() - t) / 864e5), rec = Math.exp(-age / 45);
        const conf = n.confidence === 'verified' ? 1.15 : n.confidence === 'inferred' ? 0.85 : 1;
        return Object.assign({}, n, { _t: t, _hex: (colors && colors[n.kind]) || '#8fa3ff', _size: (0.055 + 0.04 * rec) * conf * (n.current === false ? 0.62 : 1), _born: o ? o._born : undefined });
      });
      edges = (es || []).slice();
      idx = new Map(nodes.map((n, i) => [n.id, i]));
      const fixed = nodes.map((n) => placed.has(n.id));
      pts = nodes.map((n) => (placed.get(n.id) || placeNode(n)).slice());
      relax(pts, nodes.map((n) => sideOf(n.department)), fixed);
      placed.clear(); nodes.forEach((n, i) => placed.set(n.id, pts[i]));
      if (firstData && nodes.length) tData = t0;   // la prima volta i neuroni si accendono uno dopo l'altro, in ordine di data
      if (!firstData) for (const n of nodes) if (n._born === undefined) n._born = t0;
      sel = prevSel && idx.has(prevSel) ? idx.get(prevSel) : -1; hov = -1;
      nb = new Set(); if (sel >= 0) for (const e of edges) { if (e.from === nodes[sel].id && idx.has(e.to)) nb.add(idx.get(e.to)); if (e.to === nodes[sel].id && idx.has(e.from)) nb.add(idx.get(e.from)); }
      buildNodes(); buildEdges();
      if (nodes.length) firstData = false;
    },
    // vis: Map id -> 0..1 (1 normale, 0.3 attenuata, sotto 0.2 quasi spenta); hits: Set di id che brillano (risultati della ricerca)
    setFx(vis, hits) { fxVis = vis || null; fxHits = hits && hits.size ? hits : null; pushFx(); buildEdges(); },
    select(id, fly) {
      sel = id != null && idx.has(id) ? idx.get(id) : -1;
      nb = new Set();
      if (sel >= 0) for (const e of edges) { if (e.from === id && idx.has(e.to)) nb.add(idx.get(e.to)); if (e.to === id && idx.has(e.from)) nb.add(idx.get(e.from)); }
      pushFx(); buildEdges();
      if (sel >= 0 && fly) focusIdx(sel);
    },
    hover(id) { extHov = id != null && idx.has(id) ? idx.get(id) : -1; },
    focus(id) { if (idx.has(id)) focusIdx(idx.get(id)); },
    reset() { flyTo({ t: HOME.t.slice(), yaw: cam.yaw + wrap(HOME.yaw - cam.yaw), pitch: HOME.pitch, dist: HOME.dist }, 0.9); },
    setAuto(on) { auto = !!on && !reduce; return auto; },
    get auto() { return auto; },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect(); if (io) io.disconnect();
      dropGeo(gl, gDots); dropGeo(gl, gNode); dropGeo(gl, gEdge); dropGeo(gl, gPulse);
      for (const p of Object.values(P)) gl.deleteProgram(p.p);
      const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      cv.remove(); labs.remove();
    },
  };
  return api;
}
