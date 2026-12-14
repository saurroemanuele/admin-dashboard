// Sezione "Studio" (view `god`, perm `money`, 14 dic 2026): il centro di NoonFrame Studio (V3) nel pannello, dal documento
// "Admin Panel God". Schede nell'ordine del documento: Video, Foto, Audio, Clipping, Catalogo e prezzi, Monitoraggio e test,
// Pannelli speciali (questa con il permesso `shop`).
// Dati: rotta `god` (sola lettura: gen_models, gen_routes, piani, ricariche, offerte attive, lavori di Studio, controllo studio_gen),
// `webclip` (clip dal web, la rotta che c'era già), `god_panels` / `god_panel_save` (pannelli speciali, con audit) e la funzione
// `gen` con il login di chi usa il pannello: `models` (come Studio vede i modelli adesso), `quote`, `start`, `status` per le prove.
// Da qui nessun prezzo si cambia: le tabelle mostrano i valori salvati nel database, così come sono.
// Testi del database e dei lavori: sempre con el() (nodi di testo). Link dei pannelli: solo https:// o mailto:.
// Finché la migrazione 20261214120000_pannello_god_studio.sql non è applicata le rotte rispondono unknown_fn: la sezione lo dice.
(function () {
  'use strict';
  SUB.Studio = 'Il centro di NoonFrame Studio: modelli, prezzi, clip, prove dal vivo e pannelli speciali. Studio legge da qui, senza ripubblicare il sito.';

  const TABS = [['video', 'Video'], ['foto', 'Foto'], ['audio', 'Audio'], ['clip', 'Clipping'], ['catalogo', 'Catalogo e prezzi'], ['monitor', 'Monitoraggio e test'], ['pannelli', 'Pannelli speciali']];
  const KIND = { video: ['video', 'video'], foto: ['image', 'immagini'], audio: ['audio', 'audio e voce'] };
  const MODE = { t2v: 'Testo → video', i2v: 'Foto → video', motion: 'Muovi', recast: 'Sostituisci persone', v2v: 'Modifica il video' };
  const TIER = { top: 'Top', bilanciato: 'Bilanciato', veloce: 'Veloce' };
  const PLAN = { free: 'Gratis', starter: 'Starter', pro: 'Pro', ultimate: 'Ultimate' };
  const ACCESS = { team: 'Solo il team', paid: 'Abbonati', off: 'Spenta' };
  const ST = { new: ['In partenza', 'queued'], prep: ['In preparazione', 'queued'], queued: ['In coda', 'queued'], running: ['In corso', 'queued'], saving: ['Salvataggio', 'queued'],
    done: ['Riuscita', 'done'], failed: ['Non riuscita', 'bad'], cancelled: ['Annullata', 'no'] };
  const PARAM = { duration: 'Durata', resolution: 'Risoluzione', aspect_ratio: 'Formato', audio: 'Audio', keep_audio: 'Tieni l’audio', orientation: 'Inquadratura' };
  const INPUT = { video: 'Video di partenza', image: 'Foto', refs: 'Foto di riferimento' };
  const AUD = { all: 'tutti', free: 'chi non paga', paid: 'chi paga', new: 'nuovi iscritti', firstbuy: 'mai comprato', firstsub: 'mai abbonati' };
  const PANEL_KIND = { contest: 'Contest', discord: 'Discord', creators: 'Ricerca creator', annuncio: 'Annuncio' };
  // campi delle schede "Novità" di Studio: [chiave, nome, lunghezza massima] (la stessa lista di god_panel_save)
  const FIELDS = [['chip', 'Etichetta in alto', 30], ['until', 'Prima della data', 16], ['date', 'Data', 16], ['l1', 'Riga 1', 30], ['big', 'Parola grande', 16],
    ['l2', 'Riga 2', 30], ['l3', 'Riga 3', 40], ['cta', 'Bottone', 24], ['title', 'Titolo sotto la scheda', 90]];
  const KFIELDS = { contest: ['chip', 'until', 'date', 'l1', 'big', 'l3', 'cta', 'title'], creators: ['chip', 'l1', 'l2', 'cta', 'title'],
    discord: ['chip', 'l1', 'l3', 'cta', 'title'], annuncio: ['chip', 'l1', 'big', 'l3', 'cta', 'title'] };
  const LANGS = [['it', 'Italiano'], ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português'], ['es', 'Español']];
  // Regola di gen (supabase/functions/gen/core.ts, MIN_CR_PER_USD = 220): una rotta parte solo se il prezzo vale almeno 220 crediti
  // per 1 $ di costo del fornitore, cioè il 40% di margine nel caso peggiore (abbonato Ultimate che usa tutti i crediti).
  // Qui serve solo a leggere la tabella: il controllo vero lo fa gen a ogni preventivo.
  const MIN_CR_PER_USD = 220;
  const V3_WELCOME = 20;   // crediti di benvenuto secondo il documento V3 del 14 dic 2026 (nel database oggi c'è un altro valore)
  const STUDIO = 'https://noonframe.com/studio/';
  const TAB_KEY = 'nf.admin.god.tab';

  const savedTab = () => { try { const t = localStorage.getItem(TAB_KEY); return TABS.some(([k]) => k === t) ? t : 'video'; } catch (e) { return 'video'; } };
  const G = S.god = { tab: savedTab(), days: 30, d: null, off: false, live: null, liveErr: '', wc: null, p: null, pOff: false, seen: null, seenErr: '', err: '', open: {},
    test: { model: '', params: {}, prompt: '', quote: null, qerr: '', busy: false, key: '', job: null, url: '', msg: '', err: '' } };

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
  const fmtVal = (k, v) => (v === true ? 'sì' : v === false ? 'no' : k === 'duration' ? v + ' s' : String(v));
  function table(cols, rows, o = {}) {
    return el('div', { class: 'gd-tw' }, el('table', { class: 'tbl gd-tbl' + (o.cls ? ' ' + o.cls : '') },
      el('thead', null, el('tr', null, ...cols.map((c) => el('th', { class: c[1] || null }, c[0])))),
      el('tbody', null, ...(rows.length ? rows : [el('tr', null, el('td', { colspan: String(cols.length), class: 'muted' }, o.empty || 'Niente da mostrare'))]))));
  }
  const td = (v, cls) => el('td', { class: cls || null }, v == null || v === '' ? '—' : v);
  const lines = (arr) => el('div', { class: 'gd-lines' }, ...[].concat(arr).map((x) => (x && x.nodeType ? x : el('span', null, String(x)))));

  // ------------------------------------------------------------------ dati
  async function gen(op, body) {
    let res;
    try { res = await sb.functions.invoke('gen', { body: Object.assign({ op, lang: 'it' }, body || {}) }); } catch (e) { throw { code: 'net', message: 'Studio non risponde: riprova tra poco.' }; }
    if (res.error) {
      const ctx = res.error.context; let j = null;
      if (ctx && typeof ctx.json === 'function') { try { j = await ctx.json(); } catch (e) { /* */ } }
      throw { code: (j && j.code) || 'gen', status: ctx && ctx.status, message: (j && j.error && j.error.message) || 'Studio non risponde: riprova tra poco.', extra: j };
    }
    return res.data;
  }
  async function loadGod(force) {
    if (G.d && !force) return;
    try { G.d = await sql('god', { days: G.days }); G.off = false; } catch (e) { if (isOff(e)) { G.off = true; G.d = null; return; } throw e; }
  }
  // come Studio vede i modelli adesso (pronti, in arrivo, con il lucchetto): la stessa risposta che riceve un utente del team
  async function loadLive() {
    try { const r = await gen('models'); G.live = Object.fromEntries((r.models || []).map((m) => [m.id, m])); G.liveErr = ''; } catch (e) { G.liveErr = e.message || 'Studio non risponde'; }
    paint();
  }
  async function loadPanels(force) {
    if (G.p && !force) return;
    try { G.p = await sql('god_panels'); G.pOff = false; } catch (e) { if (isOff(e)) { G.pOff = true; G.p = null; return; } throw e; }
    loadSeen();
  }
  // quello che Studio riceve adesso dalla lettura pubblica, con il tuo account (del team: vedi anche i pannelli "solo team")
  async function loadSeen() {
    const { data, error } = await sb.rpc('studio_panels_get', { p_lang: 'it' });
    if (error) { G.seen = null; G.seenErr = /PGRST202|does not exist|Could not find/.test(String(error.message || '') + (error.code || '')) ? 'off' : 'Lettura non riuscita'; } else { G.seen = data || []; G.seenErr = ''; }
    paint();
  }
  async function fetchTab(force) {
    const t = G.tab; G.err = '';
    try {
      if (['video', 'foto', 'audio', 'catalogo', 'monitor'].includes(t)) await loadGod(force);
      if ((t === 'video' || t === 'monitor') && (force || !G.live)) loadLive();
      if (t === 'clip' && (force || !G.wc)) G.wc = await sql('webclip', { days: G.days });
      if (t === 'pannelli' && CAN('shop')) await loadPanels(force);
    } catch (e) { G.err = explain(e); }
  }
  function pick(k) {
    if (G.tab === k) return;
    G.tab = k; try { localStorage.setItem(TAB_KEY, k); } catch (e) { /* */ }
    paint(); fetchTab(false).then(paint);
  }
  async function setDays(d) {
    if (G.days === d) return;
    G.days = d; G.d = null; G.wc = null; paint();
    await fetchTab(false); paint();
  }

  // ------------------------------------------------------------------ disegno
  let MAIN = null;
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'god' || !MAIN) return;
    const tabs = TABS.filter(([k]) => tabOk(k));
    if (!tabs.some(([k]) => k === G.tab)) G.tab = tabs.length ? tabs[0][0] : 'video';
    const seg = el('div', { class: 'seg gd-tabs', role: 'tablist', 'aria-label': 'Parti della sezione Studio' },
      ...tabs.map(([k, l]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(G.tab === k), 'aria-pressed': String(G.tab === k), onclick: () => pick(k) }, l)));
    const ov = el('div', { class: 'ov gd-ov' });
    const per = ['clip', 'monitor'].includes(G.tab) ? el('div', { class: 'seg gd-per', role: 'radiogroup', 'aria-label': 'Periodo' },
      ...[[7, '7 giorni'], [30, '30 giorni'], [90, '90 giorni']].map(([d, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(G.days === d), 'aria-pressed': String(G.days === d), onclick: () => setDays(d) }, l))) : null;
    rc(MAIN, head('Studio'), el('div', { class: 'body gd' }, el('div', { class: 'gd-tabrow' }, seg, per), ov));
    if (G.err) { rc(ov, el('div', { class: 'err' }, G.err)); return; }
    const pane = { video: () => paneKind('video'), foto: () => paneKind('foto'), audio: () => paneKind('audio'), clip: paneClip, catalogo: paneCatalog, monitor: paneMonitor, pannelli: panePanels }[G.tab];
    rc(ov, ...[].concat(pane()));
  }
  const offBox = () => card('Manca un passo sul database',
    el('p', null, 'Questa parte arriva con la migrazione 20261214120000_pannello_god_studio.sql (ramo feature/pannello-god di VODcut). Lanciala dall’editor SQL di Supabase, poi premi «Aggiorna i dati».'),
    el('p', { class: 'muted' }, 'La migrazione non cambia nessun prezzo: aggiunge le letture per questa sezione, la tabella dei pannelli speciali e il controllo delle generazioni in Stato.'));

  // ------------------------------------------------------------------ Video, Foto, Audio: stessi controlli per ogni tipo
  const routesOf = (id) => (G.d.routes || []).filter((r) => r.model_id === id);
  const statsOf = (id) => (G.d.stats || []).find((s) => s.model_id === id) || null;
  function modelState(m, rs) {
    if (!m.active) return ['Spento', 'no', 'Il modello è spento nel catalogo: Studio non lo mostra.'];
    if (!m.visible) return ['Nascosto', 'no', 'Il modello è nascosto: Studio non lo mostra.'];
    const live = G.live && G.live[m.id];
    if (live && live.ready) return ['Pronto in Studio', 'done', ''];
    let why = 'In pausa: il prezzo non copre il costo con il margine minimo, oppure il tetto di spesa del mese è finito.';
    if (!rs.length) why = 'Nessuna rotta verso un fornitore: gen non può farlo partire.';
    else if (!rs.some((r) => r.active)) why = 'Tutte le rotte sono spente.';
    else if (!rs.some((r) => r.active && r.gdpr_ok)) why = 'In pausa: nessuna rotta ha l’ok GDPR (DPA del fornitore). gen non usa una rotta senza ok, e non scala crediti.';
    else if (!rs.some((r) => r.active && r.gdpr_ok && r.enterprise_status === 'ready')) why = 'In pausa: il fornitore non segna il modello come «enterprise ready».';
    else if (rs.every((r) => +r.month_cap_usd > 0 && +r.month_usd >= +r.month_cap_usd)) why = 'In pausa: il tetto di spesa del mese è finito.';
    if (live === undefined && !G.live) return ['In pausa', 'new', why + (G.liveErr ? '' : ' (sto chiedendo a Studio…)')];
    return ['In pausa', 'new', why];
  }
  const PKNOWN = new Set(['per_second', 'out_s', 'billed_s', 'in_s', 'img', 'min_out']);
  function priceLines(p) {
    p = p || {}; const out = [];
    if (p.per_second) for (const [res, v] of Object.entries(p.per_second)) out.push(res + ' · ' + num(v) + ' crediti al secondo');
    if (p.out_s != null) out.push(num(p.out_s) + ' crediti per secondo di video');
    if (p.billed_s != null) out.push(num(p.billed_s) + ' crediti per secondo conteggiato');
    if (p.in_s != null) out.push(num(p.in_s) + ' crediti per secondo di partenza');
    if (p.img != null) out.push(num(p.img) + ' crediti per foto');
    if (p.min_out != null) out.push('minimo ' + num(p.min_out) + ' secondi');
    for (const [k, v] of Object.entries(p)) if (!PKNOWN.has(k)) out.push(k + ': ' + JSON.stringify(v));
    return out.length ? out : ['—'];
  }
  const CKNOWN = new Set(['per_second', 'out_s', 'in_s', 'tok_k', 'tok_s', 'img_tok', 'min_out']);
  function costLines(c) {
    c = c || {}; const out = [];
    if (c.per_second) for (const [res, v] of Object.entries(c.per_second)) out.push(res + ' · ' + usd(v) + ' al secondo');
    if (c.out_s != null) out.push(usd(c.out_s) + ' per secondo di video');
    if (c.in_s != null) out.push(usd(c.in_s) + ' per secondo di partenza');
    if (c.tok_k != null) out.push(usd(c.tok_k) + ' ogni 1.000 token');
    if (c.tok_s != null) out.push(num(c.tok_s) + ' token per secondo conteggiato');
    if (c.img_tok != null) out.push(num(c.img_tok) + ' token per foto');
    if (c.min_out != null) out.push('minimo ' + num(c.min_out) + ' secondi');
    for (const [k, v] of Object.entries(c)) if (!CKNOWN.has(k)) out.push(k + ': ' + JSON.stringify(v));
    return out.length ? out : ['—'];
  }
  // coppie prezzo / costo che si confrontano una a una (stessa unità); il resto lo controlla gen a ogni preventivo
  function ratioRows(price, cost) {
    price = price || {}; cost = cost || {}; const out = [];
    if (price.per_second && cost.per_second) for (const [res, v] of Object.entries(price.per_second)) { const c = +cost.per_second[res]; if (c > 0) out.push([res, +v, c]); }
    if (price.out_s != null && +cost.out_s > 0) out.push(['video generato', +price.out_s, +cost.out_s]);
    return out;
  }
  const passes = (cr, c) => cr >= Math.ceil(c * MIN_CR_PER_USD - 1e-9);
  function marginLines(m, rs) {
    const r = rs.slice().sort((a, b) => a.priority - b.priority)[0];
    if (!r) return ['—'];
    const rows = ratioRows(m.price, r.cost);
    const out = rows.map(([lab, cr, c]) => el('span', { class: 'gd-mg ' + (passes(cr, c) ? 'ok' : 'bad') }, el('i'), lab + ' · ' + (cr / c).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' crediti per 1 $' + (passes(cr, c) ? '' : ' · sotto la soglia')));
    const c = r.cost || {};
    if (c.in_s != null || c.tok_k != null || c.img_tok != null) out.push(el('small', { class: 'muted' }, 'Più video di partenza e token: li somma gen a ogni preventivo.'));
    return out.length ? out : ['—'];
  }
  const fact = (label, val) => el('div', { class: 'gd-fact' }, el('span', null, label), lines(val));

  function paneKind(k) {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const [kind, word] = KIND[k];
    const ms = (D.models || []).filter((m) => m.kind === kind);
    const live = G.live ? ms.filter((m) => G.live[m.id] && G.live[m.id].ready).length : null;
    const st = ms.map((m) => statsOf(m.id)).filter(Boolean);
    const tot = st.reduce((a, s) => a + s.n, 0), ok = st.reduce((a, s) => a + s.done, 0);
    const access = (D.config || {}).gen_access || 'team';
    const out = [el('div', { class: 'kpis' },
      el('div', { class: 'kpi' }, el('span', null, 'Modelli attivi'), el('b', null, num(ms.filter((m) => m.active && m.visible).length)), el('small', null, 'su ' + num(ms.length) + ' nel catalogo')),
      el('div', { class: 'kpi' + (live === 0 && ms.length ? ' hot' : '') }, el('span', null, 'Pronti in Studio'), el('b', null, live == null ? '…' : num(live)), el('small', null, G.liveErr ? 'Studio non risponde' : 'come li vede un utente adesso')),
      el('div', { class: 'kpi' }, el('span', null, 'Chi può generare'), el('b', { class: 'gd-kw' }, ACCESS[access] || access), el('small', null, 'impostazione gen_access')),
      el('div', { class: 'kpi' }, el('span', null, 'Generazioni · ' + G.days + ' giorni'), el('b', null, num(tot)), el('small', null, tot ? pct(ok, tot) + ' riuscite' : 'nessuna ancora')))];
    if (!ms.length) {
      out.push(card('Nessun modello di ' + word,
        el('p', null, 'Nel catalogo di Studio (gen_models) non c’è ancora un modello di ' + word + '. Quando ne aggiungi uno con tipo «' + kind + '» compare qui con gli stessi controlli dei video: parametri, prezzo, costo del fornitore, rotta, storico e prove.'),
        el('p', { class: 'muted' }, 'Le immagini e le voci dell’app per computer passano da un’altra funzione (ai): lo stato delle chiavi è in API e fornitori.'),
        el('div', { class: 'row' }, el('button', { class: 'btn sm', type: 'button', onclick: () => go('apis') }, 'Apri API e fornitori'))));
      return out;
    }
    out.push(el('div', { class: 'gd-models' }, ...ms.map(modelCard)));
    return out;
  }
  function modelCard(m) {
    const rs = routesOf(m.id), st = statsOf(m.id), [lab, cls, why] = modelState(m, rs), open = !!G.open[m.id];
    const hd = el('button', { class: 'gd-mhead', type: 'button', 'aria-expanded': String(open), onclick: () => { G.open[m.id] = !open; paint(); } },
      el('span', { class: 'gd-mname' }, el('b', null, m.name), el('small', null, m.id)),
      el('span', { class: 'gd-mchips' }, ...(m.modes || []).map((mo) => el('span', { class: 'gd-chip' }, MODE[mo] || mo)),
        m.tier ? el('span', { class: 'gd-chip' }, TIER[m.tier] || m.tier) : null, el('span', { class: 'gd-chip' }, 'Da ' + (PLAN[m.min_plan] || m.min_plan))),
      pill(lab, cls), el('span', { class: 'gd-chev', 'aria-hidden': 'true' }));
    const facts = el('div', { class: 'gd-facts' },
      fact('Crediti NoonFrame', priceLines(m.price)),
      fact('Costo del fornitore', rs.length ? [].concat(...rs.map((r) => costLines(r.cost))) : 'Nessuna rotta'),
      fact('Margine · regola del 40%', marginLines(m, rs)),
      fact('Generazioni · ' + G.days + ' giorni', st ? [num(st.n) + ' · ' + pct(st.done, st.n) + ' riuscite', 'tempo medio ' + dur(st.avg_s), num(st.credits) + ' crediti · ' + usd(st.usd)] : 'Nessuna ancora'));
    return el('section', { class: 'card gd-model' + (open ? ' open' : '') }, hd, facts, why ? el('p', { class: 'gd-why' }, why) : null,
      open ? el('div', { class: 'gd-mdet' }, routeBlock(rs), paramsBlock(m), historyBlock(m), modelActions(m)) : null);
  }
  function routeBlock(rs) {
    return el('div', { class: 'gd-sub' }, el('h3', null, 'Rotte verso il fornitore'), table(
      [['Rotta'], ['Fornitore'], ['Modi'], ['Attiva'], ['GDPR'], ['Enterprise'], ['Spesa del mese', 'num'], ['Costo controllato']],
      rs.map((r) => el('tr', null, td(r.id), td(r.provider), td((r.modes || []).map((x) => MODE[x] || x).join(', ')), td(pill(r.active ? 'Sì' : 'No', r.active ? 'done' : 'no')),
        td(r.gdpr_ok ? pill('Ok' + (r.dpa_date ? ' · DPA ' + dayShort(r.dpa_date) : ''), 'done') : pill('Manca l’ok', 'bad')),
        td(pill(r.enterprise_status || '—', r.enterprise_status === 'ready' ? 'done' : 'new')),
        td(usd(r.month_usd) + ' su ' + usd(r.month_cap_usd), 'num'), td(r.cost_checked ? dayShort(r.cost_checked) : '—'))),
      { empty: 'Nessuna rotta' }));
  }
  function paramsBlock(m) {
    const P = m.params || {}, rows = [];
    for (const mode of m.modes || []) {
      const spec = P[mode] || {};
      for (const [k, v] of Object.entries(spec)) {
        let val;
        if (k === 'fal') val = 'formato «' + v + '» per il fornitore';
        else if (k === 'label') val = v ? 'sì, marchio «Generato con AI» sul video' : 'no';
        else if (k === 'prompt') val = (v.min > 0 ? 'obbligatorio' : 'facoltativo') + ', fino a ' + num(v.max) + ' caratteri';
        else if (k === 'input') val = Object.entries(v).map(([n, lim]) => (INPUT[n] || n) + ': ' + inputText(lim)).join(' · ');
        else if (v && Array.isArray(v.values)) val = v.values.map((x) => fmtVal(k, x) + (x === v.default ? ' (predefinito)' : '')).join(' · ');
        else if (v && 'default' in v) val = 'predefinito ' + fmtVal(k, v.default);
        else val = JSON.stringify(v);
        rows.push(el('tr', null, td(MODE[mode] || mode), td({ fal: 'Fornitore', label: 'Marchio AI', prompt: 'Testo', input: 'File' }[k] || PARAM[k] || k), td(val)));
      }
    }
    if (P.prompt_max) rows.push(el('tr', null, td('Tutti'), td('Testo'), td('fino a ' + num(P.prompt_max) + ' caratteri')));
    return el('div', { class: 'gd-sub' }, el('h3', null, 'Parametri'), table([['Modo'], ['Parametro'], ['Valori']], rows, { empty: 'Nessun parametro' }));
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
    if (l.max_s_by && l.max_s_by.values) p.push('massimo ' + Object.entries(l.max_s_by.values).map(([a, b]) => b + ' s con ' + (PARAM[l.max_s_by.param] || l.max_s_by.param).toLowerCase() + ' «' + a + '»').join(', '));
    return p.join(', ') || JSON.stringify(l);
  }
  function jobRow(j, withModel) {
    const [l, c] = ST[j.status] || [j.status, 'no'];
    return el('tr', null, td(when(j.created_at)), withModel ? td(j.model_id) : null, td(MODE[j.mode] || j.mode), td(pill(l, c)),
      td(num(j.credits) + (j.refunded ? ' · restituiti' : j.charged ? '' : ' · non presi'), 'num'), td(j.usd != null ? usd(j.usd) : '—', 'num'), td(dur(j.secs), 'num'),
      td(j.error || ''), td(j.by_team ? 'Team' : 'Utente'));
  }
  function historyBlock(m) {
    const rows = (G.d.recent || []).filter((j) => j.model_id === m.id).slice(0, 8).map((j) => jobRow(j, false));
    return el('div', { class: 'gd-sub' }, el('h3', null, 'Ultime generazioni'),
      table([['Quando'], ['Modo'], ['Stato'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore'], ['Chi']], rows, { empty: 'Nessuna generazione negli ultimi ' + G.days + ' giorni' }));
  }
  function modelActions(m) {
    return el('div', { class: 'row gd-acts' },
      (m.modes || []).includes('t2v') ? el('button', { class: 'btn sm primary', type: 'button', onclick: () => { G.test.model = m.id; G.test.quote = null; G.test.params = {}; pick('monitor'); } }, 'Prova dal vivo') : el('small', { class: 'muted' }, 'Le prove con i file (Muovi, Sostituisci, Modifica) si fanno da Studio.'),
      el('a', { class: 'btn sm', href: STUDIO + '#video', target: '_blank', rel: 'noopener noreferrer' }, 'Apri in Studio ↗'));
  }

  // ------------------------------------------------------------------ Clipping: la pipeline delle clip dal web che c'è già
  const WST = { queued: ['In coda', 'queued'], running: ['In corso', 'queued'], done: ['Riuscito', 'done'], failed: ['Non riuscito', 'bad'], cancelled: ['Annullato', 'no'] };
  const PLAT = { twitch: 'Twitch', kick: 'Kick', youtube: 'YouTube', drive: 'Google Drive', file: 'File', vimeo: 'Vimeo' };
  function paneClip() {
    const W = G.wc; if (!W) return loading();
    const rate = W.jobs ? pct(W.done, W.done + W.failed) : '—';
    const cost = (+W.ai_usd || 0) + (+W.server_usd || 0);
    const capPct = W.cap_usd ? Math.min(100, Math.round(((+W.month_usd || 0) / +W.cap_usd) * 100)) : 0;
    return [
      W.paused ? el('div', { class: 'err' }, 'Le clip dal web sono in pausa (interruttore webclip_paused).') : null,
      el('div', { class: 'kpis' },
        el('div', { class: 'kpi' }, el('span', null, 'Lavori'), el('b', null, num(W.jobs)), el('small', null, num(W.users) + ' persone · ' + W.days + ' giorni')),
        el('div', { class: 'kpi' + (W.done + W.failed && W.failed / (W.done + W.failed) > 0.2 ? ' hot' : '') }, el('span', null, 'Riusciti'), el('b', null, rate), el('small', null, num(W.done) + ' riusciti · ' + num(W.failed) + ' no')),
        el('div', { class: 'kpi' }, el('span', null, 'In corso'), el('b', null, num(W.running)), el('small', null, 'tempo medio ' + (W.avg_min != null ? String(W.avg_min).replace('.', ',') + ' min' : '—'))),
        el('div', { class: 'kpi' }, el('span', null, 'Ore di video'), el('b', null, String(W.video_hours || 0).replace('.', ',')), el('small', null, num(W.credits) + ' crediti · ' + num(W.per_hour) + ' all’ora')),
        el('div', { class: 'kpi' }, el('span', null, 'Costo'), el('b', null, usd(cost)), el('small', null, 'AI ' + usd(W.ai_usd) + ' · server ' + usd(W.server_usd))),
        el('div', { class: 'kpi' + (capPct >= 90 ? ' hot' : '') }, el('span', null, 'Spesa del mese'), el('b', null, usd(W.month_usd)), el('small', null, 'tetto ' + usd(W.cap_usd) + ' · ' + capPct + '%'))),
      card('Lavori al giorno', dayBars(W.series || [])),
      card('Ultimi lavori', table([['Quando'], ['Piattaforma'], ['Stato'], ['Video', 'num'], ['Clip', 'num'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore']],
        (W.list || []).map((j) => { const [l, c] = WST[j.status] || [j.status, 'no']; return el('tr', null, td(when(j.created_at)), td(PLAT[j.platform] || j.platform), td(pill(l, c)), td(dur(j.duration), 'num'),
          td(num(j.clips), 'num'), td(num(j.credits) + (j.refunded ? ' · restituiti' : ''), 'num'), td(usd((+j.usd || 0) + (+j.srv || 0)), 'num'), td(dur(j.s), 'num'), td(j.error || '')); }),
        { empty: 'Nessun lavoro nel periodo' }),
        el('p', { class: 'muted gd-note' }, 'Qui non compaiono chi ha fatto il lavoro né il link o il titolo del video: per seguire la pipeline non servono.')),
    ];
  }
  // barre per giorno: riusciti pieni, gli altri tenui; i numeri esatti nella tabella "Vedi i numeri"
  function dayBars(series) {
    if (!series.length) return el('p', { class: 'muted' }, 'Nessun lavoro nel periodo.');
    const max = Math.max(1, ...series.map((x) => x.n)), W = 640, H = 120, bw = W / series.length;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H + 18}`, class: 'gd-bars', role: 'img', 'aria-label': 'Lavori al giorno: riusciti e non riusciti' });
    series.forEach((x, i) => {
      const h = Math.max(2, (x.n / max) * H), ho = (x.ok / max) * H, bx = i * bw + bw * 0.18, w = Math.max(2, bw * 0.64);
      const all = svgEl('rect', { x: bx, y: H - h, width: w, height: h, rx: 2, class: 'gd-bar-all' }); const t = svgEl('title', {}); t.textContent = x.d + ': ' + x.n + ' lavori, ' + x.ok + ' riusciti'; all.append(t);
      svg.append(all, svgEl('rect', { x: bx, y: H - ho, width: w, height: ho, rx: 2, class: 'gd-bar-ok' }));
    });
    const lab = (i, anchor) => { const tx = svgEl('text', { x: i * bw + bw / 2, y: H + 14, 'text-anchor': anchor, class: 'gd-bar-l' }); tx.textContent = dayShort(series[i].d); return tx; };
    svg.append(lab(0, 'start'), lab(series.length - 1, 'end'));
    const det = el('details', { class: 'gd-nums' }, el('summary', null, 'Vedi i numeri'), table([['Giorno'], ['Lavori', 'num'], ['Riusciti', 'num'], ['Costo', 'num']], series.slice().reverse().map((x) => el('tr', null, td(dayShort(x.d)), td(num(x.n), 'num'), td(num(x.ok), 'num'), td(usd(x.usd), 'num')))));
    return el('div', null, el('div', { class: 'gd-legend' }, el('span', null, el('i', { class: 'ok' }), 'Riusciti'), el('span', null, el('i'), 'Tutti i lavori')), svg, det);
  }

  // ------------------------------------------------------------------ Catalogo e prezzi: i valori come sono, senza ricalcoli
  function paneCatalog() {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const cfg = D.config || {}, welcome = cfg.welcome_credits != null ? +cfg.welcome_credits : null;
    const mrows = (D.models || []).map((m) => {
      const rs = routesOf(m.id).sort((a, b) => a.priority - b.priority), r = rs[0];
      return el('tr', null, td(el('div', { class: 'gd-cell' }, el('b', null, m.name), el('small', null, (m.modes || []).map((x) => MODE[x] || x).join(', ') + (m.active ? '' : ' · spento')))),
        td(r ? r.provider : '—'), td(r ? lines(costLines(r.cost)) : '—'), td(lines(priceLines(m.price))), td(lines(marginLines(m, rs))),
        td(r ? (r.gdpr_ok ? pill('Ok', 'done') : pill('Manca l’ok', 'bad')) : '—'), td(r && r.cost_checked ? dayShort(r.cost_checked) : '—'));
    });
    const lrows = (D.models || []).map((m) => { const l = m.list_price || {}; const rest = Object.entries(l).filter(([k]) => !['source', 'checked', 'currency'].includes(k));
      return el('tr', null, td(m.name), td(l.source || '—'), td(lines(rest.map(([k, v]) => k + ': ' + (typeof v === 'object' ? Object.entries(v).map(([a, b]) => a + ' ' + b).join(' · ') : v) + (l.currency && typeof v === 'number' && /usd|per_|price/.test(k) ? ' ' + l.currency : '')))), td(l.checked ? dayShort(l.checked) : '—')); });
    return [
      el('p', { class: 'gd-lead' }, 'Valori come sono salvati nel database. Da qui non si cambia nessun prezzo: per cambiarne uno serve il tuo ok in chat.'),
      card('Modelli di Studio', table([['Modello'], ['Fornitore'], ['Costo del fornitore'], ['Crediti NoonFrame'], ['Margine · regola del 40%'], ['GDPR'], ['Controllato']], mrows, { empty: 'Nessun modello' }),
        el('p', { class: 'muted gd-note' }, 'Margine: crediti del prezzo per ogni dollaro di costo, confrontati con la soglia di gen (' + MIN_CR_PER_USD + ' crediti per 1 $, cioè il 40% nel caso peggiore: abbonato Ultimate che usa tutti i crediti). Le rotte sotto la soglia gen non le usa.')),
      card('Listino pubblico del fornitore', table([['Modello'], ['Fonte'], ['Prezzi'], ['Controllato']], lrows)),
      el('div', { class: 'gd-two' },
        card('Piani', table([['Piano'], ['Al mese', 'num'], ['All’anno', 'num'], ['Crediti al mese', 'num']],
          (D.plans || []).map((p) => el('tr', null, td(p.name + (p.active ? '' : ' · spento')), td(eur(p.price_eur), 'num'), td(p.price_year_eur != null ? eur(p.price_year_eur) : '—', 'num'), td(num(p.monthly), 'num'))))),
        card('Ricariche', table([['Ricarica'], ['Prezzo', 'num'], ['Crediti', 'num']],
          (D.packs || []).map((p) => el('tr', null, td(p.name + (p.active ? '' : ' · spenta')), td(eur(p.price_eur), 'num'), td(num(p.credits), 'num')))))),
      card('Offerte attive per tutti', table([['Offerta'], ['Per chi'], ['Prezzo', 'num'], ['Fino al']],
        (D.offers || []).map((o) => el('tr', null, td(el('div', { class: 'gd-cell' }, el('b', null, o.title || o.id), o.badge ? el('small', null, o.badge) : null)), td(AUD[o.audience] || o.audience), td(o.price_eur != null ? eur(o.price_eur) : '—', 'num'), td(o.ends_at ? dayShort(o.ends_at) : '—'))),
        { empty: 'Nessuna offerta attiva' }), el('p', { class: 'muted gd-note' }, 'Le offerte personali (per singoli utenti) restano in Crediti e offerte.')),
      card('Regole di Studio V3',
        el('div', { class: 'gd-rules' },
          el('div', { class: 'gd-rule' }, el('span', null, 'Crediti di benvenuto'), el('b', null, welcome == null ? '—' : num(welcome)),
            welcome != null && welcome !== V3_WELCOME ? pill('Il documento V3 dice ' + V3_WELCOME + ': si cambia solo con il tuo ok', 'new') : pill('Come nel documento V3', 'done')),
          el('div', { class: 'gd-rule' }, el('span', null, 'Chi può generare'), el('b', null, ACCESS[cfg.gen_access] || cfg.gen_access || '—'), el('small', { class: 'muted' }, 'gen_access')),
          el('div', { class: 'gd-rule' }, el('span', null, 'Margine minimo'), el('b', null, '40%'), el('small', { class: 'muted' }, MIN_CR_PER_USD + ' crediti per 1 $ di costo')))),
      card('Non trovati',
        el('p', null, 'Il documento cita «piani Studio V3» e «pacchetti agenzie» già approvati, ma nel database e nel progetto non ci sono. Non li ho inventati: quando mi dici dove sono, compaiono qui.')),
    ];
  }

  // ------------------------------------------------------------------ Monitoraggio e test
  function paneMonitor() {
    if (G.off) return offBox();
    const D = G.d; if (!D) return loading();
    const st = D.stats || [], tot = (k) => st.reduce((a, s) => a + (+s[k] || 0), 0);
    const n = tot('n'), done = tot('done');
    const h = D.health;
    const avg = (() => { const w = st.filter((s) => s.avg_s != null); const k = w.reduce((a, s) => a + s.done, 0); return k ? w.reduce((a, s) => a + s.avg_s * s.done, 0) / k : null; })();
    const name = (id) => { const m = (D.models || []).find((x) => x.id === id); return m ? m.name : id; };
    return [
      el('div', { class: 'gd-health ' + (!h ? 'wait' : h.ok ? 'ok' : 'bad') }, el('span', { class: 'sdot' }),
        el('div', { class: 'grow' }, el('b', null, !h ? 'Il controllo delle generazioni parte con la migrazione' : h.ok ? 'Generazioni: tutto ok' : 'Generazioni non riuscite'),
          el('small', null, h ? (h.detail || '') + (h.checked_at ? ' · controllato ' + when(h.checked_at) : '') : 'Poi compare anche in Stato, nel campanello e nel conteggio dei servizi con problemi.')),
        el('button', { class: 'btn sm', type: 'button', onclick: () => go('status') }, 'Apri Stato')),
      el('div', { class: 'kpis' },
        el('div', { class: 'kpi' }, el('span', null, 'Generazioni'), el('b', null, num(n)), el('small', null, G.days + ' giorni')),
        el('div', { class: 'kpi' }, el('span', null, 'Riuscite'), el('b', null, pct(done, n)), el('small', null, num(done) + ' riuscite · ' + num(tot('failed')) + ' no')),
        el('div', { class: 'kpi' }, el('span', null, 'Crediti presi'), el('b', null, num(tot('credits'))), el('small', null, num(tot('refunded')) + ' restituiti')),
        el('div', { class: 'kpi' }, el('span', null, 'Costo del fornitore'), el('b', null, usd(tot('usd'))), el('small', null, 'stima dal listino al momento dell’invio')),
        el('div', { class: 'kpi' }, el('span', null, 'Tempo medio'), el('b', null, dur(avg)), el('small', null, 'dalla richiesta al video'))),
      card('Confronto tra modelli', table([['Modello'], ['Generazioni', 'num'], ['Riuscite', 'num'], ['Tempo medio', 'num'], ['9 su 10 entro', 'num'], ['Crediti', 'num'], ['Costo', 'num'], ['Crediti per 1 $', 'num']],
        st.map((s) => el('tr', null, td(name(s.model_id)), td(num(s.n), 'num'), td(pct(s.done, s.n), 'num'), td(dur(s.avg_s), 'num'), td(dur(s.p90_s), 'num'), td(num(s.credits), 'num'), td(usd(s.usd), 'num'),
          td(+s.usd > 0 ? (s.credits / s.usd).toLocaleString('it-IT', { maximumFractionDigits: 0 }) : '—', 'num'))), { empty: 'Nessuna generazione negli ultimi ' + G.days + ' giorni' })),
      el('div', { class: 'gd-two' },
        testCard(),
        card('Errori', table([['Errore'], ['Volte', 'num'], ['Ultima']], (D.errors || []).map((e) => el('tr', null, td(e.error), td(num(e.n), 'num'), td(when(e.last)))), { empty: 'Nessun errore nel periodo' }))),
      card('Ultime generazioni', table([['Quando'], ['Modello'], ['Modo'], ['Stato'], ['Crediti', 'num'], ['Costo', 'num'], ['Tempo', 'num'], ['Errore'], ['Chi']],
        (D.recent || []).map((j) => jobRow(j, true)), { empty: 'Nessuna generazione negli ultimi ' + G.days + ' giorni' }),
        el('p', { class: 'muted gd-note' }, 'Senza nomi, email e testi: per ogni generazione solo modello, stato, crediti, costo e tempo. «Team» = un account del pannello.')),
    ];
  }
  // prova dal vivo: un video vero con il tuo account, attraverso gen come un utente (stessi controlli, stesso addebito)
  function testCard() {
    const T = G.test, D = G.d;
    const ms = (D.models || []).filter((m) => m.active && (m.modes || []).includes('t2v'));
    if (!ms.length) return card('Prova dal vivo', el('p', { class: 'muted' }, 'Nessun modello testo → video attivo.'));
    if (!ms.some((m) => m.id === T.model)) { T.model = ms[0].id; T.params = {}; T.quote = null; }
    const m = ms.find((x) => x.id === T.model), spec = (m.params && m.params.t2v) || {};
    const max = Number((m.params && m.params.prompt_max) || (spec.prompt && spec.prompt.max) || 2000);
    const sel = el('select', { class: 'search', 'aria-label': 'Modello', onchange: (e) => { T.model = e.target.value; T.params = {}; T.quote = null; T.qerr = ''; paint(); } },
      ...ms.map((x) => el('option', { value: x.id, selected: x.id === T.model }, x.name)));
    const opts = Object.entries(spec).filter(([, v]) => v && Array.isArray(v.values)).map(([k, v]) => {
      if (T.params[k] === undefined) T.params[k] = v.default;
      return el('label', { class: 'gd-f' }, el('span', null, PARAM[k] || k), el('select', { class: 'search', onchange: (e) => { const raw = e.target.value; T.params[k] = v.values.find((x) => String(x) === raw); T.quote = null; paint(); } },
        ...v.values.map((x) => el('option', { value: String(x), selected: x === T.params[k] }, fmtVal(k, x)))));
    });
    const ta = el('textarea', { class: 'note gd-prompt', maxlength: String(max), placeholder: 'Descrivi il video da generare', 'aria-label': 'Testo per il video', oninput: (e) => { T.prompt = e.target.value; goBtn.disabled = !canGo(); } });
    ta.value = T.prompt;
    const q = T.quote;
    const canGo = () => !!(q && q.ready && q.enough && q.consent && !T.busy && T.prompt.trim().length >= 3 && !(T.job && !['done', 'failed', 'cancelled'].includes(T.job.status)));
    const goBtn = el('button', { class: 'btn primary', type: 'button', disabled: !canGo(), onclick: () => start(goBtn) }, q ? 'Genera · ' + num(q.credits) + ' crediti' : 'Genera');
    const why = !q ? null : !q.ready ? 'In pausa: oggi nessuna rotta può partire (per esempio manca l’ok GDPR). Non parte niente e non si spendono crediti.'
      : !q.consent ? 'Prima accetta una volta l’avviso sui contenuti AI in Studio, con questo account; poi torna qui.'
      : !q.enough ? 'Crediti non sufficienti: ne hai ' + num(q.balance) + ', ne servono ' + num(q.credits) + '.' : null;
    const job = T.job, [jl, jc] = job ? (ST[job.status] || [job.status, 'no']) : ['', ''];
    return card('Prova dal vivo',
      el('p', { class: 'muted gd-note' }, 'Un video vero con il tuo account, attraverso gen come un utente: stessi controlli, crediti scalati dal tuo saldo, costo vero del fornitore.'),
      el('div', { class: 'gd-form' }, el('label', { class: 'gd-f' }, el('span', null, 'Modello'), sel), ...opts),
      ta,
      el('div', { class: 'row gd-acts' },
        el('button', { class: 'btn', type: 'button', disabled: T.busy, onclick: quote }, 'Calcola il prezzo'), goBtn,
        q ? el('small', { class: 'muted' }, 'Prezzo da gen: ' + num(q.credits) + ' crediti · saldo ' + num(q.balance)) : null),
      T.qerr ? el('div', { class: 'err gd-err' }, T.qerr) : null,
      why ? el('p', { class: 'gd-why' }, why, !q.consent && q.ready ? el('a', { class: 'gd-link', href: STUDIO, target: '_blank', rel: 'noopener noreferrer' }, ' Apri Studio ↗') : null) : null,
      job ? el('div', { class: 'gd-job' }, pill(jl, jc), el('span', null, num(job.credits) + ' crediti' + (job.refunded ? ' · restituiti' : '')), job.error ? el('small', { class: 'muted' }, job.error) : null, T.msg ? el('small', { class: 'muted' }, T.msg) : null) : null,
      T.err ? el('div', { class: 'err gd-err' }, T.err) : null,
      T.url ? el('video', { class: 'gd-video', src: T.url, controls: true, playsinline: true, preload: 'metadata' }) : null);
  }
  async function quote() {
    const T = G.test; T.qerr = ''; T.quote = null; T.busy = true; paint();
    try { T.quote = await gen('quote', { model: T.model, mode: 't2v', params: T.params }); } catch (e) { T.qerr = e.message; }
    T.busy = false; paint();
  }
  let pollT = 0;
  async function start(btn) {
    const T = G.test, q = T.quote;
    if (!q || T.busy) return;
    if (!(await askOk('Parte una generazione vera: ' + num(q.credits) + ' crediti dal tuo saldo e un costo reale dal fornitore.', { title: 'Generare il video?', ok: 'Genera' }))) return;
    T.busy = true; T.err = ''; T.msg = ''; T.url = ''; if (btn) btn.disabled = true;
    // la stessa chiave per tutti i tentativi di questo clic: doppio clic o rete che riprova = un solo lavoro e un solo addebito
    T.key = T.key || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2, 10));
    try {
      const r = await gen('start', { key: T.key, model: T.model, mode: 't2v', params: T.params, prompt: T.prompt, credits: q.credits, surface: 'web' });
      T.job = r.job; if (r.again) T.msg = 'Era già partita: nessun secondo addebito.';
      poll();
    } catch (e) {
      T.err = e.message; T.key = '';
      if (e.code === 'price_changed') T.quote = null;
    }
    T.busy = false; paint();
  }
  function poll() {
    clearTimeout(pollT);
    const T = G.test; if (!T.job || ['done', 'failed', 'cancelled'].includes(T.job.status)) return;
    pollT = setTimeout(async () => {
      try {
        const r = await gen('status', { job: T.job.id });
        T.job = r.job;
        if (r.asset && r.asset.url) T.url = r.asset.url;
        if (['done', 'failed', 'cancelled'].includes(T.job.status)) { T.key = ''; T.quote = null; if (G.d) loadGod(true).then(paint, () => {}); }
      } catch (e) { T.err = e.message; }
      paint(); poll();
    }, 4000);
  }

  // ------------------------------------------------------------------ Pannelli speciali (contest, Discord, ricerca creator, annunci)
  function panePanels() {
    if (G.pOff) return offBox();
    const P = G.p; if (!P) return loading();
    const list = P.panels || [];
    return [
      !P.contest_public ? el('div', { class: 'gd-legal' }, el('b', null, 'Contest con premio in crediti'),
        el('span', null, 'Resta visibile solo al team finché non decidi sul regolamento (DPR 430/2001). Anche acceso, gli utenti non lo vedono e Studio non lo annuncia.')) : null,
      el('div', { class: 'row gd-ptop' }, el('p', { class: 'gd-lead grow' }, 'Le schede «Novità» della Home di Studio. Studio le legge a ogni apertura: una modifica qui si vede senza ripubblicare il sito.'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => panelModal(null) }, 'Nuovo annuncio')),
      el('div', { class: 'gd-panels' }, ...list.map((p) => panelCard(p, P.contest_public))),
      card('Come lo vede Studio adesso', seenBox(), el('p', { class: 'muted gd-note' }, 'Con il tuo account del team: vedi anche i pannelli «solo team». Gli utenti vedono solo quelli accesi per tutti.')),
    ];
  }
  function seenBox() {
    if (G.seenErr === 'off') return el('p', { class: 'muted' }, 'La lettura per Studio arriva con la migrazione.');
    if (G.seenErr) return el('p', { class: 'muted' }, G.seenErr);
    if (!G.seen) return loading('Chiedo a Studio…');
    if (!G.seen.length) return el('p', { class: 'muted' }, 'Nessun pannello acceso: la Home di Studio non mostra novità.');
    return el('div', { class: 'gd-seen' }, ...G.seen.map((s) => el('div', { class: 'gd-seen-i' }, el('b', null, (s.text && s.text.title) || s.id), s.test ? pill('Solo team', 'new') : pill('Per tutti', 'done'))));
  }
  function panelState(p, pub) {
    if (!p.enabled) return ['Spento', 'no'];
    const now = Date.now();
    if (p.starts_at && Date.parse(p.starts_at) > now) return ['Parte ' + dayShort(p.starts_at), 'queued'];
    if (p.ends_at && Date.parse(p.ends_at) <= now) return ['Finito', 'no'];
    if (p.test_only || (p.kind === 'contest' && !pub)) return ['Solo team', 'new'];
    return ['Per tutti', 'done'];
  }
  function preview(p, lang) {
    const t = (p.i18n && (p.i18n[lang] || p.i18n.it)) || {};
    return el('div', { class: 'gd-pv k-' + p.kind },
      t.chip ? el('span', { class: 'gd-pv-chip' }, t.chip) : null,
      t.date ? el('span', { class: 'gd-pv-date' }, (t.until ? t.until + ' ' : '') + t.date) : null,
      el('div', { class: 'gd-pv-big' }, t.l1 ? el('span', null, t.l1) : null, el('b', null, t.big || (p.kind === 'discord' ? 'Discord' : '')), t.l2 ? el('b', null, t.l2) : null, t.l3 ? el('span', null, t.l3) : null),
      t.cta ? el('span', { class: 'gd-pv-cta' }, t.cta) : null,
      el('div', { class: 'gd-pv-t' }, t.title || '—'));
  }
  async function savePanel(p, patch, okMsg) {
    try {
      await sql('god_panel_save', Object.assign({ id: p.id, kind: p.kind }, patch));
      toast(okMsg || 'Salvato'); await loadPanels(true);
    } catch (e) { toast(explain(e)); }
    paint();
  }
  function panelCard(p, pub) {
    const [lab, cls] = panelState(p, pub);
    const lockedTeam = p.kind === 'contest' && !pub;
    const on = el('button', { class: 'tgl gd-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!p.enabled), onclick: async () => {
      if (!p.enabled && !(await askOk(p.test_only || lockedTeam ? 'Lo vedrà solo il team, in Studio, alla prossima apertura.' : 'Lo vedranno tutti gli utenti di Studio alla prossima apertura.', { title: 'Accendere «' + ((p.i18n && p.i18n.it && p.i18n.it.title) || p.id) + '»?', ok: 'Accendi' }))) return;
      savePanel(p, { enabled: !p.enabled }, p.enabled ? 'Spento' : 'Acceso');
    } }, el('span', null, 'Acceso', el('small', null, p.enabled ? 'Studio lo mostra' : 'Studio non lo mostra')), el('i'));
    const team = el('button', { class: 'tgl gd-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!p.test_only || lockedTeam), disabled: lockedTeam, onclick: async () => {
      if (p.test_only && !(await askOk('Con «Solo team» spento lo vedono tutti gli utenti di Studio (se è acceso).', { title: 'Mostrarlo a tutti?', ok: 'Mostra a tutti' }))) return;
      savePanel(p, { test_only: !p.test_only });
    } }, el('span', null, 'Solo team', el('small', null, lockedTeam ? 'Bloccato finché non decidi sul regolamento' : 'Lo vede solo chi è nel team')), el('i'));
    return el('section', { class: 'card gd-panel' },
      el('div', { class: 'row gd-phead' }, el('div', { class: 'grow' }, el('b', null, (p.i18n && p.i18n.it && p.i18n.it.title) || p.id), el('small', null, PANEL_KIND[p.kind] || p.kind)), pill(lab, cls)),
      preview(p, 'it'),
      el('div', { class: 'gd-tgls' }, on, team),
      el('div', { class: 'row gd-acts' }, el('button', { class: 'btn sm', type: 'button', onclick: () => panelModal(p) }, 'Modifica'),
        p.updated_at ? el('small', { class: 'muted' }, 'Cambiato ' + when(p.updated_at)) : null));
  }
  // finestra di un pannello: testi nelle 6 lingue, link, date, ordine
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
    const pv = el('div', { class: 'gd-pvbox' });
    const paintPv = () => rc(pv, preview(P, lang));
    const paintFields = () => {
      rc(segL, ...LANGS.map(([k, l]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(lang === k), 'aria-pressed': String(lang === k), onclick: () => { lang = k; paintFields(); paintPv(); } },
        l, P.i18n[k] && P.i18n[k].title ? null : el('i', null, '·'))));
      const T = P.i18n[lang] = P.i18n[lang] || {};
      rc(fbox, ...FIELDS.filter(([k]) => keys.includes(k)).map(([k, l, mx]) => {
        const i = el('input', { class: 'search', maxlength: String(mx), value: T[k] || '', placeholder: lang !== 'it' && P.i18n.it && P.i18n.it[k] ? P.i18n.it[k] : '', 'aria-label': l + ' (' + lang + ')' });
        i.addEventListener('input', () => { T[k] = i.value; paintPv(); });
        return el('label', { class: 'gd-f' }, el('span', null, l), i);
      }));
    };
    paintFields(); paintPv();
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
        el('div', { class: 'row' }, el('h2', { class: 'grow' }, isNew ? 'Nuovo annuncio' : ((P.i18n.it && P.i18n.it.title) || P.id)), el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
        isNew ? el('label', { class: 'gd-f' }, el('span', null, 'Nome (lettere minuscole, numeri e trattini)'), idIn) : null,
        el('div', { class: 'gd-mgrid' },
          el('div', null, segL, fbox),
          el('div', null, el('span', { class: 'gd-flab' }, 'Anteprima'), pv,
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
    load: async (v, force) => { await fetchTab(force); },
    render: (main) => paint(main),
    onGo: (v) => { if (v !== 'god') clearTimeout(pollT); },
  });
})();
