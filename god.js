// Sezione "Studio" (view `god`, perm `money`, dic 2026): il centro di NoonFrame Studio (V3) nel pannello, dal documento
// "Admin Panel God". Schede: Anteprima (Studio vero, la pagina online di noonframe.com in una cornice, entrato con il tuo account
// Google del pannello oppure come un visitatore),
// Video, Foto, Audio, Musica, Clipping, Catalogo, Monitor, Novità («pannelli», novita.js; questa con il permesso `shop`).
// Catalogo completo (16 dic 2026): tutti i modelli di fal che Studio potrà offrire sono in gen_models, spenti e nascosti
// (migrazione 20261216040000_studio_catalogo_completo di VODcut, generata da tools/studio_catalogo.py). Quelli con
// params.info.wired = false gen non li sa ancora usare: qui sono «Da collegare». params.info = produttore, chi lo fa girare, paese,
// nota; list_price.endpoints = gli endpoint di fal. Prezzi: al secondo di video (per risoluzione), a foto, ogni 1.000 caratteri,
// al minuto (musica, doppiaggio, cambio voce), al secondo di audio (effetti sonori).
// Dati: rotta `god` (sola lettura: gen_models, gen_routes, piani, ricariche, offerte attive, lavori di Studio, controllo studio_gen),
// `webclip` (clip dal web), la funzione `webclip-lab` (scheda Clipping, solo il proprietario: strada di YouTube, GB, soglie, prove),
// `god_panels` / `god_panel_save` (schede «Novità» di Studio, con audit). Da qui nessun prezzo si cambia:
// Catalogo mostra i valori salvati nel database, così come sono. «Pronto» si legge dal catalogo con le regole di gen (goodRoutes +
// margine minimo); lo stato vero lo decide sempre gen a ogni preventivo.
// Testi del database e dei lavori: sempre con el() (nodi di testo).
// Le schede dei pannelli sono disegnate come quelle della Home di Studio (tools/studio/build.py news(), docs/studio/js/home.js):
// se cambiano là, vanno cambiate anche qui (ncCard e god.css, parte .gd-st).
(function () {
  'use strict';
  SUB.Studio = 'Modelli, prezzi, prove e pannelli di NoonFrame Studio.';

  const TABS = [['anteprima', 'Anteprima'], ['video', 'Video'], ['foto', 'Foto'], ['audio', 'Audio'], ['musica', 'Musica'], ['clip', 'Clipping'], ['catalogo', 'Catalogo'], ['monitor', 'Monitor'], ['pannelli', 'Novità']];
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
      if (t === 'clip' && isOwner() && (force || !G.lab)) loadLab().then(() => { if (G.tab === 'clip' && !G.err) paint(); });      // la pagina non aspetta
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
    // stessa scheda: si resta dove si era, anche dentro un campo (data-k). Sul computer scorre .body, sul telefono la pagina
    const was = MAIN.querySelector('.body.gd'), same = !!was && was.getAttribute('data-tab') === G.tab, page = document.scrollingElement || document.documentElement;
    const top = [was ? was.scrollTop : 0, page.scrollTop], af = document.activeElement, fk = same && af && MAIN.contains(af) ? af.getAttribute('data-k') : null, sel = fk ? [af.selectionStart, af.selectionEnd] : null;
    const per = ['clip', 'monitor'].includes(G.tab) ? el('div', { class: 'seg gd-per', role: 'radiogroup', 'aria-label': 'Periodo' },
      ...[[7, '7 g'], [30, '30 g'], [90, '90 g']].map(([d, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(G.days === d), 'aria-pressed': String(G.days === d), 'aria-label': d + ' giorni', onclick: () => setDays(d) }, l))) : null;
    const body = el('div', { class: 'body gd', 'data-tab': G.tab }, el('div', { class: 'gd-tabrow' }, seg, per), ov);
    rc(MAIN, head('Studio'), body);
    // sul telefono la fila delle schede scorre: quella aperta resta in vista
    const on = seg.querySelector('[aria-selected="true"]');
    if (on && seg.scrollWidth > seg.clientWidth) seg.scrollLeft = Math.max(0, on.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2);
    if (G.err) { rc(ov, el('div', { class: 'err' }, G.err)); return; }
    const pane = KIND[G.tab] ? () => paneKind(G.tab) : { anteprima: panePreview, clip: paneClip, catalogo: paneCatalog, monitor: paneMonitor, pannelli: panePanels }[G.tab];
    rc(ov, ...[].concat(pane()));
    if (!same) return;
    body.scrollTop = top[0]; if (page.scrollTop !== top[1]) page.scrollTop = top[1];
    const f = fk && MAIN.querySelector('[data-k="' + fk + '"]');
    if (f && !f.disabled) { f.focus({ preventScroll: true }); try { if (sel[0] != null) f.setSelectionRange(sel[0], sel[1]); } catch (e) { /* i campi dei numeri non hanno il cursore */ } }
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
  // mtok = dollari per milione di token (ByteDance): serve solo a gen per scrivere il costo vero a video finito
  const CKNOWN = new Set(['per_second', 'per_image', 'per_1k_chars', 'round_k', 'per_min', 'audio_s', 'round_min', 'out_s', 'in_s', 'tok_k', 'tok_s', 'img_tok', 'min_out', 'mtok']);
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
  // Un modello può avere più rotte, e una rotta un prezzo suo (gen_routes.price; vuoto = il listino del modello). ByteDance diretto conta
  // qui solo quando è aperto a chi compra (gen_byteplus = paid). La rotta `god` manda prezzo, riposo e gen_byteplus solo dopo il suo
  // ritocco: senza, si vede la strada di fal e il prezzo di ByteDance resta «—», mai un margine sbagliato.
  const supName = (p) => ({ byteplus: 'ByteDance' }[p] || p);
  const onSale = (r) => r.provider !== 'byteplus' || ((G.d && G.d.config) || {}).gen_byteplus === 'paid';
  const rests = (r) => !!r.paused_until && new Date(r.paused_until) > new Date();
  const priceOf = (m, r) => r.price || (r.provider === 'byteplus' && r.price === undefined ? null : m.price);
  // quello che paga chi compra: il prezzo della rotta e, per le risoluzioni che lei non fa (il 4K), quello del modello
  const soldPrice = (m, r) => { const p = r && r.price; return p ? { ...m.price, ...p, per_second: { ...(m.price || {}).per_second, ...p.per_second } } : m.price; };
  // la rotta da cui passa chi compra: la prima buona per priorità, se no la prima
  const mainRoute = (m, rs) => { const L = rs.filter(onSale).sort((a, b) => a.priority - b.priority); return L.find((r) => okRoute(m, r)) || L[0] || null; };
  // le righe di ogni rotta; con più rotte, sopra ognuna il nome del fornitore
  const perRoute = (rs, fn) => [].concat(...rs.map((r) => (rs.length > 1 ? [el('small', { class: 'muted' }, supName(r.provider))] : []).concat(fn(r))));
  const ratioTxt = (cr, c) => (cr / c).toLocaleString('it-IT', { maximumFractionDigits: 0 }) + ' cr/$';
  function marginShort(m, rs) {
    const r = mainRoute(m, rs); if (!r) return null;
    const rows = ratioRows(priceOf(m, r), r.cost); if (!rows.length) return null;
    const worst = rows.reduce((a, x) => (x[1] / x[2] < a[1] / a[2] ? x : a));
    return { txt: ratioTxt(worst[1], worst[2]), ok: rows.every(([, cr, c]) => passes(cr, c)) };
  }
  const marginEl = (mg) => (mg ? el('span', { class: 'gd-mg ' + (mg.ok ? 'ok' : 'bad') }, el('i'), mg.txt) : el('span', { class: 'muted' }, '—'));
  function marginLines(m, r) {
    const out = ratioRows(priceOf(m, r), r.cost).map(([lab, cr, c]) => el('span', { class: 'gd-mg ' + (passes(cr, c) ? 'ok' : 'bad') }, el('i'), lab + ' · ' + ratioTxt(cr, c)));
    const c = r.cost || {};
    if (c.in_s != null || c.tok_k != null || c.img_tok != null) out.push(el('small', { class: 'muted' }, 'Più partenza e token: li somma gen.'));
    return out.length ? out : ['—'];
  }

  // ------------------------------------------------------------------ Video, Foto, Audio: stessi controlli per ogni tipo
  const routesOf = (id) => ((G.d && G.d.routes) || []).filter((r) => r.model_id === id);
  const statsOf = (id) => ((G.d && G.d.stats) || []).find((s) => s.model_id === id) || null;
  // come goodRoutes di gen: attiva, ok GDPR, «ready» dal fornitore, non a riposo, aperta a chi compra, tetto del mese non finito, prezzo
  // della rotta sopra il margine minimo.
  // Unica eccezione (21 dic 2026, Muse Video 2): gen usa la rotta anche «pending» (pending_ok sulla rotta); qui si riconosce
  // dal campo params.info.eccezione del modello, perché la rotta del pannello non porta pending_ok.
  function okRoute(m, r) {
    const ready = r.enterprise_status === 'ready' || (r.enterprise_status === 'pending' && !!ecc(m));
    if (!r.active || !r.gdpr_ok || !ready || !onSale(r) || rests(r)) return false;
    if (+r.month_cap_usd > 0 && +r.month_usd >= +r.month_cap_usd) return false;
    const rows = ratioRows(priceOf(m, r), r.cost);
    return rows.length > 0 && rows.every(([, cr, c]) => passes(cr, c));
  }
  const isReady = (m) => !!(m.active && m.visible && routesOf(m.id).some((r) => okRoute(m, r)));
  // info del catalogo (params.info): produttore, chi lo fa girare, paese, nota; wired = false → gen non lo sa ancora usare
  const infoOf = (m) => (m.params && typeof m.params.info === 'object' && m.params.info) || {};
  const wired = (m) => infoOf(m).wired !== false;
  const ecc = (m) => (typeof infoOf(m).eccezione === 'string' && infoOf(m).eccezione) || '';
  const noDpa = (rs) => rs.length > 0 && rs.every((r) => r.enterprise_status && r.enterprise_status !== 'ready');
  function modelState(m, rs) {
    rs = rs.filter(onSale);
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
    const rs = routesOf(m.id), r = mainRoute(m, rs), st = statsOf(m.id), [lab, cls] = modelState(m, rs);
    const sub = [(m.modes || []).map((x) => MODE[x] || x).join(', '), TIER[m.tier] || m.tier, infoOf(m).maker].filter(Boolean).join(' · ');
    return el('button', { class: 'gd-mrow', type: 'button', onclick: () => modelSheet(m), 'aria-label': m.name + ': ' + lab + ', apri i dettagli' },
      el('span', { class: 'gd-mname' }, logo(m), el('span', null, el('b', null, m.name), el('small', null, sub))),
      el('span', { class: 'gd-mc', 'data-l': 'Prezzo' }, priceShort(soldPrice(m, r))),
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
          el('div', { class: 'gd-fact' }, el('span', null, 'Crediti NoonFrame'), lines(rs.length ? perRoute(rs, (r) => priceLines(priceOf(m, r))) : priceLines(m.price))),
          el('div', { class: 'gd-fact' }, el('span', null, 'Costo del fornitore'), lines(rs.length ? perRoute(rs, (r) => costLines(r.cost)) : ['Nessuna rotta'])),
          el('div', { class: 'gd-fact' }, el('span', null, 'Margine · minimo ' + MIN_CR_PER_USD + ' cr/$'), lines(rs.length ? perRoute(rs, (r) => marginLines(m, r)) : ['—'])),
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
      rs.map((r) => el('tr', null, td(r.id), td(supName(r.provider)), td(r.active && rests(r) ? pill('A riposo', 'new') : pill(r.active ? 'Sì' : 'No', r.active ? 'done' : 'no')),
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
  // dove si usa: 1 = sì, 'beta' = solo nella beta dell'app, 'soon' = in arrivo, 0 = no
  const WHERE = [['sito', 'Sito'], ['studio', 'Studio'], ['mcp', 'Agenti AI'], ['app', 'App per computer']];
  const WSTATE = { 1: 'sì', beta: 'beta 1.7.10', soon: 'in arrivo', pausa: 'in pausa' };
  const WEB = { sito: 1, studio: 1, mcp: 1 };
  const YTDLP = 'Dal web sul nostro server, nell’app sul computer di chi la usa (yt-dlp).';
  const PC = 'Dal computer';      // quello che va solo nell'app
  const SRC = [
    { k: 'youtube', name: 'YouTube', how: 'Vid Kraken', howL: 'Dal web con Vid Kraken, un servizio che si paga a GB. Nell’app sul computer di chi la usa (yt-dlp).', links: ['youtube.com/watch?v=…', 'youtu.be/…', '/live/…, /shorts/…'], where: { ...WEB, app: 1 },
      note: 'YouTube blocca il nostro server: dal web i video passano da Vid Kraken, quando è acceso. Nell’app scarica il computer di chi la usa.',
      limits: 'Video pubblici da 2 minuti a 6 ore. Niente live in corso, video privati o per abbonati.' },
    { k: 'twitch', name: 'Twitch', how: 'Nostro server', howL: YTDLP, links: ['twitch.tv/videos/… (la replica della live)'], where: { ...WEB, app: 1 },
      note: 'Clip e link del canale non vanno: chi incolla quelli legge come trovare la replica. Twitch cancella le repliche dopo 7–60 giorni.',
      limits: 'Da 2 minuti a 6 ore. Niente live in corso.' },
    { k: 'kick', name: 'Kick', how: 'Nostro server', howL: 'Dal web sul nostro server (yt-dlp).', links: ['kick.com/<canale>/videos/…'], where: { ...WEB, app: 0 },
      note: 'Dal web va come Twitch. Nell’app no: Kick ha cambiato il suo sito e serve l’aggiornamento del programma che scarica i video. Clip e link del canale non vanno.', limits: 'Da 2 minuti a 6 ore. Niente live in corso.' },
    { k: 'drive', name: 'Google Drive', how: 'Link di Google', howL: 'Con il link di download di Google, sul nostro server e nell’app.',
      links: ['drive.google.com/file/d/…/view', 'open?id=…, uc?id=…, resourcekey'], where: { ...WEB, app: 'beta' },
      note: 'Dal 17 dicembre. Il file deve essere condiviso con «Chiunque abbia il link»; le cartelle non vanno. Se un file si scarica troppe volte, Google lo blocca per qualche ora.',
      limits: 'Sul web fino a 20 GB e 6 ore.' },
    { k: 'file', name: 'File caricato', how: 'Nessun link', howL: 'Nell’app il file si legge dal computer, senza caricarlo. Da Studio si carica.', links: ['un video del computer o del telefono'], where: { studio: 'soon', app: 1 },
      note: 'Il caricamento da Studio è in arrivo. Nell’app i file vanno già.', noteOn: 'Da Studio si carica dal computer o dal telefono. L’app lo legge dal computer, senza caricarlo.',
      limits: 'Dal web fino a 10 GB, da 2 minuti a 6 ore.' },
    { k: 'altri', name: 'TikTok, Instagram e altri siti', how: PC, howL: 'Nell’app, se yt-dlp sa aprire quel sito.', links: ['solo i siti che l’app sa aprire'], where: { app: 1 },
      note: 'Solo nell’app e senza garanzie. Sul web no.' },
    { k: 'vimeo', name: 'Vimeo', how: '—', howL: 'Senza un account Vimeo non si entra.', links: ['vimeo.com/…'], where: {},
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
  // con la strada spenta YouTube va solo nell'app, dove scarica il computer di chi la usa: sul sito, in Studio e dagli agenti è in pausa
  const ytOff = (s) => s.k === 'youtube' && G.lab && wayOf(G.lab.route) === 'diretta';
  const srcHow = (s) => (s.k !== 'youtube' ? s.how : ytOff(s) ? PC : G.lab ? WAY[wayOf(G.lab.route)] : G.labErr === 'missing' ? WAY.diretta : s.how);
  const srcHowL = (s) => (s.k !== 'youtube' ? s.howL : ytOff(s) ? 'Nell’app, sul computer di chi la usa (yt-dlp). Dal web è in pausa.'
    : G.lab && wayOf(G.lab.route) === 'proxy' ? 'Dal web con il proxy, che si paga a GB. Nell’app sul computer di chi la usa (yt-dlp).' : s.howL);
  // quello che è «in arrivo» diventa «sì» da solo con il primo lavoro
  const srcWhere = (s) => (ytOff(s) ? { ...s.where, sito: 'pausa', studio: 'pausa', mcp: 'pausa' }
    : s.where.studio === 'soon' && srcNums(s.k).last ? { ...s.where, studio: 1 } : s.where);
  const onWeb = (w) => w.sito === 1 || w.studio === 1, webNums = (w) => onWeb(w) || w.sito === 'pausa';
  function srcState(s) {
    const w = srcWhere(s);
    if (!onWeb(w) && w.studio !== 'soon') return w.app ? ['Solo app', 'no'] : ['Non si scarica', 'bad'];
    const [t, c] = webNow(s.k);
    return [t, { ok: 'done', bad: 'bad', wait: 'wait', info: 'queued' }[c] || 'no'];
  }
  const whereShort = (w) => (onWeb(w) && w.app ? (w.app === 'beta' ? 'Web · app in beta' : 'Web e app') : onWeb(w) ? 'Web' : w.app ? (w.studio === 'soon' ? 'App' : 'Solo app') : 'Da nessuna parte');
  function srcRow(s) {
    const P = srcNums(s.k), [lab, cls] = srcState(s), w = srcWhere(s);
    return el('button', { class: 'gd-mrow', type: 'button', onclick: () => sourceSheet(s), 'aria-label': s.name + ': ' + lab + ', apri i dettagli' },
      el('span', { class: 'gd-mname' }, srcLogo(s), el('span', null, el('b', null, s.name), el('small', null, s.links[0]))),
      el('span', { class: 'gd-mc', 'data-l': 'Come' }, srcHow(s)),
      el('span', { class: 'gd-mc', 'data-l': 'Dove' }, whereShort(w)),
      el('span', { class: 'gd-mc', 'data-l': 'Dal web · ' + G.days + ' g' }, !webNums(w) ? '—' : P.n ? num(P.n) + ' · ' + pct(P.ok, P.ok + P.failed) : '0'),
      el('span', { class: 'gd-mst' }, pill(lab, cls)),
      el('span', { class: 'gd-chev', 'aria-hidden': 'true' }));
  }
  function paneSources(W2) {
    const head = el('div', { class: 'gd-mrow gd-mhd', 'aria-hidden': 'true' }, el('span', null, 'Da dove si scaricano i video'), el('span', null, 'Come'), el('span', null, 'Dove'),
      el('span', null, 'Dal web · ' + G.days + ' g'), el('span', null, 'Stato'), el('span'));
    return [el('div', { class: 'card gd-mlist gd-srcs', role: 'group', 'aria-label': 'Da dove si scaricano i video' }, head, ...SRC.map(srcRow),
      W2.platforms ? null : el('p', { class: 'gd-foot gd-srcfoot' }, 'Numeri degli ultimi 40 lavori del periodo: per contarli tutti serve la migrazione 20261218020000_webclip_fonti.'))];
  }
  // dettagli di una fonte in una finestra: cosa accetta, come si scarica, dove si usa, numeri, ultimo errore, ultimi lavori
  function sourceSheet(s) {
    const P = srcNums(s.k), [lab, cls] = srcState(s), w = srcWhere(s), web = webNums(w);
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const jobs = (G.wc && G.wc.list || []).filter((j) => j.platform === s.k).slice(0, 10);
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } },
      el('div', { class: 'modal gd-modal gd-msheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': s.name },
        el('div', { class: 'row gd-mshead gd-srch' }, srcLogo(s, 40), el('div', { class: 'grow' }, el('h2', null, s.name), el('small', null, srcHow(s))), pill(lab, cls),
          el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
        el('p', { class: 'gd-why' + (cls === 'bad' ? ' bad' : cls === 'wait' ? '' : ' info') }, web && s.noteOn || s.note),
        el('div', { class: 'gd-chips' }, ...WHERE.map(([k, l]) => el('span', { class: 'gd-chip' + (w[k] ? '' : ' off') }, l + ' · ' + (WSTATE[w[k]] || 'no')))),
        el('div', { class: 'gd-facts' },
          el('div', { class: 'gd-fact' }, el('span', null, 'Cosa accetta'), lines(s.links)),
          el('div', { class: 'gd-fact' }, el('span', null, 'Come si scarica'), lines([srcHowL(s)])),
          el('div', { class: 'gd-fact' }, el('span', null, 'Dal web · ' + G.days + ' g'), lines(!web ? [w.studio === 'soon' ? 'Non ancora' : 'Non passa dal web'] : [P.n ? num(P.n) + (P.n === 1 ? ' lavoro · ' : ' lavori · ') + pct(P.ok, P.ok + P.failed) + ' riusciti' : 'Nessun lavoro',
            P.full ? num(P.ok_all) + (P.ok_all === 1 ? ' riuscito da sempre' : ' riusciti da sempre') : 'ultimi 40 lavori'])),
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
      ...paneLab(),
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
  // ------------------------------------------------------------------ Clipping › download: cosa scarica, strada di YouTube, GB, prove
  // Solo il proprietario. Tutto passa dalla funzione `webclip-lab` di VODcut, che ricontrolla chi è; per la strada e per le soglie vuole
  // un codice a 6 cifre degli ultimi 15 minuti. YouTube blocca il nostro server: i suoi video li scarica Vid Kraken, che si paga a GB
  // (il proxy resta una strada di riserva). Nessuna chiave passa da qui. paint() ridisegna tutto: bozze e prova in corso stanno in LB.
  const LB = { seq: 0, saving: '', url: '', way: '', busy: false, err: '', last: null, all: false, refs: null, open: false };
  const isOwner = () => !!ME && ME.role === 'owner';
  const WAY = { diretta: 'Nostro server', vidkraken: 'Vid Kraken', proxy: 'Proxy' };
  const wayOf = (r) => String(r || 'diretta').replace('_team', '');      // la strada senza «solo team»
  const forAll = (r) => r === 'vidkraken' || r === 'proxy';
  const DAY = 26 * 3600e3;      // una prova più vecchia non dice com'è adesso
  const ago = (iso) => (iso ? Date.now() - new Date(iso) : Infinity);
  const dayLong = (iso) => { const t = new Date(iso); return isNaN(t) ? '—' : t.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }); };
  const inDays = (iso) => { const n = Math.ceil(-ago(iso) / 864e5); return n <= 0 ? 'oggi' : n === 1 ? 'domani' : 'fra ' + n + ' giorni'; };
  const gb = (mb) => { const n = (+mb || 0) / 1000; return n.toLocaleString('it-IT', { maximumFractionDigits: n >= 10 || !n ? 0 : n >= 1 ? 1 : 2 }) + ' GB'; };
  const LAB_ERR = { link: 'Serve il link di un video di YouTube, Twitch o Kick.', vk_youtube: 'Vid Kraken legge solo YouTube.', proxy_youtube: 'Il proxy vale solo per YouTube.',
    rate: 'Troppe prove in un’ora: riprova più tardi.', value: 'C’è un numero che non va: ricontrolla.', link_youtube: 'Il primo link deve essere un video di YouTube.',
    link_twitch: 'Il secondo link deve essere una replica di Twitch.', link_kick: 'Il terzo link deve essere un video di Kick.', no_perm: 'Può farlo solo il proprietario.',
    auth: 'Accesso scaduto: entra di nuovo.', stop: 'Serve il codice a 6 cifre: riprova.', net: 'Non riesco a collegarmi: riprova.' };
  const labWhy = (c) => LAB_ERR[c] || 'Qualcosa non ha funzionato: riprova.';
  // Perché un video non si scarica, in parole nostre (i codici li scrive il server delle clip). Il secondo valore: dipende dal video, non da noi
  const WHY = { yt_private: ['Video privato', 1], yt_age: ['Video con limite di età', 1], yt_members: ['Solo per gli abbonati del canale', 1], yt_paid: ['Video a pagamento', 1],
    yt_premiere: ['Deve ancora uscire', 1], yt_geo: ['Si vede solo in alcuni Paesi', 1], yt_processing: ['YouTube lo stava ancora preparando', 1], yt_gone: ['Video non trovato', 1],
    yt_drm: ['Video protetto', 1], yt_live: ['Live ancora in corso', 1], yt_music: ['Musica protetta', 1], yt_optout: ['Il canale non permette di scaricarlo', 1],
    yt_format: ['Nessuna qualità adatta', 1], yt_big: ['Troppo pesante, o live ancora in corso', 1], yt_net: ['YouTube non rispondeva'], yt_slow: ['YouTube era troppo lento'],
    no_clips: ['Nessun momento da clip', 1], costo: ['Durava più del previsto', 1], yt_pause: ['YouTube era in pausa'],
    ours: ['Vid Kraken non accetta la chiave o il piano'] };
  // Chiave o piano: quale dei due lo dice il testo del server. [frase, due parole, cosa fare]. Il piano ha un limite di GB e uno di
  // video: se è finito e i GB ci sono ancora (left_mb), sono finiti i video
  function keyWhy(t, left_mb) {
    if (/LIMIT_REACHED/.test(t)) return [...(left_mb > KEEP_GB * 1000 ? ['Finiti i video compresi nel piano, anche se restano GB', 'video del piano finiti'] : ['Il piano di Vid Kraken è finito', 'piano finito']), 'Serve un piano più grande, poi fai una prova.'];
    if (/UNAUTHORIZED/.test(t)) return ['Vid Kraken non accetta la chiave', 'chiave rifiutata', 'Controlla il conto, poi fai una prova.'];
    if (/manca la chiave/i.test(t)) return ['Manca la chiave di Vid Kraken', 'manca la chiave', 'Va messa sul server, poi fai una prova.'];
    return [WHY.ours[0], 'chiave o piano', 'Controlla il conto, poi fai una prova.'];
  }
  function whyOf(x) {
    const t = String(x.error || '').trim();
    if (WHY[x.code] && x.code !== 'ours') return WHY[x.code];
    if (x.stage === 'vidkraken') return ['Manca la chiave di Vid Kraken'];
    if (x.stage === 'proxy') return ['Il proxy non è configurato'];
    if (x.stage === 'server') return ['Il server delle clip non risponde'];
    if (x.code === 'ours') return [keyWhy(t)[0]];
    if (/non ci lascia leggere|not a bot/i.test(t)) return ['YouTube blocca il nostro server'];
    const s = t.split(/[:.(]\s?/)[0].trim().slice(0, 90) || 'Motivo non scritto';
    return /non trovo|non [eè]'? ?pubblic|ancora in corso/i.test(t) ? [s, 1] : [s];
  }

  async function lab(op, body, again) {
    let res;
    try { res = await sb.functions.invoke('webclip-lab', { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (!res.error) return res.data;
    const ctx = res.error.context, st = ctx && ctx.status; let code = '';
    if (ctx && typeof ctx.json === 'function') { try { const j = await ctx.json(); code = (j && j.error) || ''; } catch (e) { /* risposta senza JSON */ } }
    // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
    const g = gateOf(code);
    if (g && !again && await reauth(g)) return lab(op, body, true);
    if (g) throw { code: again ? 'auth' : 'stop' };
    // una funzione che non c'è risponde 404 anche alla domanda preliminare del browser, che quindi dice solo «rete»: una GET semplice lo chiarisce
    if (!st) { try { if ((await fetch(SB_URL + '/functions/v1/webclip-lab')).status === 404) code = 'missing'; } catch (e) { /* è davvero la rete */ } }
    throw { code: code || (st === 404 ? 'missing' : st ? 'server' : 'net') };
  }
  async function loadLab() {
    const n = ++LB.seq;
    let L = null, code = '';
    try { L = await lab('state'); } catch (e) { code = e.code || 'net'; }
    if (n !== LB.seq) return;      // nel frattempo è partita una richiesta più nuova
    if (L && L.vk) { G.lab = L; G.labErr = ''; } else if (!G.lab || code === 'missing') { G.lab = null; G.labErr = code || 'server'; }
  }
  // cambia strada, soglie o video di prova: torna '' se è andata, altrimenti il codice dell'errore
  async function labSet(what, op, body) {
    if (LB.saving) return 'stop';
    LB.saving = what; const n = ++LB.seq; paint();
    let code = '';
    try { const L = await lab(op, body); if (n === LB.seq) G.lab = L; } catch (e) { code = e.code || 'net'; }
    LB.saving = ''; paint();
    return code;
  }

  // ---- come va adesso ogni fonte: [parola, colore, due parole in più]
  function jobNow(k) {
    const P = srcNums(k), KO = ['Da guardare', 'wait', 'ultimo video non riuscito'];
    if (!P.last && !P.ok_all) return k === 'file' ? ['In arrivo', '', 'si caricherà da Studio'] : ['Mai usato', '', 'nessun video finora'];
    if (!P.n) return ['Nessun lavoro', '', 'in ' + G.days + ' giorni'];
    if (!P.ok && !P.failed) return ['In corso', '', 'primo video'];
    if (!P.ok && P.failed >= 3) return ['Fermo', 'bad', 'ultimi ' + num(P.failed) + ' non riusciti'];
    if (k === 'youtube') {   // chi non vede la strada: un video riuscito ogni tanto è un caso, contano gli ultimi. «Fermo» solo da 3 non riusciti, come le altre fonti
      const js = (G.wc && G.wc.list || []).filter((j) => j.platform === k && (j.status === 'done' || j.status === 'failed')).slice(0, 6), ok = js.filter((j) => j.status === 'done').length;
      if (ok * 2 < js.length) return ok ? ['Da guardare', 'wait', num(ok) + (ok === 1 ? ' riuscito' : ' riusciti') + ' degli ultimi ' + num(js.length)] : js.length < 3 ? KO : ['Fermo', 'bad', 'ultimi ' + num(js.length) + ' non riusciti'];
    }
    if (P.ok && (!P.last_fail || P.last_ok >= P.last_fail || P.ok / (P.ok + P.failed) >= 0.5)) return ['Funziona', 'ok', 'ultimo video ' + when(P.last_ok)];
    return KO;
  }
  // Ultima notizia su una strada: la prova più recente che dice qualcosa (un video privato non dice se la strada va); se il controllo
  // automatico trova solo video che non ci sono più, ref. Senza prove, la riga della salute. Una lettura riuscita (titolo e durata, stage
  // info) non dice che si scarica: conta il download provato nelle 7 ore prima, come fa il server; se non c'è, read
  function news(L, p, way) {
    const R = (L.runs || []).filter((x) => x.platform === p && x.route === way && ago(x.at) < DAY), says = (x) => x.ok || !whyOf(x)[1], read = (x) => x.ok && x.stage === 'info';
    let r = R.find(says);
    if (r && read(r)) r = R.find((x) => says(x) && x.stage !== 'info' && ago(x.at) < 7 * 3600e3) || r;
    const h = (L.health || []).find((x) => x.name === 'download_' + p && ago(x.checked_at) < DAY && String(x.detail || '').includes('strada ' + (way === 'vidkraken' ? 'Vid Kraken' : way)));
    if (r) return { ok: r.ok, read: read(r), at: r.at, why: r.ok ? '' : whyOf(r)[0], since: h && h.ok === r.ok ? h.since : null };
    if (R.some((x) => x.source === 'spia')) return { ref: true };
    return h ? { ok: h.ok, read: h.ok && /^Legge/.test(h.detail), at: h.checked_at, why: '', since: h.since } : null;
  }
  // dove si ferma davvero: la soglia scelta, oppure quando nel piano restano 3 GB (stessa regola del server) se viene prima
  const KEEP_GB = 3, planGb = (V) => (V.left_mb != null ? Math.round((+V.used_mb + +V.left_mb) / 1000) : Infinity);
  const stopGb = (V) => Math.max(0, Math.min(+(V.limits || {}).monthGb || 0, planGb(V) - KEEP_GB));
  // ore di video che ci stanno ancora prima di fermarsi: il server conta 1,8 GB per ogni ora a 1080p
  const hoursLeft = (V) => { const h = Math.max(0, (stopGb(V) * 1000 - V.used_mb) / 1800); return h < 20 ? Math.round(h) : Math.round(h / 10) * 10; };
  // il piano gratuito conta i video (videos_left) e non si rinnova: finito, ne serve uno più grande. I piani a GB ne danno 100.000: lì contano
  // i GB, e il numero dei video si dice solo se sta per finire (500, come FEW_VIDEOS in webclip-lab)
  const fewV = (V) => V.videos_left != null && V.videos_left < 500;
  const once = (V) => V.videos_left != null && !V.resets_at, leftN = (n) => (n === 1 ? 'resta 1' : 'restano ' + num(n));
  const REF = ['Da guardare', 'wait', 'cambia il video di prova'];
  function spyNow(L, k) {
    const n = news(L, k, 'diretta');
    if (!n) return jobNow(k);
    if (n.ref) return REF;
    return n.ok ? ['Funziona', 'ok', 'controllato ' + when(n.at)] : ['Fermo', 'bad', n.since ? 'dal ' + dayShort(n.since) : n.why];
  }
  // YouTube: conta la strada scelta. L'ultimo valore è la frase intera sotto i pulsanti
  function ytNow(L) {
    const way = wayOf(L.route), team = way !== 'diretta' && !forAll(L.route), V = L.vk, lim = V.limits || {}, n = news(L, 'youtube', way);
    const back = V.resets_at ? 'fino al ' + dayLong(V.resets_at) : 'fino al rinnovo';
    if (way === 'vidkraken') {
      if (V.stop === 'video' || (V.stop === 'quota' && once(V))) { const v = V.stop === 'video';
        return ['In pausa', 'wait', v ? 'video del piano finiti' : 'piano quasi finito', 'In pausa: ' + (v ? 'finiti i video compresi nel piano' : 'nel piano restano meno di ' + KEEP_GB + ' GB') + '. Serve un piano più grande, poi fai una prova.']; }
      if (V.stop === 'soglia' && once(V)) return ['In pausa', 'wait', 'soglia raggiunta', 'In pausa: raggiunti i ' + num(lim.monthGb) + ' GB. Per ripartire alza la soglia.'];
      if (V.stop) return ['In pausa', 'wait', back, V.stop === 'quota' ? 'In pausa ' + back + ': nel piano restano meno di ' + KEEP_GB + ' GB.' : 'In pausa ' + back + ': raggiunti i ' + num(lim.monthGb) + ' GB. Per ripartire prima, alza la soglia.'];
      const no = (L.health || []).find((x) => x.name === 'vidkraken' && x.status === 401), [t, two, todo] = no ? keyWhy(String(no.detail || ''), V.left_mb) : [];
      if (no) return ['Fermo', 'bad', two, t + '. ' + todo];
      if ((V.today || {}).est >= lim.estDay) return ['In pausa', 'wait', 'fino a domani', 'In pausa fino a domani: oggi troppi link. Il limite si alza dalle soglie.'];
    }
    if (way === 'proxy' && (L.spend || {}).dl >= L.monthCap) return ['Fermo', 'bad', 'tetto del proxy', 'Il proxy ha raggiunto il tetto del mese: YouTube è fermo.'];
    if (way === 'diretta') {
      // spento è spento: la pagina clip ferma da sola i link di YouTube, anche se una prova dal nostro server riesce
      if (n && n.ok) return ['Spento', 'wait', 'una prova è riuscita', 'Sul sito YouTube è spento, ma l’ultima prova dal nostro server è riuscita. Può essere un caso.'];
      const v = news(L, 'youtube', 'vidkraken');
      return ['Fermo', 'bad', 'blocca il nostro server', V.stop === 'video' ? 'Finiti i video compresi nel piano di Vid Kraken: ne serve uno più grande.'
        : v && v.ok && !v.read ? (V.stop ? 'Vid Kraken funziona, ma adesso è in pausa: ' + (V.stop === 'quota' ? 'nel piano restano meno di ' + KEEP_GB : 'raggiunti i ' + num(lim.monthGb)) + ' GB.'
          : 'Vid Kraken funziona: puoi aprirlo al team.') : v && v.why ? v.why + '.' : 'Prova un link qui sotto, poi aprilo al team.'];
    }
    if (n && n.ref) return [...REF, 'Il video di prova non c’è più: cambialo in «Controllo automatico».'];
    if (n && !n.ok) return ['Fermo', 'bad', n.why || 'dal ' + dayShort(n.since), (n.why || 'L’ultima prova non è riuscita') + '.'];
    const via = way === 'proxy' ? 'Passa dal proxy' + (team ? ', solo per il team.' : ', per tutti.') : (team ? 'Scarica solo per il team. Per gli altri è ancora fermo.' : 'Aperto a tutti.')
      + (V.q === 720 ? ' Ora a 720p: va in pausa fra ' + gb(stopGb(V) * 1000 - V.used_mb) + '.' : '');
    // letto ma non scaricato da un po’: per dire «Funziona» serve un video vero andato bene
    if (!n || (n.read && !team && !(ago(srcNums('youtube').last_ok) < DAY))) return ['Da provare', 'wait', 'prova un link', via + ' Fai una prova qui sotto.'];
    const by = way === 'proxy' ? 'con il proxy' : V.q === 720 ? 'a 720p' : 'con ' + WAY[way];
    return team ? ['Solo team', 'info', by, via] : ['Funziona', 'ok', by, via];
  }
  const webNow = (k) => (!isOwner() || !G.lab ? jobNow(k) : k === 'youtube' ? ytNow(G.lab) : k === 'twitch' || k === 'kick' ? spyNow(G.lab, k) : jobNow(k));

  // ---- scheda
  function paneLab() {
    if (!isOwner()) return [];
    const L = G.lab;
    const now = el('div', { class: 'gd-now', role: 'group', 'aria-label': 'Come vanno i download' }, ...['youtube', 'twitch', 'kick', 'drive', 'file'].map((k) => {
      const [t, c, s] = k === 'youtube' && !L && !G.labErr ? ['…', '', ''] : webNow(k), src = SRC.find((x) => x.k === k), name = src.name;
      return el('button', { class: 'gd-now-c', type: 'button', 'data-k': 'now-' + k, 'aria-label': name + ': ' + t + (s ? ', ' + s : '') + '. Apri i dettagli', onclick: () => sourceSheet(src) },
        el('span', { class: 'gd-now-n' }, srcLogo({ k }, 26), name), el('b', null, el('i', { class: 'gd-dot ' + c }), t), s ? el('small', null, s) : null);
    }));
    if (!L) return [now, G.labErr === 'missing' ? card('Strada di YouTube, GB e prove', el('p', { class: 'gd-lead' }, 'Non ancora online: manca la funzione webclip-lab.'))
      : G.labErr ? card('Strada di YouTube, GB e prove', el('div', { class: 'gd-lab-err' }, el('p', { class: 'gd-lead' }, labWhy(G.labErr)), el('button', { class: 'btn sm', type: 'button', 'data-k': 'retry', onclick: () => { G.labErr = ''; paint(); loadLab().then(() => paint()); } }, 'Riprova')))
        : el('div', { class: 'gd-two' }, el('section', { class: 'card gd-lab-wait' }, loading()), el('section', { class: 'card gd-lab-wait' })), G.labErr ? null : el('section', { class: 'card gd-lab-wait2' })];
    return [now, el('div', { class: 'gd-two gd-lab' }, ytCard(L), weekCard(L)), tryCard(L), watchCard(L)];
  }
  // tre scelte: spento, solo team, per tutti (w = vidkraken o proxy)
  function routeSeg(L, w, label) {
    const other = wayOf(L.route) !== 'diretta' && wayOf(L.route) !== w;      // accesa l'altra strada: qui nessuna è scelta
    return el('div', { class: 'seg gd-route', role: 'radiogroup', 'aria-label': label, 'aria-busy': String(LB.saving === 'route') },
      ...[['diretta', 'Spento'], [w + '_team', 'Solo team'], [w, 'Per tutti']].map(([v, l]) => { const on = !other && L.route === v; return el('button', { type: 'button', role: 'radio', 'data-k': 'route-' + v, 'aria-checked': String(on), 'aria-pressed': String(on), onclick: () => setRoute(v) }, l); }));
  }
  const ROUTE_OK = { diretta: 'YouTube spento', vidkraken_team: 'YouTube aperto al team', vidkraken: 'YouTube aperto a tutti', proxy_team: 'YouTube passa dal proxy, solo per il team', proxy: 'YouTube passa dal proxy, per tutti' };
  async function setRoute(v) {
    const L = G.lab; if (!L || L.route === v || LB.saving) return;
    const V = L.vk, w = wayOf(v), n = news(L, 'youtube', w);
    if (forAll(v)) {
      const h = hoursLeft(V), left = w === 'proxy' ? 'Il proxy si paga a GB, fino a ' + usd(L.monthCap) + ' al mese.'
        : fewV(V) ? 'Con questo piano ' + leftN(V.videos_left) + ' video' + (V.resets_at ? ' fino al ' + dayLong(V.resets_at) : ' in tutto') + (V.videos_left < 50 ? ': per tutti è poco.' : '.')
        : V.left_mb != null ? 'Restano ' + gb(V.left_mb) + (V.resets_at ? ' fino al ' + dayLong(V.resets_at) : '') + ', circa ' + num(h) + (h === 1 ? ' ora' : ' ore') + ' di video' + (h < 50 ? ': per tutti è poco.' : '.') : '';
      if (!(await askOk(['Chi può fare clip dal web potrà usare anche i video di YouTube.', left, n && n.ok && !n.read ? '' : 'Manca una prova riuscita: falla prima.', 'L’informativa deve già parlarne.', 'Subito dopo vanno rimessi i testi di YouTube sul sito, chiedilo a Claude.'].filter(Boolean).join(' '),
        { title: 'Aprire YouTube a tutti?', ok: 'Apri a tutti' }))) return;
    } else if (forAll(L.route) && !(await askOk('Chi non è del team non potrà più fare clip dai video di YouTube. Quelle già partite vanno avanti.', { title: 'Chiudere YouTube agli utenti?', ok: 'Chiudi YouTube', danger: true }))) return;
    const code = await labSet('route', 'route', { value: v });
    if (code !== 'stop') toast(code ? labWhy(code) : ROUTE_OK[v]);
  }
  function ytCard(L) {
    const V = L.vk, lim = V.limits || {}, used = +V.used_mb || 0, res = Math.min(used, +V.reserve_mb || 0), known = V.left_mb != null, left = +V.left_mb || 0;
    const stop = stopGb(V), never = lim.lowGb >= stop;
    const tot = (known ? used + left : Math.max(stop * 1000, used)) || 1, at = (mb) => Math.max(0, Math.min(100, (mb / tot) * 100));
    const low = at(lim.lowGb * 1000), end = at(stop * 1000), marks = [never ? null : [low, '720p', end - low >= 14], [end, 'stop', true]].filter(Boolean);
    const now = ytNow(L), say = gb(used) + ' usati' + (known ? ', ' + gb(left) + ' rimasti' : '');
    const note = !known ? 'I GB rimasti si vedono dopo la prima prova con Vid Kraken.' : !V.fresh ? 'Ultima lettura ' + when(V.checked_at) + ': i numeri sono una stima.'
      : L.route === 'vidkraken' && !V.stop && (V.today || {}).peek >= lim.peekDay ? 'Chi non è entrato oggi non vede più le anteprime: raggiunte le ' + num(lim.peekDay) + ' del giorno.' : res ? 'Compresi ' + gb(res) + ' tenuti per i lavori in corso.' : '';
    const fact = (l, v, s) => el('div', null, el('span', null, l), el('b', null, v), s ? el('small', null, s) : null);
    return el('section', { class: 'card gd-card gd-yt' },
      el('div', { class: 'gd-yt-h' }, el('h2', null, 'YouTube con Vid Kraken'), routeSeg(L, 'vidkraken', 'Vid Kraken per YouTube')),
      el('p', { class: 'gd-yt-l' + (L.route === 'diretta' ? '' : ' ' + now[1]) }, now[3]),
      el('div', { class: 'gd-q' + (V.stop ? ' bad' : V.q === 720 ? ' wait' : '') },
        el('div', { class: 'gd-q-n' }, el('span', null, el('b', null, gb(used)), ' usati'), known ? el('span', null, el('b', null, gb(left)), ' rimasti') : null),
        el('div', { class: 'gd-meter', role: 'meter', 'aria-label': 'GB di Vid Kraken in questo mese', 'aria-valuemin': '0', 'aria-valuemax': String(Math.round(tot / 1000)), 'aria-valuenow': String(Math.round(used / 1000)), 'aria-valuetext': say,
          title: say + (res ? ', di cui ' + gb(res) + ' per i lavori in corso' : '') },
          used ? el('i', { class: res ? 'res' : null, style: 'width:max(6px,' + at(used).toFixed(2) + '%)' }) : null, res && used > res ? el('i', { style: 'width:max(6px,' + at(used - res).toFixed(2) + '%)' }) : null,
          ...marks.map(([x]) => el('span', { style: 'left:' + x.toFixed(2) + '%' }))),
        el('div', { class: 'gd-meter-l', 'aria-hidden': 'true' }, ...marks.filter((m) => m[2]).map(([x, l]) => el('span', x > 96 ? { class: 'end' } : { style: 'left:' + x.toFixed(2) + '%' }, l)))),
      note ? el('p', { class: 'gd-q-s' }, note) : null,
      el('div', { class: 'gd-q-f' }, fewV(V) ? fact('Video rimasti', num(V.videos_left), V.resets_at ? 'fino al ' + dayLong(V.resets_at) : V.videos_left ? 'poi serve un piano' : 'serve un piano') : fact('Si rinnova', V.resets_at ? dayLong(V.resets_at) : '—', V.resets_at ? inDays(V.resets_at) : ''),
        fact('Scende a 720p', never ? 'mai' : 'a ' + num(lim.lowGb) + ' GB'), fact('Si ferma', 'a ' + num(stop) + ' GB', stop < lim.monthGb ? 'quando ne restano ' + KEEP_GB : ''),
        el('div', { class: 'gd-q-b' }, el('button', { class: 'btn sm', type: 'button', 'data-k': 'limits', onclick: limitsWin }, 'Cambia soglie'),
          el('button', { class: 'btn sm ghost', type: 'button', 'data-k': 'proxy', onclick: proxyWin }, 'Strada di riserva'))));
  }
  function weekCard(L) {
    const sum = (...st) => (L.jobs || []).filter((x) => st.includes(x.status)).reduce((a, x) => a + (+x.n || 0), 0);
    const ok = sum('done'), ko = sum('failed'), run = sum('queued', 'running'), by = new Map();
    (L.errors || []).forEach((e) => { const [t, v] = whyOf(e), o = by.get(t) || { t, v, n: 0 }; o.n += +e.n || 0; by.set(t, o); });
    const all = [...by.values()].sort((a, b) => b.n - a.n);
    const list = (h, rows) => (rows.length ? el('div', { class: 'gd-wk-g' }, el('h3', null, h), el('ul', null, ...rows.slice(0, 5).map((o) => el('li', null, el('span', null, o.t), el('b', null, num(o.n)))),
      rows.length > 5 ? el('li', null, el('span', null, 'Altri motivi'), el('b', null, num(rows.slice(5).reduce((a, o) => a + o.n, 0)))) : null)) : null);
    return el('section', { class: 'card gd-card gd-yt gd-wk' },
      el('h2', null, 'YouTube, ultimi 7 giorni'),
      ok + ko ? el('div', { class: 'gd-q' }, el('div', { class: 'gd-q-n' }, el('span', null, el('b', null, num(ok)), ok === 1 ? ' riuscito' : ' riusciti'), el('span', null, el('b', null, num(ko)), ko === 1 ? ' non riuscito' : ' non riusciti')),
        el('div', { class: 'gd-split', 'aria-hidden': 'true' }, ok ? el('i', { class: 'ok', style: 'flex:' + ok }) : null, ko ? el('i', { class: 'bad', style: 'flex:' + ko }) : null)) : el('p', { class: 'gd-lead' }, 'Nessun video di YouTube.'),
      run ? el('p', { class: 'gd-q-s' }, num(run) + ' in corso adesso.') : null,
      list('Da guardare', all.filter((o) => !o.v)), list('Dipendono dal video', all.filter((o) => o.v)));
  }

  // ---- prova di un link
  const linkOf = (u) => (/(\/\/|\.|^)(youtube\.com|youtu\.be)\//i.test(u) ? 'youtube' : /twitch\.tv\//i.test(u) ? 'twitch' : /kick\.com\//i.test(u) ? 'kick' : '');
  // il server vuole il link pulito: di YouTube basta il codice del video, agli altri si mette https://
  function cleanLink(u) {
    let s = String(u || '').trim(); if (!s) return '';
    s = /^https?:\/\//i.test(s) ? s.replace(/^http:/i, 'https:') : 'https://' + s;
    const m = /(?:youtu\.be\/|youtube\.com\/(?:live\/|shorts\/|embed\/|watch\/?\?(?:[^#\s]*&)?v=))([\w-]{11})(?![\w-])/i.exec(s);
    return m ? 'https://www.youtube.com/watch?v=' + m[1] : s;
  }
  const tryWay = () => LB.way || (wayOf(G.lab && G.lab.route) === 'proxy' ? 'proxy' : 'vidkraken');
  const inView = (sel) => { const n = MAIN.querySelector(sel); if (n) n.scrollIntoView({ block: 'nearest' }); };
  async function tryLink() {
    if (LB.busy) return;
    const url = cleanLink(LB.url), p = linkOf(url);
    LB.err = p ? '' : LAB_ERR.link;
    if (!p) { paint(); inView('.gd-try-e'); return; }
    LB.busy = true; LB.last = null; paint(); inView('.gd-runs .wait');
    try {
      const { run } = await lab('try', { url, route: p === 'youtube' ? tryWay() : 'diretta' });
      LB.last = run;
      if (G.lab) G.lab.runs = [run, ...(G.lab.runs || []).filter((x) => x.id !== run.id)];
      loadLab().then(() => paint());      // la prova cambia GB e stato
    } catch (e) { LB.err = labWhy(e.code); }
    LB.busy = false; paint(); inView(LB.err ? '.gd-try-e' : '.gd-runs .new');
  }
  function runRow(r) {
    const url = safeLink(r.url), name = r.title || url.replace(/^https:\/\/(www\.)?/, '') || '—', sec = r.ms == null ? '' : 'in ' + (r.ms / 1000).toLocaleString('it-IT', { maximumFractionDigits: r.ms < 10000 ? 1 : 0 }) + ' s';
    const w = r.ok ? null : whyOf(r), mins = r.duration ? (r.duration < 3600 ? Math.max(1, Math.round(r.duration / 60)) + ' min' : (r.duration / 3600).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' h') : '';
    return el('li', { class: LB.last && LB.last.id === r.id ? 'new' : null }, el('i', { class: 'gd-dot ' + (r.ok ? 'ok' : w[1] ? 'wait' : 'bad') }),
      el('div', null, url ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, name) : el('b', null, name),
        el('small', null, (r.ok ? [r.stage === 'info' ? 'Legge' : 'Scarica', WAY[r.route], mins, sec] : ['Non scarica', w[0], w[0].toLowerCase().includes(WAY[r.route].toLowerCase()) ? '' : WAY[r.route]]).filter(Boolean).join(' · '))),
      el('time', { datetime: r.at, title: full(r.at) }, when(r.at)));
  }
  function tryCard(L) {
    const p = linkOf(LB.url), mine = (L.runs || []).filter((r) => r.source === 'pannello'), rows = LB.all ? mine : mine.slice(0, 4);
    const sel = el('select', { 'data-k': 'way', 'aria-label': 'Con cosa provare', hidden: !!p && p !== 'youtube', onchange: (e) => { LB.way = e.target.value; } }, ...['vidkraken', 'diretta', 'proxy'].map((k) => el('option', { value: k, selected: k === tryWay() }, WAY[k])));
    const err = el('p', { class: 'gd-try-e', role: 'alert' }, LB.err);
    const inp = el('input', { class: 'search', type: 'url', 'data-k': 'try', placeholder: 'Link di YouTube, Twitch o Kick', 'aria-label': 'Link da provare', value: LB.url, autocomplete: 'off', spellcheck: 'false', readonly: LB.busy,
      oninput: () => { LB.url = inp.value; const q = linkOf(LB.url); sel.hidden = !!q && q !== 'youtube'; LB.err = err.textContent = ''; }, onkeydown: (e) => { if (e.key === 'Enter') tryLink(); } });
    const few = L.lab && fewV(L.vk) ? el('p', { class: 'gd-q-s gd-try-n' }, 'Ogni prova con Vid Kraken usa un video del piano: ne ' + leftN(L.vk.videos_left) + '.') : null;
    return el('section', { class: 'card gd-card' }, el('h2', null, 'Prova un link'),
      el('div', { class: 'gd-try' }, inp, sel, el('button', { class: 'btn primary', type: 'button', 'data-k': 'go', disabled: LB.busy || !L.lab, onclick: tryLink }, LB.busy ? el('i', { class: 'gd-spin' }) : null, LB.busy ? 'Provo…' : 'Prova')),
      L.lab ? err : el('p', { class: 'gd-try-e' }, 'Le prove non partono: manca l’indirizzo del server delle clip.'), few,
      LB.busy || rows.length ? el('ul', { class: 'gd-runs' }, LB.busy ? el('li', { class: 'wait' }, el('i', { class: 'gd-spin' }), el('div', null, el('b', null, 'Provo il link'), el('small', null, 'Può servire un minuto'))) : null, ...rows.map(runRow)) : null,
      mine.length > 4 ? el('button', { class: 'btn sm ghost gd-runs-m', type: 'button', 'data-k': 'more', 'aria-expanded': String(LB.all), onclick: () => { LB.all = !LB.all; paint(); } }, LB.all ? 'Mostra meno' : 'Tutte le prove (' + mine.length + ')') : null);
  }
  // ---- controllo automatico: ogni ora il server prova questi video
  function watchCard(L) {
    const was = L.refs || {}, spy = (L.runs || []).filter((r) => r.source === 'spia').slice(0, 6), val = (p) => (LB.refs && LB.refs[p] != null ? LB.refs[p] : was[p] || '');
    const save = async () => {
      const code = await labSet('refs', 'refs', Object.fromEntries(['youtube', 'twitch', 'kick'].map((p) => [p, cleanLink(val(p))])));
      if (!code) { LB.refs = null; paint(); }
      if (code !== 'stop') toast(code ? labWhy(code) : 'Video di prova salvati');
    };
    return el('details', { class: 'card gd-more', open: LB.open, ontoggle: (e) => { LB.open = e.target.open; } }, el('summary', { 'data-k': 'watch' }, 'Controllo automatico'),
      el('p', { class: 'gd-lead' }, 'Ogni ora il server prova questi video. Per Twitch e Kick scegli una replica che non scade.' + (fewV(L.vk) ? ' Da Vid Kraken legge soltanto, per non usare i video del piano.' : '')),
      el('div', { class: 'gd-refs' }, ...['youtube', 'twitch', 'kick'].map((p) => el('label', null, srcLogo({ k: p }, 34), el('input', { class: 'search', type: 'url', 'data-k': 'ref-' + p, value: val(p), placeholder: 'Link di ' + PLAT[p], 'aria-label': 'Video di prova di ' + PLAT[p], autocomplete: 'off', spellcheck: 'false',
        oninput: (e) => { LB.refs = { ...LB.refs, [p]: e.target.value }; } }))),
        el('button', { class: 'btn sm primary', type: 'button', 'data-k': 'refs', disabled: LB.saving === 'refs', onclick: save }, LB.saving === 'refs' ? 'Salvo…' : 'Salva')),
      spy.length ? el('ul', { class: 'gd-runs' }, ...spy.map(runRow)) : null);
  }

  // ---- finestre: soglie dei GB e strada di riserva
  function labWin(title, ...kids) {
    const from = ((document.activeElement || {}).dataset || {}).k;      // chi l'ha aperta riprende il fuoco, anche se nel frattempo la scheda si è ridisegnata
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); const b = from && MAIN.querySelector('[data-k="' + from + '"]'); if (b) b.focus(); };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) close(); };      // sopra può esserci quella del codice
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, el('div', { class: 'modal gd-set', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('div', { class: 'row' }, el('h2', { class: 'grow' }, title), el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })), ...kids));
    document.addEventListener('keydown', esc); document.body.append(bg);
    return { close, box: bg.firstChild };
  }
  // un numero con la sua unità; get() = il numero scritto, NaN se manca
  function numField(k, label, help, unit, val, max, step) {
    const i = el('input', { class: 'search', type: 'number', inputmode: 'decimal', min: '0', max: String(max), step: step || '1', value: val, 'data-f': k });
    return { k, was: +val, i, get: () => (i.value.trim() === '' ? NaN : i.valueAsNumber), node: el('label', { class: 'fld gd-num' }, el('span', null, label), el('div', null, i, el('i', null, unit)), help ? el('small', null, help) : null) };
  }
  // campi con «Salva»: check() torna una frase se qualcosa non va, body() quello che si manda
  function setForm(fields, check, body, done) {
    const msg = el('p', { class: 'gd-set-e', role: 'alert' }), btn = el('button', { class: 'btn primary', type: 'button' }, 'Salva');
    const bad = () => (fields.some((f) => !(f.get() >= 0)) ? 'Scrivi un numero in ogni campo.' : (fields.map((f) => (f.get() > +f.i.max ? 'Al massimo ' + num(f.i.max) + '.' : '')).find(Boolean) || check()));
    const look = () => { const t = bad(); msg.textContent = t || ''; btn.disabled = !!t; };
    btn.onclick = async () => {
      const diff = fields.filter((f) => f.get() !== f.was);
      if (!diff.length) { done(); return; }
      btn.disabled = true; btn.textContent = 'Salvo…';
      const code = await labSet('limits', 'limits', body(diff));
      btn.disabled = false; btn.textContent = 'Salva';
      if (code) { msg.textContent = labWhy(code); return; }
      toast('Salvato'); done();
    };
    fields.forEach((f) => { f.i.addEventListener('input', look); f.i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !btn.disabled) btn.click(); }); });
    return { msg, btn };
  }
  function limitsWin() {
    const V = G.lab.vk, lim = V.limits || {}, T = V.today || {}, tot = V.left_mb != null ? planGb(V) : 0;
    const low = numField('lowGb', 'Scende a 720p', 'I video pesano meno, i GB durano di più.', 'GB', lim.lowGb, 5000), end = numField('monthGb', 'Si ferma', tot ? 'Il piano ha ' + num(tot) + ' GB: quando ne restano ' + KEEP_GB + ' si ferma comunque.' : 'YouTube va in pausa fino al rinnovo.', 'GB', lim.monthGb, 5000);
    const est = numField('estDay', 'Link letti in un giorno', 'Oggi ' + num(T.est) + '.', '', lim.estDay, 20000), peek = numField('peekDay', 'Anteprime in un giorno', 'Per chi non è entrato. Oggi ' + num(T.peek) + '.', '', lim.peekDay, 20000), price = numField('usdGb', 'Prezzo di un GB', 'Serve a contare la spesa.', '$', lim.usdGb, 5, '0.01');
    const lost = numField('lostGb', 'GB a vuoto in un giorno', 'A persona: video annullati o senza clip. Oltre, si riprova domani.', 'GB', lim.lostGb, 5000);
    const all = [low, end, est, peek, lost, price];
    const f = setForm(all, () => (low.get() > end.get() ? 'Deve scendere a 720p prima di fermarsi.' : price.get() < 0.01 ? 'Il prezzo non può essere zero.' : ''), (diff) => ({ vk: Object.fromEntries(diff.map((x) => [x.k, x.get()])) }), () => w.close());
    const w = labWin('Soglie dei GB', el('div', { class: 'gd-set-2' }, low.node, end.node), el('details', { class: 'gd-set-m' }, el('summary', null, 'Altri limiti'), el('div', { class: 'gd-set-2' }, est.node, peek.node, lost.node, price.node)), f.msg,
      el('div', { class: 'row ask-f' }, el('button', { class: 'btn', type: 'button', onclick: () => w.close() }, 'Annulla'), f.btn));
    low.i.focus();
  }
  function proxyWin() {
    const L = G.lab, cap = numField('monthCap', 'Spesa massima al mese', 'Questo mese ' + usd((L.spend || {}).dl) + '.', '$', L.monthCap, 2000), day = numField('estDay', 'Per leggere i link, al giorno', '', '$', L.estDay, 50, '0.5');
    const f = setForm([cap, day], () => '', (diff) => Object.fromEntries(diff.map((x) => [x.k, x.get()])), () => w.close());
    const seg = routeSeg(L, 'proxy', 'Proxy per YouTube');
    seg.addEventListener('click', () => w.close());      // la conferma si apre al suo posto
    const w = labWin('Strada di riserva: il proxy', el('p', { class: 'ask-t' }, 'Un altro modo per scaricare da YouTube, pagato a GB. Acceso, prende il posto di Vid Kraken.' + (L.proxyReady === false ? ' Oggi non è configurato sul server.' : '')), seg,
      el('div', { class: 'gd-set-2' }, cap.node, day.node), f.msg, el('div', { class: 'row ask-f' }, el('button', { class: 'btn', type: 'button', onclick: () => w.close() }, 'Annulla'), f.btn));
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
      const L = routesOf(m.id).filter(onSale).sort((a, b) => a.priority - b.priority), r = mainRoute(m, L);
      return el('tr', null, td(el('div', { class: 'gd-cell' }, el('b', null, m.name), el('small', null, [KIND_WORD[m.kind] || m.kind, (m.modes || []).map((x) => MODE[x] || x).join(', '), !wired(m) ? 'da collegare' : m.active ? '' : 'spento'].filter(Boolean).join(' · ')))),
        td(lines(r ? perRoute(L, (x) => priceLines(priceOf(m, x))) : priceLines(m.price))), td(r ? lines(perRoute(L, (x) => costLines(x.cost))) : '—'), td(lines(r ? perRoute(L, (x) => marginLines(m, x)) : ['—'])),
        td(r ? (r.gdpr_ok ? pill('Ok', 'done') : pill('Manca', 'bad')) : '—'), td(r ? supName(r.provider) + (r.cost_checked ? ' · ' + dayShort(r.cost_checked) : '') : '—'));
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
    if (P.v >= 2 && window.NF_NOVITA) return NF_NOVITA.pane(P, { reload: async () => { try { await loadPanels(true); } catch (e) { toast(explain(e)); } paint(); }, paint: () => paint() });   // gestione completa (novita.js)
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
