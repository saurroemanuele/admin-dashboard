// Sezione Yunoly «Lead B2B» (view `b2b`, solo il proprietario; 17 dic 2026).
// Emanuele: «una sezione di scraping, strumento di Yunoly, collegandolo con Apify», «deve essere mondo non solo Italia», «ci deve essere
// un pannello dove ti vai a segnare che tipo di lead stai cercando», «usiamo lemlist». Ricerca e regole in Documents\VODcut\RICERCA-LEAD-B2B.md.
// Schede:
//  - Ricerche: «Cosa cerchi» (tipi di aziende, frasi per Google Maps, paesi per fascia, zone, quante, budget), stima, avvio su Apify, stato
//  - Lead: le aziende trovate con il voto dell'AI; approva, scarta, rivaluta, «non scrivere mai»
//  - Invio: interruttore degli invii (si accende con la nota dell'ok legale e l'informativa), invio a una campagna di lemlist, numeri, regole
//  - Paesi: le regole per paese (A si scrive, B solo a mano, C serve il consenso), con la fonte
// Server: funzione `lead-b2b` (VODcut, ramo feature/lead-b2b), sempre dopo admin_api.panel_gate. Avvio di una ricerca, accensione degli invii
// e invio vogliono il codice degli ultimi 15 minuti (il server lo chiede, la finestra del codice la apre call()).
// Testi dal database e da Google Maps: sempre con el() (nodi di testo), link solo https.
(function () {
  'use strict';
  SUB['Lead B2B'] = 'Trova aziende nel mondo, scegli quelle giuste e mandale a lemlist.';
  const FN = 'lead-b2b';

  const TIER = {
    A: ['Si scrive', 'done', 'Email automatiche con la disiscrizione.'],
    B: ['Solo a mano', 'new', 'Si salvano le aziende senza email: le contatti tu.'],
    C: ['Serve il consenso', 'no', 'Non si cerca e non si scrive.'],
  };
  const SST = { bozza: ['Bozza', 'no'], in_corso: ['In corso', 'queued'], importa: ['Importo', 'queued'], pronta: ['Pronta', 'done'], errore: ['Errore', 'bad'], annullata: ['Fermata', 'no'] };
  const CST = {
    nuovo: ['Da decidere', 'new'], approvato: ['Approvata', 'queued'], scartato: ['Scartata', 'no'], in_campagna: ['In campagna', 'queued'],
    risposto: ['Ha risposto', 'done'], interessato: ['Interessata', 'done'], non_ora: ['Non ora', 'no'], no: ['Non interessata', 'no'],
    disiscritto: ['Disiscritta', 'no'], rimbalzato: ['Email sbagliata', 'bad'],
  };
  const LFILT = [['nuovo', 'Da decidere'], ['approvato', 'Approvate'], ['in_campagna', 'In campagna'], ['risposte', 'Risposte'], ['scartato', 'Scartate'], ['', 'Tutte']];
  const EVT = [['aggiunto', 'Mandate a lemlist'], ['inviata', 'Email partite'], ['risposta', 'Risposte'], ['interessato', 'Interessate'], ['non_interessato', 'Non interessate'],
    ['disiscrizione', 'Disiscritte'], ['rimbalzo', 'Email sbagliate']];
  const VERIFY = { da_verificare: ['Da verificare', 'no'], ok: ['Valida', 'done'], rischiosa: ['Rischiosa', 'new'], non_valida: ['Non valida', 'bad'] };
  const SKIP = {
    non_approvato: 'non approvate', paese: 'paese dove non si scrive', senza_email: 'senza email', gia_mandato: 'già mandate', email_non_valida: 'email non valida',
    solo_generiche: 'solo indirizzi di persone (Belgio)', disiscritto: 'disiscritte', altra_campagna: 'già in un’altra campagna', errore: 'errore di lemlist', tempo: 'fuori tempo, riprova',
  };
  const ERR = {
    bad_input: 'Controlla i campi.', too_many: 'Troppe aziende insieme: guarda «Aziende per invio» in Regole.', country_blocked: 'Uno dei paesi è in fascia C: lì non si cerca.',
    no_terms: 'Aggiungi almeno una frase da cercare.', no_countries: 'Scegli almeno un paese.', too_many_runs: 'Troppe combinazioni di paesi e zone (al massimo 20).',
    over_budget: 'La stima supera il budget: alza il budget o cerca meno aziende.', month_cap: 'Con questa ricerca si supera il tetto di spesa del mese (Regole).',
    apify_key: 'Manca la chiave di Apify nei Secrets di Supabase (APIFY_TOKEN).', apify_key_bad: 'Apify non accetta la chiave: controlla APIFY_TOKEN.',
    apify_credit: 'Su Apify non c’è più credito.', apify_refused: 'Apify non ha accettato la ricerca. Riprova tra poco.',
    not_editable: 'La ricerca è già partita: non si cambia più. Copiala.', not_startable: 'La ricerca è già in corso.', not_running: 'La ricerca non è in corso.',
    running: 'Prima ferma la ricerca.', missing: 'Non c’è più: aggiorna i dati.', bad_value: 'Scrivi un’email o un dominio (esempio.com).',
    bad_link: 'Il link deve iniziare con https://', legal_note: 'Scrivi chi ha dato l’ok legale e quando (almeno 10 caratteri).',
    privacy_missing: 'Prima metti il link dell’informativa per i lead.', send_off: 'Gli invii sono spenti.', confirm_needed: 'Conferma i controlli.',
    lemlist_key: 'Manca la chiave di lemlist nei Secrets di Supabase (LEMLIST_API_KEY).', lemlist_key_bad: 'lemlist non accetta la chiave: controlla LEMLIST_API_KEY.',
    lemlist_down: 'lemlist non risponde. Riprova tra poco.', campaign_missing: 'La campagna non c’è più su lemlist.', timeout: 'Ci ha messo troppo. Riprova.',
    no_perm: 'Solo il proprietario.', auth: 'Accesso scaduto: rientra nel pannello.', net: 'Non riesco a raggiungere il server. Riprova.', server: 'Qualcosa non è andato. Riprova tra poco.',
    apify_failed: 'Apify non ha finito il lavoro: riprova o guarda la run su Apify.',
  };
  const why = (e) => ERR[(e && e.code) || ''] || ERR.server;
  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.b2b.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.b2b.' + k, v); } catch (e) { /* */ } };

  const LB = S.b2b = { tab: pref('tab', 'ric'), d: null, err: '', off: '', L: null, lerr: '', lf: { status: 'nuovo', search: '', country: '', min: '', q: '' }, sel: new Set(), camps: null, cerr: '', batch: null };
  let MAIN = null, LIST = null, qT = 0, poll = 0;
  const owner = () => !!ME && ME.role === 'owner';

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const usd = (n) => n == null || isNaN(n) ? '—' : (+n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const https = (u) => /^https:\/\/[^\s]+$/.test(String(u || '')) ? String(u) : '';
  const extA = (label, href, cls) => https(href) ? el('a', { class: cls || 'btn sm', href: https(href), target: '_blank', rel: 'noopener noreferrer' }, label, ' ↗') : null;
  const rules = () => (LB.d && LB.d.rules) || [];
  const ruleOf = (c) => rules().find((r) => r.country === c) || { country: c, name: c, tier: 'C' };
  const cname = (c) => ruleOf(c).name || c;
  const targets = () => (LB.d && LB.d.targets) || {};
  const st = () => (LB.d && LB.d.settings) || {};
  const searches = () => (LB.d && LB.d.searches) || [];
  const count = (s) => (((LB.d && LB.d.counts) || []).find((x) => x.status === s) || {}).n || 0;
  const total = () => ((LB.d && LB.d.counts) || []).reduce((a, x) => a + x.n, 0);
  const running = (s) => s.status === 'in_corso' || s.status === 'importa';
  const seg = (list, cur, set, label) => el('div', { class: 'seg', role: 'group', 'aria-label': label },
    ...list.map(([k, l, n]) => el('button', { type: 'button', 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l, n ? el('i', null, num(n)) : null)));
  const kpi = (v, l, cls) => el('div', { class: 'lb-kpi' + (cls ? ' ' + cls : '') }, el('b', null, v), el('span', null, l));
  const busy = () => !!document.querySelector('.modal-bg') || (MAIN && MAIN.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke(FN, { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let code = '';
      if (ctx && typeof ctx.json === 'function') { try { const j = await ctx.json(); code = j && j.error; } catch (e) { /* */ } }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      if (gateOf(code)) code = 'auth';
      throw { code: code || (ctx && ctx.status === 404 ? 'fn_missing' : 'net') };
    }
    return res.data;
  }
  async function fetchState() {
    try { LB.d = await call('state'); LB.err = ''; LB.off = ''; }
    catch (e) {
      LB.d = null;
      if (e.code === 'fn_missing') LB.off = 'fn'; else if (e.code === 'not_ready') LB.off = 'db'; else { LB.off = ''; LB.err = why(e); }
    }
  }
  async function fetchLeads(more) {
    const f = LB.lf;
    try {
      const r = await call('leads', { status: f.status || null, search: f.search || null, country: f.country || null, min_score: f.min === '' ? null : +f.min, q: f.q || null,
        offset: more && LB.L ? LB.L.rows.length : 0 });
      LB.L = more && LB.L ? { rows: LB.L.rows.concat(r.rows), total: r.total } : { rows: r.rows, total: r.total };
      LB.lerr = '';
    } catch (e) { LB.lerr = why(e); if (!more) LB.L = null; }
  }
  async function reload() { await fetchState(); if (LB.tab === 'lead') await fetchLeads(); paint(); }

  // mentre una ricerca lavora o l'AI dà i voti, i numeri si aggiornano da soli ogni 20 secondi (non mentre scrivi o con una finestra aperta)
  function tick() {
    clearTimeout(poll);
    const live = LB.d && (searches().some(running) || LB.d.toScore > 0);
    if (!live) return;
    poll = setTimeout(async () => {
      if (S.view !== 'b2b' || document.hidden || busy()) { tick(); return; }
      await fetchState();
      if (LB.tab === 'lead' && LB.L) await fetchLeads();
      if (S.view === 'b2b' && !busy()) paint(); else tick();
    }, 20000);
  }

  // ------------------------------------------------------------------ pagina
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'b2b' || !MAIN) return;
    const add = LB.d && LB.tab === 'ric' ? el('button', { class: 'btn primary', type: 'button', onclick: () => sEdit(null) }, '＋ Nuova ricerca') : null;
    const body = el('div', { class: 'ov lb' });
    rc(MAIN, head('Lead B2B', add), el('div', { class: 'body' }, body));
    if (LB.off) { rc(body, offBox()); return; }
    if (LB.err && !LB.d) { rc(body, el('div', { class: 'err' }, LB.err)); return; }
    if (!LB.d) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const tabs = [['ric', 'Ricerche'], ['lead', 'Lead', count('nuovo')], ['inv', 'Invio'], ['paesi', 'Paesi']];
    rc(body, setupCard(), el('div', { class: 'lb-top' }, seg(tabs, LB.tab, setTab, 'Scheda')),
      LB.tab === 'lead' ? leadPane() : LB.tab === 'inv' ? sendPane() : LB.tab === 'paesi' ? countryPane() : searchPane());
    tick();
  }
  async function setTab(k) {
    LB.tab = k; keep('tab', k); paint();
    if (k === 'lead' && !LB.L) { await fetchLeads(); paint(); }
    if (k === 'inv' && LB.d && st().send_on && LB.d.keys.lemlist && !LB.camps) { await loadCamps(); paint(); }
  }
  const offBox = () => el('section', { class: 'card lb-card' }, el('h2', null, 'Manca un passo'),
    el('p', { class: 'lb-lead' }, LB.off === 'db' ? 'Lancia la migrazione 20261217210000_yunoly_lead_b2b.sql dall’editor SQL, poi «Aggiorna i dati».'
      : 'La funzione «lead-b2b» non è ancora online.'));

  // cosa manca per partire: sparisce quando è tutto a posto
  function setupCard() {
    const K = LB.d.keys || {}, on = !!st().send_on;
    if (K.apify && K.lemlist && on) return null;
    const step = (ok, txt, act) => el('li', { class: ok ? 'ok' : '' }, el('span', { class: 'lb-dot', 'aria-hidden': 'true' }), el('span', { class: 'grow' }, txt), ok ? el('small', null, 'Fatto') : act);
    const secrets = extA('Apri i Secrets', PROJ_URL + '/functions/secrets');
    return el('section', { class: 'card lb-card lb-setup' },
      el('h2', null, 'Per partire'),
      el('ol', { class: 'lb-steps' },
        step(K.apify, 'Chiave di Apify nei Secrets (APIFY_TOKEN): serve per cercare.', secrets),
        step(K.lemlist, 'Chiave di lemlist nei Secrets (LEMLIST_API_KEY): serve per mandare.', K.apify ? secrets : null),
        step(on, 'Ok dell’avvocato e informativa per i lead: poi accendi gli invii.', el('button', { class: 'btn sm', type: 'button', onclick: () => setTab('inv') }, 'Vai a Invio'))),
      el('p', { class: 'lb-note' }, 'Puoi già cercare e scegliere le aziende: senza invii accesi non parte nessuna email.'));
  }

  // ------------------------------------------------------------------ ricerche
  function searchPane() {
    const D = LB.d, cap = st().month_cap_usd || 100;
    const strip = el('div', { class: 'lb-kpis' },
      kpi(num(total()), 'aziende salvate'),
      kpi(num(count('nuovo')), 'da decidere', count('nuovo') ? 'warn' : ''),
      kpi(num(D.readyToSend || 0), 'approvate pronte da mandare'),
      kpi(usd(D.monthUsd), 'spesi su Apify questo mese (tetto ' + num(cap) + ' $)', D.monthUsd > cap * 0.8 ? 'warn' : ''));
    const L = searches();
    const rows = L.length ? el('div', { class: 'lb-list' }, ...L.map(searchRow)) : el('section', { class: 'card lb-card lb-empty-c' },
      el('h2', null, 'Scrivi cosa cerchi'),
      el('p', { class: 'lb-lead' }, 'Scegli il tipo di aziende e i paesi: Apify le trova su Google Maps con i contatti del loro sito, l’AI dà a ognuna un voto da 0 a 10.'),
      el('div', { class: 'row' }, el('button', { class: 'btn primary', type: 'button', onclick: () => sEdit(null) }, '＋ Nuova ricerca')));
    return el('div', { class: 'lb-pane' }, strip,
      D.toScore > 0 ? el('p', { class: 'lb-note' }, 'L’AI sta dando il voto a ' + num(D.toScore) + (D.toScore === 1 ? ' azienda.' : ' aziende.') + (D.keys.ai ? '' : ' Manca la chiave di Anthropic.')) : null,
      rows);
  }
  function searchRow(s) {
    const ss = SST[s.status] || SST.bozza;
    const where = s.countries.map(cname).join(', ') + (s.places && s.places.length ? ' · ' + s.places.join(', ') : '');
    const money = s.status === 'bozza' ? 'stima ' + usd(s.est_usd) : usd(s.spent_usd) + (running(s) ? ' finora' : '');
    return el('button', { class: 'lb-row lb-srow', type: 'button', onclick: () => sWin(s.id) },
      el('span', { class: 'lb-main' }, el('b', null, s.name), el('small', null, where || 'Nessun paese')),
      el('span', { class: 'lb-num' }, el('b', null, num(s.imported)), el('small', null, 'aziende')),
      el('span', { class: 'lb-num' }, el('b', null, num(s.with_email)), el('small', null, 'con email')),
      el('span', { class: 'lb-num' }, el('b', null, money), el('small', null, s.status === 'bozza' ? 'al massimo ' + usd(s.budget_usd) : 'spesi')),
      el('span', { class: 'lb-tags' }, pill(ss[0], ss[1])));
  }

  // finestra: titolo in alto, pulsanti in basso (le due righe restano ferme mentre scorre)
  function win(label, cls) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); tick(); };
    const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal.ask')) close(); };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal lb-win ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title) => el('div', { class: 'row lb-win-h' }, el('h2', { class: 'grow' }, title), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top };
  }
  const dl = (pairs) => {
    const L = pairs.filter(([, v]) => v != null && v !== '');
    return L.length ? el('dl', { class: 'lb-dl' }, ...L.flatMap(([k, v]) => [el('dt', null, k), el('dd', null, v)])) : null;
  };

  function sWin(id) {
    const w = win('Ricerca');
    const s = searches().find((x) => x.id === id);
    if (!s) { w.close(); return; }
    const ss = SST[s.status] || SST.bozza;
    const T = targets();
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const act = (label, cls, fn) => el('button', { class: 'btn ' + (cls || ''), type: 'button', onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true; msg.textContent = '';
      try { await fn(); } catch (er) { msg.textContent = why(er); }
      if (b.isConnected) b.disabled = false;
    } }, label);
    const start = act('Avvia', 'primary', async () => {
      if (!(await startAsk(s))) return;
      await call('search_start', { id: s.id }); w.close(); toast('Ricerca partita'); await reload();
    });
    const stop = act('Ferma', 'danger', async () => {
      if (!(await askOk('Apify si ferma subito. Le aziende già importate restano, il resto si cancella.', { title: 'Fermare la ricerca?', ok: 'Ferma', danger: true }))) return;
      await call('search_stop', { id: s.id }); w.close(); toast('Ricerca fermata'); await reload();
    });
    const del = act('Cancella', 'ghost lb-dtxt', async () => {
      if (!(await askOk('Spariscono la ricerca e le sue aziende non ancora mandate a lemlist. Quelle già mandate restano.', { title: 'Cancellare «' + s.name + '»?', ok: 'Cancella', danger: true }))) return;
      const r = await call('search_remove', { id: s.id }); w.close(); toast('Cancellata' + (r && r.removed ? ' con ' + num(r.removed) + ' aziende' : '')); LB.L = null; await reload();
    });
    rc(w.box,
      w.top(s.name),
      el('div', { class: 'lb-chips' }, pill(ss[0], ss[1]), ...s.countries.map((c) => el('span', { class: 'chip' }, cname(c)))),
      s.error ? el('div', { class: 'lb-warn' }, ERR[s.error] || s.error) : null,
      el('section', { class: 'lb-sec' }, el('h3', null, 'Cosa cerca'),
        dl([['Chi', s.targets.map((t) => (T[t] || {}).label || t).join(', ')], ['Frasi', s.terms.join(' · ')], ['Paesi', s.countries.map(cname).join(', ')],
          ['Zone', (s.places || []).join(', ')], ['In parole tue', s.note], ['Quante al massimo', num(s.max_places)], ['Voto minimo', s.min_score + ' su 10']])),
      el('section', { class: 'lb-sec' }, el('h3', null, 'Numeri'),
        dl([['Budget', usd(s.budget_usd)], ['Stima', s.est_usd != null ? usd(s.est_usd) : null], ['Spesa vera', s.status === 'bozza' ? null : usd(s.spent_usd)],
          ['Luoghi letti', s.status === 'bozza' ? null : num(s.found)], ['Aziende nuove', s.status === 'bozza' ? null : num(s.imported)],
          ['Con email', s.status === 'bozza' ? null : num(s.with_email)], ['Creata', when(s.created_at)], ['Partita', s.started_at ? when(s.started_at) : null],
          ['Finita', s.finished_at ? when(s.finished_at) : null]])),
      msg,
      el('div', { class: 'row wrap' },
        running(s) ? null : del, el('span', { class: 'grow' }),
        s.imported ? el('button', { class: 'btn', type: 'button', onclick: () => { w.close(); openLeads({ search: s.id, status: '' }); } }, 'Vedi le aziende') : null,
        el('button', { class: 'btn', type: 'button', onclick: () => { w.close(); sEdit(s, true); } }, 'Copia'),
        s.status === 'bozza' || s.status === 'errore' ? el('button', { class: 'btn', type: 'button', onclick: () => { w.close(); sEdit(s); } }, 'Modifica') : null,
        running(s) ? stop : null,
        ['bozza', 'errore', 'annullata'].includes(s.status) ? start : null));
  }
  function startAsk(s) {
    const B = s.countries.filter((c) => ruleOf(c).tier === 'B').map(cname);
    return askOk('Parte su Apify: al massimo ' + usd(s.budget_usd) + (s.est_usd != null ? ' (stima ' + usd(s.est_usd) + ')' : '') + '.'
      + (B.length ? ' In ' + B.join(', ') + ' si salvano le aziende senza email.' : ''), { title: 'Avviare «' + s.name + '»?', ok: 'Avvia' });
  }
  function openLeads(f) {
    Object.assign(LB.lf, { status: 'nuovo', search: '', country: '', min: '', q: '' }, f);
    LB.sel.clear(); LB.L = null; setTab('lead');
  }

  // ------------------------------------------------------------------ «Cosa cerchi»
  function sEdit(s, copy) {
    const isNew = !s || copy;
    const T = targets();
    const V = {
      targets: s ? [...s.targets] : [], terms: s ? [...s.terms] : [], countries: s ? s.countries.filter((c) => ruleOf(c).tier !== 'C') : [],
      places: s ? [...(s.places || [])] : [],
    };
    const w = win('Cosa cerchi', 'lb-edit');
    const name = el('input', { class: 'search', maxlength: '80', autocomplete: 'off', value: s ? (copy ? s.name + ' (copia)' : s.name) : '', placeholder: 'Agenzie social USA e UK' });
    const note = el('textarea', { class: 'search', rows: '3', maxlength: '600', placeholder: 'Agenzie piccole che fanno video brevi per i clienti, meglio se con podcast' }, s && s.note ? s.note : '');
    const maxP = el('input', { class: 'search', type: 'number', inputmode: 'numeric', min: '10', max: '5000', step: '10', value: String(s ? s.max_places : 300) });
    const budget = el('input', { class: 'search', type: 'number', inputmode: 'decimal', min: '1', max: '500', step: '1', value: String(s ? s.budget_usd : 10) });
    const minS = el('select', { class: 'search' }, ...Array.from({ length: 11 }, (_, i) => el('option', { value: String(i) }, i === 0 ? 'Nessuno' : i + ' su 10')));
    minS.value = String(s ? s.min_score : 6);
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const est = el('p', { class: 'lb-est', 'aria-live': 'polite' });

    // chi cerchi: ogni tipo porta le sue frasi (si possono togliere e aggiungere)
    const tBox = el('div', { class: 'lb-picks', role: 'group', 'aria-label': 'Chi cerchi' });
    const paintT = () => rc(tBox, ...Object.entries(T).map(([k, t]) => el('button', { type: 'button', class: 'lb-pick', 'aria-pressed': String(V.targets.includes(k)), onclick: () => {
      if (V.targets.includes(k)) { V.targets = V.targets.filter((x) => x !== k); V.terms = V.terms.filter((x) => !t.terms.includes(x)); }
      else { V.targets.push(k); for (const x of t.terms) if (!V.terms.includes(x) && V.terms.length < 8) V.terms.push(x); }
      paintT(); paintTerms(); quoteSoon();
    } }, t.label)));
    const terms = chipInput(V.terms, 8, 80, 'Aggiungi una frase', 'Le frasi che si scrivono su Google Maps, in inglese o nella lingua del paese. Al massimo 8.', () => quoteSoon());
    const paintTerms = terms.paint;
    const places = chipInput(V.places, 10, 80, 'Aggiungi una città o una zona', 'Facoltative. Ogni zona è una ricerca in più in ogni paese.', () => quoteSoon());

    // paesi per fascia: C non si può scegliere
    const cBox = el('div', { class: 'lb-cgroups' });
    const paintC = () => rc(cBox, ...['A', 'B', 'C'].map((t) => {
      const L = rules().filter((r) => r.tier === t);
      if (!L.length) return null;
      return el('div', { class: 'lb-cgroup' },
        el('div', { class: 'lb-cgroup-h' }, pill(TIER[t][0], TIER[t][1]), el('small', null, TIER[t][2])),
        el('div', { class: 'lb-picks' }, ...L.map((r) => el('button', { type: 'button', class: 'lb-pick t' + t, disabled: t === 'C' ? true : null, title: r.condition || null,
          'aria-pressed': String(V.countries.includes(r.country)), onclick: () => {
            if (V.countries.includes(r.country)) V.countries = V.countries.filter((x) => x !== r.country);
            else if (V.countries.length < 12) V.countries.push(r.country);
            else { msg.textContent = 'Al massimo 12 paesi per ricerca.'; return; }
            msg.textContent = ''; paintC(); quoteSoon();
          } }, r.name))));
    }));
    paintT(); paintC();

    const collect = () => ({ id: !isNew && s ? s.id : null, name: name.value.trim(), targets: V.targets, terms: V.terms, countries: V.countries, places: V.places,
      max_places: +maxP.value || 300, budget_usd: +budget.value || 10, min_score: +minS.value, note: note.value.trim() || null });
    let qn = 0, qTo = 0;
    function quoteSoon() { clearTimeout(qTo); qTo = setTimeout(doQuote, 400); }
    async function doQuote() {
      const v = collect(), me = ++qn;
      if (!v.terms.length || !v.countries.length) { rc(est, el('span', null, !v.terms.length ? 'Scegli chi cerchi o scrivi una frase.' : 'Scegli almeno un paese.')); return; }
      rc(est, el('span', { class: 'lb-dim' }, 'Calcolo la stima…'));
      try {
        const r = await call('quote', { search: Object.assign({}, v, { name: v.name || 'Stima' }) });
        if (me !== qn) return;
        const q = r.quote, over = q.usd > v.budget_usd;
        rc(est, el('b', null, 'Fino a ' + num(q.places) + ' luoghi'), el('span', null, ' · ' + num(q.runs) + (q.runs === 1 ? ' ricerca' : ' ricerche') + ' su Apify · al massimo '),
          el('b', { class: over ? 'lb-bad' : '' }, usd(q.usd)), over ? el('span', { class: 'lb-bad' }, ' : più del budget') : null);
      } catch (e) { if (me === qn) rc(est, el('span', { class: 'lb-bad' }, why(e))); }
    }
    [maxP, budget].forEach((i) => i.addEventListener('input', quoteSoon));

    const check = () => {
      const v = collect();
      if (!v.name) { msg.textContent = 'Dai un nome alla ricerca.'; name.focus(); return null; }
      if (!v.terms.length) { msg.textContent = ERR.no_terms; return null; }
      if (!v.countries.length) { msg.textContent = ERR.no_countries; return null; }
      if (v.max_places < 10 || v.max_places > 5000) { msg.textContent = 'Le aziende vanno da 10 a 5.000.'; maxP.focus(); return null; }
      if (v.budget_usd < 1 || v.budget_usd > 500) { msg.textContent = 'Il budget va da 1 a 500 $.'; budget.focus(); return null; }
      return v;
    };
    const save = async (andStart, btn) => {
      const v = check(); if (!v) return;
      btn.disabled = true; msg.textContent = '';
      try {
        const r = await call('search_save', { search: v });
        if (andStart) {
          const s2 = Object.assign({}, v, { id: r.id, est_usd: r.quote ? r.quote.usd : null });
          if (!(await startAsk(s2))) { w.close(); toast('Bozza salvata'); await reload(); return; }
          await call('search_start', { id: r.id });
          w.close(); toast('Ricerca partita'); await reload(); return;
        }
        w.close(); toast(isNew ? 'Bozza salvata' : 'Salvata'); await reload();
      } catch (e) { msg.textContent = why(e); btn.disabled = false; }
    };
    const bSave = el('button', { class: 'btn', type: 'button', onclick: (e) => save(false, e.currentTarget) }, 'Salva la bozza');
    const bGo = el('button', { class: 'btn primary', type: 'button', onclick: (e) => save(true, e.currentTarget) }, 'Salva e avvia');
    const fld = (label, input, hint) => el('label', { class: 'fld lb-fld' }, el('span', null, label), input, hint ? el('small', { class: 'lb-help' }, hint) : null);
    const blk = (label, node, hint) => el('div', { class: 'lb-fld' }, el('span', null, label), node, hint ? el('small', { class: 'lb-help' }, hint) : null);
    rc(w.box, w.top(isNew ? 'Cosa cerchi' : s.name),
      el('div', { class: 'lb-form' },
        fld('Nome', name),
        blk('Chi cerchi', tBox),
        blk('Frasi da cercare', terms.node),
        fld('In parole tue', note, 'Chi è il cliente giusto. Lo legge anche l’AI che dà il voto.'),
        blk('Paesi', cBox, 'Al massimo 12. La regola di ogni paese è nella scheda Paesi.'),
        blk('Città o zone', places.node),
        el('div', { class: 'lb-3' }, fld('Aziende al massimo', maxP), fld('Budget ($)', budget, 'Apify si ferma lì.'), fld('Voto minimo', minS, 'Per la lista dei lead.')),
        est, msg),
      el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), bSave, bGo));
    quoteSoon();
    setTimeout(() => name.focus(), 30);
  }
  // elenco di parole con la X e un campo per aggiungerne (Invio o virgola)
  function chipInput(arr, max, each, placeholder, hint, changed) {
    const box = el('div', { class: 'lb-chipin' });
    const inp = el('input', { class: 'lb-chipin-i', maxlength: String(each), placeholder, 'aria-label': placeholder, autocomplete: 'off' });
    const add = () => {
      const t = inp.value.trim().replace(/\s+/g, ' ');
      if (!t) return;
      if (arr.length >= max) { inp.value = ''; return; }
      if (!arr.some((x) => x.toLowerCase() === t.toLowerCase())) arr.push(t);
      inp.value = ''; paint(); changed(); inp.focus();
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
      else if (e.key === 'Backspace' && !inp.value && arr.length) { arr.pop(); paint(); changed(); inp.focus(); }
    });
    inp.addEventListener('blur', add);
    function paint() {
      rc(box, ...arr.map((t, i) => el('span', { class: 'lb-chipin-c' }, el('span', null, t),
        el('button', { type: 'button', 'aria-label': 'Togli ' + t, onclick: () => { arr.splice(i, 1); paint(); changed(); } }, '×'))),
      arr.length < max ? inp : null);
    }
    paint();
    return { node: el('div', null, box, el('small', { class: 'lb-help' }, hint)), paint };
  }

  // ------------------------------------------------------------------ lead
  function leadPane() {
    const f = LB.lf;
    const sSel = el('select', { class: 'search lb-sel', 'aria-label': 'Ricerca', onchange: (e) => setF('search', e.target.value) },
      el('option', { value: '' }, 'Tutte le ricerche'), ...searches().filter((s) => s.imported > 0 || s.id === f.search).map((s) => el('option', { value: s.id }, s.name)));
    sSel.value = f.search;
    const used = [...new Set(searches().flatMap((s) => s.countries))];
    const cSel = el('select', { class: 'search lb-sel', 'aria-label': 'Paese', onchange: (e) => setF('country', e.target.value) },
      el('option', { value: '' }, 'Tutti i paesi'), ...used.map((c) => el('option', { value: c }, cname(c))));
    cSel.value = f.country;
    const mSel = el('select', { class: 'search lb-sel', 'aria-label': 'Voto', onchange: (e) => setF('min', e.target.value) },
      el('option', { value: '' }, 'Qualsiasi voto'), ...[5, 6, 7, 8, 9].map((n) => el('option', { value: String(n) }, 'Da ' + n + ' in su')));
    mSel.value = f.min;
    const q = el('input', { class: 'search lb-q', type: 'search', placeholder: 'Cerca nome, sito o città', value: f.q, 'aria-label': 'Cerca',
      oninput: (e) => { f.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => refreshList(), 350); } });
    LIST = el('div', { class: 'lb-lwrap' });
    paintList();
    return el('div', { class: 'lb-pane' },
      el('div', { class: 'lb-bar' }, seg(LFILT, f.status, (k) => setF('status', k), 'Quali aziende')),
      el('div', { class: 'lb-bar' }, sSel, cSel, mSel, q),
      LIST);
  }
  async function setF(k, v) { LB.lf[k] = v; LB.sel.clear(); if (k === 'status') paint(); await refreshList(); }
  async function refreshList() { if (LIST) rc(LIST, el('div', { class: 'loading' }, 'Caricamento…')); await fetchLeads(); paintList(); }
  const canPick = (r) => ['nuovo', 'approvato', 'scartato'].includes(r.status);
  function paintList() {
    if (!LIST) return;
    if (LB.lerr && !LB.L) { rc(LIST, el('div', { class: 'err' }, LB.lerr)); return; }
    if (!LB.L) { rc(LIST, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const R = LB.L.rows;
    const pickable = R.filter(canPick);
    const all = pickable.length > 0 && pickable.every((r) => LB.sel.has(r.id));
    const allCb = el('input', { type: 'checkbox', checked: all ? true : null, disabled: pickable.length ? null : true, 'aria-label': 'Scegli tutte quelle sopra',
      onchange: (e) => { for (const r of pickable) e.target.checked ? LB.sel.add(r.id) : LB.sel.delete(r.id); paintList(); } });
    const minS = (searches().find((s) => s.id === LB.lf.search) || {}).min_score;
    const good = minS != null ? pickable.filter((r) => r.status === 'nuovo' && r.score != null && r.score >= minS) : [];
    const bar = LB.sel.size ? el('div', { class: 'lb-bulk', role: 'region', 'aria-label': 'Aziende scelte' },
      el('b', null, num(LB.sel.size) + (LB.sel.size === 1 ? ' scelta' : ' scelte')), el('span', { class: 'grow' }),
      el('button', { class: 'btn sm primary', type: 'button', onclick: () => bulk('approvato') }, 'Approva'),
      el('button', { class: 'btn sm', type: 'button', onclick: () => bulk('scartato') }, 'Scarta'),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: () => bulk('nuovo') }, 'Da decidere'),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: rescore }, 'Rivaluta con l’AI'),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { LB.sel.clear(); paintList(); } }, 'Togli la scelta')) : null;
    const rows = R.length ? R.map(leadRow) : [el('p', { class: 'lb-empty' }, LB.lf.status === 'nuovo' ? 'Niente da decidere qui.' : 'Nessuna azienda.')];
    rc(LIST,
      bar,
      el('div', { class: 'lb-lhead' }, el('label', { class: 'lb-cb' }, allCb), el('span', { class: 'grow' }, num(LB.L.total) + (LB.L.total === 1 ? ' azienda' : ' aziende')),
        good.length ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { good.forEach((r) => LB.sel.add(r.id)); paintList(); } }, 'Scegli quelle da ' + minS + ' in su') : null),
      el('div', { class: 'lb-list' }, ...rows),
      LB.L.rows.length < LB.L.total ? el('div', { class: 'row lb-more' }, el('button', { class: 'btn', type: 'button', onclick: async (e) => {
        e.currentTarget.disabled = true; await fetchLeads(true); paintList();
      } }, 'Mostra altre')) : null);
  }
  const scoreTag = (r) => el('span', { class: 'lb-score ' + (r.score == null ? 'none' : r.score >= 8 ? 'hi' : r.score >= 6 ? 'mid' : 'lo'), title: r.score_why || null },
    r.score == null ? (r.score_why ? '!' : '…') : String(r.score));
  function leadRow(r) {
    const cs = CST[r.status] || CST.nuovo;
    const mails = (r.contacts || []).length;
    const cb = canPick(r) ? el('input', { type: 'checkbox', checked: LB.sel.has(r.id) ? true : null, 'aria-label': 'Scegli ' + r.name,
      onchange: (e) => { e.target.checked ? LB.sel.add(r.id) : LB.sel.delete(r.id); paintList(); } }) : null;
    return el('div', { class: 'lb-row lb-lrow' + (LB.sel.has(r.id) ? ' on' : '') },
      el('label', { class: 'lb-cb' }, cb),
      scoreTag(r),
      el('button', { class: 'lb-lmain', type: 'button', onclick: () => leadWin(r.id) },
        el('b', null, r.name),
        el('small', null, [r.category, [r.city, cname(r.country)].filter(Boolean).join(', '), r.domain].filter(Boolean).join(' · ')),
        r.score_why ? el('small', { class: 'lb-why' }, r.score_why) : null),
      el('span', { class: 'lb-tags' },
        r.tier !== 'A' ? pill(TIER[r.tier] ? TIER[r.tier][0] : r.tier, 'no') : mails ? el('span', { class: 'chip' }, mails === 1 ? '1 email' : mails + ' email') : pill('Senza email', 'no'),
        pill(cs[0], cs[1])));
  }
  async function bulk(status) {
    const ids = [...LB.sel];
    try { const r = await call('leads_set', { ids, status }); LB.sel.clear(); toast(status === 'approvato' ? 'Approvate: ' + num(r.changed) : status === 'scartato' ? 'Scartate: ' + num(r.changed) : 'Fatto'); await reload(); }
    catch (e) { toast(why(e)); }
  }
  async function rescore() {
    const ids = [...LB.sel];
    if (!(await askOk('L’AI dà di nuovo il voto a ' + num(ids.length) + (ids.length === 1 ? ' azienda' : ' aziende') + ' nei prossimi minuti.', { title: 'Rivalutare?', ok: 'Rivaluta' }))) return;
    try { await call('rescore', { ids }); LB.sel.clear(); toast('Fatto'); await reload(); } catch (e) { toast(why(e)); }
  }

  function leadWin(id) {
    const r = LB.L && LB.L.rows.find((x) => x.id === id);
    if (!r) return;
    const w = win('Azienda');
    const cs = CST[r.status] || CST.nuovo;
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const set = (status, label) => el('button', { class: 'btn' + (status === 'approvato' ? ' primary' : ''), type: 'button', onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await call('leads_set', { ids: [r.id], status }); w.close(); toast('Fatto'); await reload(); } catch (er) { msg.textContent = why(er); b.disabled = false; }
    } }, label);
    const never = (value, what) => async () => {
      if (!(await askOk('Da adesso ' + what + ' non riceve più niente da noi, neanche da lemlist. Resta solo un’impronta, non l’indirizzo.', { title: 'Non scrivere mai?', ok: 'Non scrivere mai', danger: true }))) return;
      try { const x = await call('optout', { value }); w.close(); toast(x.lemlist === false ? 'Fatto. lemlist non ha risposto: aggiungilo anche lì.' : 'Fatto'); await reload(); }
      catch (e) { msg.textContent = why(e); }
    };
    const C = r.contacts || [];
    rc(w.box,
      w.top(r.name),
      el('div', { class: 'lb-chips' }, pill(cs[0], cs[1]), el('span', { class: 'chip' }, cname(r.country)), r.tier !== 'A' ? pill(TIER[r.tier] ? TIER[r.tier][0] : r.tier, 'no') : null),
      el('div', { class: 'lb-scorebox' }, scoreTag(r), el('p', { class: 'lb-lead' }, r.score == null ? (r.score_why || 'Il voto arriva tra poco.') : r.score_why || '')),
      dl([['Categoria', r.category], ['Città', r.city], ['Sito', r.website ? extA(r.domain || r.website, r.website, 'lb-link') : null],
        ['Fonte', r.source_url ? extA('Google Maps', r.source_url, 'lb-link') : 'Google Maps'], ['Trovata', when(r.created_at)], ['Ultima novità', r.last_event_at ? when(r.last_event_at) : null]]),
      el('section', { class: 'lb-sec' }, el('h3', null, 'Email'),
        C.length ? el('div', { class: 'lb-mails' }, ...C.map((k) => {
          const v = VERIFY[k.verify] || VERIFY.da_verificare;
          return el('div', { class: 'lb-mail' }, el('span', { class: 'grow' }, el('b', null, k.email), el('small', null, k.kind === 'generica' ? 'Dell’azienda' : 'Di una persona')),
            k.sent_at ? pill('Mandata ' + when(k.sent_at), 'queued') : null, pill(v[0], v[1]),
            el('button', { class: 'btn sm ghost', type: 'button', onclick: never(k.email, k.email) }, 'Non scrivere mai'));
        })) : el('p', { class: 'lb-empty' }, r.tier === 'A' ? 'Nessuna email pubblica sul sito.' : 'In questo paese non si salvano email: si contatta a mano.')),
      msg,
      el('div', { class: 'row wrap' },
        r.domain ? el('button', { class: 'btn ghost lb-dtxt', type: 'button', onclick: never(r.domain, 'tutto il dominio ' + r.domain) }, 'Mai più a questo dominio') : null,
        el('span', { class: 'grow' }),
        canPick(r) && r.status !== 'scartato' ? set('scartato', 'Scarta') : null,
        canPick(r) && r.status !== 'approvato' ? set('approvato', 'Approva') : null));
  }

  // ------------------------------------------------------------------ invio
  async function loadCamps() {
    try { const r = await call('campaigns'); LB.camps = r.campaigns || []; LB.cerr = ''; } catch (e) { LB.camps = null; LB.cerr = why(e); }
  }
  function sendPane() {
    const s = st(), K = LB.d.keys || {};
    const ev = (k) => (((LB.d.events) || []).find((x) => x.kind === k) || {}).n || 0;
    const sw = el('button', { class: 'tgl lb-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!s.send_on), onclick: () => (s.send_on ? sendOff() : sendOn()) },
      el('span', null, 'Invii a lemlist', el('small', null, s.send_on ? 'Accesi. Ok legale: ' + (s.legal_note || '—') : 'Spenti. Si accendono con l’ok dell’avvocato e il link dell’informativa per i lead.')),
      el('i', { 'aria-hidden': 'true' }));
    return el('div', { class: 'lb-pane' },
      el('section', { class: 'card lb-card lb-swcard' }, sw),
      s.send_on ? sendCard() : null,
      el('section', { class: 'card lb-card' }, el('h2', null, 'Come va'), el('p', { class: 'lb-note' }, 'Ultimi 90 giorni, letti da lemlist ogni 10 minuti.'),
        el('div', { class: 'lb-kpis' }, ...EVT.map(([k, l]) => kpi(num(ev(k)), l, k === 'rimbalzo' && ev(k) > 0 ? 'warn' : '')))),
      rulesCard(),
      optCard(),
      !K.lemlist ? el('p', { class: 'lb-note' }, 'Manca la chiave di lemlist (LEMLIST_API_KEY): senza, non si vedono le campagne e non si manda niente.') : null,
      el('p', { class: 'lb-note' }, 'Le email partono da lemlist, dai domini separati: mai da noonframe.com, da Resend o dalle caselle del pannello.'));
  }
  function sendOn() {
    const s = st();
    const w = win('Accendi gli invii', 'lb-edit');
    const note = el('textarea', { class: 'search', rows: '2', maxlength: '400', placeholder: 'Avv. Rossi, 20 dic 2026: ok per USA e UK' }, s.legal_note || '');
    const link = el('input', { class: 'search', type: 'url', maxlength: '300', placeholder: 'https://', value: s.privacy_url || '' });
    const c1 = el('input', { type: 'checkbox' }), c2 = el('input', { type: 'checkbox' });
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const go = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
      const n = note.value.trim(), u = link.value.trim();
      if (n.length < 10) { msg.textContent = ERR.legal_note; note.focus(); return; }
      if (!/^https:\/\/\S{3,}$/.test(u)) { msg.textContent = ERR.bad_link; link.focus(); return; }
      if (!c1.checked || !c2.checked) { msg.textContent = ERR.confirm_needed; return; }
      go.disabled = true; msg.textContent = '';
      try { await call('settings_save', { privacy_url: u, send_on: true, legal_note: n }); w.close(); toast('Invii accesi'); await reload(); if (!LB.camps) { await loadCamps(); paint(); } }
      catch (e) { msg.textContent = why(e); go.disabled = false; }
    } }, 'Accendi');
    const fld = (label, input, hint) => el('label', { class: 'fld lb-fld' }, el('span', null, label), input, hint ? el('small', { class: 'lb-help' }, hint) : null);
    rc(w.box, w.top('Accendere gli invii?'),
      el('div', { class: 'lb-form' },
        fld('Chi ha dato l’ok legale e quando', note, 'Resta nel registro delle azioni e arriva ai reparti Legale e GDPR.'),
        fld('Informativa per i lead', link, 'La pagina che dice da dove viene l’indirizzo e come opporsi. Va nelle email come {{informativa}}.'),
        el('label', { class: 'lb-check' }, c1, el('span', null, 'Le email partono solo da lemlist, dai domini separati, mai da noonframe.com.')),
        el('label', { class: 'lb-check' }, c2, el('span', null, 'Nella campagna ci sono il mittente vero, l’indirizzo postale e la disiscrizione con un clic.')),
        msg),
      el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), go));
    setTimeout(() => note.focus(), 30);
  }
  async function sendOff() {
    if (!(await askOk('Da adesso non si manda più niente a lemlist. Le campagne già partite su lemlist vanno fermate lì.', { title: 'Spegnere gli invii?', ok: 'Spegni', danger: true }))) return;
    try { await call('settings_save', { send_on: false }); toast('Invii spenti'); await reload(); } catch (e) { toast(why(e)); }
  }

  // il gruppo da mandare: approvate, fascia A, con un'email non ancora mandata; al massimo max_send
  async function loadBatch() {
    const r = await call('leads', { status: 'approvato' });
    const max = st().max_send || 50;
    LB.batch = (r.rows || []).filter((x) => x.tier === 'A' && (x.contacts || []).some((k) => !k.sent_at && k.verify !== 'non_valida')
      && (!ruleOf(x.country).only_generic || (x.contacts || []).some((k) => k.kind === 'generica'))).slice(0, max);
  }
  function sendCard() {
    const K = LB.d.keys || {};
    const box = el('section', { class: 'card lb-card' }, el('h2', null, 'Manda a una campagna'));
    if (!K.lemlist) { box.append(el('p', { class: 'lb-lead' }, ERR.lemlist_key)); return box; }
    if (LB.cerr) {
      box.append(el('div', { class: 'lb-warn' }, LB.cerr), el('div', { class: 'row' }, el('button', { class: 'btn sm', type: 'button', onclick: async () => { await loadCamps(); paint(); } }, 'Riprova')));
      return box;
    }
    if (!LB.camps) { box.append(el('div', { class: 'loading' }, 'Leggo le campagne di lemlist…')); loadCamps().then(() => paint()); return box; }
    if (!LB.batch) { box.append(el('div', { class: 'loading' }, 'Preparo le aziende approvate…')); loadBatch().then(() => paint(), (e) => { LB.cerr = why(e); paint(); }); return box; }
    const camp = el('select', { class: 'search' }, el('option', { value: '' }, LB.camps.length ? 'Scegli la campagna' : 'Nessuna campagna su lemlist'),
      ...LB.camps.map((c) => el('option', { value: c.id }, c.name + (c.status ? ' · ' + c.status : ''))));
    if (LB.camp && LB.camps.some((c) => c.id === LB.camp)) camp.value = LB.camp;
    camp.addEventListener('change', () => { LB.camp = camp.value; });
    const B = LB.batch;
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const out = el('div', { 'aria-live': 'polite' });
    if (!B.length) {
      box.append(el('p', { class: 'lb-lead' }, 'Nessuna azienda approvata da mandare. Approvale nella scheda Lead.'),
        el('div', { class: 'row' }, el('button', { class: 'btn sm', type: 'button', onclick: () => openLeads({ status: 'nuovo' }) }, 'Vai ai lead')));
      return box;
    }
    // i controlli dei paesi del gruppo, più quelli di sempre: vanno spuntati tutti
    const confirms = [...new Set(B.map((x) => ruleOf(x.country)).filter((r) => r.confirm).map((r) => r.name + ': ' + r.confirm))];
    confirms.push('Nella campagna ci sono la disiscrizione e il link {{informativa}}.');
    const cbs = confirms.map((t) => { const c = el('input', { type: 'checkbox' }); return { c, node: el('label', { class: 'lb-check' }, c, el('span', null, t)) }; });
    const go = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
      if (!camp.value) { msg.textContent = 'Scegli la campagna.'; camp.focus(); return; }
      if (cbs.some((x) => !x.c.checked)) { msg.textContent = ERR.confirm_needed; return; }
      const cn = (LB.camps.find((c) => c.id === camp.value) || {}).name || '';
      if (!(await askOk(num(B.length) + (B.length === 1 ? ' azienda va' : ' aziende vanno') + ' nella campagna «' + cn + '» di lemlist. Le email partono con i tempi della campagna.', { title: 'Mandare a lemlist?', ok: 'Manda' }))) return;
      go.disabled = true; msg.textContent = '';
      try {
        const r = await call('send', { campaign_id: camp.value, ids: B.map((x) => x.id), confirmed: true });
        const sk = Object.entries(r.skipped || {}).map(([k, n]) => num(n) + ' ' + (SKIP[k] || k));
        LB.batch = null;
        toast('Mandate: ' + num(r.sent));
        rc(out, el('p', { class: 'lb-ok' }, 'Mandate a lemlist: ' + num(r.sent) + '.' + (sk.length ? ' Non mandate: ' + sk.join(', ') + '.' : '')));
        await fetchState(); paint();
      } catch (e) { msg.textContent = why(e); go.disabled = false; }
    } }, 'Manda ' + num(B.length) + ' a lemlist');
    box.append(
      el('p', { class: 'lb-note' }, 'Testi, mittenti e tempi li prepari nella campagna su lemlist. Variabili: {{companyName}}, {{citta}}, {{categoria}}, {{paese}}, {{fonte}}, {{informativa}}.'),
      el('div', { class: 'lb-bar' }, camp, el('button', { class: 'btn sm ghost', type: 'button', onclick: async () => { LB.camps = null; LB.batch = null; paint(); } }, 'Aggiorna')),
      el('div', { class: 'lb-batch' }, ...B.slice(0, 8).map((x) => {
        const k = (x.contacts || []).find((c) => !c.sent_at && c.verify !== 'non_valida') || {};
        return el('div', { class: 'lb-bitem' }, el('b', null, x.name), el('small', null, [k.email, cname(x.country)].filter(Boolean).join(' · ')));
      }), B.length > 8 ? el('p', { class: 'lb-note' }, 'e altre ' + num(B.length - 8) + '.') : null),
      el('div', { class: 'lb-checks' }, ...cbs.map((x) => x.node)),
      msg, out,
      el('div', { class: 'row' }, el('span', { class: 'grow' }), go));
    return box;
  }
  function rulesCard() {
    const s = st();
    const link = el('input', { class: 'search', type: 'url', maxlength: '300', placeholder: 'https://', value: s.privacy_url || '' });
    const ret = el('input', { class: 'search', type: 'number', inputmode: 'numeric', min: '1', max: '36', value: String(s.retention_months || 12) });
    const mx = el('input', { class: 'search', type: 'number', inputmode: 'numeric', min: '1', max: '200', value: String(s.max_send || 50) });
    const cap = el('input', { class: 'search', type: 'number', inputmode: 'numeric', min: '1', max: '2000', value: String(s.month_cap_usd || 100) });
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const fld = (label, input, hint) => el('label', { class: 'fld lb-fld' }, el('span', null, label), input, hint ? el('small', { class: 'lb-help' }, hint) : null);
    const save = el('button', { class: 'btn primary sm', type: 'button', onclick: async () => {
      const u = link.value.trim();
      if (u && !/^https:\/\/\S{3,}$/.test(u)) { msg.textContent = ERR.bad_link; link.focus(); return; }
      if (!u && s.send_on) { msg.textContent = 'Con gli invii accesi l’informativa serve: prima spegni gli invii.'; link.focus(); return; }
      save.disabled = true; msg.textContent = '';
      try { await call('settings_save', { privacy_url: u || null, retention_months: +ret.value, max_send: +mx.value, month_cap_usd: +cap.value }); toast('Salvato'); await reload(); }
      catch (e) { msg.textContent = why(e); save.disabled = false; }
    } }, 'Salva');
    return el('section', { class: 'card lb-card' }, el('h2', null, 'Regole'),
      el('div', { class: 'lb-form' },
        fld('Informativa per i lead', link),
        el('div', { class: 'lb-3' }, fld('Chi non risponde si cancella dopo (mesi)', ret), fld('Aziende per invio', mx), fld('Tetto su Apify al mese ($)', cap)),
        el('p', { class: 'lb-note' }, 'Chi risponde resta 36 mesi dall’ultimo contatto. Dei disiscritti resta solo un’impronta, mai l’indirizzo.'),
        msg),
      el('div', { class: 'row' }, el('span', { class: 'grow' }), save));
  }
  function optCard() {
    const v = el('input', { class: 'search', maxlength: '254', placeholder: 'nome@azienda.com oppure azienda.com', 'aria-label': 'Email o dominio' });
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const go = el('button', { class: 'btn sm', type: 'button', onclick: async () => {
      const x = v.value.trim(); if (!x) { v.focus(); return; }
      if (!(await askOk(x + ' non riceverà più niente da noi, neanche da lemlist.', { title: 'Non scrivere mai?', ok: 'Non scrivere mai', danger: true }))) return;
      go.disabled = true; msg.textContent = '';
      try { const r = await call('optout', { value: x }); v.value = ''; toast(r.lemlist === false ? 'Fatto. lemlist non ha risposto: aggiungilo anche lì.' : 'Fatto'); await reload(); }
      catch (e) { msg.textContent = why(e); go.disabled = false; }
    } }, 'Aggiungi');
    v.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
    return el('section', { class: 'card lb-card' }, el('h2', null, 'Non scrivere mai'),
      el('p', { class: 'lb-note' }, 'Per chi te lo chiede per telefono o per email. Vale anche per i prossimi import.'),
      el('div', { class: 'lb-bar' }, v, go), msg);
  }

  // ------------------------------------------------------------------ paesi
  function countryPane() {
    const R = rules();
    return el('div', { class: 'lb-pane' },
      el('p', { class: 'lb-note' }, 'Dalla ricerca del 17 dicembre 2026, con la fonte di ogni paese. Non è un parere legale: prima del primo invio va confermato dall’avvocato. Un paese che non è qui vale «Serve il consenso».'),
      ...['A', 'B', 'C'].map((t) => {
        const L = R.filter((r) => r.tier === t);
        if (!L.length) return null;
        return el('section', { class: 'lb-tier' },
          el('div', { class: 'lb-tier-h' }, pill(TIER[t][0], TIER[t][1]), el('small', null, TIER[t][2]), el('span', { class: 'grow' }), el('small', null, num(L.length) + (L.length === 1 ? ' paese' : ' paesi'))),
          el('div', { class: 'lb-list' }, ...L.map((r) => el('div', { class: 'lb-crow' },
            el('div', { class: 'lb-crow-h' }, el('b', null, r.name), el('span', { class: 'chip' }, r.country), r.only_generic ? el('span', { class: 'chip' }, 'Solo indirizzi dell’azienda') : null,
              el('span', { class: 'grow' }), extA('Fonte', r.source_url, 'lb-link')),
            el('p', { class: 'lb-txt' }, r.condition),
            r.confirm ? el('small', { class: 'lb-help' }, 'Prima di mandare: ' + r.confirm) : null,
            r.note ? el('small', { class: 'lb-help' }, r.note) : null))));
      }));
  }

  EXT.push({
    match: (v) => v === 'b2b',
    allowed: () => owner(),
    load: async (v, force) => { if (force || !LB.d) { await fetchState(); if (force) { LB.camps = null; LB.batch = null; } } if (LB.tab === 'lead' && (force || !LB.L)) await fetchLeads(); },
    render: (main) => paint(main),
  });
})();
