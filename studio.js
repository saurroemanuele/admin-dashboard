// ==================================================================
// studio.js — le sezioni della società: Home, una pagina per ogni app nostra oltre a NoonFrame e i Lead dal sito,
// più il guscio del pannello (menu a gruppi sul computer; barra in alto con le notifiche, schede in basso e menu a foglio sul telefono).
// Si appoggia ad app.js (el, sql, S, CAN, rc, head, toast, num, ...), caricato prima. Tutto resta dentro questa funzione,
// così niente si scontra con i nomi di app.js. Le sezioni si registrano in EXT (vedi app.js).
// Le Pagine satellite sono state tolte a dicembre 2026: tabelle e funzioni restano nel database (sat_*).
// ==================================================================
(() => {
  'use strict';

  // ---------------------------------------------------------------- costanti
  // colori delle app: palette dei grafici controllata anche per chi non distingue bene i colori (sfondo scuro del pannello)
  const APP_COLORS = [['#3987E5', 'Blu'], ['#D95926', 'Arancio'], ['#199E70', 'Acqua'], ['#C98500', 'Giallo'], ['#D55181', 'Magenta'], ['#008300', 'Verde'], ['#9085E9', 'Viola'], ['#E66767', 'Rosso']];
  const NO_APP = { id: '_none', name: 'Senza app', color: '#77746C' };
  // numeri delle app: [chiave, etichetta, spiegazione, soldi?]
  const APP_M = [
    ['mrr', 'MRR', 'Entrate ricorrenti al mese dagli abbonamenti attivi', true],
    ['subs', 'Abbonati', 'Abbonamenti attivi', false],
    ['trials', 'In prova', 'Prove gratuite attive', false],
    ['users', 'Utenti', 'Utenti totali', false],
    ['active', 'Attivi', 'Utenti attivi negli ultimi 30 giorni', false],
    ['new_users', 'Nuovi', 'Nuovi utenti negli ultimi 30 giorni', false],
    ['revenue', 'Incassi', 'Incassi degli ultimi 30 giorni', true],
  ];
  const PUSH_URL = SB_URL + '/rest/v1/rpc/metrics_push';

  S.appd = S.appd || {};
  Object.assign(SUB, {
    Home: 'Entrate, vendite e persone in un posto solo.',
  });

  // ---------------------------------------------------------------- utilità
  // app nascoste dal pannello (i loro dati restano nel database): CaliCam (id strikt) da dicembre 2026
  const HIDDEN_APPS = ['strikt'];
  const shown = (list) => (list || []).filter((a) => a && !HIDDEN_APPS.includes(a.id));
  const appsAll = () => S.apps || (S.st && S.st.apps) || [];
  const appOf = (id) => appsAll().find((a) => a.id === id) || null;
  // icone vere delle app del portafoglio (id del database -> file nel repository); le altre mostrano l'iniziale
  const APP_ICON = { noonframe: 'apps/noonframe.png', strikt: 'apps/calicam.png' };
  function appMark(a, size) {
    if (a && APP_ICON[a.id]) return el('span', { class: 'app-mk icon' + (size ? ' ' + size : ''), 'aria-hidden': 'true' }, el('img', { src: APP_ICON[a.id], alt: '' }));
    return el('span', { class: 'app-mk' + (size ? ' ' + size : ''), style: '--ac:' + ((a && a.color) || NO_APP.color), 'aria-hidden': 'true' }, ((a && a.name) || '?').trim().charAt(0).toUpperCase());
  }
  const eurS = (v) => { v = +v || 0; const neg = v < 0; v = Math.abs(v); let i = Math.floor(v), d = Math.round((v - i) * 100); if (d === 100) { i++; d = 0; } return (neg ? '−' : '') + num(i) + (d ? ',' + String(d).padStart(2, '0') : '') + ' €'; };
  const money = (v) => (v == null ? '—' : eurS(v));
  const fmtM = (k, v) => (v == null || v === '' ? '—' : (APP_M.find((m) => m[0] === k) || [])[3] ? eurS(v) : num(v));
  const pctDelta = (now, prev) => { if (now == null || prev == null || now === '' || prev === '') return null; now = +now; prev = +prev; if (!isFinite(now) || !isFinite(prev) || prev < 10) return null; return Math.round((now - prev) / prev * 100); };
  const deltaEl = (p, suffix) => (p == null ? null : el('span', { class: 'st-delta ' + (p > 0 ? 'pos' : p < 0 ? 'neg' : '') }, (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '% ' + (suffix || '')));
  const longDay = (d) => new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
  function copy(txt, msg) {
    const done = () => toast(msg || 'Copiato');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => toast('Non riesco a copiare: selezionalo e copialo a mano'));
    else toast('Non riesco a copiare: selezionalo e copialo a mano');
  }
  // "12.500", "12,5k", "1,2M", "180000", "262,50" -> numero; vuoto -> null
  function parseN(v, dec) {
    let s = String(v == null ? '' : v).trim().toLowerCase().replace(/[\s€$]/g, '');
    if (!s) return { ok: true, v: null };
    let mult = 1;
    const m = s.match(/^(.*?)(k|mila|m|mln)$/);
    if (m) { s = m[1]; mult = m[2] === 'k' || m[2] === 'mila' ? 1e3 : 1e6; }
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d+,\d+$/.test(s)) s = s.replace(',', '.');
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false };
    let n = parseFloat(s) * mult;
    n = dec ? Math.round(n * 100) / 100 : Math.round(n);
    return { ok: true, v: n };
  }
  const inVal = (v, dec) => (v == null ? '' : dec ? String(v).replace('.', ',') : String(Math.round(+v)));

  function stModal(title, kids, foot, cls) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'modal sat-modal ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, el('h2', null, title), ...kids,
        el('div', { class: 'row', style: 'justify-content:flex-end;gap:8px;margin-top:4px' }, ...foot(close))));
    document.body.append(bg);
    return close;
  }
  const fld = (label, input, hint) => el('label', { class: 'fld' }, el('span', null, label), input, hint ? el('small', { class: 'muted' }, hint) : null);
  const inp = (attrs) => el('input', Object.assign({ class: 'search' }, attrs));
  const btnArm = (label, armed, onGo) => {   // pulsante rosso che chiede conferma al secondo clic
    let on = false;
    return el('button', { class: 'btn bad', type: 'button', style: 'margin-right:auto', onclick: async (e) => { const bt = e.currentTarget;
      if (!on) { on = true; bt.textContent = armed; return; }
      bt.disabled = true;
      try { await onGo(); } catch (er) { toast(explain(er)); bt.disabled = false; }
    } }, label);
  };

  // ---------------------------------------------------------------- grafici (SVG): griglia sottile, linee da 2px, tooltip al passaggio
  function niceStep(x) { if (x <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(x))); const f = x / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
  function yScale(max, isInt) {
    let step = niceStep(Math.max(max, isInt ? 4 : 1) / 4); if (isInt) step = Math.max(1, Math.ceil(step));
    const top = Math.max(step, Math.ceil(max / step) * step);
    const ticks = []; for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
    return { top, ticks };
  }
  const axFmt = (v, isMoney) => (isMoney ? (v >= 1000 ? short(v) + ' €' : Math.round(v) + ' €') : short(v));
  function tipBox(wrap) { const t = el('div', { class: 'st-tip', hidden: true }); wrap.append(t); return t; }
  function responsive(draw) {
    const host = el('div', { class: 'st-chart' });
    let lastW = 0, tid = null;
    const paint = () => {
      if (!host.isConnected) { ro.disconnect(); return; }
      const w = Math.round(host.clientWidth); if (!w || Math.abs(w - lastW) < 2) return;
      lastW = w; host.replaceChildren(); draw(Math.max(260, w), host);
    };
    const ro = new ResizeObserver(() => { clearTimeout(tid); tid = setTimeout(paint, lastW ? 60 : 0); });
    ro.observe(host);
    requestAnimationFrame(paint);
    return host;
  }
  // etichette dell'asse x: dall'ultima indietro, solo se c'è spazio (niente sovrapposizioni)
  function xLabels(xs, minGap) {
    const keep = []; let lastX = Infinity;
    for (let i = xs.length - 1; i >= 0; i--) { if (lastX - xs[i] >= minGap) { keep.push(i); lastX = xs[i]; } }
    return keep.reverse();
  }
  function placeTip(tip, wrap, px, py) {
    tip.hidden = false;
    const W = wrap.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = px + 14; if (x + tw > W) x = px - tw - 14; if (x < 0) x = 0;
    tip.style.left = x + 'px'; tip.style.top = Math.max(0, py - th - 8) + 'px';
  }

  // linea nel tempo: punti irregolari (foto dei numeri), area leggera, punto finale, obiettivo facoltativo
  function lineChart(pts, opt) { return responsive((W, wrap) => drawLine(W, wrap, pts, opt)); }
  function drawLine(W, wrap, pts, opt) {
    const H = opt.h || 230, P = { l: 56, r: 18, t: 14, b: 28 };
    const color = opt.color || 'var(--c1)';
    const vals = pts.map((p) => p.v);
    let max = Math.max(0, ...vals);
    const goal = opt.goal && opt.goal.v > 0 && opt.goal.v <= Math.max(max * 1.6, 1) ? opt.goal : null;
    if (goal) max = Math.max(max, goal.v);
    const { top, ticks } = yScale(max || 1, !opt.money);
    const t0 = new Date(pts[0].d + 'T12:00:00').getTime(), t1 = new Date(pts[pts.length - 1].d + 'T12:00:00').getTime();
    const x = (d) => (t1 === t0 ? (P.l + W - P.r) / 2 : P.l + (new Date(d + 'T12:00:00').getTime() - t0) / (t1 - t0) * (W - P.l - P.r));
    const y = (v) => H - P.b - v / top * (H - P.t - P.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opt.label || '' });
    ticks.forEach((v) => {
      svg.append(svgEl('line', { class: v === 0 ? 'base' : 'gd', x1: P.l, x2: W - P.r, y1: y(v), y2: y(v) }));
      const t = svgEl('text', { class: 'ax', x: P.l - 8, y: y(v) + 3.5, 'text-anchor': 'end' }); t.textContent = axFmt(v, opt.money); svg.append(t);
    });
    // etichette dei giorni: senza accavallarsi (si parte dall'ultima)
    const lx = xLabels(pts.map((p) => x(p.d)), 64);
    lx.forEach((i, k) => {
      const anchor = pts.length === 1 ? 'middle' : i === pts.length - 1 ? 'end' : (k === 0 && x(pts[i].d) - P.l < 30) ? 'start' : 'middle';
      const t = svgEl('text', { class: 'ax', x: x(pts[i].d), y: H - 8, 'text-anchor': anchor });
      t.textContent = shortDay(pts[i].d + 'T12:00:00'); svg.append(t);
    });
    if (goal) {
      svg.append(svgEl('line', { class: 'st-gl', x1: P.l, x2: W - P.r, y1: y(goal.v), y2: y(goal.v) }));
      const t = svgEl('text', { class: 'st-glt', x: W - P.r, y: y(goal.v) - 6, 'text-anchor': 'end' }); t.textContent = goal.label; svg.append(t);
    }
    if (pts.length > 1) {
      const line = pts.map((p) => x(p.d).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ');
      svg.append(svgEl('polygon', { points: x(pts[0].d).toFixed(1) + ',' + y(0) + ' ' + line + ' ' + x(pts[pts.length - 1].d).toFixed(1) + ',' + y(0), fill: color, 'fill-opacity': '0.10', stroke: 'none' }));
      svg.append(svgEl('polyline', { points: line, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    }
    if (pts.length <= 14) pts.slice(0, -1).forEach((p) => svg.append(svgEl('circle', { cx: x(p.d), cy: y(p.v), r: 4, fill: color, stroke: 'var(--panel)', 'stroke-width': 2 })));
    const last = pts[pts.length - 1];
    svg.append(svgEl('circle', { cx: x(last.d), cy: y(last.v), r: 4.5, fill: color, stroke: 'var(--panel)', 'stroke-width': 2 }));
    // passaggio del mouse: linea verticale e valore del punto più vicino
    const cross = svgEl('line', { class: 'cross', y1: P.t, y2: H - P.b, visibility: 'hidden' });
    const dot = svgEl('circle', { r: 5, fill: color, stroke: 'var(--panel)', 'stroke-width': 2, visibility: 'hidden', 'pointer-events': 'none' });
    const hit = svgEl('rect', { class: 'hit', x: P.l, y: P.t, width: W - P.l - P.r, height: H - P.t - P.b });
    svg.append(cross, dot, hit);
    wrap.append(svg);
    const tip = tipBox(wrap);
    const show = (ev) => {
      const r = svg.getBoundingClientRect(); const sx = (ev.clientX - r.left) / r.width * W;
      let bi = 0, bd = Infinity; pts.forEach((p, i) => { const dd = Math.abs(x(p.d) - sx); if (dd < bd) { bd = dd; bi = i; } });
      const p = pts[bi]; const cx = x(p.d), cy = y(p.v);
      cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('visibility', 'visible');
      rc(tip, el('b', null, longDay(p.d)), el('div', { class: 'r', style: '--sc:' + color }, el('i'), el('span', null, opt.name || ''), el('em', null, opt.money ? eurS(p.v) : num(p.v))),
        p.note ? el('div', { class: 'muted', style: 'font-size:11px;margin-top:2px' }, p.note) : null);
      placeTip(tip, wrap, cx / W * r.width, cy / H * r.height);
    };
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
    hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', hide);
  }

  // andamento piccolo (righe e schede): linea neutra, ultimo punto nel colore
  function spark(vals, color, w = 110, h = 30) {
    const v = vals.map((x) => (x == null ? null : +x));
    const known = v.filter((x) => x != null);
    if (known.length < 2) return el('span', { class: 'muted', style: 'font-size:11.5px' }, known.length ? '' : '—');
    const max = Math.max(...known), min = Math.min(0, ...known), span = max - min || 1;
    const X = (i) => 2 + i * (w - 6) / (v.length - 1), Y = (x) => h - 3 - (x - min) / span * (h - 7);
    const svg = svgEl('svg', { class: 'st-spark', width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
    const pts = v.map((x, i) => (x == null ? null : X(i).toFixed(1) + ',' + Y(x).toFixed(1))).filter(Boolean).join(' ');
    svg.append(svgEl('polyline', { points: pts, fill: 'none', stroke: 'rgba(246,244,239,.38)', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    let li = v.length - 1; while (li > 0 && v[li] == null) li--;
    svg.append(svgEl('circle', { cx: X(li), cy: Y(v[li]), r: 3, fill: color || 'var(--accent)' }));
    return svg;
  }

  // ---------------------------------------------------------------- menu: marchio, app del portafoglio, gruppi richiudibili
  function paintBrand() {
    const n = $('#brandName'), m = $('#brandMk'), mb = $('#mbarName');
    if (n) n.textContent = COMPANY.name;
    if (m) m.textContent = COMPANY.name.charAt(0).toUpperCase();
    if (mb) mb.textContent = COMPANY.name;
    // l'icona della scheda e' il logo Yunoly (favicon.png): niente piu' iniziale disegnata
  }
  // Menu a sinistra sul computer (dic 2026, rifatto su richiesta: con i gruppi chiusi restavano titoletti grigi e un menu vuoto).
  // I gruppi restano sempre aperti, con titoli tutti uguali; in fondo lo stato dei servizi e il tasto per ridurre il menu
  // alle sole icone (la scelta resta su questo dispositivo: localStorage nf.admin.rail). Sul telefono il menu e' il foglio «Menu».
  try { localStorage.removeItem('nf.admin.fold'); } catch (e) { /* vecchia scelta dei gruppi chiusi */ }
  function applyFold() { document.querySelectorAll('.nav-i.folded').forEach((b) => b.classList.remove('folded')); }
  const RAIL_KEY = 'nf.admin.rail';
  const DESK = matchMedia('(min-width: 901px)');
  const railOn = () => document.body.classList.contains('rail');
  function setRail(on) {
    document.body.classList.toggle('rail', !!on);
    try { if (on) localStorage.setItem(RAIL_KEY, '1'); else localStorage.removeItem(RAIL_KEY); } catch (e) { /* */ }
    const b = $('#navRail'); if (b) { b.setAttribute('aria-pressed', String(!!on)); b.setAttribute('aria-label', on ? 'Allarga il menu' : 'Riduci il menu alle icone'); b.title = on ? 'Allarga il menu' : 'Riduci il menu'; }
    navTipHide();
  }
  // etichetta accanto all'icona quando il menu e' ridotto (il menu scorre: un ::after verrebbe tagliato)
  let navTip = null;
  function navTipShow(b) {
    if (!railOn() || !DESK.matches) return;
    const t = b.classList.contains('nav-st') ? (b.querySelector('span') || {}).textContent : navText(b); if (!t) return;
    if (!navTip) { navTip = el('div', { class: 'nav-tip', role: 'tooltip' }); document.body.append(navTip); }
    const n = b.querySelector('.badge:not([hidden])');
    rc(navTip, t, n && n.textContent ? el('b', null, n.textContent) : null);
    const r = b.getBoundingClientRect();
    navTip.style.top = Math.round(r.top + r.height / 2) + 'px'; navTip.style.left = Math.round(r.right + 10) + 'px';
    navTip.hidden = false;
  }
  function navTipHide() { if (navTip) navTip.hidden = true; }
  function paintNavSt() {
    const b = $('#navSt'); if (!b) return;
    const n = ME ? +ME.issues || 0 : -1;
    b.className = 'nav-st' + (n > 0 ? ' bad' : n === 0 ? ' ok' : '');
    b.querySelector('span').textContent = n > 0 ? (n === 1 ? '1 servizio con problemi' : n + ' servizi con problemi') : n === 0 ? 'Tutto funziona' : 'Stato dei servizi';
    b.setAttribute('aria-current', S.view === 'status' ? 'page' : 'false');
  }
  function setupFold() {
    document.querySelectorAll('.nav-h[data-g]').forEach((hd) => { hd.removeAttribute('role'); hd.removeAttribute('tabindex'); hd.removeAttribute('title'); });
    applyFold();
    const nav = $('#nav'); if (!nav || $('#navEnd')) { paintNavSt(); return; }
    const st = el('button', { class: 'nav-st', id: 'navSt', type: 'button', onclick: () => go('status') }, el('i', { 'aria-hidden': 'true' }), el('span'));
    const rb = el('button', { class: 'nav-railb', id: 'navRail', type: 'button', onclick: () => setRail(!railOn()) }, svgIcon('M15 6l-6 6 6 6', 'M4 4v16'));
    nav.insertBefore(el('div', { class: 'nav-end', id: 'navEnd' }, st, rb), nav.querySelector('.nav-foot'));
    nav.addEventListener('mouseover', (e) => { const b = e.target.closest('.nav-i, .nav-st'); if (b && nav.contains(b)) navTipShow(b); else navTipHide(); });
    nav.addEventListener('mouseleave', navTipHide);
    nav.addEventListener('focusin', (e) => { const b = e.target.closest('.nav-i, .nav-st'); if (b) navTipShow(b); });
    nav.addEventListener('focusout', navTipHide);
    nav.addEventListener('scroll', navTipHide, { passive: true });
    // il numero dei servizi giu' arriva con l'account (app.js lo scrive in #sbadge): la riga in fondo lo segue
    const sb2 = $('#sbadge'); if (sb2) new MutationObserver(paintNavSt).observe(sb2, { attributes: true, childList: true, characterData: true, subtree: true });
    let rail = false; try { rail = localStorage.getItem(RAIL_KEY) === '1'; } catch (e) { /* */ }
    setRail(rail); paintNavSt();
  }
  function svgIcon(...paths) {
    const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    for (const d of paths) s.append(svgEl('path', { d }));
    return s;
  }
  function markCurrent() { document.querySelectorAll('.nav-i').forEach((b) => b.setAttribute('aria-current', b.dataset.view === S.view ? 'page' : 'false')); paintNavSt(); }
  function openGroupOf() { /* i gruppi non si chiudono piu' */ }
  async function loadApps(force) { if (force || !S.apps) S.apps = await sql('apps'); return S.apps; }
  async function navApps(force) {
    try { await loadApps(force); } catch (e) { return; }
    const sec = document.querySelector('.nav-g[data-g="app"]'); if (!sec) return;
    document.querySelectorAll('.nav-app').forEach((b) => b.remove());
    // nel riquadro «Le tue app» le altre app nostre non nascoste (NoonFrame ha il suo riquadro; da dicembre 2026 niente app partner)
    for (const a of shown(S.apps).filter((x) => x.source !== 'interno')) {
      sec.append(el('button', { class: 'nav-i nav-app', type: 'button', 'data-view': 'app:' + a.id, 'data-perm': 'launch', onclick: () => go('app:' + a.id) }, appMark(a, 'sm'), a.name));
    }
    paintMe(); applyFold(); markCurrent();
  }
  paintBrand();

  // ---------------------------------------------------------------- menu a tendina e finestre (dic 2026: «sono quelle basi, davvero orribili»)
  // Sul computer la lista di un <select> e' nostra (quella del sistema su Windows esce bianca e grezza, anche col tema scuro). Il <select> vero resta:
  // valore, «change», etichette, frecce a menu chiuso e cambi fatti dal codice funzionano come prima; si sostituisce solo la lista che si apre.
  // Sul telefono resta quella del sistema (su iPhone e Android e' gia' fatta bene). data-native su un antenato la lascia del sistema anche qui.
  const FINE = window.matchMedia('(pointer: fine)');
  let SEL = null, selTA = '', selTAt = 0, selMO = null;
  const selOk = (t) => !!t && t.tagName === 'SELECT' && FINE.matches && !t.multiple && !(t.size > 1) && !t.disabled && !t.closest('[data-native]');
  function selClose(back) {
    if (!SEL) return;
    const { sel, pop } = SEL; SEL = null;
    pop.remove(); sel.classList.remove('sel-open');
    if (selMO) { selMO.disconnect(); selMO = null; }
    if (back && sel.isConnected) sel.focus({ preventScroll: true });
  }
  function selAct(i, scroll) {
    if (!SEL || !SEL.items.length) return;
    i = Math.max(0, Math.min(SEL.items.length - 1, i)); SEL.act = i;
    SEL.items.forEach((it, k) => it.row.classList.toggle('act', k === i));
    if (scroll) SEL.items[i].row.scrollIntoView({ block: 'nearest' });
  }
  function selPick(i) {
    if (!SEL) return;
    const { sel, items } = SEL, it = items[i]; if (!it) return;
    const changed = sel.selectedIndex !== it.idx;
    sel.selectedIndex = it.idx;
    selClose(true);
    if (changed) { sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  function selOpen(sel) {
    selClose(false);
    const lab = sel.getAttribute('aria-label') || (sel.labels && sel.labels[0] ? sel.labels[0].textContent.trim().slice(0, 80) : '');
    const pop = el('div', { class: 'sel-pop', role: 'listbox', 'aria-label': lab });
    const items = [];
    const add = (o, inGroup) => {
      if (o.hidden) return;
      const on = o.index === sel.selectedIndex;
      const row = el('div', { class: 'sel-o' + (on ? ' on' : '') + (o.disabled ? ' off' : '') + (inGroup ? ' in' : ''), role: 'option', 'aria-selected': String(on), 'aria-disabled': o.disabled ? 'true' : null }, o.textContent);
      pop.append(row);
      if (o.disabled) return;
      const k = items.length; items.push({ row, idx: o.index, txt: o.textContent.trim().toLowerCase() });
      row.addEventListener('mousemove', () => { if (SEL && SEL.act !== k) selAct(k, false); });
      row.addEventListener('click', () => selPick(k));
    };
    for (const c of sel.children) {
      if (c.tagName === 'OPTGROUP') { pop.append(el('div', { class: 'sel-g', role: 'presentation' }, c.label)); for (const o of c.children) if (o.tagName === 'OPTION') add(o, true); }
      else if (c.tagName === 'OPTION') add(c, false);
    }
    if (!items.length) return;
    document.body.append(pop);
    // sotto il campo; sopra se sotto non c'e' spazio
    const r = sel.getBoundingClientRect(), vh = window.innerHeight, vw = window.innerWidth;
    pop.style.minWidth = Math.round(r.width) + 'px';
    const below = vh - r.bottom - 10, above = r.top - 10, up = below < Math.min(pop.scrollHeight, 220) && above > below;
    pop.style.maxHeight = Math.max(120, Math.min(380, up ? above : below)) + 'px';
    pop.style.left = Math.round(Math.max(8, Math.min(r.left, vw - pop.offsetWidth - 8))) + 'px';
    if (up) { pop.classList.add('up'); pop.style.bottom = Math.round(vh - r.top + 6) + 'px'; } else pop.style.top = Math.round(r.bottom + 6) + 'px';
    sel.classList.add('sel-open');
    SEL = { sel, pop, items, act: 0 };
    const cur = items.findIndex((it) => it.idx === sel.selectedIndex);
    selAct(cur < 0 ? 0 : cur, true);
    // se il campo sparisce (la finestra si chiude da sola) la lista va via con lui
    selMO = new MutationObserver(() => { if (SEL && !SEL.sel.isConnected) selClose(false); });
    selMO.observe(document.body, { childList: true, subtree: true });
  }
  function selKey(e) {
    const k = e.key, n = SEL.items.length;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (k === 'Escape') { stop(); selClose(true); return; }
    if (k === 'Tab') { selClose(false); return; }   // il campo resta attivo: Tab va al campo dopo
    if (k === 'ArrowDown') { stop(); selAct(SEL.act + 1, true); return; }
    if (k === 'ArrowUp') { stop(); if (e.altKey) selPick(SEL.act); else selAct(SEL.act - 1, true); return; }
    if (k === 'Home' || k === 'PageUp') { stop(); selAct(k === 'Home' ? 0 : SEL.act - 8, true); return; }
    if (k === 'End' || k === 'PageDown') { stop(); selAct(k === 'End' ? n - 1 : SEL.act + 8, true); return; }
    if (k === 'Enter' || (k === ' ' && !selTA)) { stop(); selPick(SEL.act); return; }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {   // scrivi le prime lettere per saltare alla voce
      stop();
      const now = Date.now(); selTA = (now - selTAt > 700 ? '' : selTA) + k.toLowerCase(); selTAt = now;
      const from = selTA.length === 1 ? SEL.act + 1 : SEL.act;
      for (let j = 0; j < n; j++) { const q = (from + j) % n; if (SEL.items[q].txt.startsWith(selTA)) { selAct(q, true); break; } }
      setTimeout(() => { if (Date.now() - selTAt >= 700) selTA = ''; }, 720);
      return;
    }
    if (!e.ctrlKey && !e.metaKey) e.preventDefault();   // la lista aperta non cambia il campo con altri tasti
  }
  window.addEventListener('mousedown', (e) => {
    const t = e.target;
    if (SEL && SEL.pop.contains(t)) { e.preventDefault(); return; }   // il campo resta attivo mentre scegli
    if (SEL && t !== SEL.sel) selClose(false);
    if (e.button !== 0 || !selOk(t)) return;
    e.preventDefault();
    if (SEL && SEL.sel === t) { selClose(true); return; }
    t.focus({ preventScroll: true });
    selOpen(t);
  }, true);
  window.addEventListener('keydown', (e) => {
    if (SEL && e.target === SEL.sel) { selKey(e); return; }
    if (!selOk(e.target)) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'F4' || ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey)) { e.preventDefault(); e.stopPropagation(); selOpen(e.target); }
  }, true);
  window.addEventListener('focusout', (e) => { if (SEL && e.target === SEL.sel) selClose(false); }, true);
  window.addEventListener('resize', () => selClose(false));
  window.addEventListener('scroll', (e) => {
    if (SEL && !(e.target instanceof Node && SEL.pop.contains(e.target))) selClose(false);
    // finestre: la riga del titolo prende una linea sottile quando il contenuto scorre sotto
    const m = e.target;
    if (m && m.classList && m.classList.contains('modal')) m.classList.toggle('m-scrolled', m.scrollTop > 2);
  }, true);

  // ---------------------------------------------------------------- telefono: barra in alto, schede in basso, menu che sale dal basso
  // Sul computer resta il menu a sinistra. Sotto i 900 px lo stesso menu (#nav) diventa un foglio che si apre da "Menu".
  const MOBILE = matchMedia('(max-width: 900px)');
  // Home grande in mezzo e Menu in fondo restano fissi; le altre tre schede le sceglie ognuno ("Personalizza la barra" nel Menu,
  // oppure tenendo premuto sulla barra). La scelta resta su questo telefono (localStorage), il database non c'entra.
  // Senza una scelta: Fatturato, Email, Segnalazioni; chi non ha un permesso riceve la sezione dopo nella lista.
  const HOME_T = ['home', 'Home'];
  const TAB_KEY = 'nf.admin.tabs';
  const DEF_T = ['revenue', 'mail', 'reports', 'users', 'overview', 'status'];
  const SHORT_T = { overview: 'Uso', mail: 'Email', team: 'Team', shop: 'Crediti', apis: 'API', leads: 'Lead', fornitori: 'Fornitori' };
  const navText = (b) => (b ? [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() : '');
  function tabChoices() {   // le sezioni che questa persona puo' aprire, nell'ordine del menu
    return [...document.querySelectorAll('#nav .nav-i[data-view]')].map((b) => b.dataset.view)
      .filter((v, i, a) => v !== 'home' && !v.startsWith('app:') && a.indexOf(v) === i && allowed(v))
      .map((v) => [v, SHORT_T[v] || navText(document.querySelector('#nav .nav-i[data-view="' + v + '"]'))]);
  }
  function myTabs() {
    try { const a = JSON.parse(localStorage.getItem(TAB_KEY) || 'null'); return Array.isArray(a) ? a.filter((v) => typeof v === 'string').slice(0, 3) : null; } catch (e) { return null; }
  }
  function tabList(mine) {
    const byId = new Map(tabChoices());
    const own = [...new Set((mine || myTabs() || []).filter((v) => byId.has(v)))];
    const pick = own.slice();
    for (const v of [...DEF_T, ...byId.keys()]) { if (pick.length >= 3) break; if (byId.has(v) && !pick.includes(v)) pick.push(v); }
    const got = pick.slice(0, pick.length >= 3 ? 3 : Math.min(1, pick.length));
    if (!own.length && got.length === 3) { const ri = got.indexOf('reports'); if (ri >= 0 && ri !== 2) { got.splice(ri, 1); got.push('reports'); } }
    const T = got.map((v) => [v, byId.get(v)]);
    return T.length === 3 ? [T[0], T[1], HOME_T, T[2]] : [...T, HOME_T];
  }
  // la finestra per scegliere le schede: anteprima della barra in alto, sezioni da toccare sotto (1 e 2 a sinistra, 3 a destra)
  function tabEditor() {
    setMenu(false); setNtf(false);
    const choices = tabChoices();
    let sel = tabList().map(([v]) => v).filter((v) => v !== HOME_T[0]);
    const prev = el('div', { class: 'tbe-prev', 'aria-hidden': 'true' });
    const grid = el('div', { class: 'tbe-grid' });
    const hint = el('p', { class: 'tbe-hint' });
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    const paint = () => {
      rc(prev, ...tabList(sel.length ? sel : null).map(([v, l]) => el('span', { class: 'tab' + (v === HOME_T[0] ? ' tab-mid' : '') }, el('span', { class: 'tab-i' }, tabIcon(v)), el('span', { class: 'tab-l' }, l))),
        el('span', { class: 'tab' }, el('span', { class: 'tab-i' }, menuIcon()), el('span', { class: 'tab-l' }, 'Menu')));
      rc(grid, ...choices.map(([v, l]) => { const i = sel.indexOf(v), full = sel.length >= 3 && i < 0;
        return el('button', { class: 'tbe-it', type: 'button', 'aria-pressed': String(i >= 0), disabled: full, onclick: () => { if (i >= 0) sel.splice(i, 1); else sel.push(v); paint(); } },
          el('span', { class: 'tbe-ic' }, tabIcon(v)), el('span', { class: 'tbe-l' }, l), el('span', { class: 'tbe-n' }, i >= 0 ? String(i + 1) : '')); }));
      hint.textContent = sel.length < 3 ? (sel.length === 2 ? 'Scegline ancora una.' : 'Scegline ancora ' + (3 - sel.length) + '.') : 'Per cambiarne una, prima toccala per toglierla.';
    };
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, el('div', { class: 'modal shop-modal tbe', role: 'dialog', 'aria-label': 'Personalizza la barra' },
      el('div', { class: 'row' }, el('h2', { class: 'grow' }, 'Personalizza la barra'), el('button', { class: 'btn sm ghost', type: 'button', onclick: close, 'aria-label': 'Chiudi' }, '✕')),
      el('p', { class: 'muted', style: 'margin:0' }, 'Scegli 3 sezioni: le prime due vanno a sinistra della Home, la terza a destra. Vale solo su questo telefono.'),
      prev, hint, grid,
      el('div', { class: 'row tbe-acts' },
        el('button', { class: 'btn ghost', type: 'button', onclick: () => { localStorage.removeItem(TAB_KEY); buildTabs(); close(); toast('Barra come all\'inizio'); } }, 'Ripristina'),
        el('span', { class: 'grow' }),
        el('button', { class: 'btn primary', type: 'button', onclick: () => { localStorage.setItem(TAB_KEY, JSON.stringify(sel)); buildTabs(); close(); toast('Barra salvata'); } }, 'Salva'))));
    document.addEventListener('keydown', esc);
    document.body.append(bg);
    paint();
  }
  function editIcon() {
    const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
    for (const d of ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9']) s.append(svgEl('path', { d }));
    s.append(svgEl('circle', { cx: '15', cy: '7', r: '2' }), svgEl('circle', { cx: '9', cy: '17', r: '2' }));
    return s;
  }
  // le icone delle schede sono le stesse del menu (SVG fisse di index.html)
  const tabIcon = (v) => { const s = document.querySelector('#nav .nav-i[data-view="' + v + '"] svg'); return s ? s.cloneNode(true) : null; };
  function menuIcon() {
    const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
    for (const yy of [6.5, 12, 17.5]) s.append(svgEl('line', { x1: '4', x2: '20', y1: String(yy), y2: String(yy) }));
    return s;
  }
  function setMenu(open) {   // sul telefono "Menu" apre il foglio con tutte le sezioni (buildSheet)
    if (open) { closeAcct(); setNtf(false); buildSheet(); const sh = $('#msheet'); if (sh) sh.scrollTop = 0; }
    document.body.classList.toggle('menu-open', !!open);
    const b = $('#tabMore'); if (b) b.setAttribute('aria-expanded', String(!!open));
  }
  function buildTabs() {
    const bar = $('#tabbar'); if (!bar) return;
    rc(bar, ...tabList().map(([v, l]) => el('button', { class: v === HOME_T[0] ? 'tab tab-mid' : 'tab', type: 'button', 'data-tab': v, onclick: () => { setMenu(false); go(v); } },
      el('span', { class: 'tab-i' }, tabIcon(v), v === 'reports' ? el('span', { class: 'tab-b', id: 'tabBadge', hidden: true }) : null), el('span', { class: 'tab-l' }, l))),
    el('button', { class: 'tab', type: 'button', id: 'tabMore', 'aria-expanded': 'false', 'aria-controls': 'msheet', onclick: () => setMenu(!document.body.classList.contains('menu-open')) },
      el('span', { class: 'tab-i' }, menuIcon()), el('span', { class: 'tab-l' }, 'Menu')));
    paintTabs();
  }
  function paintTabs() {
    const v = S.view;
    document.querySelectorAll('#tabbar .tab[data-tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === v ? 'page' : 'false'));
    const m = $('#tabMore'); if (m) m.classList.toggle('on', !document.querySelector('#tabbar .tab[data-tab="' + v + '"]'));   // aperta una sezione del menu: si accende "Menu"
    const n = S.ov ? +S.ov.reports_new || 0 : 0;
    const bd = $('#tabBadge'); if (bd) { bd.hidden = !n; bd.textContent = n > 99 ? '99+' : String(n); }
  }
  // notifiche: la campanella in alto (barra del telefono, marchio nel menu sul computer) apre l'elenco delle cose da guardare
  function ntfItems() {
    const out = [], ov = S.ov || {}, bad = (ME && +ME.issues) || 0;
    if (bad) out.push({ tone: 'bad', text: bad === 1 ? 'Un servizio non funziona' : bad + ' servizi non funzionano', sub: 'Apri Stato per vedere cosa', view: 'status' });
    if (CAN('reports') && +ov.reports_new) out.push({ tone: 'warn', text: +ov.reports_new === 1 ? '1 segnalazione da decidere' : num(ov.reports_new) + ' segnalazioni da decidere', sub: +ov.reports_queued ? num(ov.reports_queued) + ' già in coda per Claude' : null, view: 'reports' });
    const leads = CAN('yunoly_leads') && S.yl ? (S.yl.leads || []).filter((l) => l.stato === 'nuovo').length : 0;
    if (leads) out.push({ tone: 'info', text: leads === 1 ? '1 lead da gestire' : num(leads) + ' lead da gestire', sub: 'Dai form di yunoly.com', view: 'leads' });
    return out;
  }
  const ntfBtns = () => ['#mbarNtf'].map((q) => $(q)).filter(Boolean);
  function paintNtf() {
    const n = ntfItems().length;
    for (const b of ntfBtns()) {
      const c = b.querySelector('.ntf-c'); if (c) { c.hidden = !n; c.textContent = String(n); }
      b.setAttribute('aria-label', n ? 'Notifiche: ' + n + ' da guardare' : 'Notifiche');
    }
    const box = $('#ntf'); if (box && !box.hidden) fillNtf(box);
  }
  function fillNtf(box) {
    const items = ntfItems();
    const row = (x) => el('button', { class: 'hm-at ' + x.tone, type: 'button', onclick: () => { setNtf(false); setMenu(false); go(x.view); } },
      el('i', { 'aria-hidden': 'true' }), el('span', { class: 'grow' }, el('b', null, x.text), x.sub ? el('small', null, x.sub) : null), chev());
    rc(box, el('div', { class: 'ntf-h' }, el('b', null, 'Notifiche'), (ME && +ME.issues) ? null : el('span', { class: 'ntf-ok' }, el('i'), 'Tutti i servizi funzionano')),
      items.length ? el('div', { class: 'ntf-l' }, ...items.map(row)) : el('p', { class: 'ntf-none' }, 'Niente da guardare adesso.'));
  }
  function setNtf(open) {
    let box = $('#ntf');
    if (!box) { box = el('div', { class: 'ntf', id: 'ntf', role: 'dialog', 'aria-label': 'Notifiche', hidden: true }); document.body.append(box); }
    if (open) { closeAcct(); fillNtf(box); }
    box.hidden = !open;
    for (const b of ntfBtns()) b.setAttribute('aria-expanded', String(!!open));
  }

  // ---------------------------------------------------------------- il tuo profilo: tema, pagina iniziale, cosa vedi nella Home
  // Ognuno sceglie il suo. Resta su questo dispositivo (localStorage 'nf.admin.prefs', letto anche da theme.js): il database non c'entra.
  const PREF_KEY = 'nf.admin.prefs';
  let PREFS = {};
  try { const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); if (p && typeof p === 'object' && !Array.isArray(p)) PREFS = p; } catch (e) { /* */ }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(PREFS)); } catch (e) { /* */ } }
  const DARK = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => PREFS.theme === 'dark' || (PREFS.theme === 'auto' && DARK.matches);
  function applyTheme() {
    const t = isDark() ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#0b0c0e' : '#ffffff');
  }
  DARK.addEventListener('change', () => { if (PREFS.theme === 'auto') applyTheme(); });
  applyTheme();
  function setTheme(t) { PREFS.theme = t; savePrefs(); applyTheme(); }
  const homeHidden = (k) => Array.isArray(PREFS.hide) && PREFS.hide.includes(k);
  const initials = (s) => { const w = String(s || '').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean); return ((w[0] || '?').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase(); };
  const meName = () => (ME && (ME.name || String(ME.email || '').split('@')[0])) || '';
  const meSub = () => (ME ? [ROLE_NAME[ME.role] || ME.role, ME.email].filter(Boolean).join(' · ') : '');
  const avatarMe = () => el('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(meName()));
  function paintMeBtn() { const b = $('#meBtn'); if (b && ME) { b.textContent = initials(meName()); b.title = meName(); } }
  function ico(...ds) {   // icona a tratto, come quelle del menu
    const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    for (const d of ds) s.append(typeof d === 'string' ? svgEl('path', { d }) : svgEl(d[0], d[1]));
    return s;
  }
  const I = {
    sun: () => ico(['circle', { cx: '12', cy: '12', r: '4' }], 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'),
    moon: () => ico('M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'),
    auto: () => ico(['rect', { x: '3', y: '4', width: '18', height: '12', rx: '2' }], 'M8 20h8M12 16v4'),
    user: () => ico(['circle', { cx: '12', cy: '8', r: '4' }], 'M4 21c0-4 3.6-7 8-7s8 3 8 7'),
    search: () => ico(['circle', { cx: '11', cy: '11', r: '7' }], 'm20 20-3.5-3.5'),
    reload: () => ico('M20 11a8 8 0 0 0-14.6-4.5L4 8', 'M4 3v5h5', 'M4 13a8 8 0 0 0 14.6 4.5L20 16', 'M20 21v-5h-5'),
    out: () => ico('M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3', 'M10 17l-5-5 5-5', 'M5 12h11'),
    bar: () => editIcon(),
    inst: () => ico('M12 3v11', 'M7 9.5l5 5 5-5', 'M5 20h14'),
  };
  const THEMES = [['light', 'Chiaro', 'sun'], ['dark', 'Scuro', 'moon'], ['auto', 'Automatico', 'auto']];
  function themePick() {   // tre icone: chiaro, scuro, come il dispositivo
    const box = el('div', { class: 'thp', role: 'radiogroup', 'aria-label': 'Tema' });
    const paint = () => rc(box, ...THEMES.map(([k, l, i]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String((PREFS.theme || 'light') === k), 'aria-label': k === 'auto' ? 'Come il dispositivo' : l, title: k === 'auto' ? 'Come il dispositivo' : l,
      onclick: (e) => { e.stopPropagation(); setTheme(k); paint(); } }, I[i]())));
    paint(); return box;
  }
  function reloadAll() {
    const rl = $('#mbarReload'); if (rl) { rl.classList.add('spin'); setTimeout(() => rl.classList.remove('spin'), 900); }
    $('#reload').click();
  }
  const updText = () => (($('#upd') || {}).textContent || '').replace('Aggiornato alle ', '');

  // menu dell'account: si apre dall'avatar in alto a destra
  function closeAcct() { const m = $('#acct'); if (m) m.remove(); const b = $('#meBtn'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function openAcct() {
    closeAcct(); setNtf(false); setMenu(false);
    const item = (icon, label, fn, extra) => el('button', { class: 'acct-i', type: 'button', role: 'menuitem', onclick: () => { closeAcct(); fn(); } }, icon, el('span', null, label), extra || null);
    const upd = updText();
    const m = el('div', { class: 'acct', id: 'acct', role: 'menu', 'aria-label': 'Il tuo account' },
      el('div', { class: 'acct-h' }, avatarMe(), el('div', null, el('b', null, meName()), el('small', null, meSub()))),
      item(I.user(), 'Il tuo profilo', profileModal),
      MOBILE.matches ? item(I.bar(), 'Personalizza la barra', tabEditor) : null,
      installed() ? null : item(I.inst(), 'Installa l\'app', () => instGuide(false)),
      el('div', { class: 'acct-th' }, el('span', null, 'Tema'), themePick()),
      el('hr'),
      item(I.reload(), 'Aggiorna i dati', reloadAll, upd ? el('small', null, upd) : null),
      item(I.out(), 'Esci', () => $('#logout').click()));
    document.body.append(m);
    const b = $('#meBtn'); if (b) b.setAttribute('aria-expanded', 'true');
    const first = m.querySelector('.acct-i'); if (first) first.focus({ preventScroll: true });
  }

  // la finestra "Il tuo profilo"
  // ---------------------------------------------------------------- installa l'app: guida per iPhone, Android o computer
  // Esce da sola al primo accesso su ogni dispositivo (una volta: localStorage nf.admin.inst), poi resta nel profilo, nel menu
  // dell'account, nel Menu del telefono, nella ricerca e nella schermata di accesso. Su Android e su Chrome / Edge del computer
  // il tasto apre la finestra di installazione del sistema (beforeinstallprompt); su iPhone e iPad si spiega il tasto Condividi.
  const INST_KEY = 'nf.admin.inst';
  let BIP = null, instUI = null;
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const instSeen = () => { try { return !!localStorage.getItem(INST_KEY); } catch (e) { return true; } };
  const instMark = (v) => { try { localStorage.setItem(INST_KEY, v); } catch (e) { /* */ } };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); BIP = e; if (instUI) instUI(); });
  addEventListener('appinstalled', () => { BIP = null; instMark('installed'); if (instUI) instUI(); toast('App installata: la trovi tra le tue app'); });
  function device() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      const inapp = /FBAN|FBAV|Instagram|LinkedInApp|GSA\/|Line\/|TikTok|musical_ly|Snapchat|Twitter/.test(ua);
      return { os: 'ios', ipad: !/iPhone|iPod/.test(ua),
        br: /CriOS/.test(ua) ? 'chrome' : /EdgiOS/.test(ua) ? 'edge' : /FxiOS/.test(ua) ? 'firefox' : !inapp && /Safari\//.test(ua) ? 'safari' : 'inapp' };
    }
    if (/Android/.test(ua)) return { os: 'android', br: /SamsungBrowser/.test(ua) ? 'samsung' : /EdgA\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /; wv\)|FBAN|FBAV|Instagram/.test(ua) ? 'inapp' : 'chrome' };
    const mac = /Macintosh/.test(ua);
    return { os: 'pc', mac, br: /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome' : mac && /Version\/(1[7-9]|[2-9]\d)/.test(ua) ? 'safari' : 'other' };
  }
  const PHONE_OS = () => { const d = device(); return d.os === 'ios' || d.os === 'android'; };
  const IK = {   // i tasti da toccare, disegnati come nel telefono
    share: () => ico('M12 3v12', 'M8 7l4-4 4 4', 'M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1'),
    add: () => ico(['rect', { x: '3', y: '3', width: '18', height: '18', rx: '4' }], 'M12 8v8M8 12h8'),
    kebab: () => ico(['circle', { cx: '12', cy: '5', r: '1' }], ['circle', { cx: '12', cy: '12', r: '1' }], ['circle', { cx: '12', cy: '19', r: '1' }]),
    dots: () => ico(['circle', { cx: '5', cy: '12', r: '1' }], ['circle', { cx: '12', cy: '12', r: '1' }], ['circle', { cx: '19', cy: '12', r: '1' }]),
    menu: () => ico('M4 6h16M4 12h16M4 18h16'),
    pc: () => ico(['rect', { x: '3', y: '4', width: '18', height: '12', rx: '2' }], 'M8 20h8M12 16v4', 'M12 7v5M9.5 9.5 12 12l2.5-2.5'),
  };
  const key = (icon, label) => el('span', { class: 'inst-k' }, icon || null, label || null);
  const copyLink = () => { const u = location.origin + '/'; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Link copiato'), () => toast(u)); };
  function instSteps(tab, d) {
    const S2 = (...li) => el('ol', { class: 'inst-steps' }, ...li.filter(Boolean).map((x) => el('li', null, el('span', null, ...x))));
    const login = ['Apri Yunoly dalla schermata Home ed entra con Google e il codice: l\'app installata ha un accesso suo.'];
    if (tab === 'ios') {
      const br = d.os === 'ios' ? d.br : 'safari', ipad = d.os === 'ios' && d.ipad;
      const out = [];
      if (br === 'inapp') out.push(el('div', { class: 'inst-note warn' }, el('b', null, 'Da qui non si installa.'), ' Apri questa pagina in Safari e segui i passi.',
        el('button', { class: 'btn sm', type: 'button', onclick: copyLink }, 'Copia il link')));
      const first = br === 'chrome' ? ['Tocca ', key(IK.share(), 'Condividi'), ' nella barra dell\'indirizzo, in alto a destra.']
        : br === 'edge' || br === 'firefox' ? ['Apri il menu ', key(br === 'edge' ? IK.dots() : IK.menu()), ' e tocca ', key(IK.share(), 'Condividi'), '.']
          : ipad ? ['Tocca ', key(IK.share(), 'Condividi'), ' in alto a destra, accanto all\'indirizzo.']
            : ['Tocca ', key(IK.share(), 'Condividi'), ' nella barra di Safari. Se non lo vedi, tocca prima ', key(IK.dots()), ' in basso.'];
      out.push(S2(first, ['Scorri e tocca ', key(IK.add(), 'Aggiungi alla schermata Home')],
        ['Tocca ', el('b', null, 'Aggiungi'), '. Se vedi “Apri come app web”, lascialo acceso.'], login));
      return out;
    }
    if (tab === 'android') {
      const br = d.os === 'android' ? d.br : 'chrome';
      const out = [];
      if (br === 'inapp') out.push(el('div', { class: 'inst-note warn' }, el('b', null, 'Da qui non si installa.'), ' Apri questa pagina in Chrome e segui i passi.',
        el('button', { class: 'btn sm', type: 'button', onclick: copyLink }, 'Copia il link')));
      const steps = br === 'samsung' ? [['Tocca ', key(IK.menu()), ' in basso a destra.'], ['Tocca ', el('b', null, 'Aggiungi pagina a'), ', poi ', el('b', null, 'Schermata Home'), '.']]
        : br === 'edge' ? [['Tocca ', key(IK.dots()), ' in basso.'], ['Tocca ', el('b', null, 'Aggiungi al telefono'), '.']]
          : br === 'firefox' ? [['Tocca ', key(IK.kebab()), ' in alto a destra.'], ['Tocca ', el('b', null, 'Installa'), ' oppure ', el('b', null, 'Aggiungi a schermata Home'), '.']]
            : [['Tocca ', key(IK.kebab()), ' in alto a destra.'], ['Tocca ', el('b', null, 'Aggiungi a schermata Home'), ' (o ', el('b', null, 'Installa app'), '), poi ', el('b', null, 'Installa'), '.']];
      out.push(S2(...steps, ['Trovi Yunoly tra le app e nella schermata Home: si apre a tutto schermo.']));
      return out;
    }
    const br = d.os === 'pc' ? d.br : 'chrome';
    if (br === 'firefox' || br === 'other') return [el('div', { class: 'inst-note' }, 'Questo browser non installa le web app sul computer. Apri il pannello con Chrome, Edge o Safari (Mac) e torna qui.')];
    if (br === 'safari') return [S2(['Nella barra dei menu in alto clicca ', el('b', null, 'File'), ' e poi ', el('b', null, 'Aggiungi al Dock'), '.'], ['Clicca ', el('b', null, 'Aggiungi'), ': Yunoly si apre dal Dock in una finestra sua.'])];
    if (br === 'edge') return [S2(['Clicca ', key(IK.dots()), ' in alto a destra, poi ', el('b', null, 'App'), '.'], ['Clicca ', el('b', null, 'Installa questo sito come app'), ' e conferma.'])];
    return [S2(['Clicca ', key(IK.pc()), ' a destra nella barra dell\'indirizzo.'], ['Se non c\'è: menu ', key(IK.kebab()), ', poi ', el('b', null, 'Trasmetti, salva e condividi'), ' e ', el('b', null, 'Installa pagina come app'), '.'],
      ['Clicca ', el('b', null, 'Installa'), ': Yunoly si apre in una finestra sua, come un programma.'])];
  }
  function instGuide(first) {
    closeAcct(); setMenu(false); setNtf(false);
    const d = device();
    let tab = d.os;
    const TABS = [['ios', 'iPhone e iPad'], ['android', 'Android'], ['pc', 'Computer']];
    const seg = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Dispositivo' });
    const box = el('div', { class: 'inst-body' });
    const paint = () => {
      rc(seg, ...TABS.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(tab === k), 'aria-pressed': String(tab === k), onclick: () => { tab = k; paint(); } }, l)));
      if (installed()) { rc(box, el('div', { class: 'inst-note ok' }, el('b', null, 'Stai già usando l\'app installata.'), ' Non devi fare altro.')); return; }
      const native = BIP && tab === (d.os === 'pc' ? 'pc' : d.os) ? el('button', { class: 'btn primary inst-go', type: 'button', onclick: async () => {
        const ev = BIP; if (!ev) return;
        try { await ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') { BIP = null; instMark('installed'); close(); } } catch (e) { /* */ }
      } }, tab === 'pc' ? 'Installa sul computer' : 'Installa Yunoly') : null;
      rc(box, native, native ? el('p', { class: 'inst-or' }, 'Oppure dal menu del browser:') : null, ...instSteps(tab, d));
    };
    const close = stModal(first ? 'Installa Yunoly' : 'Installa l\'app', [
      el('div', { class: 'inst-top' }, el('img', { src: '/icons/icon-192.png', alt: '' }),
        el('div', null, el('b', null, PHONE_OS() || tab !== 'pc' ? 'Yunoly sul telefono, come un\'app' : 'Yunoly sul computer, come un programma'),
          el('small', null, PHONE_OS() || tab !== 'pc' ? 'Si apre a tutto schermo con un tocco, senza cercare il sito. Ci vuole un minuto.' : 'Si apre in una finestra sua con un clic, senza cercare il sito. Ci vuole un minuto.'))),
      seg, box,
      first ? el('p', { class: 'prof-note' }, 'La guida resta in Il tuo profilo, se ti serve dopo.') : null,
    ], (cl) => [el('button', { class: first ? 'btn' : 'btn primary', type: 'button', onclick: cl }, first ? 'Più tardi' : 'Chiudi')], 'inst');
    // chiusa in qualsiasi modo (pulsante, Esc, clic fuori), non riparte da sola su questo dispositivo
    const bg = document.querySelector('.modal.inst') && document.querySelector('.modal.inst').parentElement;
    if (bg) new MutationObserver((m, o) => { if (!bg.isConnected) { o.disconnect(); instUI = null; if (!instSeen()) instMark('seen'); } }).observe(document.body, { childList: true });
    instUI = paint; paint();
  }
  function maybeFirstInstall() {   // al primo accesso: telefono sempre, computer solo se si puo' installare
    if (installed() || instSeen() || document.querySelector('.modal-bg')) return;
    if (PHONE_OS() || MOBILE.matches) { instGuide(true); return; }
    const d = device();
    if (d.br === 'safari' || BIP) { instGuide(true); return; }
    let n = 0; const t = setInterval(() => { n++; if (BIP && !instSeen() && !document.querySelector('.modal-bg')) { clearInterval(t); instGuide(true); } else if (n > 8) clearInterval(t); }, 500);
  }
  function instRow(close) {   // la riga del profilo
    const pc = !PHONE_OS() && !MOBILE.matches;
    return el('div', { class: 'prof-inst' }, el('img', { src: '/icons/icon-192.png', alt: '' }),
      el('span', null, el('b', null, pc ? 'Yunoly sul computer' : 'Yunoly sul telefono'),
        el('small', null, installed() ? 'La stai usando come app' : pc ? 'Si apre in una finestra sua, come un programma' : 'Si apre a tutto schermo dalla schermata Home')),
      installed() ? el('span', { class: 'pill done' }, 'Installata')
        : el('button', { class: 'btn primary sm', type: 'button', onclick: () => { close(); instGuide(false); } }, 'Installa'));
  }

  // ---------------------------------------------------------------- versione nuova: il pannello si aggiorna da solo
  // L'app installata non va mai riscaricata: e' un collegamento al sito. Ma iOS la tiene viva in sottofondo (riaprendola non
  // ricarica) e GitHub Pages tiene index.html fino a 10 minuti. Qui si confrontano i numeri ?v= dei file caricati con quelli
  // dell'index online: all'apertura e quando torni sull'app, se c'e' una versione nuova, la pagina si ricarica da sola (con un
  // indirizzo sempre diverso, cosi' niente copie vecchie); se stai scrivendo o hai una finestra aperta compare "Aggiorna".
  const verOf = (list) => list.map((u) => /^\/?([\w.-]+\.(?:js|css))\?v=(\d+)$/.exec(u)).filter(Boolean).map((m) => m[1] + '=' + m[2]).sort().join('&');
  // letto a pagina caricata: i file dopo studio.js (posta.js) mentre gira questo codice non sono ancora nella pagina,
  // e senza di loro i numeri sembrerebbero sempre diversi da quelli online (un ricaricamento a ogni apertura)
  let MY_VER = '';
  const myVer = () => { if (!MY_VER && document.readyState !== 'loading') MY_VER = verOf([...document.querySelectorAll('script[src*="?v="], link[href*="?v="]')].map((e) => e.getAttribute('src') || e.getAttribute('href'))); return MY_VER; };
  const NV_KEY = 'nf.admin.nv';
  (function cleanUrl() {   // dopo il ricaricamento l'indirizzo torna pulito
    const q = new URLSearchParams(location.search); if (!q.has('nv')) return;
    q.delete('nv'); const s = q.toString();
    try { history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) { /* */ }
  })();
  let verNew = '', verAt = 0, hiddenAt = 0;
  async function verCheck() {
    if (!myVer()) return '';
    if (verNew || Date.now() - verAt < 5 * 60e3) return verNew;   // al massimo un controllo ogni 5 minuti
    verAt = Date.now();
    try {
      const r = await fetch('/?nv=' + Date.now(), { cache: 'no-store', credentials: 'omit' });
      if (!r.ok) return '';
      const html = await r.text();
      const v = verOf([...html.matchAll(/(?:src|href)="([^"]+\?v=\d+)"/g)].map((m) => m[1]));
      if (v && v !== myVer()) verNew = v;
    } catch (e) { /* senza rete: si riprova al prossimo giro */ }
    return verNew;
  }
  const verBusy = () => {   // non si ricarica sotto le mani: finestre aperte, campi in uso, ritorno dal login con Google
    const a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
    if (document.querySelector('.modal-bg, .drawer-bg, .cmdk-bg, #acct') || document.body.classList.contains('menu-open') || document.body.classList.contains('no-ptr')) return true;   // no-ptr: chat degli Agenti a tutto schermo
    const n = $('#ntf'); if (n && !n.hidden) return true;
    const c = document.querySelector('.gate-code'); if (c && c.value) return true;
    return /[?&](code|error)=/.test(location.search);
  };
  function verGo() { try { sessionStorage.setItem(NV_KEY, verNew); } catch (e) { /* */ } location.replace(location.pathname + '?nv=' + Date.now() + location.hash); }
  function verPill() {
    if ($('#verPill')) return;
    document.body.append(el('div', { class: 'ver-pill', id: 'verPill', role: 'status' }, el('span', null, 'C\'è una versione nuova del pannello'),
      el('button', { class: 'btn primary sm', type: 'button', onclick: verGo }, 'Aggiorna')));
  }
  async function verMaybe(auto) {
    const v = await verCheck(); if (!v) return;
    let tried = ''; try { tried = sessionStorage.getItem(NV_KEY) || ''; } catch (e) { /* */ }
    if (auto && tried !== v && !verBusy()) { verGo(); return; }   // una volta sola per versione: niente giri infiniti
    verPill();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    const back = hiddenAt && Date.now() - hiddenAt > 1500; hiddenAt = 0;
    if (back) verMaybe(true);   // tornato sull'app (o sulla scheda): controlla, se non l'ha fatto negli ultimi 5 minuti
  });
  addEventListener('pageshow', (e) => { if (e.persisted) { verAt = 0; verMaybe(true); } });
  setInterval(() => { if (document.visibilityState === 'visible') verMaybe(false); }, 5 * 60e3);
  setTimeout(() => verMaybe(true), 1500);   // appena aperto: se la pagina arrivava da una copia vecchia, si ricarica subito

  // ---------------------------------------------------------------- telefono: trascina in basso per aggiornare
  // Nell'app installata non c'e' il "tira giu' per aggiornare" del browser: qui lo facciamo noi. Dalla cima della pagina, tirando
  // giu' esce la rotella; oltre la soglia, lasciando, si ricaricano i dati della pagina aperta (come "Aggiorna i dati") e si
  // controlla anche se c'e' una versione nuova del pannello. Non parte con una finestra, il Menu o le notifiche aperte.
  const PTR_GO = 70, PTR_MAX = 118;
  let ptrY0 = null, ptrX0 = 0, ptrPull = 0, ptrBusy = false, ptrEl = null;
  function ptrBlocked(t) {
    if (!MOBILE.matches || ptrBusy || !ME || window.scrollY > 0) return true;
    const app = document.querySelector('.app'); if (!app || app.hidden) return true;
    if (document.querySelector('.modal-bg, .drawer-bg, .cmdk-bg, #acct') || document.body.classList.contains('menu-open') || document.body.classList.contains('no-ptr')) return true;   // no-ptr: chat degli Agenti a tutto schermo
    const n = $('#ntf'); if (n && !n.hidden) return true;
    for (let x = t; x && x !== document.body; x = x.parentElement) if (x.scrollTop > 0) return true;   // dentro un riquadro gia' scorso
    return false;
  }
  function ptrPaint(state) {
    if (!ptrEl) { ptrEl = el('div', { class: 'ptr', id: 'ptr', 'aria-hidden': 'true' }, I.reload()); document.body.append(ptrEl); }
    ptrEl.className = 'ptr' + (state ? ' ' + state : ptrPull >= PTR_GO ? ' ready' : '');
    const ic = ptrEl.firstChild;
    if (state) { ptrEl.style.transform = ''; ptrEl.style.opacity = ''; ic.style.transform = ''; return; }
    ptrEl.style.transform = 'translate(-50%, ' + Math.round(ptrPull - 52) + 'px)';
    ptrEl.style.opacity = String(Math.min(1, ptrPull / 34));
    ic.style.transform = 'rotate(' + Math.round(ptrPull * 3) + 'deg)';
  }
  async function ptrRefresh() {
    ptrBusy = true; ptrPaint('busy');
    const t0 = Date.now();
    try { S.rdet = {}; await load(S.view, true); } catch (e) { /* l'errore lo mostra la pagina */ }
    await new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - t0))));   // la rotella si vede almeno un attimo
    ptrBusy = false; ptrPull = 0; ptrPaint('done');
    if (S.err) toast('Non riesco ad aggiornare: controlla la connessione');
    verAt = 0; verMaybe(true);
  }
  document.addEventListener('touchstart', (e) => {
    ptrY0 = null;
    if (e.touches.length !== 1 || ptrBlocked(e.target)) return;
    ptrY0 = e.touches[0].clientY; ptrX0 = e.touches[0].clientX; ptrPull = 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (ptrY0 == null) return;
    const t = e.touches[0], dy = t.clientY - ptrY0, dx = t.clientX - ptrX0;
    if (!ptrPull && (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0)) { if (dy < 0 || Math.abs(dx) > 8) ptrY0 = null; return; }
    const was = ptrPull >= PTR_GO;
    ptrPull = Math.min(PTR_MAX, Math.max(0, dy * 0.55));
    if (!was && ptrPull >= PTR_GO && navigator.vibrate) navigator.vibrate(8);
    if (e.cancelable) e.preventDefault();   // niente rimbalzo della pagina mentre si tira
    ptrPaint();
  }, { passive: false });
  const ptrEnd = () => {
    if (ptrY0 == null) return; ptrY0 = null;
    if (ptrPull >= PTR_GO) ptrRefresh(); else if (ptrPull > 0) { ptrPull = 0; ptrPaint('reset'); }
  };
  document.addEventListener('touchend', ptrEnd, { passive: true });
  document.addEventListener('touchcancel', ptrEnd, { passive: true });

  function profileModal() {
    closeAcct(); setMenu(false); setNtf(false);
    const themeSeg = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Tema' });
    const paintTheme = () => rc(themeSeg, ...THEMES.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String((PREFS.theme || 'light') === k), 'aria-pressed': String((PREFS.theme || 'light') === k),
      onclick: () => { setTheme(k); paintTheme(); } }, l)));
    paintTheme();
    const starts = [['', 'L\'ultima pagina aperta'], ['home', 'Home'], ...tabChoices()];
    const chips = el('div', { class: 'prof-chips', role: 'radiogroup', 'aria-label': 'Pagina iniziale' });
    const paintChips = () => rc(chips, ...starts.map(([v, l]) => el('button', { class: 'prof-chip', type: 'button', role: 'radio', 'aria-checked': String((PREFS.start || '') === v),
      onclick: () => { if (v) PREFS.start = v; else delete PREFS.start; savePrefs(); paintChips(); } }, l)));
    paintChips();
    const BLOCKS = [['hero', 'NoonFrame in grande', 'Entrate al mese, abbonati, obiettivo'], ['sales', 'Vendite', 'Nuovi abbonamenti, rinnovi, ricariche'],
      ['people', 'Persone', 'Iscritti, uso dell\'app, visite al sito'], ['partners', 'Le tue app', 'Le altre app che creiamo, oltre a NoonFrame']];
    const list = el('div', { class: 'prof-list' });
    const paintList = () => rc(list, ...BLOCKS.filter(([k]) => k !== 'sales' || CAN('money')).map(([k, l, sub]) => el('button', { class: 'tgl', type: 'button', role: 'switch', 'aria-checked': String(!homeHidden(k)),
      onclick: () => { const h = new Set(PREFS.hide || []); if (h.has(k)) h.delete(k); else h.add(k); PREFS.hide = [...h]; savePrefs(); paintList(); if (S.view === 'home') render(); } },
      el('span', null, l, el('small', null, sub)), el('i', { 'aria-hidden': 'true' }))));
    paintList();
    const close = stModal('Il tuo profilo', [
      el('div', { class: 'prof-h' }, avatarMe(), el('div', { style: 'min-width:0' }, el('b', null, meName()), el('small', null, meSub()))),
      el('section', { class: 'prof-s' }, el('h3', null, 'App'), instRow(() => close())),
      el('section', { class: 'prof-s' }, el('h3', null, 'Tema'), themeSeg),
      el('section', { class: 'prof-s' }, el('h3', null, 'Quando apri il pannello'), chips),
      el('section', { class: 'prof-s' }, el('h3', null, 'Nella tua Home'), list),
      MOBILE.matches ? el('section', { class: 'prof-s' }, el('h3', null, 'Barra in basso'),
        el('button', { class: 'btn', type: 'button', style: 'justify-self:start', onclick: () => { close(); tabEditor(); } }, editIcon(), 'Personalizza la barra')) : null,
      el('p', { class: 'prof-note' }, 'Le tue scelte valgono su questo dispositivo.'),
    ], (cl) => [el('button', { class: 'btn primary', type: 'button', onclick: cl }, 'Fatto')], 'prof');
  }

  // ---------------------------------------------------------------- ricerca (Ctrl K): sezioni, persone, azioni, tutto da tastiera
  let cmdkOpen = false;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function palette() {
    if (cmdkOpen || !ME || MOBILE.matches) return; cmdkOpen = true;   // sul telefono niente ricerca (dic 2026)
    closeAcct(); setNtf(false); setMenu(false);
    const canU = CAN('users');
    const input = el('input', { type: 'text', placeholder: canU ? 'Cerca una sezione, una persona o un\'azione' : 'Cerca una sezione o un\'azione', 'aria-label': 'Cerca',
      autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cmdkList' });
    const list = el('div', { class: 'cmdk-l', id: 'cmdkList', role: 'listbox' });
    let items = [], sel = 0, askedUsers = false;
    const iconOf = (v) => { const b = document.querySelector('#nav .nav-i[data-view="' + v + '"]'); const s = b && b.querySelector('svg, .app-mk'); return s ? s.cloneNode(true) : null; };
    const sections = () => [...document.querySelectorAll('#nav .nav-i[data-view]')].map((b) => [b.dataset.view, navText(b)])
      .filter(([v], i, a) => allowed(v) && a.findIndex((x) => x[0] === v) === i);
    const actions = () => [
      ['Aggiorna i dati', I.reload(), reloadAll],
      ['Il tuo profilo', I.user(), profileModal],
      isDark() ? ['Passa al tema chiaro', I.sun(), () => setTheme('light')] : ['Passa al tema scuro', I.moon(), () => setTheme('dark')],
      MOBILE.matches ? ['Personalizza la barra', I.bar(), tabEditor] : null,
      installed() ? null : ['Installa l\'app', I.inst(), () => instGuide(false)],
      ['Esci', I.out(), () => $('#logout').click()],
    ].filter(Boolean);
    const mark = () => {
      list.querySelectorAll('.cmdk-it[id]').forEach((b) => b.setAttribute('aria-selected', String(b.id === 'cmdk-' + sel)));
      const cur = $('#cmdk-' + sel, list); if (cur) { cur.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', cur.id); }
    };
    const pick = (i) => { const x = items[i]; if (!x) return; close(); x.run(); };
    const paint = () => {
      const raw = input.value.trim(), q = norm(raw), hit = (s) => !q || norm(s).includes(q);
      const out = [];
      const secs = sections().filter(([, l]) => hit(l));
      if (secs.length) out.push(['Sezioni', secs.map(([v, l]) => ({ label: l, icon: iconOf(v), sub: v === S.view ? 'Aperta ora' : null, run: () => go(v) }))]);
      if (canU && q.length >= 2) {
        if (!S.users && !askedUsers) { askedUsers = true; sql('users', { limit: 2000 }).then((r) => { S.users = r; if (cmdkOpen) paint(); }).catch(() => { /* */ }); }
        const us = Array.isArray(S.users) ? S.users.filter((u) => norm(u.name).includes(q) || norm(u.email).includes(q)).slice(0, 6) : null;
        if (us && us.length) out.push(['Persone', us.map((u) => ({ label: u.name || u.email, icon: avatar(u), sub: u.name ? u.email : null, run: () => openUser(u.id) }))]);
        else if (!us) out.push(['Persone', [{ label: 'Cerco tra gli utenti…', icon: I.search(), wait: true }]]);
      }
      const acts = actions().filter(([l]) => hit(l));
      if (acts.length) out.push(['Azioni', acts.map(([l, icon, run]) => ({ label: l, icon, run }))]);
      items = out.flatMap(([, xs]) => xs).filter((x) => !x.wait);
      sel = Math.min(sel, Math.max(0, items.length - 1));
      let n = 0;
      rc(list, ...(out.length ? out.flatMap(([title, xs]) => [el('div', { class: 'cmdk-sec' }, title), ...xs.map((x) => {
        const i = x.wait ? -1 : n++;
        return el('button', { class: 'cmdk-it', type: 'button', role: 'option', id: i >= 0 ? 'cmdk-' + i : null, 'aria-selected': String(i === sel), disabled: !!x.wait, tabindex: '-1',
          onmousemove: () => { if (i >= 0 && sel !== i) { sel = i; mark(); } }, onclick: () => pick(i) }, x.icon, el('span', { class: 'cmdk-t' }, x.label), x.sub ? el('small', null, x.sub) : null);
      })]) : [el('p', { class: 'cmdk-none' }, 'Nessun risultato per “' + raw + '”.')]));
      mark();
    };
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; mark(); } return; }
      if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
    };
    const close = () => { cmdkOpen = false; bg.remove(); document.removeEventListener('keydown', key, true); };
    input.addEventListener('input', () => { sel = 0; paint(); });
    const bg = el('div', { class: 'cmdk-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'cmdk', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Cerca' },
        el('div', { class: 'cmdk-in' }, I.search(), input, el('kbd', null, 'Esc')),
        list,
        el('div', { class: 'cmdk-f' }, el('span', null, el('kbd', null, '↑'), el('kbd', null, '↓'), 'per scegliere'), el('span', null, el('kbd', null, 'Invio'), 'per aprire'))));
    document.addEventListener('keydown', key, true);
    document.body.append(bg);
    paint();
    setTimeout(() => input.focus(), 0);
  }

  // ---------------------------------------------------------------- telefono: il foglio "Menu"
  // Si costruisce dal menu del computer (#nav) ogni volta che si apre: stesse sezioni, stessi permessi, in gruppi.
  function buildSheet() {
    let sh = $('#msheet');
    if (!sh) { sh = el('div', { class: 'msheet', id: 'msheet', role: 'dialog', 'aria-label': 'Menu' }); document.body.append(sh); }
    if (!ME) return;
    const groups = []; let g = { hd: null, rows: [] };
    // un gruppo per riquadro (.nav-g, titolo .nav-t: Yunoly, NoonFrame, Le tue app); i reparti dentro un'app (.nav-h) restano nello stesso gruppo
    for (const x of document.querySelectorAll('#nav .nav-t, #nav .nav-h, #nav .nav-i')) {
      if (x.classList.contains('nav-h') && x.parentElement.querySelector(':scope > .nav-t')) continue;
      if (x.classList.contains('nav-t') || x.classList.contains('nav-h')) { if (g.rows.length) groups.push(g); g = { hd: x, rows: [] }; continue; }
      const v = x.dataset.view; if (x.hidden || !v || v === 'home' || !allowed(v)) continue;
      const bd = x.querySelector('.badge'), n = bd && !bd.hidden ? bd.textContent : '';
      const ic = x.querySelector('svg, .app-mk');
      g.rows.push(el('button', { class: 'ms-row', type: 'button', 'aria-current': v === S.view ? 'page' : 'false', onclick: () => { setMenu(false); go(v); } },
        ic ? ic.cloneNode(true) : null, el('span', { class: 'ms-l' }, navText(x)), n ? el('span', { class: 'ms-n' + (bd.classList.contains('bad') ? ' bad' : '') }, n) : null, chev()));
    }
    if (g.rows.length) groups.push(g);
    const title = (hd) => { if (!hd) return null; const img = hd.querySelector('img'); return el('h3', null, img ? img.cloneNode(true) : null, navText(hd)); };
    const upd = updText();
    rc(sh, el('div', { class: 'ms-grab', 'aria-hidden': 'true' }),
      el('button', { class: 'ms-me', type: 'button', onclick: profileModal }, avatarMe(), el('span', null, el('b', null, meName()), el('small', null, 'Il tuo profilo · ' + (ROLE_NAME[ME.role] || ME.role))), chev()),
      ...groups.map((x) => el('section', { class: 'ms-g' }, title(x.hd), el('div', { class: 'ms-list' }, ...x.rows))),
      el('section', { class: 'ms-g' }, el('div', { class: 'ms-list' },
        el('button', { class: 'ms-row', type: 'button', onclick: tabEditor }, editIcon(), el('span', { class: 'ms-l' }, 'Personalizza la barra'), chev()),
        installed() ? null : el('button', { class: 'ms-row', type: 'button', onclick: () => instGuide(false) }, I.inst(), el('span', { class: 'ms-l' }, 'Installa l\'app'), chev()),
        el('button', { class: 'ms-row', type: 'button', onclick: () => { setMenu(false); reloadAll(); toast('Aggiorno i dati…'); } }, I.reload(), el('span', { class: 'ms-l' }, 'Aggiorna i dati'), upd ? el('span', { class: 'ms-n' }, upd) : null),
        el('button', { class: 'ms-row danger', type: 'button', onclick: () => { setMenu(false); $('#logout').click(); } }, I.out(), el('span', { class: 'ms-l' }, 'Esci')))));
  }

  let shellReady = false;
  function setupShell() {
    buildTabs();
    paintNtf();
    if (shellReady) return; shellReady = true;
    for (const b of ntfBtns()) b.addEventListener('click', (e) => { e.stopPropagation(); const box = $('#ntf'); setMenu(false); setNtf(!box || box.hidden); });
    // barra in alto: marchio = Home, ricerca (anche con Ctrl K / ⌘ K), account dall'avatar
    const on = (q, fn) => { const x = $(q); if (x) x.addEventListener('click', fn); };
    on('#mbarHome', () => go('home'));
    on('#mbarSearch', palette);
    on('#meBtn', (e) => { e.stopPropagation(); if ($('#acct')) closeAcct(); else openAcct(); });
    if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) { const k = $('#mbarKey'); if (k) k.textContent = '⌘ K'; }
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K') && !$('.app').hidden) { e.preventDefault(); palette(); }
      if (e.key === 'Escape' && $('#acct')) { closeAcct(); const b = $('#meBtn'); if (b) b.focus(); }
    });
    document.addEventListener('click', (e) => { const m = $('#acct'); if (m && !m.contains(e.target)) closeAcct(); });
    const bar = $('#tabbar');
    if (bar) {   // tenendo premuto sulla barra si apre la stessa finestra
      let t = 0, long = false, x0 = 0, y0 = 0;
      const stop = () => { clearTimeout(t); t = 0; };
      bar.addEventListener('pointerdown', (e) => { long = false; stop(); x0 = e.clientX; y0 = e.clientY; t = setTimeout(() => { long = true; t = 0; if (navigator.vibrate) navigator.vibrate(10); tabEditor(); }, 550); });
      bar.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) stop(); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) bar.addEventListener(ev, stop);
      bar.addEventListener('click', (e) => { if (long) { e.stopPropagation(); e.preventDefault(); long = false; } }, true);
      bar.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    document.addEventListener('click', (e) => { const box = $('#ntf'); if (box && !box.hidden && !box.contains(e.target)) setNtf(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNtf(false); });
    const bg = $('#navBg'); if (bg) bg.addEventListener('click', () => setMenu(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) setMenu(false); });
    on('#mbarReload', reloadAll);
    MOBILE.addEventListener('change', () => setMenu(false));
  }

  // ---------------------------------------------------------------- Home: Panoramica e Oggi insieme
  // NoonFrame in grande, le vendite (nuovi abbonamenti, rinnovi, ricariche: da Stripe, come il Fatturato), le persone del periodo.
  function chev() {
    const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'chev', 'aria-hidden': 'true' });
    s.append(svgEl('path', { d: 'M9 6l6 6-6 6' })); return s;
  }
  let finBusy = false;
  async function finLoad() {   // i pagamenti da Stripe arrivano dopo il resto: la Home non li aspetta
    if (finBusy) return; finBusy = true;
    try { S.fin = await loadFin(); S.finErr = null; } catch (e) { S.finErr = explain(e); }
    finBusy = false;
    if (S.view === 'home') render();
  }
  async function setPer(k) {
    S.tper = k; S.today = null; render();
    if (allowed('today')) { try { S.today = await sql('today', { period: k }); } catch (e) { S.todayErr = explain(e); } }
    if (S.view === 'home') render();
  }
  function renderHome(main) {
    S.tper = S.tper || 'today';
    const seg = allowed('today') || CAN('money') ? el('div', { class: 'seg' }, ...TPER.map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(S.tper === k), onclick: () => setPer(k) }, l))) : null;
    const add = CAN('apps') ? el('button', { class: 'btn hm-add', type: 'button', onclick: () => appModal(null) }, '+ App') : null;
    const body = el('div', { class: 'body' });
    const day = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    SUB.Home = day.charAt(0).toUpperCase() + day.slice(1);   // come Astral: sotto il titolo solo la data di oggi
    const hd = head('Home', seg, add); hd.classList.add('hm-hd');   // sul telefono il titolo c'e' gia' nella scheda: resta solo il periodo
    rc(main, hd, body);
    if (S.err) { rc(body, el('div', { class: 'err' }, S.err)); return; }
    const D = S.st; if (!D) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const apps = shown(D.apps);
    const own = apps.filter((a) => a.source === 'interno'), others = apps.filter((a) => a.source !== 'interno');
    const showP = others.length && !homeHidden('partners');
    const none = homeHidden('hero') && (homeHidden('sales') || !CAN('money')) && homeHidden('people') && !showP;
    rc(body, el('div', { class: 'ov hm' },
      D.see ? sumRow(apps) : null,
      ...(homeHidden('hero') ? [] : own.map((a) => heroCard(a, D))),
      homeHidden('sales') ? null : salesSec(),
      homeHidden('people') ? null : peopleSec(),
      none ? el('div', { class: 'st-empty' }, el('b', null, 'La tua Home è vuota'), el('p', null, 'Hai nascosto tutti i riquadri.'),
        el('button', { class: 'btn', type: 'button', onclick: profileModal }, 'Scegli cosa vedere')) : null,
      showP ? el('section', { class: 'hm-sec' }, el('div', { class: 'hm-sec-h' }, el('h2', { class: 'td-h' }, 'Le tue app')), el('div', { class: 'st-apps' }, ...others.map((a) => appCard(a, D)))) : null,
      D.see ? null : el('p', { class: 'st-note' }, 'I numeri delle app li vede chi ha il permesso "Numeri".')));
  }
  const perLabel = () => ({ today: 'oggi', 7: 'negli ultimi 7 giorni', 30: 'negli ultimi 30 giorni' })[S.tper] || '';
  const secHead = (title, link, view) => el('div', { class: 'hm-sec-h' }, el('h2', { class: 'td-h' }, title), view && allowed(view) ? el('button', { class: 'linkish', type: 'button', onclick: () => go(view) }, link) : null);
  // vendite: ogni abbonamento pagato e' "nuovo" la prima volta per quella persona, poi "rinnovo"
  const TAG = { new: 'Nuovo', renew: 'Rinnovo', pack: 'Ricarica', other: 'Altro' };
  function salesOf(F) {
    const seen = new Set();
    return (F.rows || []).filter((r) => r.kind === 'sale').slice().sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((r) => {
      let t = /crediti$/.test(r.what || '') ? 'pack' : 'other';
      if (r.sub) { const k = r.uid || r.id; t = seen.has(k) ? 'renew' : 'new'; seen.add(k); }
      return { ...r, t };
    });
  }
  function salesSec() {
    if (!CAN('money')) return null;
    const F = S.fin;
    if (!F) return el('section', { class: 'hm-sec' }, secHead('Vendite ' + perLabel()), el('div', { class: 'card hm-wait' }, S.finErr || 'Leggo i pagamenti da Stripe…'));
    const all = salesOf(F), since = finSince(S.tper);
    const per = all.filter((r) => romeDay(r.at) >= since);
    const of = (t) => per.filter((r) => r.t === t), tot = (a) => a.reduce((x, r) => x + (+r.gross || 0), 0);
    const P = new Map((F.people || []).map((p) => [p.id, p]));
    const who = (r) => { const p = r.uid && P.get(r.uid); return p ? (p.name || p.email) : 'Sconosciuto'; };
    const kpi = (cls, n, label, sum, none) => el('div', { class: 'kpi td-k hm-k ' + cls }, el('b', null, num(n)), el('span', null, label), el('small', null, n ? eur(sum) : none));
    const last = all.slice(-6).reverse();
    return el('section', { class: 'hm-sec' }, secHead('Vendite ' + perLabel(), 'Fatturato', 'revenue'),
      el('div', { class: 'hm-cash' }, el('span', null, 'Incassato ' + perLabel()), el('b', null, eur(tot(per))), el('small', null, num(per.length) + (per.length === 1 ? ' pagamento' : ' pagamenti'))),
      el('div', { class: 'kpis hm-kpis3' }, kpi('new', of('new').length, 'Nuovi abbonamenti', tot(of('new')), 'nessuno'), kpi('renew', of('renew').length, 'Rinnovi', tot(of('renew')), 'nessuno'), kpi('pack', of('pack').length, 'Ricariche', tot(of('pack')), 'nessuna')),
      last.length ? el('div', { class: 'card hm-sales' }, el('h3', null, 'Ultime vendite'),
        ...last.map((r) => el(r.uid && CAN('users') ? 'button' : 'div', { class: 'hm-sale', type: r.uid && CAN('users') ? 'button' : null, onclick: r.uid && CAN('users') ? () => openUser(r.uid) : null },
          el('span', { class: 'hm-tag ' + r.t }, TAG[r.t]),
          el('span', { class: 'hm-sale-w' }, el('b', null, who(r)), el('small', null, (r.what || '').split(' · ')[0] + ' · ' + when(r.at) + (r.refunded ? ' · rimborsato' : ''))),
          el('b', { class: 'hm-sale-e' + (r.refunded ? ' off' : '') }, eur(r.gross))))) : null);
  }
  // persone e uso nel periodo (dalla lettura di "Oggi"); senza quel permesso, i numeri di adesso
  function peopleSec() {
    const T = S.today;
    if (!allowed('today')) return nowTiles();
    if (!T) return el('section', { class: 'hm-sec' }, secHead('Persone ' + perLabel()), el('div', { class: 'card hm-wait' }, S.todayErr || 'Caricamento…'));
    const prev = (TPER.find((x) => x[0] === S.tper) || TPER[0])[2];
    const cmp = (now, before) => { const d = (+now || 0) - (+before || 0); return el('small', { class: 'td-cmp ' + (d > 0 ? 'td-up' : d < 0 ? 'td-dn' : '') }, (d > 0 ? '+' : '') + num(d) + ' rispetto a ' + prev); };
    const tile = (v, label, sub, view) => { const can = view && allowed(view);
      return el(can ? 'button' : 'div', { class: 'kpi td-k' + (can ? ' td-go' : ''), type: can ? 'button' : null, onclick: can ? () => go(view) : null }, el('b', null, num(v)), el('span', null, label), sub || null); };
    return el('section', { class: 'hm-sec' }, secHead('Persone ' + perLabel(), 'Tutti gli utenti', 'users'),
      el('div', { class: 'kpis' },
        tile(T.signups, 'Nuovi iscritti', cmp(T.signups, T.signups_prev), 'users'),
        tile(T.active, 'Hanno usato l\'app', cmp(T.active, T.active_prev)),
        tile(T.visits, 'Visite al sito', T.live_now ? el('small', { class: 'td-live' }, el('i'), num(T.live_now) + ' sul sito adesso') : cmp(T.visits, T.visits_prev)),
        tile(T.exports, 'Video esportati', el('small', null, num((+T.clips_app || 0) + (+T.clips_web || 0)) + ' ricerche di clip')),
        tile(T.credits_used, 'Crediti AI usati', el('small', null, 'su ' + num(T.users_total) + ' utenti in tutto'), 'money'),
        tile(T.reports_new, 'Segnalazioni nuove', el('small', null, T.reports_todo ? num(T.reports_todo) + ' da decidere' : 'nessuna da decidere'), 'reports')));
  }
  // somma delle app: solo quando ce n'e' piu' di una con i numeri
  function sumRow(apps) {
    const withK = apps.filter((a) => a.k); if (withK.length < 2) return null;
    const sum = (k) => withK.reduce((s, a) => s + (+a.k[k] || 0), 0);
    const per = (k, f) => withK.filter((a) => a.k[k] != null).map((a) => a.name + ' ' + f(a.k[k])).join(', ');
    const kpi = (v, label, sub) => el('div', { class: 'kpi td-k' }, el('b', null, v), el('span', null, label), sub ? el('small', null, sub) : null);
    return el('div', { class: 'st-sum hm-sum' }, kpi(eurS(sum('mrr')), 'Entrate al mese, tutte le app', per('mrr', geur)), kpi(num(sum('users')), 'Utenti, tutte le app', per('users', num)));
  }
  // la scheda grande di NoonFrame: entrate al mese con l'andamento, abbonati, utenti e prossimo obiettivo
  function heroCard(a, D) {
    const k = a.k, pv = a.prev || {};
    const top = el('div', { class: 'hm-hero-h' }, appMark(a, 'lg'), el('div', { class: 'grow' }, el('b', null, a.name), a.tagline ? el('small', null, a.tagline) : null));
    if (!D.see || !k) return el('section', { class: 'card hm-hero', style: '--ac:' + a.color }, top,
      el('p', { class: 'muted', style: 'margin:0' }, D.see ? 'Ancora nessun numero.' : 'I numeri li vede chi ha il permesso "Numeri".'));
    const series = (a.series || []).filter((r) => r.mrr != null).map((r) => ({ d: String(r.d).slice(0, 10), v: +r.mrr }));
    const dm = pctDelta(k.mrr, pv.mrr);
    const g = nextGoal(a.goals, k.mrr);
    const stat = (key, label) => (k[key] == null ? null : el('div', null, el('b', null, fmtM(key, k[key])), el('span', null, label), deltaEl(pctDelta(k[key], pv[key]))));
    return el('section', { class: 'card hm-hero', style: '--ac:' + a.color },
      top,
      el('div', { class: 'hm-mrr' }, el('span', null, 'Entrate al mese'), el('div', { class: 'hm-mrr-v' }, el('b', null, money(k.mrr)), deltaEl(dm, 'in 30 giorni'))),
      series.length > 1 ? lineChart(series.slice(-90), { color: a.color, money: true, h: MOBILE.matches ? 150 : 230, name: 'Entrate al mese', label: 'Entrate al mese di ' + a.name + ' giorno per giorno' }) : null,
      el('div', { class: 'hm-stats' }, stat('subs', 'Abbonati'), stat('users', 'Utenti'), stat('new_users', 'Nuovi in 30 giorni'), stat('revenue', 'Incassi in 30 giorni')),
      g ? goalBar(g, k.mrr, a.color) : null,
      el('div', { class: 'st-foot' }, srcText(a, k)));
  }
  // i numeri di adesso (dalla stessa lettura di "Uso dell'app"): ogni riquadro apre la sezione giusta
  function nowTiles() {
    const o = S.ov; if (!o) return null;
    const tile = (v, label, sub, view) => {
      const can = view && allowed(view);
      return el(can ? 'button' : 'div', { class: 'kpi td-k' + (can ? ' td-go' : ''), type: can ? 'button' : null, onclick: can ? () => go(view) : null }, el('b', null, num(v)), el('span', null, label), sub ? el('small', null, sub) : null);
    };
    return el('section', { class: 'hm-sec' },
      el('div', { class: 'hm-sec-h' }, el('h2', { class: 'td-h' }, 'NoonFrame adesso')),
      el('div', { class: 'kpis' },
        tile(o.new_today, 'Nuovi iscritti oggi', num(o.new_7d) + ' negli ultimi 7 giorni', 'users'),
        tile(o.active_1d, 'Attivi nelle ultime 24 ore', num(o.active_7d) + ' negli ultimi 7 giorni', 'overview'),
        tile(o.active_30d, 'Attivi in 30 giorni', 'hanno aperto l\'app', 'overview'),
        tile(o.exports_7d, 'Video esportati', 'negli ultimi 7 giorni', 'overview')));
  }
  function appCard(a, D) {
    const k = a.k, pv = a.prev;
    const kids = [el('div', { class: 'st-app-h' }, appMark(a), el('div', null, el('b', null, a.name), a.tagline ? el('small', null, a.tagline) : null))];
    if (!D.see) { kids.push(el('div', { class: 'st-foot' }, 'Apri per vedere la pagina dell\'app')); }
    else if (!k) {
      kids.push(el('div', { class: 'st-empty', style: 'padding:14px' }, el('b', null, 'Ancora nessun numero'),
        el('p', { style: 'font-size:12.5px' }, a.source === 'api' ? 'La chiave per il server dell\'app c\'è: i numeri arrivano al primo invio.' : 'Scrivili a mano o collega il server dell\'app dalla sua pagina.')));
    } else {
      const series = (a.series || []).filter((r) => r.mrr != null).map((r) => +r.mrr);
      const dm = pv ? pctDelta(k.mrr, pv.mrr) : null;
      kids.push(el('div', { class: 'st-bigw' }, el('div', { class: 'st-big' }, el('b', null, money(k.mrr)), el('span', null, 'al mese')),
        dm != null ? deltaEl(dm, 'rispetto a 30 giorni fa') : null));
      kids.push(el('div', { class: 'st-trio' },
        el('div', null, el('b', null, fmtM('subs', k.subs)), el('span', null, 'Abbonati')),
        el('div', null, el('b', null, fmtM('users', k.users)), el('span', null, 'Utenti')),
        el('div', null, el('b', null, fmtM('new_users', k.new_users)), el('span', null, 'Nuovi in 30 giorni'))));
      if (series.length > 1) kids.push(spark(series.slice(-60), a.color, 260, 34));
      const g = nextGoal(a.goals, k.mrr);
      if (g) kids.push(goalBar(g, k.mrr, a.color));
      kids.push(el('div', { class: 'st-foot' }, srcText(a, k)));
    }
    return el('button', { class: 'st-app', type: 'button', style: '--ac:' + a.color, onclick: () => go('app:' + a.id) }, ...kids);
  }
  const nextGoal = (goals, mrr) => { const gs = (goals || []).filter((g) => +g.mrr > 0).sort((x, y) => x.mrr - y.mrr); return gs.find((g) => (+mrr || 0) < +g.mrr) || null; };
  function goalBar(g, mrr, color) {
    const p = Math.max(0, Math.min(100, (+mrr || 0) / g.mrr * 100));
    return el('div', { class: 'st-goal', style: '--ac:' + color },
      el('div', { class: 'gh' }, el('span', null, 'Prossimo obiettivo'), el('b', null, eurS(g.mrr) + (g.label ? ' · ' + g.label : '')), el('em', null, (p < 1 && p > 0 ? '<1' : Math.floor(p)) + '%')),
      el('div', { class: 'st-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(g.mrr), 'aria-valuenow': String(+mrr || 0), 'aria-label': 'MRR verso ' + eurS(g.mrr) }, el('i', { style: 'width:' + p + '%' })));
  }
  function srcText(a, k) {
    if (a.source === 'interno') return 'Dal database di NoonFrame, in tempo reale';
    if (!k) return '';
    const d = k.d ? 'dato del ' + longDay(k.d) : '';
    return (k.src === 'api' ? 'Dal server dell\'app' : 'Scritto a mano') + (d ? ', ' + d : '');
  }

  // ---------------------------------------------------------------- pagina di un'app nostra (NoonFrame ha il suo gruppo nel menu)
  function renderApp(main) {
    const id = S.view.slice(4);
    const D = S.appd[id];
    const a = (D && D.app) || appOf(id);
    if (!a) { rc(main, head('App'), el('div', { class: 'body' }, S.err ? el('div', { class: 'err' }, S.err) : el('div', { class: 'loading' }, 'Caricamento…'))); return; }
    const edit = D && D.can_edit;
    const btns = [];
    if (edit && a.source !== 'interno') {
      btns.push(el('button', { class: 'btn primary', type: 'button', onclick: () => metricsModal(a, D, null) }, 'Scrivi i numeri'));
      btns.push(el('button', { class: 'btn', type: 'button', onclick: () => connModal(a, D) }, a.source === 'api' ? 'Server collegato' : 'Collega il server'));
    }
    if (edit) btns.push(el('button', { class: 'btn ghost', type: 'button', onclick: () => appModal(D.app) }, 'Modifica'));
    const hdr = el('div', { class: 'head st-apphead', style: '--ac:' + a.color },
      el('div', { class: 'ttl' }, el('div', { class: 'st-ah' }, appMark(a, 'lg'), el('h1', null, a.name)),
        el('p', null, [a.tagline, a.site ? a.site.replace(/^https:\/\//, '') : null].filter(Boolean).join(' — '))), ...btns);
    const body = el('div', { class: 'body' });
    rc(main, hdr, body);
    if (S.err) { rc(body, el('div', { class: 'err' }, S.err)); return; }
    if (!D) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    if (a.source === 'interno') { renderNoonFrame(body, a); return; }
    renderOwn(body, a, D);
  }
  function latestBy(rows) {
    const out = {}, at = {};
    for (const [k] of APP_M) for (let i = rows.length - 1; i >= 0; i--) if (rows[i][k] != null) { out[k] = +rows[i][k]; at[k] = rows[i].d; break; }
    return { k: out, at };
  }
  function prevBy(rows, at) {
    const out = {};
    for (const [k] of APP_M) { if (!at[k]) continue; const cut = addDays(at[k], -25); for (let i = rows.length - 1; i >= 0; i--) if (rows[i].d <= cut && rows[i][k] != null) { out[k] = +rows[i][k]; break; } }
    return out;
  }
  function kpiRow(k, prev, color, at, lastDay) {
    const tile = (key, label) => {
      const p = prev && prev[key] != null ? pctDelta(k[key], prev[key]) : null;
      const old = at && at[key] && lastDay && at[key] !== lastDay ? 'al ' + longDay(at[key]) : null;
      return el('div', { class: 'kpi' }, el('b', null, fmtM(key, k[key])), el('span', null, label), p != null || old ? el('small', null, p != null ? deltaEl(p, 'in 30 giorni') : null, p != null && old ? ' · ' : null, old) : null);
    };
    return el('div', { class: 'kpis st-kpis', style: '--ac:' + color },
      tile('mrr', 'Entrate al mese (MRR)'), tile('subs', 'Abbonati'), k.trials != null ? tile('trials', 'In prova') : null, tile('users', 'Utenti'),
      k.active != null ? tile('active', 'Attivi in 30 giorni') : null, tile('new_users', 'Nuovi in 30 giorni'), tile('revenue', 'Incassi in 30 giorni'));
  }
  // si arriva qui solo da un vecchio link (app:noonframe): i suoi strumenti ora stanno nel gruppo NoonFrame del menu
  function renderNoonFrame(body, a) {
    const st = S.st && (S.st.apps || []).find((x) => x.id === a.id);
    rc(body, el('div', { class: 'ov' },
      st && st.k ? kpiRow(st.k, st.prev, a.color) : null,
      CAN('launch') ? growthBox() : null,
      el('p', { class: 'st-note' }, 'I numeri di NoonFrame arrivano dal suo database, senza gli account del team e di prova.')));
  }
  function renderOwn(body, a, D) {
    const rows = D.rows || [];
    const last = rows[rows.length - 1] || null;
    const L = latestBy(rows), prev = prevBy(rows, L.at);
    const conn = connCard(a, D);
    if (!rows.length) {
      rc(body, el('div', { class: 'ov' },
        el('div', { class: 'st-empty' }, el('b', null, 'Ancora nessun numero di ' + a.name),
          el('p', null, D.can_edit ? 'Puoi scriverli a mano (MRR, abbonati, utenti) quando li hai, oppure collegare il server dell\'app: una chiamata al giorno e i grafici si riempiono da soli.' : 'Quando qualcuno del team scrive i numeri o collega il server dell\'app, qui compaiono MRR, abbonati e utenti.'),
          D.can_edit ? el('div', { class: 'row' }, el('button', { class: 'btn primary', type: 'button', onclick: () => metricsModal(a, D, null) }, 'Scrivi i primi numeri'),
            el('button', { class: 'btn', type: 'button', onclick: () => connModal(a, D) }, 'Collega il server')) : null),
        goalsCard(a, D, null), conn));
      return;
    }
    S.apm = S.apm || {};
    const avail = APP_M.filter(([k]) => rows.some((r) => r[k] != null));
    let m = S.apm[a.id] && avail.some((x) => x[0] === S.apm[a.id]) ? S.apm[a.id] : (avail[0] || APP_M[0])[0];
    const chartBox = el('section', { class: 'card st-chartcard', style: '--ac:' + a.color });
    const paint = () => {
      const M = APP_M.find((x) => x[0] === m);
      const pts = rows.filter((r) => r[m] != null).map((r) => ({ d: r.d, v: +r[m], note: r.src === 'api' ? 'dal server' : 'a mano' }));
      const g = m === 'mrr' ? nextGoal(D.app.goals, L.k.mrr) : null;
      const tabs = el('div', { class: 'st-tabs', role: 'tablist' }, ...avail.map(([k, l]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === m), onclick: () => { m = k; S.apm[a.id] = k; paint(); } }, l)));
      const lastPt = pts[pts.length - 1];
      rc(chartBox, el('div', { class: 'row gr-head' }, el('h2', { class: 'grow', style: 'margin:0' }, 'Andamento'), el('span', { class: 'muted', style: 'font-size:12px' }, pts.length + (pts.length === 1 ? ' dato' : ' dati'))),
        tabs,
        el('div', { class: 'gr-big' }, el('b', null, lastPt ? (M[3] ? eurS(lastPt.v) : num(lastPt.v)) : '—'), el('small', { class: 'muted' }, M[2] + (lastPt ? ' · al ' + longDay(lastPt.d) : ''))),
        pts.length ? lineChart(pts, { color: a.color, money: M[3], name: M[1], label: M[2] + ' di ' + a.name, goal: g ? { v: +g.mrr, label: 'Obiettivo ' + eurS(g.mrr) + (g.label ? ' (' + g.label + ')' : '') } : null })
          : el('p', { class: 'muted' }, 'Nessun dato per questo numero.'),
        pts.length === 1 ? el('p', { class: 'st-note' }, 'Con il prossimo dato compare la linea.') : null);
    };
    paint();
    const tbl = el('div', { class: 'tblwrap gr-tbl st-tblw' }, el('table', { class: 'tbl st-tbl' },
      el('thead', null, el('tr', null, el('th', null, 'Giorno'), ...APP_M.map(([k, l]) => el('th', { class: 'num' + (k === 'trials' || k === 'active' ? ' hide-m' : '') }, l)), el('th', null, 'Da'))),
      el('tbody', null, ...rows.slice().reverse().map((r) => el('tr', { class: D.can_edit ? 'ed' : '', title: D.can_edit ? 'Modifica' : null, onclick: D.can_edit ? () => metricsModal(a, D, r) : null },
        el('td', null, longDay(r.d)), ...APP_M.map(([k]) => el('td', { class: 'num' + (k === 'trials' || k === 'active' ? ' hide-m' : '') }, fmtM(k, r[k]))),
        el('td', null, el('span', { class: 'st-src' + (r.src === 'api' ? ' api' : '') }, r.src === 'api' ? 'server' : 'a mano')))))));
    rc(body, el('div', { class: 'ov' },
      kpiRow(L.k, prev, a.color, L.at, last.d),
      el('p', { class: 'st-note', style: 'margin-top:-8px' }, 'Ultimo dato del ' + longDay(last.d) + (last.src === 'api' ? ', arrivato dal server dell\'app.' : ', scritto a mano.')),
      chartBox,
      goalsCard(a, D, L.k),
      el('section', { class: 'card' }, el('h2', null, 'Tutti i dati', D.can_edit ? el('span', { class: 'muted', style: 'font-weight:500;font-size:12px' }, 'Clicca una riga per correggerla') : null), tbl),
      conn));
  }
  function goalsCard(a, D, last) {
    const gs = ((D.app && D.app.goals) || []).filter((g) => +g.mrr > 0);
    if (!D.can_own || !gs.length) return null;
    const mrr = last ? +last.mrr || 0 : 0;
    return el('section', { class: 'card' }, el('h2', null, 'Obiettivi'),
      el('div', { style: 'display:grid;gap:12px' }, ...gs.map((g) => {
        const done = mrr >= +g.mrr, p = Math.max(0, Math.min(100, mrr / g.mrr * 100));
        return el('div', { class: 'st-goal', style: '--ac:' + a.color },
          el('div', { class: 'gh' }, el('b', null, eurS(g.mrr) + ' di MRR'), el('span', null, g.label || ''), done ? el('span', { class: 'pill done', style: 'margin-left:auto' }, 'Raggiunto') : el('em', null, (p < 1 && p > 0 ? '<1' : Math.floor(p)) + '%')),
          el('div', { class: 'st-bar' }, el('i', { style: 'width:' + p + '%' })));
      })),
      el('p', { class: 'st-note', style: 'margin-top:10px' }, 'Lo vedi solo tu. Gli obiettivi si cambiano da "Modifica".'));
  }
  function connCard(a, D) {
    if (!D.can_edit) return null;
    const ap = D.app;
    const state = ap.source === 'api'
      ? el('div', { class: 'st-state ' + (ap.last_push ? 'ok' : 'wait') }, el('i'), el('span', null, ap.last_push ? 'Collegato: l\'ultimo invio dal server è arrivato ' + when(ap.last_push) + '.' : 'La chiave c\'è (finisce con …' + ap.token_hint + '), ma dal server non è ancora arrivato niente.'))
      : el('div', { class: 'st-state' }, el('i'), el('span', null, 'Per ora i numeri si scrivono a mano.'));
    return el('section', { class: 'card st-conn' }, el('h2', { style: 'margin:0' }, 'Da dove arrivano i numeri'), state,
      el('p', { class: 'st-note' }, 'Con la chiave il server dell\'app manda ogni giorno MRR, abbonati e utenti a questo pannello: niente accessi al suo database, solo i numeri.'),
      el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => connModal(a, D) }, ap.source === 'api' ? 'Istruzioni e chiave' : 'Collega il server')));
  }
  async function reloadApp(id) { try { S.appd[id] = await sql('app', { id }); S.st = null; S.err = null; } catch (e) { toast(explain(e)); } if (S.view === 'app:' + id) render(); }

  function metricsModal(a, D, row) {
    const today = D.today, isNew = !row;
    const rowOf = (d) => (D.rows || []).find((r) => r.d === d) || null;
    const base = row || rowOf(today) || {};
    const last = (D.rows || []).slice(-1)[0] || {};
    const day = inp({ type: 'date', value: base.d || today, max: today });
    const box = {};
    const fields = APP_M.map(([k, l, hint, isMoney]) => {
      box[k] = inp({ inputmode: 'decimal', value: inVal(base[k], isMoney), placeholder: last[k] != null ? 'ultimo: ' + (isMoney ? String(last[k]).replace('.', ',') : num(last[k])) : '' });
      return fld(l + (isMoney ? ' (€)' : ''), box[k], hint);
    });
    // cambiando giorno si vedono i numeri già salvati per quel giorno (si modificano, non si cancellano)
    day.addEventListener('change', () => { if (row) return; const r = rowOf(day.value) || {}; APP_M.forEach(([k, , , isMoney]) => { box[k].value = inVal(r[k], isMoney); }); });
    stModal(isNew ? 'Numeri di ' + a.name : 'Dato del ' + longDay(row.d), [
      el('p', { class: 'muted', style: 'margin:0;font-size:13px' }, 'Scrivi quelli che hai, gli altri lasciali vuoti. Vale come foto di quel giorno: puoi scrivere "12.500" o "12,5k".'),
      el('div', { class: 'st-fields' }, fld('Giorno', day), el('span'), ...fields),
    ], (close) => [
      !isNew ? btnArm('Cancella il dato', 'Conferma: cancella', async () => { await sql('app_save', { op: 'metrics_remove', id: a.id, day: row.d }); close(); toast('Dato cancellato'); reloadApp(a.id); }) : null,
      el('button', { class: 'btn', type: 'button', onclick: close }, 'Annulla'),
      el('button', { class: 'btn primary', type: 'button', onclick: async (e) => { const bt = e.currentTarget;
        const arg = { op: 'metrics', id: a.id, day: day.value };
        let bad = null, any = false;
        for (const [k, l, , isMoney] of APP_M) { const r = parseN(box[k].value, isMoney); box[k].classList.toggle('bad', !r.ok); if (!r.ok) bad = bad || l; else { arg[k] = r.v == null ? '' : String(r.v); if (r.v != null) any = true; } }
        if (bad) { toast('Controlla il numero: ' + bad); return; }
        if (!any) { toast('Scrivi almeno un numero'); return; }
        if (!isNew && row.d !== day.value && (D.rows || []).some((r) => r.d === day.value)) { if (!(await askOk('Per quel giorno c\'è già un dato. Lo sostituisco?', { ok: 'Sostituisci' }))) return; }
        bt.disabled = true;
        try {
          await sql('app_save', arg);
          if (!isNew && row.d !== day.value) await sql('app_save', { op: 'metrics_remove', id: a.id, day: row.d });
          close(); toast('Numeri salvati'); reloadApp(a.id);
        } catch (er) { toast(explain(er)); bt.disabled = false; }
      } }, 'Salva'),
    ], 'narrow');
    (isNew ? box.mrr : day).focus();
  }

  function devText(a, token) {
    return 'Per vedere i numeri di ' + a.name + ' nel pannello basta una chiamata al giorno dal server dell\'app (va bene un cron alle 6 di mattina).\n\n'
      + 'URL: ' + PUSH_URL + '\n'
      + 'Header: apikey: ' + SB_KEY + '\n'
      + 'Header: Content-Type: application/json\n\n'
      + 'Corpo (tutti i campi sono facoltativi tranne token, valori in euro):\n'
      + '{\n  "token": "' + (token || 'LA_CHIAVE_CHE_TI_MANDO_A_PARTE') + '",\n  "data": {\n'
      + '    "mrr": 262.50,        // entrate ricorrenti al mese (abbonamenti attivi, mensili + annuali/12)\n'
      + '    "subs": 33,           // abbonamenti attivi a pagamento\n'
      + '    "trials": 4,          // prove gratuite attive\n'
      + '    "users": 1420,        // utenti totali registrati\n'
      + '    "active": 610,        // utenti attivi negli ultimi 30 giorni\n'
      + '    "new_users": 180,     // nuovi utenti negli ultimi 30 giorni\n'
      + '    "revenue": 300.00     // incassi lordi degli ultimi 30 giorni\n'
      + '  }\n}\n\n'
      + 'Se mandate due volte nello stesso giorno, vale l\'ultima. Per un giorno passato aggiungete "day": "2026-10-20" dentro data.\n'
      + 'Se usate RevenueCat potete prendere MRR, abbonamenti, prove, incassi, nuovi clienti e clienti attivi da GET https://api.revenuecat.com/v2/projects/{project_id}/metrics/overview?currency=EUR (permesso charts_metrics:overview:read).\n'
      + 'La chiave serve solo a mandare questi numeri: non dà accesso a nient\'altro.';
  }
  function connModal(a, D) {
    const ap = D.app;
    let token = null;
    const tokBox = el('div');
    const curl = () => 'curl -X POST \'' + PUSH_URL + '\' \\\n  -H \'apikey: ' + SB_KEY + '\' \\\n  -H \'Content-Type: application/json\' \\\n  -d \'{"token":"' + (token || 'nfm_…') + '","data":{"mrr":262.5,"subs":33,"users":1420}}\'';
    const code = el('pre', { class: 'st-code' }, curl());
    const paintTok = () => {
      rc(tokBox, token
        ? el('div', { style: 'display:grid;gap:8px' }, el('div', { class: 'st-state ok' }, el('i'), el('span', null, 'Ecco la chiave. Copiala adesso: per sicurezza non si può rivedere, se la perdi se ne crea una nuova.')),
          el('div', { class: 'st-key' }, token), el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => copy(token, 'Chiave copiata') }, 'Copia la chiave'),
            el('button', { class: 'btn', type: 'button', onclick: () => copy(devText(a, token), 'Istruzioni copiate: mandale allo sviluppatore') }, 'Copia le istruzioni per lo sviluppatore')))
        : ap.source === 'api'
          ? el('div', { class: 'st-state ' + (ap.last_push ? 'ok' : 'wait') }, el('i'), el('span', null, 'Chiave attiva (finisce con …' + ap.token_hint + ', creata ' + when(ap.token_at) + '). ' + (ap.last_push ? 'Ultimo invio ' + when(ap.last_push) + '.' : 'Ancora nessun invio.')))
          : el('div', { class: 'st-state' }, el('i'), el('span', null, 'Nessuna chiave: per ora i numeri si scrivono a mano.')));
      code.textContent = curl();
    };
    paintTok();
    const mk = el('button', { class: 'btn primary', type: 'button', onclick: async (e) => { const bt = e.currentTarget;
      if (ap.source === 'api' && !(await askOk('Quella di prima smette subito di funzionare.', { title: 'Creo una chiave nuova?', ok: 'Crea la chiave' }))) return;
      bt.disabled = true;
      try { const r = await sql('app_save', { op: 'token', id: a.id }); token = r.token; ap.source = 'api'; ap.token_hint = r.token_hint; ap.token_at = r.token_at; paintTok(); mk.textContent = 'Crea una chiave nuova'; S.appd[a.id] = null; S.st = null; }
      catch (er) { toast(explain(er)); }
      bt.disabled = false;
    } }, ap.source === 'api' ? 'Crea una chiave nuova' : 'Crea la chiave');
    stModal('Collega il server di ' + a.name, [
      el('p', { style: 'margin:0;color:var(--text2)' }, 'Il server dell\'app manda i numeri una volta al giorno con una chiave che crei qui. La chiave serve solo a scrivere i numeri di ' + a.name + ': non apre nient\'altro del pannello.'),
      tokBox,
      el('div', { class: 'row' }, mk, el('button', { class: 'btn', type: 'button', onclick: () => copy(devText(a, token), 'Istruzioni copiate: la chiave mandala a parte') }, 'Copia le istruzioni (senza chiave)')),
      el('details', { class: 'box', style: 'margin:0' }, el('summary', null, 'Esempio per lo sviluppatore'), code),
    ], (close) => [
      ap.source === 'api' ? btnArm('Togli la chiave', 'Conferma: togli', async () => { await sql('app_save', { op: 'token_revoke', id: a.id }); close(); toast('Chiave tolta: si torna a scrivere a mano'); reloadApp(a.id); }) : null,
      el('button', { class: 'btn', type: 'button', onclick: () => { close(); reloadApp(a.id); } }, 'Fatto'),
    ]);
  }

  function appModal(app) {
    const isNew = !app, own = CAN('founders');
    app = app || { name: '', kind: 'nostra', tagline: '', site: '', color: APP_COLORS[((S.apps || []).length) % APP_COLORS.length][0], stake: '', goals: [] };
    const name = inp({ value: app.name, maxlength: '60', placeholder: 'Nome dell\'app' });
    // da dicembre 2026 le app sono solo nostre: niente scelta del tipo; le vecchie app partner tengono il loro tipo e la loro quota
    const kind = app.kind === 'partner' ? 'partner' : 'nostra';
    const tag = inp({ value: app.tagline || '', maxlength: '140', placeholder: 'Cosa fa, in una riga' });
    const site = inp({ type: 'url', value: app.site || '', maxlength: '300', placeholder: 'https://…' });
    const cur = String(app.color || '').toUpperCase();
    const sw = el('div', { class: 'st-sw', role: 'radiogroup', 'aria-label': 'Colore dell\'app' }, ...APP_COLORS.map(([c, l], i) =>
      el('label', { title: l }, el('input', { type: 'radio', name: 'appcol', value: c, checked: cur === c || (!APP_COLORS.some((x) => x[0] === cur) && i === 0), 'aria-label': l }), el('span', { style: '--sc:' + c }))));
    const goalsBox = el('div', { class: 'st-goals' });
    const goalRow = (g) => {
      const v = inp({ inputmode: 'decimal', value: g && g.mrr ? String(g.mrr) : '', placeholder: 'MRR (€)', style: 'width:120px' });
      const l = inp({ value: (g && g.label) || '', maxlength: '60', placeholder: 'Nome del traguardo (facoltativo)', style: 'flex:1' });
      const r = el('div', { class: 'row' }, v, l, el('button', { class: 'iconbtn', type: 'button', title: 'Togli', 'aria-label': 'Togli obiettivo', onclick: () => r.remove() }, '×'));
      r._v = v; r._l = l; return r;
    };
    (app.goals || []).forEach((g) => goalsBox.append(goalRow(g)));
    const kids = [
      fld('Nome', name),
      fld('Descrizione', tag), fld('Sito', site, 'Facoltativo'), fld('Colore', sw, 'Lo usano i grafici e il menu. I colori sono scelti per restare distinguibili tra loro.'),
    ];
    if (own) kids.push(el('div', { class: 'fld' }, el('span', null, 'Obiettivi di MRR'), goalsBox,
      el('button', { class: 'btn sm', type: 'button', style: 'align-self:flex-start', onclick: () => goalsBox.append(goalRow(null)) }, '+ Obiettivo'),
      el('small', { class: 'muted' }, 'Compaiono come traguardi nella pagina dell\'app e nella Home. Li vedi solo tu.')));
    stModal(isNew ? 'Nuova app' : 'Modifica ' + app.name, kids, (close) => [
      !isNew && app.id !== 'noonframe' ? btnArm('Togli l\'app', 'Conferma: togli', async () => {
        await sql('app_save', { op: 'app_remove', id: app.id, title: app.name }); close(); toast('App tolta'); S.st = null; delete S.appd[app.id]; await navApps(true); go('home');
      }) : null,
      el('button', { class: 'btn', type: 'button', onclick: close }, 'Annulla'),
      el('button', { class: 'btn primary', type: 'button', onclick: async (e) => { const bt = e.currentTarget;
        const arg = { op: 'app', id: isNew ? null : app.id, name: name.value.trim(), kind, tagline: tag.value.trim(), site: site.value.trim(), color: (sw.querySelector('input:checked') || {}).value, title: name.value.trim() };
        if (!arg.name) { toast('Scrivi il nome'); name.focus(); return; }
        if (own) {
          arg.stake = app.stake || '';   // il server la riscrive: si manda quella che c'è
          const goals = []; let bad = false;
          goalsBox.querySelectorAll('.row').forEach((r) => { const p = parseN(r._v.value, true); if (!p.ok || (r._v.value.trim() && !p.v)) bad = true; else if (p.v) goals.push({ mrr: p.v, label: r._l.value.trim() }); });
          if (bad) { toast('Controlla gli importi degli obiettivi'); return; }
          arg.goals = goals;
        }
        bt.disabled = true;
        try {
          const r = await sql('app_save', arg);
          close(); toast(isNew ? 'App aggiunta' : 'App salvata');
          S.st = null; S.appd[r.id] = null; await navApps(true);
          if (isNew) go('app:' + r.id); else if (S.view === 'app:' + r.id) load(S.view, true); else render();
        } catch (er) { toast(explain(er)); bt.disabled = false; }
      } }, isNew ? 'Aggiungi' : 'Salva'),
    ], 'narrow');
    name.focus();
  }

  // ---------------------------------------------------------------- Lead dal sito yunoly.com (permesso yunoly_leads)
  const LEAD_T = { investitore: ['Investitore', 'queued'], founder: ['Founder', 'try'], creator: ['Creator', 'new'], contatto: ['Contatto', 'no'] };
  const LEAD_S = { nuovo: ['Da gestire', 'new'], contattato: ['Contattato', 'done'], archiviato: ['Archiviato', 'no'] };
  const LEAD_F = [['ruolo', 'Chi è'], ['ticket', 'Ticket indicativo'], ['fonte', 'Come ci ha conosciuto'], ['telefono', 'Telefono'], ['linkedin', 'LinkedIn'],
    ['app_link', 'Link dell\'app'], ['handle', 'Profilo social'], ['follower', 'Follower'], ['messaggio', 'Messaggio'], ['src', 'Arrivato da']];
  Object.assign(SUB, { 'Lead dal sito': 'Chi ha compilato un form su yunoly.com: investitori, founder di app, creator e contatti. Li vede solo chi ha il permesso.' });
  const leadPill = (map, k) => { const x = map[k] || [k, 'no']; return el('span', { class: 'pill ' + x[1] }, x[0]); };
  const extUrl = (u) => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, ''); try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  function leadSummary(l) {
    if (l.tipo === 'investitore') return [l.ruolo, l.ticket, l.fonte].filter(Boolean).join(' · ');
    if (l.tipo === 'founder') return l.app_link || l.messaggio || '';
    if (l.tipo === 'creator') return [l.handle, l.follower].filter(Boolean).join(' · ');
    return l.messaggio || '';
  }
  async function leadsReload(main, msg) { try { S.yl = await sql('yunoly_leads'); S.err = null; } catch (e) { S.err = explain(e); } renderLeads(main); if (msg) toast(msg); }
  function renderLeads(main) {
    S.ylt = S.ylt || 'tutti'; S.yls = S.yls || 'aperti'; S.ylq = S.ylq || '';
    const D = S.yl;
    const c = (D && D.counts) || {};
    const seg = el('div', { class: 'seg' }, ...[['tutti', 'Tutti'], ['investitore', 'Investitori'], ['founder', 'Founder'], ['creator', 'Creator'], ['contatto', 'Contatti']].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': String(S.ylt === k), onclick: () => { S.ylt = k; renderLeads(main); } }, l, el('i', null, num(c[k] || 0)))));
    const body = el('div', { class: 'body' });
    rc(main, head('Lead dal sito', seg), body);
    if (S.err) { rc(body, el('div', { class: 'err' }, S.err)); return; }
    if (!D) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const all = D.leads || [];
    const kpi = (v, label, sub, cls) => el('div', { class: 'kpi' + (cls ? ' ' + cls : '') }, el('b', null, v), el('span', null, label), sub ? el('small', null, sub) : null);
    const st = el('div', { class: 'seg' }, ...[['aperti', 'Aperti'], ['nuovo', 'Da gestire'], ['archiviato', 'Archiviati'], ['tutti', 'Tutti']].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': String(S.yls === k), onclick: () => { S.yls = k; paint(); st.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(['aperti', 'nuovo', 'archiviato', 'tutti'][i] === k))); } }, l)));
    const q = el('input', { class: 'search', type: 'search', placeholder: 'Cerca nome, email, ruolo, app…', value: S.ylq, 'aria-label': 'Cerca lead' });
    const wrap = el('div', { style: 'overflow-x:auto' });
    const rows = () => {
      const t = S.ylq.trim().toLowerCase();
      return all.filter((l) => (S.ylt === 'tutti' || l.tipo === S.ylt)
        && (S.yls === 'tutti' || (S.yls === 'aperti' ? l.stato !== 'archiviato' : l.stato === S.yls))
        && (!t || JSON.stringify([l.nome, l.email, l.ruolo, l.ticket, l.fonte, l.app_link, l.handle, l.messaggio, l.nota]).toLowerCase().includes(t)));
    };
    const paint = () => {
      const r = rows();
      if (!r.length) { rc(wrap, el('div', { class: 'empty' }, all.length ? 'Nessun lead con questi filtri.' : 'Ancora nessun lead. Arrivano qui appena qualcuno compila un form su yunoly.com.')); return; }
      rc(wrap, el('table', { class: 'tbl yl-tbl' },   // sul telefono ogni riga diventa una scheda (yunoly.css)
        el('thead', null, el('tr', null, el('th', null, 'Quando'), el('th', null, 'Persona'), el('th', null, 'Tipo'), el('th', null, 'Dettagli'), el('th', null, 'Stato'))),
        el('tbody', null, ...r.map((l) => el('tr', { tabindex: '0', onclick: () => openLead(l, main), onkeydown: (e) => { if (e.key === 'Enter') openLead(l, main); } },
          el('td', { class: 'yl-when', title: full(l.created_at) }, when(l.created_at)),
          el('td', { class: 'yl-who' }, el('div', { class: 'who' }, el('span', null, el('b', null, l.nome), el('small', null, l.email)))),
          el('td', { class: 'yl-type' }, leadPill(LEAD_T, l.tipo)),
          el('td', { class: 'yl-sum' + (leadSummary(l) ? '' : ' yl-none') }, leadSummary(l) || el('span', { class: 'muted' }, '—')),
          el('td', { class: 'yl-st' }, leadPill(LEAD_S, l.stato)))))));
    };
    q.addEventListener('input', () => { S.ylq = q.value; paint(); });
    paint();
    rc(body, el('div', { class: 'ov' },
      el('div', { class: 'kpis' },
        kpi(num(c.tutti || 0), 'Lead totali', 'Da quando il sito è online'),
        kpi(num(c.nuovi || 0), 'Da gestire', 'Ancora nessuno li ha ricontattati', c.nuovi ? 'hot' : null),
        kpi(num(c.settimana || 0), 'Ultimi 7 giorni', 'Nuove richieste'),
        kpi(num(c.investitore || 0), 'Investitori', 'Hanno chiesto il deck')),
      srcCard(D.sources || []),
      el('div', { class: 'card' }, el('h2', null, 'Richieste', el('span', { class: 'leg yl-leg' }, st, q,
        el('button', { class: 'btn sm yl-csv', type: 'button', disabled: all.length ? null : true, onclick: () => leadsCsv(rows()) }, 'Scarica CSV'))), wrap)));
  }
  // da dove arrivano: link con ?da=storie, ?da=bio ... (visite anonime, una per sessione)
  const SRC_NAME = { storie: 'Storie Instagram', bio: 'Bio Instagram', diretto: 'Diretto o senza etichetta' };
  function srcCard(list) {
    const pct = (a, b) => (b ? String(Math.round((a / b) * 1000) / 10).replace('.', ',') + '%' : '—');
    const meta = (v, l) => el('small', { class: 'yl-src-m' }, num(v) + (v === 1 ? ' visita · ' : ' visite · ') + num(l) + (l === 1 ? ' candidatura' : ' candidature'));   // solo sul telefono
    const tot = list.reduce((n, x) => n + Number(x.visite || 0), 0);
    return el('div', { class: 'card' }, el('h2', null, 'Da dove arrivano', el('span', { class: 'leg' }, 'Visite e candidature per link. Usa yunoly.com/?da=nome per ogni posto in cui lo pubblichi')),
      !list.length ? el('div', { class: 'empty' }, 'Ancora nessuna visita registrata. Pubblica i link con ?da=storie e ?da=bio.') :
      el('div', { style: 'overflow-x:auto' }, el('table', { class: 'tbl' },
        el('thead', null, el('tr', null, el('th', null, 'Provenienza'), el('th', { class: 'hide-m' }, 'Visite'), el('th', { class: 'hide-m' }, 'Ultimi 30 gg'), el('th', { class: 'hide-m' }, 'Candidature'), el('th', null, 'Conversione'))),
        el('tbody', null, ...list.map((x) => el('tr', null,
          el('td', { class: 'yl-src' }, el('b', null, SRC_NAME[x.src] || x.src), SRC_NAME[x.src] ? el('small', { class: 'muted hide-m', style: 'margin-left:6px' }, '?da=' + x.src) : null, meta(Number(x.visite || 0), Number(x.lead || 0))),
          el('td', { class: 'hide-m' }, num(x.visite || 0)), el('td', { class: 'hide-m' }, num(x.visite30 || 0)), el('td', { class: 'hide-m' }, num(x.lead || 0)),
          el('td', null, pct(Number(x.lead || 0), Number(x.visite || 0)))))),
        tot ? el('tfoot', null, el('tr', null, el('td', { class: 'yl-src' }, el('b', null, 'Totale'), meta(tot, list.reduce((n, x) => n + Number(x.lead || 0), 0))), el('td', { class: 'hide-m' }, num(tot)), el('td', { class: 'hide-m' }, num(list.reduce((n, x) => n + Number(x.visite30 || 0), 0))),
          el('td', { class: 'hide-m' }, num(list.reduce((n, x) => n + Number(x.lead || 0), 0))), el('td', null, pct(list.reduce((n, x) => n + Number(x.lead || 0), 0), tot)))) : null)));
  }
  function leadsCsv(rows) {
    const cols = [['created_at', 'Data'], ['tipo', 'Tipo'], ['stato', 'Stato'], ['nome', 'Nome'], ['email', 'Email'], ...LEAD_F, ['nota', 'Nota']];
    const cell = (v) => { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const csv = [cols.map((c) => cell(c[1])).join(';'), ...rows.map((l) => cols.map(([k]) => cell(k === 'created_at' ? full(l[k]) : l[k])).join(';'))].join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })), download: 'yunoly-lead.csv' });
    document.body.append(a); a.click(); a.remove();
  }
  function openLead(l, main) {
    document.querySelectorAll('.drawer, .drawer-bg').forEach((x) => x.remove());
    const bg = el('div', { class: 'drawer-bg', onclick: () => close() });
    const dr = el('aside', { class: 'drawer', role: 'dialog', 'aria-label': 'Lead' });
    const close = () => { bg.remove(); dr.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    document.body.append(bg, dr);
    const save = async (patch, msg) => {
      try { const nl = await sql('yunoly_lead_save', { id: l.id, ...patch }); Object.assign(l, nl); toast(msg); paintDr(); renderLeads(main); }
      catch (e) { toast(explain(e)); }
    };
    function paintDr() {
      const note = el('textarea', { class: 'note', placeholder: 'Note per il team (es. call fissata, deck mandato il…)' }); note.value = l.nota || '';
      const li = extUrl(l.linkedin), app = extUrl(l.app_link);
      const facts = LEAD_F.filter(([k]) => l[k]).map(([k, lab]) => el('div', { class: 'yl-f' }, el('span', null, lab),
        k === 'linkedin' && li ? el('a', { href: li, target: '_blank', rel: 'noopener noreferrer' }, l[k])
          : k === 'app_link' && app ? el('a', { href: app, target: '_blank', rel: 'noopener noreferrer' }, l[k])
          : k === 'telefono' ? el('a', { href: 'tel:' + String(l[k]).replace(/[^\d+]/g, '') }, l[k])
          : el('b', null, l[k])));
      const subj = { investitore: 'Il deck di Yunoly', founder: 'La tua app e Yunoly', creator: 'Creator per Yunoly', contatto: 'Yunoly' }[l.tipo] || 'Yunoly';
      rc(dr,
        el('div', { class: 'top' }, el('span', { class: 'av' }, (l.nome || '?').trim().charAt(0).toUpperCase()),
          el('div', { style: 'min-width:0' }, el('h2', null, l.nome), el('div', { class: 'muted' }, l.email))),
        el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, leadPill(LEAD_T, l.tipo), leadPill(LEAD_S, l.stato), el('span', { class: 'muted' }, 'Arrivato ' + full(l.created_at))),
        el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
          el('a', { class: 'btn primary', href: 'mailto:' + encodeURIComponent(l.email) + '?subject=' + encodeURIComponent(subj) }, 'Scrivi una email'),
          li ? el('a', { class: 'btn', href: li, target: '_blank', rel: 'noopener noreferrer' }, 'Apri LinkedIn') : null),
        el('div', null, el('h3', null, 'Cosa ci ha scritto'), facts.length ? el('div', { class: 'yl-facts' }, facts) : el('p', { class: 'muted' }, 'Solo nome ed email.')),
        el('div', null, el('h3', null, 'Stato'), el('div', { class: 'seg' }, ...Object.entries(LEAD_S).map(([k, [lab]]) =>
          el('button', { type: 'button', 'aria-pressed': String(l.stato === k), onclick: () => { if (l.stato !== k) save({ stato: k }, 'Segnato come "' + lab.toLowerCase() + '"'); } }, lab)))),
        el('div', null, el('h3', null, 'Nota'), note, el('div', { class: 'row', style: 'margin-top:8px' },
          el('button', { class: 'btn sm', type: 'button', onclick: () => save({ nota: note.value }, 'Nota salvata') }, 'Salva la nota'))),
        el('div', { style: 'margin-top:auto;padding-top:12px' }, el('button', { class: 'btn sm ghost', type: 'button', onclick: async () => {
          if (!(await askOk('Non si può annullare.', { title: 'Cancellare il lead di ' + l.nome + '?', ok: 'Cancella', danger: true }))) return;
          try { await sql('yunoly_lead_delete', { id: l.id }); close(); leadsReload(main, 'Lead cancellato'); } catch (e) { toast(explain(e)); }
        } }, 'Cancella questo lead')));
    }
    paintDr();
  }

  // ---------------------------------------------------------------- registrazione delle sezioni
  EXT.push({
    match: (v) => v === 'home', allowed: () => true,
    load: async (v, force) => {
      // tutto insieme, non uno dopo l'altro; i lead (notifiche) e i numeri del periodo, se non si leggono, non fermano la Home
      S.tper = S.tper || 'today';
      const jobs = [
        force || !S.st ? sql('studio').then((r) => { S.st = r; }) : null,
        CAN('yunoly_leads') && (force || !S.yl) ? sql('yunoly_leads').then((r) => { S.yl = r; }, () => { /* */ }) : null,
        allowed('today') && (force || !S.today) ? sql('today', { period: S.tper }).then((r) => { S.today = r; S.todayErr = null; }, (e) => { S.todayErr = explain(e); }) : null,
      ];
      if (CAN('money') && (force || !S.fin)) { if (force) S.fin = null; finLoad(); }
      await Promise.all(jobs.filter(Boolean));
    },
    render: renderHome,
    onEnter: () => { if (PREFS.start && PREFS.start !== 'today' && allowed(PREFS.start)) S.view = PREFS.start; setupFold(); setupShell(); navApps(true); paintMeBtn(); setTimeout(maybeFirstInstall, 1200); },
    onLogin: (card) => {   // schermata "Accedi": sul telefono conviene installare prima di entrare (su iPhone l'app ha un accesso suo)
      if (!card || installed() || !(PHONE_OS() || MOBILE.matches)) return;
      card.append(el('button', { class: 'btn gate-inst', type: 'button', onclick: () => instGuide(false) }, I.inst(), 'Installa l\'app sul telefono'),
        el('small', { class: 'gate-inst-n' }, 'Meglio prima di entrare: poi accedi direttamente dall\'app.'));
    },
    onGo: (v) => { openGroupOf(v); markCurrent(); setMenu(false); setNtf(false); closeAcct(); paintTabs(); paintNtf(); if (MOBILE.matches) window.scrollTo(0, 0); },
    onLoad: () => { paintTabs(); paintNtf(); paintMeBtn(); },
  });
  EXT.push({
    match: (v) => v.startsWith('app:'), allowed: (v) => CAN('launch') && !HIDDEN_APPS.includes(String(v).slice(4)),
    load: async (v, force) => {
      const id = v.slice(4);
      if (force || !S.appd[id]) S.appd[id] = await sql('app', { id });
      if (S.appd[id] && S.appd[id].app && S.appd[id].app.source === 'interno' && (force || !S.st)) S.st = await sql('studio');
    },
    render: renderApp,
  });
  EXT.push({
    match: (v) => v === 'leads', allowed: () => CAN('yunoly_leads'),
    load: async (v, force) => { if (force || !S.yl) S.yl = await sql('yunoly_leads'); },
    render: renderLeads,
  });
})();
