// Sezione NoonFrame «Trend di Studio» (view `trend`, solo il proprietario; 21 dic 2026).
// Emanuele (20–21 dic): Trend di Studio si riempie da solo, senza cercare contenuti nuovi a mano. Si prendono i video fatti con l'AI più
// visti su TikTok, Instagram e YouTube (mai persone vere), Studio li rifà con la sua copertina e la scheda «Rifai» dà la frase per rifarli.
// Piano in Documents\VODcut\PIANO-TREND-STUDIO.md, contratto in supabase/functions/trend/LEGGIMI.md (repo VODcut). Schede:
//  - Proposte: le schede scritte da Claude (titolo in 6 lingue, frase, modello e parametri, volto); la copertina la genera Studio, poi online
//  - Online: la classifica di Studio › Trend (fissare un posto, togliere), le tolte degli ultimi 30 giorni (si rimettono) e le scartate
//  - Trovati: i post letti da Apify e da YouTube, «Guarda adesso», le ricerche fatte e la spesa su Apify
//  - Regole: quando e dove cercare, quanti video guardare, crediti delle copertine, quante schede online e per quanto
// Server: funzione `trend` (VODcut), sempre dopo admin_api.panel_gate. settings_save, search_now, generate, consent e publish vogliono il
// codice degli ultimi 15 minuti (mfa_recent: la finestra del codice la apre call(), poi la richiesta si ripete una volta).
// Testi dal server (didascalie dei post di TikTok e Instagram, titoli, frasi, note di Claude): sempre con el() (nodi di testo), mai innerHTML;
// link esterni solo https, copertine e anteprime solo dallo storage del nostro progetto Supabase (SB_URL, già nella CSP).
(function () {
  'use strict';
  SUB['Trend di Studio'] = 'I video AI più visti, da rifare con Studio.';
  const FN = 'trend';

  const LANGS = [['it', 'Italiano'], ['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const SRC = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };
  const TOOL = { video: 'Video', foto: 'Foto' };
  const CST = { proposta: ['Proposta', 'new'], in_generazione: ['In generazione', 'queued'], pronta: ['Pronta', 'done'], online: ['Online', 'done'], tolta: ['Tolta', 'no'], scartata: ['Scartata', 'no'] };
  const FST = { nuovo: ['Nuovo', 'new'], in_analisi: ['Claude guarda', 'queued'], scartato: ['Scartato', 'no'], proposto: ['Proposto', 'done'], errore: ['Errore', 'bad'] };
  const RST = { in_corso: ['In corso', 'queued'], importa: ['Importo', 'queued'], fatta: ['Fatta', 'done'], errore: ['Errore', 'bad'] };
  const WHY = { a_mano: 'Tolta a mano', calo: 'Nessuno la rifaceva', troppe: 'Troppe schede online' };
  const PARAM = {
    aspect_ratio: 'Formato', duration: 'Durata', resolution: 'Risoluzione', quality: 'Qualità', image_size: 'Misura', size: 'Misura', style: 'Stile',
    fps: 'Fotogrammi al secondo', num_images: 'Quante', generate_audio: 'Audio', enhance_prompt: 'Migliora la frase', prompt_optimizer: 'Migliora la frase',
    camera_fixed: 'Camera ferma', loop: 'In loop', output_format: 'Formato del file',
  };
  // limiti di Settings nel contratto (month_credits non ne ha uno: 0–1.000.000)
  const LIM = { every_days: [1, 14], days: [1, 30], per_tag: [5, 100], min_views: [0, 100000000], analyze_per_run: [1, 30], month_credits: [0, 1000000], month_cap_usd: [0, 500], max_online: [1, 30], keep_days: [3, 90] };
  const LAB = {
    every_days: 'Ogni quanti giorni', days: 'Post degli ultimi', per_tag: 'Risultati per hashtag', min_views: 'Visualizzazioni minime', analyze_per_run: 'Video da guardare a ricerca',
    month_credits: 'Crediti del mese', month_cap_usd: 'Tetto su Apify al mese', max_online: 'Schede online', keep_days: 'Giorni prima dell’uscita',
  };
  const ERR = {
    auth: 'Accesso scaduto: rientra nel pannello.', mfa_recent: 'Serve il codice a 6 cifre: riprova e scrivilo.', no_perm: 'Solo il proprietario.',
    not_ready: 'Trend non è ancora online.', fn_missing: 'Trend non è ancora online.', bad_input: 'Controlla i campi.', missing: 'Non c’è più: aggiorna i dati.',
    state: 'Nel frattempo è cambiata: aggiorna i dati.', apify_key: 'Manca APIFY_TOKEN nei Secrets di Supabase.', youtube_key: 'Manca YOUTUBE_API_KEY nei Secrets di Supabase.',
    ai_key: 'Manca ANTHROPIC_API_KEY nei Secrets di Supabase.', consent: 'Prima accetta l’avviso di Studio.', credits: 'Crediti finiti sull’account che genera.',
    month_credits: 'Tetto del mese raggiunto: alzalo in Regole.', gen_busy: 'Aspetta che finisca una copertina.', gen_refused: 'Studio non ha accettato la copertina.',
    gen_down: 'Studio non risponde. Riprova tra poco.', expired: 'La copertina non c’è più: rigenerala.', month_cap: 'Tetto di Apify del mese raggiunto: alzalo in Regole.',
    busy: 'Una ricerca è già in corso.', server: 'Riprova tra poco.', timeout: 'Riprova tra poco.', net: 'Non riesco a raggiungere il server. Riprova.',
    apify_key_bad: 'Apify ha rifiutato la chiave: controlla APIFY_TOKEN.', youtube_key_bad: 'YouTube ha rifiutato la chiave: controlla YOUTUBE_API_KEY.',
    apify_credit: 'Credito di Apify finito.', apify_refused: 'Apify non ha accettato la ricerca. Riprova tra poco.', youtube_down: 'YouTube non risponde. Riprova tra poco.',
    model_off: 'Il modello ora non è disponibile: scegline un altro.',
  };
  // gen_error delle schede: codice del server, frase breve
  const GEN_ERR = Object.assign({}, ERR, { failed: 'La copertina non è riuscita: riprova.', mark_failed: 'La copertina non è riuscita: riprova.', result_check_down: 'Il controllo del risultato non risponde: riprova.' });
  const RUN_ERR = { apify_key: ERR.apify_key, youtube_key: ERR.youtube_key, apify_key_bad: 'Chiave di Apify rifiutata.', youtube_key_bad: 'Chiave di YouTube rifiutata.',
    apify_credit: ERR.apify_credit, month_cap: 'Tetto di Apify del mese raggiunto.', busy: 'C’era già una ricerca in corso.', apify_refused: 'Apify non ha accettato la ricerca.',
    youtube_down: 'YouTube non rispondeva.', timeout: 'Ci ha messo troppo.', apify_failed: 'Apify non ha finito il lavoro.', 'apify_timed-out': 'Apify ci ha messo troppo.',
    apify_aborted: 'Ricerca fermata su Apify.', quota: 'Quota di YouTube del giorno finita.' };
  // search_now riuscita solo in parte: skipped ed errors, una riga breve per fonte
  const SKIP = { apify_key: 'Apify saltato: manca APIFY_TOKEN', youtube_key: 'YouTube saltato: manca YOUTUBE_API_KEY', apify_key_bad: 'Apify saltato: chiave rifiutata',
    youtube_key_bad: 'YouTube saltato: chiave rifiutata', apify_credit: 'Apify saltato: credito finito', month_cap: 'Apify saltato: tetto del mese raggiunto',
    busy: 'Apify saltato: c’è già una ricerca', apify_refused: 'Apify non ha accettato la ricerca', youtube_down: 'YouTube non risponde' };
  const skipLine = (c) => SKIP[c] || (/^youtube/.test(String(c)) ? 'YouTube non riuscito' : 'Apify non riuscito');
  const KEYS = [['apify', 'Apify', 'APIFY_TOKEN'], ['youtube', 'YouTube', 'YOUTUBE_API_KEY'], ['ai', 'Claude', 'ANTHROPIC_API_KEY']];
  const TABS = [['prop', 'Proposte'], ['online', 'Online'], ['found', 'Trovati'], ['rules', 'Regole']];
  const EDIT = ['proposta', 'pronta'];

  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.trend.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.trend.' + k, v); } catch (e) { /* */ } };
  const T = S.trend = { tab: pref('tab', 'prop'), d: null, err: '', off: false, drafts: {}, open: {}, ff: 'all', note: '' };
  let MAIN = null, poll = 0;
  const owner = () => !!ME && ME.role === 'owner';

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const usd = (n) => (n == null || isNaN(n) ? '—' : (+n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $');
  const views = (n) => { n = +n || 0; const f = (x) => x.toLocaleString('it-IT', { maximumFractionDigits: 1 }); return n >= 1e9 ? f(n / 1e9) + ' mld' : n >= 1e6 ? f(n / 1e6) + ' mln' : num(n); };
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const chip = (txt) => el('span', { class: 'chip' }, txt);
  const https = (u) => (/^https:\/\/[^\s<>"']+$/.test(String(u || '')) ? String(u) : '');
  const extA = (label, href, cls) => (https(href) ? el('a', { class: cls || 'tn-link', href: https(href), target: '_blank', rel: 'noopener noreferrer' }, label, ' ↗') : null);
  // copertine e anteprime: solo dallo storage del nostro progetto (link firmati o bucket pubblico `trend`)
  const okMedia = (u) => (typeof u === 'string' && u.startsWith(SB_URL + '/storage/v1/object/') && !/[\s<>"']/.test(u) ? u : '');
  const kindOf = (u, t) => (t === 'video' || t === 'image' ? t : /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) ? 'video' : 'image');
  const short = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
  const dshort = (iso, time) => {
    const t = new Date(iso); if (!iso || isNaN(t)) return '—';
    const o = { day: 'numeric', month: 'short' };
    if (t.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
    return t.toLocaleDateString('it-IT', o) + (time ? ', ' + t.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '');
  };
  const span = (ms) => {
    const m = Math.max(1, Math.round(Math.abs(ms) / 60000));
    if (m < 60) return m + ' min';
    const h = Math.round(m / 60);
    if (h < 48) return h + (h === 1 ? ' ora' : ' ore');
    const g = Math.round(h / 24); return g + (g === 1 ? ' giorno' : ' giorni');
  };
  const since = (iso) => (iso && !isNaN(new Date(iso)) ? span(Date.now() - new Date(iso)) : '');
  const ahead = (iso) => { const ms = new Date(iso) - Date.now(); return isNaN(ms) ? '—' : ms <= 60000 ? 'a momenti' : ms < 48 * 3600e3 ? 'tra ' + span(ms) : dshort(iso, true); };
  const plabel = (k) => PARAM[k] || (String(k).charAt(0).toUpperCase() + String(k).slice(1).replace(/_/g, ' '));
  const pval = (v, k) => (typeof v === 'string' && /^\d+(\.\d+)?s$/.test(v) ? v.slice(0, -1) + ' s' : k === 'duration' && typeof v === 'number' ? v + ' s' : String(v));
  // confronto senza badare all'ordine delle chiavi
  const stable = (x) => (Array.isArray(x) ? '[' + x.map(stable).join(',') + ']'
    : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + stable(x[k])).join(',') + '}' : JSON.stringify(x === undefined ? null : x));
  const same = (a, b) => stable(a) === stable(b);
  const busy = () => !!document.querySelector('.modal-bg')
    || (MAIN && MAIN.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))
    || (MAIN && [...MAIN.querySelectorAll('video')].some((v) => !v.paused));

  // interruttore del pannello (.tgl di yunoly.css)
  function tgl(label, on, disabled, change, sub) {
    const b = el('button', { class: 'tgl tn-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!on), disabled: disabled ? true : null,
      onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); change(v); } },
    el('span', null, label, sub ? el('small', null, sub) : null), el('i', { 'aria-hidden': 'true' }));
    return b;
  }

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke(FN, { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let code = '', message = '';
      if (ctx && typeof ctx.json === 'function') {
        try { const j = await ctx.json(); code = (j && typeof j.error === 'string' && j.error) || ''; message = (j && typeof j.message === 'string' && j.message) || ''; } catch (e) { /* */ }
      }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      if (gateOf(code)) code = code === 'mfa_recent' ? 'mfa_recent' : 'auth';
      const st = ctx && ctx.status;
      throw { code: code || (st === 404 ? 'fn_missing' : st === 401 ? 'auth' : st >= 500 ? 'server' : 'net'), message };
    }
    return res.data;
  }
  // message: testo già in italiano dal server (per esempio gen_refused da Studio); per l'accesso valgono sempre le frasi del pannello
  const why = (e) => {
    const c = (e && e.code) || '';
    if (e && e.message && !['auth', 'mfa_recent', 'no_perm', 'net', 'fn_missing', 'not_ready'].includes(c)) return short(e.message, 240);
    return ERR[c] || ERR.server;
  };
  async function fetchState(soft) {
    try {
      const d = await call('state');
      if (!d || typeof d !== 'object') throw { code: 'server' };
      T.d = d; T.err = ''; T.off = false; prune();
    } catch (e) {
      if (e.code === 'fn_missing' || e.code === 'not_ready') { T.d = null; T.off = true; T.err = ''; return; }
      if (soft && T.d) return;   // aggiornamento da solo: si tengono i dati di prima
      T.d = null; T.off = false; T.err = why(e);
    }
  }
  async function reload() { await fetchState(); paint(); }
  const D = () => T.d || {};
  const cards = () => D().cards || [];
  const sets = () => D().settings || {};
  const models = () => D().models || [];
  const gen = () => D().gen || {};
  const modelOf = (id) => models().find((m) => m.id === id) || null;
  const titleOf = (c) => (c.titles && (c.titles.it || c.titles.en)) || 'Senza titolo';
  function replaceCard(c) { const L = cards(), i = L.findIndex((x) => x.id === c.id); if (i >= 0) L[i] = c; else L.push(c); }

  // bozze delle schede: restano mentre la pagina si ridisegna (aggiornamento da solo, salvataggio di un'altra scheda)
  const dr = (id) => T.drafts[id] || {};
  const setDr = (id, k, v) => { (T.drafts[id] = T.drafts[id] || {})[k] = v; };
  const titlesOf = (c) => Object.fromEntries(LANGS.map(([k]) => [k, (c.titles && typeof c.titles[k] === 'string' && c.titles[k]) || '']));
  const base = (c, k) => (k === 'titles' ? titlesOf(c) : k === 'params' ? (c.params || {}) : c[k]);
  const val = (c, k) => { const d = dr(c.id); return k in d ? d[k] : base(c, k); };
  const changes = (c) => { const d = dr(c.id), out = {}; for (const k of Object.keys(d)) if (!same(d[k], base(c, k))) out[k] = d[k]; return out; };
  const dirty = (c) => Object.keys(changes(c)).length > 0;
  function prune() { for (const id of Object.keys(T.drafts)) { const c = cards().find((x) => x.id === id); if (!c || !EDIT.includes(c.status)) delete T.drafts[id]; } }
  // parametri completi per un modello: tiene i valori di prima che il modello accetta, gli altri prendono il valore di base
  function paramsFor(m, prev) {
    const out = {}; prev = prev || {};
    if (!m) return Object.assign({}, prev);
    for (const [k, ch] of Object.entries(m.choices || {})) {
      const vals = (ch && ch.values) || [];
      const hit = vals.find((v) => String(v) === String(prev[k]));
      out[k] = hit !== undefined ? hit : ch && ch.default !== undefined ? ch.default : vals[0];
    }
    for (const [k, def] of Object.entries(m.bools || {})) out[k] = typeof prev[k] === 'boolean' ? prev[k] : !!def;
    return out;
  }

  // un'azione con il suo pulsante: fermo mentre lavora, errore nella riga sotto (o in un avviso se la riga non c'è più)
  async function run(btn, msg, fn) {
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = '';
    try { await fn(); } catch (e) {
      if (e && (e.code === 'not_ready' || e.code === 'fn_missing')) { T.off = true; paint(); return; }
      if (e && e.code === 'consent' && T.d) { T.d.gen = Object.assign({}, gen(), { consent: false }); paint(); toast(ERR.consent); return; }
      if (msg && msg.isConnected) msg.textContent = why(e); else toast(why(e));
    } finally { if (btn && btn.isConnected) btn.disabled = false; }
  }

  // mentre una copertina si genera, una ricerca lavora o Claude guarda un video, i dati si aggiornano da soli ogni 15 secondi
  // (non mentre scrivi, con una finestra aperta o con un video che gira)
  const live = () => !!T.d && (cards().some((c) => c.status === 'in_generazione') || (D().runs || []).some((r) => r.status === 'in_corso' || r.status === 'importa')
    || (D().found || []).some((f) => f.status === 'in_analisi'));
  function tick() {
    clearTimeout(poll);
    if (!live()) return;
    poll = setTimeout(async () => {
      if (S.view !== 'trend' || document.hidden || busy()) { tick(); return; }
      await fetchState(true);
      if (S.view === 'trend' && !busy()) paint(); else tick();
    }, 15000);
  }

  // ------------------------------------------------------------------ pagina
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'trend' || !MAIN) return;
    const body = el('div', { class: 'ov tn' });
    rc(MAIN, head('Trend di Studio'), el('div', { class: 'body' }, body));
    if (T.off) { rc(body, el('section', { class: 'card tn-card tn-off' }, el('h2', null, 'Trend non è ancora online'))); return; }
    if (T.err && !T.d) { rc(body, el('div', { class: 'err' }, T.err)); return; }
    if (!T.d) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    if (!TABS.some(([k]) => k === T.tab)) T.tab = 'prop';
    const P = { prop: propPane, online: onlinePane, found: foundPane, rules: rulesPane }[T.tab];
    rc(body, kpis(), tabRow(), P());
    tick();
  }
  function go(tab) { T.tab = tab; keep('tab', tab); paint(); }
  function kpis() {
    const n = D().counts || {};
    const k = (v, l, tab, cls) => el('button', { class: 'tn-kpi' + (cls ? ' ' + cls : ''), type: 'button', onclick: () => go(tab) }, el('b', null, num(v)), el('span', null, l));
    return el('div', { class: 'tn-kpis' },
      k(n.proposta, 'Da guardare', 'prop', n.proposta ? 'warn' : ''), k(n.in_generazione, 'In generazione', 'prop'),
      k(n.pronta, 'Pronte', 'prop', n.pronta ? 'ok' : ''), k(n.online, 'Online', 'online'));
  }
  function tabRow() {
    const n = D().counts || {};
    const badge = { prop: (+n.proposta || 0) + (+n.pronta || 0) };
    return el('div', { class: 'tn-tabs', role: 'group', 'aria-label': 'Scheda' },
      ...TABS.map(([k, l]) => el('button', { type: 'button', class: 'tn-tab', 'aria-pressed': String(T.tab === k), onclick: () => { if (T.tab !== k) go(k); } },
        l, badge[k] ? el('span', { class: 'tn-tab-n' }, num(badge[k])) : null)));
  }

  // anteprima: video muto che parte al passaggio del mouse (o al tocco), oppure immagine; senza, un riquadro vuoto
  function ratioOf(c) {
    const m = /^(\d{1,2}):(\d{1,2})$/.exec(String((c.params && c.params.aspect_ratio) || ''));
    return m && +m[1] > 0 && +m[2] > 0 ? m[1] + ' / ' + m[2] : '9 / 16';
  }
  function pv(c, o = {}) {
    const u = o.cover ? okMedia(c.cover_url) || okMedia(c.preview_url) : okMedia(c.preview_url) || okMedia(c.cover_url);
    const box = el('div', { class: 'tn-pv' + (o.small ? ' sm' : ''), style: 'aspect-ratio:' + (o.small ? '9 / 16' : ratioOf(c)) });
    if (!u) {
      if (!o.small) box.append(el('span', { class: 'tn-pv-t' }, c.status === 'in_generazione' ? 'In generazione…' : 'Copertina da generare'));
      box.classList.add('empty');
      return box;
    }
    if (kindOf(u, c.preview_type) === 'video') {
      const v = el('video', { src: u, poster: okMedia(c.poster_url) || null, muted: true, loop: true, playsinline: true, preload: 'metadata', 'aria-label': 'Copertina di ' + titleOf(c) });
      v.muted = true;
      const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => { /* il browser può rifiutare: resta ferma */ }); };
      const stop = () => { v.pause(); try { v.currentTime = 0; } catch (e) { /* */ } };
      box.addEventListener('mouseenter', play);
      box.addEventListener('mouseleave', stop);
      box.addEventListener('click', () => (v.paused ? play() : stop()));
      v.addEventListener('play', () => box.classList.add('on'));
      v.addEventListener('pause', () => box.classList.remove('on'));
      box.append(v, o.small ? null : el('span', { class: 'tn-play', 'aria-hidden': 'true' }));
      box.classList.add('vid');
    } else box.append(el('img', { src: u, alt: 'Copertina di ' + titleOf(c), loading: 'lazy', referrerpolicy: 'no-referrer' }));
    return box;
  }
  const srcBits = (c) => [c.source ? chip(SRC[c.source] || c.source) : null,
    c.source_views != null ? el('span', null, views(c.source_views) + ' visualizzazioni') : null, extA('Vedi l’originale', c.source_url)];

  // ------------------------------------------------------------------ proposte
  const ORDER = { pronta: 0, proposta: 1, in_generazione: 2 };
  function propPane() {
    const G = gen(), st = sets();
    const L = cards().filter((c) => c.status in ORDER)
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const on = +st.month_credits > 0;
    const info = on
      ? el('p', { class: 'tn-line' }, 'Copertine: ' + num(G.month_used) + ' su ' + num(st.month_credits) + ' crediti del mese', el('span', { 'aria-hidden': 'true' }, '·'),
        'saldo ' + num(G.balance) + ' crediti', G.email ? el('span', { 'aria-hidden': 'true' }, '·') : null, G.email ? G.email : null)
      : el('div', { class: 'tn-line tn-off-line' }, el('span', { class: 'grow' }, 'Copertine spente: metti i crediti del mese in Regole.'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => go('rules') }, 'Regole'));
    return el('div', { class: 'tn-pane' },
      G.consent === false ? consentBox() : null,
      info,
      L.length ? el('div', { class: 'tn-list' }, ...L.map(cardEl))
        : el('section', { class: 'card tn-card tn-empty' }, el('p', null, 'Nessuna proposta.'),
          el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => go('found') }, 'Vai a Trovati'))));
  }
  function consentBox() {
    const G = gen();
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => {
      await call('consent'); toast('Avviso accettato'); await reload();
    }) }, 'Accetto');
    return el('section', { class: 'card tn-card tn-consent' }, el('h2', null, 'Avviso di Studio'),
      el('p', { class: 'tn-txt' }, G.consent_text || 'Per generare le copertine l’account che genera deve accettare l’avviso di Studio.'),
      G.email ? el('p', { class: 'tn-note' }, 'Account che genera: ' + G.email) : null,
      msg, el('div', { class: 'row' }, b));
  }

  function cardEl(c) {
    const edit = EDIT.includes(c.status);
    const dis = edit ? null : true;
    const st = CST[c.status] || CST.proposta;
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const save = el('button', { class: 'btn', type: 'button', onclick: () => run(save, msg, async () => { if (await doSave(c, msg)) paint(); }) }, 'Salva');
    const sync = () => { save.disabled = !dirty(c); };
    // titoli: italiano sempre in vista, le altre 5 lingue in «Altre lingue»
    const tInp = (k, l) => {
      const i = el('input', { class: 'search', maxlength: '60', value: val(c, 'titles')[k] || '', 'aria-label': 'Titolo in ' + l.toLowerCase(), disabled: dis, spellcheck: 'true' });
      i.addEventListener('input', () => { setDr(c.id, 'titles', Object.assign({}, val(c, 'titles'), { [k]: i.value })); sync(); });
      return i;
    };
    const it = tInp('it', 'Italiano');
    it.classList.add('tn-title');
    const langs = el('details', { class: 'tn-langs', open: T.open[c.id] ? true : null, ontoggle: (e) => { T.open[c.id] = e.currentTarget.open; } },
      el('summary', null, 'Altre lingue'),
      el('div', { class: 'tn-langs-g' }, ...LANGS.slice(1).map(([k, l]) => el('label', { class: 'fld tn-fld' }, el('span', null, l), tInp(k, l)))));
    const prompt = el('textarea', { class: 'search tn-prompt', rows: '4', maxlength: '2000', 'aria-label': 'Frase', disabled: dis }, val(c, 'prompt') || '');
    prompt.addEventListener('input', () => { setDr(c.id, 'prompt', prompt.value); sync(); });
    // modello: solo quelli dello stesso strumento (video o foto); se il modello della scheda non è più acceso, resta in cima
    const ms = models().filter((m) => m.tool === c.tool);
    const cur = val(c, 'model_id');
    const opts = ms.map((m) => el('option', { value: m.id }, m.name + (m.maker ? ' · ' + m.maker : '')));
    if (cur && !ms.some((m) => m.id === cur)) opts.unshift(el('option', { value: cur }, (cur === c.model_id && c.model_name ? c.model_name : cur) + ' · non disponibile'));
    const msel = el('select', { class: 'search', 'aria-label': 'Modello', disabled: dis }, ...opts);
    msel.value = cur || '';
    const pbox = el('div', { class: 'tn-params' });
    const sbox = el('div', { class: 'tn-psw' });
    const onParam = (k, v) => { setDr(c.id, 'params', Object.assign(paramsFor(modelOf(val(c, 'model_id')), val(c, 'params')), { [k]: v })); sync(); };
    const paintParams = () => {
      const m = modelOf(val(c, 'model_id')), p = val(c, 'params') || {};
      if (!m) {
        rc(pbox, ...Object.entries(p).map(([k, v]) => el('label', { class: 'fld tn-fld' }, el('span', null, plabel(k)), el('span', { class: 'tn-ro' }, typeof v === 'boolean' ? (v ? 'Sì' : 'No') : pval(v, k)))));
        rc(sbox); return;
      }
      const full = paramsFor(m, p);
      rc(pbox, ...Object.entries(m.choices || {}).map(([k, ch]) => {
        const vals = (ch && ch.values) || [];
        const s = el('select', { class: 'search', 'aria-label': plabel(k), disabled: dis }, ...vals.map((v) => el('option', { value: String(v) }, pval(v, k))));
        s.value = String(full[k]);
        s.addEventListener('change', () => onParam(k, vals.find((v) => String(v) === s.value)));
        return el('label', { class: 'fld tn-fld' }, el('span', null, plabel(k)), s);
      }));
      rc(sbox, ...Object.keys(m.bools || {}).map((k) => tgl(plabel(k), !!full[k], !edit, (on) => onParam(k, on))));
    };
    msel.addEventListener('change', () => {
      const m = modelOf(msel.value);
      setDr(c.id, 'model_id', msel.value);
      if (m) { setDr(c.id, 'mode', m.mode); setDr(c.id, 'params', paramsFor(m, val(c, 'params'))); }
      paintParams(); sync();
    });
    paintParams();
    const face = tgl('Si può mettere il proprio volto', val(c, 'face_swap'), !edit, (on) => { setDr(c.id, 'face_swap', on); sync(); });
    // stato della copertina
    const genInfo = c.status === 'in_generazione' ? 'Copertina in generazione' + (c.gen_credits ? ' · ' + num(c.gen_credits) + ' crediti' : '')
      : c.status === 'pronta' ? 'Copertina pronta' + (c.generated_at ? ' ' + when(c.generated_at) : '') + (c.gen_credits ? ' · ' + num(c.gen_credits) + ' crediti' : '') : '';
    // azioni
    const canGen = edit && gen().consent !== false && +sets().month_credits > 0;
    const genB = edit ? el('button', { class: 'btn' + (c.status === 'proposta' ? ' primary' : ''), type: 'button', disabled: canGen ? null : true,
      title: canGen ? null : gen().consent === false ? ERR.consent : 'Copertine spente: metti i crediti del mese in Regole.',
      onclick: () => run(genB, msg, () => doGen(c, msg)) }, c.status === 'pronta' ? 'Rigenera' : 'Genera copertina') : null;
    const pubB = c.status === 'pronta' ? el('button', { class: 'btn primary', type: 'button', onclick: () => run(pubB, msg, () => doPublish(c, msg)) }, 'Metti online') : null;
    const discB = edit ? el('button', { class: 'btn ghost tn-dtxt', type: 'button', onclick: () => run(discB, msg, () => doDiscard(c)) }, 'Scarta') : null;
    sync();
    return el('article', { class: 'tn-item', 'data-id': c.id },
      pv(c),
      el('div', { class: 'tn-body' },
        el('div', { class: 'tn-top' }, pill(st[0], st[1]), chip(TOOL[c.tool] || c.tool), ...srcBits(c), el('span', { class: 'grow' }), el('small', null, when(c.created_at))),
        el('label', { class: 'fld tn-fld' }, el('span', null, 'Titolo'), it), langs,
        el('label', { class: 'fld tn-fld' }, el('span', null, 'Frase'), prompt),
        el('div', { class: 'tn-grid' }, el('label', { class: 'fld tn-fld' }, el('span', null, 'Modello'), msel), pbox),
        el('div', { class: 'tn-sws' }, sbox, face),
        c.note ? el('p', { class: 'tn-note' }, el('b', null, 'Claude '), c.note) : null,
        genInfo ? el('p', { class: 'tn-note' }, genInfo) : null,
        c.gen_error ? el('p', { class: 'tn-warn' }, GEN_ERR[c.gen_error] || 'La copertina non è riuscita: riprova.') : null,
        msg,
        edit ? el('div', { class: 'row tn-acts' }, discB, el('span', { class: 'grow' }), save, genB, pubB) : null));
  }

  // salva solo i campi cambiati; restituisce la scheda nuova (o false se manca qualcosa)
  async function doSave(c, msg) {
    const ch = changes(c);
    if (!Object.keys(ch).length) return c;
    if ('titles' in ch) {
      const t = {}; for (const [k] of LANGS) t[k] = String(ch.titles[k] || '').trim();
      if (!t.it) { msg.textContent = 'Scrivi il titolo in italiano.'; return false; }
      ch.titles = t;
    }
    if ('prompt' in ch) { ch.prompt = String(ch.prompt || '').trim(); if (!ch.prompt) { msg.textContent = 'Scrivi la frase.'; return false; } if (ch.prompt.length < 20) { msg.textContent = 'La frase deve avere almeno 20 caratteri.'; return false; } }
    const was = c.status;
    const r = await call('card_save', Object.assign({ id: c.id }, ch));
    delete T.drafts[c.id];
    const nc = r && r.card && r.card.id ? r.card : null;
    if (nc) replaceCard(nc);
    toast(was === 'pronta' && nc && nc.status === 'proposta' ? 'Salvato: la copertina va rifatta' : 'Salvato');
    return nc || c;
  }
  async function doGen(c, msg) {
    if (dirty(c)) {   // prima si salva quello che si vede: la copertina nasce dalla frase salvata
      const nc = await doSave(c, msg);
      if (!nc) return;
      c = nc; paint(); msg = null;
    }
    const q = await call('quote', { id: c.id });
    if (q && q.ready === false) { if (msg && msg.isConnected) msg.textContent = ERR.model_off; else toast(ERR.model_off); return; }
    if (q && q.consent === false) { T.d.gen = Object.assign({}, gen(), { consent: false }); paint(); toast(ERR.consent); return; }
    const cr = +(q && q.credits) || 0, left = q && q.month_left != null ? +q.month_left : null;
    if (left != null && left < cr) { if (msg && msg.isConnected) msg.textContent = ERR.month_credits; else toast(ERR.month_credits); return; }
    if (!(await askOk(num(cr) + ' crediti dall’account che genera.' + (left != null ? ' Questo mese ne restano ' + num(left) + ' per le copertine.' : ''),
      { title: 'Generare la copertina?', ok: 'Genera · ' + num(cr) + ' crediti' }))) return;
    await call('generate', { id: c.id });
    toast('Copertina in generazione');
    await reload();
  }
  async function doPublish(c, msg) {
    if (dirty(c)) { msg.textContent = 'Prima salva le modifiche.'; return; }
    if (!(await askOk('Compare subito in Studio › Trend per tutti.', { title: 'Mettere online «' + short(titleOf(c), 60) + '»?', ok: 'Metti online' }))) return;
    await call('publish', { id: c.id });
    toast('Online'); await reload();
  }
  async function doDiscard(c) {
    if (!(await askOk('Esce dalle proposte.', { title: 'Scartare «' + short(titleOf(c), 60) + '»?', ok: 'Scarta', danger: true }))) return;
    await call('discard', { id: c.id });
    delete T.drafts[c.id];
    toast('Scartata'); await reload();
  }

  // ------------------------------------------------------------------ online
  const byRemoved = (a, b) => String(b.removed_at || b.created_at || '').localeCompare(String(a.removed_at || a.created_at || ''));
  function onlinePane() {
    const on = cards().filter((c) => c.status === 'online');   // già nell'ordine della classifica
    const gone = cards().filter((c) => c.status === 'tolta').sort(byRemoved);
    const disc = cards().filter((c) => c.status === 'scartata').sort(byRemoved);
    const h = (t, n) => el('h2', { class: 'tn-h' }, t, n ? el('span', null, num(n)) : null);
    return el('div', { class: 'tn-pane' },
      el('section', { class: 'tn-sec' }, h('In Studio', on.length),
        on.length ? el('div', { class: 'tn-rows' }, ...on.map(onRow)) : el('p', { class: 'tn-empty-t' }, 'Nessuna scheda online.')),
      gone.length ? el('section', { class: 'tn-sec' }, h('Tolte negli ultimi 30 giorni', gone.length), el('div', { class: 'tn-rows' }, ...gone.map(goneRow))) : null,
      disc.length ? el('section', { class: 'tn-sec' }, h('Scartate', disc.length), el('div', { class: 'tn-rows' }, ...disc.map((c) => el('div', { class: 'tn-row tn-row-d' },
        el('div', { class: 'tn-main' }, el('b', null, titleOf(c))), el('small', { class: 'tn-when' }, dshort(c.removed_at || c.created_at)))))) : null);
  }
  function onRow(c, i) {
    const pos = el('input', { class: 'search tn-pos', type: 'number', min: '1', max: '30', step: '1', inputmode: 'numeric', value: String(Math.min(30, i + 1)), 'aria-label': 'Posto' });
    const act = (label, cls, fn) => { const b = el('button', { class: 'btn sm' + (cls ? ' ' + cls : ''), type: 'button', onclick: () => run(b, null, fn) }, label); return b; };
    const pin = act('Fissa', '', async () => {
      const n = Number(pos.value);
      if (!Number.isInteger(n) || n < 1 || n > 30) { toast('Scrivi un posto da 1 a 30.'); pos.focus(); return; }
      await call('pin', { id: c.id, position: n }); toast('Fissata al ' + n + '° posto'); await reload();
    });
    const unpin = act('Sblocca', '', async () => { await call('pin', { id: c.id, position: null }); toast('Torna alla classifica'); await reload(); });
    const out = act('Togli', 'tn-dtxt', async () => {
      if (!(await askOk('Esce subito da Studio. Per 30 giorni la rimetti online da qui.', { title: 'Togliere «' + short(titleOf(c), 60) + '»?', ok: 'Togli', danger: true }))) return;
      await call('remove', { id: c.id }); toast('Tolta'); await reload();
    });
    pos.addEventListener('keydown', (e) => { if (e.key === 'Enter') pin.click(); });
    const sub = ['Rifatto ' + num(c.remakes_7) + ' in 7 giorni', num(c.remakes) + ' in tutto', c.online_at ? 'online da ' + since(c.online_at) : null].filter(Boolean).join(' · ');
    return el('div', { class: 'tn-row' },
      el('span', { class: 'tn-rank' }, String(i + 1)), pv(c, { small: true, cover: true }),
      el('div', { class: 'tn-main' }, el('b', null, titleOf(c)), el('small', null, sub)),
      el('div', { class: 'tn-racts' }, c.position ? pill('Fissata al ' + c.position + '°', 'queued') : null,
        c.position ? unpin : el('span', { class: 'tn-pin' }, pos, pin), out));
  }
  function goneRow(c) {
    const b = el('button', { class: 'btn sm', type: 'button', onclick: () => run(b, null, async () => {
      if (!(await askOk('Compare subito in Studio › Trend per tutti.', { title: 'Rimettere online «' + short(titleOf(c), 60) + '»?', ok: 'Rimetti online' }))) return;
      await call('publish', { id: c.id }); toast('Di nuovo online'); await reload();
    }) }, 'Rimetti online');
    return el('div', { class: 'tn-row tn-row-g' }, pv(c, { small: true, cover: true }),
      el('div', { class: 'tn-main' }, el('b', null, titleOf(c)), el('small', null, [WHY[c.removed_why] || 'Tolta', c.removed_at ? when(c.removed_at) : null].filter(Boolean).join(' · '))),
      el('div', { class: 'tn-racts' }, b));
  }

  // ------------------------------------------------------------------ trovati
  function table(cols, rows, empty) {
    rows.forEach((tr) => [...tr.children].forEach((td, i) => { if (cols[i] && cols[i][0]) td.setAttribute('data-l', cols[i][0]); }));
    return el('div', { class: 'tn-tw' }, el('table', { class: 'tbl tn-tbl' },
      el('thead', null, el('tr', null, ...cols.map(([l, cls]) => el('th', { class: cls || null }, l)))),
      el('tbody', null, ...(rows.length ? rows : [el('tr', { class: 'tn-none' }, el('td', { colspan: String(cols.length) }, empty))]))));
  }
  const td = (v, cls, title) => el('td', { class: cls || null, title: title || null }, v == null || v === '' ? '—' : v);
  const FF = [['all', 'Tutti'], ['nuovo', 'Nuovi'], ['proposto', 'Proposti'], ['scartato', 'Scartati'], ['errore', 'Errori']];
  function foundPane() {
    const d = D(), ap = d.apify || {}, n = d.counts || {}, st = sets();
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const goB = el('button', { class: 'btn primary', type: 'button', onclick: () => run(goB, msg, async () => {
      T.note = '';
      const r = await call('search_now');
      T.note = [...new Set([...((r && r.skipped) || []), ...((r && r.errors) || [])])].map(skipLine).join(' · ');
      const bits = [r && r.runs ? num(r.runs) + (r.runs === 1 ? ' ricerca su Apify' : ' ricerche su Apify') : null, r && r.youtube != null ? num(r.youtube) + ' video da YouTube' : null].filter(Boolean);
      toast('Ricerca partita' + (bits.length ? ': ' + bits.join(', ') : ''));
      await reload();
    }) }, 'Cerca adesso');
    const when1 = d.last_search ? 'Ultima ricerca ' + when(d.last_search) : 'Ancora nessuna ricerca';
    const when2 = d.next_search ? 'prossima ' + ahead(d.next_search) : st.on ? null : 'ricerca da sola spenta';
    const cap = +ap.month_cap_usd || 0, used = +ap.month_usd || 0;
    const F = d.found || [];
    const cnt = (k) => (k === 'all' ? F.length : F.filter((f) => f.status === k).length);
    const L = F.filter((f) => T.ff === 'all' || f.status === T.ff);
    const rows = L.map(foundRow);
    const R = d.runs || [];
    return el('div', { class: 'tn-pane' },
      el('section', { class: 'card tn-card tn-search' },
        el('div', { class: 'tn-search-h' },
          el('div', { class: 'grow tn-search-i' }, el('b', null, [when1, when2].filter(Boolean).join(' · ')),
            el('small', null, 'Apify questo mese ' + usd(used) + ' su ' + usd(cap) + ' · ' + num(n.found_7d) + ' trovati in 7 giorni, ' + num(n.scartati_7d) + ' scartati')),
          goB),
        T.note ? el('p', { class: 'tn-warn soft' }, T.note) : null,
        cap > 0 ? el('div', { class: 'tn-bar' + (used >= cap * 0.8 ? ' warn' : ''), role: 'progressbar', 'aria-label': 'Spesa su Apify', 'aria-valuemin': '0', 'aria-valuemax': String(cap), 'aria-valuenow': String(used) },
          el('i', { style: 'width:' + Math.min(100, Math.round(used / cap * 100)) + '%' })) : null,
        msg),
      el('section', { class: 'tn-sec' },
        el('div', { class: 'tn-sec-h' }, el('h2', { class: 'tn-h' }, 'Post trovati'),
          el('div', { class: 'seg', role: 'group', 'aria-label': 'Quali post' }, ...FF.filter(([k]) => k === 'all' || cnt(k)).map(([k, l]) =>
            el('button', { type: 'button', 'aria-pressed': String(T.ff === k), onclick: () => { if (T.ff !== k) { T.ff = k; paint(); } } }, l, el('i', null, num(cnt(k))))))),
        table([['Fonte'], ['Post'], ['Visualizzazioni', 'num'], ['Pubblicato'], ['Stato'], ['Motivo'], ['']], rows, 'Nessun post.')),
      el('section', { class: 'tn-sec' }, el('h2', { class: 'tn-h' }, 'Ricerche'),
        table([['Fonte'], ['Stato'], ['Trovati', 'num'], ['Tenuti', 'num'], ['Costo', 'num'], ['Quando'], ['Errore']], R.map(runRow), 'Ancora nessuna ricerca.')));
  }
  function foundRow(f) {
    const st = FST[f.status] || FST.nuovo;
    const cap = short(f.caption, 90) || 'Senza testo';
    const link = https(f.url) ? el('a', { class: 'tn-link tn-cap', href: https(f.url), target: '_blank', rel: 'noopener noreferrer', title: short(f.caption, 400) || null }, cap) : el('span', { class: 'tn-cap' }, cap);
    let act = null;
    if (f.status === 'nuovo' || f.status === 'scartato') {
      act = el('button', { class: 'btn sm', type: 'button', onclick: () => run(act, null, async () => {
        act.textContent = 'Guardo…';
        try {
          const r = await call('analyze', { found_id: f.id });
          toast(r && r.card ? 'Ora è una proposta' : 'Scartato' + (r && r.why ? ': ' + short(r.why, 140) : ''));
          await reload();
        } finally { if (act.isConnected) act.textContent = 'Guarda adesso'; }
      }) }, 'Guarda adesso');
    }
    return el('tr', null, td(SRC[f.source] || f.source), td(link), td(f.views == null ? null : views(f.views), 'num'), td(dshort(f.posted_at || f.found_at)),
      td(pill(st[0], st[1])), td(f.why ? short(f.why, 110) : null, 'tn-why', f.why && f.why.length > 110 ? short(f.why, 400) : null), el('td', { class: 'tn-tact' }, act));
  }
  function runRow(r) {
    const st = RST[r.status] || RST.in_corso;
    const err = r.error ? RUN_ERR[r.error] || 'Non riuscita' : null;
    return el('tr', null, td(SRC[r.source] || r.source), td(pill(st[0], st[1])), td(num(r.found), 'num'), td(num(r.kept), 'num'), td(usd(r.cost_usd), 'num'),
      td(when(r.started_at)), td(err, 'tn-why', r.error && !RUN_ERR[r.error] ? short(r.error, 300) : null));
  }

  // ------------------------------------------------------------------ regole
  function rulesPane() {
    const s = sets(), K = D().keys || {};
    const W = { on: !!s.on, auto_gen: !!s.auto_gen, auto_out: !!s.auto_out, sources: Object.assign({ tiktok: false, instagram: false, youtube: false }, s.sources || {}), hashtags: (s.hashtags || []).slice() };
    const F = {};
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const numF = (k, unit) => {
      const [lo, hi] = LIM[k], dec = k === 'month_cap_usd';
      F[k] = el('input', { class: 'search', type: 'number', inputmode: dec ? 'decimal' : 'numeric', min: String(lo), max: String(hi), step: dec ? '0.01' : '1', value: s[k] == null ? '' : String(s[k]), 'aria-label': LAB[k] });
      return el('label', { class: 'fld tn-fld' }, el('span', null, LAB[k]), el('span', { class: 'tn-num' }, F[k], unit ? el('small', null, unit) : null),
        el('small', { class: 'tn-help' }, num(lo) + '–' + num(hi)));
    };
    const pick = (k) => { const b = el('button', { type: 'button', class: 'tn-pick', 'aria-pressed': String(!!W.sources[k]), onclick: () => { W.sources[k] = !W.sources[k]; b.setAttribute('aria-pressed', String(W.sources[k])); } }, SRC[k]); return b; };
    const yq = el('input', { class: 'search', maxlength: '80', value: s.youtube_q || '', 'aria-label': 'Frase per YouTube', autocomplete: 'off' });
    const G = gen();
    // le copertine automatiche partono con l'account di chi guarda il pannello solo dopo l'avviso accettato o una copertina generata
    const autoL = el('p', { class: 'tn-warn soft', hidden: W.auto_gen && G.auto_user === false ? null : true }, 'Le copertine automatiche partono dopo che accetti l’avviso o generi una copertina.');
    const save = el('button', { class: 'btn primary', type: 'button', onclick: () => run(save, msg, async () => {
      const out = {};
      for (const [k, i] of Object.entries(F)) {
        const raw = String(i.value).trim().replace(',', '.'), n = Number(raw), [lo, hi] = LIM[k];
        if (raw === '' || !isFinite(n) || n < lo || n > hi || (k !== 'month_cap_usd' && !Number.isInteger(n))) { msg.textContent = LAB[k] + ': da ' + num(lo) + ' a ' + num(hi) + '.'; i.focus(); return; }
        if (n !== Number(s[k])) out[k] = n;
      }
      const q = yq.value.trim().replace(/\s+/g, ' ');
      if (q.length < 2 || q.length > 80) { msg.textContent = 'Frase per YouTube: da 2 a 80 caratteri.'; yq.focus(); return; }
      if (q !== (s.youtube_q || '')) out.youtube_q = q;
      if (!W.hashtags.length) { msg.textContent = 'Serve almeno un hashtag.'; return; }
      if (!same(W.hashtags, s.hashtags || [])) out.hashtags = W.hashtags.slice();
      for (const k of ['on', 'auto_gen', 'auto_out']) if (W[k] !== !!s[k]) out[k] = W[k];
      const src = { tiktok: !!W.sources.tiktok, instagram: !!W.sources.instagram, youtube: !!W.sources.youtube };
      if (!same(src, Object.assign({ tiktok: false, instagram: false, youtube: false }, s.sources || {}))) out.sources = src;
      if (!Object.keys(out).length) { msg.textContent = 'Non c’è niente da salvare.'; return; }
      const r = await call('settings_save', { settings: out });
      if (r && r.settings && T.d) T.d.settings = r.settings;
      toast('Regole salvate'); paint();
    }) }, 'Salva');
    const keyRow = ([k, name, secret]) => el('li', { class: K[k] ? 'ok' : '' }, el('span', { class: 'tn-dot', 'aria-hidden': 'true' }),
      el('span', { class: 'grow' }, K[k] ? name : name + ': manca ' + secret + ' nei Secrets di Supabase'),
      K[k] ? el('small', null, 'Pronta') : null);
    const modelName = String(s.model || '').replace(/^claude-([a-z]+)-(\d+)-(\d+)$/, (x, a, b, c2) => 'Claude ' + a.charAt(0).toUpperCase() + a.slice(1) + ' ' + b + '.' + c2) || '—';
    return el('div', { class: 'tn-pane' },
      el('section', { class: 'card tn-card' }, el('h2', null, 'Chiavi'),
        el('ul', { class: 'tn-keys' }, ...KEYS.map(keyRow)),
        el('p', { class: 'tn-note' }, 'Chi guarda i video: ' + modelName)),
      el('section', { class: 'card tn-card' }, el('h2', null, 'Ricerca'),
        el('div', { class: 'tn-sws' }, tgl('Cerca da sola', W.on, false, (v) => { W.on = v; }, 'Ogni quanti giorni lo scegli qui sotto')),
        el('div', { class: 'fld tn-fld' }, el('span', null, 'Fonti'), el('div', { class: 'tn-picks' }, pick('tiktok'), pick('instagram'), pick('youtube'))),
        el('div', { class: 'fld tn-fld' }, el('span', null, 'Hashtag'), tagsEditor(W.hashtags, msg), el('small', { class: 'tn-help' }, 'Su TikTok e Instagram. Al massimo 20.')),
        el('label', { class: 'fld tn-fld' }, el('span', null, 'Frase per YouTube'), yq),
        el('div', { class: 'tn-3' }, numF('every_days', 'giorni'), numF('days', 'giorni'), numF('per_tag'), numF('min_views'), numF('analyze_per_run'), numF('month_cap_usd', '$'))),
      el('section', { class: 'card tn-card' }, el('h2', null, 'Copertine'),
        el('div', { class: 'tn-sws' }, tgl('Copertine da sole', W.auto_gen, false, (v) => { W.auto_gen = v; autoL.hidden = !(v && G.auto_user === false); }, 'Per le nuove proposte, dentro i crediti del mese')),
        autoL,
        el('div', { class: 'tn-3' }, numF('month_credits', 'crediti')),
        el('p', { class: 'tn-note' }, '0 = nessuna copertina, nemmeno a mano. Usati questo mese: ' + num(G.month_used) + '.')),
      el('section', { class: 'card tn-card' }, el('h2', null, 'Classifica'),
        el('div', { class: 'tn-3' }, numF('max_online'), numF('keep_days', 'giorni')),
        el('div', { class: 'tn-sws' }, tgl('Togli da sole quelle che calano', W.auto_out, false, (v) => { W.auto_out = v; }, 'Dopo i giorni scritti, se nessuno le rifà'))),
      msg,
      el('div', { class: 'row' }, el('span', { class: 'grow' }), save));
  }
  // hashtag come chip: senza #, solo lettere minuscole, numeri e _ (da 2 a 40), al massimo 20
  function tagsEditor(arr, msg) {
    const box = el('div', { class: 'tn-chipin' });
    const inp = el('input', { class: 'tn-chipin-i', maxlength: '40', placeholder: 'Aggiungi un hashtag', 'aria-label': 'Aggiungi un hashtag', autocomplete: 'off', spellcheck: 'false' });
    const add = (refocus) => {
      const parts = inp.value.split(/[\s,]+/).map((x) => x.replace(/^#+/, '').toLowerCase()).filter(Boolean);
      for (const t of parts) {
        if (!/^[a-z0-9_]{2,40}$/.test(t)) { msg.textContent = '«' + short(t, 40) + '»: solo lettere senza accenti, numeri e _, da 2 a 40.'; return; }
        if (arr.length >= 20) { msg.textContent = 'Al massimo 20 hashtag.'; inp.value = ''; paint1(); return; }
        if (!arr.includes(t)) arr.push(t);
      }
      inp.value = ''; msg.textContent = ''; paint1(); if (refocus) inp.focus();
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',' || e.key === ' ') { e.preventDefault(); if (inp.value.trim()) add(true); }
      else if (e.key === 'Backspace' && !inp.value && arr.length) { arr.pop(); paint1(); inp.focus(); }
    });
    inp.addEventListener('blur', () => { if (inp.value.trim()) add(false); });
    box.addEventListener('click', (e) => { if (e.target === box) inp.focus(); });
    const paint1 = () => rc(box, ...arr.map((t, i) => el('span', { class: 'tn-chip' }, el('span', null, t),
      el('button', { type: 'button', 'aria-label': 'Togli ' + t, onclick: () => { arr.splice(i, 1); paint1(); inp.focus(); } }, '×'))), arr.length < 20 ? inp : null);
    paint1();
    return box;
  }

  EXT.push({
    match: (v) => v === 'trend',
    allowed: () => owner(),
    load: async (v, force) => { if (force || !T.d) await fetchState(); },
    render: (main) => paint(main),
  });
})();
