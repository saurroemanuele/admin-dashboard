// Sezione NoonFrame «Trend di Studio» (view `trend`, solo il proprietario; 21 dic 2026).
// Emanuele (20–21 dic): Trend di Studio si riempie da solo, senza cercare contenuti nuovi a mano. Si prendono i video fatti con l'AI più
// visti su TikTok, Instagram e YouTube (mai persone vere), Studio li rifà con un suo video e la scheda «Rifai» dà la frase per rifarli.
// Piano in Documents\VODcut\PIANO-TREND-STUDIO.md, contratto in supabase/functions/trend/LEGGIMI.md (repo VODcut).
// Rifatta il 21 dic sera (Emanuele: «la pagina trend non è ancora molto bella… può essere fatta più facile ed intuibile»):
//  - in alto lo stato in una riga (interruttore della ricerca da sola, «Cerca adesso», video e Apify del mese, «Cosa ha trovato»)
//  - «Prima di iniziare»: i passi che mancano (avviso di Studio, crediti dei video, chiavi), finché non sono fatti
//  - Da approvare: griglia di schede con una sola azione per stato (Crea il video, Metti online); la modifica si apre in una finestra
//  - Online: la classifica di Studio › Trend in griglia (Fissa, Sblocca, Togli), tolte e scartate chiuse sotto
//  - Impostazioni: frasi semplici, le cose tecniche in «Avanzate», la barra «Salva» solo quando cambi qualcosa
//  - Vetrina (23 dic): i modelli video più nuovi negli Strumenti della Home di Studio, ognuno col suo video, fatti dal giro da soli
// Solo video dal 22 dic (Emanuele: «non voglio solo immagini, ma video veri e propri, e che mi consiglia in automatico i modelli migliori da
// usare a livello anche di prezzo»): il server sceglie il modello (qualità da una classifica pubblica e dai voti di Studio, prezzo per quella
// scheda) e manda per ogni scheda da fare le tre scelte (Consigliato, Più economico, Qualità più alta) e gli altri modelli con i crediti.
// Nel codice e nel server il video si chiama ancora «copertina» (cover_url, month_credits per le copertine): i nomi restano.
// Server: funzione `trend` (VODcut), sempre dopo admin_api.panel_gate. settings_save, search_now, generate, consent e publish vogliono il
// codice degli ultimi 15 minuti (mfa_recent: la finestra del codice la apre call(), poi la richiesta si ripete una volta).
// Testi dal server (didascalie dei post di TikTok e Instagram, titoli, frasi, note di Claude): sempre con el() (nodi di testo), mai innerHTML;
// link esterni solo https, video e anteprime solo dallo storage del nostro progetto Supabase (SB_URL, già nella CSP).
(function () {
  'use strict';
  SUB['Trend di Studio'] = 'I video AI più visti, rifatti da Studio.';
  const FN = 'trend';

  const LANGS = [['it', 'Italiano'], ['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const SRC = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };
  const TOOL = { video: 'Video', foto: 'Foto' };
  // le tre scelte del modello (card_save { pick }, impostazione pick)
  const PICK = [['consigliato', 'Consigliato'], ['economico', 'Più economico'], ['qualita', 'Qualità più alta']];
  const PICK_L = Object.fromEntries(PICK);
  const FST = { nuovo: ['Nuovo', 'new'], in_analisi: ['Claude guarda', 'queued'], scartato: ['Scartato', 'no'], proposto: ['Proposto', 'done'], errore: ['Errore', 'bad'] };
  const RST = { in_corso: ['In corso', 'queued'], importa: ['Importo', 'queued'], fatta: ['Fatta', 'done'], errore: ['Errore', 'bad'] };
  const WHY = { a_mano: 'Tolta a mano', calo: 'Nessuno la rifaceva', troppe: 'Troppe schede online' };
  const PARAM = {
    aspect_ratio: 'Formato', duration: 'Durata', resolution: 'Risoluzione', quality: 'Qualità', image_size: 'Misura', size: 'Misura', style: 'Stile',
    fps: 'Fotogrammi al secondo', num_images: 'Quante', generate_audio: 'Audio', audio: 'Audio', enhance_prompt: 'Migliora la frase', prompt_optimizer: 'Migliora la frase',
    camera_fixed: 'Camera ferma', loop: 'In loop', output_format: 'Formato del file',
  };
  // limiti di Settings nel contratto (month_credits non ne ha uno: 0–1.000.000)
  const LIM = { every_days: [1, 14], days: [1, 30], per_tag: [5, 100], min_views: [0, 100000000], analyze_per_run: [1, 30], month_credits: [0, 1000000], month_cap_usd: [0, 500], max_online: [1, 30], keep_days: [3, 90] };
  const LAB = {
    every_days: 'Ogni quanti giorni', days: 'Post degli ultimi', per_tag: 'Risultati per hashtag', min_views: 'Visualizzazioni minime', analyze_per_run: 'Video che Claude guarda a ricerca',
    month_credits: 'Crediti al mese per i video', month_cap_usd: 'Spesa massima su Apify al mese', max_online: 'Schede online al massimo', keep_days: 'Dopo quanti giorni',
  };
  const NUMS = Object.keys(LIM);
  const ERR = {
    auth: 'Accesso scaduto: rientra nel pannello.', mfa_recent: 'Serve il codice a 6 cifre: riprova e scrivilo.', no_perm: 'Solo il proprietario.',
    not_ready: 'Trend non è ancora online.', fn_missing: 'Trend non è ancora online.', bad_input: 'Controlla i campi.', missing: 'Non c’è più: aggiorna i dati.',
    state: 'Nel frattempo è cambiata: aggiorna i dati.', apify_key: 'Manca APIFY_TOKEN nei Secrets di Supabase.', youtube_key: 'Manca YOUTUBE_API_KEY nei Secrets di Supabase.',
    ai_key: 'Manca ANTHROPIC_API_KEY nei Secrets di Supabase.', consent: 'Prima accetta l’avviso di Studio.', credits: 'Crediti finiti sull’account che genera.',
    month_credits: 'Crediti del mese finiti: alzali in Impostazioni.', gen_busy: 'Aspetta che finisca un video.', gen_refused: 'Studio non ha accettato il video.',
    gen_down: 'Studio non risponde. Riprova tra poco.', expired: 'Il video non c’è più: rifallo.', month_cap: 'Spesa di Apify del mese finita: alzala in Impostazioni.',
    busy: 'Una ricerca è già in corso.', server: 'Riprova tra poco.', timeout: 'Riprova tra poco.', net: 'Non riesco a raggiungere il server. Riprova.',
    apify_key_bad: 'Apify ha rifiutato la chiave: controlla APIFY_TOKEN.', youtube_key_bad: 'YouTube ha rifiutato la chiave: controlla YOUTUBE_API_KEY.',
    apify_credit: 'Credito di Apify finito.', apify_refused: 'Apify non ha accettato la ricerca. Riprova tra poco.', youtube_down: 'YouTube non risponde. Riprova tra poco.',
    model_off: 'Il modello ora non è disponibile: scegline un altro.', no_model: 'Nessun modello adatto per questa scelta: prendine uno da «Altro modello».',
  };
  // gen_error delle schede: codice del server, frase breve
  const GEN_ERR = Object.assign({}, ERR, { failed: 'Il video non è riuscito: riprova.', mark_failed: 'Il video non è riuscito: riprova.', result_check_down: 'Il controllo del risultato non risponde: riprova.' });
  const RUN_ERR = { apify_key: ERR.apify_key, youtube_key: ERR.youtube_key, apify_key_bad: 'Chiave di Apify rifiutata.', youtube_key_bad: 'Chiave di YouTube rifiutata.',
    apify_credit: ERR.apify_credit, month_cap: 'Spesa di Apify del mese finita.', busy: 'C’era già una ricerca in corso.', apify_refused: 'Apify non ha accettato la ricerca.',
    youtube_down: 'YouTube non rispondeva.', timeout: 'Ci ha messo troppo.', apify_failed: 'Apify non ha finito il lavoro.', 'apify_timed-out': 'Apify ci ha messo troppo.',
    apify_aborted: 'Ricerca fermata su Apify.', quota: 'Quota di YouTube del giorno finita.' };
  // search_now riuscita solo in parte: skipped ed errors, una riga breve per fonte
  const SKIP = { apify_key: 'Apify saltato: manca APIFY_TOKEN', youtube_key: 'YouTube saltato: manca YOUTUBE_API_KEY', apify_key_bad: 'Apify saltato: chiave rifiutata',
    youtube_key_bad: 'YouTube saltato: chiave rifiutata', apify_credit: 'Apify saltato: credito finito', month_cap: 'Apify saltato: spesa del mese finita',
    busy: 'Apify saltato: c’è già una ricerca', apify_refused: 'Apify non ha accettato la ricerca', youtube_down: 'YouTube non risponde' };
  const skipLine = (c) => SKIP[c] || (/^youtube/.test(String(c)) ? 'YouTube non riuscito' : 'Apify non riuscito');
  // chiavi: id dello stato, nome, segreto, cosa succede senza (null = facoltativa)
  const KEYS = [['apify', 'Apify', 'APIFY_TOKEN', 'TikTok e Instagram non si cercano.'], ['ai', 'Claude', 'ANTHROPIC_API_KEY', 'Claude non guarda i video.'],
    ['youtube', 'YouTube', 'YOUTUBE_API_KEY', null]];
  const TABS = [['prop', 'Da approvare'], ['online', 'Online'], ['vetrina', 'Vetrina'], ['rules', 'Impostazioni']];
  const EDIT = ['proposta', 'pronta'];

  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.trend.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.trend.' + k, v); } catch (e) { /* */ } };
  const T = S.trend = { tab: pref('tab', 'prop'), d: null, err: '', off: false, drafts: {}, open: {}, ff: 'all', note: '', rw: null, adv: false };
  let MAIN = null, poll = 0;
  const owner = () => !!ME && ME.role === 'owner';

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const usd = (n) => (n == null || isNaN(n) ? '—' : (+n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $');
  const views = (n) => { n = +n || 0; const f = (x) => x.toLocaleString('it-IT', { maximumFractionDigits: 1 }); return n >= 1e9 ? f(n / 1e9) + ' mld' : n >= 1e6 ? f(n / 1e6) + ' mln' : num(n); };
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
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
  const andList = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
  // confronto senza badare all'ordine delle chiavi
  const stable = (x) => (Array.isArray(x) ? '[' + x.map(stable).join(',') + ']'
    : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + stable(x[k])).join(',') + '}' : JSON.stringify(x === undefined ? null : x));
  const same = (a, b) => stable(a) === stable(b);
  const busy = () => !!document.querySelector('.modal-bg')
    || (MAIN && MAIN.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))
    || (MAIN && [...MAIN.querySelectorAll('video')].some((v) => !v.paused))
    || !!T.rw;   // impostazioni cambiate e non salvate: la pagina non si ridisegna da sola

  // interruttore del pannello (.tgl di yunoly.css)
  function tgl(label, on, disabled, change, sub) {
    const b = el('button', { class: 'tgl tn-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!on), disabled: disabled ? true : null,
      onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); change(v); } },
    el('span', null, label, sub ? el('small', null, sub) : null), el('i', { 'aria-hidden': 'true' }));
    return b;
  }
  // finestra del pannello: intestazione prima, riga dei pulsanti per ultima (yunoly.css le tiene ferme in alto e in basso)
  function win(label, cls) {
    const prev = document.activeElement;
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); try { if (prev && prev.isConnected) prev.focus(); } catch (e) { /* */ } };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) { e.preventDefault(); close(); } };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal tn-win ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title, ...extra) => el('div', { class: 'row tn-win-h' }, el('h2', { class: 'grow' }, title), ...extra, el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top };
  }
  const spin = () => el('i', { class: 'tn-spin', 'aria-hidden': 'true' });

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke(FN, { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let code = '', message = '', data = null;
      if (ctx && typeof ctx.json === 'function') {
        try { const j = await ctx.json(); data = j && typeof j === 'object' ? j : null; code = (j && typeof j.error === 'string' && j.error) || ''; message = (j && typeof j.message === 'string' && j.message) || ''; } catch (e) { /* */ }
      }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      if (gateOf(code)) code = code === 'mfa_recent' ? 'mfa_recent' : 'auth';
      const st = ctx && ctx.status;
      throw { code: code || (st === 404 ? 'fn_missing' : st === 401 ? 'auth' : st >= 500 ? 'server' : 'net'), message, data };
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
  const keysOk = () => D().keys || {};
  const modelOf = (id) => models().find((m) => m.id === id) || null;
  const titleOf = (c) => (c.titles && (c.titles.it || c.titles.en)) || 'Senza titolo';
  const cardOf = (id) => cards().find((x) => x.id === id) || null;
  function replaceCard(c) { const L = cards(), i = L.findIndex((x) => x.id === c.id); if (i >= 0) L[i] = c; else L.push(c); }
  const coversOn = () => +sets().month_credits > 0;
  const canGen = () => gen().consent !== false && coversOn();
  const noGenWhy = () => (gen().consent === false ? ERR.consent : 'Prima scegli i crediti del mese per i video.');
  // crediti del video con modello e parametri che si vedono (listino del server: crediti al secondo per risoluzione, come gen);
  // senza modifiche vale la stima del server. Il prezzo vero lo dà quote prima di creare.
  function estOf(c) {
    const m = modelOf(val(c, 'model_id')), p = val(c, 'params') || {};
    const rate = m && m.price ? m.price[String(p.resolution)] : null, d = Number(p.duration);
    if (typeof rate === 'number' && rate > 0 && d > 0) return Math.ceil(rate * d - 1e-9);
    return dirty(c) ? null : typeof c.credits === 'number' ? c.credits : null;
  }
  const cr = (n) => num(n) + (+n === 1 ? ' credito' : ' crediti');

  // bozze delle schede: restano mentre la pagina si ridisegna e quando chiudi la finestra senza salvare
  const dr = (id) => T.drafts[id] || {};
  const setDr = (id, k, v) => { (T.drafts[id] = T.drafts[id] || {})[k] = v; };
  const titlesOf = (c) => Object.fromEntries(LANGS.map(([k]) => [k, (c.titles && typeof c.titles[k] === 'string' && c.titles[k]) || '']));
  const base = (c, k) => (k === 'titles' ? titlesOf(c) : k === 'params' ? (c.params || {}) : c[k]);
  const val = (c, k) => { const d = dr(c.id); return k in d ? d[k] : base(c, k); };
  const changes = (c) => { const d = dr(c.id), out = {}; for (const k of Object.keys(d)) if (!same(d[k], base(c, k))) out[k] = d[k]; return out; };
  const dirty = (c) => Object.keys(changes(c)).length > 0;
  function prune() { for (const id of Object.keys(T.drafts)) { const c = cardOf(id); if (!c || !EDIT.includes(c.status)) delete T.drafts[id]; } }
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

  // mentre un video si genera, una ricerca lavora o Claude guarda un video, i dati si aggiornano da soli ogni 15 secondi
  // (non mentre scrivi, con una finestra aperta, con un video che gira o con impostazioni non salvate)
  const searching = () => (D().runs || []).some((r) => r.status === 'in_corso' || r.status === 'importa');
  const watching = () => (D().found || []).filter((f) => f.status === 'in_analisi').length;
  const live = () => !!T.d && (cards().some((c) => c.status === 'in_generazione') || vcards().some((c) => c.status === 'in_generazione') || gBusy() || searching() || watching() > 0);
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
    const P = { prop: propPane, online: onlinePane, vetrina: vetrinaPane, rules: rulesPane }[T.tab];
    // la vetrina ha il suo stato in alto: lo stato della ricerca del Trend lì confonderebbe
    if (T.tab === 'vetrina') rc(body, tabRow(), P()); else rc(body, hero(), setupBox(), tabRow(), P());
    tick();
  }
  function go(tab, then) {
    if (T.tab === 'rules' && tab !== 'rules') T.rw = null;   // uscendo dalle impostazioni le modifiche non salvate si lasciano
    T.tab = tab; keep('tab', tab); paint();
    if (then) then();
  }
  function tabRow() {
    const n = D().counts || {};
    const badge = { prop: (+n.proposta || 0) + (+n.pronta || 0), online: +n.online || 0, vetrina: vcards().filter((c) => c.status === 'pronta' || c.status === 'proposta').length };
    return el('div', { class: 'tn-tabs', role: 'group', 'aria-label': 'Scheda' },
      ...TABS.map(([k, l]) => el('button', { type: 'button', class: 'tn-tab', 'aria-pressed': String(T.tab === k), onclick: () => { if (T.tab !== k) go(k); } },
        l, badge[k] ? el('span', { class: 'tn-tab-n' }, num(badge[k])) : null)));
  }

  // ---- stato in alto: interruttore, ultima e prossima ricerca, «Cerca adesso», video e Apify del mese, cosa ha trovato
  function hero() {
    const d = D(), s = sets(), G = gen(), ap = d.apify || {}, n = d.counts || {};
    const on = !!s.on, every = +s.every_days || 0;
    const srcs = Object.keys(SRC).filter((k) => (s.sources || {})[k]).map((k) => SRC[k]);
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const sw = el('button', { class: 'tn-swb', type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': 'Ricerca da sola',
      onclick: () => run(sw, msg, async () => {
        const v = !on;
        if (v && !(await askOk('Cerca da solo ogni ' + num(every) + (every === 1 ? ' giorno' : ' giorni') + (srcs.length ? ' su ' + andList(srcs) : '')
          + '. Su Apify spende al massimo ' + usd(ap.month_cap_usd) + ' al mese.', { title: 'Accendere Trend?', ok: 'Accendi' }))) return;
        const r = await call('settings_save', { settings: { on: v } });
        if (T.d) T.d.settings = (r && r.settings) || Object.assign({}, s, { on: v });
        toast(v ? 'Trend acceso' : 'Trend spento'); paint();
      }) }, el('i', { 'aria-hidden': 'true' }));
    const goB = el('button', { class: 'btn', type: 'button', disabled: searching() ? true : null, onclick: () => run(goB, msg, async () => {
      T.note = '';
      const r = await call('search_now');
      T.note = [...new Set([...((r && r.skipped) || []), ...((r && r.errors) || [])])].map(skipLine).join(' · ');
      const bits = [r && r.runs ? num(r.runs) + (r.runs === 1 ? ' ricerca su Apify' : ' ricerche su Apify') : null, r && r.youtube != null ? num(r.youtube) + ' video da YouTube' : null].filter(Boolean);
      toast('Ricerca partita' + (bits.length ? ': ' + bits.join(', ') : ''));
      await reload();
    }) }, searching() ? 'Sto cercando…' : 'Cerca adesso');
    const w = watching();
    const line = searching() ? [el('span', { class: 'tn-busy' }, spin(), 'Sto cercando i video adesso')]
      : w ? [el('span', { class: 'tn-busy' }, spin(), 'Claude sta guardando ' + num(w) + ' video')] : [];
    if (on) line.push('Cerca da solo ogni ' + num(every) + (every === 1 ? ' giorno' : ' giorni') + (d.next_search ? ', la prossima volta ' + ahead(d.next_search) : ''));
    else line.push('Se lo accendi, cerca da solo ogni ' + num(every) + (every === 1 ? ' giorno' : ' giorni') + (srcs.length ? ' su ' + andList(srcs) : ''));
    line.push(d.last_search ? 'ultima ricerca ' + when(d.last_search) : 'ancora nessuna ricerca');
    const lineEl = el('p', { class: 'tn-hero-l' });
    line.forEach((x, i) => { if (i) lineEl.append(el('span', { class: 'tn-dotsep', 'aria-hidden': 'true' }, '·')); lineEl.append(typeof x === 'string' ? el('span', { class: 'tn-hl-p' }, x) : x); });
    // misure del mese
    const meter = (label, value, used, cap, extra) => el('div', { class: 'tn-m' }, el('span', { class: 'tn-m-l' }, label), el('b', null, value),
      cap > 0 ? el('span', { class: 'tn-bar' + (used >= cap * 0.8 ? ' warn' : ''), role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(cap), 'aria-valuenow': String(used) },
        el('i', { style: 'width:' + Math.min(100, Math.round(used / cap * 100)) + '%' })) : extra || null);
    const cov = coversOn()
      ? meter('Video del mese', num(G.month_used) + ' di ' + num(s.month_credits) + ' crediti', +G.month_used || 0, +s.month_credits || 0)
      : meter('Video del mese', 'Spenti', 0, 0, el('button', { class: 'tn-m-a', type: 'button', onclick: () => go('rules', () => focusRule('month_credits')) }, 'Scegli i crediti'));
    const apy = meter('Apify del mese', usd(ap.month_usd) + ' di ' + usd(ap.month_cap_usd), +ap.month_usd || 0, +ap.month_cap_usd || 0);
    const fnd = el('button', { class: 'tn-m tn-m-btn', type: 'button', onclick: () => foundWin() },
      el('span', { class: 'tn-m-l' }, 'Trovati in 7 giorni'), el('b', null, num(n.found_7d)), el('span', { class: 'tn-m-a' }, 'Vedi cosa ha trovato ›'));
    return el('section', { class: 'tn-hero' + (on ? ' on' : '') },
      el('div', { class: 'tn-hero-t' },
        sw,
        el('div', { class: 'tn-hero-i' }, el('b', null, on ? 'Trend è acceso' : 'Trend è spento'), lineEl),
        goB),
      T.note ? el('p', { class: 'tn-warn soft' }, T.note) : null,
      msg,
      el('div', { class: 'tn-meters' }, cov, apy, fnd));
  }

  // ---- prima di iniziare: i passi che mancano; sparisce quando quelli necessari sono fatti
  function setupBox() {
    const s = sets(), G = gen(), K = keysOk();
    const steps = [];
    const cOk = G.consent !== false;
    steps.push({ ok: cOk, need: true, t: 'Accetta l’avviso di Studio', sub: 'Serve per creare i video' + (G.email ? ' con l’account ' + G.email : '') + '.',
      act: cOk ? null : el('button', { class: 'btn sm primary', type: 'button', onclick: () => consentWin() }, 'Leggi e accetta') });
    const mOk = coversOn();
    let act = null;
    if (!mOk) {
      const i = el('input', { class: 'search tn-cr-i', type: 'number', inputmode: 'numeric', min: '1', max: String(LIM.month_credits[1]), step: '1', placeholder: 'Crediti', 'aria-label': LAB.month_credits });
      const m = el('span', { class: 'tn-err', role: 'alert' });
      const b = el('button', { class: 'btn sm primary', type: 'button', onclick: () => run(b, m, async () => {
        const n = Number(String(i.value).trim());
        if (!Number.isInteger(n) || n < 1 || n > LIM.month_credits[1]) { m.textContent = 'Scrivi un numero da 1 a ' + num(LIM.month_credits[1]) + '.'; i.focus(); return; }
        const r = await call('settings_save', { settings: { month_credits: n } });
        if (T.d) T.d.settings = (r && r.settings) || Object.assign({}, s, { month_credits: n });
        toast('Crediti salvati'); paint();
      }) }, 'Salva');
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') b.click(); });
      act = el('span', { class: 'tn-cr' }, i, b, m);
    }
    steps.push({ ok: mOk, need: true, t: 'Scegli i crediti del mese per i video', sub: 'I video si fermano quando finiscono. Si cambiano quando vuoi in Impostazioni.', act });
    for (const [k, name, secret, without] of KEYS) {
      if (without) steps.push({ ok: !!K[k], need: true, t: K[k] ? 'Chiave di ' + name : 'Metti ' + secret + ' nei Secrets di Supabase', sub: K[k] ? 'Pronta.' : 'Senza, ' + without.charAt(0).toLowerCase() + without.slice(1) });
      else steps.push({ ok: !!K[k], need: false, t: 'Chiave di ' + name + ' (facoltativa)', sub: K[k] ? 'Pronta.' : 'Metti ' + secret + ' nei Secrets di Supabase: senza, ' + name + ' si salta.' });
    }
    const need = steps.filter((x) => x.need);
    if (need.every((x) => x.ok)) return null;
    const done = need.filter((x) => x.ok).length;
    return el('section', { class: 'tn-setup' },
      el('div', { class: 'tn-setup-h' }, el('h2', null, 'Prima di iniziare'), el('span', null, num(done) + ' di ' + num(need.length) + ' fatti')),
      el('ol', { class: 'tn-steps' }, ...steps.map((x) => el('li', { class: x.ok ? 'ok' : x.need ? '' : 'opt' },
        el('span', { class: 'tn-mark', 'aria-hidden': 'true' }),
        el('div', { class: 'tn-step-i' }, el('b', null, x.t), el('small', null, x.sub)),
        x.act))));
  }
  function consentWin() {
    const G = gen(), w = win('Avviso di Studio', 'tn-win-s');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => {
      await call('consent'); w.close(); toast('Avviso accettato'); await reload();
    }) }, 'Accetto');
    rc(w.box, w.top('Avviso di Studio'),
      el('p', { class: 'tn-txt' }, G.consent_text || 'Per creare i video l’account che genera deve accettare l’avviso di Studio.'),
      G.email ? el('p', { class: 'tn-note' }, 'Account che genera: ' + G.email) : null,
      msg,
      el('div', { class: 'row tn-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), b));
    b.focus();
  }

  // ---- anteprima: video muto che parte al passaggio del mouse (o al tocco), oppure immagine; senza, un riquadro con la frase
  function ratioOf(c) {
    const m = /^(\d{1,2}):(\d{1,2})$/.exec(String((val(c, 'params') && val(c, 'params').aspect_ratio) || ''));
    return m && +m[1] > 0 && +m[2] > 0 ? m[1] + ' / ' + m[2] : '9 / 16';
  }
  function pv(c, o = {}) {
    const u = o.cover ? okMedia(c.cover_url) || okMedia(c.preview_url) : okMedia(c.preview_url) || okMedia(c.cover_url);
    const box = el('div', { class: 'tn-pv' + (o.small ? ' sm' : '') + (o.fill ? ' fill' : ''), style: o.fill || o.small ? null : 'aspect-ratio:' + ratioOf(c) });
    if (!u) {
      box.classList.add('empty');
      if (o.small) return box;
      if (c.status === 'in_generazione') box.append(el('span', { class: 'tn-pv-t' }, spin(), el('b', null, 'Sto creando il video…')));
      else box.append(el('span', { class: 'tn-pv-t' }, el('b', null, 'Video da creare'), o.fill && c.prompt ? el('span', null, short(c.prompt, 120)) : null));
      return box;
    }
    if (kindOf(u, c.preview_type) === 'video') {
      const v = el('video', { src: u, poster: okMedia(c.poster_url) || null, muted: true, loop: true, playsinline: true, preload: 'metadata', 'aria-label': 'Video di ' + titleOf(c) });
      v.muted = true;
      const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => { /* il browser può rifiutare: resta ferma */ }); };
      const stop = () => { v.pause(); try { v.currentTime = 0; } catch (e) { /* */ } };
      box.addEventListener('mouseenter', play);
      box.addEventListener('mouseleave', stop);
      if (!o.noClick) box.addEventListener('click', () => (v.paused ? play() : stop()));
      v.addEventListener('play', () => box.classList.add('on'));
      v.addEventListener('pause', () => box.classList.remove('on'));
      box.append(v, o.small ? null : el('span', { class: 'tn-play', 'aria-hidden': 'true' }));
      box.classList.add('vid');
    } else box.append(el('img', { src: u, alt: 'Anteprima di ' + titleOf(c), loading: 'lazy', referrerpolicy: 'no-referrer' }));
    return box;
  }
  const srcLine = (c) => [c.source ? SRC[c.source] || c.source : null, c.source_views != null ? views(c.source_views) + ' visualizzazioni' : null].filter(Boolean).join(' · ');
  // modello e crediti (le schede vecchie con una foto lo dicono)
  const modelLine = (c) => { const e = EDIT.includes(c.status) ? estOf(c) : null;
    return [c.tool && c.tool !== 'video' ? TOOL[c.tool] || c.tool : null, (modelOf(val(c, 'model_id')) || {}).name || c.model_name, e != null ? cr(e) : null,
      EDIT.includes(c.status) && c.pick && !dirty(c) ? PICK_L[c.pick] : null].filter(Boolean).join(' · '); };
  const secH = (t, n, sub) => el('div', { class: 'tn-sec-h' }, el('h2', { class: 'tn-h' }, t, n ? el('span', null, num(n)) : null), sub ? el('p', null, sub) : null);

  // ------------------------------------------------------------------ da approvare
  const GROUPS = [['pronta', 'Pronte da mettere online', 'Il video c’è: guardalo e mettilo in Studio.'],
    ['proposta', 'Da creare il video', 'Le ha scelte Claude dai video più visti, il modello lo sceglie il server per qualità e prezzo. Apri una scheda per cambiarli.'],
    ['in_generazione', 'Video in arrivo', 'Studio lo sta creando: si aggiorna da solo.']];
  function propPane() {
    const byDate = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));
    const groups = GROUPS.map(([st, t, sub]) => [t, sub, cards().filter((c) => c.status === st).sort(byDate)]).filter((g) => g[2].length);
    if (!groups.length) {
      return el('div', { class: 'tn-pane' }, el('section', { class: 'tn-empty' },
        el('b', null, 'Niente da approvare'),
        el('p', null, sets().on ? 'Le proposte arrivano dopo la prossima ricerca.' : 'Accendi Trend o premi «Cerca adesso»: le proposte arrivano dopo la ricerca.')));
    }
    return el('div', { class: 'tn-pane' }, ...groups.map(([t, sub, L]) => el('section', { class: 'tn-sec' }, secH(t, L.length, sub), el('div', { class: 'tn-grid' }, ...L.map(tile)))));
  }
  function tile(c) {
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const open = () => cardWin(c.id);
    let main;
    if (c.status === 'proposta') {
      main = el('button', { class: 'btn primary', type: 'button', disabled: canGen() ? null : true, title: canGen() ? null : noGenWhy(),
        onclick: () => run(main, msg, () => doGen(c, msg)) }, 'Crea il video');
    } else if (c.status === 'pronta') {
      main = el('button', { class: 'btn primary', type: 'button', onclick: () => run(main, msg, async () => {
        if (dirty(c)) { open(); return; }   // le modifiche non salvate si vedono e si salvano nella finestra
        await doPublish(c);
      }) }, 'Metti online');
    } else main = el('button', { class: 'btn', type: 'button', disabled: true }, spin(), 'Sto creando…');
    const cv = el('div', { class: 'tn-cv', onclick: open }, pv(c, { fill: true, noClick: true }),
      dirty(c) ? el('span', { class: 'tn-badge warn' }, 'Modifiche non salvate') : null,
      c.face_swap ? el('span', { class: 'tn-badge tn-badge-r' }, 'Volto') : null);
    return el('article', { class: 'tn-t', 'data-id': c.id },
      cv,
      el('div', { class: 'tn-tb' },
        el('button', { class: 'tn-tt', type: 'button', onclick: open }, titleOf(c)),
        el('p', { class: 'tn-meta' }, srcLine(c) || '—'),
        el('p', { class: 'tn-meta' }, modelLine(c)),
        c.gen_error ? el('p', { class: 'tn-gerr' }, GEN_ERR[c.gen_error] || 'Il video non è riuscito: riprova.') : null,
        msg,
        el('div', { class: 'tn-tf' }, main, el('button', { class: 'btn ghost', type: 'button', onclick: open }, c.status === 'in_generazione' ? 'Apri' : 'Modifica'))));
  }

  // ---- la scheda nella finestra: anteprima e fonte a sinistra, titolo, frase e modello a destra
  function cardWin(id) {
    const c0 = cardOf(id); if (!c0) return;
    const w = win(titleOf(c0), 'tn-win-c');
    const draw = () => {
      const c = cardOf(id);
      if (!c) { w.close(); return; }
      const edit = EDIT.includes(c.status), dis = edit ? null : true;
      const msg = el('p', { class: 'tn-err', role: 'alert' });
      const save = el('button', { class: 'btn', type: 'button', onclick: () => run(save, msg, async () => { if (await doSave(c, msg)) { paint(); draw(); } }) }, 'Salva');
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
        el('summary', null, 'Titolo nelle altre lingue'),
        el('div', { class: 'tn-langs-g' }, ...LANGS.slice(1).map(([k, l]) => el('label', { class: 'fld tn-fld' }, el('span', null, l), tInp(k, l)))));
      const prompt = el('textarea', { class: 'search tn-prompt', rows: '5', maxlength: '2000', 'aria-label': 'Frase per rifarlo', disabled: dis }, val(c, 'prompt') || '');
      prompt.addEventListener('input', () => { setDr(c.id, 'prompt', prompt.value); sync(); });
      // modello. Server nuovo: le scelte (c.options) con le tre etichette e i crediti, ogni scelta si salva subito (pickModel).
      // Server di prima (senza options): il menu dei modelli dello stesso strumento, salvato con «Salva».
      const opts = Array.isArray(c.options) ? c.options : null;
      const cur = val(c, 'model_id');
      const pbox = el('div', { class: 'tn-params' });
      const sbox = el('div', { class: 'tn-psw' });
      const estL = el('p', { class: 'tn-est', hidden: true });
      const paintEst = () => { const e = edit ? estOf(c) : null; estL.textContent = e != null ? 'Circa ' + cr(e) + ' · il prezzo esatto prima di creare' : ''; estL.hidden = e == null; };
      const onParam = (k, v) => { setDr(c.id, 'params', Object.assign(paramsFor(modelOf(val(c, 'model_id')), val(c, 'params')), { [k]: v })); sync(); paintEst(); };
      const paintParams = () => {
        const m = modelOf(val(c, 'model_id')), p = val(c, 'params') || {};
        if (!m) {
          rc(pbox, ...Object.entries(p).map(([k, v]) => el('label', { class: 'fld tn-fld' }, el('span', null, plabel(k)), el('span', { class: 'tn-ro' }, typeof v === 'boolean' ? (v ? 'Sì' : 'No') : pval(v, k)))));
          rc(sbox); paintEst(); return;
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
        paintEst();
      };
      let modelBox;
      if (opts) {
        const tagged = opts.filter((o) => Array.isArray(o.tags) && o.tags.length);
        const choice = (o) => {
          const on = o.model_id === cur;
          const b = el('button', { type: 'button', class: 'tn-mc', role: 'radio', 'aria-checked': String(on), disabled: dis,
            onclick: () => { if (on) return; run(b, msg, async () => { if (await pickModel(c, { pick: o.tags.includes('consigliato') ? 'consigliato' : o.tags[0] }, o)) draw(); }); } },
          el('span', { class: 'tn-mc-t' }, o.tags.map((t) => PICK_L[t] || t).join(' · ')),
          el('b', { class: 'tn-mc-n' }, o.name),
          el('small', null, [o.maker, cr(o.credits)].filter(Boolean).join(' · ')));
          return b;
        };
        const byCr = opts.slice().sort((a, b) => (+a.credits || 0) - (+b.credits || 0) || String(a.name).localeCompare(String(b.name)));
        const oOpts = byCr.map((o) => el('option', { value: o.model_id }, o.name + ' · ' + cr(o.credits) + (o.elo == null ? ' · senza voto' : '') + (o.dpa === false ? ' · senza DPA' : '')));
        if (cur && !opts.some((o) => o.model_id === cur)) oOpts.unshift(el('option', { value: cur }, (cur === c.model_id && c.model_name ? c.model_name : cur) + ' · non disponibile'));
        const osel = el('select', { class: 'search', 'aria-label': 'Altro modello', disabled: dis }, ...oOpts);
        osel.value = cur || '';
        osel.addEventListener('change', () => {
          const o = opts.find((x) => x.model_id === osel.value);
          if (!o || o.model_id === cur) { osel.value = cur || ''; return; }
          run(osel, msg, async () => { if (await pickModel(c, { model_id: o.model_id }, o)) draw(); else if (osel.isConnected) osel.value = cur || ''; });
        });
        const Q = D().quality;
        modelBox = [
          tagged.length ? el('div', { class: 'tn-mcs', role: 'radiogroup', 'aria-label': 'Modello' }, ...tagged.map(choice))
            : el('p', { class: 'tn-note' }, 'Nessun modello con un voto per questo video: scegline uno qui sotto.'),
          el('label', { class: 'fld tn-fld' }, el('span', null, 'Altro modello'), osel),
          Q && Q.src ? el('small', { class: 'tn-help' }, 'Qualità: ' + String(Q.src).replace(/\s*\(.*\)\s*$/, '') + (Q.date ? ' del ' + dshort(Q.date) : '') + ', più i voti e i «Rifai» di Studio.') : null,
        ];
      } else {
        // solo quelli dello stesso strumento; se il modello della scheda non è più acceso, resta in cima
        const ms = models().filter((m) => m.tool === c.tool);
        const mo = ms.map((m) => el('option', { value: m.id }, m.name + (m.maker ? ' · ' + m.maker : '')));
        if (cur && !ms.some((m) => m.id === cur)) mo.unshift(el('option', { value: cur }, (cur === c.model_id && c.model_name ? c.model_name : cur) + ' · non disponibile'));
        const msel = el('select', { class: 'search', 'aria-label': 'Modello', disabled: dis }, ...mo);
        msel.value = cur || '';
        msel.addEventListener('change', () => {
          const m = modelOf(msel.value);
          setDr(c.id, 'model_id', msel.value);
          if (m) { setDr(c.id, 'mode', m.mode); setDr(c.id, 'params', paramsFor(m, val(c, 'params'))); }
          paintParams(); sync();
        });
        modelBox = [el('label', { class: 'fld tn-fld' }, el('span', null, 'Modello'), msel)];
      }
      paintParams();
      const face = tgl('Si può mettere il proprio volto', val(c, 'face_swap'), !edit, (on) => { setDr(c.id, 'face_swap', on); sync(); }, 'In Studio, chi rifà il video può usare la sua faccia');
      // stato del video
      const genInfo = c.status === 'in_generazione' ? 'Studio sta creando il video' + (c.gen_credits ? ' · ' + num(c.gen_credits) + ' crediti' : '')
        : c.status === 'pronta' ? 'Video creato ' + (c.generated_at ? when(c.generated_at) : '') + (c.gen_credits ? ' · ' + num(c.gen_credits) + ' crediti' : '') : '';
      // pulsanti
      const genB = edit ? el('button', { class: 'btn' + (c.status === 'proposta' ? ' primary' : ''), type: 'button', disabled: canGen() ? null : true, title: canGen() ? null : noGenWhy(),
        onclick: () => run(genB, msg, async () => { if (await doGen(c, msg, draw)) w.close(); }) }, c.status === 'pronta' ? 'Rifai il video' : 'Crea il video') : null;
      const pubB = c.status === 'pronta' ? el('button', { class: 'btn primary', type: 'button', onclick: () => run(pubB, msg, async () => {
        if (dirty(c)) { msg.textContent = 'Prima salva le modifiche.'; return; }
        if (await doPublish(c)) w.close();
      }) }, 'Metti online') : null;
      const discB = edit ? el('button', { class: 'btn ghost tn-dtxt', type: 'button', onclick: () => run(discB, msg, async () => { if (await doDiscard(c)) w.close(); }) }, 'Scarta') : null;
      sync();
      const sec = (t, ...kids) => el('section', { class: 'tn-ws' }, el('h3', null, t), ...kids);
      rc(w.box,
        w.top(titleOf(c), el('span', { class: 'pill ' + ({ proposta: 'new', in_generazione: 'queued', pronta: 'done' }[c.status] || 'no') },
          { proposta: 'Da creare il video', in_generazione: 'Video in arrivo', pronta: 'Pronta' }[c.status] || c.status)),
        el('div', { class: 'tn-wb' },
          el('div', { class: 'tn-wl' },
            pv(c),
            genInfo ? el('p', { class: 'tn-note' }, genInfo) : null,
            c.gen_error ? el('p', { class: 'tn-gerr' }, GEN_ERR[c.gen_error] || 'Il video non è riuscito: riprova.') : null,
            el('div', { class: 'tn-src' }, el('span', { class: 'tn-m-l' }, 'Video originale'), el('b', null, srcLine(c) || '—'), extA('Vedi l’originale', c.source_url)),
            c.note ? el('div', { class: 'tn-why' }, el('span', { class: 'tn-m-l' }, 'Perché l’ha scelto Claude'), el('p', null, c.note)) : null),
          el('div', { class: 'tn-wr' },
            sec('Titolo', it, langs),
            sec('Frase per rifarlo', prompt, el('small', { class: 'tn-help' }, 'Da qui nascono il video e il «Rifai» di Studio.')),
            sec('Come si crea', ...modelBox, el('div', { class: 'tn-pgrid' }, pbox),
              el('div', { class: 'tn-sws' }, sbox, face), estL))),
        el('div', { class: 'row tn-win-f' }, msg, discB, el('span', { class: 'grow' }), edit ? save : el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi'), genB, pubB));
    };
    draw();
  }

  // salva solo i campi cambiati; restituisce la scheda nuova (o false se manca qualcosa)
  async function doSave(c, msg) {
    const ch = changes(c);
    if (!Object.keys(ch).length) return c;
    const say = (t) => { if (msg && msg.isConnected) msg.textContent = t; else toast(t); };
    if ('titles' in ch) {
      const t = {}; for (const [k] of LANGS) t[k] = String(ch.titles[k] || '').trim();
      if (!t.it) { say('Scrivi il titolo in italiano.'); return false; }
      ch.titles = t;
    }
    if ('prompt' in ch) { ch.prompt = String(ch.prompt || '').trim(); if (!ch.prompt) { say('Scrivi la frase.'); return false; } if (ch.prompt.length < 20) { say('La frase deve avere almeno 20 caratteri.'); return false; } }
    const was = c.status;
    const r = await call('card_save', Object.assign({ id: c.id }, ch));
    delete T.drafts[c.id];
    const nc = r && r.card && r.card.id ? r.card : null;
    if (nc) replaceCard(nc);
    toast(was === 'pronta' && nc && nc.status === 'proposta' ? 'Salvato: il video va rifatto' : 'Salvato');
    return nc || c;
  }
  // scelta del modello dalla finestra: si salva subito (il server ricalcola modello e parametri per questa scheda);
  // titolo e frase non salvati restano nella bozza, i parametri cambiati a mano no (valgono per il modello di prima)
  async function pickModel(c, body, o) {
    if (o && o.dpa === false && !(await askOk('Per questo modello fal non ha ancora il DPA.', { title: 'Usare ' + short(o.name, 40) + '?', ok: 'Usalo' }))) return false;
    if (c.status === 'pronta' && !(await askOk('Il video di adesso non vale più: va rifatto con il modello nuovo.', { title: 'Cambiare modello?', ok: 'Cambia modello' }))) return false;
    const r = await call('card_save', Object.assign({ id: c.id }, body));
    const d = T.drafts[c.id];
    if (d) { delete d.model_id; delete d.params; delete d.mode; if (!Object.keys(d).length) delete T.drafts[c.id]; }
    const nc = r && r.card && r.card.id ? r.card : null;
    if (nc) replaceCard(nc);
    toast(c.status === 'pronta' && nc && nc.status === 'proposta' ? 'Modello cambiato: il video va rifatto' : 'Modello: ' + ((nc && nc.model_name) || (o && o.name) || ''));
    paint();
    return true;
  }
  // true quando il video è partito
  async function doGen(c, msg, redraw) {
    const say = (t) => { if (msg && msg.isConnected) msg.textContent = t; else toast(t); };
    if (dirty(c)) {   // prima si salva quello che si vede: il video nasce dalla frase salvata
      const nc = await doSave(c, msg);
      if (!nc) return false;
      c = nc; paint(); if (redraw) redraw();
    }
    const q = await call('quote', { id: c.id });
    if (q && q.ready === false) { say(ERR.model_off); return false; }
    if (q && q.consent === false) { T.d.gen = Object.assign({}, gen(), { consent: false }); paint(); toast(ERR.consent); return false; }
    const cr = +(q && q.credits) || 0, left = q && q.month_left != null ? +q.month_left : null;
    if (left != null && left < cr) { say(ERR.month_credits); return false; }
    if (!(await askOk(num(cr) + ' crediti dall’account che genera.' + (left != null ? ' Questo mese ne restano ' + num(left) + ' per i video.' : ''),
      { title: c.status === 'pronta' ? 'Rifare il video?' : 'Creare il video?', ok: 'Crea · ' + num(cr) + ' crediti' }))) return false;
    await call('generate', { id: c.id });
    toast('Studio sta creando il video');
    await reload();
    return true;
  }
  async function doPublish(c) {
    if (!(await askOk('Compare subito in Studio › Trend per tutti.', { title: 'Mettere online «' + short(titleOf(c), 60) + '»?', ok: 'Metti online' }))) return false;
    await call('publish', { id: c.id });
    toast('Online in Studio'); await reload();
    return true;
  }
  async function doDiscard(c) {
    if (!(await askOk('Esce dalle proposte e non torna.', { title: 'Scartare «' + short(titleOf(c), 60) + '»?', ok: 'Scarta', danger: true }))) return false;
    await call('discard', { id: c.id });
    delete T.drafts[c.id];
    toast('Scartata'); await reload();
    return true;
  }

  // ------------------------------------------------------------------ online
  const byRemoved = (a, b) => String(b.removed_at || b.created_at || '').localeCompare(String(a.removed_at || a.created_at || ''));
  function onlinePane() {
    const on = cards().filter((c) => c.status === 'online');   // già nell'ordine della classifica
    const gone = cards().filter((c) => c.status === 'tolta').sort(byRemoved);
    const disc = cards().filter((c) => c.status === 'scartata').sort(byRemoved);
    const fold = (key, t, n, ...kids) => el('details', { class: 'tn-fold', open: T.open['_' + key] ? true : null, ontoggle: (e) => { T.open['_' + key] = e.currentTarget.open; } },
      el('summary', null, el('span', null, t), el('span', { class: 'tn-fold-n' }, num(n))), ...kids);
    return el('div', { class: 'tn-pane' },
      on.length ? el('section', { class: 'tn-sec' }, secH('In Studio › Trend', on.length, 'In quest’ordine. Si ordinano da sole: sale chi viene rifatto di più. Puoi fissarne una a un posto.'),
        el('div', { class: 'tn-grid' }, ...on.map(onTile)))
        : el('section', { class: 'tn-empty' }, el('b', null, 'Niente online'), el('p', null, 'Le schede che metti online compaiono qui, nell’ordine di Studio › Trend.')),
      gone.length ? fold('gone', 'Tolte negli ultimi 30 giorni', gone.length, el('div', { class: 'tn-rows' }, ...gone.map(goneRow))) : null,
      disc.length ? fold('disc', 'Scartate', disc.length, el('div', { class: 'tn-rows' }, ...disc.map((c) => el('div', { class: 'tn-row tn-row-d' },
        el('div', { class: 'tn-main' }, el('b', null, titleOf(c))), el('small', { class: 'tn-when' }, dshort(c.removed_at || c.created_at)))))) : null);
  }
  function onTile(c, i) {
    const act = (label, cls, fn) => { const b = el('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick: () => run(b, null, fn) }, label); return b; };
    const pinB = c.position
      ? act('Sblocca', '', async () => { await call('pin', { id: c.id, position: null }); toast('Torna nella classifica'); await reload(); })
      : act('Fissa', '', async () => pinWin(c, i + 1));
    const out = act('Togli', 'ghost tn-dtxt', async () => {
      if (!(await askOk('Esce subito da Studio. Per 30 giorni la rimetti online da qui.', { title: 'Togliere «' + short(titleOf(c), 60) + '»?', ok: 'Togli', danger: true }))) return;
      await call('remove', { id: c.id }); toast('Tolta'); await reload();
    });
    return el('article', { class: 'tn-t tn-t-on', 'data-id': c.id },
      el('div', { class: 'tn-cv' }, pv(c, { fill: true, cover: true }),
        el('span', { class: 'tn-rank' }, String(i + 1)),
        c.position ? el('span', { class: 'tn-badge tn-badge-r' }, 'Fissata') : null),
      el('div', { class: 'tn-tb' },
        el('b', { class: 'tn-tt' }, titleOf(c)),
        el('p', { class: 'tn-meta' }, 'Rifatto ' + num(c.remakes_7) + (+c.remakes_7 === 1 ? ' volta' : ' volte') + ' in 7 giorni'),
        el('p', { class: 'tn-meta' }, num(c.remakes) + ' in tutto' + (c.online_at ? ' · online da ' + since(c.online_at) : '')),
        el('div', { class: 'tn-tf' }, pinB, out)));
  }
  function pinWin(c, rank) {
    const w = win('Fissa a un posto', 'tn-win-s');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const pos = el('input', { class: 'search tn-pos', type: 'number', min: '1', max: '30', step: '1', inputmode: 'numeric', value: String(Math.min(30, rank)), 'aria-label': 'Posto' });
    const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => {
      const n = Number(pos.value);
      if (!Number.isInteger(n) || n < 1 || n > 30) { msg.textContent = 'Scrivi un posto da 1 a 30.'; pos.focus(); return; }
      await call('pin', { id: c.id, position: n }); w.close(); toast('Fissata al ' + n + '° posto'); await reload();
    }) }, 'Fissa');
    pos.addEventListener('keydown', (e) => { if (e.key === 'Enter') b.click(); });
    rc(w.box, w.top('Fissa «' + short(titleOf(c), 40) + '»'),
      el('p', { class: 'tn-txt' }, 'Resta in quel posto finché non la sblocchi. Le altre si ordinano da sole intorno.'),
      el('label', { class: 'fld tn-fld tn-pos-f' }, el('span', null, 'Posto in Studio › Trend'), el('span', { class: 'tn-num' }, pos, el('small', null, 'da 1 a 30'))),
      msg,
      el('div', { class: 'row tn-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), b));
    pos.focus(); pos.select();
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

  // ------------------------------------------------------------------ vetrina degli Strumenti (23 dic 2026)
  // Emanuele: «lì in strumenti, ci devono sempre essere i modelli più aggiornati, con un video fatto da quel modello… dovranno farlo in
  // automatico». Il giro della funzione trend propone i modelli video più nuovi, crea i video e li mette nella Home di Studio, se gli
  // interruttori sono accesi. Server: op show_* (show_settings_save, show_generate e show_publish col codice degli ultimi 15 minuti).
  const V = () => D().vetrina;
  const vcards = () => (V() && V().cards) || [];
  const vsets = () => (V() && V().settings) || {};
  const vById = (id) => vcards().find((x) => x.id === id) || null;
  const VWHY = { a_mano: 'Tolta a mano', sostituita: 'Sostituita da un modello più nuovo', modello_spento: 'Modello spento' };
  // per pv(): il nome del modello fa da titolo, la frase mostrata è quella in italiano (al modello va quella in inglese)
  const vt = (c) => Object.assign({}, c, { titles: { it: c.model_name || c.model_id }, prompt: (c.prompts && c.prompts.it) || c.prompt });
  const vName = (c) => c.model_name || c.model_id;
  const VCRED = 'Crediti del mese della vetrina finiti: alzali qui sopra.';
  const VGEN_ERR = Object.assign({}, GEN_ERR, { month_credits: VCRED });
  async function vSave(patch, okMsg) {
    const r = await call('show_settings_save', { settings: patch });
    if (T.d && T.d.vetrina) T.d.vetrina.settings = (r && r.settings) || Object.assign({}, vsets(), patch);
    if (okMsg) toast(okMsg);
    paint();
  }
  function vHero() {
    const v = V(), s = vsets(), G = gen();
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const sw = (label, sub, k, ask) => {
      const b = tgl(label, !!s[k], false, (on) => run(null, msg, async () => {
        if (on && ask && !(await askOk(ask, { title: label + '?', ok: 'Accendi' }))) { b.setAttribute('aria-checked', 'false'); return; }
        try { await vSave({ [k]: on }, on ? 'Acceso' : 'Spento'); } catch (e) { b.setAttribute('aria-checked', String(!on)); throw e; }
      }), sub);
      return b;
    };
    const ref = el('button', { class: 'btn', type: 'button', onclick: () => run(ref, msg, async () => {
      const r = await call('show_refresh');
      const n = (r && r.proposed && r.proposed.length) || 0, back = (r && r.revived) || 0;
      toast(n ? 'Proposti: ' + r.proposed.join(', ') : back ? 'Rimessi online: ' + num(back) : 'Niente di nuovo');
      await reload();
    }) }, 'Controlla adesso');
    // crediti del mese della vetrina (separati da quelli del Trend)
    const cIn = el('input', { class: 'search tn-cr-i', type: 'number', inputmode: 'numeric', min: '0', max: String(LIM.month_credits[1]), step: '1', value: String(+s.month_credits || 0), 'aria-label': 'Crediti al mese per la vetrina' });
    const cB = el('button', { class: 'btn sm', type: 'button', onclick: () => run(cB, msg, async () => {
      const n = Number(String(cIn.value).trim());
      if (!Number.isInteger(n) || n < 0 || n > LIM.month_credits[1]) { msg.textContent = 'Scrivi un numero da 0 a ' + num(LIM.month_credits[1]) + '.'; cIn.focus(); return; }
      await vSave({ month_credits: n }, 'Crediti salvati');
    }) }, 'Salva');
    cIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') cB.click(); });
    const used = +v.month_used || 0, cap = +s.month_credits || 0;
    const sel = (label, k, list) => {
      const x = el('select', { class: 'search tn-vsel', 'aria-label': label }, ...list.map(([val, l]) => el('option', { value: String(val), selected: String(s[k]) === String(val) ? true : null }, l)));
      x.addEventListener('change', () => run(x, msg, () => vSave({ [k]: Number(x.value) }, 'Salvato')));
      return el('label', { class: 'tn-m' }, el('span', { class: 'tn-m-l' }, label), x);
    };
    return el('section', { class: 'tn-hero tn-vhero' },
      el('div', { class: 'tn-hero-t' },
        el('div', { class: 'tn-hero-i' }, el('b', null, 'Vetrina degli Strumenti'),
          el('p', { class: 'tn-hero-l' }, el('span', { class: 'tn-hl-p' }, 'I modelli video più nuovi nella Home di Studio, ognuno col suo video'),
            el('span', { class: 'tn-dotsep', 'aria-hidden': 'true' }, '·'), el('span', { class: 'tn-hl-p' }, v.checked_at ? 'ultimo controllo ' + when(v.checked_at) : 'mai controllata'))),
        ref),
      el('div', { class: 'tn-vsw' },
        sw('Proponi da solo i modelli nuovi', 'Non spende niente', 'on'),
        sw('Crea i video da solo', 'Dentro i crediti del mese', 'auto_gen', 'Crea da solo il video di ogni modello nuovo, finché ci sono crediti del mese.'),
        sw('Mettili online da solo', 'Senza che tu li guardi', 'auto_online', 'I video pronti vanno subito nella Home di Studio, senza che tu li guardi prima.')),
      G.consent === false ? el('p', { class: 'tn-warn soft' }, 'Per creare i video serve l’avviso di Studio. ', el('button', { class: 'tn-m-a', type: 'button', onclick: () => consentWin() }, 'Leggi e accetta')) : null,
      s.auto_gen && !cap ? el('p', { class: 'tn-warn soft' }, 'I video da soli partono quando scegli i crediti del mese.') : null,
      msg,
      el('div', { class: 'tn-meters' },
        el('div', { class: 'tn-m' }, el('span', { class: 'tn-m-l' }, 'Crediti del mese'), el('b', null, cap ? num(used) + ' di ' + num(cap) : 'Spenti'),
          el('span', { class: 'tn-cr' }, cIn, cB)),
        sel('Schede nella Home', 'max_online', Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)])),
        sel('Risoluzione dei video', 'res', [[720, '720p'], [1080, '1080p']])));
  }
  async function vGen(c, msg) {
    const q = await call('show_quote', { id: c.id });
    if (q && q.ready === false) { msg.textContent = ERR.model_off; return; }
    if (q && q.consent === false) { T.d.gen = Object.assign({}, gen(), { consent: false }); paint(); toast(ERR.consent); return; }
    const n = +(q && q.credits) || 0, left = q && q.month_left != null ? +q.month_left : null;
    if (left != null && left < n) { msg.textContent = VCRED; return; }
    if (!(await askOk(num(n) + ' crediti dall’account che genera.' + (left != null ? ' Questo mese ne restano ' + num(left) + ' per la vetrina.' : ''),
      { title: (c.status === 'pronta' ? 'Rifare il video di ' : 'Creare il video di ') + vName(c) + '?', ok: 'Crea · ' + num(n) + ' crediti' }))) return;
    try { await call('show_generate', { id: c.id }); } catch (e) { if (e && e.code === 'month_credits') { msg.textContent = VCRED; return; } throw e; }
    toast('Studio sta creando il video'); await reload();
  }
  function fraseWin(c) {
    const w = win('Frase del video', 'tn-win-s');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    let pick = c.prompt_key || '';
    const list = el('div', { class: 'tn-vfr', role: 'radiogroup', 'aria-label': 'Frase' }, ...((V() && V().frasi) || []).map((f) => {
      const b = el('button', { type: 'button', class: 'tn-vfr-i', role: 'radio', 'aria-checked': String(f.key === pick), onclick: () => {
        pick = f.key; for (const x of list.children) x.setAttribute('aria-checked', String(x === b));
      } }, f.title ? el('b', { class: 'tn-vfr-t' }, f.title) : null, el('span', { class: f.title ? 'tn-vfr-d' : null }, f.it));
      return b;
    }));
    const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => {
      if (!pick || pick === c.prompt_key) { w.close(); return; }
      await call('show_save', { id: c.id, frase: pick }); w.close(); toast('Frase cambiata'); await reload();
    }) }, 'Usa questa');
    rc(w.box, w.top('Frase per ' + vName(c)),
      el('p', { class: 'tn-txt' }, 'Il modello riceve la frase in inglese, la Home la mostra nella lingua di chi guarda.'),
      list, msg,
      el('div', { class: 'row tn-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), b));
  }
  function vTile(c) {
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const btn = (label, cls, fn) => { const b = el('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick: () => run(b, msg, fn) }, label); return b; };
    const canV = gen().consent !== false && +vsets().month_credits > 0;
    let acts;
    if (c.status === 'proposta') {
      const g = btn('Crea il video', 'primary', () => vGen(c, msg));
      if (!canV) { g.disabled = true; g.title = gen().consent === false ? ERR.consent : 'Prima scegli i crediti del mese.'; }
      acts = [g, btn('Frase', 'ghost', async () => fraseWin(c))];
    } else if (c.status === 'pronta') {
      acts = [btn('Metti online', 'primary', async () => {
        if (!(await askOk('Compare subito negli Strumenti della Home di Studio, per tutti.', { title: 'Mettere online ' + vName(c) + '?', ok: 'Metti online' }))) return;
        await call('show_publish', { id: c.id }); toast('Online nella Home di Studio'); await reload();
      }), btn('Rifai', 'ghost', () => vGen(c, msg))];
    } else acts = [el('button', { class: 'btn', type: 'button', disabled: true }, spin(), 'Sto creando…')];
    if (c.status !== 'in_generazione') acts.push(btn('Scarta', 'ghost tn-dtxt', async () => {
      if (!(await askOk('Il modello non viene più proposto da solo. Puoi sempre aggiungerlo a mano.', { title: 'Scartare ' + vName(c) + '?', ok: 'Scarta', danger: true }))) return;
      await call('show_discard', { id: c.id }); toast('Scartata'); await reload();
    }));
    return el('article', { class: 'tn-t', 'data-id': c.id },
      el('div', { class: 'tn-cv' }, pv(vt(c), { fill: true }), c.origin === 'pannello' ? el('span', { class: 'tn-badge' }, 'A mano') : null),
      el('div', { class: 'tn-tb' },
        el('b', { class: 'tn-tt' }, vName(c)),
        el('p', { class: 'tn-meta' }, short(c.prompts && c.prompts.it || c.prompt, 90)),
        el('p', { class: 'tn-meta' }, [c.params && c.params.resolution, c.params && c.params.duration ? pval(c.params.duration, 'duration') : null, typeof c.credits === 'number' ? cr(c.credits) : null].filter(Boolean).join(' · ') || '—'),
        c.gen_error ? el('p', { class: 'tn-gerr' }, VGEN_ERR[c.gen_error] || 'Il video non è riuscito: riprova.') : null,
        msg,
        el('div', { class: 'tn-tf' }, ...acts)));
  }
  function vPinWin(c, rank) {
    const w = win('Fissa a un posto', 'tn-win-s');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const pos = el('input', { class: 'search tn-pos', type: 'number', min: '1', max: '12', step: '1', inputmode: 'numeric', value: String(Math.min(12, rank)), 'aria-label': 'Posto' });
    const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => {
      const n = Number(pos.value);
      if (!Number.isInteger(n) || n < 1 || n > 12) { msg.textContent = 'Scrivi un posto da 1 a 12.'; pos.focus(); return; }
      await call('show_pin', { id: c.id, position: n }); w.close(); toast('Fissata al ' + n + '° posto'); await reload();
    }) }, 'Fissa');
    pos.addEventListener('keydown', (e) => { if (e.key === 'Enter') b.click(); });
    rc(w.box, w.top('Fissa ' + vName(c)),
      el('p', { class: 'tn-txt' }, 'Resta in quel posto anche quando arrivano modelli più nuovi, finché non la sblocchi.'),
      el('label', { class: 'fld tn-fld tn-pos-f' }, el('span', null, fxOn() ? 'Posto nella vetrina' : 'Posto negli Strumenti'), el('span', { class: 'tn-num' }, pos, el('small', null, 'da 1 a 12'))),
      msg,
      el('div', { class: 'row tn-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), b));
    pos.focus(); pos.select();
  }
  function vOnTile(c, i, big) {
    const btn = (label, cls, fn) => { const b = el('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick: () => run(b, null, fn) }, label); return b; };
    const pinB = c.position
      ? btn('Sblocca', '', async () => { await call('show_pin', { id: c.id, position: null }); toast('Torna in ordine di novità'); await reload(); })
      : btn('Fissa', '', async () => vPinWin(c, i + 1));
    const out = btn('Togli', 'ghost tn-dtxt', async () => {
      if (!(await askOk('Esce subito dalla Home di Studio e non torna da sola.', { title: 'Togliere ' + vName(c) + '?', ok: 'Togli', danger: true }))) return;
      await call('show_remove', { id: c.id }); toast('Tolta'); await reload();
    });
    const fx = fxOn();
    return el('article', { class: 'tn-t tn-t-on', 'data-id': c.id, 'data-k': 'm:' + c.model_id },
      el('div', { class: 'tn-cv' }, pv(vt(c), { fill: true, cover: true }), fx ? el('span', { class: 'tn-fx-sh', 'aria-hidden': 'true' }) : null,
        fx ? twoTone(vName(c), 'm:' + c.model_id) : el('span', { class: 'tn-rank' }, String(i + 1)),
        big ? el('span', { class: 'tn-badge' }, 'Grande') : null,
        c.position ? el('span', { class: 'tn-badge tn-badge-r' }, 'Fissata') : null),
      el('div', { class: 'tn-tb' },
        el('b', { class: 'tn-tt' }, fx ? 'Vetrina · ' + vName(c) : vName(c)),
        el('p', { class: 'tn-meta' }, short(c.prompts && c.prompts.it || c.prompt, 90)),
        el('p', { class: 'tn-meta' }, c.online_at ? 'Online da ' + since(c.online_at) : '—'),
        el('div', { class: 'tn-tf' }, pinB, out, fx ? titleBtn('m:' + c.model_id, vName(c)) : null)));
  }

  // ------------------------------------------------------------------ tutte le schede degli Strumenti (23 dic 2026)
  // Emanuele: «devo poter vedere anche quelli che ci sono già attualmente in caso li voglio disattivare, voglio poter vedere tutti gli strumenti»;
  // poi «per i titoli principali farei un gioco di colori come fa pollo.ai, con il titolo di doppio colore, nel nostro caso blu e bianco… i vari
  // stili devono essere gestiti all'interno del pannello admin». Col server nuovo (`fixed` in show_state) la sezione mostra tutte le schede
  // nell'ordine di Studio: le fisse (FIXED di vetrina.ts) con Nascondi/Mostra (impostazione `hide`), e per ogni scheda le parti blu del titolo
  // (impostazione `blue`: chiave fissa o 'm:<modello>' → posizioni delle parti). titleParts e la regola di base sono le stesse di pages.js di
  // Studio e di vetrina.ts: se cambiano lì, cambiano qui.
  const fxOn = () => !!(V() && Array.isArray(V().fixed));
  // copertine dei video nuovi delle schede (24 dic); FX_OLD = quella di prima, finché Studio non pubblica la nuova
  const FX_IMG = { happywan: 'hw-ronin.jpg', clipping: 'clipping.jpg', muovi: 'mv-robot-balla.jpg', sostituisci: 'sw-androide.jpg', 'modifica-kling': 'ed-hover.jpg', 'modifica-grok': 'gk-notte.jpg', mcp: 'mcp.jpg' };
  // schede con la clip di Emanuele, fisse (24 dic: Clipping; MCP «quello rimane fisso»): niente «Grafica» né grafiche nuove
  const G_FIXED = ['clipping', 'mcp'];
  // nome della scheda come in Studio: dal 24 dic la scheda MCP si chiama MCP (prima «Nel tuo assistente», `title` del server)
  const fxName = (f) => (f.key === 'mcp' ? 'MCP' : f.title || f.name);
  const FX_OLD = { 'hw-ronin.jpg': 'hw-tram2.jpg', 'clipping.jpg': 'creator.jpg', 'mv-robot-balla.jpg': 'mv-cavaliere.jpg', 'sw-androide.jpg': 'hw-samurai.jpg', 'ed-hover.jpg': 'hw-auto.jpg', 'gk-notte.jpg': 'hw-eroe.jpg' };
  const FX_TOOL = { Crea: 'Video', MCP: 'Agenti AI' };
  const hidden = () => (vsets().hide || []);
  const titleParts = (s) => String(s).trim().split(/\s+/).filter(Boolean)
    .flatMap((w, i) => w.replace(/([a-z])([A-Z])/g, '$1\n$2').split('\n').map((x, j) => ({ x, sp: i > 0 && j === 0 })));
  const blueOf = (n, pick) => new Set(Array.isArray(pick) ? pick.filter((i) => i < n) : n > 1 ? [n - 1] : []);
  // titolo come nella Home di Studio: bianco, le parti scelte in blu (solo nodi di testo)
  function twoTone(text, key) {
    const ps = titleParts(text), on = blueOf(ps.length, (vsets().blue || {})[key]);
    return el('span', { class: 'tn-tt2', 'aria-hidden': 'true' }, ...ps.flatMap((p, i) => [p.sp ? ' ' : null, on.has(i) ? el('i', null, p.x) : p.x]));
  }
  function titleBtn(key, text) {
    const b = el('button', { class: 'btn ghost', type: 'button', onclick: () => titleWin(key, text) }, 'Titolo');
    return b;
  }
  function titleWin(key, text) {
    const w = win('Titolo', 'tn-win-s');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const ps = titleParts(text);
    const cur = (vsets().blue || {})[key];
    let on = blueOf(ps.length, cur), base = !Array.isArray(cur);
    const box = el('div', { class: 'tn-bt', role: 'group', 'aria-label': 'Parti del titolo' });
    const draw = () => rc(box, ...ps.flatMap((p, i) => [p.sp ? ' ' : null,
      el('button', { type: 'button', class: 'tn-bp', 'aria-pressed': String(on.has(i)), onclick: () => { if (on.has(i)) on.delete(i); else on.add(i); base = false; draw(); } }, p.x)]));
    draw();
    const def = el('button', { class: 'btn ghost', type: 'button', onclick: () => { on = blueOf(ps.length); base = true; draw(); } }, 'Come di base');
    const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => {
      const map = Object.assign({}, vsets().blue || {});
      if (base) delete map[key]; else map[key] = [...on].sort((x, y) => x - y);
      await vSave({ blue: map }, 'Titolo salvato'); w.close();
    }) }, 'Salva');
    rc(w.box, w.top('Titolo'),
      el('p', { class: 'tn-txt' }, 'Tocca le parti da fare blu.'),
      box, msg,
      el('div', { class: 'row tn-win-f' }, def, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), b));
    const first = box.querySelector('button'); if (first) first.focus();
  }
  function fxTile(f, big) {
    const off = hidden().includes(f.key), cov = fxCover(f.key), text = fxName(f), gl = gOn() && !G_FIXED.includes(f.key) ? gLine(f.key) : '';
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const tog = el('button', { class: 'btn' + (off ? ' primary' : ''), type: 'button', onclick: () => run(tog, msg, async () => {
      const h = new Set(hidden());
      if (off) h.delete(f.key);
      else {
        if (!(await askOk('Sparisce dalla Home di Studio per tutti. Il modello resta acceso nel resto di Studio.', { title: 'Nascondere ' + text + '?', ok: 'Nascondi' }))) return;
        h.add(f.key);
      }
      await vSave({ hide: [...h] }, off ? 'Di nuovo nella Home' : 'Nascosta');
    }) }, off ? 'Mostra' : 'Nascondi');
    return el('article', { class: 'tn-t tn-t-on tn-fx' + (off ? ' tn-t-off' : ''), 'data-k': f.key },
      el('div', { class: 'tn-cv tn-fx-cv' + (cov ? '' : ' mcp') },
        cov,
        el('span', { class: 'tn-fx-sh', 'aria-hidden': 'true' }), twoTone(text, f.key),
        off ? el('span', { class: 'tn-badge' }, 'Nascosta') : big ? el('span', { class: 'tn-badge' }, 'Grande') : null),
      el('div', { class: 'tn-tb' },
        el('b', { class: 'tn-tt' }, (FX_TOOL[f.tool] || f.tool) + (f.model_id && f.name !== f.tool ? ' · ' + f.name : '')),
        f.model_on === false ? el('p', { class: 'tn-gerr' }, 'Modello spento: Studio non la mostra') : el('p', { class: 'tn-meta' }, off ? 'Nascosta dalla Home' : 'Nella Home'),
        gl ? el('p', { class: 'tn-meta tn-gl' }, gl) : null,
        msg,
        el('div', { class: 'tn-tf' }, tog, titleBtn(f.key, text),
          // Clipping e MCP hanno le clip di Emanuele (24 dic): niente «Grafica» lì
          gOn() && !G_FIXED.includes(f.key) ? el('button', { class: 'btn ghost', type: 'button', onclick: () => gWin(f.key, text) }, 'Grafica') : null)));
  }
  // ------------------------------------------------------------------ ordine delle schede (24 dic 2026)
  // Emanuele: «vorrei poter decidere la posizione precisa di tutti i pannelli per decidere l'ordine di come lo voglio far vedere alle persone,
  // magari possiamo anche renderlo dinamico… se un utente ha messo in onboarding che non vuole fare clipping glielo mettiamo in basso».
  // Impostazione `order` (chiavi fisse, 'm:<modello>' per le schede della vetrina, 'vetrina' = il posto dove arrivano i modelli nuovi; vuoto = ORDER_DEF)
  // e `adapt` (chi ha risposto all'onboarding vede prima le schede di quello che vuole creare). Stessa regola di arrange() in pages.js di Studio e di
  // ORDER_DEF in vetrina.ts: se cambia lì, cambia qui. Si vede solo col server che conosce `order` (trend con l'ordine nelle impostazioni).
  const ORDER_DEF = ['happywan', 'clipping', 'vetrina', 'muovi', 'sostituisci', 'modifica-kling', 'modifica-grok', 'mcp'];
  const ordOn = () => fxOn() && Array.isArray(vsets().order);
  // tutte le schede (anche nascoste o col modello spento) nell'ordine di Studio, più il posto della vetrina (slot, prima delle schede della vetrina non elencate)
  function ordItems(order) {
    const v = V(), on = vcards().filter((c) => c.status === 'online' && c.model_id !== 'happywan');
    const base = [...v.fixed.filter((f) => f.top).map((f) => ({ k: f.key, f })), ...on.map((c) => ({ k: 'm:' + c.model_id, c })), ...v.fixed.filter((f) => !f.top).map((f) => ({ k: f.key, f }))];
    const ord = order && order.length ? order : ORDER_DEF;
    const at = new Map(ord.map((k, i) => [k, i]));
    const slot = at.has('vetrina') ? at.get('vetrina') : ord.length;
    return [{ k: 'vetrina', slot: true, j: -1 }, ...base.map((x, j) => Object.assign(x, { j }))]
      .map((x) => Object.assign(x, { i: x.slot ? slot : at.has(x.k) ? at.get(x.k) : x.c ? slot : ord.length + 1 }))
      .sort((a, b) => a.i - b.i || a.j - b.j);
  }
  const shows = (x) => !x.slot && !(x.f && (hidden().includes(x.f.key) || x.f.model_on === false));
  const bigKeys = (list) => new Set(list.filter(shows).slice(0, 2).map((x) => x.k));
  const ordName = (x) => (x.slot ? 'Modelli nuovi della vetrina' : x.f ? fxName(x.f) : vName(x.c));
  const GRIP = () => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'currentColor', 'aria-hidden': 'true' });
    for (const [cx, cy] of [[9, 6], [15, 6], [9, 12], [15, 12], [9, 18], [15, 18]]) s.append(svgEl('circle', { cx: String(cx), cy: String(cy), r: '1.6' }));
    return s; };
  const ARROW = (d) => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    s.append(svgEl('path', { d: d < 0 ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6' })); return s; };
  function adaptTgl(msg) {
    const b = tgl('Prima quello che vuole creare', !!vsets().adapt, false, (on) => run(null, msg, async () => {
      if (on && !(await askOk('Chi ha risposto all’onboarding vede prima le schede di quello che vuole creare. Gli altri le vedono nel tuo ordine.', { title: 'Ordine secondo l’onboarding?', ok: 'Accendi' }))) { b.setAttribute('aria-checked', 'false'); return; }
      try { await vSave({ adapt: on }, on ? 'Acceso' : 'Spento'); } catch (e) { b.setAttribute('aria-checked', String(!on)); throw e; }
    }), 'Secondo l’onboarding');
    return b;
  }
  function orderWin() {
    const w = win('Ordine delle schede', 'tn-win-o');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const live = el('p', { class: 'tn-sr', 'aria-live': 'polite' });
    let list = ordItems(vsets().order);
    const keys = (l) => l.map((x) => x.k).join('|');
    const start = keys(list), base = keys(ordItems([]));
    const box = el('ol', { class: 'tn-ord', 'aria-label': 'Schede in ordine' });
    const save = el('button', { class: 'btn primary', type: 'button', onclick: () => run(save, msg, async () => {
      await vSave({ order: keys(list) === base ? [] : list.map((x) => x.k) }, 'Ordine salvato'); w.close();
    }) }, 'Salva');
    const def = el('button', { class: 'btn ghost', type: 'button', onclick: () => { list = ordItems([]); draw(); live.textContent = 'Ordine di base'; } }, 'Come di base');
    const move = (k, d, focus) => {
      const i = list.findIndex((x) => x.k === k), j = i + d;
      if (i < 0 || j < 0 || j >= list.length) return;
      const [x] = list.splice(i, 1); list.splice(j, 0, x);
      draw();
      live.textContent = ordName(x) + ': posto ' + (j + 1) + ' di ' + list.length;
      if (focus) { const r = box.querySelector('.tn-or[data-k="' + CSS.escape(k) + '"]'); const bs = r ? [...r.querySelectorAll('.tn-or-a button')] : []; const b = bs[d < 0 ? 0 : 1]; (b && !b.disabled ? b : bs.find((y) => !y.disabled) || null)?.focus(); }
    };
    const sub = (x) => (x.slot ? 'Qui arrivano i modelli nuovi'
      : x.c ? 'Vetrina'
      : (FX_TOOL[x.f.tool] || x.f.tool) + (hidden().includes(x.f.key) ? ' · nascosta' : x.f.model_on === false ? ' · modello spento' : ''));
    const thumb = (x) => {
      if (x.slot) return el('span', { class: 'tn-or-i slot', 'aria-hidden': 'true' }, '+');
      if (x.c) return el('span', { class: 'tn-or-i', 'aria-hidden': 'true' }, pv(vt(x.c), { small: true, cover: true, noClick: true }));
      const cov = fxCover(x.f.key);
      return el('span', { class: 'tn-or-i' + (cov ? '' : ' mcp'), 'aria-hidden': 'true' }, cov);
    };
    // trascinare dalla maniglia (mouse, dito, penna): la riga si sposta mentre la porti, l'ordine si legge quando la lasci
    function drag(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const li = e.currentTarget.closest('.tn-or'); if (!li) return;
      e.preventDefault();
      // si ascolta tutta la pagina: spostare la riga nel documento fa perdere al browser la presa del puntatore sulla maniglia
      const pid = e.pointerId;
      li.classList.add('drag'); box.classList.add('dragging');
      const mv = (ev) => {
        if (ev.pointerId !== pid) return;
        const y = ev.clientY, mb = w.box.getBoundingClientRect();
        if (y < mb.top + 48) w.box.scrollTop -= 14; else if (y > mb.bottom - 48) w.box.scrollTop += 14;
        let before = null;
        for (const r of box.children) { if (r === li) continue; const b = r.getBoundingClientRect(); if (y < b.top + b.height / 2) { before = r; break; } }
        if (before ? li.nextElementSibling !== before : box.lastElementChild !== li) box.insertBefore(li, before);
      };
      const up = (ev) => {
        if (ev && ev.pointerId != null && ev.pointerId !== pid) return;
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); window.removeEventListener('blur', up);
        li.classList.remove('drag'); box.classList.remove('dragging');
        const by = new Map(list.map((x) => [x.k, x]));
        list = [...box.children].map((r) => by.get(r.dataset.k)).filter(Boolean);
        draw();
        const x = by.get(li.dataset.k), n = list.indexOf(x);
        if (x) live.textContent = ordName(x) + ': posto ' + (n + 1) + ' di ' + list.length;
      };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up); window.addEventListener('blur', up);
    }
    function draw() {
      const big = bigKeys(list);
      rc(box, ...list.map((x, i) => el('li', { class: 'tn-or' + (x.slot ? ' slot' : '') + (x.slot || shows(x) ? '' : ' off'), 'data-k': x.k },
        el('span', { class: 'tn-or-g', title: 'Trascina', onpointerdown: drag }, GRIP()),
        el('span', { class: 'tn-or-n num' }, String(i + 1)),
        thumb(x),
        el('span', { class: 'tn-or-t' }, el('b', null, ordName(x)), el('small', null, sub(x))),
        big.has(x.k) ? el('span', { class: 'tn-or-big' }, 'Grande') : null,
        el('span', { class: 'tn-or-a' },
          el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Sposta su: ' + ordName(x), disabled: i === 0 ? true : null, onclick: () => move(x.k, -1, true) }, ARROW(-1)),
          el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Sposta giù: ' + ordName(x), disabled: i === list.length - 1 ? true : null, onclick: () => move(x.k, 1, true) }, ARROW(1))))));
      save.disabled = keys(list) === start;
      def.disabled = keys(list) === base;
    }
    draw();
    rc(w.box, w.top('Ordine delle schede'),
      el('p', { class: 'tn-txt' }, 'Le prime due sono grandi, in alto.'),
      box, live, msg,
      el('div', { class: 'row tn-win-f' }, def, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), save));
    const first = box.querySelector('.tn-or-a button:not([disabled])'); if (first) first.focus();
  }
  // copertine delle schede fisse; il video di Clipping (24 dic) ha la sua copertina: finché Studio non la pubblica resta quella di prima
  const fxImg = (img) => el('img', { src: 'https://noonframe.com/studio/media/' + img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer',
    onerror: (e) => { const t = e.currentTarget; if (FX_OLD[img] && !t.dataset.old) { t.dataset.old = '1'; t.src = 'https://noonframe.com/studio/media/' + FX_OLD[img]; } } });

  // ------------------------------------------------------------------ grafiche delle schede (24 dic 2026)
  // Emanuele: «fai si che dal pannello admin posso rigenerare direttamente da la le grafiche, con dei prompt di base che mi crea l'agente… però
  // di tutte le schede (TRANNE CLIPPING)». Ogni scheda fissa ha la sua ricetta di passi (grafiche.ts della funzione trend: foto, video,
  // trasformazioni) con le frasi di base. Qui si cambiano le frasi, si genera (crediti del mese della vetrina, account di chi preme), si guardano
  // i risultati e si mette online: Studio li legge da public.studio_tools_get (`media`). Server: op tool_* (tool_start, tool_consent,
  // tool_publish e tool_remove col codice degli ultimi 15 minuti). `grafiche` null = manca la migrazione 20261224040000_studio_strumenti_grafiche;
  // senza `grafiche` (server di prima) il pulsante «Grafica» non c'è.
  const GMAIN = { happywan: 'hw-ronin', muovi: 'mv-robot-balla', sostituisci: 'sw-androide', 'modifica-kling': 'ed-hover', 'modifica-grok': 'gk-notte' };
  const gOn = () => !!V() && 'grafiche' in V();
  const GG = () => (V() && V().grafiche) || null;
  const gRows = () => (GG() && Array.isArray(GG().cards) ? GG().cards : []);
  const gOf = (k) => gRows().find((x) => x.card === k) || null;
  const gBusy = () => gRows().some((g) => g.open && g.open.status === 'in_corso');
  // copertina di una scheda fissa: quella della grafica online, se c'è (copertina del video, o il video fermo a 1 s), altrimenti il file di Studio
  function fxCover(key) {
    const g = gOf(key), m = g && g.online && g.online.media ? g.online.media[GMAIN[key]] : null;
    if (m && okMedia(m.poster)) return el('img', { src: m.poster, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    if (m && okMedia(m.src)) return el('video', { src: m.src + '#t=1', muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true' });
    return FX_IMG[key] ? fxImg(FX_IMG[key]) : null;
  }
  function gLine(key) {
    const g = gOf(key), o = g && g.open;
    if (o) return o.status === 'in_corso' ? 'Grafica nuova in lavorazione' : o.status === 'pronta' ? 'Grafica nuova pronta da guardare' : o.error ? 'Grafica nuova: un passo non è riuscito' : 'Grafica nuova in bozza';
    return g && g.online ? 'Grafica nuova online dal ' + dshort(g.online.online_at) : '';
  }
  const GST = { attesa: ['Da fare', 'no'], file: ['Preparo i file', 'queued'], in_corso: ['Sto creando', 'queued'], fatto: ['Fatto', 'done'], errore: ['Non riuscito', 'bad'] };
  const G_ERR = Object.assign({}, GEN_ERR, {
    month_credits: VCRED, price_changed: 'Il prezzo è cambiato: riprova.', state: 'Nel frattempo è cambiata: chiudi e riapri.',
    bad_inputs: 'I file di partenza non vanno bene: rifai il passo prima.', blocked: 'Il controllo di Studio ha fermato questo passo: cambia la frase.',
    refused: 'Studio non ha accettato questo passo: cambia la frase.', cancelled: 'Lavoro annullato: riprova.', missing: 'Il lavoro non c’è più: riprova.',
    copy: 'Non riesco a preparare il file: riprova.', file_check_down: 'Il controllo dei file non risponde: riprova.', file_bad_file: 'Il file del passo prima non si legge: rifai quel passo.',
    file_blocked: 'Il controllo di Studio ha fermato il file del passo prima: cambia quella frase.', file_minor: 'Il controllo di Studio ha fermato il file del passo prima: cambia quella frase.',
    file_expired: 'Il file di partenza è scaduto: riprova.', file_used: 'Il file di partenza è già stato usato: riprova.', file_missing: 'Il file di partenza non c’è più: riprova.',
  });
  const gErr = (c) => G_ERR[String(c || '')] || (String(c || '').startsWith('file_') ? 'Il file del passo prima non va bene: rifai quel passo.' : 'Questo passo non è riuscito: riprova.');
  // regole che il proprietario accetta per l'account che genera (le stesse di Studio: avviso di Studio e regole di Trasforma)
  const G_RULES = [
    ['studio-gen-2', 'Studio', ['Niente persone reali riconoscibili, nemmeno dalla voce, senza il loro permesso; niente minori, niente personaggi famosi o politici.',
      'Il risultato è creato dall’AI e porta dentro un’etichetta digitale che lo dice: non usarlo per ingannare o fare del male a qualcuno.',
      'Un controllo automatico con Claude, l’AI di Anthropic, legge il tuo testo per bloccare i contenuti vietati. Il risultato lo crea fal.ai, negli Stati Uniti, o il produttore del modello che scegli, anche fuori dall’UE. Ricevono solo il testo, senza il tuo nome né la tua email.']],
    ['studio-video-1', 'Trasforma', ['Usa solo video e foto tuoi, o che hai il diritto di usare. Qui i file di partenza sono i video e le foto appena fatti da Studio.',
      'Niente persone senza il loro permesso, niente minori, niente personaggi famosi o politici.',
      'Il risultato è creato dall’AI: non usarlo per ingannare o fare del male a qualcuno. Sostituisci persone mette sempre la scritta «Generato con AI».',
      'Un controllo automatico con Claude, l’AI di Anthropic, guarda alcuni fotogrammi per bloccare i contenuti vietati. Il video lo crea fal.ai, negli Stati Uniti, o il produttore del modello che scegli, anche fuori dall’UE (per esempio in Cina). Ricevono i file senza il tuo nome né la tua email e non li usano per addestrare i modelli.']],
  ];
  function gConsentWin(missing) {
    return new Promise((done) => {
      const w = win('Prima di generare', 'tn-win-s');
      const msg = el('p', { class: 'tn-err', role: 'alert' });
      const need = new Set(Array.isArray(missing) && missing.length ? missing : G_RULES.map((r) => r[0]));
      if (need.has('studio-persone-1')) need.add('studio-video-1');
      let ok = false;
      const b = el('button', { class: 'btn primary', type: 'button', onclick: () => run(b, msg, async () => { await call('tool_consent'); ok = true; w.close(); }) }, 'Accetto e continuo');
      const mo = new MutationObserver(() => { if (!w.box.isConnected) { mo.disconnect(); done(ok); } });
      mo.observe(document.body, { childList: true });
      rc(w.box, w.top('Prima di generare'),
        el('p', { class: 'tn-txt' }, 'Le grafiche si fanno col tuo account, come in Studio. Valgono queste regole.'),
        ...G_RULES.filter((r) => need.has(r[0])).map(([, t, L]) => el('div', { class: 'tn-gr' }, el('b', null, t), el('ul', null, ...L.map((x) => el('li', null, x))))),
        msg,
        el('div', { class: 'row tn-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), b));
      b.focus();
    });
  }
  // anteprima di un risultato (link firmati di un'ora dalla libreria di gen, o file pubblici della grafica online)
  function gMedia(url, poster, kind) {
    const u = okMedia(url); if (!u) return null;
    if (kind === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(u.split('?')[0])) return el('img', { class: 'tn-gm', src: u, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    return el('video', { class: 'tn-gm', src: u, poster: okMedia(poster) || null, controls: true, muted: true, loop: true, playsinline: true, preload: okMedia(poster) ? 'none' : 'metadata' });
  }
  function gWin(key, name) {
    const w = win('Grafica · ' + name, 'tn-win-g');
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const drafts = {};   // frasi scritte e non ancora salvate, per passo: restano mentre la finestra si ridisegna
    let timer = 0, gone = false;
    const mo = new MutationObserver(() => { if (!w.box.isConnected) { mo.disconnect(); gone = true; clearTimeout(timer); paint(); } });
    mo.observe(document.body, { childList: true });
    const setG = (g) => { if (g !== undefined && T.d && T.d.vetrina) T.d.vetrina.grafiche = g; };
    const act = async (op, body, again) => {
      try {
        const r = await call(op, Object.assign({ card: key }, body || {}));
        setG(r && r.grafiche);
      } catch (e) {
        if (e && e.code === 'consent') {
          if (!again && await gConsentWin(e.data && e.data.missing)) return act(op, body, true);
          if (again) throw { code: 'g_consent', message: 'Serve ancora l’ok alle regole: riprova.' };
          throw { code: 'g_consent', message: 'Senza l’ok alle regole non si genera.' };
        }
        if (e && e.code === 'month_credits') throw { code: 'g_credits', message: VCRED };
        throw e;
      }
    };
    const steps = () => { const g = gOf(key); return g ? g.steps : []; };
    const changed = () => Object.fromEntries(steps().filter((s) => s.slot in drafts && drafts[s.slot].trim() !== s.prompt).map((s) => [s.slot, drafts[s.slot].trim()]));
    async function saveDrafts() {
      const p = changed();
      if (!Object.keys(p).length) return;
      if (Object.values(p).some((t) => t.length < 3)) throw { code: 'bad_input', message: 'Ogni frase vuole almeno 3 caratteri.' };
      await act('tool_save', { prompts: p });
      for (const k of Object.keys(p)) delete drafts[k];
    }
    function draw() {
      if (gone) return;
      const all = GG();
      if (all === null) {
        rc(w.box, w.top('Grafica · ' + name), el('p', { class: 'tn-txt' }, 'Manca un passo sul database: la migrazione 20261224040000_studio_strumenti_grafiche.'),
          el('div', { class: 'row tn-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi')));
        return;
      }
      const g = gOf(key);
      if (!g) { w.close(); return; }
      const o = g.open, st = o ? o.status : '', run1 = st === 'in_corso';
      const L = g.steps, num1 = Object.fromEntries(L.map((s, i) => [s.slot, i + 1]));
      const left = L.filter((s) => !(s.run && s.run.status === 'fatto')).reduce((n, s) => n + (+s.about || 0), 0);
      const mLeft = +all.month_left || 0, mCap = +all.month_credits || 0;
      const head = o
        ? pill(st === 'in_corso' ? 'Sto creando' : st === 'pronta' ? 'Pronta' : o.error ? 'Da riprovare' : 'Bozza', st === 'in_corso' ? 'queued' : st === 'pronta' ? 'done' : o.error ? 'bad' : 'no')
        : null;
      const stepBox = (s) => {
        const r = s.run, rs = r ? r.status : 'attesa', [lab, cls] = GST[rs] || GST.attesa;
        const ta = el('textarea', { class: 'search tn-prompt tn-gp', rows: '4', maxlength: '2000', 'aria-label': 'Frase del passo ' + num1[s.slot], disabled: run1 ? true : null }, s.slot in drafts ? drafts[s.slot] : s.prompt);
        const baseL = el('span', { class: 'tn-gb' }, s.base && !(s.slot in drafts && drafts[s.slot].trim() !== s.prompt) ? 'Frase di base' : 'Frase cambiata');
        ta.addEventListener('input', () => { drafts[s.slot] = ta.value; baseL.textContent = ta.value.trim() === s.prompt && s.base ? 'Frase di base' : 'Frase cambiata'; paintFoot(); });
        const toBase = !s.base && !run1 ? el('button', { class: 'tn-m-a', type: 'button', onclick: () => run(null, msg, async () => { delete drafts[s.slot]; await act('tool_save', { prompts: { [s.slot]: null } }); draw(); }) }, 'Torna alla frase di base') : null;
        const redo = !run1 && r && (rs === 'fatto' || rs === 'errore') ? el('button', { class: 'btn sm', type: 'button', onclick: (e) => run(e.currentTarget, msg, async () => {
          const deps = L.filter((x) => x.needs.includes(s.slot)).map((x) => num1[x.slot]);
          const why1 = deps.length === 1 ? 'Si rifà anche il passo ' + deps[0] + ', che lo usa.' : deps.length ? 'Si rifanno anche i passi ' + andList(deps.map(String)) + ', che lo usano.' : 'Il risultato di adesso si perde.';
          if (rs === 'fatto' && !(await askOk(why1, { title: 'Rifare il passo ' + num1[s.slot] + '?', ok: 'Rifai' }))) return;
          await saveDrafts(); await act('tool_save', { redo: [s.slot] }); draw();
        }) }, rs === 'errore' ? 'Rifai da capo' : 'Rifai questo passo') : null;
        const media = r && rs === 'fatto' ? gMedia(r.url, r.poster, r.kind) : null;
        return el('section', { class: 'tn-gs' },
          el('div', { class: 'tn-gs-h' }, el('span', { class: 'tn-gs-n num' }, String(num1[s.slot])),
            el('div', { class: 'tn-gs-t' }, el('b', null, s.title), el('small', null, [s.model_name, 'circa ' + cr(s.about), s.needs.length ? 'usa ' + andList(s.needs.map((x) => 'il ' + num1[x])) : null].filter(Boolean).join(' · '))),
            pill(rs === 'in_corso' || rs === 'file' ? lab + '…' : lab, cls)),
          el('div', { class: 'tn-gs-b' + (media ? '' : ' nomedia') },
            media ? el('div', { class: 'tn-gs-m' }, media) : null,
            el('div', { class: 'tn-gs-f' }, ta, el('div', { class: 'tn-gs-l' }, baseL, toBase, el('span', { class: 'grow' }), redo),
              rs === 'errore' ? el('p', { class: 'tn-gerr' }, gErr(r.error)) : null)));
      };
      const foot = el('div', { class: 'row tn-win-f' });
      function paintFoot() {
        const dirtyP = Object.keys(changed()).length > 0;
        const kids = [];
        if (o && (st === 'bozza' || st === 'pronta')) kids.push(el('button', { class: 'btn ghost tn-dtxt', type: 'button', onclick: (e) => run(e.currentTarget, msg, async () => {
          if (!(await askOk('I risultati di questa grafica si perdono. Quella online resta.', { title: 'Scartare la grafica nuova?', ok: 'Scarta', danger: true }))) return;
          for (const k of Object.keys(drafts)) delete drafts[k];
          await act('tool_discard'); toast('Scartata'); draw();
        }) }, 'Scarta'));
        kids.push(el('span', { class: 'grow' }));
        if (!run1) kids.push(el('span', { class: 'tn-line' }, left ? 'Circa ' + cr(left) + ' · restano ' + num(mLeft) + ' del mese' : 'Restano ' + num(mLeft) + ' crediti del mese'));
        if (dirtyP && !run1) kids.push(el('button', { class: 'btn', type: 'button', onclick: (e) => run(e.currentTarget, msg, async () => { await saveDrafts(); toast('Frasi salvate'); draw(); }) }, 'Salva le frasi'));
        if (!run1 && st !== 'pronta' || (st === 'pronta' && dirtyP)) {
          const anyDone = L.some((s) => s.run && s.run.status === 'fatto'), anyBad = L.some((s) => s.run && s.run.status === 'errore');
          kids.push(el('button', { class: 'btn primary', type: 'button', disabled: mCap <= 0 ? true : null, onclick: (e) => run(e.currentTarget, msg, async () => {
            await saveDrafts();
            const need = (gOf(key).steps || []).filter((s) => !(s.run && s.run.status === 'fatto')).reduce((n, s) => n + (+s.about || 0), 0);
            if (need > (+GG().month_left || 0)) { msg.textContent = VCRED; return; }
            if (!(await askOk('Circa ' + cr(need) + ' dai crediti del mese della vetrina. Lavora da solo: puoi chiudere la finestra.', { title: anyBad ? 'Riprovare?' : anyDone ? 'Continuare la grafica?' : 'Generare la grafica?', ok: 'Genera' }))) return;
            await act('tool_start'); toast('Sto creando la grafica'); draw();
          }) }, anyBad ? 'Riprova' : anyDone ? 'Continua' : 'Genera'));
        }
        if (st === 'pronta' && !dirtyP) kids.push(el('button', { class: 'btn primary', type: 'button', onclick: (e) => run(e.currentTarget, msg, async () => {
          if (!(await askOk('La scheda della Home di Studio cambia subito, per tutti.', { title: 'Mettere online la grafica nuova?', ok: 'Metti online' }))) return;
          await act('tool_publish'); toast('Online nella Home di Studio'); draw();
        }) }, 'Metti online'));
        rc(foot, ...kids);
        foot.hidden = kids.length < 2;
      }
      paintFoot();
      const onl = g.online;
      const onMedia = onl ? Object.entries(onl.media || {}).map(([, m]) => gMedia(m && m.src, m && m.poster)).filter(Boolean) : [];
      const onBox = el('section', { class: 'tn-gon' },
        el('div', { class: 'tn-gon-t' }, el('b', null, onl ? 'Online: grafica nuova dal ' + dshort(onl.online_at) : 'Online: grafica di base'),
          onl ? el('button', { class: 'btn sm', type: 'button', onclick: (e) => run(e.currentTarget, msg, async () => {
            if (!(await askOk('La scheda torna coi video di sempre, per tutti.', { title: 'Tornare alla grafica di base?', ok: 'Torna a quella di base' }))) return;
            await act('tool_remove'); toast('Grafica di base'); draw();
          }) }, 'Torna a quella di base') : null),
        onMedia.length ? el('div', { class: 'tn-gon-m' }, ...onMedia) : null);
      const sc = w.box.scrollTop;
      rc(w.box, w.top('Grafica · ' + name, head),
        onBox,
        mCap <= 0 ? el('p', { class: 'tn-warn soft' }, 'Prima scegli i crediti del mese della vetrina, qui sopra.') : null,
        o && o.error && st === 'bozza' && !L.some((s) => s.run && s.run.status === 'errore') ? el('p', { class: 'tn-warn' }, gErr(o.error)) : null,
        run1 ? el('p', { class: 'tn-line' }, 'Lavora da solo: puoi chiudere la finestra. Si aggiorna da sola.') : null,
        el('div', { class: 'tn-gsl' }, ...L.map(stepBox)),
        msg, foot);
      w.box.scrollTop = sc;
      clearTimeout(timer);
      if (run1) wait();
    }
    function wait() {
      timer = setTimeout(async () => {
        if (gone) return;
        if (document.hidden || [...w.box.querySelectorAll('video')].some((v) => !v.paused)) { wait(); return; }
        try { const r = await call('tool_state'); setG(r && r.grafiche); } catch (e) { /* si riprova al giro dopo */ }
        draw();
      }, 8000);
    }
    draw();
    // all'apertura i dati più freschi (anteprime firmate di un'ora)
    call('tool_state').then((r) => { setG(r && r.grafiche); if (!(w.box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA')) draw(); }).catch(() => {});
  }
  function vetrinaPane() {
    const v = V();
    if (!v) return el('div', { class: 'tn-pane' }, el('section', { class: 'tn-empty' }, el('b', null, 'La vetrina non è ancora online'),
      el('p', null, 'Arriva con la migrazione della vetrina e la funzione trend nuova.')));
    const L = vcards();
    const on = L.filter((c) => c.status === 'online');
    const todo = ['pronta', 'proposta', 'in_generazione'].flatMap((st) => L.filter((c) => c.status === st));
    const gone = L.filter((c) => c.status === 'tolta' || c.status === 'scartata').sort(byRemoved);
    const busyM = new Set(L.filter((c) => ['proposta', 'in_generazione', 'pronta', 'online'].includes(c.status)).map((c) => c.model_id));
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const add = (id, b) => run(b, msg, async () => { await call('show_add', { model_id: id }); toast('Aggiunto'); await reload(); });
    const candRow = (m) => {
      const st = L.find((c) => c.model_id === m.model_id && ['online', 'proposta', 'in_generazione', 'pronta'].includes(c.status));
      const b = st ? null : el('button', { class: 'btn sm', type: 'button', onclick: () => add(m.model_id, b) }, 'Aggiungi');
      return el('div', { class: 'tn-row tn-row-d' },
        el('div', { class: 'tn-main' }, el('b', null, m.name), el('small', null, [m.maker, m.created_at ? 'nel catalogo dal ' + dshort(m.created_at) : null, typeof m.credits === 'number' ? cr(m.credits) : null].filter(Boolean).join(' · '))),
        el('div', { class: 'tn-racts' }, st ? pill(st.status === 'online' ? 'In Studio' : st.status === 'pronta' ? 'Pronto' : 'In lavorazione', st.status === 'online' ? 'done' : 'queued') : b));
    };
    // un altro modello a mano (anche quelli che la vetrina non sceglie da sola, come Muse Video 2)
    const others = (v.models || []).filter((m) => !busyM.has(m.id));
    const oSel = el('select', { class: 'search tn-vsel', 'aria-label': 'Un altro modello' }, el('option', { value: '' }, 'Un altro modello…'),
      ...others.map((m) => el('option', { value: m.id }, m.name + (m.dpa === false ? ' (senza DPA)' : ''))));
    const oB = el('button', { class: 'btn sm', type: 'button', onclick: () => { if (oSel.value) add(oSel.value, oB); } }, 'Aggiungi');
    const fold = (key, t, n, ...kids) => el('details', { class: 'tn-fold', open: T.open['_' + key] ? true : null, ontoggle: (e) => { T.open['_' + key] = e.currentTarget.open; } },
      el('summary', null, el('span', null, t), el('span', { class: 'tn-fold-n' }, num(n))), ...kids);
    return el('div', { class: 'tn-pane' },
      vHero(),
      fxOn() ? toolsSec(v, on)
        : on.length ? el('section', { class: 'tn-sec' }, secH('Nella Home di Studio', on.length, 'Prima le fissate, poi il modello più nuovo.'), el('div', { class: 'tn-grid' }, ...on.map(vOnTile)))
        : el('section', { class: 'tn-empty' }, el('b', null, 'Niente online'), el('p', null, 'Finché è vuota, la Home mostra le schede di sempre.')),
      todo.length ? el('section', { class: 'tn-sec' }, secH('Da fare', todo.length), el('div', { class: 'tn-grid' }, ...todo.map(vTile))) : null,
      el('section', { class: 'tn-sec' }, secH('Modelli più nuovi', 0, 'In ordine di arrivo nel catalogo. La vetrina prende i primi.'),
        el('div', { class: 'tn-rows' }, ...(v.candidates || []).map(candRow),
          el('div', { class: 'tn-row tn-row-d' }, el('div', { class: 'tn-main' }, oSel), el('div', { class: 'tn-racts' }, oB))), msg),
      gone.length ? fold('vgone', 'Tolte e scartate', gone.length, el('div', { class: 'tn-rows' }, ...gone.map(vGoneRow))) : null);
  }
  // la sezione degli Strumenti: col server dell'ordine le schede seguono `order` (le prime due visibili hanno «Grande»), «Cambia ordine» e l'interruttore dell'onboarding
  function toolsSec(v, on) {
    const n = v.fixed.filter((f) => !hidden().includes(f.key) && f.model_on !== false).length + on.length;
    if (!ordOn()) return el('section', { class: 'tn-sec' }, secH('Strumenti nella Home di Studio', n, 'Nell’ordine di Studio.'),
      el('div', { class: 'tn-grid' }, ...v.fixed.filter((f) => f.top).map((f) => fxTile(f)), ...on.map((c, i) => vOnTile(c, i)), ...v.fixed.filter((f) => !f.top).map((f) => fxTile(f))));
    const items = ordItems(vsets().order).filter((x) => !x.slot), big = bigKeys(items);
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    return el('section', { class: 'tn-sec' },
      el('div', { class: 'tn-sec-hx' }, secH('Strumenti nella Home di Studio', n, (vsets().order || []).length ? 'Nel tuo ordine.' : 'Nell’ordine di base.'),
        el('div', { class: 'tn-sec-a' }, adaptTgl(msg), el('button', { class: 'btn', type: 'button', onclick: orderWin }, 'Cambia ordine'))),
      msg,
      el('div', { class: 'tn-grid' }, ...items.map((x) => (x.f ? fxTile(x.f, big.has(x.k)) : vOnTile(x.c, on.indexOf(x.c), big.has(x.k))))));
  }
  function vGoneRow(c) {
    const b = c.status === 'tolta' && c.preview_url ? el('button', { class: 'btn sm', type: 'button', onclick: () => run(b, null, async () => {
      if (!(await askOk('Compare subito negli Strumenti della Home di Studio, per tutti.', { title: 'Rimettere online ' + vName(c) + '?', ok: 'Rimetti online' }))) return;
      await call('show_publish', { id: c.id }); toast('Di nuovo online'); await reload();
    }) }, 'Rimetti online') : null;
    return el('div', { class: 'tn-row tn-row-g' }, pv(vt(c), { small: true, cover: true }),
      el('div', { class: 'tn-main' }, el('b', null, vName(c)),
        el('small', null, [c.status === 'scartata' ? 'Scartata' : VWHY[c.removed_why] || 'Tolta', c.removed_at ? when(c.removed_at) : null].filter(Boolean).join(' · '))),
      b ? el('div', { class: 'tn-racts' }, b) : null);
  }

  // ------------------------------------------------------------------ cosa ha trovato (finestra)
  const FF = [['all', 'Tutti'], ['nuovo', 'Nuovi'], ['proposto', 'Proposti'], ['scartato', 'Scartati'], ['errore', 'Errori']];
  function foundWin() {
    const w = win('Cosa ha trovato', 'tn-win-f2');
    const draw = () => {
      const d = D(), n = d.counts || {}, F = d.found || [], R = d.runs || [];
      const cnt = (k) => (k === 'all' ? F.length : F.filter((f) => f.status === k).length);
      if (T.ff !== 'all' && !cnt(T.ff)) T.ff = 'all';
      const L = F.filter((f) => T.ff === 'all' || f.status === T.ff);
      rc(w.box,
        w.top('Cosa ha trovato'),
        el('p', { class: 'tn-line' }, (d.last_search ? 'Ultima ricerca ' + when(d.last_search) : 'Ancora nessuna ricerca') + ' · ' + num(n.found_7d) + ' video in 7 giorni, ' + num(n.scartati_7d) + ' scartati da Claude'),
        F.length ? el('div', { class: 'seg tn-ff', role: 'group', 'aria-label': 'Quali video' }, ...FF.filter(([k]) => k === 'all' || cnt(k)).map(([k, l]) =>
          el('button', { type: 'button', 'aria-pressed': String(T.ff === k), onclick: () => { if (T.ff !== k) { T.ff = k; draw(); } } }, l, el('i', null, num(cnt(k)))))) : null,
        L.length ? el('div', { class: 'tn-rows tn-found' }, ...L.map((f) => foundRow(f, draw))) : el('p', { class: 'tn-empty-t' }, 'Ancora nessun video.'),
        el('details', { class: 'tn-fold', open: T.open._runs ? true : null, ontoggle: (e) => { T.open._runs = e.currentTarget.open; } },
          el('summary', null, el('span', null, 'Ricerche fatte'), el('span', { class: 'tn-fold-n' }, num(R.length))),
          R.length ? el('div', { class: 'tn-rows' }, ...R.map(runRow)) : el('p', { class: 'tn-empty-t' }, 'Ancora nessuna ricerca.')));
    };
    draw();
  }
  function foundRow(f, redraw) {
    const st = FST[f.status] || FST.nuovo;
    const cap = short(f.caption, 140) || 'Senza testo';
    const link = https(f.url) ? el('a', { class: 'tn-link tn-cap', href: https(f.url), target: '_blank', rel: 'noopener noreferrer', title: short(f.caption, 400) || null }, cap) : el('span', { class: 'tn-cap' }, cap);
    let act = null;
    if (f.status === 'nuovo' || f.status === 'scartato') {
      act = el('button', { class: 'btn sm', type: 'button', onclick: () => run(act, null, async () => {
        act.textContent = 'Claude guarda…';
        try {
          const r = await call('analyze', { found_id: f.id });
          toast(r && r.card ? 'Ora è una proposta' : 'Scartato' + (r && r.why ? ': ' + short(r.why, 140) : ''));
          await reload(); redraw();
        } finally { if (act.isConnected) act.textContent = 'Fallo guardare a Claude'; }
      }) }, 'Fallo guardare a Claude');
    }
    const meta = [SRC[f.source] || f.source, f.views == null ? null : views(f.views) + ' visualizzazioni', dshort(f.posted_at || f.found_at)].filter(Boolean).join(' · ');
    return el('div', { class: 'tn-row tn-frow' },
      el('div', { class: 'tn-main' }, link, el('small', null, meta), f.why ? el('small', { class: 'tn-fwhy' }, f.why) : null),
      el('div', { class: 'tn-racts' }, pill(st[0], st[1]), act));
  }
  function runRow(r) {
    const st = RST[r.status] || RST.in_corso;
    const err = r.error ? RUN_ERR[r.error] || 'Non riuscita' : null;
    return el('div', { class: 'tn-row tn-rrow' },
      el('div', { class: 'tn-main' }, el('b', null, SRC[r.source] || r.source),
        el('small', null, [when(r.started_at), num(r.found) + ' trovati, ' + num(r.kept) + ' tenuti', usd(r.cost_usd)].join(' · ')),
        err ? el('small', { class: 'tn-fwhy bad', title: r.error && !RUN_ERR[r.error] ? short(r.error, 300) : null }, err) : null),
      el('div', { class: 'tn-racts' }, pill(st[0], st[1])));
  }

  // ------------------------------------------------------------------ impostazioni
  // copia di lavoro in T.rw (resta se la pagina si ridisegna); null = niente cambiato
  const fromSets = () => {
    const s = sets();
    const w = { auto_gen: !!s.auto_gen, auto_out: !!s.auto_out, sources: Object.assign({ tiktok: false, instagram: false, youtube: false }, s.sources || {}),
      hashtags: (s.hashtags || []).slice(), youtube_q: s.youtube_q || '' };
    for (const k of NUMS) w[k] = s[k] == null ? '' : String(s[k]);
    // solo col server che sceglie il modello (dal 22 dic)
    if ('pick' in s) w.pick = PICK_L[s.pick] ? s.pick : 'consigliato';
    if ('res' in s) w.res = +s.res === 1080 ? 1080 : 720;
    return w;
  };
  // differenze rispetto al server: { out, err: [campo, frase] | null }
  function diffRules(W) {
    const s = sets(), out = {};
    for (const k of NUMS) {
      const raw = String(W[k]).trim().replace(',', '.');
      if (raw === String(s[k] == null ? '' : s[k])) continue;
      const n = Number(raw), [lo, hi] = LIM[k];
      if (raw === '' || !isFinite(n) || n < lo || n > hi || (k !== 'month_cap_usd' && !Number.isInteger(n))) return { out, err: [k, LAB[k] + ': da ' + num(lo) + ' a ' + num(hi) + '.'] };
      if (n !== Number(s[k])) out[k] = n;
    }
    const q = String(W.youtube_q).trim().replace(/\s+/g, ' ');
    if (q !== (s.youtube_q || '')) { if (q.length < 2 || q.length > 80) return { out, err: ['youtube_q', 'Cosa cerca su YouTube: da 2 a 80 caratteri.'] }; out.youtube_q = q; }
    if (!same(W.hashtags, s.hashtags || [])) { if (!W.hashtags.length) return { out, err: ['hashtags', 'Serve almeno un hashtag.'] }; out.hashtags = W.hashtags.slice(); }
    for (const k of ['auto_gen', 'auto_out']) if (W[k] !== !!s[k]) out[k] = W[k];
    if ('pick' in W && W.pick !== s.pick) out.pick = W.pick;
    if ('res' in W && W.res !== +s.res) out.res = W.res;
    const src = { tiktok: !!W.sources.tiktok, instagram: !!W.sources.instagram, youtube: !!W.sources.youtube };
    if (!same(src, Object.assign({ tiktok: false, instagram: false, youtube: false }, s.sources || {}))) out.sources = src;
    return { out, err: null };
  }
  function focusRule(k) { const i = MAIN && MAIN.querySelector('[data-k="' + k + '"]'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); if (i.select) i.select(); } }
  function rulesPane() {
    const s = sets(), K = keysOk(), G = gen(), ap = D().apify || {};
    const W = T.rw || fromSets();
    const msg = el('p', { class: 'tn-err', role: 'alert' });
    const bar = el('div', { class: 'tn-savebar', hidden: true });
    // la barra «Salva» compare solo quando qualcosa è diverso da quello salvato
    const sync = () => {
      const changed = !same(W, fromSets());
      T.rw = changed ? W : null;
      bar.hidden = !changed;
      if (!changed) msg.textContent = '';
    };
    const numIn = (k, unit) => {
      const [lo, hi] = LIM[k], dec = k === 'month_cap_usd';
      const i = el('input', { class: 'search', type: 'number', inputmode: dec ? 'decimal' : 'numeric', min: String(lo), max: String(hi), step: dec ? '0.01' : '1', value: W[k], 'aria-label': LAB[k], 'data-k': k });
      i.addEventListener('input', () => { W[k] = i.value; sync(); });
      return el('span', { class: 'tn-num' }, i, el('small', null, unit || ''));
    };
    // una riga: cosa a sinistra (con la spiegazione sotto), il campo a destra
    const row = (label, help, ctl, wide) => el('div', { class: 'tn-rr' + (wide ? ' wide' : '') }, el('div', { class: 'tn-rr-l' }, el('b', null, label), help ? el('small', null, help) : null), ctl);
    const swRow = (label, help, k, after) => {
      const b = tgl('', W[k], false, (v) => { W[k] = v; sync(); if (after) after(v); });
      b.setAttribute('aria-label', label);
      b.classList.add('tn-sw-only');
      return row(label, help, b);
    };
    // una scelta fra pochi valori (pillole, una sola accesa)
    const segIn = (k, list) => el('div', { class: 'tn-picks', role: 'radiogroup', 'aria-label': k === 'pick' ? 'Modello scelto da solo' : 'Risoluzione dei video', 'data-k': k },
      ...list.map(([v, l]) => { const b = el('button', { type: 'button', class: 'tn-pick', role: 'radio', 'aria-checked': String(W[k] === v), 'aria-pressed': String(W[k] === v),
        onclick: () => { W[k] = v; for (const x of b.parentNode.children) { const on = x === b; x.setAttribute('aria-checked', String(on)); x.setAttribute('aria-pressed', String(on)); } sync(); } }, l); return b; }));
    const pick = (k) => { const b = el('button', { type: 'button', class: 'tn-pick', 'aria-pressed': String(!!W.sources[k]), onclick: () => { W.sources[k] = !W.sources[k]; b.setAttribute('aria-pressed', String(W.sources[k])); sync(); } }, SRC[k]); return b; };
    const yq = el('input', { class: 'search', maxlength: '80', value: W.youtube_q, 'aria-label': 'Cosa cerca su YouTube', autocomplete: 'off', 'data-k': 'youtube_q' });
    yq.addEventListener('input', () => { W.youtube_q = yq.value; sync(); });
    // i video automatici partono con l'account di chi guarda il pannello solo dopo l'avviso accettato o un video creato
    const autoL = el('p', { class: 'tn-warn soft', hidden: W.auto_gen && G.auto_user === false ? null : true }, 'I video da soli partono dopo che accetti l’avviso o crei un video.');
    const save = el('button', { class: 'btn primary', type: 'button', onclick: () => run(save, msg, async () => {
      const { out, err } = diffRules(W);
      if (err) { msg.textContent = err[1]; focusRule(err[0]); return; }
      if (!Object.keys(out).length) { T.rw = null; paint(); return; }
      const r = await call('settings_save', { settings: out });
      if (r && r.settings && T.d) T.d.settings = r.settings;
      T.rw = null; toast('Impostazioni salvate'); paint();
    }) }, 'Salva');
    rc(bar, el('span', { class: 'tn-savebar-t' }, 'Modifiche non salvate'), msg, el('span', { class: 'grow' }),
      el('button', { class: 'btn ghost', type: 'button', onclick: () => { T.rw = null; paint(); } }, 'Annulla'), save);
    const keyRow = ([k, name, secret, without]) => el('li', { class: K[k] ? 'ok' : without ? '' : 'opt' }, el('span', { class: 'tn-dot', 'aria-hidden': 'true' }),
      el('span', { class: 'grow' }, K[k] ? name : name + ': manca ' + secret + ' nei Secrets di Supabase' + (without ? '' : ' (facoltativa)')),
      K[k] ? el('small', null, 'Pronta') : null);
    const modelName = String(s.model || '').replace(/^claude-([a-z]+)-(\d+)-(\d+)$/, (x, a, b, c2) => 'Claude ' + a.charAt(0).toUpperCase() + a.slice(1) + ' ' + b + '.' + c2) || '—';
    const card = (t, ...kids) => el('section', { class: 'card tn-card tn-rcard' }, el('h2', null, t), el('div', { class: 'tn-rrs' }, ...kids));
    const pane = el('div', { class: 'tn-pane tn-rules' },
      card('Ricerca',
        row(LAB.every_days, 'Vale quando Trend è acceso (interruttore in alto).', numIn('every_days', 'giorni')),
        row('Dove cerca', null, el('div', { class: 'tn-picks' }, pick('tiktok'), pick('instagram'), pick('youtube'))),
        row('Hashtag', 'Su TikTok e Instagram, senza #. Al massimo 20.', tagsEditor(W.hashtags, msg, sync), true),
        row('Cosa cerca su YouTube', 'Poche parole, in inglese trova di più.', yq)),
      card('Video',
        row(LAB.month_credits, '0 = niente video, nemmeno a mano. Usati questo mese: ' + num(G.month_used) + '.', numIn('month_credits', 'crediti')),
        W.pick != null ? row('Modello scelto da solo', 'Per ogni scheda nuova. Lo cambi anche scheda per scheda.', segIn('pick', PICK)) : null,
        swRow('Video da soli', 'Appena arriva una proposta, dentro i crediti del mese.', 'auto_gen', (v) => { autoL.hidden = !(v && G.auto_user === false); }),
        autoL),
      card('Online',
        row(LAB.max_online, 'Quante schede vede chi apre Studio › Trend.', numIn('max_online')),
        swRow('Togli da sole quelle che nessuno rifà', null, 'auto_out'),
        row(LAB.keep_days, 'Prima di questi giorni una scheda non esce da sola.', numIn('keep_days', 'giorni'))),
      card('Spesa',
        row(LAB.month_cap_usd, 'Quando la raggiunge, smette di cercare su TikTok e Instagram fino al mese dopo. Questo mese: ' + usd(ap.month_usd) + '.', numIn('month_cap_usd', '$'))),
      el('details', { class: 'tn-fold tn-adv', open: T.adv ? true : null, ontoggle: (e) => { T.adv = e.currentTarget.open; } },
        el('summary', null, el('span', null, 'Avanzate')),
        el('div', { class: 'card tn-card tn-rcard' }, el('div', { class: 'tn-rrs' },
          row(LAB.days, 'Video pubblicati in questi giorni.', numIn('days', 'giorni')),
          row(LAB.per_tag, 'Quanti post legge per ogni hashtag.', numIn('per_tag')),
          row(LAB.min_views, 'Sotto questo numero il video non si guarda.', numIn('min_views')),
          row(LAB.analyze_per_run, 'Claude guarda l’anteprima e i fotogrammi dell’originale, mai il video intero.', numIn('analyze_per_run')),
          W.res != null ? row('Risoluzione dei video', 'La più bassa da qui in su che il modello sa fare.', segIn('res', [[720, '720p'], [1080, '1080p']])) : null,
          row('Chi guarda i video', null, el('span', { class: 'tn-ro' }, modelName))))),
      el('section', { class: 'card tn-card tn-rcard' }, el('h2', null, 'Chiavi'), el('ul', { class: 'tn-keys' }, ...KEYS.map(keyRow))),
      bar);
    sync();
    return pane;
  }
  // hashtag come chip: senza #, solo lettere minuscole, numeri e _ (da 2 a 40), al massimo 20
  function tagsEditor(arr, msg, changed) {
    const box = el('div', { class: 'tn-chipin', 'data-k': 'hashtags', tabindex: '-1' });
    const inp = el('input', { class: 'tn-chipin-i', maxlength: '40', placeholder: 'Aggiungi un hashtag', 'aria-label': 'Aggiungi un hashtag', autocomplete: 'off', spellcheck: 'false' });
    const say = (t) => { msg.textContent = t; const b = msg.closest('.tn-savebar'); if (b && t) b.hidden = false; };
    const add = (refocus) => {
      const parts = inp.value.split(/[\s,]+/).map((x) => x.replace(/^#+/, '').toLowerCase()).filter(Boolean);
      for (const t of parts) {
        if (!/^[a-z0-9_]{2,40}$/.test(t)) { say('«' + short(t, 40) + '»: solo lettere senza accenti, numeri e _, da 2 a 40.'); return; }
        if (arr.length >= 20) { say('Al massimo 20 hashtag.'); inp.value = ''; paint1(); return; }
        if (!arr.includes(t)) arr.push(t);
      }
      inp.value = ''; msg.textContent = ''; paint1(); changed(); if (refocus) inp.focus();
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',' || e.key === ' ') { e.preventDefault(); if (inp.value.trim()) add(true); }
      else if (e.key === 'Backspace' && !inp.value && arr.length) { arr.pop(); paint1(); changed(); inp.focus(); }
    });
    inp.addEventListener('input', () => { if (/^«|^Al massimo 20/.test(msg.textContent)) msg.textContent = ''; });
    inp.addEventListener('blur', () => { if (inp.value.trim()) add(false); });
    box.addEventListener('click', (e) => { if (e.target === box) inp.focus(); });
    const paint1 = () => rc(box, ...arr.map((t, i) => el('span', { class: 'tn-chip' }, el('span', null, t),
      el('button', { type: 'button', 'aria-label': 'Togli ' + t, onclick: () => { arr.splice(i, 1); paint1(); changed(); inp.focus(); } }, '×'))), arr.length < 20 ? inp : null);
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
