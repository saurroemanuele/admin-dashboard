// Sezione Yunoly «Lead B2B» (view `b2b`, solo il proprietario; 17 dic 2026).
// Emanuele: «una sezione di scraping, strumento di Yunoly, collegandolo con Apify», «deve essere mondo non solo Italia», «ci deve essere
// un pannello dove ti vai a segnare che tipo di lead stai cercando», «usiamo lemlist». Ricerca e regole in Documents\VODcut\RICERCA-LEAD-B2B.md.
// Schede:
//  - Ricerche: «Cosa cerchi» (chi cerchi in una barra libera, frasi per Google Maps anche dall'AI, paesi cercati per nome, zone, quante, budget), stima,
//    avvio su Apify, stato; ogni ricerca è per una delle nostre app (la scelta compare da 2 app in su)
//  - Lead: le aziende trovate con il voto dell'AI; approva, scarta, rivaluta, «non scrivere mai»
//  - Invio: interruttore degli invii (si accende con la nota dell'ok legale e l'informativa), invio a una campagna di lemlist, numeri, regole
//  - Paesi: le regole per paese (A si scrive, B solo a mano, C serve il consenso), con la fonte
// LinkedIn (server v3, 17 dic 2026, Emanuele: «diamo la possibilità anche di impostarlo nel pannello perché serve per generare lead b2b»): una ricerca può
// leggere le pagine aziendali di LinkedIn (settore, dipendenti, sede; mai persone) e tenere solo le aziende con i dipendenti scelti. Si accende in Regole
// (o dalla finestra della ricerca), con l'attore di Apify che le legge.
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
  const SST = { bozza: ['Bozza', 'no'], in_corso: ['In corso', 'queued'], importa: ['Importo', 'queued'], pronta: ['Pronta', 'done'], errore: ['Errore', 'bad'], annullata: ['Fermata', 'no'], linkedin: ['LinkedIn', 'queued'] };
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
    no_targets: 'Prima scrivi chi cerchi.', ai_key: 'Manca la chiave di Anthropic: scrivi le frasi tu.', ai_down: 'L’AI non risponde. Riprova o scrivi le frasi tu.',
    bad_app: 'Questa app non c’è più: scegline un’altra.', bad_op: 'Il server non sa ancora farlo: va aggiornata la funzione «lead-b2b».',
    li_off: 'LinkedIn è spento: accendilo in Invio › Regole o togli LinkedIn dalla ricerca.', bad_size: 'Dipendenti: il primo numero non può superare il secondo.',
    li_budget: 'Il budget è finito prima di LinkedIn: alcune aziende sono rimaste senza i dati di LinkedIn.',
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
  const running = (s) => s.status === 'in_corso' || s.status === 'importa' || s.status === 'linkedin';
  // LinkedIn: server v3; dipendenti scritti come su LinkedIn («11–50», «10.001+»)
  const liV = () => !!LB.d && (LB.d.v || 0) >= 3;
  const liActors = () => (LB.d && LB.d.li) || [];
  const per1k = (a) => a ? usd(a.item * 1000).replace(/,00 \$$/, ' $') + ' ogni 1.000 aziende' : '';
  const sizeTxt = (a, b) => a == null ? '' : b == null ? num(a) + '+' : a === b ? num(a) : num(a) + '–' + num(b);
  const SIZE_FROM = [2, 11, 51, 201, 501, 1001, 5001, 10001], SIZE_TO = [10, 50, 200, 500, 1000, 5000, 10000];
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
    const top = (title, sub) => el('div', { class: 'row lb-win-h' }, sub ? el('div', { class: 'grow lb-ttl' }, el('h2', null, title), sub) : el('h2', { class: 'grow' }, title),
      el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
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
      s.status === 'linkedin' ? el('p', { class: 'lb-note' }, 'Google Maps ha finito: ora LinkedIn legge le pagine aziendali. Il voto dell’AI arriva dopo.') : null,
      el('section', { class: 'lb-sec' }, el('h3', null, 'Cosa cerca'),
        dl([['Per', apps().length > 1 ? appName(s.app_id) : null], ['Chi', s.targets.map(tLabel).join(', ')], ['Frasi', s.terms.join(' · ')], ['Paesi', s.countries.map(cname).join(', ')],
          ['Zone', (s.places || []).join(', ')], ['In parole tue', s.note], ['Quante al massimo', num(s.max_places)], ['Voto minimo', s.min_score + ' su 10'],
          ['LinkedIn', s.linkedin ? 'Sì' + (s.size_min != null || s.size_max != null ? ' · ' + (s.size_max == null ? 'da ' + num(s.size_min) : s.size_min == null ? 'fino a ' + num(s.size_max)
            : num(s.size_min) + '–' + num(s.size_max)) + ' dipendenti' : '') : null]])),
      el('section', { class: 'lb-sec' }, el('h3', null, 'Numeri'),
        dl([['Budget', usd(s.budget_usd)], ['Stima', s.est_usd != null ? usd(s.est_usd) : null], ['Spesa vera', s.status === 'bozza' ? null : usd(s.spent_usd)],
          ['Luoghi letti', s.status === 'bozza' ? null : num(s.found)], ['Aziende nuove', s.status === 'bozza' ? null : num(s.imported)],
          ['Con email', s.status === 'bozza' ? null : num(s.with_email)],
          ['Trovate su LinkedIn', s.linkedin && s.status !== 'bozza' && s.li_asked ? num(s.li_found) + ' su ' + num(s.li_asked) : null],
          ['Creata', when(s.created_at)], ['Partita', s.started_at ? when(s.started_at) : null],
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
      + (s.linkedin ? ' Dopo Google Maps legge le pagine aziendali di LinkedIn.' : '')
      + (B.length ? ' In ' + B.join(', ') + ' si salvano le aziende senza email.' : ''), { title: 'Avviare «' + s.name + '»?', ok: 'Avvia' });
  }
  // accendere LinkedIn per tutte le ricerche (Regole o finestra della ricerca)
  function liAsk() {
    return askOk('Le ricerche potranno leggere le pagine aziendali di LinkedIn con un attore di Apify: settore, dipendenti, sede, anno e descrizione. Mai persone, nessun account LinkedIn. '
      + 'I termini di LinkedIn vietano lo scraping: è tra le domande per l’avvocato.', { title: 'Accendere LinkedIn?', ok: 'Accendi' });
  }
  function openLeads(f) {
    Object.assign(LB.lf, { status: 'nuovo', search: '', country: '', min: '', q: '' }, f);
    LB.sel.clear(); LB.L = null; setTab('lead');
  }

  // ------------------------------------------------------------------ «Cosa cerchi»
  // 17 dic 2026, Emanuele: «anche il chi cerchi senza una barra ti limita davvero tanto… io guardo al dopo quando possiamo sviluppare più tool».
  // «Chi cerchi» è una barra libera con le idee dell'app e quelle già usate; ogni ricerca è per una delle nostre app (la scelta si vede da 2 app in su);
  // le frasi per Google Maps arrivano dalle idee o dall'AI (op terms_suggest, server v2); i paesi si cercano per nome.
  const apps = () => (LB.d && LB.d.apps && LB.d.apps.length ? LB.d.apps : [{ id: 'noonframe', name: 'NoonFrame' }]);
  const appName = (id) => (apps().find((a) => a.id === id) || {}).name || id;
  const suggest = (app) => (LB.d && LB.d.suggest ? LB.d.suggest[app] || {} : app === 'noonframe' ? targets() : {});
  const tLabel = (t) => { for (const m of Object.values((LB.d && LB.d.suggest) || { noonframe: targets() })) if (m[t]) return m[t].label; return t; };
  const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const cap1 = (x) => x ? x.charAt(0).toUpperCase() + x.slice(1) : x;

  function sEdit(s, copy) {
    const isNew = !s || copy;
    const A = apps();
    const saved = pref('app', '');
    const V = {
      app: s && s.app_id && A.some((a) => a.id === s.app_id) ? s.app_id : A.some((a) => a.id === saved) ? saved : A[0].id,
      targets: s ? [...s.targets] : [], terms: s ? [...s.terms] : [], countries: s ? s.countries.filter((c) => ruleOf(c).tier !== 'C') : [],
      places: s ? [...(s.places || [])] : [], ideas: [],
      li: !!(s && s.linkedin), smin: s && s.size_min != null ? s.size_min : null, smax: s && s.size_max != null ? s.size_max : null,
    };
    const AI = !!(LB.d && LB.d.keys && LB.d.keys.ai) && (LB.d.v || 0) >= 2;
    const w = win('Cosa cerchi', 'lb-edit');
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const say = (t) => { msg.textContent = t || ''; };
    const est = el('p', { class: 'lb-est', 'aria-live': 'polite' });

    // nome scritto da solo: tutto se ci sta in 80 caratteri, altrimenti più corto (mai tagliato a metà)
    const autoName = () => {
      const T = V.targets.map(tLabel), C = V.countries.map(cname);
      const mk = (t, c) => cap1([t, c].filter(Boolean).join(' · '));
      const L = [mk(T.join(', '), C.join(', ')), mk(T.length > 1 ? T[0] + ' e altri' : T[0], C.length > 2 ? C.length + ' paesi' : C.join(', ')),
        mk(T[0], C.length ? C.length + (C.length === 1 ? ' paese' : ' paesi') : '')];
      return (L.find((x) => x.length <= 80) ?? L[2].slice(0, 80)) || 'Nuova ricerca';
    };
    const name = el('input', { class: 'search', maxlength: '80', autocomplete: 'off', value: s ? (copy ? s.name + ' (copia)' : s.name) : '' });
    const paintName = () => { name.placeholder = autoName(); };
    const note = el('textarea', { class: 'search', rows: '2', maxlength: '600', placeholder: 'Es. agenzie piccole che fanno video brevi per i clienti, meglio se hanno anche un podcast' }, s && s.note ? s.note : '');

    // per quale app: da 2 app nostre in su
    const appSeg = el('div');
    const paintApp = () => rc(appSeg, A.length > 1 ? seg(A.map((a) => [a.id, a.name]), V.app, (k) => {
      V.app = k; keep('app', k); V.ideas = []; paintApp(); paintQuick(); paintIdeas(); if (sub) sub.textContent = 'Per ' + appName(k);
    }, 'Per quale app') : null);

    // chi cerchi: barra libera con le idee dell'app e quelle già cercate
    const tOpts = (q) => {
      const S = suggest(V.app), f = fold(q);
      const L = Object.entries(S).map(([k, t]) => ({ v: k, label: t.label, find: t.label + ' ' + t.terms.join(' ') }))
        .concat(((LB.d.used || {})[V.app] || []).filter((t) => !S[t]).map((t) => ({ v: t, label: t, hint: 'già cercato', find: t })));
      return f ? L.filter((x) => fold(x.find).includes(f)) : L;
    };
    const who = tagBar({ values: V.targets, max: 12, each: 60, label: 'Chi cerchi', free: true, options: tOpts, labelOf: tLabel,
      placeholder: 'Scrivi chi cerchi: agenzie social, studi di podcast, videomaker…', more: 'Aggiungi altro…',
      full: () => say('Al massimo 12.'), changed: onTarget });
    const quick = el('div', { class: 'lb-quick' });
    function paintQuick() {
      const L = V.targets.length < 12 ? tOpts('').filter((x) => !V.targets.includes(x.v)).slice(0, 10) : [];
      rc(quick, ...(L.length ? [el('small', null, 'Idee'), ...L.map((x) => el('button', { type: 'button', class: 'lb-idea', onclick: () => who.add(x.v) }, '＋ ' + x.label))] : []));
    }
    function onTarget(how, v) {
      const t = suggest(V.app)[v];
      if (t) {
        if (how === 'add') { for (const x of t.terms) if (!V.terms.includes(x) && V.terms.length < 8) V.terms.push(x); }
        else V.terms.splice(0, V.terms.length, ...V.terms.filter((x) => !t.terms.includes(x)));
        terms.paint();
      } else if (how === 'add') ideasSoon();
      say(''); paintQuick(); paintIdeas(); paintName(); quoteSoon();
    }

    // frasi per Google Maps: idee dai suggerimenti scelti e dall'AI
    const terms = chipInput(V.terms, 8, 80, 'Aggiungi una frase', 'Come le scriveresti nella barra di Google Maps, in inglese o nella lingua del paese. Al massimo 8.',
      () => { paintIdeas(); quoteSoon(); });
    const ideas = el('div', { class: 'lb-quick' });
    const aiNote = el('small', { class: 'lb-help lb-ainote', 'aria-live': 'polite' });
    const aiBtn = AI ? el('button', { type: 'button', class: 'btn sm', onclick: () => askIdeas(true) }, 'Suggerisci con l’AI') : null;
    function paintIdeas() {
      const S = suggest(V.app);
      const L = [...new Set(V.targets.flatMap((t) => (S[t] ? S[t].terms : [])).concat(V.ideas))].filter((x) => !V.terms.includes(x)).slice(0, 12);
      rc(ideas, ...(L.length && V.terms.length < 8 ? [el('small', null, 'Idee'), ...L.map((x) => el('button', { type: 'button', class: 'lb-idea', onclick: () => {
        if (V.terms.length < 8 && !V.terms.includes(x)) { V.terms.push(x); terms.paint(); paintIdeas(); quoteSoon(); }
      } }, '＋ ' + x)), L.length > 1 ? el('button', { type: 'button', class: 'btn sm ghost', onclick: () => {
        for (const x of L) if (V.terms.length < 8 && !V.terms.includes(x)) V.terms.push(x);
        terms.paint(); paintIdeas(); quoteSoon();
      } }, 'Aggiungi tutte') : null] : []));
    }
    let aiN = 0, aiTo = 0;
    function ideasSoon() { if (!AI) return; clearTimeout(aiTo); aiTo = setTimeout(() => askIdeas(false), 700); }
    async function askIdeas(byHand) {
      const S = suggest(V.app);
      if (!byHand && !V.targets.some((t) => !S[t])) return;
      if (!V.targets.length) { aiNote.textContent = 'Prima scrivi chi cerchi.'; who.focus(); return; }
      const me = ++aiN; clearTimeout(aiTo);
      aiNote.textContent = 'Cerco le frasi…'; if (aiBtn) aiBtn.disabled = true;
      try {
        const r = await call('terms_suggest', { app: V.app, targets: V.targets.map(tLabel), countries: V.countries, note: note.value.trim() || null });
        if (me !== aiN) return;
        V.ideas = (r && r.terms) || [];
        // senza frasi le prime idee entrano da sole (si tolgono con la X), così la stima parte subito
        if (!V.terms.length) { for (const x of V.ideas) if (V.terms.length < 8) V.terms.push(x); terms.paint(); quoteSoon(); }
        aiNote.textContent = V.ideas.length ? '' : 'L’AI non ha trovato frasi: scrivile tu.';
        paintIdeas();
      } catch (e) { if (me === aiN) aiNote.textContent = why(e); }
      if (me === aiN && aiBtn) aiBtn.disabled = false;
    }

    // paesi: si cercano per nome; sotto le idee dei paesi dove si scrive, quelli «solo a mano» in una riga che si apre, quelli col consenso solo in una frase
    const cOpts = (q) => {
      const f = fold(q);
      return rules().filter((r) => !f || fold(r.name).includes(f) || fold(r.country) === f)
        .sort((a, b) => a.tier.localeCompare(b.tier) || a.name.localeCompare(b.name, 'it'))
        .map((r) => ({ v: r.country, label: r.name, hint: r.tier === 'C' ? 'serve il consenso' : TIER[r.tier][0], off: r.tier === 'C' }));
    };
    const where = tagBar({ values: V.countries, max: 12, each: 40, limit: 40, label: 'Paesi', options: cOpts,
      labelOf: (c) => cname(c) + (ruleOf(c).tier === 'B' ? ' · a mano' : ''),
      placeholder: 'Cerca un paese…', more: 'Un altro paese…', full: () => say('Al massimo 12 paesi per ricerca.'),
      changed: () => { say(''); paintCQuick(); paintName(); quoteSoon(); } });
    const cQuick = el('div', { class: 'lb-cq' });
    let openB = V.countries.some((c) => ruleOf(c).tier === 'B');
    function paintCQuick() {
      const pick = (r) => el('button', { type: 'button', class: 'lb-idea', onclick: () => where.add(r.country) }, '＋ ' + r.name);
      const by = (t) => rules().filter((r) => r.tier === t).sort((a, b) => a.name.localeCompare(b.name, 'it'));
      const a = by('A').filter((r) => !V.countries.includes(r.country)), b = by('B'), bFree = b.filter((r) => !V.countries.includes(r.country)), c = by('C');
      const full = V.countries.length >= 12;
      const det = b.length ? el('details', { class: 'lb-det', open: openB ? true : null, ontoggle: (e) => { openB = e.currentTarget.open; } },
        el('summary', null, 'Solo a mano', el('i', null, num(b.length))),
        el('p', { class: 'lb-help' }, TIER.B[2]),
        bFree.length && !full ? el('div', { class: 'lb-quick' }, ...bFree.map(pick)) : el('p', { class: 'lb-help' }, full ? 'Hai già 12 paesi.' : 'Già tutti scelti.')) : null;
      rc(cQuick,
        a.length && !full ? el('div', { class: 'lb-quick' }, el('small', null, 'Si scrive'), ...a.map(pick)) : null,
        det,
        c.length ? el('p', { class: 'lb-help' }, 'Non si cerca in ' + c.map((r) => r.name).join(', ') + ': serve il consenso. Le regole sono nella scheda Paesi.') : null);
    }
    const places = chipInput(V.places, 10, 80, 'Aggiungi una città o una zona', 'Facoltative. Ogni zona è una ricerca in più in ogni paese.', () => quoteSoon());

    // LinkedIn: pagine aziendali dopo Google Maps, con i dipendenti voluti (server v3)
    const liBox = el('div', { class: 'lb-li' });
    const optN = (n, first) => el('option', { value: n == null ? '' : String(n) }, n == null ? first : num(n));
    const dFrom = el('select', { class: 'search', 'aria-label': 'Dipendenti da' }, optN(null, 'Qualsiasi'), ...SIZE_FROM.map((n) => optN(n)));
    const dTo = el('select', { class: 'search', 'aria-label': 'Dipendenti fino a' }, optN(null, 'Qualsiasi'), ...SIZE_TO.map((n) => optN(n)));
    dFrom.value = V.smin == null ? '' : String(V.smin); dTo.value = V.smax == null ? '' : String(V.smax);
    if (V.smin != null && dFrom.value !== String(V.smin)) { dFrom.append(optN(V.smin)); dFrom.value = String(V.smin); }
    if (V.smax != null && dTo.value !== String(V.smax)) { dTo.append(optN(V.smax)); dTo.value = String(V.smax); }
    const onSize = () => { V.smin = dFrom.value ? +dFrom.value : null; V.smax = dTo.value ? +dTo.value : null; say(V.smin != null && V.smax != null && V.smin > V.smax ? ERR.bad_size : ''); };
    dFrom.addEventListener('change', onSize); dTo.addEventListener('change', onSize);
    function paintLi() {
      const on = !!st().li_on, A = liActors().find((a) => a.id === st().li_actor) || liActors()[0];
      const sw = el('button', { class: 'tgl lb-tgl', type: 'button', role: 'switch', 'aria-checked': String(V.li && on), disabled: on ? null : true,
        onclick: () => { V.li = !V.li; paintLi(); quoteSoon(); } },
        el('span', null, 'Completa con LinkedIn',
          el('small', null, 'Settore, dipendenti e sede dalla pagina aziendale, prima del voto dell’AI. Mai persone.' + (A ? ' Circa ' + per1k(A) + '.' : ''))),
        el('i', { 'aria-hidden': 'true' }));
      rc(liBox, sw,
        !on ? el('div', { class: 'lb-fh' }, el('span', { class: 'lb-help' }, 'LinkedIn è spento per tutte le ricerche.'),
          el('button', { class: 'btn sm', type: 'button', onclick: liTurnOn }, 'Accendi LinkedIn')) : null,
        on && V.li ? el('div', { class: 'lb-fld' }, el('span', null, 'Dipendenti'),
          el('div', { class: 'lb-2' }, el('label', { class: 'fld lb-fld' }, el('small', { class: 'lb-help' }, 'Da'), dFrom), el('label', { class: 'fld lb-fld' }, el('small', { class: 'lb-help' }, 'Fino a'), dTo)),
          el('small', { class: 'lb-help' }, 'Fuori da questi numeri l’azienda si scarta da sola. Se LinkedIn non dice quanti sono, resta.')) : null);
    }
    async function liTurnOn(e) {
      const b = e.currentTarget;
      if (!(await liAsk())) return;
      b.disabled = true;
      try { await call('settings_save', { li_on: true }); LB.d.settings.li_on = true; V.li = true; toast('LinkedIn acceso'); paintLi(); quoteSoon(); }
      catch (er) { say(why(er)); b.disabled = false; }
    }

    const maxP = el('input', { class: 'search', type: 'number', inputmode: 'numeric', min: '10', max: '5000', step: '10', value: String(s ? s.max_places : 300) });
    const budget = el('input', { class: 'search', type: 'number', inputmode: 'decimal', min: '1', max: '500', step: '1', value: String(s ? s.budget_usd : 10) });
    const minS = el('select', { class: 'search' }, ...Array.from({ length: 11 }, (_, i) => el('option', { value: String(i) }, i === 0 ? 'Nessuno' : i + ' su 10')));
    minS.value = String(s ? s.min_score : 6);

    const collect = () => ({ id: !isNew && s ? s.id : null, app: V.app, name: name.value.trim() || autoName(), targets: V.targets, terms: V.terms, countries: V.countries,
      places: V.places, max_places: +maxP.value || 300, budget_usd: +budget.value || 10, min_score: +minS.value, note: note.value.trim() || null,
      ...(liV() ? { linkedin: V.li && !!st().li_on, size_min: V.li ? V.smin : null, size_max: V.li ? V.smax : null } : {}) });
    let qn = 0, qTo = 0;
    function quoteSoon() { clearTimeout(qTo); qTo = setTimeout(doQuote, 400); }
    async function doQuote() {
      const v = collect(), me = ++qn;
      if (!v.terms.length || !v.countries.length) { rc(est, el('span', { class: 'lb-dim' }, !v.terms.length ? 'Scrivi chi cerchi e almeno una frase per la stima.' : 'Scegli un paese per la stima.')); return; }
      rc(est, el('span', { class: 'lb-dim' }, 'Calcolo la stima…'));
      try {
        const r = await call('quote', { search: v });
        if (me !== qn) return;
        const q = r.quote, over = q.usd > v.budget_usd;
        rc(est, el('b', null, 'Fino a ' + num(q.places) + ' luoghi'), el('span', null, ' · ' + num(q.runs) + (q.runs === 1 ? ' ricerca' : ' ricerche') + ' su Apify · al massimo '),
          el('b', { class: over ? 'lb-bad' : '' }, usd(q.usd)), q.li_usd > 0 ? el('span', null, ' (LinkedIn ' + usd(q.li_usd) + ')') : null,
          over ? el('span', { class: 'lb-bad' }, ', più del budget') : null);
      } catch (e) { if (me === qn) rc(est, el('span', { class: 'lb-bad' }, why(e))); }
    }
    [maxP, budget].forEach((i) => i.addEventListener('input', quoteSoon));

    const check = () => {
      const v = collect();
      if (!v.targets.length && !v.terms.length) { say('Scrivi chi cerchi.'); who.focus(); return null; }
      if (!v.terms.length) { say(AI ? 'Aggiungi almeno una frase da cercare, oppure «Suggerisci con l’AI».' : ERR.no_terms); return null; }
      if (!v.countries.length) { say(ERR.no_countries); where.focus(); return null; }
      if (v.max_places < 10 || v.max_places > 5000) { say('Le aziende vanno da 10 a 5.000.'); maxP.focus(); return null; }
      if (v.budget_usd < 1 || v.budget_usd > 500) { say('Il budget va da 1 a 500 $.'); budget.focus(); return null; }
      if (v.linkedin && v.size_min != null && v.size_max != null && v.size_min > v.size_max) { say(ERR.bad_size); dFrom.focus(); return null; }
      return v;
    };
    const save = async (andStart, btn) => {
      const v = check(); if (!v) return;
      btn.disabled = true; say('');
      try {
        const r = await call('search_save', { search: v });
        if (andStart) {
          const s2 = Object.assign({}, v, { id: r.id, est_usd: r.quote ? r.quote.usd : null });
          if (!(await startAsk(s2))) { w.close(); toast('Bozza salvata'); await reload(); return; }
          await call('search_start', { id: r.id });
          w.close(); toast('Ricerca partita'); await reload(); return;
        }
        w.close(); toast(isNew ? 'Bozza salvata' : 'Salvata'); await reload();
      } catch (e) { say(why(e)); btn.disabled = false; }
    };
    const bSave = el('button', { class: 'btn', type: 'button', onclick: (e) => save(false, e.currentTarget) }, 'Salva la bozza');
    const bGo = el('button', { class: 'btn primary', type: 'button', onclick: (e) => save(true, e.currentTarget) }, 'Salva e avvia');
    const fld = (label, input, hint) => el('label', { class: 'fld lb-fld' }, el('span', null, label), input, hint ? el('small', { class: 'lb-help' }, hint) : null);
    const sec = (title, ...kids) => el('section', { class: 'lb-sec lb-fsec' }, title ? el('h3', null, title) : null, ...kids);
    const sub = A.length > 1 ? null : el('small', null, 'Per ' + appName(V.app));

    paintApp(); paintQuick(); paintIdeas(); paintCQuick(); paintName(); if (liV()) paintLi();
    rc(w.box,
      w.top(isNew ? 'Nuova ricerca' : 'Modifica la ricerca', sub),
      el('div', { class: 'lb-form' },
        sec('Chi cerchi', A.length > 1 ? el('div', { class: 'lb-fld' }, el('span', null, 'Per quale app'), appSeg) : null, who.node, quick,
          fld('Il cliente giusto, in parole tue', note, 'Facoltativo. Lo legge l’AI che suggerisce le frasi e dà il voto alle aziende.')),
        sec('Frasi da cercare su Google Maps', el('div', { class: 'lb-fh' }, el('span', { class: 'lb-help' }, 'Apify cerca queste frasi in ogni paese.'), aiBtn), terms.node, ideas, aiNote),
        sec('Dove', where.node, cQuick, el('div', { class: 'lb-fld' }, el('span', null, 'Città o zone'), places.node)),
        liV() ? sec('LinkedIn', liBox) : null,
        sec('Quanto', el('div', { class: 'lb-3' }, fld('Aziende al massimo', maxP), fld('Budget ($)', budget, 'Apify si ferma lì.'), fld('Voto minimo', minS, 'Per la lista dei lead.'))),
        sec(null, fld('Nome della ricerca', name, 'Facoltativo: se lo lasci vuoto si usa quello in grigio.')),
        msg),
      el('div', { class: 'row lb-foot' }, est, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), bSave, bGo));
    quoteSoon();
    setTimeout(() => (V.targets.length ? where : who).focus(), 30);
  }

  // barra con le parole scelte e una lista che si apre scrivendo o con la freccia giù (frecce, Invio, Esc chiude solo la lista)
  let tbN = 0;
  function tagBar(o) {
    const id = 'lb-tb' + (++tbN);
    const box = el('div', { class: 'lb-chipin lb-tbar' });
    const inp = el('input', { class: 'lb-chipin-i', maxlength: String(o.each), autocomplete: 'off', role: 'combobox', 'aria-label': o.label,
      'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id });
    const pop = el('div', { class: 'lb-tpop', id, role: 'listbox', 'aria-label': o.label, hidden: true });
    let items = [], cur = -1;
    const clean = () => inp.value.trim().replace(/\s+/g, ' ');
    function add(v, fromList) {
      if (!v) return;
      if (o.values.length >= o.max) { if (o.full) o.full(); return; }
      if (!o.values.some((x) => fold(x) === fold(v))) { o.values.push(v); o.changed('add', v); }
      inp.value = ''; items = []; draw(); paint();
      if (fromList) inp.focus();
    }
    function remove(i) { const v = o.values.splice(i, 1)[0]; o.changed('remove', v); paint(); }
    function list(all) {
      const q = clean();
      if (!q && !all) return [];
      const L = o.options(q).filter((x) => !o.values.some((v) => fold(v) === fold(x.v))).slice(0, o.limit || 8);
      if (o.free && q && !L.some((x) => fold(x.label) === fold(q))) L.push({ v: q, free: true });   // in fondo: Invio prende il suggerimento che corrisponde
      return L;
    }
    const first = () => items.findIndex((x) => !x.off);
    function open(all) { items = list(all); cur = first(); draw(); }
    function draw() {
      if (!items.length) { pop.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); return; }
      rc(pop, ...items.map((x, i) => el('div', { id: id + '-' + i, role: 'option', class: 'lb-topt' + (x.off ? ' off' : ''), 'aria-selected': String(i === cur),
        'aria-disabled': x.off ? 'true' : null, onmousedown: (e) => e.preventDefault(), onclick: () => { if (!x.off) add(x.v, true); } },
        el('span', { class: 'grow' }, x.free ? el('span', null, 'Aggiungi ', el('b', null, '«' + x.v + '»')) : x.label), x.hint ? el('small', null, x.hint) : null)));
      pop.hidden = false; inp.setAttribute('aria-expanded', 'true');
      if (cur >= 0) { inp.setAttribute('aria-activedescendant', id + '-' + cur); const n = pop.children[cur]; if (n && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); }
      else inp.removeAttribute('aria-activedescendant');
    }
    function move(d) {
      if (!items.length) return;
      let i = cur;
      for (let k = 0; k < items.length; k++) { i = (i + d + items.length) % items.length; if (!items[i].off) break; }
      cur = i; draw();
    }
    inp.addEventListener('input', () => open(false));
    inp.addEventListener('keydown', (e) => {
      const on = !pop.hidden;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!on) open(true); else move(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter' || (e.key === ',' && o.free)) {
        e.preventDefault();
        const x = on && cur >= 0 ? items[cur] : null;
        if (x && !x.off) add(x.v, true); else if (o.free && clean()) add(clean(), true);
      } else if (e.key === 'Escape' && on) { e.preventDefault(); e.stopPropagation(); items = []; draw(); }
      else if (e.key === 'Tab' && on) { items = []; draw(); }
      else if (e.key === 'Backspace' && !inp.value && o.values.length) remove(o.values.length - 1);
    });
    // uscendo dal campo: le parole scritte restano (barra libera), la lista si chiude
    inp.addEventListener('blur', () => { if (o.free && clean()) add(clean(), false); items = []; draw(); });
    box.addEventListener('click', (e) => { if (e.target === box) inp.focus(); });
    function paint() {
      rc(box, ...o.values.map((v, i) => el('span', { class: 'lb-chipin-c' }, el('span', null, o.labelOf(v)),
        el('button', { type: 'button', 'aria-label': 'Togli ' + o.labelOf(v), onclick: () => { remove(i); inp.focus(); } }, '×'))),
        o.values.length < o.max ? inp : null);
      inp.placeholder = o.values.length ? (o.more || '') : o.placeholder;
    }
    paint();
    return { node: el('div', { class: 'lb-tb' }, box, pop), add: (v) => add(v, false), paint, focus: () => inp.focus() };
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
    box.addEventListener('click', (e) => { if (e.target === box) inp.focus(); });
    function paint() {
      rc(box, ...arr.map((t, i) => el('span', { class: 'lb-chipin-c' }, el('span', null, t),
        el('button', { type: 'button', 'aria-label': 'Togli ' + t, onclick: () => { arr.splice(i, 1); paint(); changed(); } }, '×'))),
      arr.length < max ? inp : null);
    }
    paint();
    return { node: el('div', { class: 'lb-chipwrap' }, box, hint ? el('small', { class: 'lb-help' }, hint) : null), paint };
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
        el('small', null, [r.category, [r.city, cname(r.country)].filter(Boolean).join(', '), r.domain, r.li_size_min != null ? sizeTxt(r.li_size_min, r.li_size_max) + ' dipendenti' : null]
          .filter(Boolean).join(' · ')),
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
      liSec(r),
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

  // dati dalla pagina aziendale di LinkedIn (testo dell'azienda: solo come testo)
  const LIS = { attesa: 'La pagina LinkedIn arriva tra poco.', in_corso: 'LinkedIn la sta leggendo.', non_trovata: 'Pagina LinkedIn non trovata.',
    errore: 'LinkedIn non ha risposto per questa azienda.', saltata: 'Non cercata su LinkedIn (budget finito o LinkedIn spento).' };
  function liSec(r) {
    if (!r.li_status && !r.li_url) return null;
    const page = r.li_url ? extA('Pagina aziendale', r.li_url, 'lb-link') : null;
    if (r.li_status !== 'ok') return el('section', { class: 'lb-sec' }, el('h3', null, 'LinkedIn'), el('p', { class: 'lb-note' }, LIS[r.li_status] || ''), page ? dl([['Pagina', page]]) : null);
    return el('section', { class: 'lb-sec' }, el('h3', null, 'LinkedIn'),
      dl([['Settore', r.li_industry], ['Dipendenti', r.li_size_min != null ? sizeTxt(r.li_size_min, r.li_size_max) : null], ['Sede', r.li_hq], ['Fondata', r.li_founded ? String(r.li_founded) : null],
        ['Pagina', page]]),
      r.li_desc ? el('p', { class: 'lb-txt lb-desc' }, r.li_desc) : null);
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
    // LinkedIn (server v3): acceso o spento per tutte le ricerche, e chi legge le pagine
    const liOn = el('input', { type: 'checkbox', checked: s.li_on ? true : null });
    const liSel = el('select', { class: 'search' }, ...liActors().map((a) => el('option', { value: a.id }, a.label + ' · circa ' + per1k(a))));
    if (s.li_actor) liSel.value = s.li_actor;
    const msg = el('p', { class: 'lb-err', role: 'alert' });
    const fld = (label, input, hint) => el('label', { class: 'fld lb-fld' }, el('span', null, label), input, hint ? el('small', { class: 'lb-help' }, hint) : null);
    const save = el('button', { class: 'btn primary sm', type: 'button', onclick: async () => {
      const u = link.value.trim();
      if (u && !/^https:\/\/\S{3,}$/.test(u)) { msg.textContent = ERR.bad_link; link.focus(); return; }
      if (!u && s.send_on) { msg.textContent = 'Con gli invii accesi l’informativa serve: prima spegni gli invii.'; link.focus(); return; }
      if (liV() && liOn.checked && !s.li_on && !(await liAsk())) return;
      save.disabled = true; msg.textContent = '';
      try {
        await call('settings_save', Object.assign({ privacy_url: u || null, retention_months: +ret.value, max_send: +mx.value, month_cap_usd: +cap.value },
          liV() ? { li_on: liOn.checked, li_actor: liSel.value || 'meka' } : {}));
        toast('Salvato'); await reload();
      } catch (e) { msg.textContent = why(e); save.disabled = false; }
    } }, 'Salva');
    return el('section', { class: 'card lb-card' }, el('h2', null, 'Regole'),
      el('div', { class: 'lb-form' },
        fld('Informativa per i lead', link),
        el('div', { class: 'lb-3' }, fld('Chi non risponde si cancella dopo (mesi)', ret), fld('Aziende per invio', mx), fld('Tetto su Apify al mese ($)', cap)),
        el('p', { class: 'lb-note' }, 'Chi risponde resta 36 mesi dall’ultimo contatto. Dei disiscritti resta solo un’impronta, mai l’indirizzo.'),
        liV() ? el('div', { class: 'lb-lirule' },
          el('label', { class: 'lb-check' }, liOn, el('span', null, 'Le ricerche possono usare LinkedIn: settore, dipendenti e sede dalle pagine aziendali. Mai persone, nessun account LinkedIn.')),
          fld('Chi legge le pagine (su Apify)', liSel, 'Meka controlla che il sito sulla pagina sia quello dell’azienda. Con Glasswing le aziende non trovate non si pagano.')) : null,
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
