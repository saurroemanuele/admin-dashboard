// Sezione "Studio" (view `god`, perm `money`, dic 2026): il centro di NoonFrame Studio (V3) nel pannello, dal documento
// "Admin Panel God". Schede: Anteprima (Studio vero, la pagina online di noonframe.com in una cornice, entrato con il tuo account
// Google del pannello oppure come un visitatore),
// Video, Foto, Audio, Musica, Clipping, Catalogo, Monitor, Pannelli (questa con il permesso `shop`).
// Catalogo completo (16 dic 2026): tutti i modelli di fal che Studio potrà offrire sono in gen_models, spenti e nascosti
// (migrazione 20261216040000_studio_catalogo_completo di VODcut, generata da tools/studio_catalogo.py). Quelli con
// params.info.wired = false gen non li sa ancora usare: qui sono «Da collegare». params.info = produttore, chi lo fa girare, paese,
// nota; list_price.endpoints = gli endpoint di fal. Prezzi: al secondo di video (per risoluzione), a foto, ogni 1.000 caratteri,
// al minuto (musica, doppiaggio, cambio voce), al secondo di audio (effetti sonori).
// Dati: rotta `god` (sola lettura: gen_models, gen_routes, piani, ricariche, offerte attive, lavori di Studio, controllo studio_gen),
// `webclip` (clip dal web), `god_panels` / `god_panel_save` (schede «Novità» di Studio, con audit). Da qui nessun prezzo si cambia:
// Catalogo mostra i valori salvati nel database, così come sono. «Pronto» si legge dal catalogo con le regole di gen (goodRoutes +
// margine minimo); lo stato vero lo decide sempre gen a ogni preventivo.
// Testi del database e dei lavori: sempre con el() (nodi di testo).
// Le schede dei pannelli sono disegnate come quelle della Home di Studio (tools/studio/build.py news(), docs/studio/js/home.js):
// se cambiano là, vanno cambiate anche qui (ncCard e god.css, parte .gd-st).
(function () {
  'use strict';
  SUB.Studio = 'Modelli, prezzi, prove e pannelli di NoonFrame Studio.';

  const TABS = [['anteprima', 'Anteprima'], ['video', 'Video'], ['foto', 'Foto'], ['audio', 'Audio'], ['musica', 'Musica'], ['clip', 'Clipping'], ['catalogo', 'Catalogo'], ['monitor', 'Monitor'], ['pannelli', 'Pannelli']];
  const KIND = { video: ['video', 'video'], foto: ['image', 'immagini'], audio: ['audio', 'audio e voce'], musica: ['music', 'musica'] };
  const KIND_TABS = Object.keys(KIND);
  const KIND_WORD = { video: 'Video', image: 'Foto', audio: 'Audio', music: 'Musica' };
  const MODE = { t2v: 'Testo → video', i2v: 'Foto → video', r2v: 'Riferimenti → video', motion: 'Muovi', recast: 'Sostituisci persone', v2v: 'Modifica il video',
    t2i: 'Testo → foto', i2i: 'Modifica la foto', tts: 'Testo → voce', sts: 'Cambia la voce', dub: 'Doppiaggio', sfx: 'Effetti sonori', iso: 'Isola la voce', music: 'Musica' };
  const RUNS = { fal: 'fal', partner: 'il produttore' };
  const TIER = { top: 'Top', bilanciato: 'Bilanciato', veloce: 'Veloce' };
  const PLAN = { free: 'Gratis', starter: 'Starter', pro: 'Pro', ultimate: 'Ultimate' };
  const ACCESS = { team: 'Solo il team', paid: 'Abbonati', off: 'Spenta' };
  const ST = { new: ['In partenza', 'queued'], prep: ['In preparazione', 'queued'], queued: ['In coda', 'queued'], running: ['In corso', 'queued'], saving: ['Salvataggio', 'queued'],
    done: ['Riuscita', 'done'], failed: ['Non riuscita', 'bad'], cancelled: ['Annullata', 'no'] };
  const PARAM = { duration: 'Durata', resolution: 'Risoluzione', aspect_ratio: 'Formato', audio: 'Audio', keep_audio: 'Tieni l’audio', orientation: 'Inquadratura', voice: 'Voce', voice_b: 'Seconda voce', instrumental: 'Solo strumentale' };
  const PVAL = { orientation: { video: 'Come il video', image: 'Come la foto' } };
  const INPUT = { video: 'Video di partenza', image: 'Foto', refs: 'Foto di riferimento' };
  const AUD = { all: 'Tutti', free: 'Chi non paga', paid: 'Chi paga', new: 'Nuovi iscritti', firstbuy: 'Mai comprato', firstsub: 'Mai abbonati' };
  const PANEL_KIND = { contest: 'Contest', discord: 'Discord', creators: 'Ricerca creator', annuncio: 'Annuncio' };
  // Studio online nelle 6 lingue (stessi indirizzi di hreflang della pagina)
  const PV_LANGS = [['it', 'IT', '/studio/'], ['en', 'EN', '/en/studio/'], ['fr', 'FR', '/fr/studio/'], ['de', 'DE', '/de/studio/'], ['pt', 'PT', '/pt/studio/'], ['es', 'ES', '/es/studio/']];
  // «In prova»: la versione nuova di Studio (Trasforma, Crea video, Clip) pubblicata solo per provarla da qui, solo in italiano
  // (vodcut-aggiornamenti: python tools/studio/build.py --anteprima). noonframe.com/studio resta quella di oggi.
  const PV_PROVA = '/anteprima/studio/';
  // Regola di gen (supabase/functions/gen/core.ts, MIN_CR_PER_USD = 220): una rotta parte solo se il prezzo vale almeno 220 crediti
  // per 1 $ di costo del fornitore, cioè il 40% di margine nel caso peggiore (abbonato Ultimate che usa tutti i crediti).
  // Qui serve solo a leggere la tabella: il controllo vero lo fa gen a ogni preventivo.
  const MIN_CR_PER_USD = 220;
  const V3_WELCOME = 20;   // crediti di benvenuto secondo il documento V3 del 14 dic 2026 (nel database oggi c'è un altro valore)
  const SITE = 'https://noonframe.com';
  const STUDIO = SITE + '/studio/';
  const MEDIA = SITE + '/studio/media/';
  const TAB_KEY = 'nf.admin.god.tab';
  const AS_KEY = 'nf.admin.god.pvas';
  const savedAs = () => { try { return localStorage.getItem(AS_KEY) === 'guest' ? 'guest' : 'me'; } catch (e) { return 'me'; } };
  const VER_KEY = 'nf.admin.god.pvver';
  const savedVer = () => { try { return localStorage.getItem(VER_KEY) === 'live' ? 'live' : 'prova'; } catch (e) { return 'prova'; } };

  const savedTab = () => { try { const t = localStorage.getItem(TAB_KEY); return TABS.some(([k]) => k === t) ? t : 'anteprima'; } catch (e) { return 'anteprima'; } };
  const G = S.god = { tab: savedTab(), days: 30, d: null, off: false, wc: null, p: null, pOff: false, err: '', pv: { dev: 'pc', lang: 'it', as: savedAs(), ver: savedVer() } };

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const usd = (n) => '$' + (+n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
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
    play: 'M8 5.5v13l11-6.5z', check: 'M5 12.5l4.5 4.5L19 7.5', reload: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
    pc: 'M3.5 5.5h17v11h-17zM9 20h6M12 16.5V20', phone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z',
  };

  // ------------------------------------------------------------------ dati
  async function loadGod(force) {
    if (G.d && !force) return;
    try { G.d = await sql('god', { days: G.days }); G.off = false; } catch (e) { if (isOff(e)) { G.off = true; G.d = null; return; } throw e; }
  }
  async function loadPanels(force) {
    if (G.p && !force) return;
    try { G.p = await sql('god_panels'); G.pOff = false; } catch (e) { if (isOff(e)) { G.pOff = true; G.p = null; return; } throw e; }
  }
  async function fetchTab(force) {
    const t = G.tab; G.err = '';
    try {
      if ([...KIND_TABS, 'catalogo', 'monitor'].includes(t)) await loadGod(force);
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
  // paint(main) = disegno completo (da app.js); paint() = aggiornamento. Nell'Anteprima la cornice di Studio non si ridisegna
  // (spostarla nella pagina la ricaricherebbe e perderesti dove sei arrivato): si rifà solo cambiando scheda, lingua o schermo.
  function paint(main) {
    const full = main === true;
    if (main && main !== true) { if (MAIN === main && G.tab === 'anteprima' && PV.root && MAIN.contains(PV.root)) return; MAIN = main; }
    if (S.view !== 'god' || !MAIN) return;
    if (!full && G.tab === 'anteprima' && PV.root && MAIN.contains(PV.root)) return;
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
    const pane = KIND[G.tab] ? () => paneKind(G.tab) : { anteprima: panePreview, clip: paneClip, catalogo: paneCatalog, monitor: paneMonitor, pannelli: panePanels }[G.tab];
    rc(ov, ...[].concat(pane()));
  }
  const offBox = () => card('Manca un passo sul database',
    el('p', { class: 'gd-lead' }, 'Lancia la migrazione 20261214120000_pannello_god_studio.sql dall’editor SQL, poi «Aggiorna i dati».'));

  // stato di Studio in una riga: pronti o in pausa (e perché), chi può generare, link a Studio
  function statusBar() {
    const D = G.d; if (!D) return null;
    const rs = (D.routes || []).filter((r) => r.active), gd = rs.filter((r) => r.gdpr_ok).length;
    const ready = (D.models || []).filter(isReady).length;
    let cls = 'wait', txt;
    if (ready > 0) { cls = 'ok'; txt = ready === 1 ? '1 modello pronto' : ready + ' modelli pronti'; }
    else txt = 'In pausa' + (rs.length && !gd ? ' · nessuna rotta ha l’ok GDPR' : !rs.length ? ' · nessuna rotta' : '');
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
  // risoluzioni in ordine (il database riordina le chiavi: «4K» finirebbe prima di «480p»); «base» = una sola misura
  const resRank = (k) => { const s = String(k); let x = s.match(/^(\d+(?:\.\d+)?)K$/i); if (x) return +x[1] * 1000; x = s.match(/^(\d+)p$/i); return x ? +x[1] : 0; };
  const byRes = (o) => Object.entries(o || {}).sort((a, b) => resRank(a[0]) - resRank(b[0]));
  const resLab = (k) => (k === 'base' ? 'Una misura' : k);
  const range = (o) => { const v = Object.values(o || {}).map(Number).filter((n) => n > 0); if (!v.length) return ''; const a = Math.min(...v), b = Math.max(...v); return a === b ? num(a) : num(a) + '–' + num(b); };
  // prezzo come è salvato, nella forma più corta: niente ricalcoli, solo i valori del listino di Studio
  function priceShort(p) {
    p = p || {};
    const extra = ['billed_s', 'in_s', 'img'].some((k) => p[k] != null);
    if (p.per_second && range(p.per_second)) return range(p.per_second) + ' cr/s';
    if (p.per_image && range(p.per_image)) return range(p.per_image) + ' cr/foto';
    if (p.per_1k_chars != null) return num(p.per_1k_chars) + ' cr/1.000 car.';
    if (p.per_min != null) return num(p.per_min) + ' cr/min';
    if (p.audio_s != null) return num(p.audio_s) + ' cr/s';
    if (p.out_s != null) return (extra ? 'da ' : '') + num(p.out_s) + ' cr/s';
    if (p.billed_s != null) return num(p.billed_s) + ' cr/s';
    if (p.img != null) return num(p.img) + ' cr/foto';
    return '—';
  }
  const PKNOWN = new Set(['per_second', 'per_image', 'per_1k_chars', 'round_k', 'per_min', 'round_min', 'audio_s', 'out_s', 'billed_s', 'in_s', 'img', 'min_out']);
  function priceLines(p) {
    p = p || {}; const out = [];
    for (const [res, v] of byRes(p.per_second)) out.push(res + ' · ' + num(v) + ' cr/s');
    for (const [res, v] of byRes(p.per_image)) out.push(resLab(res) + ' · ' + num(v) + ' cr per foto');
    if (p.per_1k_chars != null) out.push(num(p.per_1k_chars) + ' cr ogni 1.000 caratteri' + (p.round_k ? ' iniziati' : ''));
    if (p.per_min != null) out.push(num(p.per_min) + ' cr al minuto' + (p.round_min ? ' iniziato' : ''));
    if (p.audio_s != null) out.push(num(p.audio_s) + ' cr al secondo di audio');
    if (p.out_s != null) out.push(num(p.out_s) + ' cr/s di video');
    if (p.billed_s != null) out.push(num(p.billed_s) + ' cr/s conteggiato');
    if (p.in_s != null) out.push(num(p.in_s) + ' cr/s di partenza');
    if (p.img != null) out.push(num(p.img) + ' cr per foto');
    if (p.min_out != null) out.push('minimo ' + num(p.min_out) + ' s');
    for (const [k, v] of Object.entries(p)) if (!PKNOWN.has(k)) out.push(k + ': ' + JSON.stringify(v));
    return out.length ? out : ['—'];
  }
  const CKNOWN = new Set(['per_second', 'per_image', 'per_1k_chars', 'round_k', 'per_min', 'audio_s', 'round_min', 'out_s', 'in_s', 'tok_k', 'tok_s', 'img_tok', 'min_out']);
  function costLines(c) {
    c = c || {}; const out = [];
    for (const [res, v] of byRes(c.per_second)) out.push(res + ' · ' + usd(v) + '/s');
    for (const [res, v] of byRes(c.per_image)) out.push(resLab(res) + ' · ' + usd(v) + ' a foto');
    if (c.per_1k_chars != null) out.push(usd(c.per_1k_chars) + ' ogni 1.000 caratteri' + (c.round_k ? ' iniziati' : ''));
    if (c.per_min != null) out.push(usd(c.per_min) + ' al minuto' + (c.round_min ? ', arrotondato al minuto' : ''));
    if (c.audio_s != null) out.push(usd(c.audio_s) + ' al secondo di audio');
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
    if (price.per_second && cost.per_second) for (const [res, v] of byRes(price.per_second)) { const c = +cost.per_second[res]; if (c > 0) out.push([res, +v, c]); }
    if (price.per_image && cost.per_image) for (const [res, v] of byRes(price.per_image)) { const c = +cost.per_image[res]; if (c > 0) out.push([res === 'base' ? 'foto' : res, +v, c]); }
    for (const [k, lab] of [['per_1k_chars', '1.000 caratteri'], ['per_min', 'minuto'], ['audio_s', 'secondo']]) if (price[k] != null && +cost[k] > 0) out.push([lab, +price[k], +cost[k]]);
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
  // come goodRoutes di gen: attiva, ok GDPR, «ready» dal fornitore, tetto del mese non finito, prezzo sopra il margine minimo.
  // Unica eccezione (21 dic 2026, Muse Video 2): gen usa la rotta anche «pending» (pending_ok sulla rotta); qui si riconosce
  // dal campo params.info.eccezione del modello, perché la rotta del pannello non porta pending_ok.
  function okRoute(m, r) {
    const ready = r.enterprise_status === 'ready' || (r.enterprise_status === 'pending' && !!ecc(m));
    if (!r.active || !r.gdpr_ok || !ready) return false;
    if (+r.month_cap_usd > 0 && +r.month_usd >= +r.month_cap_usd) return false;
    const rows = ratioRows(m.price, r.cost);
    return rows.length > 0 && rows.every(([, cr, c]) => passes(cr, c));
  }
  const isReady = (m) => !!(m.active && m.visible && routesOf(m.id).some((r) => okRoute(m, r)));
  // info del catalogo (params.info): produttore, chi lo fa girare, paese, nota; wired = false → gen non lo sa ancora usare
  const infoOf = (m) => (m.params && typeof m.params.info === 'object' && m.params.info) || {};
  const wired = (m) => infoOf(m).wired !== false;
  const ecc = (m) => (typeof infoOf(m).eccezione === 'string' && infoOf(m).eccezione) || '';
  const noDpa = (rs) => rs.length > 0 && rs.every((r) => r.enterprise_status && r.enterprise_status !== 'ready');
  function modelState(m, rs) {
    if (noDpa(rs) && !(ecc(m) && rs.some((r) => r.enterprise_status === 'pending'))) return ['Senza DPA', 'bad', 'fal lo segna «' + rs[0].enterprise_status + '»: i suoi termini tolgono il DPA a questi modelli, quindi non si può usare con i file degli utenti.'];
    if (!wired(m)) return ['Da collegare', 'queued', 'È nel catalogo con prezzo e costo, ma Studio non sa ancora usarlo: va collegato nella funzione gen. Fino ad allora resta spento e nessun utente lo vede.'];
    if (!m.active) return ['Spento', 'no', 'Spento nel catalogo'];
    if (!m.visible) return ['Nascosto', 'no', 'Nascosto in Studio'];
    if (isReady(m)) return ['Pronto', 'done', rs.some((r) => r.enterprise_status !== 'ready') ? ecc(m) : ''];
    let why = 'Prezzo sotto il margine minimo o tetto del mese finito';
    if (!rs.length) why = 'Nessuna rotta verso un fornitore';
    else if (!rs.some((r) => r.active)) why = 'Rotte spente';
    else if (!rs.some((r) => r.active && r.gdpr_ok)) why = 'Manca l’ok GDPR (DPA del fornitore)';
    else if (!rs.some((r) => r.active && r.gdpr_ok && r.enterprise_status === 'ready')) why = 'Il fornitore non lo segna «enterprise ready»';
    else if (rs.every((r) => +r.month_cap_usd > 0 && +r.month_usd >= +r.month_cap_usd)) why = 'Tetto di spesa del mese finito';
    return ['In pausa', 'new', why];
  }
  // filtri della lista: Tutti, Pronti, In pausa (spenti e nascosti compresi), Da collegare, Senza DPA
  const FILTERS = [['tutti', 'Tutti'], ['pronti', 'Pronti'], ['pausa', 'In pausa'], ['collegare', 'Da collegare'], ['dpa', 'Senza DPA']];
  const bucket = (m) => { const l = modelState(m, routesOf(m.id))[0]; return l === 'Pronto' ? 'pronti' : l === 'Da collegare' ? 'collegare' : l === 'Senza DPA' ? 'dpa' : 'pausa'; };
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const endpointsOf = (m) => { const e = m.list_price && m.list_price.endpoints; return e && typeof e === 'object' ? e : {}; };
  const hay = (m) => fold([m.name, m.id, infoOf(m).maker, ...Object.values(endpointsOf(m)), ...(m.modes || []).map((x) => MODE[x] || x)].join(' '));
  G.mf = G.mf || {};
  function paneKind(k) {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const [kind, word] = KIND[k];
    const ms = (D.models || []).filter((m) => m.kind === kind);
    const live = ms.filter(isReady).length;
    const st = ms.map((m) => statsOf(m.id)).filter(Boolean);
    const tot = st.reduce((a, s) => a + s.n, 0), ok = st.reduce((a, s) => a + s.done, 0);
    const out = [statusBar()];
    if (!ms.length) {
      out.push(el('div', { class: 'card gd-blank' }, el('b', null, 'Nessun modello di ' + word), el('span', null, 'Compare qui quando aggiungi un modello «' + kind + '» al catalogo.'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => go('fornitori') }, 'Fornitori e costi')));
      return out;
    }
    const cnt = { tutti: ms.length, pronti: 0, pausa: 0, collegare: 0, dpa: 0 };
    ms.forEach((m) => { cnt[bucket(m)]++; });
    out.push(stats([['Nel catalogo', num(ms.length)], ['Pronti', num(live), null, live === 0 ? 'warn' : ''], cnt.collegare ? ['Da collegare', num(cnt.collegare)] : null,
      ['Generazioni', num(tot), G.days + ' giorni'], tot ? ['Riuscite', pct(ok, tot)] : null]));
    const F = G.mf[k] = G.mf[k] || { q: '', f: 'tutti' };
    if (F.f !== 'tutti' && !cnt[F.f]) F.f = 'tutti';
    const head = el('div', { class: 'gd-mrow gd-mhd', 'aria-hidden': 'true' }, el('span', null, 'Modello'), el('span', null, 'Prezzo'), el('span', null, 'Margine'), el('span', null, G.days + ' giorni'), el('span', null, 'Stato'), el('span'));
    const list = el('div', { class: 'card gd-mlist' });
    const fill = () => {
      const t = fold(F.q.trim());
      const rows = ms.filter((m) => (F.f === 'tutti' || bucket(m) === F.f) && (!t || hay(m).includes(t)));
      rc(list, head, ...(rows.length ? rows.map(modelRow) : [el('p', { class: 'gd-mnone muted' }, 'Nessun modello con questi filtri.')]));
    };
    const fbtns = FILTERS.filter(([key]) => key === 'tutti' || cnt[key]).map(([key, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(F.f === key), 'aria-pressed': String(F.f === key),
      onclick: (e) => { F.f = key; [...e.currentTarget.parentNode.children].forEach((b) => { const on = b === e.currentTarget; b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-pressed', String(on)); }); fill(); } },
      l, el('span', { class: 'gd-mfn' }, num(cnt[key]))));
    const q = el('input', { class: 'search gd-mq', type: 'search', placeholder: 'Cerca un modello o un produttore', value: F.q, 'aria-label': 'Cerca un modello di ' + word,
      oninput: () => { F.q = q.value; fill(); } });
    out.push(el('div', { class: 'gd-mtools' }, q, fbtns.length > 2 ? el('div', { class: 'seg gd-mf', role: 'radiogroup', 'aria-label': 'Mostra' }, ...fbtns) : null));
    fill();
    out.push(list);
    return out;
  }
  function modelRow(m) {
    const rs = routesOf(m.id), st = statsOf(m.id), [lab, cls] = modelState(m, rs);
    const sub = [(m.modes || []).map((x) => MODE[x] || x).join(', '), TIER[m.tier] || m.tier, infoOf(m).maker].filter(Boolean).join(' · ');
    return el('button', { class: 'gd-mrow', type: 'button', onclick: () => modelSheet(m), 'aria-label': m.name + ': ' + lab + ', apri i dettagli' },
      el('span', { class: 'gd-mname' }, logo(m), el('span', null, el('b', null, m.name), el('small', null, sub))),
      el('span', { class: 'gd-mc', 'data-l': 'Prezzo' }, priceShort(m.price)),
      el('span', { class: 'gd-mc', 'data-l': 'Margine' }, marginEl(marginShort(m, rs))),
      el('span', { class: 'gd-mc', 'data-l': G.days + ' giorni' }, st ? num(st.n) + ' · ' + pct(st.done, st.n) : '—'),
      el('span', { class: 'gd-mst' }, pill(lab, cls)),
      el('span', { class: 'gd-chev', 'aria-hidden': 'true' }));
  }
  // chi fa il modello e dove gira, dal catalogo (params.info), più gli endpoint di fal con il link alla pagina del modello
  function whoLines(m) {
    const i = infoOf(m), out = [];
    if (i.maker) out.push('Produttore · ' + i.maker);
    if (i.runs) out.push('Lo fa girare · ' + (RUNS[i.runs] || i.runs) + (i.where ? ' (' + i.where + ')' : ''));
    else if (i.where) out.push('Paese · ' + i.where);
    if (i.note) out.push(el('small', { class: 'muted' }, String(i.note)));
    return out.length ? out : ['—'];
  }
  function endpointList(m) {
    const e = Object.entries(endpointsOf(m)).filter(([, v]) => /^[\w.-]+\/[\w./-]+$/.test(String(v)));
    if (!e.length) return null;
    return el('div', { class: 'gd-eps' }, ...e.map(([mode, ep]) => el('a', { class: 'gd-ep', href: 'https://fal.ai/models/' + ep, target: '_blank', rel: 'noopener noreferrer' },
      el('span', null, MODE[mode] || mode), el('code', null, String(ep)), svgPath(IC.ext, 13))));
  }
  // dettagli di un modello in una finestra (sul telefono si apre dal basso): prezzo, costo, margine, rotte, parametri, storico
  function modelSheet(m) {
    const rs = routesOf(m.id), st = statsOf(m.id), [lab, cls, why] = modelState(m, rs);
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const eps = endpointList(m), info = infoOf(m);
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'modal gd-modal gd-msheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': m.name },
        el('div', { class: 'row gd-mshead' }, logo(m, 40), el('div', { class: 'grow' }, el('h2', null, m.name), el('small', null, m.id)), pill(lab, cls), el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
        why ? el('p', { class: 'gd-why' + (cls === 'bad' ? ' bad' : cls === 'queued' ? ' info' : '') }, why) : null,
        el('div', { class: 'gd-chips' }, ...(m.modes || []).map((mo) => el('span', { class: 'gd-chip' }, MODE[mo] || mo)), m.tier ? el('span', { class: 'gd-chip' }, TIER[m.tier] || m.tier) : null, el('span', { class: 'gd-chip' }, 'Da ' + (PLAN[m.min_plan] || m.min_plan))),
        el('div', { class: 'gd-facts' },
          el('div', { class: 'gd-fact' }, el('span', null, 'Crediti NoonFrame'), lines(priceLines(m.price))),
          el('div', { class: 'gd-fact' }, el('span', null, 'Costo del fornitore'), lines(rs.length ? [].concat(...rs.map((r) => costLines(r.cost))) : ['Nessuna rotta'])),
          el('div', { class: 'gd-fact' }, el('span', null, 'Margine · minimo ' + MIN_CR_PER_USD + ' cr/$'), lines(marginLines(m, rs))),
          el('div', { class: 'gd-fact' }, el('span', null, 'Generazioni · ' + G.days + ' g'), lines(st ? [num(st.n) + ' · ' + pct(st.done, st.n) + ' riuscite', 'media ' + dur(st.avg_s), num(st.credits) + ' cr · ' + usd(st.usd)] : ['Nessuna']))),
        info.maker || info.runs || eps ? el('h3', { class: 'gd-h3' }, 'Chi lo fa') : null,
        info.maker || info.runs ? el('div', { class: 'gd-who' }, lines(whoLines(m))) : null,
        eps,
        el('h3', { class: 'gd-h3' }, 'Rotte'), routeTable(rs),
        el('h3', { class: 'gd-h3' }, 'Parametri'), wired(m) ? paramsTable(m) : el('p', { class: 'muted gd-mnone' }, 'Si scrivono quando il modello viene collegato in gen.'),
        el('h3', { class: 'gd-h3' }, 'Ultime generazioni'), historyTable(m),
        el('div', { class: 'row' }, el('span', { class: 'grow' }), el('a', { class: 'btn primary', href: STUDIO, target: '_blank', rel: 'noopener noreferrer' }, 'Apri Studio', svgPath(IC.ext, 14)))));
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
  const modelName = (id) => { const m = ((G.d && G.d.models) || []).find((x) => x.id === id); return m ? m.name : id; };
  function historyTable(m) {
    const rows = ((G.d && G.d.recent) || []).filter((j) => j.model_id === m.id).slice(0, 8).map((j) => jobRow(j, false));
    return table([['Quando'], ['Modo'], ['Stato'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore'], ['Chi']], rows, { empty: 'Nessuna negli ultimi ' + G.days + ' giorni' });
  }

  // ------------------------------------------------------------------ Anteprima: Studio vero, come lo vede chi arriva sul sito
  // La pagina online di noonframe.com in una cornice: niente copie da tenere allineate, cambia da sola quando cambia Studio.
  // «Il tuo account»: Studio entra con il tuo account Google del pannello. Il pannello passa SOLO il token di accesso (dura al
  // massimo un'ora; mai il refresh token, la sessione resta del pannello) con postMessage, solo a https://noonframe.com, solo alla
  // finestra della cornice e solo dopo che la pagina l'ha chiesto; a ogni rinnovo del token gliene manda uno nuovo. Studio lo tiene
  // solo in memoria (docs/studio/js/session.js: mai in localStorage, mai rinnovato o chiuso da lì; «Esci» torna qui come Visitatore).
  // Nell'anteprima con l'account Studio non fa partire pagamenti. «Visitatore»: Studio senza accesso, come chi arriva sul sito.
  // Le pagine fuori da noonframe.com non si aprono dentro una cornice: la CSP del pannello (frame-src solo noonframe.com) ferma
  // l'uscita dal sito e al posto della pagina d'errore compare «Apri Studio».
  const PV_W = 1440, PH_W = 390, PH_H = 844, PH_B = 12;   // computer largo 1440; iPhone 390 × 844 (barra di stato 54, pagina 790)
  const PV = { root: null, frame: null, stage: null, box: null, load: null, out: null, ro: null, key: '', dev: '' };
  const PHONE_UI = matchMedia('(max-width: 900px)');
  const pvPath = () => G.pv.ver === 'prova' ? PV_PROVA : (PV_LANGS.find((l) => l[0] === G.pv.lang) || PV_LANGS[0])[2];
  const pvUrl = () => SITE + pvPath();
  function panePreview() {
    // ogni disegno completo rifà la cornice (un iframe spostato nella pagina si ricarica comunque)
    const dev = PHONE_UI.matches ? 'fit' : G.pv.dev, key = dev + '|' + G.pv.lang + '|' + G.pv.ver;
    if (PV.ro) PV.ro.disconnect();
    const frame = el('iframe', { class: 'gd-pvf', src: pvUrl(), title: pvTitle(), referrerpolicy: 'strict-origin-when-cross-origin',
      sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox', allow: 'autoplay; fullscreen; clipboard-write' });
    const load = el('div', { class: 'gd-pvload', 'aria-hidden': 'true' }, el('span', { class: 'gd-pvspin' }));
    frame.addEventListener('load', () => load.classList.add('done'));
    const out = el('div', { class: 'gd-pvout', hidden: true }, el('div', { class: 'gd-pvoutc' },
      el('b', null, 'Questa parte si apre in una scheda'), el('small', null, 'Le pagine fuori da noonframe.com non si aprono dentro una cornice.'),
      el('div', { class: 'gd-pvouta' }, el('button', { class: 'btn sm', type: 'button', onclick: pvReload }, 'Torna all’anteprima'),
        el('a', { class: 'btn sm primary', href: pvUrl(), target: '_blank', rel: 'noopener noreferrer' }, 'Apri Studio', svgPath(IC.ext, 14)))));
    let box;
    if (dev === 'pc') box = el('div', { class: 'gd-win' }, el('div', { class: 'gd-winbar', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('span', null, 'noonframe.com' + pvPath())), el('div', { class: 'gd-winb' }, frame, load, out));
    else if (dev === 'phone') box = el('div', { class: 'gd-phwrap' }, el('div', { class: 'gd-phone' }, el('span', { class: 'gd-island', 'aria-hidden': 'true' }), el('div', { class: 'gd-phs' }, el('div', { class: 'gd-sbar', 'aria-hidden': 'true' }, el('span', null, '9:41'), el('i', { class: 'gd-bat' })), frame, load, out)));
    else box = el('div', { class: 'gd-fit' }, frame, load, out);
    const stage = el('div', { class: 'gd-pvstage ' + dev }, box);
    const seg = PHONE_UI.matches ? null : el('div', { class: 'seg gd-pvdev', role: 'radiogroup', 'aria-label': 'Schermo' }, ...[['pc', 'Computer', IC.pc], ['phone', 'Telefono', IC.phone]].map(([k, l, ic]) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(G.pv.dev === k), 'aria-pressed': String(G.pv.dev === k), onclick: () => { if (G.pv.dev === k) return; G.pv.dev = k; paint(true); } }, svgPath(ic, 15), el('span', null, l))));
    const prova = G.pv.ver === 'prova';
    const lang = el('select', { class: 'gd-pvlang', 'aria-label': 'Lingua di Studio', disabled: prova, title: prova ? 'La versione in prova è solo in italiano' : 'Lingua di Studio' },
      ...PV_LANGS.map(([k, l]) => el('option', { value: k, selected: prova ? k === 'it' : G.pv.lang === k }, l)));
    lang.addEventListener('change', () => { G.pv.lang = lang.value; paint(true); });
    const ver = el('div', { class: 'seg gd-pvver', role: 'radiogroup', 'aria-label': 'Quale Studio' }, ...[['prova', 'In prova', 'La versione nuova con Trasforma, pubblicata solo per provarla da qui'], ['live', 'Online', 'Studio com’è oggi su noonframe.com']].map(([k, l, tip]) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(G.pv.ver === k), 'aria-pressed': String(G.pv.ver === k), title: tip,
        onclick: () => { if (G.pv.ver === k) return; G.pv.ver = k; try { localStorage.setItem(VER_KEY, k); } catch (e) { /* niente */ } paint(true); } }, el('span', null, l))));
    const root = el('div', { class: 'gd-pv' },
      el('div', { class: 'gd-pvbar' }, seg, ver,
        el('div', { class: 'gd-addr' }, svgPath(IC.lock, 13), el('span', null, 'noonframe.com' + pvPath())),
        el('div', { class: 'seg gd-pvas', role: 'radiogroup', 'aria-label': 'Come vedi Studio' }, ...[['me', 'Il tuo account', 'Account'], ['guest', 'Visitatore', 'Visitatore']].map(([k, l, sh]) =>
          el('button', { type: 'button', role: 'radio', 'data-as': k, 'aria-checked': String(G.pv.as === k), 'aria-pressed': String(G.pv.as === k), title: k === 'me' ? 'Studio entra con il tuo account Google del pannello' : 'Studio senza accesso, come chi arriva sul sito', onclick: () => pvAs(k) },
            el('span', { class: 'l' }, l), el('span', { class: 's' }, sh)))),
        lang,
        el('button', { class: 'btn sm gd-pvic', type: 'button', 'aria-label': 'Ricarica', title: 'Ricarica', onclick: pvReload }, svgPath(IC.reload, 15)),
        el('a', { class: 'btn sm primary gd-pvopen', href: pvUrl(), target: '_blank', rel: 'noopener noreferrer' }, el('span', null, 'Apri Studio'), svgPath(IC.ext, 14))),
      stage);
    Object.assign(PV, { root, frame, stage, box, load, out, key, dev });
    PV.ro = new ResizeObserver(pvFit); PV.ro.observe(stage);
    return root;
  }
  // computer: la pagina si disegna larga 1440 px (come su uno schermo vero) e si rimpicciolisce per stare nella finestra;
  // telefono: 390 × 844 dentro la cornice, rimpicciolita per stare in altezza
  function pvFit() {
    const { stage, box, frame, dev } = PV;
    if (!stage || !stage.isConnected) return;
    if (dev === 'pc') {
      const b = box.lastChild, w = b.clientWidth, h = b.clientHeight;
      if (!w || !h) return;
      const s = Math.min(1, w / PV_W);
      frame.style.width = Math.round(w / s) + 'px'; frame.style.height = Math.ceil(h / s) + 'px'; frame.style.transform = s < 1 ? 'scale(' + s + ')' : '';
    } else if (dev === 'phone') {
      const cs = getComputedStyle(stage);
      const w = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const fw = PH_W + 2 * PH_B, fh = PH_H + 2 * PH_B, s = Math.min(1, w / fw, h / fh);
      if (!(s > 0)) return;
      box.style.width = Math.floor(fw * s) + 'px'; box.style.height = Math.floor(fh * s) + 'px';
      box.firstChild.style.transform = 'scale(' + s + ')';
    }
  }
  function pvReload() {
    if (!PV.frame) return;
    PV.out.hidden = true; PV.load.classList.remove('done');
    PV.frame.src = pvUrl();
  }
  const pvTitle = () => G.pv.as === 'me' ? 'NoonFrame Studio con il tuo account' : 'NoonFrame Studio come lo vede un visitatore';
  // il tuo account o visitatore: la pagina non si ricarica, riceve il token (o niente) e si ridisegna da sola
  function pvAs(k) {
    if (k !== 'me' && k !== 'guest') return;
    G.pv.as = k;
    try { localStorage.setItem(AS_KEY, k); } catch (e) { /* niente */ }
    if (PV.root && PV.root.isConnected) {
      PV.root.querySelectorAll('.gd-pvas [data-as]').forEach((b) => { const on = b.dataset.as === k; b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-pressed', String(on)); });
      if (PV.frame) PV.frame.title = pvTitle();
    }
    pvSend();
  }
  // manda a Studio il token di accesso del pannello (solo con «Il tuo account»), oppure niente: solo alla cornice, solo a noonframe.com
  async function pvSend() {
    const f = PV.frame, w = f && f.isConnected ? f.contentWindow : null;
    if (!w) return;
    let at = null, exp = 0;
    if (G.pv.as === 'me') {
      try {
        const { data } = await sb.auth.getSession();
        const ses = data && data.session;
        if (ses && typeof ses.access_token === 'string') { at = ses.access_token; exp = Number(ses.expires_at) || 0; }
      } catch (e) { /* senza sessione Studio resta come visitatore */ }
    }
    if (PV.frame !== f || !f.isConnected || f.contentWindow !== w) return;
    w.postMessage({ type: 'nf-preview', at, exp }, SITE);
  }
  // messaggi della cornice: accettati solo da noonframe.com e solo dalla finestra della cornice di adesso
  addEventListener('message', (e) => {
    const f = PV.frame;
    if (e.origin !== SITE || !f || !f.isConnected || e.source !== f.contentWindow) return;
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'nf-preview-ready') pvSend();
    else if (d.type === 'nf-preview-login') pvAs('me');        // «Accedi» dentro Studio: entra con il tuo account del pannello
    else if (d.type === 'nf-preview-out') pvAs('guest');       // «Esci» dentro Studio: torna a visitatore, il pannello resta dentro
  });
  // il pannello rinnova il suo token (circa ogni ora): Studio riceve quello nuovo
  sb.auth.onAuthStateChange((ev) => { if ((ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') && PV.frame && PV.frame.isConnected) pvSend(); });
  // Studio prova ad aprire una pagina fuori dal sito (accesso con Google, pagamento): la CSP la ferma e qui arriva l'avviso
  document.addEventListener('securitypolicyviolation', (e) => {
    if (!PV.frame || !PV.frame.isConnected) return;
    if (!/^(frame|child)-src/.test(String(e.effectiveDirective || e.violatedDirective || ''))) return;
    PV.out.hidden = false; PV.load.classList.add('done');
  });
  PHONE_UI.addEventListener('change', () => { if (S.view === 'god' && G.tab === 'anteprima') paint(true); });

  // ------------------------------------------------------------------ Clipping: la pipeline delle clip dal web che c'è già
  const WST = { queued: ['In coda', 'queued'], running: ['In corso', 'queued'], done: ['Riuscito', 'done'], failed: ['Non riuscito', 'bad'], cancelled: ['Annullato', 'no'] };
  const PLAT = { twitch: 'Twitch', kick: 'Kick', youtube: 'YouTube', drive: 'Google Drive', file: 'File', vimeo: 'Vimeo' };
  // ------------------------------------------------------------------ Da dove si scaricano i video: tutte le fonti in un posto
  // Fatti fissi (come si scarica, dove si usa, che link accetta) più i numeri veri del web: `platforms` di admin_api.webclip_stats
  // (migrazione 20261218020000_webclip_fonti di VODcut); senza, gli ultimi 40 lavori del periodo. Se cambia una fonte, cambia qui.
  const PLOGO = {
    youtube: 'M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15V9l5.8 3-5.8 3z',
    twitch: 'M4 2 2.5 6v14h5v3h3l3-3h4L22 15.5V2H4zm16 12.5-3 3h-5l-3 3v-3H5V4h15v10.5zM16 7h2v6h-2V7zm-5 0h2v6h-2V7z',
    kick: 'M3 3h6v4h2V5h2V3h8v6h-2v2h-2v2h2v2h2v6h-8v-2h-2v-2H9v4H3V3z',
    drive: 'M7.71 3.5 1.15 15l3.43 6 6.55-11.5L7.71 3.5zM9.73 15 6.3 21h13.12l3.43-6H9.73zm12.55-1L15.42 2H8.58l6.85 12h6.85z',
  };
  const GLOBE = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z';
  // dove si usa: 1 = sì, 'beta' = solo nella beta dell'app, 'soon' = quando Studio V3 va online, 0 = no
  const WHERE = [['sito', 'Sito'], ['studio', 'Studio V3'], ['mcp', 'Agenti AI'], ['app', 'App per computer']];
  const WSTATE = { 1: 'sì', beta: 'beta 1.7.10', soon: 'in arrivo' };
  const WEB = { sito: 1, studio: 'soon', mcp: 1 };
  const YTDLP = 'yt-dlp: sul server delle clip (Modal) per il web, sul computer di chi la usa per l’app.';
  const SRC = [
    { k: 'youtube', name: 'YouTube', how: 'yt-dlp', howL: YTDLP, links: ['youtube.com/watch?v=…', 'youtu.be/…', '/live/…, /shorts/…'], where: { ...WEB, app: 1 },
      note: 'Dal server delle clip YouTube chiede di confermare che non siamo un bot. Strada decisa: proxy residenziale, in preparazione. Nell’app scarica il computer di chi la usa.',
      limits: 'Video pubblici da 2 minuti a 6 ore. Niente live in corso, video privati o per abbonati.' },
    { k: 'twitch', name: 'Twitch', how: 'yt-dlp', howL: YTDLP, links: ['twitch.tv/videos/… (la replica della live)'], where: { ...WEB, app: 1 },
      note: 'Clip e link del canale non vanno: chi incolla quelli legge come trovare la replica. Twitch cancella le repliche dopo 7–60 giorni.',
      limits: 'Da 2 minuti a 6 ore. Niente live in corso.' },
    { k: 'kick', name: 'Kick', how: 'yt-dlp', howL: YTDLP, links: ['kick.com/<canale>/videos/…'], where: { ...WEB, app: 1 },
      note: 'Pronto sul web come Twitch. Clip e link del canale non vanno.', limits: 'Da 2 minuti a 6 ore. Niente live in corso.' },
    { k: 'drive', name: 'Google Drive', how: 'Link di Google', howL: 'Link di download ufficiale di Google, senza yt-dlp (engine/gdrive.py), sul server delle clip e nell’app.',
      links: ['drive.google.com/file/d/…/view', 'open?id=…, uc?id=…, resourcekey'], where: { ...WEB, app: 'beta' },
      note: 'Dal 17 dicembre. Il file deve essere condiviso con «Chiunque abbia il link»; le cartelle non vanno. Se un file si scarica troppe volte, Google lo blocca per qualche ora.',
      limits: 'Sul web fino a 20 GB e 6 ore.' },
    { k: 'file', name: 'File dal computer', how: 'Già sul computer', howL: 'Nessun download: l’app legge il file dal computer.', links: ['trascinato nell’app o con «Scegli un file»'], where: { app: 1 },
      note: 'Sul sito e in Studio non si può ancora caricare un file (caricamenti grandi: da fare).' },
    { k: 'altri', name: 'TikTok, Instagram e altri siti', how: 'yt-dlp', howL: 'yt-dlp nell’app, se sa aprire quel sito.', links: ['i link che yt-dlp sa aprire'], where: { app: 1 },
      note: 'Solo nell’app e senza garanzie: dipende da yt-dlp. Sul web no.' },
    { k: 'vimeo', name: 'Vimeo', how: '—', howL: 'yt-dlp non entra senza un account Vimeo.', links: ['vimeo.com/…'], where: {},
      note: 'Da agosto 2026 Vimeo vuole un account anche per i video pubblici: non si scarica né dal web né dall’app. Dalla 1.7.10 l’app lo dice chiaro.' },
  ];
  function srcLogo(s, size) {
    const z = size || 36, box = el('span', { class: 'gd-logo gd-srclogo', style: 'width:' + z + 'px;height:' + z + 'px', 'aria-hidden': 'true' });
    if (PLOGO[s.k]) { const sv = svgEl('svg', { width: Math.round(z * 0.5), height: Math.round(z * 0.5), viewBox: '0 0 24 24', fill: 'currentColor' }); sv.append(svgEl('path', { d: PLOGO[s.k] })); box.append(sv); }
    else if (s.k === 'file') box.append(svgPath(IC.up, Math.round(z * 0.48)));
    else if (s.k === 'altri') box.append(svgPath(GLOBE, Math.round(z * 0.5), 1.8));
    else box.append('V');
    return box;
  }
  // numeri del web per una fonte; senza la migrazione si contano gli ultimi 40 lavori (la lista è dal più nuovo)
  function srcNums(k) {
    const W2 = G.wc || {};
    if (W2.platforms && typeof W2.platforms === 'object') return Object.assign({ n: 0, ok: 0, failed: 0, ok_all: 0 }, W2.platforms[k] || {}, { full: true });
    const js = (W2.list || []).filter((j) => j.platform === k), last = (st) => { const x = js.find((j) => j.status === st); return x ? x.created_at : null; };
    const f = js.find((j) => j.status === 'failed' && j.error);
    return { n: js.length, ok: js.filter((j) => j.status === 'done').length, failed: js.filter((j) => j.status === 'failed').length, last: js[0] ? js[0].created_at : null,
      last_ok: last('done'), last_fail: last('failed'), last_err: f ? f.error : null, full: false };
  }
  function srcState(s, P) {
    if (!s.where.sito && !s.where.app) return ['Non si scarica', 'bad'];
    if (!s.where.sito) return ['Solo app', 'no'];
    if (!P.n) return P.ok_all || P.last_ok ? ['Nessun lavoro', 'no'] : s.k === 'drive' ? ['Nuovo', 'new'] : ['Mai usato', 'no'];
    if (!P.ok && P.failed >= 3) return ['Bloccato', 'bad'];
    if (P.ok && (!P.last_fail || P.last_ok >= P.last_fail || P.ok / Math.max(1, P.ok + P.failed) >= 0.5)) return ['Funziona', 'done'];
    return ['Da guardare', 'wait'];
  }
  const whereShort = (w) => (w.sito && w.app ? (w.app === 'beta' ? 'Web · app in beta' : 'Web e app') : w.sito ? 'Web' : w.app ? 'Solo app' : 'Da nessuna parte');
  function srcRow(s) {
    const P = srcNums(s.k), [lab, cls] = srcState(s, P);
    return el('button', { class: 'gd-mrow', type: 'button', onclick: () => sourceSheet(s), 'aria-label': s.name + ': ' + lab + ', apri i dettagli' },
      el('span', { class: 'gd-mname' }, srcLogo(s), el('span', null, el('b', null, s.name), el('small', null, s.links[0]))),
      el('span', { class: 'gd-mc', 'data-l': 'Come' }, s.how),
      el('span', { class: 'gd-mc', 'data-l': 'Dove' }, whereShort(s.where)),
      el('span', { class: 'gd-mc', 'data-l': 'Dal web · ' + G.days + ' g' }, !s.where.sito ? '—' : P.n ? num(P.n) + ' · ' + pct(P.ok, P.ok + P.failed) : '0'),
      el('span', { class: 'gd-mst' }, pill(lab, cls)),
      el('span', { class: 'gd-chev', 'aria-hidden': 'true' }));
  }
  function paneSources(W2) {
    const head = el('div', { class: 'gd-mrow gd-mhd', 'aria-hidden': 'true' }, el('span', null, 'Da dove si scaricano i video'), el('span', null, 'Come'), el('span', null, 'Dove'),
      el('span', null, 'Dal web · ' + G.days + ' g'), el('span', null, 'Stato'), el('span'));
    return [el('div', { class: 'card gd-mlist gd-srcs' }, head, ...SRC.map(srcRow),
      W2.platforms ? null : el('p', { class: 'gd-foot gd-srcfoot' }, 'Numeri degli ultimi 40 lavori del periodo: per contarli tutti serve la migrazione 20261218020000_webclip_fonti.'))];
  }
  // dettagli di una fonte in una finestra: cosa accetta, come si scarica, dove si usa, numeri, ultimo errore, ultimi lavori
  function sourceSheet(s) {
    const P = srcNums(s.k), [lab, cls] = srcState(s, P), web = !!s.where.sito;
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const jobs = (G.wc && G.wc.list || []).filter((j) => j.platform === s.k).slice(0, 10);
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'modal gd-modal gd-msheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': s.name },
        el('div', { class: 'row gd-mshead' }, srcLogo(s, 40), el('div', { class: 'grow' }, el('h2', null, s.name), el('small', null, s.how)), pill(lab, cls),
          el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
        el('p', { class: 'gd-why' + (cls === 'bad' ? ' bad' : cls === 'done' || cls === 'new' ? ' info' : '') }, s.note),
        el('div', { class: 'gd-chips' }, ...WHERE.map(([k, l]) => el('span', { class: 'gd-chip' + (s.where[k] ? '' : ' off') }, l + ' · ' + (WSTATE[s.where[k]] || 'no')))),
        el('div', { class: 'gd-facts' },
          el('div', { class: 'gd-fact' }, el('span', null, 'Link che accetta'), lines(s.links)),
          el('div', { class: 'gd-fact' }, el('span', null, 'Come si scarica'), lines([s.howL])),
          el('div', { class: 'gd-fact' }, el('span', null, 'Dal web · ' + G.days + ' g'), lines(!web ? ['Non passa dal web'] : [P.n ? num(P.n) + ' lavori · ' + pct(P.ok, P.ok + P.failed) + ' riusciti' : 'Nessun lavoro',
            P.full ? num(P.ok_all) + ' riusciti da sempre' : 'ultimi 40 lavori'])),
          el('div', { class: 'gd-fact' }, el('span', null, 'Ultimi'), lines(!web ? ['—'] : ['Riuscito · ' + (P.last_ok ? when(P.last_ok) : 'mai'), 'Non riuscito · ' + (P.last_fail ? when(P.last_fail) : 'mai')]))),
        s.limits ? el('p', { class: 'gd-srclim' }, s.limits) : null,
        web && P.last_err ? el('h3', { class: 'gd-h3' }, 'Ultimo errore che ha letto chi usa il sito') : null,
        web && P.last_err ? el('p', { class: 'gd-srcerr' }, String(P.last_err)) : null,
        web ? el('h3', { class: 'gd-h3' }, 'Ultimi lavori') : null,
        web ? table([['Quando'], ['Stato'], ['Video', 'num'], ['Clip', 'num'], ['Errore']],
          jobs.map((j) => { const [l, c] = WST[j.status] || [j.status, 'no']; return el('tr', null, td(when(j.created_at)), td(pill(l, c)), td(dur(j.duration), 'num'), td(num(j.clips), 'num'), td(j.error || '')); }),
          { empty: 'Nessun lavoro da ' + s.name + ' nel periodo' }) : null));
    document.body.append(bg);
    const x = bg.querySelector('button[aria-label="Chiudi"]'); if (x) x.focus();
  }
  function paneClip() {
    const W2 = G.wc; if (!W2) return loading();
    const cost = (+W2.ai_usd || 0) + (+W2.server_usd || 0);
    const capPct = W2.cap_usd ? Math.min(100, Math.round(((+W2.month_usd || 0) / +W2.cap_usd) * 100)) : 0;
    const bad = W2.done + W2.failed && W2.failed / (W2.done + W2.failed) > 0.2;
    return [
      W2.paused ? el('div', { class: 'err' }, 'Clip dal web in pausa (webclip_paused).') : null,
      ...paneSources(W2),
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
      return el('tr', null, td(el('div', { class: 'gd-cell' }, el('b', null, m.name), el('small', null, [KIND_WORD[m.kind] || m.kind, (m.modes || []).map((x) => MODE[x] || x).join(', '), !wired(m) ? 'da collegare' : m.active ? '' : 'spento'].filter(Boolean).join(' · ')))),
        td(lines(priceLines(m.price))), td(r ? lines(costLines(r.cost)) : '—'), td(lines(marginLines(m, rs))),
        td(r ? (r.gdpr_ok ? pill('Ok', 'done') : pill('Manca', 'bad')) : '—'), td(r ? r.provider + (r.cost_checked ? ' · ' + dayShort(r.cost_checked) : '') : '—'));
    });
    const lrows = (D.models || []).map((m) => { const l = m.list_price || {}; const rest = Object.entries(l).filter(([k]) => !['source', 'checked', 'currency', 'endpoints'].includes(k));
      return el('tr', null, td(m.name), td(l.source || '—'), td(lines(rest.map(([k, v]) => k + ': ' + (v && typeof v === 'object' ? byRes(v).map(([a, b]) => a + ' ' + b).join(' · ') : v) + (l.currency && typeof v === 'number' && /usd|per_|price/.test(k) ? ' ' + l.currency : '')))), td(l.checked ? dayShort(l.checked) : '—')); });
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
      el('div', { class: 'gd-health ' + (!h ? 'wait' : h.ok ? 'ok' : 'bad') }, el('span', { class: 'gd-dot ' + (!h ? 'wait' : h.ok ? 'ok' : 'bad') }),
        el('b', null, !h ? 'Controllo non ancora attivo' : h.ok ? 'Generazioni ok' : 'Generazioni con problemi'),
        h ? el('small', null, (h.detail || '') + (h.checked_at ? ' · ' + when(h.checked_at) : '')) : null),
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
    'contest-gennaio': { media: 'contest', color: '#FFC94D', tpl: 'contest' },
    creator: { media: 'creator', color: '#FF5A5F', tpl: 'ugc' },
    discord: { media: 'n-discord', color: '#B9A2FF', tpl: 'discord' },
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
    // stesso markup di tools/studio/build.py news() e docs/studio/js/home.js fillPanel (chip, titolo, pulsante, data del contest)
    const m = el('span', { class: 'nc-m', style: k ? 'background:#131519 url(' + MEDIA + k.media + '.jpg) 50% 50%/cover no-repeat' : null });
    if (k && !o.still) { const v = el('video', { muted: true, playsinline: true, loop: true, preload: 'none', poster: MEDIA + k.media + '.jpg', 'data-src': MEDIA + k.media + '.mp4', 'aria-hidden': 'true', tabindex: '-1' }); v.muted = true; m.append(v); ncWatch(v); }
    m.append(el('span', { class: 'nc-shade' }));
    if (k && k.tpl === 'contest' && (s('until') || s('date'))) m.append(el('span', { class: 'nc-date' }, s('until') ? el('span', null, s('until')) : null, s('date') ? el('b', null, s('date')) : null));
    const tx = el('span', { class: 'nc-tx' }, s('chip') ? el('span', { class: 'nc-chip' }, el('i'), el('span', null, s('chip'))) : null, s('title') ? el('span', { class: 'nc-t' }, s('title')) : null);
    m.append(el('span', { class: 'nc-in' }, tx, s('cta') ? el('span', { class: 'nc-btn' }, s('cta')) : null));
    if (test) m.append(el('span', { class: 'nc-team' }, 'Solo team'));
    const a = el('span', { class: 'nc' + (k ? '' : ' nc-gen'), style: '--nc:' + color }, m);
    if (!o.still) { NCMEMO.set(key, a); if (NCMEMO.size > 60) NCMEMO.delete(NCMEMO.keys().next().value); }
    return a;
  }
  // Pannelli: le schede «Novità» della Home di Studio, disegnate come lì. Online = quelle accese; Proposte = quelle spente,
  // che metti online o scarti (gli agenti le prepareranno qui). Il contest resta solo per il team finché non decidi sul DPR 430/2001.
  function panePanels() {
    if (G.pOff) return offBox();
    const P = G.p; if (!P) return loading();
    const pub = !!P.contest_public;
    const list = (P.panels || []).slice().sort((a, b) => ((a.position || 0) - (b.position || 0)) || String(a.id).localeCompare(String(b.id)));
    const on = list.filter((p) => p.enabled), props = list.filter((p) => !p.enabled);
    const sec = (title, items, empty, live) => el('section', { class: 'gd-psec' },
      el('div', { class: 'gd-ptop' }, el('h2', null, title), el('span', { class: 'gd-pn' }, num(items.length))),
      items.length ? el('div', { class: 'gd-panels' }, ...items.map((p) => panelItem(p, pub, live))) : el('p', { class: 'gd-pempty' }, empty));
    return [
      sec('Online', on, 'Nessuna scheda online: la sezione Novità non si vede.', true),
      sec('Proposte', props, 'Nessuna proposta. Quando gli agenti ne preparano una, la trovi qui.', false),
    ];
  }
  function panelState(p, pub) {
    if (!p.enabled) return ['Spenta', 'no'];
    const now = Date.now();
    if (p.starts_at && Date.parse(p.starts_at) > now) return ['Dal ' + dayShort(p.starts_at), 'queued'];
    if (p.ends_at && Date.parse(p.ends_at) <= now) return ['Finita', 'no'];
    if (p.test_only || (p.kind === 'contest' && !pub)) return ['Solo team', 'new'];
    return ['Per tutti', 'done'];
  }
  async function savePanel(p, patch, okMsg) {
    try { await sql('god_panel_save', Object.assign({ id: p.id, kind: p.kind }, patch)); toast(okMsg || 'Salvato'); await loadPanels(true); } catch (e) { toast(explain(e)); }
    paint();
  }
  const ptitle = (p) => (p.i18n && p.i18n.it && p.i18n.it.title) || p.id;
  async function goLive(p, pub) {
    const locked = p.kind === 'contest' && !pub;
    if (!(await askOk(locked ? 'La vedrà solo il team finché non decidi sul regolamento (DPR 430/2001).' : 'La vedranno tutti nella Home di Studio.', { title: 'Mettere online «' + ptitle(p) + '»?', ok: 'Metti online' }))) return;
    savePanel(p, locked ? { enabled: true } : { enabled: true, test_only: false }, 'Online');
  }
  async function takeDown(p) {
    if (!(await askOk('Sparisce dalla Home di Studio e torna tra le proposte.', { title: 'Togliere «' + ptitle(p) + '»?', ok: 'Togli' }))) return;
    savePanel(p, { enabled: false }, 'Tolta');
  }
  async function dropPanel(p) {
    if (!(await askOk('La scheda sparisce per sempre.', { title: 'Scartare «' + ptitle(p) + '»?', ok: 'Scarta', danger: true }))) return;
    try { await sql('god_panel_save', { id: p.id, op: 'remove' }); toast('Scartata'); await loadPanels(true); } catch (e) { toast(explain(e)); }
    paint();
  }
  function panelItem(p, pub, live) {
    const locked = p.kind === 'contest' && !pub, T = (p.i18n && p.i18n.it) || {};
    const [lab, cls] = panelState(p, pub);
    const sub = locked ? 'Solo team · DPR 430/2001' : p.updated_at ? 'Cambiata ' + when(p.updated_at) : '';
    const acts = live
      ? [pill(lab, cls), el('button', { class: 'btn sm', type: 'button', onclick: () => takeDown(p) }, 'Togli')]
      : [el('button', { class: 'btn sm ghost', type: 'button', onclick: () => dropPanel(p) }, 'Scarta'), el('button', { class: 'btn sm primary', type: 'button', onclick: () => goLive(p, pub) }, 'Metti online')];
    return el('article', { class: 'card gd-panel' + (live ? '' : ' prop') },
      el('div', { class: 'gd-st gd-pvb' }, ncCard(p, T, live && (p.test_only || locked), { ctx: live ? 'on' : 'prop' })),
      el('div', { class: 'gd-pinfo' }, el('div', { class: 'grow' }, el('b', null, PANEL_KIND[p.kind] || p.kind), sub ? el('small', null, sub) : null), ...acts));
  }

  // ------------------------------------------------------------------ registrazione
  EXT.push({
    match: (v) => v === 'god',
    allowed: () => CAN('money'),
    load: async (v, force) => { await fetchTab(force); },
    render: (main) => paint(main),
  });
})();
