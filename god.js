// Sezione "Studio" (view `god`, perm `money`, dic 2026): il centro di NoonFrame Studio (V3) nel pannello, dal documento
// "Admin Panel God". Schede: Genera (lo spazio di lavoro di Studio, con l'account di chi usa il pannello), Video, Foto, Audio,
// Clipping, Catalogo, Monitor, Pannelli (questa con il permesso `shop`).
// Dati: rotta `god` (sola lettura: gen_models, gen_routes, piani, ricariche, offerte attive, lavori di Studio, controllo studio_gen),
// `webclip` (clip dal web), `god_panels` / `god_panel_save` (pannelli speciali, con audit) e la funzione `gen` con il login di chi usa
// il pannello, come un utente di Studio: `models`, `quote`, `consent`, `upload` + `prep` + `input`, `start`, `jobs`, `status`,
// `cancel`, `library`. Stessi controlli, stessi avvisi da accettare, stesso addebito: il prezzo lo decide sempre gen.
// Da qui nessun prezzo si cambia: Catalogo mostra i valori salvati nel database, così come sono.
// Testi del database e dei lavori: sempre con el() (nodi di testo). Link dei pannelli: solo https:// o mailto:.
// Le schede dei pannelli sono disegnate come quelle della Home di Studio (tools/studio/build.py news(), docs/studio/js/home.js):
// se cambiano là, vanno cambiate anche qui (ncCard e god.css, parte .gd-st).
(function () {
  'use strict';
  SUB.Studio = 'Modelli, prezzi, prove e pannelli di NoonFrame Studio.';

  const TABS = [['genera', 'Genera'], ['video', 'Video'], ['foto', 'Foto'], ['audio', 'Audio'], ['clip', 'Clipping'], ['catalogo', 'Catalogo'], ['monitor', 'Monitor'], ['pannelli', 'Pannelli']];
  const KIND = { video: ['video', 'video'], foto: ['image', 'immagini'], audio: ['audio', 'audio e voce'] };
  const MODE = { t2v: 'Testo → video', i2v: 'Foto → video', motion: 'Muovi', recast: 'Sostituisci persone', v2v: 'Modifica il video' };
  // strumenti di Genera: gli stessi di Studio (docs/studio/js/trasforma.js, TOOLS); si vedono solo quelli con almeno un modello
  const TOOLS = [['crea', 't2v', 'Crea'], ['foto', 'i2v', 'Da foto'], ['muovi', 'motion', 'Muovi'], ['sostituisci', 'recast', 'Sostituisci'], ['modifica', 'v2v', 'Modifica']];
  const SLOTS = { motion: ['image', 'video'], recast: ['video', 'refs'], v2v: ['video', 'refs'], i2v: ['image'] };
  const SAMPLE = { crea: 'hw-drago', foto: 'hw-eroe', muovi: 'creator', sostituisci: 'hw-samurai', modifica: 'hw-auto' };
  const TIER = { top: 'Top', bilanciato: 'Bilanciato', veloce: 'Veloce' };
  const PLAN = { free: 'Gratis', starter: 'Starter', pro: 'Pro', ultimate: 'Ultimate' };
  const ACCESS = { team: 'Solo il team', paid: 'Abbonati', off: 'Spenta' };
  const ST = { new: ['In partenza', 'queued'], prep: ['In preparazione', 'queued'], queued: ['In coda', 'queued'], running: ['In corso', 'queued'], saving: ['Salvataggio', 'queued'],
    done: ['Riuscita', 'done'], failed: ['Non riuscita', 'bad'], cancelled: ['Annullata', 'no'] };
  const OPEN = ['new', 'prep', 'queued', 'running', 'saving'];
  const PARAM = { duration: 'Durata', resolution: 'Risoluzione', aspect_ratio: 'Formato', audio: 'Audio', keep_audio: 'Tieni l’audio', orientation: 'Inquadratura' };
  const PVAL = { orientation: { video: 'Come il video', image: 'Come la foto' } };
  const INPUT = { video: 'Video di partenza', image: 'Foto', refs: 'Foto di riferimento' };
  const AUD = { all: 'Tutti', free: 'Chi non paga', paid: 'Chi paga', new: 'Nuovi iscritti', firstbuy: 'Mai comprato', firstsub: 'Mai abbonati' };
  const PANEL_KIND = { contest: 'Contest', discord: 'Discord', creators: 'Ricerca creator', annuncio: 'Annuncio' };
  // campi delle schede "Novità" di Studio: [chiave, nome, lunghezza massima] (la stessa lista di god_panel_save)
  const FIELDS = [['chip', 'Etichetta in alto', 30], ['until', 'Prima della data', 16], ['date', 'Data', 16], ['l1', 'Riga 1', 30], ['big', 'Parola grande', 16],
    ['l2', 'Riga 2', 30], ['l3', 'Riga 3', 40], ['cta', 'Bottone', 24], ['title', 'Titolo sotto la scheda', 90]];
  const KFIELDS = { contest: ['chip', 'until', 'date', 'l1', 'big', 'l3', 'cta', 'title'], creators: ['chip', 'l1', 'l2', 'cta', 'title'],
    discord: ['chip', 'l1', 'l3', 'cta', 'title'], annuncio: ['chip', 'l1', 'big', 'l3', 'cta', 'title'] };
  const LANGS = [['it', 'IT'], ['en', 'EN'], ['fr', 'FR'], ['de', 'DE'], ['pt', 'PT'], ['es', 'ES']];
  // Regola di gen (supabase/functions/gen/core.ts, MIN_CR_PER_USD = 220): una rotta parte solo se il prezzo vale almeno 220 crediti
  // per 1 $ di costo del fornitore, cioè il 40% di margine nel caso peggiore (abbonato Ultimate che usa tutti i crediti).
  // Qui serve solo a leggere la tabella: il controllo vero lo fa gen a ogni preventivo.
  const MIN_CR_PER_USD = 220;
  const V3_WELCOME = 20;   // crediti di benvenuto secondo il documento V3 del 14 dic 2026 (nel database oggi c'è un altro valore)
  const SITE = 'https://noonframe.com';
  const STUDIO = SITE + '/studio/';
  const MEDIA = SITE + '/studio/media/';
  const TAB_KEY = 'nf.admin.god.tab';
  // file: tipi e pesi massimi (gli stessi di gen e di Studio, docs/studio/js/gen.js)
  const MAX = { video: 100 * 1024 * 1024, image: 15 * 1024 * 1024 };
  const ACCEPT = { video: 'video/mp4,video/quicktime,.mp4,.mov,.m4v', image: 'image/jpeg,image/png,image/webp' };
  const MIMEK = { 'video/mp4': 'video', 'video/quicktime': 'video', 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image' };
  const EXTM = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

  const savedTab = () => { try { const t = localStorage.getItem(TAB_KEY); return TABS.some(([k]) => k === t) ? t : 'genera'; } catch (e) { return 'genera'; } };
  const G = S.god = { tab: savedTab(), days: 30, d: null, off: false, live: null, liveList: null, liveErr: '', wc: null, p: null, pOff: false, seen: null, seenErr: '', seenAs: 'user', err: '' };
  // spazio di lavoro "Genera": un modulo per strumento, come in Studio
  const W = G.w = { tool: '', f: {}, q: null, qFor: '', qErr: '', qBusy: false, qT: 0, qSeq: 0, busy: false, goErr: '', open: [], failed: [], assets: null, more: false, libErr: '', libBusy: false,
    view: null, root: null, el: null, sig: {}, loaded: false };

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const usd = (n) => '$' + (+n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
  const dur = (s) => (s == null ? '—' : s < 60 ? Math.round(s) + ' s' : Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') + ' s');
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const card = (title, ...kids) => el('section', { class: 'card gd-card' }, title ? el('h2', null, title) : null, ...kids);
  const loading = (t) => el('div', { class: 'loading' }, t || 'Caricamento…');
  const safeLink = (u) => { u = String(u || '').trim(); return /^https:\/\/[^\s<>"']+$/i.test(u) || /^mailto:[^\s<>"']+$/i.test(u) ? u : ''; };
  const dayShort = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const tabOk = (k) => (k === 'pannelli' ? CAN('shop') : CAN('money'));
  const fmtVal = (k, v) => (v === true ? 'Sì' : v === false ? 'No' : k === 'duration' ? v + ' s' : (PVAL[k] && PVAL[k][v]) || String(v));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2, 10));
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // tabelle: sul telefono ogni riga diventa una scheda con le etichette delle colonne (data-l)
  function table(cols, rows, o = {}) {
    rows.forEach((tr) => [...tr.children].forEach((c, i) => { if (cols[i] && cols[i][0]) c.setAttribute('data-l', cols[i][0]); }));
    return el('div', { class: 'gd-tw' }, el('table', { class: 'tbl gd-tbl' + (o.cls ? ' ' + o.cls : '') },
      el('thead', null, el('tr', null, ...cols.map((c) => el('th', { class: c[1] || null }, c[0])))),
      el('tbody', null, ...(rows.length ? rows : [el('tr', { class: 'gd-empty' }, el('td', { colspan: String(cols.length), class: 'muted' }, o.empty || 'Niente da mostrare'))]))));
  }
  const td = (v, cls) => el('td', { class: cls || null }, v == null || v === '' ? '—' : v);
  const lines = (arr) => el('div', { class: 'gd-lines' }, ...[].concat(arr).map((x) => (x && x.nodeType ? x : el('span', null, String(x)))));
  // riga di numeri: una sola scheda con i numeri grandi e le etichette corte
  const stats = (items) => el('div', { class: 'gd-stats' }, ...items.filter(Boolean).map(([l, v, s, cls]) =>
    el('div', { class: 'gd-stat' + (cls ? ' ' + cls : '') }, el('span', null, l), el('b', null, v), s ? el('small', null, s) : null)));
  const svgPath = (d, size, sw) => { const s = svgEl('svg', { width: size || 16, height: size || 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': sw || 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
  const IC = {
    up: 'M12 16V4M7 9l5-5 5 5M5 20h14', x: 'M6 6l12 12M18 6 6 18', dl: 'M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14', star: 'M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z',
    trash: 'M5 7h14M10 11v6M14 11v6M6.5 7l1 12h9l1-12M9.5 7V4.5h5V7', redo: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5', ext: 'M14 5h5v5M19 5l-8 8M18 14v5H5V6h5', arrow: 'M5 12h14M13 6l6 6-6 6',
    play: 'M8 5.5v13l11-6.5z', check: 'M5 12.5l4.5 4.5L19 7.5',
  };

  // ------------------------------------------------------------------ dati
  async function gen(op, body) {
    let res;
    try { res = await sb.functions.invoke('gen', { body: Object.assign({ op, lang: 'it' }, body || {}) }); } catch (e) { throw { code: 'net', net: true, message: 'Studio non risponde: riprova tra poco.', data: {} }; }
    if (res.error) {
      const ctx = res.error.context; let j = null;
      if (ctx && typeof ctx.json === 'function') { try { j = await ctx.json(); } catch (e) { /* */ } }
      if (!j && (!ctx || !ctx.status)) throw { code: 'net', net: true, message: 'Studio non risponde: riprova tra poco.', data: {} };
      throw { code: (j && j.code) || 'gen', status: ctx && ctx.status, message: (j && j.error && j.error.message) || 'Studio non risponde: riprova tra poco.', data: j || {} };
    }
    return res.data;
  }
  async function loadGod(force) {
    if (G.d && !force) return;
    try { G.d = await sql('god', { days: G.days }); G.off = false; } catch (e) { if (isOff(e)) { G.off = true; G.d = null; return; } throw e; }
  }
  // come Studio vede i modelli adesso (pronti, in pausa, con il lucchetto): la stessa risposta che riceve un utente del team
  async function loadLive() {
    try {
      const r = await gen('models');
      G.liveList = Array.isArray(r.models) ? r.models : [];
      G.live = Object.fromEntries(G.liveList.map((m) => [m.id, m])); G.liveErr = '';
    } catch (e) { G.liveErr = e.message || 'Studio non risponde'; }
    paint();
  }
  async function loadPanels(force) {
    if (G.p && !force) return;
    try { G.p = await sql('god_panels'); G.pOff = false; } catch (e) { if (isOff(e)) { G.pOff = true; G.p = null; return; } throw e; }
    loadSeen();
  }
  // quello che Studio riceve adesso dalla lettura pubblica, con il tuo account (del team: arrivano anche i pannelli "solo team")
  async function loadSeen() {
    const { data, error } = await sb.rpc('studio_panels_get', { p_lang: 'it' });
    if (error) { G.seen = null; G.seenErr = /PGRST202|does not exist|Could not find/.test(String(error.message || '') + (error.code || '')) ? 'off' : 'Lettura non riuscita'; } else { G.seen = data || []; G.seenErr = ''; }
    paint();
  }
  async function fetchTab(force) {
    const t = G.tab; G.err = '';
    try {
      if (['genera', 'video', 'foto', 'audio', 'catalogo', 'monitor'].includes(t)) await loadGod(force);
      if (['genera', 'video', 'foto', 'audio', 'monitor'].includes(t) && (force || !G.live)) loadLive();
      if (t === 'genera' && (force || !W.loaded)) loadWork();
      if (t === 'clip' && (force || !G.wc)) G.wc = await sql('webclip', { days: G.days });
      if (t === 'pannelli' && CAN('shop')) await loadPanels(force);
    } catch (e) { G.err = explain(e); }
  }
  function pick(k) {
    if (G.tab === k) return;
    G.tab = k; try { localStorage.setItem(TAB_KEY, k); } catch (e) { /* */ }
    paint(true); fetchTab(false).then(() => paint());
  }
  async function setDays(d) {
    if (G.days === d) return;
    G.days = d; G.d = null; G.wc = null; paint(true);
    await fetchTab(false); paint();
  }

  // ------------------------------------------------------------------ disegno
  let MAIN = null;
  // paint(main) = disegno completo (da app.js); paint() = aggiornamento: in Genera si ridisegnano solo le parti che cambiano,
  // così il testo che stai scrivendo, i caricamenti e il video che stai guardando non si interrompono
  function paint(main) {
    const full = !!main;
    if (main && main !== true) MAIN = main;
    if (S.view !== 'god' || !MAIN) return;
    if (!full && G.tab === 'genera' && W.root && MAIN.contains(W.root) && !G.err) { gwUpdate(); return; }
    const tabs = TABS.filter(([k]) => tabOk(k));
    if (!tabs.some(([k]) => k === G.tab)) G.tab = tabs.length ? tabs[0][0] : 'video';
    const seg = el('div', { class: 'seg gd-tabs', role: 'tablist', 'aria-label': 'Parti della sezione Studio' },
      ...tabs.map(([k, l]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(G.tab === k), 'aria-pressed': String(G.tab === k), onclick: () => pick(k) }, l)));
    const ov = el('div', { class: 'ov gd-ov gd-t-' + G.tab });
    const per = ['clip', 'monitor'].includes(G.tab) ? el('div', { class: 'seg gd-per', role: 'radiogroup', 'aria-label': 'Periodo' },
      ...[[7, '7 g'], [30, '30 g'], [90, '90 g']].map(([d, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(G.days === d), 'aria-pressed': String(G.days === d), 'aria-label': d + ' giorni', onclick: () => setDays(d) }, l))) : null;
    rc(MAIN, head('Studio'), el('div', { class: 'body gd' }, el('div', { class: 'gd-tabrow' }, seg, per), ov));
    // sul telefono la fila delle schede scorre: quella aperta resta in vista
    const on = seg.querySelector('[aria-selected="true"]');
    if (on && seg.scrollWidth > seg.clientWidth) seg.scrollLeft = Math.max(0, on.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2);
    if (G.err) { rc(ov, el('div', { class: 'err' }, G.err)); return; }
    const pane = { genera: paneGen, video: () => paneKind('video'), foto: () => paneKind('foto'), audio: () => paneKind('audio'), clip: paneClip, catalogo: paneCatalog, monitor: paneMonitor, pannelli: panePanels }[G.tab];
    rc(ov, ...[].concat(pane()));
  }
  const offBox = () => card('Manca un passo sul database',
    el('p', { class: 'gd-lead' }, 'Lancia la migrazione 20261214120000_pannello_god_studio.sql dall’editor SQL, poi «Aggiorna i dati».'));

  // stato di Studio in una riga: pronti o in pausa (e perché), chi può generare, link a Studio
  function statusBar() {
    const D = G.d; if (!D) return null;
    const rs = (D.routes || []).filter((r) => r.active), gd = rs.filter((r) => r.gdpr_ok).length;
    const ready = G.liveList ? G.liveList.filter((m) => m.ready).length : null;
    let cls = 'wait', txt = 'Controllo Studio…';
    if (G.liveErr) txt = 'Studio non risponde';
    else if (ready > 0) { cls = 'ok'; txt = ready === 1 ? '1 modello pronto' : ready + ' modelli pronti'; }
    else if (ready === 0) txt = 'In pausa' + (rs.length && !gd ? ' · nessuna rotta ha l’ok GDPR' : !rs.length ? ' · nessuna rotta' : '');
    const cfg = D.config || {};
    return el('div', { class: 'gd-bar' }, el('span', { class: 'gd-dot ' + cls }), el('b', null, txt),
      el('span', { class: 'gd-bar-s' }, 'Accesso · ' + (ACCESS[cfg.gen_access] || cfg.gen_access || '—')),
      el('a', { class: 'gd-bar-a', href: STUDIO, target: '_blank', rel: 'noopener noreferrer' }, 'Apri Studio', svgPath(IC.ext, 14)));
  }

  // ------------------------------------------------------------------ modelli: logo, prezzo e margine in breve
  function logo(m, size) {
    const s = size || 36;
    if (/wan/i.test(String(m.id) + ' ' + String(m.name))) return el('span', { class: 'gd-logo img', style: 'width:' + s + 'px;height:' + s + 'px' }, el('img', { src: STUDIO + 'brand/wan.png', alt: '', width: String(Math.round(s * 0.62)), height: String(Math.round(s * 0.62)), loading: 'lazy' }));
    const ini = String(m.name || m.id || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return el('span', { class: 'gd-logo', style: 'width:' + s + 'px;height:' + s + 'px', 'aria-hidden': 'true' }, ini);
  }
  // prezzo come è salvato, nella forma più corta: niente ricalcoli, solo i valori del listino di Studio
  function priceShort(p) {
    p = p || {};
    const extra = ['billed_s', 'in_s', 'img'].some((k) => p[k] != null);
    if (p.per_second) { const v = Object.values(p.per_second).map(Number).filter((n) => n > 0); if (v.length) { const a = Math.min(...v), b = Math.max(...v); return (a === b ? num(a) : num(a) + '–' + num(b)) + ' cr/s'; } }
    if (p.out_s != null) return (extra ? 'da ' : '') + num(p.out_s) + ' cr/s';
    if (p.billed_s != null) return num(p.billed_s) + ' cr/s';
    if (p.img != null) return num(p.img) + ' cr/foto';
    return '—';
  }
  const PKNOWN = new Set(['per_second', 'out_s', 'billed_s', 'in_s', 'img', 'min_out']);
  function priceLines(p) {
    p = p || {}; const out = [];
    if (p.per_second) for (const [res, v] of Object.entries(p.per_second)) out.push(res + ' · ' + num(v) + ' cr/s');
    if (p.out_s != null) out.push(num(p.out_s) + ' cr/s di video');
    if (p.billed_s != null) out.push(num(p.billed_s) + ' cr/s conteggiato');
    if (p.in_s != null) out.push(num(p.in_s) + ' cr/s di partenza');
    if (p.img != null) out.push(num(p.img) + ' cr per foto');
    if (p.min_out != null) out.push('minimo ' + num(p.min_out) + ' s');
    for (const [k, v] of Object.entries(p)) if (!PKNOWN.has(k)) out.push(k + ': ' + JSON.stringify(v));
    return out.length ? out : ['—'];
  }
  const CKNOWN = new Set(['per_second', 'out_s', 'in_s', 'tok_k', 'tok_s', 'img_tok', 'min_out']);
  function costLines(c) {
    c = c || {}; const out = [];
    if (c.per_second) for (const [res, v] of Object.entries(c.per_second)) out.push(res + ' · ' + usd(v) + '/s');
    if (c.out_s != null) out.push(usd(c.out_s) + '/s di video');
    if (c.in_s != null) out.push(usd(c.in_s) + '/s di partenza');
    if (c.tok_k != null) out.push(usd(c.tok_k) + ' ogni 1.000 token');
    if (c.tok_s != null) out.push(num(c.tok_s) + ' token/s conteggiato');
    if (c.img_tok != null) out.push(num(c.img_tok) + ' token per foto');
    if (c.min_out != null) out.push('minimo ' + num(c.min_out) + ' s');
    for (const [k, v] of Object.entries(c)) if (!CKNOWN.has(k)) out.push(k + ': ' + JSON.stringify(v));
    return out.length ? out : ['—'];
  }
  // coppie prezzo / costo che si confrontano una a una (stessa unità); il resto lo controlla gen a ogni preventivo
  function ratioRows(price, cost) {
    price = price || {}; cost = cost || {}; const out = [];
    if (price.per_second && cost.per_second) for (const [res, v] of Object.entries(price.per_second)) { const c = +cost.per_second[res]; if (c > 0) out.push([res, +v, c]); }
    if (price.out_s != null && +cost.out_s > 0) out.push(['video', +price.out_s, +cost.out_s]);
    return out;
  }
  const passes = (cr, c) => cr >= Math.ceil(c * MIN_CR_PER_USD - 1e-9);
  const mainRoute = (rs) => rs.slice().sort((a, b) => a.priority - b.priority)[0] || null;
  const ratioTxt = (cr, c) => (cr / c).toLocaleString('it-IT', { maximumFractionDigits: 0 }) + ' cr/$';
  function marginShort(m, rs) {
    const r = mainRoute(rs); if (!r) return null;
    const rows = ratioRows(m.price, r.cost); if (!rows.length) return null;
    const worst = rows.reduce((a, x) => (x[1] / x[2] < a[1] / a[2] ? x : a));
    return { txt: ratioTxt(worst[1], worst[2]), ok: rows.every(([, cr, c]) => passes(cr, c)) };
  }
  const marginEl = (mg) => (mg ? el('span', { class: 'gd-mg ' + (mg.ok ? 'ok' : 'bad') }, el('i'), mg.txt) : el('span', { class: 'muted' }, '—'));
  function marginLines(m, rs) {
    const r = mainRoute(rs); if (!r) return ['—'];
    const out = ratioRows(m.price, r.cost).map(([lab, cr, c]) => el('span', { class: 'gd-mg ' + (passes(cr, c) ? 'ok' : 'bad') }, el('i'), lab + ' · ' + ratioTxt(cr, c)));
    const c = r.cost || {};
    if (c.in_s != null || c.tok_k != null || c.img_tok != null) out.push(el('small', { class: 'muted' }, 'Più partenza e token: li somma gen.'));
    return out.length ? out : ['—'];
  }

  // ------------------------------------------------------------------ Video, Foto, Audio: stessi controlli per ogni tipo
  const routesOf = (id) => ((G.d && G.d.routes) || []).filter((r) => r.model_id === id);
  const statsOf = (id) => ((G.d && G.d.stats) || []).find((s) => s.model_id === id) || null;
  function modelState(m, rs) {
    if (!m.active) return ['Spento', 'no', 'Spento nel catalogo'];
    if (!m.visible) return ['Nascosto', 'no', 'Nascosto in Studio'];
    const live = G.live && G.live[m.id];
    if (live && live.ready) return ['Pronto', 'done', ''];
    let why = 'Prezzo sotto il margine minimo o tetto del mese finito';
    if (!rs.length) why = 'Nessuna rotta verso un fornitore';
    else if (!rs.some((r) => r.active)) why = 'Rotte spente';
    else if (!rs.some((r) => r.active && r.gdpr_ok)) why = 'Manca l’ok GDPR (DPA del fornitore)';
    else if (!rs.some((r) => r.active && r.gdpr_ok && r.enterprise_status === 'ready')) why = 'Il fornitore non lo segna «enterprise ready»';
    else if (rs.every((r) => +r.month_cap_usd > 0 && +r.month_usd >= +r.month_cap_usd)) why = 'Tetto di spesa del mese finito';
    return ['In pausa', 'new', why];
  }
  function paneKind(k) {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const [kind, word] = KIND[k];
    const ms = (D.models || []).filter((m) => m.kind === kind);
    const live = G.liveList ? ms.filter((m) => G.live[m.id] && G.live[m.id].ready).length : null;
    const st = ms.map((m) => statsOf(m.id)).filter(Boolean);
    const tot = st.reduce((a, s) => a + s.n, 0), ok = st.reduce((a, s) => a + s.done, 0);
    const out = [statusBar()];
    if (!ms.length) {
      out.push(el('div', { class: 'card gd-blank' }, el('b', null, 'Nessun modello di ' + word), el('span', null, 'Compare qui quando aggiungi un modello «' + kind + '» al catalogo.'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => go('apis') }, 'API e fornitori')));
      return out;
    }
    out.push(stats([['Attivi', num(ms.filter((m) => m.active && m.visible).length) + '/' + num(ms.length)], ['Pronti in Studio', live == null ? '…' : num(live), null, live === 0 ? 'warn' : ''],
      ['Generazioni', num(tot), G.days + ' giorni'], ['Riuscite', tot ? pct(ok, tot) : '—']]));
    out.push(el('div', { class: 'card gd-mlist' },
      el('div', { class: 'gd-mrow gd-mhd', 'aria-hidden': 'true' }, el('span', null, 'Modello'), el('span', null, 'Prezzo'), el('span', null, 'Margine'), el('span', null, G.days + ' giorni'), el('span', null, 'Stato'), el('span')),
      ...ms.map(modelRow)));
    return out;
  }
  function modelRow(m) {
    const rs = routesOf(m.id), st = statsOf(m.id), [lab, cls] = modelState(m, rs);
    const sub = [(m.modes || []).map((x) => MODE[x] || x).join(', '), TIER[m.tier] || m.tier].filter(Boolean).join(' · ');
    return el('button', { class: 'gd-mrow', type: 'button', onclick: () => modelSheet(m), 'aria-label': m.name + ': ' + lab + ', apri i dettagli' },
      el('span', { class: 'gd-mname' }, logo(m), el('span', null, el('b', null, m.name), el('small', null, sub))),
      el('span', { class: 'gd-mc', 'data-l': 'Prezzo' }, priceShort(m.price)),
      el('span', { class: 'gd-mc', 'data-l': 'Margine' }, marginEl(marginShort(m, rs))),
      el('span', { class: 'gd-mc', 'data-l': G.days + ' giorni' }, st ? num(st.n) + ' · ' + pct(st.done, st.n) : '—'),
      el('span', { class: 'gd-mst' }, pill(lab, cls)),
      el('span', { class: 'gd-chev', 'aria-hidden': 'true' }));
  }
  // dettagli di un modello in una finestra (sul telefono si apre dal basso): prezzo, costo, margine, rotte, parametri, storico
  function modelSheet(m) {
    const rs = routesOf(m.id), st = statsOf(m.id), [lab, cls, why] = modelState(m, rs);
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const canGen = G.liveList && G.live[m.id] && (m.modes || []).some((mo) => TOOLS.some(([, tm]) => tm === mo));
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'modal gd-modal gd-msheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': m.name },
        el('div', { class: 'row gd-mshead' }, logo(m, 40), el('div', { class: 'grow' }, el('h2', null, m.name), el('small', null, m.id)), pill(lab, cls), el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
        why ? el('p', { class: 'gd-why' }, why) : null,
        el('div', { class: 'gd-chips' }, ...(m.modes || []).map((mo) => el('span', { class: 'gd-chip' }, MODE[mo] || mo)), m.tier ? el('span', { class: 'gd-chip' }, TIER[m.tier] || m.tier) : null, el('span', { class: 'gd-chip' }, 'Da ' + (PLAN[m.min_plan] || m.min_plan))),
        el('div', { class: 'gd-facts' },
          el('div', { class: 'gd-fact' }, el('span', null, 'Crediti NoonFrame'), lines(priceLines(m.price))),
          el('div', { class: 'gd-fact' }, el('span', null, 'Costo del fornitore'), lines(rs.length ? [].concat(...rs.map((r) => costLines(r.cost))) : ['Nessuna rotta'])),
          el('div', { class: 'gd-fact' }, el('span', null, 'Margine · minimo ' + MIN_CR_PER_USD + ' cr/$'), lines(marginLines(m, rs))),
          el('div', { class: 'gd-fact' }, el('span', null, 'Generazioni · ' + G.days + ' g'), lines(st ? [num(st.n) + ' · ' + pct(st.done, st.n) + ' riuscite', 'media ' + dur(st.avg_s), num(st.credits) + ' cr · ' + usd(st.usd)] : ['Nessuna']))),
        el('h3', { class: 'gd-h3' }, 'Rotte'), routeTable(rs),
        el('h3', { class: 'gd-h3' }, 'Parametri'), paramsTable(m),
        el('h3', { class: 'gd-h3' }, 'Ultime generazioni'), historyTable(m),
        el('div', { class: 'row' }, el('a', { class: 'btn', href: STUDIO + '#video', target: '_blank', rel: 'noopener noreferrer' }, 'Apri in Studio'), el('span', { class: 'grow' }),
          canGen ? el('button', { class: 'btn primary', type: 'button', onclick: () => { close(); genWith(m.id); } }, 'Genera con ' + m.name) : null)));
    document.body.append(bg);
  }
  function routeTable(rs) {
    return table([['Rotta'], ['Fornitore'], ['Attiva'], ['GDPR'], ['Enterprise'], ['Spesa del mese', 'num'], ['Costo controllato']],
      rs.map((r) => el('tr', null, td(r.id), td(r.provider), td(pill(r.active ? 'Sì' : 'No', r.active ? 'done' : 'no')),
        td(r.gdpr_ok ? pill('Ok' + (r.dpa_date ? ' · ' + dayShort(r.dpa_date) : ''), 'done') : pill('Manca', 'bad')),
        td(pill(r.enterprise_status || '—', r.enterprise_status === 'ready' ? 'done' : 'new')),
        td(usd(r.month_usd) + ' / ' + usd(r.month_cap_usd), 'num'), td(r.cost_checked ? dayShort(r.cost_checked) : '—'))),
      { empty: 'Nessuna rotta' });
  }
  function paramsTable(m) {
    const P = m.params || {}, rows = [];
    for (const mode of m.modes || []) {
      const spec = P[mode] || {};
      for (const [k, v] of Object.entries(spec)) {
        let val;
        if (k === 'fal') val = '«' + v + '»';
        else if (k === 'label') val = v ? 'Sì, «Generato con AI»' : 'No';
        else if (k === 'prompt') val = (v.min > 0 ? 'Obbligatorio' : 'Facoltativo') + ', fino a ' + num(v.max) + ' caratteri';
        else if (k === 'input') val = Object.entries(v).map(([n, lim]) => (INPUT[n] || n) + ': ' + inputText(lim)).join(' · ');
        else if (v && Array.isArray(v.values)) val = v.values.map((x) => fmtVal(k, x) + (x === v.default ? ' ✓' : '')).join(' · ');
        else if (v && 'default' in v) val = 'Predefinito: ' + fmtVal(k, v.default);
        else val = JSON.stringify(v);
        rows.push(el('tr', null, td(MODE[mode] || mode), td({ fal: 'Fornitore', label: 'Marchio AI', prompt: 'Testo', input: 'File' }[k] || PARAM[k] || k), td(val)));
      }
    }
    if (P.prompt_max) rows.push(el('tr', null, td('Tutti'), td('Testo'), td('fino a ' + num(P.prompt_max) + ' caratteri')));
    return table([['Modo'], ['Parametro'], ['Valori']], rows, { empty: 'Nessun parametro' });
  }
  function inputText(l) {
    const p = [];
    if (l.min_s != null || l.max_s != null) p.push((l.min_s != null ? l.min_s : 0) + '–' + (l.max_s != null ? l.max_s : '∞') + ' s');
    if (l.min_px != null || l.max_px != null) p.push((l.min_px || 0) + '–' + (l.max_px || '∞') + ' px');
    if (l.min_fps != null || l.max_fps != null) p.push((l.min_fps || 0) + '–' + (l.max_fps || '∞') + ' fps');
    if (l.ar_min != null || l.ar_max != null) p.push('proporzioni ' + l.ar_min + '–' + l.ar_max);
    if (l.min != null || l.max != null) p.push((l.min || 0) + '–' + l.max + ' file');
    if (l.max_shots != null) p.push('fino a ' + l.max_shots + ' stacchi');
    if (l.max_shot != null) p.push('stacco fino a ' + l.max_shot + ' s');
    if (l.max_s_by && l.max_s_by.values) p.push('massimo ' + Object.entries(l.max_s_by.values).map(([a, b]) => b + ' s «' + fmtVal(l.max_s_by.param, a).toLowerCase() + '»').join(', '));
    return p.join(', ') || JSON.stringify(l);
  }
  function jobRow(j, withModel) {
    const [l, c] = ST[j.status] || [j.status, 'no'];
    return el('tr', null, td(when(j.created_at)), withModel ? td(modelName(j.model_id)) : null, td(MODE[j.mode] || j.mode), td(pill(l, c)),
      td(num(j.credits) + (j.refunded ? ' · restituiti' : j.charged ? '' : ' · non presi'), 'num'), td(j.usd != null ? usd(j.usd) : '—', 'num'), td(dur(j.secs), 'num'),
      td(j.error || ''), td(j.by_team ? 'Team' : 'Utente'));
  }
  const modelName = (id) => { const m = ((G.d && G.d.models) || []).find((x) => x.id === id) || (G.live && G.live[id]); return m ? m.name : id; };
  function historyTable(m) {
    const rows = ((G.d && G.d.recent) || []).filter((j) => j.model_id === m.id).slice(0, 8).map((j) => jobRow(j, false));
    return table([['Quando'], ['Modo'], ['Stato'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore'], ['Chi']], rows, { empty: 'Nessuna negli ultimi ' + G.days + ' giorni' });
  }

  // ------------------------------------------------------------------ Genera: lo spazio di lavoro di Studio, con il tuo account
  // Stessi passaggi della pagina Video di Studio (docs/studio/js/trasforma.js): preventivo dal server, avvisi da accettare una volta,
  // file nel nostro storage con link firmato, controllo del file, partenza con una chiave per clic, lavori e libreria.
  const ERR = {
    auth: 'Accedi di nuovo per continuare.', blocked: 'Questo account è bloccato.', rate: 'Troppe richieste in poco tempo: riprova tra un minuto.', soon: 'Questo strumento arriva a breve.',
    paused: 'In pausa: nessuna rotta può partire. Non ti abbiamo scalato crediti.', busy: 'Hai già due video in lavorazione: aspetta che uno finisca.', input_busy: 'Questo file è già in uso in un altro video.',
    provider: 'Il servizio non risponde: riprova tra poco. Ti abbiamo restituito i crediti.', prompt_short: 'Scrivi qualche parola in più.', prompt_long: 'Il testo è troppo lungo: accorcialo.',
    video_short: 'Il video deve durare almeno {min} secondi.', video_long: 'Il video può durare al massimo {max} secondi.', video_small: 'Risoluzione troppo bassa: almeno {min} pixel per lato.',
    video_big: 'Risoluzione troppo alta: al massimo {max} pixel per lato.', video_shot: 'Ogni inquadratura può durare al massimo {max} secondi.', video_cuts: 'Il video ha troppi stacchi.',
    image_small: 'Foto troppo piccola: almeno {min} pixel per lato.', image_big: 'Foto troppo grande: al massimo {max} pixel per lato.', image_ratio: 'La foto è troppo stretta o troppo larga.',
    need_video: 'Carica il video.', need_image: 'Carica la foto.', input_gone: 'Il file non è più disponibile: caricalo di nuovo.', in_type: 'Formato non supportato: MP4 o MOV, oppure JPG, PNG o WebP.',
    in_size: 'File non valido: prova con un altro.', model: 'Questo modello non è disponibile.', cancel_late: 'È già in lavorazione: non si può più annullare.',
    moderation_down: 'Il controllo di sicurezza non risponde: riprova tra poco. Non ti abbiamo scalato crediti.', gone: 'Non lo troviamo più: aggiorna i dati.', reload: 'Qualcosa non torna: aggiorna la pagina e riprova.',
    upload_failed: 'Il caricamento non è riuscito: controlla la connessione e riprova.', up_big: 'Il file è troppo pesante per essere caricato.',
    declare_rights: 'Conferma che hai il diritto di usare questi file.', declare_faces: 'Conferma che le persone che si vedono sono d’accordo.',
  };
  const SAME = { ref_small: 'image_small', ref_big: 'image_big', ref_ratio: 'image_ratio', input: 'input_gone', input_meta: 'input_gone', provider_down: 'provider', provider_params: 'provider', provider_reply: 'provider',
    input_link: 'provider', not_ready: 'paused', provider_off: 'paused', moderation_off: 'moderation_down', job: 'gone', asset: 'gone', bad_key: 'reload', bad_mode: 'reload', bad_request: 'reload',
    bad_price: 'reload', consent_version: 'reload', too_large: 'reload' };
  const MOD = { minori: 'Niente minori in queste situazioni. Cambia il testo.', sesso: 'Niente nudo o contenuti sessuali. Cambia il testo.', persone_reali: 'Niente nomi di persone vere o famose.',
    violenza: 'Violenza troppo esplicita: rendila più leggera.', odio: 'Il testo contiene odio o molestie.', autolesionismo: 'Non possiamo fare questo tema.', illegale: 'Il testo chiede qualcosa di illegale o pericoloso.',
    inganno: 'Niente finti notiziari, documenti o messaggi di aziende vere.', sicurezza: 'Il testo non ha passato il controllo di sicurezza: prova a scriverlo in un altro modo.' };
  const INMSG = { sesso: 'Il file ha nudo o contenuti sessuali.', minori: 'Sembra esserci una persona minorenne.', minor: 'Sembra esserci una persona minorenne.', violenza: 'Il file ha violenza esplicita.',
    odio: 'Il file ha contenuti d’odio.', illegale: 'Il file mostra qualcosa di illegale o pericoloso.', personaggio_pubblico: 'Sembra esserci un personaggio famoso o un politico.', blocked: 'Il file non ha passato il controllo.',
    check_down: 'Il controllo del file non risponde: riprova tra poco.', bad_file: 'Non riusciamo ad aprire il file.', bad_type: 'Non è un video o una foto che riusciamo a leggere.', no_video: 'Nel file non c’è un video.',
    too_long: 'Il video è troppo lungo.', too_short: 'Il video è troppo corto.', too_small: 'Risoluzione troppo bassa.', too_big: 'Il file è troppo pesante.' };
  const fill = (s, d) => String(s).replace(/\{(\w+)\}/g, (_, k) => (d && d[k] != null ? d[k] : ''));
  function errMsg(e) {
    if (!e) return 'Qualcosa non ha funzionato. Riprova tra poco.';
    if (e.net || !navigator.onLine) return 'Sei offline o Studio non risponde: riprova tra poco.';
    const d = e.data || {}, c = SAME[e.code] || e.code || '';
    if (c === 'plan') return 'Incluso dal piano ' + (PLAN[d.minPlan] || 'Starter') + ' in su.';
    if (c === 'credits') return 'Ti servono ' + num(d.credits) + ' crediti.';
    if (c === 'price_changed') return 'Il prezzo è cambiato: ora costa ' + num(d.credits) + ' crediti.';
    if (c === 'prompt_blocked') return MOD[d.cat] || MOD.sicurezza;
    if (c === 'video_fps') return d.min ? 'Servono almeno ' + d.min + ' fotogrammi al secondo.' : 'Al massimo ' + d.max + ' fotogrammi al secondo.';
    if (c === 'refs_count') return Number(d.min) > 0 ? 'Carica da ' + d.min + ' a ' + d.max + ' foto.' : 'Al massimo ' + d.max + ' foto.';
    if (c === 'in_big') return Number(d.max) > MAX.image ? 'Il video è troppo pesante: al massimo 100 MB.' : 'La foto è troppo pesante: al massimo 15 MB.';
    if (ERR[c]) return fill(ERR[c], d);
    return e.message || 'Qualcosa non ha funzionato. Riprova tra poco.';
  }
  const inputMsg = (i) => (!i ? INMSG.bad_file : i.error === 'blocked' ? INMSG[i.cat] || INMSG.blocked : INMSG[i.error] || INMSG.bad_file);
  function failMsg(j) {
    const e = String((j && j.error) || '');
    if (e === 'safety') return 'Il servizio ha bloccato il risultato per sicurezza.';
    if (e === 'label_failed') return 'Non è stato possibile aggiungere la scritta «Generato con AI».';
    if (['timeout', 'expired', 'stuck'].includes(e)) return 'Il servizio ci ha messo troppo.';
    return e ? MOD[e] || ERR[SAME[e] || e] || '' : '';
  }

  // ---- modulo dello strumento aperto
  const toolsLive = () => (G.liveList ? TOOLS.filter(([, mode]) => G.liveList.some((m) => (m.modes || []).includes(mode))) : []);
  const toolMode = (t) => (TOOLS.find(([k]) => k === (t || W.tool)) || [])[1] || 't2v';
  const isGen = () => toolMode(W.tool) === 't2v';
  const form = (t) => (W.f[t || W.tool] = W.f[t || W.tool] || { model: '', params: {}, prompt: '', video: null, image: null, refs: [], dec: false });
  const toolModels = (t) => (G.liveList || []).filter((m) => (m.modes || []).includes(toolMode(t || W.tool)));
  function model() {
    const f = form(), ms = toolModels();
    if (!ms.some((m) => m.id === f.model)) f.model = (ms.find((m) => m.ready) || ms[0] || {}).id || '';
    return ms.find((m) => m.id === f.model) || null;
  }
  const spec = () => { const m = model(); return (m && m.params && m.params[toolMode()]) || {}; };
  const inSpec = () => spec().input || {};
  function paramList() {
    const out = [];
    for (const [k, s] of Object.entries(spec())) {
      if (['input', 'prompt', 'fal', 'label'].includes(k) || !s || typeof s !== 'object') continue;
      if (Array.isArray(s.values)) out.push({ k, values: s.values, def: s.default });
      else if (typeof s.default === 'boolean') out.push({ k, bool: true, def: s.default });
    }
    return out;
  }
  function params() {
    const f = form(), out = {};
    for (const p of paramList()) { const v = f.params[p.k]; out[p.k] = p.bool ? (typeof v === 'boolean' ? v : p.def) : (p.values.includes(v) ? v : p.def); }
    return out;
  }
  const promptMax = () => { const m = model(); return Number((spec().prompt && spec().prompt.max) || (m && m.params && m.params.prompt_max) || 2000); };
  const promptMin = () => (isGen() ? 3 : Number((spec().prompt && spec().prompt.min) || 0));
  const slotNames = () => { const sp = inSpec(); return (SLOTS[toolMode()] || ['video', 'image', 'refs']).filter((n) => sp[n]); };
  const usedSlots = () => { const f = form(), sp = inSpec(), out = []; if (sp.video && f.video) out.push(f.video); if (sp.image && f.image) out.push(f.image); if (sp.refs) out.push(...f.refs.filter((s) => s.status !== 'bad')); return out; };
  function inputsBody() {
    const f = form(), sp = inSpec(), o = {};
    if (sp.video && f.video && f.video.status === 'ready') o.video = f.video.id;
    if (sp.image && f.image && f.image.status === 'ready') o.image = f.image.id;
    if (sp.refs) o.refs = f.refs.filter((s) => s.status === 'ready').map((s) => s.id);
    return o;
  }
  // cosa manca prima di poter chiedere il prezzo ('' = niente)
  function missing() {
    const f = form(), sp = inSpec();
    if (sp.video && (!f.video || f.video.status === 'bad')) return 'Carica il video';
    if (sp.image && (!f.image || f.image.status === 'bad')) return 'Carica la foto';
    if (sp.refs) { const ok = f.refs.filter((s) => s.status === 'ready').length; if (ok < Number(sp.refs.min || 0) && !f.refs.some((s) => s.status === 'up' || s.status === 'check')) return Number(sp.refs.min) > 1 ? 'Carica almeno ' + sp.refs.min + ' foto' : 'Carica una foto di riferimento'; }
    if (usedSlots().some((s) => s.status === 'up' || s.status === 'check')) return 'Attendi il controllo dei file';
    return '';
  }
  // Muovi e Sostituisci riguardano sempre persone; Modifica solo se nel video si vede qualcuno (lo dice il controllo del file)
  function needFaces() {
    if (W.q && W.qFor === qKey()) return !!W.q.faces;
    const mo = toolMode(); if (mo === 't2v') return false;
    if (mo !== 'v2v') return true;
    return usedSlots().some((s) => s.people && s.people !== 'none');
  }
  const qKey = () => { const m = model(); return m ? JSON.stringify([m.id, toolMode(), params(), inputsBody()]) : ''; };
  function changed() { W.goErr = ''; requote(); paint(); }
  function requote() {
    clearTimeout(W.qT);
    const m = model();
    if (!m || missing()) { W.qBusy = false; return; }
    const key = qKey();
    if (W.q && W.qFor === key && !W.qErr) return;
    if (W.qFor !== key) W.qErr = '';
    W.qBusy = true;
    W.qT = setTimeout(async () => {
      const my = ++W.qSeq;
      try { const r = await gen('quote', { model: m.id, mode: toolMode(), params: params(), inputs: inputsBody() }); if (my !== W.qSeq) return; W.q = r; W.qFor = key; W.qErr = ''; } catch (e) { if (my !== W.qSeq) return; W.q = null; W.qErr = errMsg(e); }
      W.qBusy = false; paint();
    }, 350);
  }
  function genWith(id) {
    const m = G.live && G.live[id]; if (!m) return;
    const t = TOOLS.find(([, mo]) => (m.modes || []).includes(mo));
    if (!t) return;
    W.tool = t[0]; form().model = id; W.q = null; W.view = null;
    if (G.tab !== 'genera') pick('genera'); else { paint(true); requote(); }
    requote();
  }

  // ---- file: caricamento nel nostro storage (link firmato da gen), poi il controllo del file
  const mimeOf = (file, kind) => { let m = String((file && file.type) || '').toLowerCase(); if (!MIMEK[m]) m = EXTM[String((file && file.name) || '').split('.').pop().toLowerCase()] || ''; return m && (!kind || MIMEK[m] === kind) ? m : ''; };
  function probe(file, kind) {
    return new Promise((resolve) => {
      let url = ''; try { url = URL.createObjectURL(file); } catch (e) { resolve(null); return; }
      const done = (v) => { clearTimeout(tm); resolve(v); }, tm = setTimeout(() => done({ url }), 5000);
      if (kind === 'image') { const im = new Image(); im.onload = () => done({ url, width: im.naturalWidth, height: im.naturalHeight }); im.onerror = () => done({ url }); im.src = url; return; }
      const v = document.createElement('video'); v.muted = true; v.preload = 'metadata';
      v.onloadedmetadata = () => done({ url, duration: Number.isFinite(v.duration) ? v.duration : null }); v.onerror = () => done({ url }); v.src = url;
    });
  }
  function put(url, file, mime, onProgress, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) { reject({ abort: true }); return; }
      const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('content-type', mime);
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject({ code: x.status === 413 ? 'up_big' : 'upload_failed', data: {} }));
      x.onerror = () => reject({ code: 'upload_failed', data: {} }); x.onabort = () => reject({ abort: true });
      if (signal) signal.addEventListener('abort', () => x.abort(), { once: true });
      x.send(file);
    });
  }
  const sleep = (ms, signal) => new Promise((res, rej) => { if (signal && signal.aborted) { rej({ abort: true }); return; } const t = setTimeout(res, ms); if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej({ abort: true }); }, { once: true }); });
  async function waitInput(id, signal) {
    const end = Date.now() + 6 * 60000; let wait = 1500;
    while (Date.now() < end) {
      await sleep(wait, signal); wait = Math.min(3000, wait + 250);
      let j; try { j = await gen('input', { input: id }); } catch (e) { if (e.net || e.code === 'rate') continue; throw e; }
      const i = j.input || {};
      if (['ready', 'bad', 'deleted'].includes(i.status)) return i;
    }
    return { id, status: 'bad', error: 'check_down' };
  }
  let UID = 0;
  function dropSlot(s) { if (!s) return; try { s.ctrl && s.ctrl.abort(); } catch (e) { /* */ } if (s.url && s.url.startsWith('blob:')) URL.revokeObjectURL(s.url); }
  async function addFiles(name, files) {
    const f = form(), sp = inSpec(), kind = name === 'video' ? 'video' : 'image';
    if (name === 'refs') { const room = Math.max(0, Number(sp.refs.max || 4) - f.refs.filter((s) => s.status !== 'bad').length); files = files.slice(0, room); } else files = files.slice(0, 1);
    for (const file of files) addFile(name, kind, file);
  }
  async function addFile(name, kind, file) {
    const f = form(), tool = W.tool;
    const s = { uid: ++UID, kind, status: 'up', pct: 0, url: '', err: '', id: '', people: null, ctrl: new AbortController(), name: file.name || '' };
    if (name === 'refs') f.refs.push(s); else { dropSlot(f[name]); f[name] = s; }
    const mime = mimeOf(file, kind);
    if (!mime) { s.status = 'bad'; s.err = ERR.in_type; changed(); return; }
    if (file.size > MAX[kind]) { s.status = 'bad'; s.err = kind === 'video' ? 'Il video è troppo pesante: al massimo 100 MB.' : 'La foto è troppo pesante: al massimo 15 MB.'; changed(); return; }
    changed();
    probe(file, kind).then((p) => { if (p && p.url) { s.url = p.url; s.dur = p.duration; } if (W.tool === tool) paint(); });
    try {
      const r = await gen('upload', { mime, bytes: file.size });
      const url = String((r.upload && r.upload.url) || '');
      if (!url.startsWith(SB_URL + '/storage/v1/')) throw { code: 'upload_failed', data: {} };   // solo il nostro storage
      await put(url, file, mime, (p) => { s.pct = p; if (s.bar) s.bar.style.width = Math.round(p * 100) + '%'; }, s.ctrl.signal);
      const pr = await gen('prep', { input: r.input.id });
      s.id = (pr.input || r.input).id; s.status = 'check'; if (W.tool === tool) paint();
      const i = await waitInput(s.id, s.ctrl.signal);
      if (i.status === 'ready') { s.status = 'ready'; s.people = i.people || null; } else { s.status = 'bad'; s.err = inputMsg(i); }
    } catch (e) { if (e && e.abort) return; s.status = 'bad'; s.err = errMsg(e); }
    if (W.tool === tool) changed(); else requote();
  }
  function removeSlot(name, s) {
    const f = form(); dropSlot(s);
    if (name === 'refs') f.refs = f.refs.filter((x) => x !== s); else if (f[name] === s) f[name] = null;
    f.dec = false; changed();
  }

  // ---- lavori e libreria (la tua, con il tuo account)
  let wT = 0;
  async function loadWork() {
    W.loaded = true; W.libBusy = true;
    try {
      const [j, l] = await Promise.all([gen('jobs'), gen('library', { act: 'list' })]);
      W.open = j.open || []; W.failed = j.recent || []; W.assets = l.items || []; W.more = !!l.more; W.libErr = '';
    } catch (e) { W.libErr = errMsg(e); if (!W.assets) W.assets = []; }
    W.libBusy = false; paint(); pollJobs();
  }
  async function moreLib() {
    if (W.libBusy || !W.assets || !W.assets.length) return;
    W.libBusy = true; paint();
    try { const l = await gen('library', { act: 'list', before: W.assets[W.assets.length - 1].created }); W.assets = W.assets.concat(l.items || []); W.more = !!l.more; } catch (e) { toast(errMsg(e)); }
    W.libBusy = false; paint();
  }
  function pollJobs() {
    clearTimeout(wT);
    if (!W.open.length || S.view !== 'god') return;
    wT = setTimeout(async () => {
      try {
        const was = new Set(W.open.map((j) => j.id));
        const j = await gen('jobs');
        W.open = j.open || []; W.failed = j.recent || [];
        const ended = [...was].filter((id) => !W.open.some((x) => x.id === id));
        if (ended.length) {
          const l = await gen('library', { act: 'list' }); W.assets = l.items || []; W.more = !!l.more;
          // il lavoro che stavi guardando è finito: sul palco va il suo video (o il motivo per cui non è riuscito)
          if (W.view && W.view.job && ended.includes(W.view.job)) {
            const st = await gen('status', { job: W.view.job }).catch(() => null);
            if (st && st.asset && st.asset.id) W.view = { asset: st.asset.id };
            else if (st && st.job) { W.failed = [st.job].concat(W.failed.filter((x) => x.id !== st.job.id)); W.view = { job: st.job.id }; }
          }
          if (G.d) loadGod(true).then(() => paint(), () => {});
        }
      } catch (e) { /* riprova al prossimo giro */ }
      paint(); pollJobs();
    }, 5000);
  }
  async function cancelJob(j) {
    if (!(await askOk('I crediti tornano sul tuo saldo.', { title: 'Annullare la generazione?', ok: 'Annulla la generazione', no: 'Continua' }))) return;
    try { await gen('cancel', { job: j.id }); toast('Annullata'); } catch (e) { toast(errMsg(e)); }
    loadWork();
  }
  async function favAsset(a) {
    try { await gen('library', { act: 'fav', asset: a.id, on: !a.favorite }); a.favorite = !a.favorite; } catch (e) { toast(errMsg(e)); }
    paint();
  }
  async function delAsset(a) {
    if (!(await askOk('Il video sparisce dalla tua libreria di Studio.', { title: 'Eliminare il video?', ok: 'Elimina', danger: true }))) return;
    try { await gen('library', { act: 'del', asset: a.id }); W.assets = W.assets.filter((x) => x.id !== a.id); if (W.view && W.view.asset === a.id) W.view = null; toast('Eliminato'); } catch (e) { toast(errMsg(e)); }
    paint();
  }
  async function dlAsset(a) {
    try { const r = await gen('library', { act: 'url', asset: a.id }); const u = String(r.url || ''); if (!u.startsWith(SB_URL + '/storage/v1/')) throw { code: 'gone', data: {} }; const link = el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }); document.body.append(link); link.click(); link.remove(); }
    catch (e) { toast(errMsg(e)); }
  }
  function reuse(a) {
    const t = TOOLS.find(([, mo]) => mo === 't2v');
    if (!t || !a.prompt) return;
    W.tool = t[0]; const f = form(); if (G.live && G.live[a.model]) f.model = a.model;
    f.prompt = a.prompt; if (a.params && typeof a.params === 'object') f.params = Object.assign({}, a.params);
    if (W.el) W.el.ta.value = f.prompt;
    W.view = null; changed();
    if (W.el) W.el.ta.focus();
  }

  // ---- avvisi da accettare una volta (gli stessi di Studio, registrati in ai_consents con il tuo account)
  function askConsent(list) {
    return new Promise((resolve) => {
      const genOnly = list.every((v) => String(v).startsWith('studio-gen'));
      const rules = genOnly ? ['Niente persone reali riconoscibili senza il loro permesso, niente minori, niente personaggi famosi o politici.', 'Il video è creato dall’AI: non usarlo per ingannare o fare del male a qualcuno.',
        'Un controllo automatico con Claude, l’AI di Anthropic, legge la tua frase per bloccare i contenuti vietati. Il video lo crea fal.ai, negli Stati Uniti, che riceve solo la frase, senza il tuo nome né la tua email.']
        : ['Usa solo video e foto tuoi, o che hai il diritto di usare. Il video di un altro preso da TikTok o Instagram non si riusa: rifai il trend con un video tuo.', 'Niente persone senza il loro permesso, niente minori, niente personaggi famosi o politici.',
          'Il risultato è creato dall’AI: non usarlo per ingannare o fare del male a qualcuno. Sostituisci persone mette sempre la scritta «Generato con AI».',
          'Un controllo automatico con Claude, l’AI di Anthropic, guarda alcuni fotogrammi per bloccare i contenuti vietati. Il video lo crea fal.ai, negli Stati Uniti, che riceve i file senza il tuo nome né la tua email. I file caricati si cancellano a fine lavoro, e comunque entro due giorni.'];
      let done = false;
      const end = (v) => { if (done) return; done = true; bg.remove(); document.removeEventListener('keydown', esc, true); resolve(v); };
      const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } };
      document.addEventListener('keydown', esc, true);
      const err = el('div', { class: 'err gd-err', hidden: true });
      const ok = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
        ok.disabled = true; err.hidden = true;
        try { await gen('consent', { versions: list }); end(true); } catch (e) { ok.disabled = false; err.hidden = false; err.textContent = errMsg(e); }
      } }, 'Accetto e continuo');
      const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) end(false); } },
        el('div', { class: 'modal gd-modal gd-cons', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Prima di iniziare' },
          el('div', { class: 'row' }, el('h2', { class: 'grow' }, 'Prima di iniziare'), el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: () => end(false) })),
          el('p', { class: 'gd-lead' }, genOnly ? 'Tre regole per generare con l’AI.' : 'Quattro regole per usare Trasforma.'),
          el('ul', { class: 'gd-rules-l' }, ...rules.map((r) => el('li', null, el('span', { class: 'gd-ri' }, svgPath(IC.check, 13, 3)), el('span', null, r)))),
          el('p', { class: 'gd-legal-l' }, 'Continuando accetti i ', el('a', { href: SITE + '/termini.html', target: '_blank', rel: 'noopener noreferrer' }, 'Termini'), ' e la ', el('a', { href: SITE + '/privacy.html', target: '_blank', rel: 'noopener noreferrer' }, 'Privacy'), '.'),
          err,
          el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: () => end(false) }, 'Annulla'), ok)));
      document.body.append(bg);
      setTimeout(() => ok.focus(), 40);
    });
  }

  // ---- partenza: una chiave per clic (doppio clic o rete che riprova = un solo lavoro e un solo addebito)
  function blocker() {
    const m = model(), q = W.q, f = form();
    if (!G.liveList) return G.liveErr ? 'Studio non risponde' : 'Carico i modelli…';
    if (!m) return 'Nessun modello per questo strumento';
    const qq = q && W.qFor === qKey() ? q : null;
    if (qq ? !qq.ready : !m.ready) return 'In pausa: nessuna rotta può partire';
    const miss = missing(); if (miss) return miss;
    if (f.prompt.trim().length < promptMin()) return isGen() ? 'Descrivi il video' : 'Scrivi cosa cambiare';
    if (W.qErr) return W.qErr;
    if (!q || W.qFor !== qKey()) return W.qBusy ? 'Calcolo il prezzo…' : 'Calcolo il prezzo…';
    if (!q.ready) return 'In pausa: nessuna rotta può partire';
    if (q.soon) return 'Non ancora aperto a questo account';
    if (q.locked) return 'Incluso dal piano ' + (PLAN[q.minPlan] || 'Starter') + ' in su';
    if (!q.enough) return 'Crediti non sufficienti · saldo ' + num(q.balance);
    if (W.busy) return 'Invio…';
    return '';
  }
  async function startGen() {
    if (blocker()) return;
    const f = form(), m = model(), q = W.q, gen0 = isGen();
    if (!gen0 && !f.dec) { W.goErr = 'Spunta la casella per continuare.'; paint(); return; }
    if (!(await askOk(num(q.credits) + ' crediti dal tuo saldo e un costo reale dal fornitore.', { title: 'Generare il video?', ok: 'Genera' }))) return;
    W.busy = true; W.goErr = ''; paint();
    const body = { model: m.id, mode: toolMode(), params: params(), inputs: inputsBody(), prompt: f.prompt.trim(), credits: q.credits, key: uuid(), surface: 'web' };
    if (!gen0) body.declare = { rights: true, faces: !!(needFaces() && f.dec) };
    const run = async () => {
      try {
        if (Array.isArray(q.missing) && q.missing.length) {
          if (!(await askConsent(q.missing))) return;
          q.missing = [];
        }
        const r = await gen('start', body);
        const job = r.job;
        usedSlots().forEach(dropSlot); f.video = null; f.image = null; f.refs = []; f.dec = false;
        W.q = null; W.open = [job].concat(W.open.filter((j) => j.id !== job.id)); W.view = { job: job.id };
        toast(r.again ? 'Era già partita: nessun secondo addebito' : 'Partita');
        pollJobs(); setTimeout(toStage, 0);
      } catch (e) {
        const d = e.data || {};
        if (e.code === 'consent' && Array.isArray(d.missing) && d.missing.length) { if (await askConsent(d.missing)) return run(); return; }
        if (e.code === 'price_changed' && d.credits) { W.q = Object.assign({}, W.q, { credits: Number(d.credits), enough: W.q.balance >= Number(d.credits) }); }
        if (e.code === 'declare_faces' && W.q) W.q = Object.assign({}, W.q, { faces: true });
        if (e.code === 'input_gone') { usedSlots().forEach(dropSlot); f.video = null; f.image = null; f.refs = []; }
        W.goErr = errMsg(e);
      }
    };
    try { await run(); } finally { W.busy = false; changed(); }
  }

  // ---- disegno di Genera: lo scheletro resta, le parti si aggiornano
  function paneGen() {
    if (!W.root) buildGen();
    gwUpdate();
    return [W.bar, W.root];
  }
  function buildGen() {
    const ta = el('textarea', { class: 'gw-ta', rows: '4', 'data-k': 'prompt', 'aria-label': 'Testo', oninput: () => { form().prompt = ta.value; W.goErr = ''; gwFoot(); gwCount(); } });
    W.el = {
      tools: el('div', { class: 'seg gw-tools', role: 'tablist', 'aria-label': 'Strumento' }),
      models: el('div', { class: 'gw-models', role: 'radiogroup', 'aria-label': 'Modello' }),
      slots: el('div', { class: 'gw-slots' }),
      plab: el('span', null, 'Testo'), cnt: el('small', { class: 'gw-cnt' }), ta,
      opts: el('div', { class: 'gw-opts' }),
      dec: el('div', { class: 'gw-dec' }),
      foot: el('div', { class: 'gw-foot' }),
      stage: el('div', { class: 'gw-stage' }),
      lib: el('div', { class: 'gw-lib' }),
    };
    const E = W.el;
    W.bar = el('div', { class: 'gw-barbox' });
    W.root = el('div', { class: 'gw' },
      el('section', { class: 'card gw-comp', 'aria-label': 'Nuova generazione' },
        E.tools,
        el('div', { class: 'gw-sec' }, el('div', { class: 'gw-lab' }, el('span', null, 'Modello')), E.models),
        E.slots,
        el('div', { class: 'gw-sec' }, el('label', { class: 'gw-lab' }, E.plab, E.cnt), ta),
        E.opts, E.dec, E.foot),
      el('div', { class: 'gw-right' }, E.stage, E.lib));
  }
  function gwUpdate() {
    if (!W.el) return;
    const act = document.activeElement, k = act && W.root.contains(act) && act.dataset ? act.dataset.k : '';
    const tl = toolsLive();
    if (!tl.some(([t]) => t === W.tool)) W.tool = tl.length ? tl[0][0] : 'crea';
    const f = form();
    if (W.el.ta.value !== f.prompt && document.activeElement !== W.el.ta) W.el.ta.value = f.prompt;
    W.el.ta.maxLength = promptMax();
    W.el.ta.placeholder = isGen() ? 'Descrivi la scena: chi, dove, cosa succede, la luce' : 'Cosa cambiare (facoltativo)';
    W.el.plab.textContent = isGen() ? 'Descrivi il video' : promptMin() > 0 ? 'Cosa cambiare' : 'Cosa cambiare · facoltativo';
    rc(W.bar, statusBar());
    gwTools(tl); gwModels(); gwSlots(); gwOpts(); gwDec(); gwCount(); gwFoot(); gwStage(); gwLib();
    // al primo disegno (o quando arrivano i modelli) il prezzo si chiede da solo
    if (!W.qBusy && !W.qErr && model() && !missing() && (!W.q || W.qFor !== qKey())) requote();
    if (k && k !== 'prompt') { const n = W.root.querySelector('[data-k="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]'); if (n && n !== document.activeElement) n.focus({ preventScroll: true }); }
  }
  const same = (part, sig) => { if (W.sig[part] === sig) return true; W.sig[part] = sig; return false; };
  function gwTools(tl) {
    if (same('tools', JSON.stringify([tl.map((x) => x[0]), W.tool]))) return;
    rc(W.el.tools, ...tl.map(([t, , l]) => el('button', { type: 'button', role: 'tab', 'data-k': 't:' + t, 'aria-selected': String(W.tool === t), 'aria-pressed': String(W.tool === t),
      onclick: () => { if (W.tool === t) return; W.tool = t; W.q = null; W.qErr = ''; W.goErr = ''; if (W.view && !W.view.asset && !W.view.job) W.view = null; changed(); } }, l)));
    W.el.tools.hidden = tl.length < 2;
  }
  // prezzo in breve sotto il nome: quello salvato nel catalogo; senza catalogo, il listino che gen manda a Studio
  function livePrice(m) {
    const gm = ((G.d && G.d.models) || []).find((x) => x.id === m.id);
    if (gm) return priceShort(gm.price);
    const t = (m.prices || {})[toolMode()] || {}, v = [].concat(...Object.values(t).map((o) => Object.values(o || {}))).map(Number).filter((n) => n > 0);
    if (v.length) { const a = Math.min(...v), b = Math.max(...v); return (a === b ? num(a) : num(a) + '–' + num(b)) + ' cr'; }
    const r = priceShort(m.rates); return r === '—' ? '' : r;
  }
  function gwModels() {
    const ms = toolModels(), cur = model();
    if (same('models', JSON.stringify([W.tool, cur && cur.id, ms.map((m) => [m.id, m.ready, m.locked, m.soon]), !!G.liveList, G.liveErr]))) return;
    if (!G.liveList) { rc(W.el.models, G.liveErr ? el('div', { class: 'err gd-err' }, G.liveErr) : el('div', { class: 'gw-skel' })); return; }
    if (!ms.length) { rc(W.el.models, el('p', { class: 'muted' }, 'Nessun modello.')); return; }
    rc(W.el.models, ...ms.map((m) => {
      const on = cur && cur.id === m.id;
      const st = m.ready ? ['Pronto', 'ok'] : m.locked ? [PLAN[m.minPlan] || 'Piano', 'lock'] : ['In pausa', 'wait'];
      return el('button', { class: 'gw-mod' + (on ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(!!on), 'data-k': 'm:' + m.id,
        onclick: () => { if (on) return; form().model = m.id; form().params = {}; W.q = null; W.qErr = ''; changed(); } },
        logo(m, 34),
        el('span', { class: 'gw-mod-t' }, el('b', null, m.name), el('small', null, [TIER[m.tier] || m.tier, livePrice(m)].filter(Boolean).join(' · '))),
        el('span', { class: 'gw-st ' + st[1] }, el('i'), st[0]));
    }));
  }
  function gwSlots() {
    const f = form(), names = slotNames(), sp = inSpec();
    const sig = JSON.stringify([W.tool, model() && model().id, names, names.map((n) => (n === 'refs' ? f.refs : [f[n]]).map((s) => s && [s.uid, s.status, !!s.url, s.err]))]);
    if (same('slots', sig)) return;
    W.el.slots.hidden = !names.length;
    rc(W.el.slots, ...names.map((n) => {
      const kind = n === 'video' ? 'video' : 'image', list = n === 'refs' ? f.refs : f[n] ? [f[n]] : [];
      const lim = sp[n] || {}, max = n === 'refs' ? Number(lim.max || 4) : 1;
      const inp = el('input', { type: 'file', accept: ACCEPT[kind], hidden: true, multiple: n === 'refs' });
      inp.addEventListener('change', () => { const fl = Array.from(inp.files || []); inp.value = ''; if (fl.length) addFiles(n, fl); });
      const tiles = list.map((s) => slotTile(n, s, kind));
      const canAdd = list.filter((s) => s.status !== 'bad').length < max;
      const drop = canAdd ? el('button', { class: 'gw-drop' + (list.length ? ' sm' : ''), type: 'button', 'data-k': 'up:' + n, onclick: () => inp.click(),
        ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: (e) => e.currentTarget.classList.remove('over'),
        ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('over'); const fl = Array.from((e.dataTransfer && e.dataTransfer.files) || []); if (fl.length) addFiles(n, fl); } },
        svgPath(IC.up, 18), list.length ? null : el('span', null, el('b', null, kind === 'video' ? 'Carica un video' : n === 'refs' ? 'Carica le foto' : 'Carica una foto'), el('small', null, kind === 'video' ? 'MP4 o MOV · fino a 100 MB' : 'JPG, PNG o WebP · fino a 15 MB'))) : null;
      const hint = slotHint(n, lim);
      return el('div', { class: 'gw-sec' }, el('div', { class: 'gw-lab' }, el('span', null, INPUT[n] || n), el('small', null, hint)), el('div', { class: 'gw-tiles' + (n === 'refs' ? ' refs' : '') }, ...tiles, drop), inp);
    }));
  }
  // limiti in breve sopra il riquadro (gli altri li controlla il server e li dice in chiaro)
  function slotHint(n, l) {
    if (n === 'refs') return (l.min || 0) + '–' + (l.max || 4) + ' foto';
    const by = l.max_s_by && l.max_s_by.values ? Math.max(...Object.values(l.max_s_by.values).map(Number)) : 0;
    const mx = Math.max(Number(l.max_s || 0), by);
    if (n === 'video' && (l.min_s != null || mx)) return (l.min_s || 0) + '–' + (mx || '∞') + ' s';
    if (l.min_px) return 'almeno ' + l.min_px + ' px';
    return '';
  }
  function slotTile(n, s, kind) {
    const bar = el('i', { style: 'width:' + Math.round((s.pct || 0) * 100) + '%' }); s.bar = bar;
    const media = s.url ? (kind === 'video' ? (() => { const v = el('video', { src: s.url, muted: true, playsinline: true, preload: 'metadata' }); v.muted = true; return v; })() : el('img', { src: s.url, alt: '' })) : el('span', { class: 'gw-tile-ph' });
    const label = s.status === 'up' ? 'Caricamento' : s.status === 'check' ? 'Controllo' : s.status === 'ready' ? 'Pronto' : 'Non valido';
    return el('div', { class: 'gw-tile ' + s.status, title: s.err || s.name || '' }, media,
      s.status === 'up' ? el('span', { class: 'gw-prog' }, bar) : null,
      el('span', { class: 'gw-tag' }, s.status === 'ready' ? svgPath(IC.check, 11, 3) : null, label),
      s.err ? el('span', { class: 'gw-terr' }, s.err) : null,
      el('button', { class: 'gw-x', type: 'button', 'aria-label': 'Togli il file', 'data-k': 'x:' + s.uid, onclick: () => removeSlot(n, s) }, svgPath(IC.x, 12, 2.6)));
  }
  function gwOpts() {
    const pl = paramList(), p = params();
    if (same('opts', JSON.stringify([W.tool, model() && model().id, p, pl.map((x) => x.k)]))) return;
    W.el.opts.hidden = !pl.length;
    rc(W.el.opts, ...pl.map((d) => {
      if (d.bool) return el('button', { class: 'gw-sw', type: 'button', role: 'switch', 'aria-checked': String(!!p[d.k]), 'data-k': 'p:' + d.k,
        onclick: () => { form().params[d.k] = !p[d.k]; W.q = null; changed(); } }, el('span', null, PARAM[d.k] || d.k), el('i'));
      return el('div', { class: 'gw-opt' }, el('span', { class: 'gw-ol' }, PARAM[d.k] || d.k),
        el('div', { class: 'gw-seg', role: 'radiogroup', 'aria-label': PARAM[d.k] || d.k }, ...d.values.map((x) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(p[d.k] === x), 'data-k': 'p:' + d.k + ':' + x,
          onclick: () => { form().params[d.k] = x; W.q = null; changed(); } }, d.k === 'aspect_ratio' ? el('i', { class: 'gw-ar', style: 'aspect-ratio:' + String(x).replace(':', ' / ') }) : null, fmtVal(d.k, x)))));
    }));
  }
  function gwDec() {
    const f = form(), show = !isGen() && !!model(), faces = needFaces();
    if (same('dec', JSON.stringify([show, faces, f.dec]))) return;
    W.el.dec.hidden = !show;
    if (!show) { rc(W.el.dec); return; }
    const cb = el('input', { type: 'checkbox', 'data-k': 'dec' }); cb.checked = !!f.dec;
    cb.addEventListener('change', () => { form().dec = cb.checked; W.goErr = ''; gwFoot(); });
    rc(W.el.dec, el('label', { class: 'gw-check' }, cb, el('span', null, faces ? 'Ho il diritto di usare questi file e chi si vede mi ha dato il permesso' : 'Ho il diritto di usare questi file')));
  }
  function gwCount() {
    const n = W.el.ta.value.length, max = promptMax();
    W.el.cnt.textContent = n ? num(n) + ' / ' + num(max) : '';
  }
  function gwFoot() {
    const q = W.q && W.qFor === qKey() ? W.q : null, why = blocker();
    const btn = el('button', { class: 'btn primary gw-go', type: 'button', 'data-k': 'go', disabled: !!why, onclick: startGen }, W.busy ? 'Invio…' : 'Genera');
    rc(W.el.foot,
      el('div', { class: 'gw-price' }, el('b', null, q ? num(q.credits) : '—'), el('span', null, 'crediti'), q ? el('small', null, 'saldo ' + num(q.balance)) : null),
      btn,
      W.goErr || why ? el('p', { class: 'gw-why' + (W.goErr ? ' bad' : '') }, W.goErr || why) : null);
  }
  // palco: il risultato, il lavoro in corso o un esempio; si ridisegna solo quando cambia quello che mostra
  function stageItem() {
    const v = W.view;
    if (v && v.asset) { const a = (W.assets || []).find((x) => x.id === v.asset); if (a) return { a }; }
    if (v && v.job) { const j = W.open.find((x) => x.id === v.job) || W.failed.find((x) => x.id === v.job); if (j) return { j }; }
    return null;
  }
  let tickT = 0;
  function gwStage() {
    const it = stageItem(), f = form(), p = params();
    const ar = String((it && it.a && it.a.width && it.a.height ? it.a.width + ':' + it.a.height : null) || p.aspect_ratio || '16:9').replace(':', ' / ');
    const local = !it && (f.video && f.video.url ? { kind: 'video', url: f.video.url } : f.image && f.image.url ? { kind: 'image', url: f.image.url } : null);
    const sig = JSON.stringify([it && it.a ? ['a', it.a.id, it.a.url, it.a.favorite] : it && it.j ? ['j', it.j.id, it.j.status, it.j.queue] : null, ar, local && local.url, W.tool]);
    if (same('stage', sig)) return;
    clearInterval(tickT);
    const arn = ((x) => (x.length === 2 && x[0] > 0 && x[1] > 0 ? x[0] / x[1] : 16 / 9))(ar.split('/').map((x) => Number(x.trim())));
    const scr = el('div', { class: 'gw-screen', style: 'aspect-ratio:' + ar + ';--arn:' + arn.toFixed(4) });
    let bar = null;
    if (it && it.a) {
      const a = it.a, v = el('video', { src: a.url || '', controls: true, playsinline: true, loop: true, autoplay: !reduced(), muted: true, preload: 'metadata' }); v.muted = true;
      scr.append(v, el('span', { class: 'gw-chipd' }, modelName(a.model) + ' · ' + when(a.created)));
      bar = el('div', { class: 'gw-actions' },
        el('div', { class: 'gw-meta' }, el('b', null, modelName(a.model)), el('small', null, [a.duration ? Math.round(a.duration) + ' s' : '', a.width && a.height ? a.width + '×' + a.height : '', num(a.credits) + ' crediti', a.label ? 'con «Generato con AI»' : ''].filter(Boolean).join(' · '))),
        el('button', { class: 'btn sm', type: 'button', onclick: () => dlAsset(a) }, svgPath(IC.dl, 15), 'Scarica'),
        el('button', { class: 'btn sm' + (a.favorite ? ' on' : ''), type: 'button', 'aria-pressed': String(!!a.favorite), onclick: () => favAsset(a) }, svgPath(IC.star, 15), a.favorite ? 'Preferito' : 'Preferiti'),
        a.prompt ? el('button', { class: 'btn sm', type: 'button', onclick: () => reuse(a) }, svgPath(IC.redo, 15), 'Rifai') : null,
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Elimina il video', onclick: () => delAsset(a) }, svgPath(IC.trash, 15)));
    } else if (it && it.j) {
      const j = it.j, [l, c] = ST[j.status] || [j.status, 'no'], open = OPEN.includes(j.status);
      const t0 = Date.parse(j.created) || Date.now(), clock = el('span', { class: 'gw-clock' });
      const tick = () => { const s = Math.max(0, Math.round((Date.now() - t0) / 1000)); clock.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
      if (open) { tick(); tickT = setInterval(tick, 1000); }
      const steps = [['queued', 'In coda'], ['running', 'Generazione'], ['saving', 'Salvataggio']], at = ['new', 'prep', 'queued'].includes(j.status) ? 0 : j.status === 'running' ? 1 : 2;
      scr.classList.add(open ? 'busy' : 'fail');
      scr.append(el('div', { class: 'gw-run' },
        open ? el('div', { class: 'gw-steps' }, ...steps.map(([, sl], i) => el('span', { class: i < at ? 'done' : i === at ? 'on' : '' }, el('i'), sl))) : null,
        el('b', null, open ? l : 'Non riuscita'),
        open ? el('small', null, clock, j.queue ? ' · ' + j.queue + '° in coda' : '') : el('small', null, [failMsg(j), j.refunded ? 'Crediti restituiti' : ''].filter(Boolean).join(' · ') || 'Riprova tra poco.')));
      bar = el('div', { class: 'gw-actions' }, el('div', { class: 'gw-meta' }, el('b', null, modelName(j.model)), el('small', null, [MODE[j.mode] || j.mode, num(j.credits) + ' crediti'].join(' · '))), pill(l, c),
        open && ['new', 'queued'].includes(j.status) ? el('button', { class: 'btn sm', type: 'button', onclick: () => cancelJob(j) }, 'Annulla') : null);
    } else if (local) {
      const m = local.kind === 'video' ? (() => { const v = el('video', { src: local.url, controls: true, playsinline: true, preload: 'metadata', muted: true }); v.muted = true; return v; })() : el('img', { src: local.url, alt: '' });
      scr.append(m, el('span', { class: 'gw-chipd' }, 'Il tuo file'));
    } else {
      const s = SAMPLE[W.tool] || 'hw-drago', v = el('video', { poster: MEDIA + s + '.jpg', playsinline: true, loop: true, muted: true, preload: 'none', 'aria-hidden': 'true', tabindex: '-1' }); v.muted = true;
      if (!reduced()) { v.autoplay = true; v.preload = 'auto'; v.src = MEDIA + s + '.mp4'; }
      scr.classList.add('idle');
      scr.append(v, el('span', { class: 'gw-chipd' }, 'Esempio'), el('div', { class: 'gw-idle' }, el('b', null, isGen() ? 'Scrivi, scegli, genera' : 'Carica i file e genera'), el('small', null, 'Il risultato compare qui')));
    }
    rc(W.el.stage, scr, bar);
  }
  // sul telefono e sugli schermi stretti il palco sta sopra la libreria: ci si torna quando scegli un video
  const toStage = () => { if (matchMedia('(max-width: 1100px)').matches && W.el) W.el.stage.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); };
  // le tue generazioni: in corso, non riuscite nelle ultime 24 ore, video pronti (con il link firmato di un'ora)
  function gwLib() {
    const A = W.assets, view = W.view || {};
    const sig = JSON.stringify([A && A.map((a) => [a.id, a.favorite, a.url]), W.open.map((j) => [j.id, j.status]), W.failed.map((j) => j.id), view, W.more, W.libBusy, W.libErr]);
    if (same('lib', sig)) return;
    const tiles = [];
    for (const j of W.open) tiles.push(el('button', { class: 'gw-th run' + (view.job === j.id ? ' on' : ''), type: 'button', 'data-k': 'j:' + j.id, onclick: () => { W.view = { job: j.id }; paint(); toStage(); } },
      el('span', { class: 'gw-spin', 'aria-hidden': 'true' }), el('span', { class: 'gw-thl' }, (ST[j.status] || [j.status])[0])));
    for (const a of A || []) {
      const v = el('video', { src: (a.url || '') + (a.url ? '#t=0.1' : ''), muted: true, playsinline: true, preload: 'metadata', loop: true, 'aria-hidden': 'true', tabindex: '-1' }); v.muted = true;
      tiles.push(el('button', { class: 'gw-th' + (view.asset === a.id ? ' on' : ''), type: 'button', 'data-k': 'a:' + a.id, 'aria-label': modelName(a.model) + ', ' + when(a.created),
        onclick: () => { W.view = { asset: a.id }; paint(); toStage(); }, onpointerenter: () => { if (!reduced()) v.play().catch(() => {}); }, onpointerleave: () => { v.pause(); } },
        v, a.favorite ? el('span', { class: 'gw-fav' }, svgPath(IC.star, 12, 2.4)) : null, el('span', { class: 'gw-thl' }, a.duration ? Math.round(a.duration) + ' s' : modelName(a.model))));
    }
    for (const j of W.failed) tiles.push(el('button', { class: 'gw-th fail' + (view.job === j.id ? ' on' : ''), type: 'button', 'data-k': 'j:' + j.id, onclick: () => { W.view = { job: j.id }; paint(); toStage(); } },
      el('span', { class: 'gw-thx' }, svgPath(IC.x, 16, 2.4)), el('span', { class: 'gw-thl' }, j.status === 'cancelled' ? 'Annullata' : 'Non riuscita')));
    rc(W.el.lib,
      el('div', { class: 'gw-libh' }, el('h2', null, 'Le tue generazioni'), A ? el('small', null, num(A.length) + (W.more ? '+' : '')) : null),
      W.libErr ? el('div', { class: 'err gd-err' }, W.libErr) : null,
      !A ? el('div', { class: 'gw-grid' }, ...[0, 1, 2, 3].map(() => el('span', { class: 'gw-th sk' })))
        : tiles.length ? el('div', { class: 'gw-grid' }, ...tiles) : el('p', { class: 'gw-empty' }, 'Ancora niente: i tuoi video compaiono qui.'),
      W.more ? el('button', { class: 'btn sm', type: 'button', disabled: W.libBusy, onclick: moreLib }, W.libBusy ? 'Carico…' : 'Mostra altri') : null);
  }

  // ------------------------------------------------------------------ Clipping: la pipeline delle clip dal web che c'è già
  const WST = { queued: ['In coda', 'queued'], running: ['In corso', 'queued'], done: ['Riuscito', 'done'], failed: ['Non riuscito', 'bad'], cancelled: ['Annullato', 'no'] };
  const PLAT = { twitch: 'Twitch', kick: 'Kick', youtube: 'YouTube', drive: 'Google Drive', file: 'File', vimeo: 'Vimeo' };
  function paneClip() {
    const W2 = G.wc; if (!W2) return loading();
    const cost = (+W2.ai_usd || 0) + (+W2.server_usd || 0);
    const capPct = W2.cap_usd ? Math.min(100, Math.round(((+W2.month_usd || 0) / +W2.cap_usd) * 100)) : 0;
    const bad = W2.done + W2.failed && W2.failed / (W2.done + W2.failed) > 0.2;
    return [
      W2.paused ? el('div', { class: 'err' }, 'Clip dal web in pausa (webclip_paused).') : null,
      stats([['Lavori', num(W2.jobs), num(W2.users) + ' persone'], ['Riusciti', pct(W2.done, W2.done + W2.failed), num(W2.failed) + ' non riusciti', bad ? 'warn' : ''],
        ['In corso', num(W2.running), W2.avg_min != null ? 'media ' + String(W2.avg_min).replace('.', ',') + ' min' : null], ['Ore di video', String(W2.video_hours || 0).replace('.', ','), num(W2.credits) + ' crediti'],
        ['Costo', usd(cost), 'AI ' + usd(W2.ai_usd) + ' · server ' + usd(W2.server_usd)], ['Spesa del mese', usd(W2.month_usd), capPct + '% di ' + usd(W2.cap_usd), capPct >= 90 ? 'warn' : '']]),
      card('Lavori al giorno', dayBars(W2.series || [])),
      card('Ultimi lavori', table([['Quando'], ['Piattaforma'], ['Stato'], ['Video', 'num'], ['Clip', 'num'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore']],
        (W2.list || []).map((j) => { const [l, c] = WST[j.status] || [j.status, 'no']; return el('tr', null, td(when(j.created_at)), td(PLAT[j.platform] || j.platform), td(pill(l, c)), td(dur(j.duration), 'num'),
          td(num(j.clips), 'num'), td(num(j.credits) + (j.refunded ? ' · restituiti' : ''), 'num'), td(usd((+j.usd || 0) + (+j.srv || 0)), 'num'), td(dur(j.s), 'num'), td(j.error || '')); }),
        { empty: 'Nessun lavoro nel periodo' })),
    ];
  }
  // barre per giorno: riusciti pieni, gli altri tenui; i numeri esatti in "Vedi i numeri"
  function dayBars(series) {
    if (!series.length) return el('p', { class: 'muted' }, 'Nessun lavoro nel periodo.');
    const max = Math.max(1, ...series.map((x) => x.n)), Wd = 640, H = 120, bw = Wd / series.length;
    const svg = svgEl('svg', { viewBox: `0 0 ${Wd} ${H + 18}`, class: 'gd-bars', role: 'img', 'aria-label': 'Lavori al giorno: riusciti e non riusciti' });
    series.forEach((x, i) => {
      const h = Math.max(2, (x.n / max) * H), ho = (x.ok / max) * H, bx = i * bw + bw * 0.18, w = Math.max(2, bw * 0.64);
      const all = svgEl('rect', { x: bx, y: H - h, width: w, height: h, rx: 2, class: 'gd-bar-all' }); const t = svgEl('title', {}); t.textContent = x.d + ': ' + x.n + ' lavori, ' + x.ok + ' riusciti'; all.append(t);
      svg.append(all, svgEl('rect', { x: bx, y: H - ho, width: w, height: ho, rx: 2, class: 'gd-bar-ok' }));
    });
    const lab = (i, anchor) => { const tx = svgEl('text', { x: i * bw + bw / 2, y: H + 14, 'text-anchor': anchor, class: 'gd-bar-l' }); tx.textContent = dayShort(series[i].d); return tx; };
    svg.append(lab(0, 'start'), lab(series.length - 1, 'end'));
    const det = el('details', { class: 'gd-nums' }, el('summary', null, 'Vedi i numeri'), table([['Giorno'], ['Lavori', 'num'], ['Riusciti', 'num'], ['Costo', 'num']], series.slice().reverse().map((x) => el('tr', null, td(dayShort(x.d)), td(num(x.n), 'num'), td(num(x.ok), 'num'), td(usd(x.usd), 'num')))));
    return el('div', null, el('div', { class: 'gd-legend' }, el('span', null, el('i', { class: 'ok' }), 'Riusciti'), el('span', null, el('i'), 'Tutti')), svg, det);
  }

  // ------------------------------------------------------------------ Catalogo: i valori come sono, senza ricalcoli
  function paneCatalog() {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const cfg = D.config || {}, welcome = cfg.welcome_credits != null ? +cfg.welcome_credits : null;
    const mrows = (D.models || []).map((m) => {
      const rs = routesOf(m.id).sort((a, b) => a.priority - b.priority), r = rs[0];
      return el('tr', null, td(el('div', { class: 'gd-cell' }, el('b', null, m.name), el('small', null, (m.modes || []).map((x) => MODE[x] || x).join(', ') + (m.active ? '' : ' · spento')))),
        td(lines(priceLines(m.price))), td(r ? lines(costLines(r.cost)) : '—'), td(lines(marginLines(m, rs))),
        td(r ? (r.gdpr_ok ? pill('Ok', 'done') : pill('Manca', 'bad')) : '—'), td(r ? r.provider + (r.cost_checked ? ' · ' + dayShort(r.cost_checked) : '') : '—'));
    });
    const lrows = (D.models || []).map((m) => { const l = m.list_price || {}; const rest = Object.entries(l).filter(([k]) => !['source', 'checked', 'currency'].includes(k));
      return el('tr', null, td(m.name), td(l.source || '—'), td(lines(rest.map(([k, v]) => k + ': ' + (typeof v === 'object' ? Object.entries(v).map(([a, b]) => a + ' ' + b).join(' · ') : v) + (l.currency && typeof v === 'number' && /usd|per_|price/.test(k) ? ' ' + l.currency : '')))), td(l.checked ? dayShort(l.checked) : '—')); });
    const tile = (name, big, sub, off) => el('div', { class: 'gd-tile' + (off ? ' off' : '') }, el('span', null, name), el('b', null, big), sub ? el('small', null, sub) : null);
    return [
      el('div', { class: 'gd-ro' }, el('span', { class: 'gd-dot' }), 'Sola lettura · valori salvati nel database'),
      card('Modelli', table([['Modello'], ['Crediti NoonFrame'], ['Costo del fornitore'], ['Margine'], ['GDPR'], ['Fornitore']], mrows, { empty: 'Nessun modello' }),
        el('p', { class: 'gd-foot' }, 'Margine minimo di gen: ' + MIN_CR_PER_USD + ' crediti per 1 $ di costo (40%).')),
      el('div', { class: 'gd-two' },
        card('Piani', el('div', { class: 'gd-tiles' }, ...(D.plans || []).map((p) => tile(p.name, eur(p.price_eur), num(p.monthly) + ' crediti al mese' + (p.price_year_eur != null ? ' · ' + eur(p.price_year_eur) + ' all’anno' : ''), !p.active)))),
        card('Ricariche', el('div', { class: 'gd-tiles' }, ...(D.packs || []).map((p) => tile(p.name, eur(p.price_eur), num(p.credits) + ' crediti', !p.active))))),
      card('Offerte per tutti', (D.offers || []).length ? el('div', { class: 'gd-offers' }, ...(D.offers || []).map((o) => el('div', { class: 'gd-offer' },
        el('div', { class: 'grow' }, el('b', null, o.title || o.id), el('small', null, [AUD[o.audience] || o.audience, o.ends_at ? 'fino al ' + dayShort(o.ends_at) : ''].filter(Boolean).join(' · '))),
        o.badge ? pill(o.badge, 'done') : null, el('b', { class: 'gd-offer-p' }, o.price_eur != null ? eur(o.price_eur) : '—')))) : el('p', { class: 'muted' }, 'Nessuna offerta attiva.')),
      card('Regole di Studio V3', el('div', { class: 'gd-tiles three' },
        el('div', { class: 'gd-tile' }, el('span', null, 'Crediti di benvenuto'), el('b', null, welcome == null ? '—' : num(welcome)),
          welcome != null && welcome !== V3_WELCOME ? pill('Il documento V3 dice ' + V3_WELCOME, 'new') : pill('Come nel documento', 'done')),
        tile('Chi può generare', ACCESS[cfg.gen_access] || cfg.gen_access || '—', 'gen_access'),
        tile('Margine minimo', '40%', MIN_CR_PER_USD + ' cr per 1 $'))),
      el('details', { class: 'card gd-more' }, el('summary', null, 'Listino pubblico del fornitore'), table([['Modello'], ['Fonte'], ['Prezzi'], ['Controllato']], lrows)),
      el('p', { class: 'gd-foot' }, '«Piani Studio V3» e «pacchetti agenzie»: non trovati nel database.'),
    ];
  }

  // ------------------------------------------------------------------ Monitor
  function paneMonitor() {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const st = D.stats || [], tot = (k) => st.reduce((a, s) => a + (+s[k] || 0), 0);
    const n = tot('n'), done = tot('done'), h = D.health;
    const avg = (() => { const w = st.filter((s) => s.avg_s != null); const k = w.reduce((a, s) => a + s.done, 0); return k ? w.reduce((a, s) => a + s.avg_s * s.done, 0) / k : null; })();
    return [
      el('button', { class: 'gd-health ' + (!h ? 'wait' : h.ok ? 'ok' : 'bad'), type: 'button', onclick: () => go('status') }, el('span', { class: 'gd-dot ' + (!h ? 'wait' : h.ok ? 'ok' : 'bad') }),
        el('b', null, !h ? 'Controllo non ancora attivo' : h.ok ? 'Generazioni ok' : 'Generazioni con problemi'),
        h ? el('small', null, (h.detail || '') + (h.checked_at ? ' · ' + when(h.checked_at) : '')) : null, el('span', { class: 'gd-chev r', 'aria-hidden': 'true' })),
      stats([['Generazioni', num(n), G.days + ' giorni'], ['Riuscite', pct(done, n), num(tot('failed')) + ' non riuscite'], ['Crediti presi', num(tot('credits')), num(tot('refunded')) + ' restituiti'],
        ['Costo fornitore', usd(tot('usd')), 'stima dal listino'], ['Tempo medio', dur(avg)]]),
      card('Modelli a confronto', table([['Modello'], ['Generazioni', 'num'], ['Riuscite', 'num'], ['Media', 'num'], ['9 su 10 entro', 'num'], ['Crediti', 'num'], ['Costo', 'num'], ['Crediti per 1 $', 'num']],
        st.map((s) => el('tr', null, td(modelName(s.model_id)), td(num(s.n), 'num'), td(pct(s.done, s.n), 'num'), td(dur(s.avg_s), 'num'), td(dur(s.p90_s), 'num'), td(num(s.credits), 'num'), td(usd(s.usd), 'num'),
          td(+s.usd > 0 ? (s.credits / s.usd).toLocaleString('it-IT', { maximumFractionDigits: 0 }) : '—', 'num'))), { empty: 'Nessuna generazione nel periodo' })),
      card('Ultime generazioni', table([['Quando'], ['Modello'], ['Modo'], ['Stato'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore'], ['Chi']],
          (D.recent || []).map((j) => jobRow(j, true)), { empty: 'Nessuna generazione nel periodo' })),
        card('Errori', table([['Errore'], ['Volte', 'num'], ['Ultima']], (D.errors || []).map((e) => el('tr', null, td(e.error), td(num(e.n), 'num'), td(when(e.last)))), { empty: 'Nessun errore' })),
    ];
  }

  // ------------------------------------------------------------------ Pannelli speciali: le schede "Novità" della Home di Studio
  // Disegno identico a quello di Studio: stesse foto e video (noonframe.com/studio/media), stesse scritte in rilievo, stessi bottoni.
  // Gli id che Studio conosce hanno la loro scheda; gli altri usano il modello generico con il colore del tipo (come home.js).
  const NC = {
    'contest-gennaio': { media: 'contest', shade: 'ct', chip: 'chip-gold', color: '#FFC94D', tpl: 'contest' },
    creator: { media: 'creator', shade: 'ugc', chip: 'chip-pink-l', color: '#FF5A5F', tpl: 'ugc' },
    discord: { media: 'n-discord', shade: 'hl', chip: 'chip-dark', color: '#B9A2FF', tpl: 'discord' },
  };
  const KIND_COLOR = { contest: '#FFC94D', creators: '#FF5A5F', discord: '#B9A2FF', annuncio: '#B9A2FF' };
  const NCMEMO = new Map();
  let ncObs = null;
  function ncWatch(v) {
    if (reduced()) return;
    if (!ncObs && 'IntersectionObserver' in window) ncObs = new IntersectionObserver((list) => list.forEach((e) => { const x = e.target; if (e.isIntersecting) { if (!x.src) x.src = x.dataset.src; x.play().catch(() => {}); } else x.pause(); }), { threshold: 0.35 });
    if (ncObs) ncObs.observe(v);
  }
  // T = testi nella lingua scelta; o.still = solo la foto (anteprima mentre scrivi); o.ctx separa le copie della stessa scheda
  function ncCard(p, T, test, o = {}) {
    T = T || {};
    const key = JSON.stringify([o.ctx || '', p.id, p.kind, T, !!test, !!o.still]);
    if (!o.still && NCMEMO.has(key)) return NCMEMO.get(key);
    const k = NC[p.id], color = k ? k.color : KIND_COLOR[p.kind] || KIND_COLOR.annuncio;
    const s = (f) => (typeof T[f] === 'string' ? T[f] : '');
    const txt = (cls, f, fixed) => { const v = fixed != null ? fixed : s(f); return v ? el('span', { class: cls }, v) : null; };
    const arrow = () => svgPath(IC.arrow, 12, 2.6);
    const m = el('span', { class: 'nc-m', style: k ? 'background:#141414 url(' + MEDIA + k.media + '.jpg) 50% 50%/cover no-repeat' : null });
    if (k && !o.still) { const v = el('video', { muted: true, playsinline: true, loop: true, preload: 'none', poster: MEDIA + k.media + '.jpg', 'data-src': MEDIA + k.media + '.mp4', 'aria-hidden': 'true', tabindex: '-1' }); v.muted = true; m.append(v); ncWatch(v); }
    m.append(el('span', { class: 'nc-shade ' + (k ? k.shade : 'hl') }));
    if (s('chip')) m.append(el('span', { class: k ? k.chip : 'chip-dark' }, el('i'), el('span', null, s('chip'))));
    const tpl = k ? k.tpl : 'gen';
    if (tpl === 'contest' && (s('until') || s('date'))) m.append(el('span', { class: 'nc-date' }, s('until') ? el('span', null, s('until')) : null, s('date') ? el('b', null, s('date')) : null));
    let hl, b3 = null;
    if (tpl === 'contest') { hl = el('span', { class: 'hl3' }, txt('hl-s', 'l1'), txt('hl-gold', 'big'), txt('hl-w', 'l3')); if (s('cta')) b3 = el('span', { class: 'b3 b3-gold' }, s('cta')); }
    else if (tpl === 'ugc') { hl = el('span', { class: 'hl2' }, txt('hl-w2', 'l1'), txt('hl-ac', 'l2')); if (s('cta')) b3 = el('span', { class: 'b3 b3-ac' }, s('cta')); }
    else { hl = el('span', { class: 'hl3' }, txt('hl-s', 'l1'), tpl === 'discord' ? txt('hl-c', null, 'Discord') : txt('hl-c', 'big'), txt('hl-w hl-sm', 'l3')); if (s('cta')) b3 = el('span', { class: 'b3 b3-c' }, el('span', null, s('cta')), arrow()); }
    m.append(el('span', { class: 'nc-foot' }, hl, b3));
    if (test) m.append(el('span', { class: 'nc-team' }, 'Solo team'));
    const a = el('span', { class: 'nc' + (k ? '' : ' nc-gen'), style: '--nc:' + color + ';--hc:' + color }, m, s('title') ? el('span', { class: 'nc-t' }, s('title')) : null);
    if (!o.still) { NCMEMO.set(key, a); if (NCMEMO.size > 60) NCMEMO.delete(NCMEMO.keys().next().value); }
    return a;
  }
  function panePanels() {
    if (G.pOff) return offBox();
    const P = G.p; if (!P) return loading();
    const list = P.panels || [];
    return [
      el('div', { class: 'gd-notes' },
        el('div', { class: 'gd-note-i' }, el('span', { class: 'gd-dot wait' }), el('span', null, el('b', null, 'Sito online: '), 'mostra ancora le schede fisse. Questi pannelli arrivano con la prossima pubblicazione di Studio.')),
        !P.contest_public ? el('div', { class: 'gd-note-i' }, el('span', { class: 'gd-dot wait' }), el('span', null, el('b', null, 'Contest a premi: '), 'solo team finché non decidi sul regolamento (DPR 430/2001).')) : null),
      el('div', { class: 'gd-ptop' }, el('h2', null, 'Schede «Novità»'), el('span', { class: 'grow' }), el('button', { class: 'btn sm primary', type: 'button', onclick: () => panelModal(null) }, 'Nuovo annuncio')),
      el('div', { class: 'gd-panels' }, ...list.map((p) => panelCard(p, P.contest_public))),
      homePreview(),
    ];
  }
  // la fila "Novità" come la riceve Studio adesso (con il tuo account del team), vista da un utente o dal team
  function homePreview() {
    const seg = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Vista' }, ...[['user', 'Utente'], ['team', 'Team']].map(([k, l]) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(G.seenAs === k), 'aria-pressed': String(G.seenAs === k), onclick: () => { G.seenAs = k; paint(); } }, l)));
    let body;
    if (G.seenErr === 'off') body = el('p', { class: 'gd-st-msg' }, 'La lettura per Studio arriva con la migrazione.');
    else if (G.seenErr) body = el('p', { class: 'gd-st-msg' }, G.seenErr);
    else if (!G.seen) body = el('p', { class: 'gd-st-msg' }, 'Chiedo a Studio…');
    else {
      const items = G.seen.filter((x) => x && x.text && (G.seenAs === 'team' || !x.test));
      body = items.length ? el('div', { class: 'news' }, ...items.map((x) => ncCard(x, x.text, x.test, { ctx: 'home' }))) : el('p', { class: 'gd-st-msg' }, 'Nessuna scheda accesa: la sezione Novità non si vede.');
    }
    return el('section', { class: 'card gd-home' }, el('div', { class: 'gd-homeh' }, el('h2', { class: 'grow' }, 'Anteprima della Home'), seg), el('div', { class: 'gd-st gd-homeb' }, body));
  }
  function panelState(p, pub) {
    if (!p.enabled) return ['Spento', 'no'];
    const now = Date.now();
    if (p.starts_at && Date.parse(p.starts_at) > now) return ['Dal ' + dayShort(p.starts_at), 'queued'];
    if (p.ends_at && Date.parse(p.ends_at) <= now) return ['Finito', 'no'];
    if (p.test_only || (p.kind === 'contest' && !pub)) return ['Solo team', 'new'];
    return ['Per tutti', 'done'];
  }
  async function savePanel(p, patch, okMsg) {
    try { await sql('god_panel_save', Object.assign({ id: p.id, kind: p.kind }, patch)); toast(okMsg || 'Salvato'); await loadPanels(true); } catch (e) { toast(explain(e)); }
    paint();
  }
  const ptitle = (p) => (p.i18n && p.i18n.it && p.i18n.it.title) || p.id;
  function panelCard(p, pub) {
    const [lab, cls] = panelState(p, pub), lockedTeam = p.kind === 'contest' && !pub, T = (p.i18n && (p.i18n.it || {})) || {};
    const on = el('button', { class: 'tgl gd-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!p.enabled), onclick: async () => {
      if (!p.enabled && !(await askOk(p.test_only || lockedTeam ? 'Lo vedrà solo il team.' : 'Lo vedranno tutti gli utenti di Studio.', { title: 'Accendere «' + ptitle(p) + '»?', ok: 'Accendi' }))) return;
      savePanel(p, { enabled: !p.enabled }, p.enabled ? 'Spento' : 'Acceso');
    } }, el('span', null, 'Acceso'), el('i'));
    const team = el('button', { class: 'tgl gd-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!p.test_only || lockedTeam), disabled: lockedTeam, title: lockedTeam ? 'Bloccato finché non decidi sul regolamento' : null, onclick: async () => {
      if (p.test_only && !(await askOk('Se è acceso, lo vedranno tutti gli utenti di Studio.', { title: 'Mostrarlo a tutti?', ok: 'Mostra a tutti' }))) return;
      savePanel(p, { test_only: !p.test_only });
    } }, el('span', null, 'Solo team', lockedTeam ? el('small', null, 'Bloccato · DPR 430/2001') : null), el('i'));
    const pv = el('button', { class: 'gd-st gd-pvb', type: 'button', 'aria-label': 'Modifica «' + ptitle(p) + '»', onclick: () => panelModal(p) }, ncCard(p, T, p.test_only || lockedTeam, { ctx: 'grid' }));
    return el('section', { class: 'card gd-panel' + (p.enabled ? '' : ' off') }, pv,
      el('div', { class: 'gd-pinfo' }, el('div', { class: 'grow' }, el('b', null, PANEL_KIND[p.kind] || p.kind), el('small', null, p.updated_at ? 'Cambiato ' + when(p.updated_at) : p.id)), pill(lab, cls),
        el('button', { class: 'btn sm', type: 'button', onclick: () => panelModal(p) }, 'Modifica')),
      el('div', { class: 'gd-tgls' }, on, team));
  }
  // finestra di un pannello: testi nelle 6 lingue con l'anteprima vera, link, date, ordine
  function panelModal(p) {
    const isNew = !p;
    const P = p ? JSON.parse(JSON.stringify(p)) : { id: '', kind: 'annuncio', enabled: false, test_only: true, position: 100, link: null, i18n: {}, starts_at: null, ends_at: null };
    let lang = 'it';
    const keys = KFIELDS[P.kind] || KFIELDS.annuncio;
    const idIn = isNew ? el('input', { class: 'search', placeholder: 'nome-del-pannello', maxlength: '41', 'aria-label': 'Nome del pannello (lettere minuscole, numeri e trattini)' }) : null;
    const link = el('input', { class: 'search', placeholder: 'https://… oppure mailto:…', maxlength: '250', value: P.link || '', 'aria-label': 'Link' });
    const pos = el('input', { class: 'search', type: 'number', min: '0', max: '9999', value: String(P.position == null ? 100 : P.position), 'aria-label': 'Ordine' });
    const dt = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; const z = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); };
    const sa = el('input', { class: 'search', type: 'datetime-local', value: dt(P.starts_at), 'aria-label': 'Inizio' });
    const ea = el('input', { class: 'search', type: 'datetime-local', value: dt(P.ends_at), 'aria-label': 'Fine' });
    const segL = el('div', { class: 'seg gd-langs', role: 'tablist', 'aria-label': 'Lingua dei testi' });
    const fbox = el('div', { class: 'gd-fields' });
    const pv = el('div', { class: 'gd-st gd-pvbox' });
    const pid = () => (isNew ? idIn.value.trim().toLowerCase() || 'nuovo' : P.id);
    const paintPv = () => rc(pv, ncCard({ id: pid(), kind: P.kind }, P.i18n[lang] || {}, P.test_only || (P.kind === 'contest'), { still: true }));
    const paintFields = () => {
      rc(segL, ...LANGS.map(([k, l]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(lang === k), 'aria-pressed': String(lang === k), onclick: () => { lang = k; paintFields(); paintPv(); } },
        l, P.i18n[k] && P.i18n[k].title ? null : el('i', { 'aria-label': 'da tradurre' }, '·'))));
      const T = P.i18n[lang] = P.i18n[lang] || {};
      rc(fbox, ...FIELDS.filter(([k]) => keys.includes(k)).map(([k, l, mx]) => {
        const i = el('input', { class: 'search', maxlength: String(mx), value: T[k] || '', placeholder: lang !== 'it' && P.i18n.it && P.i18n.it[k] ? P.i18n.it[k] : '', 'aria-label': l + ' (' + lang + ')' });
        i.addEventListener('input', () => { T[k] = i.value; paintPv(); });
        return el('label', { class: 'gd-f' }, el('span', null, l), i);
      }));
    };
    paintFields(); paintPv();
    if (idIn) idIn.addEventListener('input', paintPv);
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const err = el('div', { class: 'err gd-err', hidden: true });
    const save = async () => {
      const id = isNew ? idIn.value.trim().toLowerCase() : P.id;
      const l = link.value.trim();
      if (l && !safeLink(l)) { err.hidden = false; err.textContent = 'Il link deve iniziare con https:// oppure mailto:'; return; }
      const iso = (v) => (v ? new Date(v).toISOString() : '');
      try {
        await sql('god_panel_save', { id, kind: P.kind, i18n: P.i18n, link: l, position: Number(pos.value || 100), starts_at: iso(sa.value), ends_at: iso(ea.value), ...(isNew ? { enabled: false, test_only: true } : {}) });
        close(); toast(isNew ? 'Annuncio creato (spento, solo team)' : 'Salvato'); await loadPanels(true); paint();
      } catch (e) { err.hidden = false; err.textContent = explain(e); }
    };
    const remove = isNew ? null : el('button', { class: 'btn danger', type: 'button', onclick: async () => {
      if (!(await askOk('La scheda sparisce dalla Home di Studio e dal pannello.', { title: 'Eliminare il pannello?', ok: 'Elimina', danger: true }))) return;
      try { await sql('god_panel_save', { id: P.id, op: 'remove' }); close(); toast('Eliminato'); await loadPanels(true); paint(); } catch (e) { err.hidden = false; err.textContent = explain(e); }
    } }, 'Elimina');
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'modal gd-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': isNew ? 'Nuovo annuncio' : 'Modifica pannello' },
        el('div', { class: 'row' }, el('h2', { class: 'grow' }, isNew ? 'Nuovo annuncio' : ptitle(P)), el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
        el('div', { class: 'gd-mgrid' },
          el('div', { class: 'gd-mcol' }, isNew ? el('label', { class: 'gd-f' }, el('span', null, 'Nome (minuscole, numeri, trattini)'), idIn) : null, segL, fbox),
          el('div', { class: 'gd-mcol' }, pv,
            el('label', { class: 'gd-f' }, el('span', null, 'Link (vuoto = quello di Studio)'), link),
            el('div', { class: 'gd-form' }, el('label', { class: 'gd-f' }, el('span', null, 'Inizio'), sa), el('label', { class: 'gd-f' }, el('span', null, 'Fine'), ea)),
            el('label', { class: 'gd-f' }, el('span', null, 'Ordine (più basso = prima)'), pos))),
        err,
        el('div', { class: 'row' }, remove, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: close }, 'Annulla'),
          el('button', { class: 'btn primary', type: 'button', onclick: save }, isNew ? 'Crea' : 'Salva'))));
    document.body.append(bg);
    setTimeout(() => (idIn || fbox.querySelector('input')).focus(), 30);
  }

  // ------------------------------------------------------------------ registrazione
  EXT.push({
    match: (v) => v === 'god',
    allowed: () => CAN('money'),
    load: async (v, force) => { if (force) { W.loaded = false; W.sig = {}; } await fetchTab(force); },
    render: (main) => paint(main),
    onGo: (v) => { if (v !== 'god') { clearTimeout(wT); clearInterval(tickT); } else if (W.open.length) pollJobs(); },
  });
})();
