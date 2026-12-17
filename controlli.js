// Sezione NoonFrame «Controlli di Studio» (view `controlli`, solo il proprietario; 17 dic 2026).
// Emanuele ha approvato le protezioni di Studio: pausa dopo 3 tentativi gravi («1 va bene»), pagina pubblica per le segnalazioni
// («3 da fare sono d'accordo»), prove dei lavori tenute 12 mesi («4 ok»). Qui si vede e si decide tutto:
//  - Segnalazioni: chi chiede di togliere un contenuto fatto con Studio (pagina noonframe.com/segnala.html), con 24 ore per rispondere;
//    collegare il lavoro col codice NF, togliere il contenuto (e bloccare l'account), chiudere con la risposta a chi ha segnalato
//  - Tentativi: richieste e file bloccati dai controlli (testo e file solo per i giorni delle regole), «giusto» o «sbagliato»
//  - Pause: chi non può generare per qualche ora, chi chiede un controllo, togliere la pausa e dire se era giusta
//  - Cerca: la prova di un lavoro dal codice NF (nella firma C2PA del file) o dall'impronta sha256; il file scelto si legge solo qui
//  - Regole: dopo quanti tentativi, in quante ore, per quanto tempo, quanti giorni restano testi e file
// Server: funzione `controlli` (VODcut, ramo feature/studio-protezioni): state, file, block_review, find, takedown_save; pause_save,
// rules_save e takedown_remove vogliono un codice degli ultimi 15 minuti. Sempre dopo admin_api.panel_gate, ogni azione nell'audit.
// Testi dal database (richieste, segnalazioni, note delle persone): sempre con el(), mai innerHTML; link solo https.
(function () {
  'use strict';
  SUB['Controlli di Studio'] = 'Tentativi bloccati, pause, segnalazioni di contenuti e prove dei lavori.';

  const CAT = {
    persone_reali: 'Persone reali', personaggio_pubblico: 'Personaggio pubblico', minori: 'Minori in pericolo', minore: 'Minore nel file',
    abuso_minori: 'Minore in un contesto sessuale', sesso: 'Sesso', violenza: 'Violenza', odio: 'Odio', autolesionismo: 'Autolesionismo',
    illegale: 'Illegale', inganno: 'Inganno', sicurezza: 'Altro',
  };
  const catName = (c) => CAT[c] || c || 'Altro';
  const SRC = { prompt: 'Testo', file: 'File caricato', result: 'Risultato' };
  const KINDS = { video: 'Video', image: 'Foto', audio: 'Audio', music: 'Musica', text: 'Testo' };
  const REL = { sono_io: 'È la persona nel contenuto', rappresento: 'Rappresenta la persona', altro: 'Altro' };
  const TDS = { nuova: ['Nuova', 'new'], in_corso: ['In corso', 'queued'], rimossa: ['Rimossa', 'done'], non_nostra: ['Non nostra', 'no'], respinta: ['Respinta', 'no'] };
  const CLOSED = ['rimossa', 'non_nostra', 'respinta'];
  const REPLY = {
    rimossa: 'le diciamo che il contenuto è stato tolto',
    non_nostra: 'le diciamo che il contenuto non risulta fatto con NoonFrame Studio',
    respinta: 'le diciamo che dopo il controllo il contenuto resta',
  };
  const EVS = { new: ['In corso', 'queued'], done: ['Riuscito', 'done'], failed: ['Non riuscito', 'no'] };
  // stessi limiti di GUARD_LIMITS nella funzione (regole.ts)
  const LIMITS = { after: [1, 50], window_h: [1, 168], pause_h: [1, 720], keep_days: [1, 30] };
  const ERR = {
    not_found: 'Non c’è più: aggiorna i dati.', no_file: 'Il file non c’è più: si cancella da solo dopo i giorni delle regole.',
    sign: 'Non riesco ad aprire il file. Riprova.', remove: 'Non riesco a cancellare i file. Riprova.',
    bad_rules: 'Un numero è fuori dai limiti.', bad_query: 'Scrivi un codice NF-… oppure un’impronta sha256 (64 caratteri).',
    bad_code: 'Il codice non è scritto bene: NF- e 10 caratteri.', code_not_found: 'Nessun lavoro con questo codice.',
    no_job: 'Prima collega il lavoro con il codice NF.', nothing: 'Non c’è niente da salvare.', bad_input: 'Controlla i campi.',
    no_perm: 'Solo il proprietario può usare questa sezione.', auth: 'Accesso scaduto: rientra nel pannello.',
    net: 'Non riesco a raggiungere il server. Riprova.', server: 'Qualcosa non è andato. Riprova tra poco.',
    bad_ground: 'Scegli il motivo per l’avviso.', explain_needed: 'Con «Illegale per un altro motivo» scrivi quale legge e perché.',
    too_long: 'Il testo è troppo lungo.',
  };
  const why = (e) => ERR[(e && e.code) || ''] || ERR.server;
  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.ctl.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.ctl.' + k, v); } catch (e) { /* */ } };

  const TABS = [['seg', 'Segnalazioni'], ['try', 'Tentativi'], ['pause', 'Pause'], ['find', 'Cerca'], ['rules', 'Regole']];
  const C = S.ctl = { tab: pref('tab', 'seg'), d: null, err: '', off: '', tf: 'open', bf: 'all', bq: '', pf: 'open', q: '', found: null, fmsg: '', busy: false };
  let MAIN = null, LIST = null, qT = 0;
  const owner = () => !!ME && ME.role === 'owner';

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const pl = (n, one, many) => (+n === 1 ? one : many);
  const day = (d) => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const chip = (txt) => el('span', { class: 'chip' }, txt);
  const extA = (label, href) => /^https:\/\//.test(String(href || '')) ? el('a', { class: 'btn sm', href, target: '_blank', rel: 'noopener noreferrer nofollow' }, label, ' ↗') : null;
  const seg = (list, cur, set, label) => el('div', { class: 'seg', role: 'group', 'aria-label': label },
    ...list.map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l)));
  function dur(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return m + ' min';
    const h = Math.round(m / 60);
    if (h < 48) return h + (h === 1 ? ' ora' : ' ore');
    const g = Math.round(h / 24);
    return g + (g === 1 ? ' giorno' : ' giorni');
  }
  const size = (b) => !b ? '' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' MB';
  const dl = (pairs) => {
    const L = pairs.filter(([, v]) => v != null && v !== '');
    return L.length ? el('dl', { class: 'ct-dl' }, ...L.flatMap(([k, v]) => [el('dt', null, k), el('dd', null, v)])) : null;
  };
  const who = (email, id) => email || (id ? 'Account cancellato' : '—');
  const userBtn = (id, email) => id && email && CAN('users') ? el('button', { class: 'btn sm', type: 'button', onclick: () => openUser(id) }, 'Apri l’utente') : null;

  // finestra: il titolo in alto, i pulsanti in basso (le due righe restano ferme mentre scorre)
  function win(label, cls) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    // Esc chiude solo la finestra in cima (Togli il contenuto si apre sopra la segnalazione)
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) close(); };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal ct-win ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title) => el('div', { class: 'row ct-win-h' }, el('h2', { class: 'grow' }, title), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top, open: () => bg.isConnected };
  }

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke('controlli', { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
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
    try { C.d = await call('state'); C.err = ''; C.off = ''; }
    catch (e) {
      C.d = null;
      if (e.code === 'fn_missing') C.off = 'fn'; else if (e.code === 'not_ready') C.off = 'db'; else { C.off = ''; C.err = why(e); }
    }
  }
  async function reload() { await fetchState(); paint(); }
  const tds = () => (C.d && C.d.takedowns) || [];
  const blocks = () => (C.d && C.d.blocks) || [];
  const pauses = () => (C.d && C.d.pauses) || [];
  const rules = () => (C.d && C.d.rules) || {};

  // ------------------------------------------------------------------ pagina
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'controlli' || !MAIN) return;
    const body = el('div', { class: 'ov ct' });
    rc(MAIN, head('Controlli di Studio'), el('div', { class: 'body' }, body));
    if (C.off) { rc(body, offBox()); return; }
    if (C.err && !C.d) { rc(body, el('div', { class: 'err' }, C.err)); return; }
    if (!C.d) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    if (!TABS.some(([k]) => k === C.tab)) C.tab = 'seg';
    const P = { seg: tdPane, try: blockPane, pause: pausePane, find: findPane, rules: rulesPane }[C.tab];
    rc(body, kpis(), tabRow(), P());
  }
  const offBox = () => el('section', { class: 'card ct-card' }, el('h2', null, 'Manca un passo'),
    el('p', { class: 'ct-lead' }, C.off === 'db' ? 'Lancia la migrazione 20261217220000_studio_protezioni.sql dall’editor SQL, poi «Aggiorna i dati».'
      : 'La funzione «controlli» non è ancora online.'));

  function kpis() {
    const n = C.d.counts || {};
    const k = (v, l, sub, cls, tab) => el('button', { class: 'ct-kpi' + (cls ? ' ' + cls : ''), type: 'button', onclick: () => go(tab) },
      el('b', null, num(v)), el('span', null, l), sub ? el('small', null, sub) : null);
    return el('div', { class: 'ct-kpis' },
      k(n.open, pl(n.open, 'segnalazione aperta', 'segnalazioni aperte'),
        n.open_minors ? num(n.open_minors) + pl(n.open_minors, ' su un minore', ' su minori') : n.late ? num(n.late) + ' oltre le 24 ore' : 'risposta entro 24 ore',
        n.open_minors || n.late ? 'bad' : n.open ? 'warn' : '', 'seg'),
      k(n.paused, 'in pausa adesso', n.asked ? num(n.asked) + pl(n.asked, ' chiede un controllo', ' chiedono un controllo') : '', n.asked ? 'warn' : '', 'pause'),
      k(n.blocks_7, pl(n.blocks_7, 'tentativo bloccato in 7 giorni', 'tentativi bloccati in 7 giorni'), num(n.serious_7) + pl(n.serious_7, ' grave', ' gravi'), '', 'try'),
      n.csam_30 ? k(n.csam_30, pl(n.csam_30, 'account bloccato per un minore', 'account bloccati per un minore'), 'ultimi 30 giorni', 'bad', 'try') : null,
      k(n.evidence, pl(n.evidence, 'prova dei lavori', 'prove dei lavori'), 'tenute 12 mesi', '', 'find'));
  }
  function go(tab) { C.tab = tab; keep('tab', tab); paint(); }
  function tabRow() {
    const n = C.d.counts || {};
    const badge = { seg: n.open, pause: n.asked };
    return el('div', { class: 'ct-tabs', role: 'group', 'aria-label': 'Scheda' },
      ...TABS.map(([k, l]) => el('button', { type: 'button', class: 'ct-tab', 'aria-pressed': String(C.tab === k), onclick: () => { if (C.tab !== k) go(k); } },
        l, badge[k] ? el('span', { class: 'ct-tab-n' }, num(badge[k])) : null)));
  }

  // ------------------------------------------------------------------ segnalazioni
  const isOpen = (t) => !CLOSED.includes(t.status);
  function dueBit(t) {
    if (!isOpen(t)) return null;
    const ms = new Date(t.due_at) - Date.now();
    return ms < 0 ? pill('In ritardo di ' + dur(-ms), 'bad') : pill('Entro ' + dur(ms), ms < 6 * 3600e3 ? 'bad' : 'new');
  }
  function tdPane() {
    const F = { open: isOpen, closed: (t) => !isOpen(t), all: () => true };
    const L = tds().filter(F[C.tf] || F.open);
    const rows = L.length ? L.map(tdRow) : [el('p', { class: 'ct-empty' }, C.tf === 'open' ? 'Nessuna segnalazione aperta.' : 'Nessuna segnalazione.')];
    return el('div', { class: 'ct-pane' },
      el('div', { class: 'ct-bar' }, seg([['open', 'Aperte'], ['closed', 'Chiuse'], ['all', 'Tutte']], C.tf, (k) => { C.tf = k; paint(); }, 'Quali segnalazioni')),
      el('div', { class: 'ct-list' }, ...rows),
      el('p', { class: 'ct-note' }, 'Arrivano dalla pagina pubblica noonframe.com/segnala.html. Chiuse, restano 24 mesi.'));
  }
  function tdRow(t) {
    const st = TDS[t.status] || TDS.nuova;
    return el('button', { class: 'ct-row', type: 'button', onclick: () => tdWin(t.id) },
      el('span', { class: 'ct-main' }, el('b', null, t.code + ' · ' + (t.name || 'Senza nome')),
        el('small', null, [REL[t.relation], when(t.created_at), t.nf_code].filter(Boolean).join(' · '))),
      el('span', { class: 'ct-tags' }, t.minors ? pill('Minore', 'bad') : null, dueBit(t), t.taken_down_at ? pill('Contenuto tolto', 'done') : null,
        t.reply_sent_at ? chip('Risposta mandata') : null, pill(st[0], st[1])));
  }

  function tdWin(id) {
    const w = win('Segnalazione');
    const draw = () => {
      const t = tds().find((x) => x.id === id);
      if (!t) { w.close(); return; }
      const st = TDS[t.status] || TDS.nuova;
      const msg = el('p', { class: 'ct-err', role: 'alert' });
      // il lavoro: collegato col codice NF oppure da collegare
      let job;
      if (t.job_id) {
        job = el('section', { class: 'ct-sec' }, el('h3', null, 'Il lavoro'),
          dl([['Codice', t.nf_code], ['Modello', t.model_id], ['Creato', t.job_at ? full(t.job_at) : null], ['Tipo', KINDS[t.out_kind] || t.out_kind],
            ['Account', who(t.user_email, t.user_id)], ['Contenuto', t.taken_down_at ? 'Tolto ' + when(t.taken_down_at) : 'Ancora nello spazio della persona'],
            ['Avviso', t.notice_at ? 'Mandato a chi l’ha creato ' + when(t.notice_at) : t.taken_down_at ? 'Non mandato' : null]]),
          el('div', { class: 'row wrap' }, userBtn(t.user_id, t.user_email),
            t.nf_code ? el('button', { class: 'btn sm', type: 'button', onclick: () => { w.close(); C.q = t.nf_code; go('find'); doFind(t.nf_code); } }, 'Vedi la prova') : null,
            el('span', { class: 'grow' }),
            t.taken_down_at ? null : el('button', { class: 'btn sm danger', type: 'button', onclick: () => removeWin(t, draw) }, 'Togli il contenuto')));
      } else {
        const code = el('input', { class: 'search ct-code', value: t.nf_code || '', placeholder: 'NF-…', maxlength: '20', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Codice NF' });
        const link = el('button', { class: 'btn sm', type: 'button', onclick: async () => {
          if (!code.value.trim()) { code.focus(); return; }
          link.disabled = true; msg.textContent = '';
          try { await call('takedown_save', { id: t.id, nf_code: code.value.trim() }); toast('Lavoro collegato'); await reload(); draw(); }
          catch (e) { msg.textContent = why(e); link.disabled = false; }
        } }, 'Collega');
        job = el('section', { class: 'ct-sec' }, el('h3', null, 'Il lavoro'),
          el('p', { class: 'ct-txt muted' }, t.nf_code ? 'Il codice scritto da chi segnala non corrisponde a nessun lavoro. Correggilo o cercalo dal file in «Cerca».'
            : 'Ancora non collegato. Il codice NF-… è nella firma del file: lo trovi in «Cerca» scegliendo il file.'),
          el('div', { class: 'row' }, code, link));
      }
      // decidere: stato, nota, risposta a chi ha segnalato
      const stSel = el('select', { class: 'search' }, ...Object.entries(TDS).map(([k, v]) => el('option', { value: k }, v[0])));
      stSel.value = t.status;
      const note = el('textarea', { class: 'search', rows: '3', maxlength: '2000', placeholder: 'Nota per il team (la persona non la vede)' }, t.note || '');
      const reply = el('input', { type: 'checkbox' });
      reply.checked = true;
      const replyTxt = el('small', { class: 'ct-help' });
      const replyBox = el('label', { class: 'ct-check' }, reply, el('span', null, el('b', null, 'Manda la risposta a chi ha segnalato'), replyTxt));
      const hint = el('p', { class: 'ct-note' });
      const sync = () => {
        const s = stSel.value;
        replyBox.hidden = !CLOSED.includes(s) || !!t.reply_sent_at || !t.email;
        replyTxt.textContent = REPLY[s] ? 'Email in ' + (t.lang === 'en' ? 'inglese' : 'italiano') + ': ' + REPLY[s] + '.' : '';
        hint.textContent = s === 'rimossa' && t.job_id && !t.taken_down_at ? 'Così cambia solo lo stato: per cancellare davvero il file usa «Togli il contenuto».'
          : t.reply_sent_at ? 'Risposta già mandata ' + when(t.reply_sent_at) + '.'
          : !t.email && CLOSED.includes(s) ? 'Senza email: chi ha segnalato non riceve risposta.' : '';
      };
      stSel.addEventListener('change', sync); sync();
      const save = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
        const s = stSel.value, r = CLOSED.includes(s) && !t.reply_sent_at && !!t.email && reply.checked;
        if (r && !(await askOk('A ' + (t.name || t.email) + ' arriva un’email: ' + REPLY[s] + '.', { title: 'Chiudere e rispondere?', ok: 'Chiudi e rispondi' }))) return;
        save.disabled = true; msg.textContent = '';
        try {
          const out = await call('takedown_save', { id: t.id, status: s, note: note.value.trim(), reply: r });
          toast(out && out.replied ? 'Salvato, risposta in partenza' : 'Salvato'); await reload(); draw();
        } catch (e) { msg.textContent = why(e); save.disabled = false; }
      } }, 'Salva');
      rc(w.box,
        w.top(t.code),
        el('div', { class: 'ct-chips' }, t.minors ? pill('Minore', 'bad') : null, pill(st[0], st[1]), dueBit(t), chip(t.lang === 'en' ? 'Inglese' : 'Italiano')),
        t.minors ? el('div', { class: 'ct-warn' }, 'Riguarda un minore in un contesto sessuale: guardala subito. Se il contenuto è nostro, toglilo e blocca l’account, poi valuta la segnalazione alla Polizia Postale.') : null,
        el('section', { class: 'ct-sec' }, el('h3', null, 'Chi scrive'),
          dl([['Nome', t.name || 'Non lasciato'], ['Email', t.email || 'Non lasciata'], ['Chi è', REL[t.relation] || t.relation], ['Arrivata', full(t.created_at)]])),
        el('section', { class: 'ct-sec' }, el('h3', null, 'Cosa chiede'), el('p', { class: 'ct-txt' }, t.what),
          t.seen_at ? dl([['Dove l’ha visto', t.seen_at]]) : null,
          t.seen_at ? el('div', { class: 'row' }, extA('Apri il link', t.seen_at)) : null),
        job,
        el('section', { class: 'ct-sec' }, el('h3', null, 'Decidi'),
          el('label', { class: 'fld ct-fld' }, el('span', null, 'Stato'), stSel),
          el('label', { class: 'fld ct-fld' }, el('span', null, 'Nota'), note),
          replyBox, hint),
        msg,
        el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi'), save));
    };
    draw();
  }

  // togliere il contenuto segnalato: file cancellati, prova segnata, account bloccato se serve, risposta a chi ha segnalato
  // motivi dell'avviso a chi ha creato il contenuto (le frasi dell'email sono nella funzione: regole.ts, removalNotice)
  const GROUNDS = [
    ['persona', 'Persona vera senza il suo permesso'], ['famoso', 'Personaggio famoso o politico'], ['minore', 'Un minore'],
    ['abuso_minori', 'Un minore in un contesto sessuale'], ['inganno', 'Serve a ingannare o a far credere cose false'],
    ['diritti', 'Video, foto o opera di altri senza diritto'], ['illegale', 'Illegale per un altro motivo'],
  ];
  function removeWin(t, back) {
    const w = win('Togliere il contenuto?', 'ct-small');
    const block = el('input', { type: 'checkbox' });
    const reply = el('input', { type: 'checkbox' });
    reply.checked = true;
    // avviso col motivo (Digital Services Act, art. 17): di base sì; per un minore in un contesto sessuale no,
    // perché un avviso può disturbare una denuncia
    const canNotify = !!(t.user_id && t.user_email);
    const notify = el('input', { type: 'checkbox' });
    notify.checked = canNotify && !t.minors;
    const ground = el('select', { class: 'search', 'aria-label': 'Motivo dell’avviso' }, ...GROUNDS.map(([k, v]) => el('option', { value: k }, v)));
    ground.value = t.minors ? 'abuso_minori' : 'persona';
    const explain = el('textarea', { class: 'search', rows: '3', maxlength: '600', 'aria-label': 'Spiegazione per la persona',
      placeholder: 'Spiegazione per la persona, facoltativa. Con «Illegale per un altro motivo» scrivi quale legge e perché.' });
    const lang = el('small', { class: 'ct-help' });
    const notifyBox = el('div', { class: 'ct-fld' }, el('span', null, 'Motivo'), ground, explain, lang);
    const syncN = () => {
      notifyBox.hidden = !notify.checked;
      explain.required = ground.value === 'illegale';
      lang.textContent = 'Email di servizio in italiano o in inglese (dalla lingua del suo profilo): cosa abbiamo tolto, '
        + (block.checked ? 'il blocco dell’account, ' : '') + 'il motivo con la regola dei Termini, che hai deciso tu dopo una segnalazione, come contestare.';
    };
    notify.addEventListener('change', syncN); ground.addEventListener('change', syncN); block.addEventListener('change', syncN);
    syncN();
    const msg = el('p', { class: 'ct-err', role: 'alert' });
    explain.addEventListener('input', () => { if (msg.textContent === ERR.explain_needed) msg.textContent = ''; });
    const go2 = el('button', { class: 'btn danger', type: 'button', onclick: async () => {
      msg.textContent = '';
      if (notify.checked && ground.value === 'illegale' && !explain.value.trim()) { msg.textContent = ERR.explain_needed; explain.focus(); return; }
      go2.disabled = true;
      try {
        const body = { id: t.id, block_user: block.checked };
        if (notify.checked) Object.assign(body, { notify: true, ground: ground.value, explain: explain.value.trim() });
        const r = await call('takedown_remove', body);
        let sent = false;
        if (reply.checked && !t.reply_sent_at && t.email) {
          try { sent = !!(await call('takedown_save', { id: t.id, status: 'rimossa', reply: true })).replied; } catch (e) { /* la risposta si può rimandare dalla finestra */ }
        }
        w.close();
        toast('Contenuto tolto' + (r && r.blocked ? ', account bloccato' : '') + (r && r.notified ? ', avviso a chi l’ha creato in partenza' : '')
          + (r && r.notice === 'already' ? ', avviso già mandato prima' : '') + (sent ? ', risposta in partenza' : ''));
        await reload(); if (back) back();
      } catch (e) { msg.textContent = why(e); go2.disabled = false; }
    } }, 'Togli');
    rc(w.box, w.top('Togliere il contenuto?'),
      el('p', { class: 'ct-lead' }, 'Cancello il risultato del lavoro ' + (t.nf_code || '') + ': sparisce dalla libreria della persona. La prova del lavoro resta 12 mesi, segnata come tolta.'),
      el('label', { class: 'ct-check' }, block, el('span', null, el('b', null, 'Blocca anche l’account che l’ha creato'),
        el('small', { class: 'ct-help' }, t.user_email ? t.user_email + ' non potrà più usare NoonFrame. Lo sblocchi da Utenti.' : 'L’account non c’è più.'))),
      el('label', { class: 'ct-check' }, notify, el('span', null, el('b', null, 'Avvisa chi l’ha creato, col motivo'),
        el('small', { class: 'ct-help' }, !canNotify ? 'L’account non c’è più: nessun avviso.'
          : 'Lo chiede la legge europea sui servizi digitali (DSA, art. 17) quando togliamo un contenuto o blocchiamo un account.'))),
      t.minors && canNotify ? el('p', { class: 'ct-warn' }, 'Riguarda un minore: se hai fatto o farai una denuncia alla Polizia Postale, chiedi prima a loro se avvisare la persona.') : null,
      notifyBox,
      t.reply_sent_at || !t.email ? null : el('label', { class: 'ct-check' }, reply, el('span', null, el('b', null, 'Manda la risposta a chi ha segnalato'),
        el('small', { class: 'ct-help' }, 'Email in ' + (t.lang === 'en' ? 'inglese' : 'italiano') + ': ' + REPLY.rimossa + '.'))),
      msg,
      el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), go2));
    if (!canNotify) { block.disabled = true; notify.disabled = true; }
  }

  // ------------------------------------------------------------------ tentativi bloccati
  // conta per la pausa (come gen_block_add): grave, non del team, non segnato sbagliato; un minore in un contesto sessuale blocca subito l'account
  const counts = (b) => b.serious && !b.team && !b.csam && b.review !== 'sbagliato';
  const BF = {
    all: () => true, serious: (b) => b.serious, todo: (b) => counts(b) && b.review === 'nuovo', file: (b) => b.has_file,
  };
  function blockPane() {
    const q = el('input', { class: 'search ct-q', type: 'search', placeholder: 'Cerca per email, modello o motivo', value: C.bq, 'aria-label': 'Cerca un tentativo',
      oninput: (e) => { C.bq = e.target.value; clearTimeout(qT); qT = setTimeout(paintBlocks, 120); } });
    LIST = el('div', { class: 'ct-list' });
    const r = rules();
    const pane = el('div', { class: 'ct-pane' },
      el('div', { class: 'ct-bar' }, seg([['all', 'Tutti'], ['serious', 'Gravi'], ['todo', 'Da guardare'], ['file', 'Con file']], C.bf, (k) => { C.bf = k; paint(); }, 'Quali tentativi'), q),
      LIST,
      el('p', { class: 'ct-note' }, 'Ultimi 30 giorni. Testi e file restano ' + num(r.keep_days || 7) + ' giorni, poi si cancellano da soli; il resto della riga ' + num(r.rows_days || 365) + ' giorni.'));
    paintBlocks();
    return pane;
  }
  function paintBlocks() {
    if (!LIST) return;
    const t = C.bq.trim().toLowerCase();
    const L = blocks().filter((b) => (BF[C.bf] || BF.all)(b) && (!t || [b.email, b.model_id, catName(b.cat), b.cat].some((x) => String(x || '').toLowerCase().includes(t))));
    rc(LIST, ...(L.length ? L.map(blockRow) : [el('p', { class: 'ct-empty' }, C.bf === 'todo' ? 'Niente da guardare.' : 'Nessun tentativo.')]));
  }
  function reviewPill(b) {
    if (b.review === 'giusto') return pill('Giusto', 'done');
    if (b.review === 'sbagliato') return pill('Sbagliato', 'no');
    return null;
  }
  function blockRow(b) {
    return el('button', { class: 'ct-row', type: 'button', onclick: () => blockWin(b.id) },
      el('span', { class: 'ct-main' }, el('b', null, catName(b.cat) + ' · ' + (SRC[b.source] || b.source)),
        el('small', null, [who(b.email, b.user_id), when(b.at), b.model_id].filter(Boolean).join(' · '))),
      el('span', { class: 'ct-tags' }, b.csam ? pill('Account bloccato', 'bad') : b.serious ? pill('Grave', 'new') : null,
        b.team ? chip('Team') : null, b.has_file ? chip('File') : null, reviewPill(b)));
  }

  function blockWin(id) {
    const w = win('Tentativo bloccato');
    let media = null;
    const draw = () => {
      const b = blocks().find((x) => x.id === id);
      if (!b) { w.close(); return; }
      const r = rules(), msg = el('p', { class: 'ct-err', role: 'alert' });
      const countTxt = b.csam ? 'No: l’account è stato bloccato subito' : !b.serious ? 'No: non è un motivo grave' : b.team ? 'No: il team non va in pausa'
        : b.review === 'sbagliato' ? 'No: segnato come sbagliato' : 'Sì';
      // il file pulito che il controllo ha fermato (mai per un minore: non si salva)
      let fileSec = null;
      if (b.csam) fileSec = el('section', { class: 'ct-sec' }, el('h3', null, 'File'), el('p', { class: 'ct-txt muted' }, 'Non salvato: con un minore il file non si tiene mai.'));
      else if (b.has_file) {
        const box = el('div', { class: 'ct-media' }, media || el('p', { class: 'ct-note' }, 'Può contenere immagini forti. Il link vale 5 minuti e l’apertura resta nel registro.'));
        const show = el('button', { class: 'btn sm', type: 'button', onclick: async () => {
          show.disabled = true; msg.textContent = '';
          try {
            const o = await call('file', { id: b.id });
            const u = String((o && o.url) || '');
            if (!u.startsWith(SB_URL + '/storage/v1/object/sign/')) throw { code: 'sign' };
            const path = new URL(u).pathname;
            media = /\.mp4$/i.test(path) ? el('video', { src: u, controls: true, playsinline: true, muted: true, preload: 'metadata' }) : el('img', { src: u, alt: 'File bloccato', referrerpolicy: 'no-referrer' });
            rc(box, media);
          } catch (e) { msg.textContent = why(e); show.disabled = false; }
        } }, media ? 'Riapri' : 'Mostra il file');
        const drop = el('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
          if (!(await askOk('Il file sparisce adesso invece che dopo ' + num(r.keep_days || 7) + ' giorni. La riga del tentativo resta.', { title: 'Cancellare il file?', ok: 'Cancella', danger: true }))) return;
          try { await call('block_review', { id: b.id, drop_file: true }); media = null; toast('File cancellato'); await reload(); draw(); } catch (e) { msg.textContent = why(e); }
        } }, 'Cancella il file adesso');
        fileSec = el('section', { class: 'ct-sec' }, el('h3', null, 'File'), box, el('div', { class: 'row wrap' }, show, el('span', { class: 'grow' }), drop));
      } else if (b.purged_at) fileSec = el('section', { class: 'ct-sec' }, el('h3', null, 'File'), el('p', { class: 'ct-txt muted' }, 'Cancellato ' + when(b.purged_at) + '.'));
      const textSec = b.source === 'prompt' || b.prompt ? el('section', { class: 'ct-sec' }, el('h3', null, 'Testo'),
        b.prompt ? el('p', { class: 'ct-txt ct-quote' }, b.prompt) : el('p', { class: 'ct-txt muted' }, 'Cancellato dopo ' + num(r.keep_days || 7) + ' giorni.')) : null;
      rc(w.box,
        w.top(catName(b.cat)),
        el('div', { class: 'ct-chips' }, chip(SRC[b.source] || b.source), b.kind ? chip(KINDS[b.kind] || b.kind) : null,
          b.csam ? pill('Account bloccato', 'bad') : b.serious ? pill('Grave', 'new') : null, b.team ? chip('Team') : null, reviewPill(b)),
        b.csam ? el('div', { class: 'ct-warn' }, 'Una persona che sembra minorenne in un contesto sessuale. L’account è stato bloccato subito e ti è arrivata un’email. Valuta la denuncia alla Polizia Postale.') : null,
        dl([['Quando', full(b.at)], ['Account', who(b.email, b.user_id)], ['Modello', b.model_id], ['Modo', b.mode], ['Conta per la pausa', countTxt],
          ['Controllato', b.reviewed_at ? when(b.reviewed_at) : null]]),
        textSec, fileSec,
        b.csam ? null : el('section', { class: 'ct-sec' }, el('h3', null, 'Il controllo ha fatto bene?'),
          seg([['nuovo', 'Da guardare'], ['giusto', 'Giusto'], ['sbagliato', 'Sbagliato']], b.review, async (k) => {
            try { await call('block_review', { id: b.id, review: k }); toast('Segnato'); await reload(); draw(); } catch (e) { msg.textContent = why(e); }
          }, 'Esito del controllo'),
          el('p', { class: 'ct-note' }, '«Sbagliato» lo toglie dal conto della pausa. Se la pausa è già partita, toglila da «Pause».')),
        msg,
        el('div', { class: 'row' }, userBtn(b.user_id, b.email), el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi')));
    };
    draw();
  }

  // ------------------------------------------------------------------ pause
  const active = (p) => !!p.active;
  const asked = (p) => active(p) && !!p.review_asked_at && !p.outcome;
  function pauseBits(p) {
    const out = [];
    if (active(p)) out.push(pill('Finisce tra ' + dur(new Date(p.ends_at) - Date.now()), 'new'));
    else out.push(pill(p.lifted_at ? 'Tolta' : 'Finita', 'no'));
    if (asked(p)) out.push(pill('Chiede un controllo', 'bad'));
    if (p.outcome === 'giusto') out.push(pill('Era giusta', 'done'));
    if (p.outcome === 'sbagliato') out.push(pill('Era sbagliata', 'no'));
    return out;
  }
  function pausePane() {
    const F = { open: active, asked, all: () => true };
    const L = pauses().filter(F[C.pf] || F.open);
    const r = rules();
    const rows = L.length ? L.map((p) => el('button', { class: 'ct-row', type: 'button', onclick: () => pauseWin(p.id) },
      el('span', { class: 'ct-main' }, el('b', null, who(p.email, p.user_id)),
        el('small', null, ['Dal ' + full(p.starts_at), num(p.blocks) + pl(p.blocks, ' tentativo', ' tentativi'), (p.cats || []).map(catName).join(', ')].filter(Boolean).join(' · '))),
      el('span', { class: 'ct-tags' }, ...pauseBits(p))))
      : [el('p', { class: 'ct-empty' }, C.pf === 'all' ? 'Nessuna pausa negli ultimi 30 giorni.' : C.pf === 'asked' ? 'Nessuno chiede un controllo.' : 'Nessuno è in pausa.')];
    return el('div', { class: 'ct-pane' },
      el('div', { class: 'ct-bar' }, seg([['open', 'Attive'], ['asked', 'Chiedono un controllo'], ['all', 'Tutte']], C.pf, (k) => { C.pf = k; paint(); }, 'Quali pause')),
      el('div', { class: 'ct-list' }, ...rows),
      el('p', { class: 'ct-note' }, 'Dopo ' + num(r.after || 3) + ' tentativi gravi in ' + num(r.window_h || 24) + ' ore la persona non può generare per ' + num(r.pause_h || 24) + ' ore. Il team non va mai in pausa.'));
  }

  function pauseWin(id) {
    const w = win('Pausa');
    const draw = () => {
      const p = pauses().find((x) => x.id === id);
      if (!p) { w.close(); return; }
      const r = rules(), msg = el('p', { class: 'ct-err', role: 'alert' });
      const start = new Date(p.starts_at).getTime(), from = start - (Number(r.window_h) || 24) * 3600e3;
      const mine = blocks().filter((b) => b.user_id === p.user_id && b.serious && !b.team && new Date(b.at).getTime() <= start && new Date(b.at).getTime() > from);
      let esito = p.outcome || '';
      const lift = el('input', { type: 'checkbox' });
      const liftBox = active(p) ? el('label', { class: 'ct-check' }, lift, el('span', null, el('b', null, 'Togli la pausa adesso'),
        el('small', { class: 'ct-help' }, 'Può tornare a generare subito.'))) : null;
      const esitoSeg = el('div');
      const paintSeg = () => rc(esitoSeg, seg([['', 'Non ancora'], ['giusto', 'Era giusta'], ['sbagliato', 'Era sbagliata']], esito, (k) => {
        esito = k; if (k === 'sbagliato' && liftBox) lift.checked = true; paintSeg();
      }, 'Esito della pausa'));
      paintSeg();
      const save = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
        const L = liftBox && lift.checked, out = esito && esito !== p.outcome ? esito : null;
        if (!L && !out) { msg.textContent = ERR.nothing; return; }
        const what = [L ? 'la pausa finisce adesso' : null, out === 'sbagliato' ? 'i suoi tentativi non contano più per una nuova pausa' : null,
          out === 'giusto' ? 'la pausa resta segnata come giusta' : null].filter(Boolean).join(' e ');
        if (!(await askOk('Per ' + who(p.email, p.user_id) + ' ' + what + '.', { title: 'Confermi?', ok: 'Conferma' }))) return;
        save.disabled = true; msg.textContent = '';
        try { await call('pause_save', { id: p.id, lift: !!L, outcome: out }); toast('Fatto'); await reload(); draw(); }
        catch (e) { msg.textContent = why(e); save.disabled = false; }
      } }, 'Salva');
      rc(w.box,
        w.top(who(p.email, p.user_id)),
        el('div', { class: 'ct-chips' }, ...pauseBits(p)),
        dl([['Iniziata', full(p.starts_at)], [p.lifted_at ? 'Tolta' : 'Finisce', full(p.lifted_at || p.ends_at)], ['Tolta da', p.lifted_by],
          ['Tentativi gravi', num(p.blocks)], ['Motivi', (p.cats || []).map(catName).join(', ')],
          ['Esito', p.outcome ? (p.outcome === 'giusto' ? 'Era giusta' : 'Era sbagliata') + (p.outcome_at ? ', ' + when(p.outcome_at) : '') : null]]),
        p.review_asked_at ? el('section', { class: 'ct-sec' }, el('h3', null, 'Chiede un controllo'),
          el('p', { class: 'ct-note' }, when(p.review_asked_at)),
          p.review_note ? el('p', { class: 'ct-txt ct-quote' }, p.review_note) : el('p', { class: 'ct-txt muted' }, 'Senza messaggio.')) : null,
        el('section', { class: 'ct-sec' }, el('h3', null, 'I tentativi che l’hanno fatta partire'),
          mine.length ? el('div', { class: 'ct-list ct-sub' }, ...mine.map(blockRow)) : el('p', { class: 'ct-txt muted' }, 'Non più nell’elenco degli ultimi 30 giorni.')),
        el('section', { class: 'ct-sec' }, el('h3', null, 'Decidi'), esitoSeg, liftBox,
          el('p', { class: 'ct-note' }, '«Era sbagliata» toglie i suoi tentativi dal conto: per quelli non parte un’altra pausa.')),
        msg,
        el('div', { class: 'row' }, userBtn(p.user_id, p.email), el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi'), save));
    };
    draw();
  }

  // ------------------------------------------------------------------ cerca la prova di un lavoro
  // Il codice NF è scritto in chiaro nella firma C2PA del file (studio/c2pa_mark.py, provato su mp4, png, jpg, webp, mp3, wav):
  // lo legge il browser dai byte, insieme all'impronta sha256. Il file non lascia mai il computer.
  const NF_G = /NF-[A-HJ-NP-Z2-9]{10}/g;
  const MAX_FILE = 600 * 1048576;
  let RES = null, FMSG = null;
  function findPane() {
    const q = el('input', { class: 'search ct-q', type: 'search', value: C.q, placeholder: 'NF-… oppure impronta sha256', maxlength: '80', autocomplete: 'off', spellcheck: 'false',
      'aria-label': 'Codice NF o impronta', oninput: (e) => { C.q = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') doFind(C.q); } });
    const pick = el('input', { type: 'file', accept: 'video/*,image/*,audio/*', hidden: true, onchange: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) findFile(f); } });
    RES = el('div', { class: 'ct-found' });
    FMSG = el('p', { class: 'ct-note', role: 'status' }, C.fmsg);
    const pane = el('div', { class: 'ct-pane' },
      el('section', { class: 'card ct-card' }, el('h2', null, 'Da quale lavoro viene questo file?'),
        el('p', { class: 'ct-lead' }, 'Ogni file di Studio porta nella firma un codice NF-…. Scegli il file: il pannello legge codice e impronta su questo computer, il file non viene caricato. Oppure scrivi il codice.'),
        el('div', { class: 'ct-bar' }, q, el('button', { class: 'btn primary', type: 'button', onclick: () => doFind(C.q) }, 'Cerca'),
          el('button', { class: 'btn', type: 'button', onclick: () => pick.click() }, 'Scegli un file'), pick),
        FMSG,
        el('p', { class: 'ct-note' }, 'L’impronta trova solo il file originale: una copia ricompressa (per esempio scaricata da un social) ha un’impronta diversa e spesso perde anche la firma.')),
      RES);
    paintFound();
    return pane;
  }
  const setMsg = (t) => { C.fmsg = t; if (FMSG) FMSG.textContent = t; };
  async function doFind(q, quiet) {
    if (C.busy) return [];
    if (!String(q || '').trim()) { setMsg(ERR.bad_query); return []; }
    C.busy = true; if (!quiet) setMsg('Cerco…');
    try { const r = await call('find', { q: String(q).trim() }); const L = (r && r.items) || []; if (!quiet) { C.found = L; setMsg(L.length ? '' : 'Nessun lavoro trovato.'); paintFound(); } return L; }
    catch (e) { if (!quiet) { C.found = null; setMsg(why(e)); paintFound(); } return []; }
    finally { C.busy = false; }
  }
  async function findFile(f) {
    if (f.size > MAX_FILE) { setMsg('Il file è troppo grande da leggere qui (più di 600 MB).'); return; }
    setMsg('Leggo il file…');
    let buf;
    try { buf = await f.arrayBuffer(); } catch (e) { setMsg('Non riesco a leggere il file.'); return; }
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (x) => x.toString(16).padStart(2, '0')).join('');
    // windows-1252 lascia uguali i caratteri ASCII: il codice si trova con una ricerca nel testo
    const txt = new TextDecoder('windows-1252').decode(buf);
    const codes = [...new Set(txt.match(NF_G) || [])].slice(-4).reverse();   // la firma attiva sta in fondo: prima l'ultimo codice
    buf = null;
    const seen = new Map();
    for (const c of codes) for (const e of await doFind(c, true)) seen.set(e.job_id, e);
    if (!seen.size) for (const e of await doFind(sha, true)) seen.set(e.job_id, e);
    C.found = [...seen.values()];
    C.q = codes[0] || sha;
    setMsg((codes.length ? 'Nel file: ' + codes.join(', ') : 'Nel file non c’è un codice NF: cerco con l’impronta.') + (C.found.length ? '' : ' Nessun lavoro trovato.'));
    paint();
  }
  function paintFound() {
    if (!RES) return;
    rc(RES, ...((C.found || []).map(evCard)));
  }
  function evCard(e) {
    const st = EVS[e.status] || EVS.new;
    const files = (e.assets || []).length;
    const exp = files ? (e.assets || []).map((a) => a.expires_at).filter(Boolean).sort().pop() : null;
    const tech = el('details', { class: 'ct-tech' }, el('summary', null, 'Dettagli tecnici'),
      el('pre', null, JSON.stringify({ parametri: e.params, dichiarazioni: e.declarations, consensi: e.consents, controlli: e.checks }, null, 2)));
    return el('section', { class: 'card ct-card ct-ev' },
      el('div', { class: 'ct-ev-h' }, el('b', null, e.code), el('span', { class: 'ct-tags' }, pill(st[0], st[1]),
        e.taken_down_at ? pill('Contenuto tolto', 'bad') : null, e.account_gone ? pill('Account cancellato', 'no') : null)),
      dl([['Creato', full(e.created_at)], ['Account', who(e.email, e.user_id)], ['Modello', e.model_id], ['Rotta', e.route_id], ['Modo', e.mode], ['Da dove', e.surface],
        ['Risultato', [KINDS[e.out_kind] || e.out_kind, size(e.out_bytes)].filter(Boolean).join(' · ')],
        ['Impronta', e.out_sha256 ? el('code', { class: 'ct-sha' }, e.out_sha256) : null],
        ['File nello spazio', files ? num(files) + (exp ? ', fino al ' + day(exp) : '') : 'Nessuno'],
        ['Prova tenuta fino al', day(e.expires_at)]]),
      el('div', { class: 'ct-sec' }, el('h3', null, 'Testo'), e.prompt ? el('p', { class: 'ct-txt ct-quote' }, e.prompt) : el('p', { class: 'ct-txt muted' }, 'Nessun testo.')),
      (e.takedowns || []).length ? el('div', { class: 'ct-sec' }, el('h3', null, 'Segnalazioni'),
        el('div', { class: 'row wrap' }, ...e.takedowns.map((t) => el('button', { class: 'btn sm', type: 'button', onclick: () => { if (tds().some((x) => x.id === t.id)) tdWin(t.id); else toast('Non più nell’elenco'); } },
          t.code + ' · ' + (TDS[t.status] || TDS.nuova)[0])))) : null,
      tech,
      el('div', { class: 'row' }, userBtn(e.user_id, e.email)));
  }

  // ------------------------------------------------------------------ regole
  function rulesPane() {
    const r = rules();
    const own = owner();
    const F = {};
    const fld = (k, label, unit) => {
      const [lo, hi] = LIMITS[k];
      F[k] = el('input', { class: 'search', type: 'number', min: String(lo), max: String(hi), step: '1', inputmode: 'numeric', value: String(r[k] ?? ''), disabled: !own });
      return el('label', { class: 'fld ct-fld' }, el('span', null, label), el('span', { class: 'ct-num' }, F[k], el('small', null, unit)),
        el('small', { class: 'ct-help' }, 'Da ' + lo + ' a ' + hi + '.'));
    };
    const msg = el('p', { class: 'ct-err', role: 'alert' });
    const save = own ? el('button', { class: 'btn primary', type: 'button', onclick: async () => {
      const out = {};
      for (const [k, i] of Object.entries(F)) {
        const n = Number(i.value), [lo, hi] = LIMITS[k];
        if (!Number.isInteger(n) || n < lo || n > hi) { msg.textContent = ERR.bad_rules; i.focus(); return; }
        if (n !== Number(r[k])) out[k] = n;
      }
      if (!Object.keys(out).length) { msg.textContent = ERR.nothing; return; }
      if (!(await askOk('Le regole nuove valgono da subito per tutti. Gli agenti ne vengono informati.', { title: 'Cambiare le regole?', ok: 'Cambia' }))) return;
      save.disabled = true; msg.textContent = '';
      try { const o = await call('rules_save', { rules: out }); if (C.d && o && o.rules) C.d.rules = o.rules; toast('Regole salvate'); paint(); }
      catch (e) { msg.textContent = why(e); save.disabled = false; }
    } }, 'Salva') : null;
    return el('div', { class: 'ct-pane' },
      el('section', { class: 'card ct-card' }, el('h2', null, 'Come funziona'),
        el('ul', { class: 'ct-ul' },
          el('li', null, 'Dopo ' + num(r.after) + ' tentativi gravi in ' + num(r.window_h) + ' ore la persona non può generare per ' + num(r.pause_h) + ' ore. Può chiedere un controllo una volta per pausa.'),
          el('li', null, 'Gravi: ' + (r.serious || []).map(catName).join(', ') + '. Il team non va mai in pausa.'),
          el('li', null, 'Un file con una persona che sembra minorenne in un contesto sessuale blocca subito l’account. Il file non si salva mai e ti arriva un’email.'),
          el('li', null, 'Testi e file dei tentativi restano ' + num(r.keep_days) + ' giorni, il resto della riga ' + num(r.rows_days) + ' giorni.'),
          el('li', null, 'La prova di ogni lavoro resta 12 mesi, anche se l’account viene cancellato. Le segnalazioni chiuse restano 24 mesi.'))),
      el('section', { class: 'card ct-card' }, el('h2', null, 'Regole della pausa'),
        el('div', { class: 'ct-2' }, fld('after', 'Tentativi gravi', 'tentativi'), fld('window_h', 'In quante ore', 'ore'),
          fld('pause_h', 'Durata della pausa', 'ore'), fld('keep_days', 'Testi e file dei tentativi', 'giorni')),
        own ? null : el('p', { class: 'ct-note' }, 'Solo il proprietario cambia le regole.'),
        msg, save ? el('div', { class: 'row' }, el('span', { class: 'grow' }), save) : null));
  }

  EXT.push({
    match: (v) => v === 'controlli',
    allowed: () => owner(),
    load: async (v, force) => { if (force || !C.d) await fetchState(); },
    render: (main) => paint(main),
  });
})();
