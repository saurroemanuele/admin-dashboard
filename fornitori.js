// Sezione Yunoly «Fornitori e costi» (view `fornitori`, perm `money`; cambiare solo il proprietario; 17 dic 2026).
// Emanuele: «avere tutto segnato su modelli ecc? così non perdiamo niente e possiamo sempre scegliere e switchare il modello più
// economico», «non deve essere dentro NoonFrame ma una tecnologia di Yunoly e da là potrò switchare tra i vari tool».
// In alto le app (Tutte, le nostre app, Yunoly = quello che serve a tutta l'azienda), sotto due schede:
//  - Fornitori: chi ci dà i servizi, chi li usa per app, DPA e data, dove stanno i dati, come si pagano, stato della chiave e saldo
//    (admin-keys, come la vecchia «API e fornitori»), spesa del mese dove la conosciamo con certezza
//  - Modelli: per le app che hanno modelli con più strade (oggi NoonFrame Studio), ogni modello con le sue rotte, costo, crediti per
//    dollaro, tetto del mese, quale rotta gen usa adesso; «Usa per prima» e «la più economica» per tutti o per un modello.
//    Una rotta può avere un prezzo suo (ByteDance per i Seedance): il prezzo segue la rotta che passa per prima, e la conferma dice quanto
//    diventa. Finché ByteDance è aperto solo al team (`clients` dal server) qui comanda quello che paga chi compra, col team accanto.
// Server: funzione `fornitori` (VODcut, ramo feature/yunoly-fornitori): state, provider_save, use_save, use_remove, route_first,
// route_pick (le ultime due vogliono un codice degli ultimi 15 minuti), sempre dopo admin_api.panel_gate. Le regole di gen non
// cambiano mai da qui: solo rotte con ok sui dati, «ready», dentro i 220 crediti per dollaro e nel tetto del mese.
// Testi dal database: sempre con el() (nodi di testo), link solo https.
(function () {
  'use strict';
  SUB['Fornitori e costi'] = 'Chi ci dà i servizi, quanto costano e quale strada usano i modelli.';

  const CAT = { ai: 'AI', calcolo: 'Calcolo', database: 'Database', email: 'Email', pagamenti: 'Pagamenti', proxy: 'Proxy', hosting: 'Hosting', login: 'Accesso', altro: 'Altro' };
  const STATUS = { attivo: ['Attivo', 'done'], in_prova: ['In prova', 'queued'], da_valutare: ['Da valutare', 'new'], spento: ['Spento', 'no'] };
  const DPA = { accettato: 'Accettato', firmato: 'Firmato', nei_termini: 'Nei termini', da_fare: 'Da fare', non_serve: 'Non serve', da_valutare: 'Da valutare' };
  const KEYS = [['', 'Nessuno'], ['fal', 'fal.ai'], ['elevenlabs', 'ElevenLabs'], ['anthropic', 'Anthropic'], ['resend', 'Resend'], ['supabase', 'Supabase']];
  const KIND = { video: 'Video', image: 'Foto', audio: 'Audio', music: 'Musica' };
  const supName = (p) => ({ byteplus: 'ByteDance' }[p] || p);   // il fornitore di una rotta, col nome semplice
  const PFILT = [['all', 'Tutti'], ['todo', 'Da sistemare'], ['on', 'Attivi'], ['off', 'Spenti']];
  const ERR = {
    name_required: 'Serve il nome.', bad_id: 'Il codice può avere solo lettere minuscole, numeri e trattini.', bad_link: 'I link devono iniziare con https://',
    bad_date: 'La data non è valida.', dpa_date_required: 'Con il DPA accettato o firmato serve la data.', exists: 'C’è già.', purpose_required: 'Scrivi a cosa serve.',
    route_not_usable: 'gen non userebbe questa rotta: è spenta, senza ok sui dati o non «ready».', missing: 'Non c’è più: aggiorna i dati.', missing_ref: 'App o fornitore che non esiste più.',
    too_long: 'Un testo è troppo lungo.', bad_input: 'Controlla i campi.', nothing: 'Non c’è niente da salvare.', no_perm: 'Solo il proprietario può cambiarlo.',
    auth: 'Accesso scaduto: rientra nel pannello.', net: 'Non riesco a raggiungere il server. Riprova.', server: 'Qualcosa non è andato. Riprova tra poco.',
  };
  const why = (e) => ERR[(e && e.code) || ''] || ERR.server;
  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.forn.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.forn.' + k, v); } catch (e) { /* */ } };

  const FZ = S.forn = { app: pref('app', '*'), tab: pref('tab', 'prov'), d: null, err: '', off: '', keys: null, pf: 'all', kind: '', q: '', on: true, sort: 'cost' };
  let MAIN = null, LIST = null, qT = 0;
  const owner = () => !!ME && ME.role === 'owner';

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const usd = (n) => n == null || isNaN(n) ? '—' : (+n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.1 ? 4 : n < 1 ? 3 : 2 }) + ' $';
  const day = (d) => { if (!d) return ''; const t = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(t) ? '' : t.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const hm = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const extA = (label, href, primary) => /^https:\/\//.test(String(href || '')) ? el('a', { class: 'btn sm' + (primary ? ' primary' : ''), href, target: '_blank', rel: 'noopener noreferrer' }, label, ' ↗') : null;
  const apps = () => (FZ.d && FZ.d.apps) || [];
  const appName = (id) => (!id ? COMPANY.name : (apps().find((a) => a.id === id) || {}).name || id);
  const ICON = { noonframe: '/apps/noonframe.png' };
  function mk(id) {
    if (!id) return el('span', { class: 'app-mk sm icon', 'aria-hidden': 'true' }, el('img', { src: '/icons/icon-192.png', alt: '', width: '20', height: '20' }));
    if (ICON[id]) return el('span', { class: 'app-mk sm icon', 'aria-hidden': 'true' }, el('img', { src: ICON[id], alt: '', width: '20', height: '20' }));
    const a = apps().find((x) => x.id === id) || { name: id };
    return el('span', { class: 'app-mk sm', style: '--ac:' + (a.color || 'var(--text3)'), 'aria-hidden': 'true' }, String(a.name || '?').charAt(0).toUpperCase());
  }
  const seg = (list, cur, set, label) => el('div', { class: 'seg', role: 'group', 'aria-label': label },
    ...list.map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l)));

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke('fornitori', { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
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
    try { FZ.d = await call('state'); FZ.err = ''; FZ.off = ''; }
    catch (e) {
      FZ.d = null;
      if (e.code === 'fn_missing') FZ.off = 'fn'; else if (e.code === 'not_ready') FZ.off = 'db'; else { FZ.off = ''; FZ.err = why(e); }
    }
  }
  // stato delle chiavi e saldi: la stessa funzione della vecchia «API e fornitori» (admin-keys); se non risponde, la sezione va lo stesso
  async function fetchKeys(force) {
    if (!force && S.keys) { FZ.keys = S.keys; return; }
    try { FZ.keys = S.keys = await loadKeys(); } catch (e) { FZ.keys = null; }
  }
  async function reload() { await Promise.all([fetchState(), fetchKeys(true)]); paint(); }

  // ------------------------------------------------------------------ pagina
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'fornitori' || !MAIN) return;
    const add = owner() && FZ.d && FZ.tab === 'prov' ? el('button', { class: 'btn primary', type: 'button', onclick: () => provEdit(null) }, '＋ Fornitore') : null;
    const body = el('div', { class: 'ov fz' });
    rc(MAIN, head('Fornitori e costi', add), el('div', { class: 'body' }, body));
    if (FZ.off) { rc(body, offBox()); return; }
    if (FZ.err && !FZ.d) { rc(body, el('div', { class: 'err' }, FZ.err)); return; }
    if (!FZ.d) { rc(body, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    if (!appKeys().includes(FZ.app)) FZ.app = '*';
    rc(body, el('div', { class: 'fz-top' }, appPills(), seg([['prov', 'Fornitori'], ['mod', 'Modelli']], FZ.tab, (k) => { FZ.tab = k; keep('tab', k); paint(); }, 'Scheda')),
      FZ.tab === 'mod' ? modelPane() : provPane());
  }
  const offBox = () => el('section', { class: 'card fz-card' }, el('h2', null, 'Manca un passo'),
    el('p', { class: 'fz-lead' }, FZ.off === 'db' ? 'Lancia la migrazione 20261217070000_yunoly_fornitori.sql dall’editor SQL, poi «Aggiorna i dati».'
      : 'La funzione «fornitori» non è ancora online.'));

  const appKeys = () => ['*', ...apps().map((a) => a.id), ''];
  function appPills() {
    const n = (k) => provs().filter(inApp(k)).length;
    return el('div', { class: 'fz-apps', role: 'group', 'aria-label': 'Di quale app' },
      ...[['*', 'Tutte'], ...apps().map((a) => [a.id, a.name]), ['', COMPANY.name]].map(([k, l]) =>
        el('button', { type: 'button', class: 'fz-app', 'aria-pressed': String(FZ.app === k), onclick: () => { if (FZ.app !== k) { FZ.app = k; keep('app', k); paint(); } } },
          k === '*' ? null : mk(k), el('span', null, l), el('span', { class: 'fz-app-n' }, num(n(k))))));
  }

  // ------------------------------------------------------------------ fornitori
  const provs = () => (FZ.d && FZ.d.providers) || [];
  const uses = () => (FZ.d && FZ.d.uses) || [];
  const usesOf = (id) => uses().filter((u) => u.provider_id === id);
  const inApp = (k) => (p) => k === '*' || usesOf(p.id).some((u) => (u.app_id || '') === k);
  const isOn = (p) => p.status === 'attivo' || p.status === 'in_prova';
  const keyOk = (p) => !p.keys_id || !FZ.keys || !FZ.keys.keys || p.keys_id === 'supabase' ? null : !!FZ.keys.keys[p.keys_id];
  const dpaTodo = (p) => p.dpa_status === 'da_fare' || p.dpa_status === 'da_valutare' || (p.dpa_status === 'nei_termini' && !p.dpa_date);
  const todo = (p) => isOn(p) && (dpaTodo(p) || keyOk(p) === false);
  const PF = { all: () => true, todo, on: isOn, off: (p) => !isOn(p) };
  function balance(p) {
    const K = FZ.keys;
    if (!K) return null;
    if (p.keys_id === 'fal' && K.fal && K.fal.balance != null && !isNaN(K.fal.balance)) return { txt: usd(K.fal.balance), low: K.fal.balance < 10, what: 'credito rimasto' };
    if (p.keys_id === 'elevenlabs' && K.elevenlabs && K.elevenlabs.limit) { const left = Math.max(0, K.elevenlabs.limit - K.elevenlabs.used); return { txt: num(left), low: left / K.elevenlabs.limit < 0.15, what: 'caratteri rimasti' }; }
    return null;
  }
  function dpaChip(p) {
    const d = p.dpa_date ? ' · ' + day(p.dpa_date) : '';
    if (p.dpa_status === 'accettato' || p.dpa_status === 'firmato') return pill('DPA' + d, 'done');
    if (p.dpa_status === 'nei_termini') return pill(p.dpa_date ? 'DPA' + d : 'DPA: segna la data', p.dpa_date ? 'done' : 'new');
    if (p.dpa_status === 'non_serve') return pill('DPA non serve', 'no');
    return pill('DPA ' + DPA[p.dpa_status].toLowerCase(), isOn(p) ? 'bad' : 'no');
  }

  function provPane() {
    const L = provs().filter(inApp(FZ.app));
    // fal sempre, gli altri quando hanno fatto almeno un lavoro
    const spend = Object.entries(Object.assign({ fal: { usd: 0, jobs: 0 } }, FZ.d.spend)).filter(([k, s]) => k === 'fal' || s.jobs > 0);
    const falP = provs().find((p) => p.keys_id === 'fal');
    const bal = falP ? balance(falP) : null;
    const kpi = (v, l, cls) => el('div', { class: 'fz-kpi' + (cls ? ' ' + cls : '') }, el('b', null, v), el('span', null, l));
    const nTodo = L.filter(todo).length;
    const strip = el('div', { class: 'fz-kpis' },
      kpi(num(L.filter(isOn).length), 'attivi'),
      kpi(num(nTodo), 'da sistemare', nTodo ? 'warn' : ''),
      ...(FZ.app === '*' || FZ.app === 'noonframe' ? spend.map(([k, s]) => kpi(usd(s.usd), 'Studio su ' + supName(k) + ' questo mese')) : []),
      bal && (FZ.app === '*' || FZ.app === 'noonframe') ? kpi(bal.txt, 'saldo fal', bal.low ? 'warn' : '') : null);
    const list = L.filter(PF[FZ.pf] || PF.all);
    const rows = list.length ? list.map(provRow) : [el('p', { class: 'fz-empty' }, FZ.pf === 'todo' ? 'Niente da sistemare.' : 'Nessun fornitore qui.')];
    return el('div', { class: 'fz-pane' }, strip,
      el('div', { class: 'fz-bar' }, seg(PFILT, FZ.pf, (k) => { FZ.pf = k; paint(); }, 'Quali fornitori')),
      el('div', { class: 'fz-list' }, ...rows),
      FZ.keys ? el('p', { class: 'fz-note' }, 'Chiavi controllate ' + when(FZ.keys.at) + '. Le chiavi stanno solo nei Secrets di Supabase: qui si vede se ci sono, mai il valore.') : null);
  }
  function provRow(p) {
    const st = STATUS[p.status] || STATUS.attivo;
    const ids = [...new Set(usesOf(p.id).filter((u) => u.status !== 'spento' || p.status === 'spento').map((u) => u.app_id || ''))];
    const k = keyOk(p), b = balance(p);
    return el('button', { class: 'fz-row', type: 'button', onclick: () => provWin(p.id) },
      el('span', { class: 'fz-ic c-' + p.category, 'aria-hidden': 'true' }, String(p.name).charAt(0).toUpperCase()),
      el('span', { class: 'fz-main' }, el('b', null, p.name), el('small', null, p.what || CAT[p.category])),
      el('span', { class: 'fz-who' }, ...ids.map((id) => el('span', { class: 'fz-who-i', title: appName(id) }, mk(id)))),
      el('span', { class: 'fz-tags' }, k === false && isOn(p) ? pill('Chiave mancante', 'bad') : null, b && b.low && isOn(p) ? pill('Saldo basso', 'bad') : null, dpaChip(p), pill(st[0], st[1])));
  }

  // finestra: il titolo in alto, i pulsanti in basso (le due righe restano ferme mentre scorre)
  function win(label, cls) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal fz-win ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title) => el('div', { class: 'row fz-win-h' }, el('h2', { class: 'grow' }, title), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top };
  }
  const dl = (pairs) => {
    const L = pairs.filter(([, v]) => v != null && v !== '');
    return L.length ? el('dl', { class: 'fz-dl' }, ...L.flatMap(([k, v]) => [el('dt', null, k), el('dd', null, v)])) : el('p', { class: 'fz-empty' }, 'Ancora niente di segnato.');
  };

  function provWin(id) {
    const w = win('Fornitore');
    const draw = () => {
      const p = provs().find((x) => x.id === id);
      if (!p) { w.close(); return; }
      const st = STATUS[p.status] || STATUS.attivo, b = balance(p), k = keyOk(p);
      const spend = (FZ.d.spend || {})[p.keys_id || p.id] || null;
      const U = usesOf(p.id);
      const useRow = (u) => el('div', { class: 'fz-use' }, mk(u.app_id || ''),
        el('div', { class: 'grow' }, el('b', null, u.purpose), el('small', null, [appName(u.app_id), u.data].filter(Boolean).join(' · ')),
          u.note ? el('small', { class: 'fz-use-n' }, u.note) : null),
        u.month_cap_usd != null ? el('span', { class: 'fz-cap' }, 'tetto ' + usd(u.month_cap_usd) + ' al mese') : null,
        pill((STATUS[u.status] || STATUS.attivo)[0], (STATUS[u.status] || STATUS.attivo)[1]),
        owner() ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => useEdit(p, u, draw) }, 'Cambia') : null);
      rc(w.box,
        w.top(p.name),
        el('div', { class: 'fz-chips' }, pill(st[0], st[1]), dpaChip(p), el('span', { class: 'chip' }, CAT[p.category] || p.category), k === false ? pill('Chiave mancante', 'bad') : k ? pill('Chiave impostata', 'done') : null),
        p.what ? el('p', { class: 'fz-lead' }, p.what) : null,
        el('section', { class: 'fz-sec' }, el('h3', null, 'Chi lo usa'),
          U.length ? el('div', { class: 'fz-uses' }, ...U.map(useRow)) : el('p', { class: 'fz-empty' }, 'Ancora nessuno.'),
          owner() ? el('button', { class: 'btn sm', type: 'button', onclick: () => useEdit(p, null, draw) }, '＋ Aggiungi un uso') : null),
        k === false && isOn(p) ? el('div', { class: 'fz-warn' }, el('span', { class: 'grow' }, 'Manca la chiave nei Secrets di Supabase: senza, le funzioni che usano ' + p.name + ' non vanno.'),
          extA('Apri la pagina delle chiavi', PROJ_URL + '/functions/secrets', true)) : null,
        el('section', { class: 'fz-sec' }, el('h3', null, 'Costi'),
          dl([['Come si paga', p.pricing], ['Prezzo', p.price_usd != null ? usd(p.price_usd) + (p.price_unit ? ' per ' + p.price_unit : '') : null],
            ['Questo mese', spend ? usd(spend.usd) + ' · ' + num(spend.jobs) + (spend.jobs === 1 ? ' generazione' : ' generazioni') + ' di Studio' : null],
            ['Saldo', b ? b.txt + ' ' + b.what : null]])),
        el('section', { class: 'fz-sec' }, el('h3', null, 'Contratto e dati'),
          dl([['Società', p.company], ['Paese', p.country], ['Dove stanno i dati', p.data_where], ['Regione UE', p.eu_region], ['Trasferimenti', p.transfer],
            ['DPA', DPA[p.dpa_status] + (p.dpa_date ? ' il ' + day(p.dpa_date) : '')]]),
          p.dpa_url ? el('div', { class: 'row wrap' }, extA('Leggi il DPA', p.dpa_url)) : null),
        p.note ? el('section', { class: 'fz-sec' }, el('h3', null, 'Note'), el('p', { class: 'fz-txt' }, p.note)) : null,
        el('p', { class: 'fz-note' }, p.updated_by ? 'Cambiato ' + when(p.updated_at) : 'Dal registro dei fornitori (privacy).'),
        el('div', { class: 'row wrap' }, extA('Sito', p.site), extA('Console', p.console, true), el('span', { class: 'grow' }),
          owner() ? el('button', { class: 'btn', type: 'button', onclick: () => { w.close(); provEdit(p); } }, 'Modifica') : null));
    };
    draw();
  }

  // ------------------------------------------------------------------ modifica (solo il proprietario)
  const inp = (attrs) => el('input', Object.assign({ class: 'search' }, attrs));
  const fld = (label, input, hint) => el('label', { class: 'fld fz-fld' }, el('span', null, label), input, hint ? el('small', { class: 'fz-help' }, hint) : null);
  function sel(list, cur) {
    const s = el('select', { class: 'search' }, ...list.map(([k, l]) => el('option', { value: k }, l)));
    s.value = cur == null ? '' : cur;
    return s;
  }
  const slug = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

  function provEdit(p) {
    const isNew = !p;
    p = p || { status: 'da_valutare', dpa_status: 'da_valutare', category: 'altro' };
    const w = win(isNew ? 'Nuovo fornitore' : 'Modifica fornitore', 'fz-edit');
    const F = {
      name: inp({ value: p.name || '', maxlength: '80', autocomplete: 'off' }),
      what: inp({ value: p.what || '', maxlength: '300', autocomplete: 'off' }),
      category: sel(Object.entries(CAT), p.category),
      status: sel(Object.entries(STATUS).map(([k, v]) => [k, v[0]]), p.status),
      company: inp({ value: p.company || '', maxlength: '160' }), country: inp({ value: p.country || '', maxlength: '120' }),
      data_where: inp({ value: p.data_where || '', maxlength: '300' }), eu_region: inp({ value: p.eu_region || '', maxlength: '200' }),
      transfer: inp({ value: p.transfer || '', maxlength: '200' }),
      dpa_status: sel(Object.entries(DPA), p.dpa_status), dpa_date: inp({ type: 'date', value: p.dpa_date || '' }),
      dpa_url: inp({ type: 'url', value: p.dpa_url || '', maxlength: '300', placeholder: 'https://' }),
      pricing: inp({ value: p.pricing || '', maxlength: '200' }), price_unit: inp({ value: p.price_unit || '', maxlength: '40', placeholder: 'GB, 1.000 caratteri…' }),
      price_usd: inp({ type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p.price_usd != null ? String(p.price_usd) : '' }),
      keys_id: sel(KEYS, p.keys_id || ''),
      site: inp({ type: 'url', value: p.site || '', maxlength: '300', placeholder: 'https://' }), console: inp({ type: 'url', value: p.console || '', maxlength: '300', placeholder: 'https://' }),
      note: el('textarea', { class: 'search', rows: '3', maxlength: '1000' }, p.note || ''),
    };
    const id = isNew ? inp({ maxlength: '40', autocomplete: 'off', spellcheck: 'false', placeholder: 'decodo' }) : null;
    let idTouched = false;
    if (id) { id.addEventListener('input', () => { idTouched = true; }); F.name.addEventListener('input', () => { if (!idTouched) id.value = slug(F.name.value); }); }
    const msg = el('p', { class: 'fz-err', role: 'alert' });
    const save = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
      const out = {};
      for (const [k, i] of Object.entries(F)) out[k] = i.value.trim();
      out.price_usd = out.price_usd === '' ? null : Number(out.price_usd);
      if (!out.name) { msg.textContent = ERR.name_required; F.name.focus(); return; }
      if ((out.dpa_status === 'accettato' || out.dpa_status === 'firmato') && !out.dpa_date) { msg.textContent = ERR.dpa_date_required; F.dpa_date.focus(); return; }
      const pid = isNew ? id.value.trim() : p.id;
      if (isNew && !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(pid)) { msg.textContent = ERR.bad_id; id.focus(); return; }
      save.disabled = true; msg.textContent = '';
      try { await call('provider_save', { provider: Object.assign({ id: pid }, out), create: isNew }); w.close(); toast(isNew ? 'Fornitore aggiunto' : 'Salvato'); await reload(); }
      catch (e) { msg.textContent = why(e); save.disabled = false; }
    } }, isNew ? 'Aggiungi' : 'Salva');
    rc(w.box, w.top(isNew ? 'Nuovo fornitore' : p.name),
      el('div', { class: 'fz-form' },
        fld('Nome', F.name), id ? fld('Codice', id, 'Lettere minuscole, numeri e trattini. Non si cambia più.') : null,
        fld('Cosa fa per noi', F.what),
        el('div', { class: 'fz-2' }, fld('Tipo', F.category), fld('Stato', F.status)),
        el('h3', null, 'Contratto e dati'),
        el('div', { class: 'fz-2' }, fld('DPA', F.dpa_status), fld('Accettato il', F.dpa_date)),
        fld('Link del DPA', F.dpa_url),
        el('div', { class: 'fz-2' }, fld('Società', F.company), fld('Paese', F.country)),
        fld('Dove stanno i dati', F.data_where),
        el('div', { class: 'fz-2' }, fld('Regione UE', F.eu_region), fld('Trasferimenti fuori UE', F.transfer)),
        el('h3', null, 'Costi'),
        fld('Come si paga', F.pricing),
        el('div', { class: 'fz-2' }, fld('Prezzo ($)', F.price_usd), fld('Per', F.price_unit)),
        fld('Chiave e saldo', F.keys_id, 'Quale chiave controllare in Supabase. Il valore non passa mai dal pannello.'),
        el('h3', null, 'Link e note'),
        el('div', { class: 'fz-2' }, fld('Sito', F.site), fld('Console', F.console)),
        fld('Note', F.note), msg),
      el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), save));
    setTimeout(() => (id || F.name).focus(), 30);
  }

  function useEdit(p, u, back) {
    const isNew = !u;
    u = u || { app_id: FZ.app !== '*' ? FZ.app : (apps()[0] || {}).id || '', status: 'attivo' };
    const w = win(isNew ? 'Nuovo uso' : 'Uso', 'fz-edit');
    const F = {
      app: sel([...apps().map((a) => [a.id, a.name]), ['', COMPANY.name + ' (tutta l’azienda)']], u.app_id || ''),
      purpose: inp({ value: u.purpose || '', maxlength: '160', placeholder: 'Download di YouTube per le clip dal web' }),
      data: inp({ value: u.data || '', maxlength: '300', placeholder: 'Link del video pubblico, mai dati delle persone' }),
      status: sel(Object.entries(STATUS).map(([k, v]) => [k, v[0]]), u.status),
      cap: inp({ type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: u.month_cap_usd != null ? String(u.month_cap_usd) : '' }),
      note: inp({ value: u.note || '', maxlength: '600' }),
    };
    const msg = el('p', { class: 'fz-err', role: 'alert' });
    const done = async (t) => { w.close(); toast(t); await reload(); if (back) back(); };
    const save = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
      const purpose = F.purpose.value.trim();
      if (!purpose) { msg.textContent = ERR.purpose_required; F.purpose.focus(); return; }
      save.disabled = true; msg.textContent = '';
      try {
        await call('use_save', { use: { id: u.id || null, provider_id: p.id, app_id: F.app.value || null, purpose, data: F.data.value.trim(), status: F.status.value,
          month_cap_usd: F.cap.value.trim() === '' ? null : Number(F.cap.value), note: F.note.value.trim() } });
        await done(isNew ? 'Uso aggiunto' : 'Salvato');
      } catch (e) { msg.textContent = why(e); save.disabled = false; }
    } }, isNew ? 'Aggiungi' : 'Salva');
    const del = !isNew ? el('button', { class: 'btn danger', type: 'button', onclick: async () => {
      if (!(await askOk('L’uso «' + u.purpose + '» sparisce dall’elenco di ' + p.name + '. Il fornitore resta.', { title: 'Togliere questo uso?', ok: 'Togli', danger: true }))) return;
      try { await call('use_remove', { id: u.id }); await done('Uso tolto'); } catch (e) { msg.textContent = why(e); }
    } }, 'Togli') : null;
    rc(w.box, w.top(p.name),
      el('div', { class: 'fz-form' }, fld('Per quale app', F.app), fld('A cosa serve', F.purpose), fld('Quali dati passano', F.data),
        el('div', { class: 'fz-2' }, fld('Stato', F.status), fld('Tetto al mese ($)', F.cap)), fld('Note', F.note), msg),
      el('div', { class: 'row' }, del, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), save));
    setTimeout(() => F.purpose.focus(), 30);
  }

  // ------------------------------------------------------------------ modelli e rotte
  const models = () => (FZ.app === '*' ? Object.entries((FZ.d && FZ.d.models) || {}).flatMap(([a, L]) => L.map((m) => Object.assign({ app: a }, m)))
    : (((FZ.d && FZ.d.models) || {})[FZ.app] || []).map((m) => Object.assign({ app: FZ.app }, m)));
  const routeOf = (m, id) => m.routes.find((r) => r.id === id) || null;
  function refText(m) {
    const r = m.ref || {}, out = [];
    if (r.resolution) out.push(String(r.resolution));
    if (r.image_size) out.push(String(r.image_size));
    if (r.quality) out.push(String(r.quality));
    if (r.duration != null) out.push(r.duration + ' s');
    if (r.duration_seconds != null) out.push(r.duration_seconds + ' s');
    if (r.music_length_ms != null) out.push(Math.round(r.music_length_ms / 1000) + ' s');
    if (r.seconds != null) out.push(r.seconds + ' s di video');
    if (r.chars) out.push(num(r.chars) + ' caratteri');
    return out.join(' · ') || (m.kind === 'image' ? '1 foto' : '');
  }
  // prezzo e rotta di chi compra: con ByteDance aperto solo al team sono in m.clients, e le altre rotte sono le sue
  const sold = (m) => m.clients || m;
  const soldOn = (m) => (m.clients ? m.routes.filter((r) => r.provider !== 'byteplus') : m.routes);
  const inUse = (m) => routeOf(m, sold(m).used) || soldOn(m).find((r) => r.id === m.cheapest) || null;
  function mState(m) {
    const x = sold(m), L = soldOn(m);
    if (!L.length) return ['Nessuna rotta', 'no'];
    if (x.used) return null;
    if (L.some((r) => r.paying)) return ['Tetto pieno', 'bad'];
    if (x.credits == null) return ['Senza prezzo', 'no'];
    if (L.some((r) => r.good)) return ['Fuori margine', 'bad'];
    return ['Rotta non usabile', 'no'];
  }
  function rState(r) {
    if (!r.active) return ['Spenta', 'no'];
    if (!r.gdpr_ok) return ['Senza ok sui dati', 'no'];
    if (!r.ready) return ['Non «ready»', 'new'];
    if (r.paused_until) return ['A riposo fino alle ' + hm(r.paused_until), 'new'];
    if (!r.good) return ['gen non la usa', 'no'];
    if (r.usd == null) return ['Senza costo', 'no'];
    if (!r.paying) return ['Fuori margine', 'bad'];
    if (r.full) return ['Tetto pieno', 'bad'];
    return ['Buona', 'done'];
  }
  const savePct = (m) => { const u = routeOf(m, m.used), c = routeOf(m, m.cheapest); return u && c && u.id !== c.id && u.usd > 0 ? Math.round((u.usd - c.usd) / u.usd * 100) : 0; };
  const pickName = (p) => (p === 'economica' ? 'La più economica' : 'In ordine');

  function modelPane() {
    const all = models();
    if (!all.length) {
      const has = Object.entries((FZ.d && FZ.d.models) || {}).filter(([, L]) => L.length).map(([a]) => appName(a));
      return el('div', { class: 'fz-pane' }, el('p', { class: 'fz-empty' }, FZ.app === '' ? COMPANY.name + ' non ha modelli con più strade.' + (has.length ? ' Li ha: ' + has.join(', ') + '.' : '')
        : 'Quest’app non ha modelli con più strade.'));
    }
    const P = FZ.d.pick || { tutti: 'ordine' };
    const own = owner();
    const multi = all.filter((m) => m.routes.length > 1).length;
    const cheaper = all.filter((m) => savePct(m) > 0).length;
    const head1 = el('section', { class: 'card fz-card fz-pick' },
      el('div', { class: 'fz-pick-t' }, el('b', null, 'Quale rotta usa gen'),
        el('small', null, 'Sempre con ok sui dati, «ready», dentro i ' + num(FZ.d.minCrPerUsd || 220) + ' crediti per dollaro e il tetto del mese.')),
      own ? seg([['ordine', 'In ordine'], ['economica', 'La più economica']], P.tutti || 'ordine', (k) => setPick('tutti', k), 'Per tutti i modelli')
        : pill(pickName(P.tutti), 'no'),
      el('p', { class: 'fz-note' }, num(multi) + (multi === 1 ? ' modello ha' : ' modelli hanno') + ' più di una rotta' + (cheaper ? ' · ' + num(cheaper) + ' potrebbero costare meno' : '') + '.'));
    const kinds = [['', 'Tutti'], ...Object.entries(KIND).filter(([k]) => all.some((m) => m.kind === k))];
    const q = el('input', { class: 'search fz-q', type: 'search', placeholder: 'Cerca un modello', value: FZ.q, 'aria-label': 'Cerca un modello', oninput: (e) => { FZ.q = e.target.value; clearTimeout(qT); qT = setTimeout(paintList, 120); } });
    LIST = el('div', { class: 'fz-list' });
    const pane = el('div', { class: 'fz-pane' }, head1,
      el('div', { class: 'fz-bar' }, seg(kinds, FZ.kind, (k) => { FZ.kind = k; paint(); }, 'Tipo'), q,
        seg([['on', 'Accesi'], ['all', 'Tutti']], FZ.on ? 'on' : 'all', (k) => { FZ.on = k === 'on'; paint(); }, 'Quali modelli'),
        seg([['cost', 'Costo'], ['name', 'Nome']], FZ.sort, (k) => { FZ.sort = k; paint(); }, 'Ordine')),
      LIST);
    paintList();
    return pane;
  }
  function paintList() {
    if (!LIST) return;
    const t = FZ.q.trim().toLowerCase();
    const cost = (m) => { const r = inUse(m); return r && r.usd != null ? r.usd : Infinity; };
    const L = models().filter((m) => (!FZ.kind || m.kind === FZ.kind) && (!FZ.on || m.active) && (!t || [m.name, m.id, m.maker].some((x) => String(x || '').toLowerCase().includes(t))))
      .sort((a, b) => FZ.sort === 'name' ? a.name.localeCompare(b.name, 'it') : (cost(a) - cost(b)) || a.name.localeCompare(b.name, 'it'));
    rc(LIST, ...(L.length ? L.map(modelRow) : [el('p', { class: 'fz-empty' }, 'Nessun modello.')]));
  }
  function modelRow(m) {
    const x = sold(m), u = inUse(m), st = mState(m), sv = savePct(m);
    return el('button', { class: 'fz-row fz-mrow', type: 'button', onclick: () => modelWin(m.app, m.id) },
      el('span', { class: 'fz-main' }, el('b', null, m.name), el('small', null, [KIND[m.kind] || m.kind, m.maker, refText(m)].filter(Boolean).join(' · '))),
      el('span', { class: 'fz-num' }, el('b', null, x.credits != null ? num(x.credits) + ' cr' : '—'), el('small', null, x.credits !== m.credits ? 'team ' + num(m.credits) : 'prezzo')),
      el('span', { class: 'fz-num' }, el('b', null, u ? usd(u.usd) : '—'), el('small', null, u && u.crPerUsd ? num(u.crPerUsd) + ' cr/$' : 'costo')),
      el('span', { class: 'fz-tags' }, !m.active ? pill('Spento', 'no') : null, st ? pill(st[0], st[1]) : null,
        sv > 0 ? pill('−' + sv + '% possibile', 'queued') : null, m.routes.length > 1 ? el('span', { class: 'chip' }, m.routes.length + ' rotte') : null,
        m.pickOwn ? el('span', { class: 'chip' }, pickName(m.pick)) : null));
  }

  function modelWin(app, id) {
    const w = win('Modello', 'fz-mwin');
    const draw = () => {
      const m = models().find((x) => x.app === app && x.id === id);
      if (!m) { w.close(); return; }
      const own = owner(), P = FZ.d.pick || { tutti: 'ordine' }, st = mState(m), sv = savePct(m), x = sold(m);
      const first = Math.min(...m.routes.map((r) => r.priority));
      const via = (id) => { const r = routeOf(m, id) || {}; return supName(r.provider) + ' · ' + usd(r.usd); };
      const rows = m.routes.map((r) => {
        const rs = rState(r);
        return el('div', { class: 'fz-route' + (r.id === x.used ? ' on' : '') },
          el('div', { class: 'fz-route-t' }, el('b', null, supName(r.provider) + (r.endpoint ? ' · ' + r.endpoint : '')),
            el('span', { class: 'fz-tags' }, r.id === x.used ? pill('In uso', 'queued') : r.id === m.used ? pill('Per il team', 'queued') : null,
              r.id === m.cheapest && m.routes.length > 1 ? pill('Più economica', 'done') : null, pill(rs[0], rs[1]))),
          dl([['Costo', r.usd != null ? usd(r.usd) : null], ['Prezzo', r.credits != null && m.routes.length > 1 ? num(r.credits) + ' crediti' : null],
            ['Crediti per dollaro', r.crPerUsd ? num(r.crPerUsd) : null],
            ['Questo mese', usd(r.spent) + (r.cap > 0 ? ' su ' + usd(r.cap) : ' · tetto 0: spenta')], ['Priorità', String(r.priority)],
            ['DPA', r.dpa_date ? day(r.dpa_date) : null], ['Costo controllato', r.cost_checked ? day(r.cost_checked) : null]]),
          own && m.routes.length > 1 && r.good && r.priority !== first ? el('div', { class: 'row' }, el('button', { class: 'btn sm', type: 'button', onclick: () => routeFirst(m, r, draw) }, 'Usa per prima')) : null);
      });
      const cur = m.pickOwn ? m.pick : '';
      rc(w.box,
        w.top(m.name),
        el('div', { class: 'fz-chips' }, el('span', { class: 'chip' }, KIND[m.kind] || m.kind), m.maker ? el('span', { class: 'chip' }, m.maker) : null,
          !m.active ? pill('Spento', 'no') : null, st ? pill(st[0], st[1]) : null, appName(m.app) ? el('span', { class: 'chip' }, appName(m.app)) : null),
        dl([['Caso di confronto', refText(m)], ['Prezzo per la persona', x.credits != null ? num(x.credits) + ' crediti' : null],
          ['Rotta in uso', x.used ? via(x.used) : 'nessuna: gen direbbe «in pausa»'],
          ['Per il team', m.used && (m.used !== x.used || m.credits !== x.credits) ? num(m.credits) + ' crediti · ' + via(m.used) : null],
          ['Si risparmia', sv > 0 ? sv + '% con la più economica' : null]]),
        el('section', { class: 'fz-sec' }, el('h3', null, 'Come sceglie la rotta'),
          own ? seg([['', 'Come tutti · ' + pickName(P.tutti).toLowerCase()], ['ordine', 'In ordine'], ['economica', 'La più economica']], cur, (k) => setPick(m.id, k || null, draw), 'Scelta per questo modello')
            : el('p', { class: 'fz-txt' }, pickName(m.pick) + (m.pickOwn ? '' : ' (come tutti)'))),
        el('section', { class: 'fz-sec' }, el('h3', null, m.routes.length === 1 ? 'Rotta' : 'Rotte'),
          m.routes.length ? el('div', { class: 'fz-routes' }, ...rows) : el('p', { class: 'fz-empty' }, 'Nessuna rotta.'),
          m.routes.length === 1 ? el('p', { class: 'fz-note' }, 'Una sola strada: per un’alternativa va collegato un altro fornitore in gen.') : null),
        el('div', { class: 'row' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi')));
    };
    draw();
  }

  async function setPick(model, pick, back) {
    const all = model === 'tutti';
    const name = all ? 'tutti i modelli' : (models().find((m) => m.id === model) || { name: model }).name;
    const what = pick === 'economica' ? 'la rotta che costa meno fra quelle buone' : pick === 'ordine' ? 'le rotte nell’ordine di priorità' : 'la scelta di tutti i modelli';
    if (!(await askOk('Da adesso ' + name + ' usa ' + what + '. Il prezzo per le persone non cambia.', { title: 'Cambiare la scelta della rotta?', ok: 'Cambia' }))) return;
    try { const r = await call('route_pick', { model, pick }); if (FZ.d && r && r.pick) FZ.d.pick = r.pick; toast('Fatto'); await reload(); if (back) back(); }
    catch (e) { toast(why(e)); }
  }
  // il prezzo segue la rotta che passa per prima: la conferma dice quanto diventa (r.first, dal server)
  function firstPrice(m, r) {
    if (r.first == null || m.credits == null) return 'Può cambiare anche il prezzo per le persone.';
    if (r.first === m.credits) return 'Il prezzo per le persone non cambia.';
    return (m.clients ? 'Per il team il prezzo' : 'Il prezzo per le persone') + ' passa da ' + num(m.credits) + ' a ' + num(r.first) + ' crediti (' + refText(m) + ').';
  }
  async function routeFirst(m, r, back) {
    if (!(await askOk('gen proverà prima ' + supName(r.provider) + (r.endpoint ? ' (' + r.endpoint + ')' : '') + ' per ' + m.name + '. Le altre rotte restano dopo, nel loro ordine. ' + firstPrice(m, r),
      { title: 'Usare questa rotta per prima?', ok: 'Usa per prima' }))) return;
    try { await call('route_first', { model: m.id, route: r.id }); toast('Fatto'); await reload(); if (back) back(); }
    catch (e) { toast(why(e)); }
  }

  EXT.push({
    match: (v) => v === 'fornitori',
    allowed: () => CAN('money'),
    load: async (v, force) => { if (force || !FZ.d) await Promise.all([fetchState(), fetchKeys(force)]); },
    render: (main) => paint(main),
  });
})();
