// ==================================================================
// posta.js — la sezione «Email» del pannello (dicembre 2026, chiesta da Emanuele: «tutto in un unico luogo»).
// Schede: Posta (in arrivo e inviate delle caselle collegate, si legge e si risponde da qui), Campagne (partono dalle caselle,
// poche alla volta, divise per app: dentro NoonFrame ci sono anche le email agli utenti dell'app, la serie automatica e le bozze,
// le parti di app.js che c'erano prima; i creator non ci sono più), Caselle (Gmail, Hostinger, Aruba, altri provider con IMAP
// e SMTP, Microsoft), Firma (una per casella, tutta personalizzabile) e Qualità invio (consegne, rimbalzi, disiscritti, DNS dei domini).
// La posta si divide per casella: colonna a sinistra sul computer largo, pulsante della casella sotto i 1200 px e sul telefono.
// Tutto passa dalla funzione Supabase «posta» (permesso «posta», lo da' solo il proprietario): password e codici delle caselle
// restano cifrati nel database e non arrivano mai qui. I testi delle email si mostrano sempre con el() (nodi di testo), mai innerHTML.
// Si appoggia ad app.js (el, sql, S, CAN, rc, head, toast, explain, when, sb, NFC, EXT...) e resta dentro questa funzione.
// ==================================================================
(() => {
  'use strict';

  const P = S.posta = { tab: 'posta', view: 'arrivo', box: '', q: '', all: null, threads: null, more: false, tk: '', sel: null, thread: null,
    camps: null, capp: '*', qual: null, qdays: 30, oq: '', sigBox: '', sig: {}, sigDrafts: {}, aud: null, drafts: {}, flash: null, ui: null };
  SUB.Email = 'Le tue caselle in un posto solo: la posta, le campagne, la firma e se le email arrivano davvero.';

  // Campagne si vede anche con il solo permesso «creators» (le email di NoonFrame), il resto solo con «posta»
  const TABS = [['posta', 'Posta'], ['campagne', 'Campagne'], ['caselle', 'Caselle'], ['firma', 'Firma'], ['qualita', 'Qualità invio']];
  const tabOk = (k) => CAN('posta') || (k === 'campagne' && CAN('creators'));
  const tabs = () => TABS.filter((t) => tabOk(t[0]));
  const curTab = () => { const t = tabs(); return t.some((x) => x[0] === P.tab) ? P.tab : ((t[0] || [])[0] || 'campagne'); };
  const KIND = { gmail: 'Gmail', hostinger: 'Hostinger', aruba: 'Aruba', microsoft: 'Microsoft', altro: 'Altro provider' };
  const BOX_ST = { attiva: ['Attiva', 'done'], in_pausa: ['In pausa', 'no'], errore: ['Da sistemare', 'bad'] };
  const CAMP_ST = { bozza: ['Bozza', 'no'], attiva: ['In corso', 'queued'], in_pausa: ['In pausa', 'wait'], finita: ['Finita', 'done'] };
  const REC_ST = { in_coda: ['In coda', 'no'], inviata: ['Inviata', 'done'], errore: ['Errore', 'bad'], rifiutata: ['Non consegnata', 'bad'], saltata: ['Saltata', 'no'] };
  const SEGS = [['oggi', 'Iscritti oggi'], ['7', 'Ultimi 7 giorni'], ['30', 'Ultimi 30 giorni'], ['tutti', 'Tutti gli utenti'], ['clienti', 'Hanno comprato'], ['gratis', 'Non hanno mai comprato']];
  const EMAIL1 = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
  const EMAIL_IN = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/;
  const n0 = (x) => (+x || 0).toLocaleString('it-IT');
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0).toLocaleString('it-IT') + '%';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const boxes = () => (P.all && P.all.boxes) || [];
  const boxOf = (id) => boxes().find((b) => b.id === id) || null;
  const unread = () => boxes().reduce((s, b) => s + (+b.unread || 0), 0);
  const loading = () => el('div', { class: 'loading' }, 'Caricamento…');
  const btn = (label, fn, cls, attrs) => el('button', Object.assign({ class: 'btn ' + (cls || ''), type: 'button', onclick: fn }, attrs || {}), label);
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const main = () => $('#main');
  const here = () => S.view === 'mail';
  function paintNow() { if (here()) renderPosta(main()); }
  // pulsante che chiede conferma al primo tocco
  function armed(e, text) { const b = e.currentTarget; if (b.dataset.armed) return true; if (!b.dataset.label) b.dataset.label = b.textContent; b.dataset.armed = '1'; b.textContent = text; setTimeout(() => { if (document.body.contains(b)) { delete b.dataset.armed; b.textContent = b.dataset.label || b.textContent; } }, 6000); return false; }

  // ---------------------------------------------------------------- la funzione «posta» su Supabase
  async function call(op, body, again) {
    if (!READY) throw { code: 'auth' };
    const { data, error } = await sb.functions.invoke('posta', { body: Object.assign({ op }, body || {}) });
    if (error) {
      let msg = '', st = 0, g = '';
      try { st = error.context.status; const j = await error.context.json(); msg = j.error || ''; g = gateOf(j.gate || ''); } catch (e) { /* risposta non leggibile */ }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      if (g && !again && await reauth(g)) return call(op, body, true);
      throw { code: 'posta', message: msg || (st === 404 ? 'La funzione della posta non è pubblicata.' : navigator.onLine ? 'La posta non risponde: riprova tra poco.' : 'Connessione assente: controlla internet e riprova.') };
    }
    return data;
  }
  // sul dispositivo restano solo elenco delle caselle e prima pagina della posta in arrivo, per aprire subito (si cancellano con Esci)
  const ck = (k) => (CACHE_NS ? CACHE_NS + '|posta|' + k : '');
  async function cached(k) { const key = ck(k); if (!key) return null; const c = await NFC.get(key); return c && c.v !== undefined && Date.now() - c.at < CACHE_MAX ? c : null; }
  function keep(k, v) { const key = ck(k); if (key) NFC.set(key, { at: Date.now(), v }); }

  async function loadAll() { P.all = await call('all'); keep('all', P.all); paintBadge(); }
  const tkey = () => P.view + '|' + P.box + '|' + P.q;
  async function loadThreads() {
    const k = tkey();
    const r = await call('threads', { view: P.view, box: P.box || null, q: P.q });
    if (k !== tkey()) return false;   // nel frattempo hai cambiato vista o ricerca
    const old = P.threads;
    P.threads = r.threads; P.more = r.more; P.tk = k;
    if (k === 'arrivo||') keep('threads', r);
    // la conversazione aperta ha messaggi nuovi: si ricarica
    if (P.sel && old) {
      const a = old.find((t) => t.box === P.sel.box && t.key === P.sel.key), b = r.threads.find((t) => t.box === P.sel.box && t.key === P.sel.key);
      if (a && b && a.last_at !== b.last_at) { await loadThread(P.sel.box, P.sel.key).catch(() => {}); paintDetail(); }
    }
    return true;
  }
  async function loadThread(box, key) { const r = await call('thread', { box, key }); if (P.sel && P.sel.box === box && P.sel.key === key) P.thread = r.messages; }
  async function loadSig(force) {
    if (!boxes().length) return;
    if (!P.sigBox || !boxOf(P.sigBox)) P.sigBox = boxes()[0].id;
    if (!force && P.sig[P.sigBox]) return;
    const r = await call('sig', { id: P.sigBox });
    P.sig[P.sigBox] = { sig: r.sig || {}, logo: r.logo || null };
  }
  async function fetchTab(t, force) {
    if (t === 'campagne') {
      const jobs = [];
      if (CAN('posta')) jobs.push(loadAll(), call('campaigns').then((r) => { P.camps = r.campaigns; }));
      if (CAN('creators') && capp() === 'noonframe' && (force || !S.cr)) jobs.push(sql('creators').then((r) => { S.cr = r; }));
      if (!S.apps && !(S.st && S.st.apps)) jobs.push(sql('apps').then((r) => { S.apps = r; }, () => {}));   // nomi e colori delle app
      await Promise.all(jobs);
      return;
    }
    if (t === 'posta') {
      if (force) { try { await Promise.race([call('sync', { box: P.box || null }), sleep(20000)]); } catch (e) { /* si mostra lo stesso quello che c'e' */ } }
      await Promise.all([loadAll(), loadThreads()]);
      if (P.sel && force) await loadThread(P.sel.box, P.sel.key).catch(() => {});
    } else if (t === 'caselle') await loadAll();
    else if (t === 'firma') { if (force || !P.all) await loadAll(); await loadSig(force); }
    else if (t === 'qualita') { const [q] = await Promise.all([call('quality', { days: P.qdays, q: P.oq }), P.all ? null : loadAll()]); P.qual = q; }
  }
  function switchTab(k) {
    if (P.tab === k) return;
    P.tab = k; S.err = null; P.flash = null; paintNow();
    fetchTab(k, false).then(() => { if (P.tab === k) paintNow(); }, (e) => { if (P.tab === k) { S.err = explain(e); paintNow(); } });
  }

  // numero delle email da leggere accanto a «Email» nel menu
  function paintBadge() {
    const b = document.querySelector('#nav .nav-i[data-view="mail"]'); if (!b) return;
    let s = b.querySelector('.badge');
    if (!s) { s = el('span', { class: 'badge' }); b.append(s); }
    const n = CAN('posta') ? unread() : 0;
    s.hidden = !n; s.textContent = n > 99 ? '99+' : String(n || '');
    s.title = n ? n + (n === 1 ? ' email da leggere' : ' email da leggere') : '';
  }

  // ---------------------------------------------------------------- pagina
  function renderPosta(m) {
    const t = P.tab = curTab();
    const right = [];
    if (t === 'posta' && boxes().length) right.push(btn('Aggiorna', syncNow, 'pst-sync', { title: 'Legge subito la posta nuova dalle caselle' }), btn('Scrivi', () => compose(), 'primary'));
    if (t === 'campagne' && CAN('posta') && boxes().length) right.push(btn('＋ Nuova campagna', () => campEditor(null, false, appOfChip(capp())), 'primary'));
    if (t === 'caselle') right.push(btn('Collega una casella', () => connectModal(), 'primary'));
    const h = head('Email', ...right);
    const T = tabs();
    if (T.length > 1) h.append(el('div', { class: 'pst-tabrow' }, el('div', { class: 'seg pst-tabs', role: 'tablist', 'aria-label': 'Parti della sezione Email' }, ...T.map(([k, l]) => {
      const n = k === 'posta' ? unread() : 0;
      return el('button', { type: 'button', role: 'tab', 'aria-selected': String(t === k), 'aria-pressed': String(t === k), onclick: () => switchTab(k) }, l, n ? el('span', { class: 'pst-n' }, n > 99 ? '99+' : n) : null);
    }))));
    const err = S.err ? el('div', { class: 'err' }, S.err) : null;
    if (t !== 'posta') P.ui = null;
    const body = t === 'posta' ? postaBody(err) : t === 'campagne' ? campagneBody(m, err) : t === 'caselle' ? caselleBody(err) : t === 'firma' ? firmaBody(err) : qualitaBody(err);
    rc(m, h, body);
  }
  const pad = (...kids) => el('div', { class: 'body mail-body pst-pad' }, ...kids);
  function noBoxes(text) {
    return el('div', { class: 'pst-hero' }, el('b', null, 'Collega la tua prima casella'),
      el('p', null, text || 'Gmail, Hostinger, Aruba, Microsoft o un altro provider. Leggi e rispondi alle email da qui, e le campagne partono da lì, a tuo nome.'),
      btn('Collega una casella', () => { P.tab = 'caselle'; paintNow(); connectModal(); }, 'primary'));
  }

  // ---------------------------------------------------------------- Posta
  // Divisa per casella (dic 2026, Emanuele: «la posta la vorrei poter dividere anche per email»). Sul computer largo (da 1200 px)
  // a sinistra la colonna con le caselle (Tutte e ognuna con il suo colore e le email da leggere) e sotto le cartelle; piu' stretto
  // e sul telefono in alto il pulsante della casella (apre l'elenco) e le cartelle in fila sopra la ricerca.
  const VIEWS = [['arrivo', 'In arrivo'], ['da_leggere', 'Da leggere'], ['inviate', 'Inviate'], ['campagne', 'Risposte'], ['archivio', 'Archivio']];
  const BOX_COLORS = ['#0049AF', '#E8590C', '#2F9E44', '#AE3EC9', '#0C8599', '#D6336C', '#F08C00', '#5C7CFA'];
  const boxColor = (id) => BOX_COLORS[Math.max(0, boxes().findIndex((b) => b.id === id)) % BOX_COLORS.length];
  const boxDot = (id) => el('i', { class: 'pst-dot' + (id ? '' : ' all'), style: id ? '--bc:' + boxColor(id) : null, 'aria-hidden': 'true' });
  const curBox = () => (P.box && boxOf(P.box) ? P.box : '');
  const curUnread = () => { const b = boxOf(curBox()); return b ? +b.unread || 0 : unread(); };
  const FOLDER_D = {
    arrivo: ['M3 13h5l1.5 3h5l1.5-3h5', 'M5.5 5h13L21 13v6H3v-6z'],
    da_leggere: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'],
    inviate: ['M21 3L10 14', 'M21 3l-7 18-4-7-7-4z'],
    campagne: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 6 6v4'],
    archivio: ['M3 4h18v4H3z', 'M5 8v12h14V8', 'M10 12h4'],
  };
  function folderIcon(k) {
    const s = svgEl('svg', { viewBox: '0 0 24 24', width: '17', height: '17', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    (FOLDER_D[k] || []).forEach((d) => s.append(svgEl('path', { d })));
    return s;
  }
  function postaBody(err) {
    if (!P.all) return pad(err, err ? null : loading());
    if (!boxes().length) return pad(err, noBoxes());
    if (P.box && !boxOf(P.box)) P.box = '';
    const list = el('div', { class: 'pst-list', role: 'list', 'aria-label': 'Email' });
    const detail = el('div', { class: 'detail pst-detail' });
    const search = el('input', { class: 'search', type: 'search', placeholder: 'Cerca: nome, email, oggetto', value: P.q, 'aria-label': 'Cerca nella posta', enterkeyhint: 'search' });
    search.addEventListener('input', debounce(() => { const q = search.value.trim(); if (q !== P.q) { P.q = q; refreshList(); } }, 350));
    const col = el('nav', { class: 'pst-bcol', 'aria-label': 'Caselle e cartelle' });
    const sw = el('div', { class: 'pst-bsw' });
    const views = el('div', { class: 'seg pst-views', role: 'radiogroup', 'aria-label': 'Cartella' });
    const warn = el('div', { class: 'pst-warnw' });
    const side = el('div', { class: 'side pst-side' }, el('div', { class: 'pst-tools' }, sw, views, el('div', { class: 'pst-find' }, search), warn), list);
    const wrap = el('div', { class: 'body split pst-split pst-3' + (P.sel ? ' open' : '') }, col, side, detail);
    P.ui = { wrap, list, detail, col, sw, views, warn };
    paintNav(); paintList(); paintDetail();
    return err ? el('div', { class: 'pst-col' }, err, wrap) : wrap;
  }
  // colonna delle caselle e delle cartelle, pulsante della casella, avviso delle caselle da ricollegare
  function paintNav() {
    const U = P.ui; if (!U) return;
    if (MENU && U.sw.contains(MENU.btn)) closeMenu();
    const B = boxes(), many = B.length > 1, cur = curBox();
    const shown = boxOf(cur) || (many ? null : B[0]);
    const boxBtn = (b, menu) => {
      const id = b ? b.id : '', on = many ? cur === id : true, n = b ? +b.unread || 0 : unread(), bad = !!b && b.status === 'errore';
      return el('button', { type: 'button', class: 'pst-bi', role: menu ? 'menuitemradio' : null, 'aria-checked': menu ? String(on) : null, 'aria-current': menu ? null : String(on),
        title: b ? b.from_name + ' <' + b.email + '>' + (bad ? ' · da ricollegare' : '') : null, onclick: () => pickBox(id) },
        boxDot(id), el('span', { class: 'pst-bi-t' }, el('b', null, b ? b.from_name || b.email : 'Tutte le caselle'), el('small', null, b ? b.email : n0(B.length) + ' caselle insieme')),
        bad ? el('span', { class: 'pst-bi-bad', title: 'Da ricollegare' }, '!') : n ? el('span', { class: 'pst-bi-n' }, n > 99 ? '99+' : n) : null);
    };
    const add = () => el('button', { type: 'button', class: 'pst-badd', onclick: () => { closeMenu(); P.tab = 'caselle'; paintNow(); connectModal(); } },
      el('span', { 'aria-hidden': 'true' }, '＋'), B.length ? 'Collega un\'altra casella' : 'Collega una casella');
    const cu = curUnread();
    rc(U.col,
      el('div', { class: 'pst-bh' }, 'Caselle'),
      many ? boxBtn(null) : null, ...B.map((b) => boxBtn(b)), add(),
      el('div', { class: 'pst-bh' }, 'Cartelle'),
      ...VIEWS.map(([k, l]) => el('button', { type: 'button', class: 'pst-fi', 'aria-current': String(P.view === k), onclick: () => pickView(k) },
        folderIcon(k), el('span', null, l), k === 'arrivo' && cu ? el('span', { class: 'pst-bi-n' }, cu > 99 ? '99+' : cu) : null)));
    rc(U.sw, el('button', { type: 'button', class: 'pst-bsw-b', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Casella: ' + (shown ? shown.email : 'tutte le caselle'),
      onclick: (e) => toggleMenu(e.currentTarget, () => [many ? boxBtn(null, true) : null, ...B.map((b) => boxBtn(b, true)), add()]) },
      boxDot(shown ? shown.id : ''), el('span', { class: 'pst-bi-t' }, el('b', null, shown ? shown.from_name || shown.email : 'Tutte le caselle'), el('small', null, shown ? shown.email : n0(B.length) + ' caselle insieme')),
      !shown && cu ? el('span', { class: 'pst-bi-n' }, cu > 99 ? '99+' : cu) : null, el('span', { class: 'pst-bsw-c', 'aria-hidden': 'true' })));
    rc(U.views, ...VIEWS.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(P.view === k), 'aria-pressed': String(P.view === k), onclick: () => pickView(k) }, l)));
    const warn = B.filter((b) => b.status === 'errore' && (!cur || b.id === cur));
    rc(U.warn, warn.length ? el('button', { class: 'pst-warn', type: 'button', onclick: () => switchTab('caselle') }, el('i'), warn.length === 1 ? warn[0].email + ' è da ricollegare' : warn.length + ' caselle da ricollegare') : null);
  }
  // elenco delle caselle sotto il pulsante (sotto i 1200 px): frecce, Invio, Esc o un tocco fuori lo chiude
  let MENU = null;
  function closeMenu() {
    if (!MENU) return;
    const M0 = MENU; MENU = null;
    M0.pop.remove(); M0.btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', M0.out, true); document.removeEventListener('keydown', M0.key, true);
  }
  function toggleMenu(btn, items) {
    if (MENU) { const same = MENU.btn === btn; closeMenu(); if (same) return; }
    const pop = el('div', { class: 'pst-bmenu', role: 'menu', 'aria-label': 'Caselle' }, ...items().filter(Boolean));
    btn.after(pop); btn.setAttribute('aria-expanded', 'true');
    const out = (e) => { if (!pop.contains(e.target) && !btn.contains(e.target)) closeMenu(); };
    const key = (e) => {
      const all = [...pop.querySelectorAll('button')], i = all.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); btn.focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = all.length, down = e.key === 'ArrowDown'; if (n) all[i < 0 ? (down ? 0 : n - 1) : (i + (down ? 1 : n - 1)) % n].focus(); }
      else if (e.key === 'Tab') closeMenu();
    };
    document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true);
    MENU = { pop, btn, out, key };
    const f = pop.querySelector('[aria-checked="true"]') || pop.querySelector('button'); if (f) f.focus();
  }
  function pickBox(id) {
    closeMenu();
    if (boxes().length < 2) id = '';
    if (P.box === id) return;
    P.box = id;
    if (P.sel && id && P.sel.box !== id) { P.sel = null; P.thread = null; if (P.ui) P.ui.wrap.classList.remove('open'); paintDetail(); }
    paintNav(); refreshList();
  }
  function pickView(k) { if (P.view === k) return; P.view = k; paintNav(); refreshList(); }
  async function refreshList(silent) {
    const L = P.ui && P.ui.list;
    if (!silent) { if (P.tk !== tkey()) { if (L) L.classList.add('busy'); } }
    try { if (await loadThreads()) paintList(); } catch (e) { if (!silent) toast(explain(e)); }
    if (L) L.classList.remove('busy');
  }
  async function moreThreads(e) {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Carico…';
    const last = (P.threads || []).slice(-1)[0];
    try {
      const r = await call('threads', { view: P.view, box: P.box || null, q: P.q, before: last && last.last_at });
      P.threads = (P.threads || []).concat(r.threads.filter((t) => !P.threads.some((x) => x.box === t.box && x.key === t.key))); P.more = r.more; paintList();
    } catch (x) { toast(explain(x)); b.disabled = false; b.textContent = 'Carica altre'; }
  }
  async function syncNow(e) {
    const b = e && e.currentTarget; if (b) { b.disabled = true; b.textContent = 'Leggo…'; }
    try {
      const r = await call('sync', { box: P.box || null });
      if (r.errors && r.errors.length) toast(r.errors[0]); else toast(r.added ? (r.added === 1 ? '1 email nuova' : r.added + ' email nuove') : 'Nessuna email nuova');
      await Promise.all([loadAll(), loadThreads()]);
    } catch (x) { toast(explain(x)); }
    paintNow();
  }
  const shortWhen = (iso) => {
    const d = new Date(iso); if (isNaN(d)) return '';
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: d.getFullYear() !== now.getFullYear() ? '2-digit' : undefined });
  };
  const names = (list) => (list || []).map((x) => x.name || x.email).filter(Boolean).slice(0, 3).join(', ') + ((list || []).length > 3 ? ' e altri' : '');
  function paintList() {
    const L = P.ui && P.ui.list; if (!L) return;
    if (!P.threads) { rc(L, loading()); return; }
    if (!P.threads.length) {
      const fresh = boxes().every((b) => !b.synced_at);
      rc(L, el('div', { class: 'pst-empty' }, el('b', null, P.q ? 'Nessuna email trovata' : fresh ? 'Sto leggendo la posta' : 'Niente qui'),
        el('span', null, P.q ? 'Prova con un\'altra parola.' : fresh ? 'La prima lettura della casella richiede un minuto: poi le email compaiono da sole.' : P.view === 'campagne' ? 'Qui arrivano le risposte alle tue campagne.' : P.view === 'da_leggere' ? 'Hai letto tutto.' : '')));
      return;
    }
    const many = boxes().length > 1 && !P.box;
    rc(L, ...P.threads.map((t) => {
      const out = t.folder === 'sent';
      const cur = !!(P.sel && P.sel.box === t.box && P.sel.key === t.key);
      const b = many ? boxOf(t.box) : null;
      const tags = [b ? el('span', { class: 'chip pst-bx', title: b.email }, boxDot(b.id), b.email.split('@')[0]) : null, t.campaign ? el('span', { class: 'chip pst-c' }, t.campaign) : null,
        t.kind === 'rimbalzo' ? el('span', { class: 'chip hi' }, 'Tornata indietro') : t.kind === 'automatica' ? el('span', { class: 'chip' }, 'Risposta automatica') : null,
        t.files ? el('span', { class: 'chip' }, 'Allegati') : null].filter(Boolean);
      return el('button', { class: 'pst-it' + (t.unread ? ' unread' : ''), type: 'button', role: 'listitem', 'aria-current': String(cur), onclick: () => openThread(t) },
        el('span', { class: 'pst-it-h' }, el('b', { class: 'pst-who' }, out ? 'A ' + (names(t.to_list) || '—') : (t.from_name || t.from_email || '—')), t.n > 1 ? el('span', { class: 'pst-cnt' }, t.n) : null, el('span', { class: 'pst-when' }, shortWhen(t.last_at))),
        el('span', { class: 'pst-subj' }, t.subject || '(senza oggetto)'),
        t.snippet ? el('span', { class: 'pst-snip' }, t.snippet) : null,
        tags.length ? el('span', { class: 'pst-tags' }, ...tags) : null);
    }), P.more ? el('button', { class: 'btn sm pst-more', type: 'button', onclick: moreThreads }, 'Carica altre') : null);
  }
  async function openThread(t) {
    P.sel = { box: t.box, key: t.key, subject: t.subject }; P.thread = null;
    if (t.unread) { const b = boxOf(t.box); if (b) b.unread = Math.max(0, (+b.unread || 0) - t.unread); t.unread = 0; paintBadge(); paintNav(); }
    if (P.ui) P.ui.wrap.classList.add('open');
    paintList(); paintDetail();
    if (matchMedia('(max-width: 900px)').matches) window.scrollTo(0, 0);
    try { await loadThread(t.box, t.key); } catch (e) { if (P.sel && P.sel.key === t.key) P.thread = { err: explain(e) }; }
    paintDetail();
  }
  function closeThread() { P.sel = null; P.thread = null; if (P.ui) P.ui.wrap.classList.remove('open'); paintList(); paintDetail(); }
  async function markThread(ch, msg) {
    const s = P.sel; if (!s) return;
    try {
      await call('mark', Object.assign({ box: s.box, key: s.key }, ch));
      toast(msg);
      if ('archived' in ch) P.threads = (P.threads || []).filter((t) => !(t.box === s.box && t.key === s.key));
      else if (ch.seen === false) { const t = (P.threads || []).find((x) => x.box === s.box && x.key === s.key); if (t) t.unread = Math.max(1, +t.unread || 0); }
      closeThread();
      refreshList(true); loadAll().then(paintNow, () => {});
    } catch (e) { toast(explain(e)); }
  }
  function paintDetail() {
    const D = P.ui && P.ui.detail; if (!D) return;
    if (!P.sel) { rc(D, el('div', { class: 'pst-none' }, el('b', null, 'Scegli un\'email'), el('span', null, 'La leggi qui e rispondi senza uscire dal pannello.'))); return; }
    const M = P.thread;
    const arch = P.view === 'archivio';
    const acts = el('div', { class: 'pst-th-acts' },
      btn(arch ? 'Rimetti in arrivo' : 'Archivia', () => markThread({ archived: !arch }, arch ? 'Rimessa in arrivo' : 'Archiviata'), 'sm'),
      M && !M.err && M.some((m) => m.folder === 'inbox') ? btn('Segna da leggere', () => markThread({ seen: false }, 'Segnata da leggere'), 'sm ghost') : null);
    const top = el('div', { class: 'pst-th-h' }, el('button', { class: 'btn sm ghost pst-back', type: 'button', onclick: closeThread, 'aria-label': 'Torna all\'elenco' }, '‹ Posta'),
      el('h2', null, P.sel.subject || '(senza oggetto)'), acts);
    if (!M) { rc(D, el('div', { class: 'pst-th' }, top, loading())); return; }
    if (M.err) { rc(D, el('div', { class: 'pst-th' }, top, el('div', { class: 'err' }, M.err))); return; }
    rc(D, el('div', { class: 'pst-th' }, top, ...M.map((m, i) => msgCard(m, i === M.length - 1)), replyBox(M)));
  }
  // testo dell'email: link cliccabili (solo http/https e mailto), testo citato nascosto sotto «Mostra il testo citato»
  const URL_RE = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]|www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"]*[^\s<>".,;:!?)\]]|[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;
  const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  function linkNode(m) {
    if (!/^(https?:|www\.)/i.test(m)) return el('a', { href: 'mailto:' + m }, m);
    const u = safeUrl(/^www\./i.test(m) ? 'https://' + m : m);
    return u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, m) : m;
  }
  function linkify(text) {
    const out = []; let last = 0;
    String(text || '').replace(URL_RE, (m, _g, at) => { if (at > last) out.push(text.slice(last, at)); out.push(linkNode(m)); last = at + m.length; return m; });
    if (last < text.length) out.push(text.slice(last));
    return out;
  }
  function splitQuote(t) {
    const lines = String(t || '').replace(/\r/g, '').split('\n');
    let cut = lines.length;
    for (let i = lines.length - 1; i > 0; i--) { if (!lines[i].trim()) continue; if (/^\s*>/.test(lines[i])) cut = i; else break; }
    const HEAD = /^(il|on|le|am|el) .{6,240}(ha scritto|wrote|a écrit|schrieb|escribió)\s*:?\s*$/i;
    for (let i = 1; i < Math.min(cut, lines.length); i++) {
      const l = lines[i].trim(), two = (l + ' ' + (lines[i + 1] || '').trim()).trim();
      if (HEAD.test(l) || (l && HEAD.test(two)) || /^-{2,}\s*(original message|messaggio originale|messaggio inoltrato|forwarded message)\s*-{2,}/i.test(l) || /^_{10,}$/.test(l)
        || (/^(da|from):\s.+/i.test(l) && /^(inviato|sent|data|date):/i.test((lines[i + 1] || '').trim()))) { cut = i; break; }
    }
    return [lines.slice(0, cut).join('\n').trim(), lines.slice(cut).join('\n').trim()];
  }
  function msgCard(m, last) {
    const me = m.folder === 'sent';
    const [txt, quote] = splitQuote(m.body_text);
    const to = names(m.to_list) + (m.cc_list && m.cc_list.length ? ' · Cc ' + names(m.cc_list) : '');
    const files = (m.attachments || []).filter((f) => f && f.name);
    const d = el('details', { class: 'pst-msg' + (me ? ' me' : '') + (m.kind && m.kind !== 'normale' ? ' ' + m.kind : ''), open: last || (!me && !m.seen) ? true : null },
      el('summary', null,
        el('span', { class: 'pst-av', 'aria-hidden': 'true' }, String(m.from_name || m.from_email || '?').trim().charAt(0).toUpperCase()),
        el('span', { class: 'pst-msg-who' }, el('b', null, me ? 'Tu' : (m.from_name || m.from_email)), me ? null : el('span', { class: 'muted' }, ' ' + (m.from_name ? m.from_email : '')),
          el('small', null, 'A ' + (to || '—'))),
        el('span', { class: 'pst-msg-when', title: full(m.sent_at) }, shortWhen(m.sent_at))),
      el('div', { class: 'pst-msg-b' },
        m.kind === 'rimbalzo' ? el('div', { class: 'pst-note bad' }, 'Email tornata indietro: l\'indirizzo non esiste o la casella è piena. Nelle campagne la persona è segnata come non consegnata.') : null,
        m.kind === 'automatica' ? el('div', { class: 'pst-note' }, 'Risposta automatica (per esempio fuori ufficio).') : null,
        m.campaign ? el('div', { class: 'pst-note' }, (me ? 'Mandata con la campagna ' : 'Risposta alla campagna ') + '«' + m.campaign + '»') : null,
        el('div', { class: 'pst-text' }, ...linkify(txt || (quote ? '' : '(Email senza testo)'))),
        quote ? el('details', { class: 'pst-quote' }, el('summary', null, 'Mostra il testo citato'), el('div', { class: 'pst-text muted' }, ...linkify(quote))) : null,
        files.length ? el('div', { class: 'pst-files' }, el('span', { class: 'muted' }, files.length === 1 ? 'Allegato' : 'Allegati'),
          ...files.map((f) => el('span', { class: 'chip' }, f.name + (f.size ? ' · ' + kb(f.size) : ''))), el('small', { class: 'muted' }, 'Gli allegati si aprono dalla casella.')) : null));
    return d;
  }
  const kb = (n) => (n >= 1048576 ? (n / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  function replyBox(M) {
    const b = boxOf(P.sel.box); if (!b || !M.length) return null;
    if (b.status === 'errore') return el('div', { class: 'pst-reply' }, el('div', { class: 'pst-note bad' }, 'Per rispondere va ricollegata ' + b.email + '.'), btn('Vai a Caselle', () => switchTab('caselle'), 'sm'));
    const rev = M.slice().reverse();
    const lastIn = rev.find((m) => m.folder === 'inbox' && m.kind === 'normale') || rev.find((m) => m.folder === 'inbox');
    const base = lastIn || M[M.length - 1];
    const to = lastIn ? [lastIn.from_email] : (base.to_list || []).map((x) => x.email).filter(Boolean);
    if (!to.length) return null;
    const dk = P.sel.box + '|' + P.sel.key;
    const ta = el('textarea', { class: 'note pst-reply-t', rows: '5', maxlength: '20000', 'aria-label': 'La tua risposta',
      placeholder: lastIn ? 'Rispondi a ' + (lastIn.from_name || lastIn.from_email) + '…' : 'Scrivi un seguito a ' + to.join(', ') + '…' });
    ta.value = P.drafts[dk] || '';
    ta.addEventListener('input', () => { P.drafts[dk] = ta.value; });
    const err = el('p', { class: 'pst-err', hidden: true });
    const send = btn('Invia', async (e) => {
      const s = e.currentTarget;
      if (!ta.value.trim()) { ta.focus(); return; }
      s.disabled = true; s.textContent = 'Invio…'; err.hidden = true;
      try {
        await call('send', { box: P.sel.box, reply_id: base.id, to, text: ta.value });
        delete P.drafts[dk]; toast('Risposta inviata');
        await loadThread(P.sel.box, P.sel.key).catch(() => {}); paintDetail(); refreshList(true);
      } catch (x) { err.hidden = false; err.textContent = explain(x); s.disabled = false; s.textContent = 'Invia'; }
    }, 'primary');
    return el('div', { class: 'pst-reply' }, el('div', { class: 'pst-reply-h muted' }, 'Da ', el('b', null, b.from_name), ' <' + b.email + '> a ' + to.join(', ')), ta, err,
      el('div', { class: 'row' }, el('span', { class: 'muted grow pst-hint' }, 'La firma della casella e il testo a cui rispondi si aggiungono da soli.'), send));
  }

  // finestra a pagina intera o quasi; «sticky»: non si chiude toccando fuori (c'e' del testo da non perdere)
  function modal(label, cls, sticky) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape' && !sticky) close(); };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal shop-modal pst-modal ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
      el('div', { class: 'row pst-modal-h' }, el('h2', { class: 'grow' }, label), el('button', { class: 'btn sm ghost', type: 'button', onclick: () => close(), 'aria-label': 'Chiudi' }, '✕')));
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg && !sticky) close(); } }, box);
    document.body.append(bg);
    return { box, close };
  }
  const fld = (label, input, hint) => el('label', { class: 'fld pst-fld' }, el('span', null, label), input, hint ? el('small', { class: 'pst-help' }, hint) : null);
  const inp = (attrs) => el('input', Object.assign({ class: 'search' }, attrs));
  // campo password con il tasto per vederla (occhio), l'avviso per le maiuscole attive e per gli spazi all'inizio o alla fine (copiati per sbaglio)
  function pwField() {
    const input = inp({ type: 'password', autocomplete: 'new-password', maxlength: '300', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' });
    const tog = el('button', { class: 'pw-eye', type: 'button' });
    const icon = (on) => {
      const s = svgEl('svg', { viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
      (on ? ['M3 3l18 18', 'M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2', 'M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3', 'M9.9 9.9a3 3 0 0 0 4.2 4.2']
        : ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z']).forEach((d) => s.append(svgEl('path', { d })));
      return s;
    };
    const paint = () => { const on = input.type === 'text', t = on ? 'Nascondi la password' : 'Mostra la password'; tog.setAttribute('aria-pressed', String(on)); tog.setAttribute('aria-label', t); tog.title = t; rc(tog, icon(on)); };
    tog.addEventListener('mousedown', (e) => e.preventDefault());   // il cursore resta nel campo
    tog.addEventListener('click', (e) => { e.preventDefault(); input.type = input.type === 'password' ? 'text' : 'password'; paint(); input.focus(); });
    const note = el('small', { class: 'pw-note', hidden: true, 'aria-live': 'polite' });
    let caps = false;
    const paintNote = () => { const t = caps ? 'Hai le maiuscole attive.' : input.value !== input.value.trim() ? 'C\'è uno spazio all\'inizio o alla fine della password: controlla che ci vada.' : ''; note.hidden = !t; note.textContent = t; };
    const capsOf = (e) => { if (e.getModifierState) { caps = e.getModifierState('CapsLock'); paintNote(); } };
    input.addEventListener('keydown', capsOf); input.addEventListener('keyup', capsOf);
    input.addEventListener('input', paintNote); input.addEventListener('blur', () => { caps = false; paintNote(); });
    paint();
    return { input, box: el('div', { class: 'pw-box' }, input, tog), note };
  }

  function compose() {
    const ok = boxes().filter((b) => b.status !== 'errore');
    if (!ok.length) { toast('Prima ricollega una casella'); switchTab('caselle'); return; }
    const m = modal('Nuova email', 'pst-compose', true);
    const D = P.drafts.__new || (P.drafts.__new = { box: P.box && boxOf(P.box) && boxOf(P.box).status !== 'errore' ? P.box : ok[0].id, to: '', cc: '', subject: '', text: '' });
    const from = el('select', { 'aria-label': 'Da' }, ...ok.map((b) => el('option', { value: b.id, selected: D.box === b.id ? true : null }, b.from_name + ' · ' + b.email)));
    const to = inp({ type: 'text', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', placeholder: 'nome@esempio.it', value: D.to, 'aria-label': 'A' });
    const cc = inp({ type: 'text', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', placeholder: 'Facoltativo', value: D.cc, 'aria-label': 'Cc' });
    const subj = inp({ maxlength: '300', value: D.subject, 'aria-label': 'Oggetto' });
    const text = el('textarea', { class: 'note pst-compose-t', rows: '10', maxlength: '20000', 'aria-label': 'Testo' }); text.value = D.text;
    const ccRow = fld('Cc', cc); ccRow.hidden = !D.cc;
    const sync = () => { D.box = from.value; D.to = to.value; D.cc = cc.value; D.subject = subj.value; D.text = text.value; };
    [from, to, cc, subj, text].forEach((x) => x.addEventListener('input', sync));
    from.addEventListener('change', sync);
    const err = el('p', { class: 'pst-err', hidden: true });
    const send = btn('Invia', async (e) => {
      sync();
      const list = (s) => s.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const T = list(D.to), C = list(D.cc), bad = [...T, ...C].find((x) => !EMAIL1.test(x));
      const fail = (msg, f) => { err.hidden = false; err.textContent = msg; if (f) f.focus(); };
      if (!T.length) return fail('Scrivi a chi mandarla.', to);
      if (bad) return fail('«' + bad + '» non sembra un\'email.', to);
      if (!D.subject.trim()) return fail('Scrivi l\'oggetto.', subj);
      if (!D.text.trim()) return fail('Scrivi il testo.', text);
      const s = e.currentTarget; s.disabled = true; s.textContent = 'Invio…'; err.hidden = true;
      try {
        const r = await call('send', { box: D.box, to: T, cc: C, subject: D.subject, text: D.text });
        delete P.drafts.__new; m.close(); toast('Email inviata');
        if (P.tab === 'posta' && (P.view === 'inviate' || P.view === 'arrivo')) refreshList(true);
        return r;
      } catch (x) { fail(explain(x)); s.disabled = false; s.textContent = 'Invia'; }
    }, 'primary');
    m.box.append(fld('Da', from), fld('A', to, 'Più indirizzi separati da una virgola.'), ccRow, ccRow.hidden ? btn('Aggiungi Cc', (e) => { ccRow.hidden = false; e.currentTarget.remove(); cc.focus(); }, 'sm ghost pst-addcc') : null,
      fld('Oggetto', subj), fld('Testo', text, 'La firma della casella si aggiunge da sola in fondo.'), err,
      el('div', { class: 'row pst-modal-f' }, btn('Scarta', () => { delete P.drafts.__new; m.close(); }, 'ghost'), el('span', { class: 'grow' }), btn('Chiudi', () => m.close()), send));
    setTimeout(() => (D.to ? text : to).focus(), 30);
  }

  // ---------------------------------------------------------------- Caselle
  const hoursText = (b) => 'dalle ' + b.hour_from + ' alle ' + b.hour_to + (b.weekends ? ', tutti i giorni' : ', dal lunedì al venerdì');
  function caselleBody(err) {
    const F = P.flash;   // resta finche' non cambi scheda (la pagina si ridisegna quando arrivano i dati)
    const flash = F ? el('div', { class: 'mail-state ' + (F.ok ? 'ok' : 'bad') }, el('i'), el('span', null, F.text)) : null;
    if (!P.all) return pad(flash, err, err ? null : loading());
    const list = boxes();
    return pad(flash, err,
      list.length ? el('ul', { class: 'pst-boxes' }, ...list.map(boxRow)) : noBoxes(),
      el('section', { class: 'mail-sec pst-how' }, el('h2', null, 'Come funziona'),
        el('ul', null,
          el('li', null, 'La posta nuova si legge da sola ogni 2 minuti; con «Aggiorna» nella scheda Posta subito.'),
          el('li', null, 'Le campagne partono una email alla volta, ogni 1,5-4 minuti, solo nell\'orario della casella e fino al limite del giorno.'),
          el('li', null, 'Le password restano cifrate nel database e non tornano mai nel pannello.'),
          el('li', null, 'Muse risponde solo dalle caselle con «Muse può rispondere» acceso (in Cambia), e solo dopo il tuo ok sul testo esatto.'),
          el('li', null, 'Le risposte, le email tornate indietro e chi scrive «Disiscrivimi» si collegano da soli alle campagne.'))));
  }
  function boxRow(b) {
    const [st, cls] = BOX_ST[b.status] || [b.status, 'no'];
    const read = b.sync_error ? el('span', { class: 'pst-bad' }, 'Lettura non riuscita: ' + b.sync_error) : b.synced_at ? 'Posta letta ' + when(b.synced_at) + '.' : 'Prima lettura in corso.';
    return el('li', null,
      el('div', { class: 'pst-box-i' },
        el('div', { class: 'pst-box-t' }, boxDot(b.id), el('b', null, b.from_name), el('span', { class: 'muted' }, b.email), el('span', { class: 'pill ' + cls }, st), el('span', { class: 'chip' }, KIND[b.kind] || b.kind), b.muse_send ? el('span', { class: 'chip', title: 'Muse scrive le risposte e le manda solo dopo il tuo ok' }, 'Muse risponde') : null),
        el('small', null, n0(b.sent_24h) + ' di ' + n0(b.daily_limit) + ' email delle campagne nelle ultime 24 ore, ' + hoursText(b) + '.'),
        el('small', null, read),
        b.status === 'errore' && b.last_error ? el('small', { class: 'pst-bad' }, b.last_error) : null),
      el('div', { class: 'pst-box-a' },
        b.status === 'errore' ? btn('Ricollega', () => (b.kind === 'microsoft' ? msStart(b.daily_limit) : passwordModal(b)), 'sm primary')
          : btn(b.status === 'attiva' ? 'Metti in pausa' : 'Riprendi', async () => {
            try { await call('box_save', { id: b.id, status: b.status === 'attiva' ? 'in_pausa' : 'attiva' }); toast(b.status === 'attiva' ? 'In pausa: non parte e non si legge niente' : 'Ripresa'); await loadAll(); paintNow(); } catch (e) { toast(explain(e)); }
          }, 'sm'),
        btn('Cambia', () => editBox(b), 'sm'),
        btn('Scollega', () => removeBox(b), 'sm ghost pst-danger')));
  }
  const CONNECT = [['gmail', 'Gmail o Google Workspace'], ['hostinger', 'Hostinger'], ['aruba', 'Aruba'], ['microsoft', 'Microsoft 365, Outlook o Hotmail'], ['altro', 'Un altro provider']];
  const a = (text, href) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const HELP = {
    gmail: () => ['Non è la password solita di Gmail. Prima ', a('attiva la verifica in due passaggi', 'https://myaccount.google.com/signinoptions/two-step-verification'), ', poi ', a('crea una password per le app', 'https://myaccount.google.com/apppasswords'), ' con un nome qualsiasi e incolla qui le 16 lettere.'],
    hostinger: () => ['La password della casella email, la stessa della webmail di Hostinger. Non è la password del tuo account Hostinger.'],
    aruba: () => ['La password della casella, la stessa della webmail di Aruba. Non è la password dell\'area clienti.'],
    altro: () => ['La password della casella. I server li trovi nelle istruzioni del provider: posta in arrivo IMAP (porta 993) e posta in uscita SMTP (porta 465).'],
  };
  async function msStart(daily) {
    try { const r = await call('ms_start', { daily_limit: daily || 40 }); if (!/^https:\/\/login\.microsoftonline\.com\//.test(String(r && r.url))) throw { code: 'posta', message: 'Il collegamento con Microsoft non è partito: riprova.' }; location.href = r.url; } catch (e) { toast(explain(e)); throw e; }
  }
  function connectModal() {
    const m = modal('Collega una casella', 'pst-conn', true);
    const kind = el('select', { 'aria-label': 'Tipo di casella' }, ...CONNECT.map(([k, l]) => el('option', { value: k }, l)));
    const name = inp({ value: (ME && ME.name) || '', maxlength: '80', autocomplete: 'off', placeholder: 'Mario Rossi' });
    const email = inp({ type: 'email', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', maxlength: '200', placeholder: 'nome@tuodominio.it' });
    const PW = pwField(), pw = PW.input;
    const imap = inp({ autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', placeholder: 'imap.tuoprovider.it' });
    const smtp = inp({ autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', placeholder: 'smtp.tuoprovider.it' });
    const user = inp({ autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off', placeholder: 'Lascia vuoto se è l\'email' });
    const daily = inp({ type: 'number', min: '1', max: '500', value: '40', inputmode: 'numeric' });
    const help = el('small', { class: 'pst-help' });
    const pwRow = el('label', { class: 'fld pst-fld' }, el('span', null, 'Password'), PW.box, PW.note, help);
    const found = el('small', { class: 'pst-found', hidden: true, 'aria-live': 'polite' });
    const nameRow = fld('Nome che vedono i destinatari', name), emailRow = el('label', { class: 'fld pst-fld' }, el('span', null, 'Email'), email, found);
    const adv = el('div', { class: 'fgrid two' }, fld('Server posta in arrivo (IMAP)', imap), fld('Server posta in uscita (SMTP)', smtp));
    const userRow = fld('Utente, se diverso dall\'email', user);
    const msNote = el('p', { class: 'muted pst-ms' }, 'Si apre la pagina di Microsoft: entri con l\'account della casella e accetti. Poi torni qui con la casella collegata. Nome e indirizzo li prende da Microsoft.');
    const err = el('p', { class: 'pst-err', hidden: true });
    const go = el('button', { class: 'btn primary', type: 'submit' }, 'Collega la casella');
    const setKind = () => {
      const k = kind.value, ms = k === 'microsoft';
      [nameRow, emailRow, pwRow].forEach((x) => { x.hidden = ms; });
      adv.hidden = k !== 'altro'; userRow.hidden = k !== 'altro'; msNote.hidden = !ms;
      pwRow.firstChild.textContent = k === 'gmail' ? 'Password per le app' : 'Password';
      rc(help, ...(HELP[k] ? HELP[k]() : []));
      go.textContent = ms ? 'Collega con Microsoft' : 'Collega la casella';
      err.hidden = true;
    };
    kind.addEventListener('change', setKind);
    // dall'email il tipo di casella giusto (record MX del dominio: noonframe.com -> Hostinger); Microsoft solo come proposta, perche' cambia la finestra
    let lastDom = '', dt = null;
    const kindName = (k) => (CONNECT.find((x) => x[0] === k) || [])[1] || '';
    const detect = async () => {
      const em = email.value.trim().toLowerCase(), dom = em.split('@')[1] || '';
      if (!EMAIL1.test(em) || dom === lastDom || kind.value === 'microsoft') return;
      lastDom = dom;
      let r = null; try { r = await call('detect', { email: em }); } catch (e) { return; }
      if (!r || (email.value.trim().toLowerCase().split('@')[1] || '') !== dom) return;
      if (!r.kind) { found.hidden = true; return; }
      if (r.kind === 'microsoft') { found.hidden = false; rc(found, dom + ' usa Microsoft. ', btn('Collega con Microsoft', () => { kind.value = 'microsoft'; setKind(); }, 'sm')); return; }
      const was = kind.value;
      if (r.kind === 'altro' && r.imap_host) { if (!imap.value.trim()) imap.value = r.imap_host; if (!smtp.value.trim()) smtp.value = r.smtp_host; }
      if (was !== r.kind) { kind.value = r.kind; setKind(); }
      found.hidden = false;
      rc(found, r.provider ? dom + ' usa ' + r.provider + ': ho già scritto i server.' : was !== r.kind ? dom + ' usa ' + kindName(r.kind) + ': ho scelto ' + kindName(r.kind) + ' per te.' : dom + ' usa ' + kindName(r.kind) + '.');
    };
    email.addEventListener('input', () => { clearTimeout(dt); dt = setTimeout(detect, 700); });
    email.addEventListener('change', () => { clearTimeout(dt); detect(); });
    const form = el('form', { class: 'pst-form', novalidate: true },
      el('p', { class: 'muted pst-lead' }, 'Leggi e rispondi alle email da qui; le campagne partono da questa casella, a tuo nome.'),
      fld('Tipo di casella', kind), msNote, nameRow, emailRow, pwRow, adv, userRow,
      fld('Email delle campagne al giorno, al massimo', daily, 'Per una casella mai usata per le campagne parti da 20-30 e sali piano, 10-20 in più a settimana.'),
      el('p', { class: 'muted pst-hint' }, 'La password resta cifrata nel database e non torna mai nel pannello.'),
      err, el('div', { class: 'row pst-modal-f' }, el('span', { class: 'grow' }), btn('Annulla', () => m.close()), go));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); err.hidden = true;
      const fail = (msg, f) => { err.hidden = false; err.textContent = msg; if (f) f.focus(); };
      const n = Math.round(+daily.value || 0);
      if (n < 1 || n > 500) return fail('Le email al giorno vanno da 1 a 500.', daily);
      if (kind.value === 'microsoft') { go.disabled = true; go.textContent = 'Apro Microsoft…'; try { await msStart(n); } catch (x) { fail(explain(x)); go.disabled = false; go.textContent = 'Collega con Microsoft'; } return; }
      const em = email.value.trim().toLowerCase();
      if (!name.value.trim()) return fail('Scrivi il nome che vedono i destinatari.', name);
      if (!EMAIL1.test(em)) return fail('Scrivi un\'email valida.', email);
      if (!pw.value) return fail(kind.value === 'gmail' ? 'Scrivi la password per le app.' : 'Scrivi la password della casella.', pw);
      if (kind.value === 'altro' && (!imap.value.trim() || !smtp.value.trim())) return fail('Scrivi i due server della casella.', imap.value.trim() ? smtp : imap);
      go.disabled = true; go.textContent = 'Controllo la casella…';
      try {
        const r = await call('connect', { kind: kind.value, from_name: name.value.trim(), email: em, password: pw.value, imap_host: imap.value.trim(), smtp_host: smtp.value.trim(), username: user.value.trim(), daily_limit: n });
        pw.value = ''; m.close(); toast('Casella collegata: leggo la posta');
        await loadAll().catch(() => {}); paintNow();
        call('sync', { box: r.id }).then(() => Promise.all([loadAll(), P.threads ? loadThreads() : null])).then(paintNow, () => {});
      } catch (x) { fail(explain(x), /password/i.test(explain(x)) ? pw : null); go.disabled = false; go.textContent = 'Collega la casella'; }
    });
    m.box.append(form);
    setKind();
    setTimeout(() => kind.focus(), 30);
  }
  function passwordModal(b) {
    const m = modal('Ricollega ' + b.email, 'pst-conn', true);
    const PW = pwField(), pw = PW.input;
    const err = el('p', { class: 'pst-err', hidden: true });
    const go = el('button', { class: 'btn primary', type: 'submit' }, 'Ricollega');
    const form = el('form', { class: 'pst-form', novalidate: true },
      b.last_error ? el('div', { class: 'pst-note bad' }, b.last_error) : null,
      el('label', { class: 'fld pst-fld' }, el('span', null, b.kind === 'gmail' ? 'Password per le app' : 'Password'), PW.box, PW.note, el('small', { class: 'pst-help' }, ...(HELP[b.kind] || HELP.altro)())),
      err, el('div', { class: 'row pst-modal-f' }, el('span', { class: 'grow' }), btn('Annulla', () => m.close()), go));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pw.value) { pw.focus(); return; }
      go.disabled = true; go.textContent = 'Controllo la casella…'; err.hidden = true;
      try { await call('box_password', { id: b.id, password: pw.value }); pw.value = ''; m.close(); toast('Casella ricollegata'); await loadAll(); paintNow(); }
      catch (x) { err.hidden = false; err.textContent = explain(x); go.disabled = false; go.textContent = 'Ricollega'; }
    });
    m.box.append(form);
    setTimeout(() => pw.focus(), 30);
  }
  function editBox(b) {
    const m = modal('Cambia ' + b.email, 'pst-conn');
    const name = inp({ value: b.from_name, maxlength: '80' });
    const daily = inp({ type: 'number', min: '1', max: '500', value: String(b.daily_limit), inputmode: 'numeric' });
    const hours = (from, to, v) => el('select', null, ...Array.from({ length: to - from + 1 }, (_, i) => el('option', { value: from + i, selected: from + i === v ? true : null }, (from + i) + ':00')));
    const hf = hours(0, 23, b.hour_from), ht = hours(1, 24, b.hour_to);
    let we = !!b.weekends;
    const weB = el('button', { class: 'tgl pst-tgl', type: 'button', role: 'switch', 'aria-checked': String(we), onclick: () => { we = !we; weB.setAttribute('aria-checked', String(we)); } },
      el('span', null, 'Anche sabato e domenica', el('small', null, 'Le email di lavoro di solito rendono meglio nei giorni feriali.')), el('i'));
    // Muse (13 dic 2026, fase 2): scrive la bozza, la legge a Emanuele e la manda solo dopo il suo ok sul testo esatto. Spento di base.
    let mu = !!b.muse_send;
    const muB = el('button', { class: 'tgl pst-tgl', type: 'button', role: 'switch', 'aria-checked': String(mu), onclick: () => { mu = !mu; muB.setAttribute('aria-checked', String(mu)); } },
      el('span', null, 'Muse può rispondere da questa casella', el('small', null, 'Scrive la bozza, te la legge e la manda solo dopo il tuo ok sul testo esatto. Mai da sola, al massimo 10 al giorno.')), el('i'));
    const err = el('p', { class: 'pst-err', hidden: true });
    const save = btn('Salva', async (e) => {
      const n = Math.round(+daily.value || 0);
      const fail = (msg) => { err.hidden = false; err.textContent = msg; };
      if (!name.value.trim()) return fail('Scrivi il nome che vedono i destinatari.');
      if (n < 1 || n > 500) return fail('Le email al giorno vanno da 1 a 500.');
      if (+ht.value <= +hf.value) return fail('L\'ora di fine deve venire dopo quella d\'inizio.');
      e.currentTarget.disabled = true;
      try { await call('box_save', { id: b.id, from_name: name.value.trim(), daily_limit: n, hour_from: +hf.value, hour_to: +ht.value, weekends: we, muse_send: mu }); m.close(); toast(mu !== !!b.muse_send ? (mu ? 'Salvato: Muse può rispondere, sempre dopo il tuo ok' : 'Salvato: Muse non risponde più da questa casella') : 'Salvato'); await loadAll(); paintNow(); }
      catch (x) { fail(explain(x)); e.currentTarget.disabled = false; }
    }, 'primary');
    m.box.append(fld('Nome che vedono i destinatari', name), fld('Email delle campagne al giorno, al massimo', daily, 'Sali piano: 10-20 in più a settimana, guardando le risposte.'),
      el('div', { class: 'fgrid two' }, fld('Le campagne partono dalle', hf), fld('alle', ht)), weB, muB, err,
      el('div', { class: 'row pst-modal-f' }, el('span', { class: 'grow' }), btn('Annulla', () => m.close()), save));
  }
  function removeBox(b) {
    const m = modal('Scollegare ' + b.email + '?', 'pst-conn');
    m.box.append(el('p', { class: 'muted' }, 'Le email lette da questa casella spariscono dal pannello (nella casella resta tutto) e le campagne che la usano si mettono in pausa. Per usarla di nuovo va ricollegata con la password.'),
      el('div', { class: 'row pst-modal-f' }, el('span', { class: 'grow' }), btn('Annulla', () => m.close()), btn('Scollega', async (e) => {
        e.currentTarget.disabled = true;
        try { await call('box_remove', { id: b.id }); m.close(); toast('Casella scollegata'); if (P.sel && P.sel.box === b.id) { P.sel = null; P.thread = null; } if (P.box === b.id) P.box = ''; P.threads = null; delete P.sig[b.id]; delete P.sigDrafts[b.id]; await loadAll(); paintNow(); }
        catch (x) { toast(explain(x)); e.currentTarget.disabled = false; }
      }, 'bad')));
  }

  // ---------------------------------------------------------------- Firma: una per casella, tutta personalizzabile
  // Dic 2026, Emanuele: «per ogni casella posso fare una firma diversa con logo diverso… personalizzarla a pieno». In alto le caselle
  // (ognuna ha la sua firma), sotto le scelte, a destra l'anteprima. L'email vera la disegna la funzione (html.ts, sigHtml) con gli
  // stessi valori: se cambi l'una, cambia l'altra. Le modifiche non salvate restano per ogni casella (P.sigDrafts) finché non salvi
  // o le annulli, anche passando a un'altra casella.
  const phoneText = (p) => { const d = String(p || '').replace(/[^\d+]/g, ''); const x = d.match(/^\+39(\d{3})(\d{3})(\d{3,4})$/); return x ? '+39 ' + x[1] + ' ' + x[2] + ' ' + x[3] : d; };
  const siteText = (s) => String(s || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  function normPhone(v) { let d = String(v || '').replace(/[\s.\-/()]/g, ''); if (!d) return ''; if (d.startsWith('00')) d = '+' + d.slice(2); if (/^3\d{8,9}$/.test(d)) d = '+39' + d; return /^\+[1-9]\d{6,14}$/.test(d) ? d : null; }
  function normSite(v) { let s = String(v || '').trim(); if (!s) return ''; s = s.replace(/^http:\/\//i, 'https://'); if (!/^https:\/\//i.test(s)) s = 'https://' + s; try { const u = new URL(s); return u.hostname.includes('.') ? u.href.replace(/\/$/, '') : null; } catch (e) { return null; } }
  // una riga del testo in fondo: «Nome (indirizzo)» diventa un link sul nome, «Disiscrizione» il link per disiscriversi (come nella funzione)
  const SEP = '·|:,–—';
  const LABEL_RE = new RegExp('(^|[' + SEP + ']\\s*)([^' + SEP + '()\\n]+?)\\s*\\(((?:https?:\\/\\/|www\\.)?[a-z0-9-]+(?:\\.[a-z0-9-]+)+(?:\\/[^\\s()]*)?)\\)', 'gi');
  const UNSUB_RE = /(^|[^\p{L}])(disiscrizione|disiscriviti)(?![\p{L}(])/giu;
  function richNodes(line) {
    const keep = [], put = (node) => '\x00' + (keep.push(node) - 1) + '\x00';
    let t = String(line).replace(LABEL_RE, (_m, pre, label, url) => { const u = safeUrl(/^https?:\/\//i.test(url) ? url : 'https://' + url); return pre + put(u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, label.trim()) : label.trim()); });
    t = t.replace(UNSUB_RE, (_m, pre, w) => pre + put(el('u', { title: 'Diventa il link per disiscriversi' }, w)));
    const out = [];
    t.split(/\x00(\d+)\x00/).forEach((part, i) => { if (i % 2) out.push(keep[+part]); else if (part) out.push(...linkify(part)); });
    return out;
  }
  // scelte (le stesse di html.ts): caratteri che ci sono su tutti i computer e telefoni
  const SIG_FONTS = [['arial', 'Arial', 'Arial,Helvetica,sans-serif'], ['helvetica', 'Helvetica', "'Helvetica Neue',Helvetica,Arial,sans-serif"], ['verdana', 'Verdana', 'Verdana,Geneva,sans-serif'],
    ['tahoma', 'Tahoma', 'Tahoma,Verdana,sans-serif'], ['trebuchet', 'Trebuchet', "'Trebuchet MS',Arial,sans-serif"], ['georgia', 'Georgia', "Georgia,'Times New Roman',serif"], ['times', 'Times New Roman', "'Times New Roman',Times,serif"]];
  const SIG_SIZES = { s: [13, 12, 11], m: [14, 13, 11.5], l: [16, 14, 12] };
  const SIG_LAYOUTS = [['left', 'Logo a sinistra'], ['top', 'Logo sopra'], ['line', 'Con una linea'], ['right', 'Logo a destra']];
  const SIG_SHAPES = [['square', 'Originale'], ['rounded', 'Angoli tondi'], ['round', 'Rotondo']];
  const SIG_COLORS = ['#0049AF', '#111111', '#2563EB', '#0F766E', '#15803D', '#B45309', '#C2410C', '#BE123C', '#DB2777', '#7C3AED'];
  const SOCIALS = [['instagram', 'Instagram', 'instagram.com/'], ['tiktok', 'TikTok', 'tiktok.com/@'], ['youtube', 'YouTube', 'youtube.com/@'], ['linkedin', 'LinkedIn', 'linkedin.com/in/'],
    ['x', 'X', 'x.com/'], ['facebook', 'Facebook', 'facebook.com/'], ['threads', 'Threads', 'threads.net/@'], ['whatsapp', 'WhatsApp', 'wa.me/'], ['altro', 'Altro link', '']];
  const HEX6 = /^#[0-9a-f]{6}$/i;
  const SIG0 = { name: '', role: '', company: '', phone: '', show_phone: false, site: '', show_logo: true, footer: '', logo_w: 48, logo_h: 48,
    layout: 'left', color: '#0049AF', font: 'arial', size: 'm', logo_shape: 'square', divider: false, show_email: false, address: '', socials: [], cta_text: '', cta_url: '' };
  const light = (hex) => { const n = parseInt(String(hex).slice(1), 16); return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170; };
  const sigHas = (V) => !!(V && (V.name || V.company || V.footer || V.role || V.site || V.address || (V.show_phone && V.phone) || (V.socials || []).some((x) => x && x.url) || (V.cta_text && V.cta_url)));
  const socialName = (k) => (k === 'altro' ? 'un link' : (SOCIALS.find((z) => z[0] === k) || [0, 'un social'])[1]);
  const socialLabel = (x) => (x.kind !== 'altro' && SOCIALS.some((z) => z[0] === x.kind) ? socialName(x.kind) : String(x.url || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0]);
  // «@nome» o «nome» diventa l'indirizzo del social, per WhatsApp anche il numero; un indirizzo resta com'è
  function socialUrl(kind, v) {
    let s = String(v || '').trim(); if (!s) return '';
    const S1 = SOCIALS.find((z) => z[0] === kind);
    if (kind === 'whatsapp' && /^[+\d][\d\s.\-()]{6,}$/.test(s)) { const d = normPhone(s); return d ? 'https://wa.me/' + d.slice(1) : null; }
    if (S1 && S1[2] && (/^@[\w.\-]{1,60}$/.test(s) || /^[\w\-]{1,60}$/.test(s))) s = S1[2] + s.replace(/^@/, '');
    return normSite(s);
  }
  const sigVal = (s) => {
    const V = Object.assign({}, SIG0, s || {});
    V.socials = (Array.isArray(V.socials) ? V.socials : []).map((x) => ({ kind: (x && x.kind) || 'altro', url: (x && x.url) || '' }));
    if (!HEX6.test(V.color)) V.color = SIG0.color;
    return V;
  };
  // la firma come la vede chi riceve l'email (stessi colori, misure e impaginazione di sigHtml in html.ts)
  function sigNodes(V, logo, email) {
    if (!sigHas(V)) return el('p', { class: 'pst-sig-none' }, 'Firma vuota: scrivi almeno il nome.');
    const color = HEX6.test(V.color || '') ? V.color : SIG0.color;
    const font = (SIG_FONTS.find((f) => f[0] === V.font) || SIG_FONTS[0])[2];
    const [z1, z2, z3] = SIG_SIZES[V.size] || SIG_SIZES.m;
    const lk = 'color:' + color + ';text-decoration:none';
    const a = (href, text, st) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', style: st || lk }, text);
    const rows = [];
    if (V.name) rows.push(el('b', { style: 'font-size:' + z1 + 'px;color:#1f1f1f' }, V.name));
    if (V.role) rows.push(V.role);
    if (V.company) rows.push(V.company);
    if (V.show_phone && V.phone) { const p = normPhone(V.phone); rows.push(p ? a('tel:' + p, phoneText(p), 'color:#5a5f68;text-decoration:none') : V.phone); }
    if (V.show_email && email) rows.push(a('mailto:' + email, email));
    if (V.site) { const s = normSite(V.site); rows.push(s ? a(s, siteText(s)) : V.site); }
    if (V.address) rows.push(V.address);
    const soc = (V.socials || []).map((x) => ({ kind: x.kind, url: socialUrl(x.kind, x.url) })).filter((x) => x.url).slice(0, 8);
    if (soc.length) rows.push(el('span', null, ...soc.flatMap((x, i) => [i ? el('span', { style: 'color:#c4c7cc' }, ' · ') : null, a(x.url, socialLabel(x))])));
    const ctaU = V.cta_text ? normSite(V.cta_url) : '';
    const cta = V.cta_text && ctaU ? el('div', { style: 'margin:10px 0 0' }, el('a', { href: ctaU, target: '_blank', rel: 'noopener noreferrer',
      style: 'display:inline-block;padding:8px 16px;border-radius:999px;background:' + color + ';font-family:' + font + ';font-size:' + z2 + 'px;font-weight:bold;line-height:1.2;color:' + (light(color) ? '#111111' : '#ffffff') + ';text-decoration:none' }, V.cta_text)) : null;
    const w = Math.min(240, Math.max(1, +V.logo_w || 48)), h = Math.min(96, Math.max(1, +V.logo_h || 48));
    const rad = V.logo_shape === 'round' ? '50%' : V.logo_shape === 'rounded' ? '8px' : '0';
    const img = V.show_logo && logo ? el('img', { src: 'data:image/png;base64,' + logo, width: String(w), height: String(h), alt: '', style: 'display:block;width:' + w + 'px;height:' + h + 'px;border-radius:' + rad }) : null;
    const tx = rows.length || cta ? el('div', { style: 'min-width:0' }, rows.length ? el('div', { style: 'font-family:' + font + ';font-size:' + z2 + 'px;line-height:1.5;color:#5a5f68' }, ...rows.flatMap((r, i) => [i ? el('br') : null, r])) : null, cta) : null;
    const lay = SIG_LAYOUTS.some((x) => x[0] === V.layout) ? V.layout : 'left';
    const flex = (...k) => el('div', { style: 'display:flex;align-items:flex-start;gap:14px' }, ...k);
    const pic = () => el('div', { style: 'flex:none;padding-top:2px' }, img);
    let block;
    if (lay === 'line') block = flex(img ? pic() : null, tx ? el('div', { style: 'min-width:0;border-left:2px solid ' + color + ';padding-left:14px' }, tx) : null);
    else if (lay === 'top') block = el('div', null, img ? el('div', { style: 'margin:0 0 10px' }, img) : null, tx);
    else if (img && tx) block = lay === 'right' ? flex(tx, pic()) : flex(pic(), tx);
    else block = img || tx;
    const lines = String(V.footer || '').trim().split(/\n+/).filter((l) => l.trim());
    const legal = lines.length ? el('p', { class: 'pst-esig-legal', style: 'margin:12px 0 0;font-family:' + font + ';font-size:' + z3 + 'px;line-height:1.55;color:#8a8a8a' },
      ...lines.flatMap((l, i) => [i ? el('br') : null, ...richNodes(l)]).filter(Boolean)) : null;
    return el('div', { class: 'pst-esig', style: V.divider ? 'margin:18px 0 0;padding:14px 0 0;border-top:1px solid #e3e5e8' : 'margin:18px 0 0' }, block, legal);
  }
  // rimpicciolisce il logo senza deformarlo (al massimo 480×192, cioè 240×96 nella firma) e lo rifà in PNG, sotto i 100 KB;
  // nella firma parte a 160×48 al massimo, poi si ingrandisce con «Grandezza»
  function shrinkLogo(file) {
    // letta come data: (la CSP del pannello non ammette i blob: per le immagini)
    return new Promise((ok, ko) => {
      if (file.size > 8 * 1024 * 1024) { ko(new Error('L\'immagine è troppo grande: massimo 8 MB.')); return; }
      const img = new Image(), rd = new FileReader();
      img.onload = () => {
        const nw = img.naturalWidth, nh = img.naturalHeight;
        const dk = Math.min(1, 160 / nw, 48 / nh);
        for (const s of [1, 0.75, 0.5, 0.35]) {
          const k = Math.min(1, 480 / nw, 192 / nh) * s;
          const w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          const b64 = c.toDataURL('image/png').split(',')[1] || '';
          if (b64.length * 0.75 <= 100 * 1024) return ok({ b64, w: Math.max(1, Math.round(nw * dk)), h: Math.max(1, Math.round(nh * dk)) });
        }
        ko(new Error('Il logo è troppo pesante anche rimpicciolito: prova con un PNG più semplice.'));
      };
      const bad = () => ko(new Error('Non riesco a leggere l\'immagine: prova con un PNG o un JPG.'));
      img.onerror = bad; rd.onerror = bad;
      rd.onload = () => { img.src = String(rd.result || ''); };
      rd.readAsDataURL(file);
    });
  }
  // per il logo rotondo: tiene il quadrato centrale dell'immagine
  function cropSquare(b64) {
    return new Promise((ok, ko) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = s; c.height = s;
        c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, s, s);
        ok(c.toDataURL('image/png').split(',')[1] || '');
      };
      img.onerror = () => ko(new Error('Non riesco a ritagliare il logo: ricaricalo.'));
      img.src = 'data:image/png;base64,' + b64;
    });
  }
  // le caselle in alto: ognuna con la sua firma
  function sigCards(cur) {
    return el('div', { class: 'pst-sigboxes', role: 'radiogroup', 'aria-label': 'Firma di quale casella' },
      ...boxes().map((x) => {
        const d = P.sigDrafts[x.id], s = (P.sig[x.id] && P.sig[x.id].sig) || x.sig || {};
        const st = d && d.dirty ? ['Modifiche non salvate', 'pst-wait'] : sigHas(sigVal(s)) ? ['Firma pronta', 'pst-ok'] : ['Ancora senza firma', 'muted'];
        return el('button', { type: 'button', class: 'pst-sigbox', role: 'radio', 'aria-checked': String(x.id === cur.id), onclick: () => pickSigBox(x.id) },
          boxDot(x.id), el('span', { class: 'pst-sigbox-t' }, el('b', null, x.from_name || x.email), el('small', null, x.email), el('small', { class: st[1] }, st[0])));
      }),
      el('button', { type: 'button', class: 'pst-sigbox add', onclick: () => { P.tab = 'caselle'; paintNow(); connectModal(); } },
        el('span', { class: 'pst-sigbox-p', 'aria-hidden': 'true' }, '＋'), el('span', { class: 'pst-sigbox-t' }, el('b', null, 'Un\'altra casella'), el('small', null, 'Avrà la sua firma'))));
  }
  function pickSigBox(id) {
    if (P.sigBox === id) return;
    P.sigBox = id; paintNow();
    loadSig(false).then(paintNow, (e) => toast(explain(e)));
  }
  function firmaBody(err) {
    if (!P.all) return pad(err, err ? null : loading());
    if (!boxes().length) return pad(err, noBoxes('Ogni casella ha la sua firma, in fondo alle sue email: prima collegane una.'));
    const b = boxOf(P.sigBox) || boxes()[0];
    let cards = sigCards(b);
    const S0 = P.sig[b.id];
    if (!S0) return pad(err, cards, loading());
    const D = P.sigDrafts[b.id] || (P.sigDrafts[b.id] = { V: sigVal(S0.sig), logo: S0.logo, logoNew: undefined, dirty: false, ctaOn: !!(S0.sig && (S0.sig.cta_text || S0.sig.cta_url)) });
    const V = D.V;
    const view = () => (D.ctaOn ? V : Object.assign({}, V, { cta_text: '', cta_url: '' }));
    const prev = el('div');
    const paintPrev = () => rc(prev, sigNodes(view(), D.logo, b.email));
    const saved = el('span', { class: 'muted pst-saved', 'aria-live': 'polite' }, D.dirty ? 'Modifiche non salvate' : '');
    const undo = btn('Annulla le modifiche', () => { delete P.sigDrafts[b.id]; paintNow(); }, 'ghost');
    undo.hidden = !D.dirty;
    const change = () => {
      paintPrev();
      if (!D.dirty) { D.dirty = true; saved.textContent = 'Modifiche non salvate'; undo.hidden = false; bar.classList.add('dirty'); const n = sigCards(b); cards.replaceWith(n); cards = n; }
    };
    const sec = (title, ...kids) => el('section', { class: 'pst-fs' }, el('h3', null, title), ...kids);
    const grp = (label, ...kids) => el('div', { class: 'fld pst-fld' }, el('span', null, label), ...kids);
    const field = (k, label, attrs, hint) => {
      const i = attrs && attrs.rows ? el('textarea', Object.assign({ class: 'note' }, attrs)) : inp(attrs || {});
      i.value = k === 'phone' ? (normPhone(V.phone) ? phoneText(normPhone(V.phone)) : V.phone || '') : k === 'site' ? siteText(V.site) : (V[k] || '');
      i.addEventListener('input', () => { V[k] = i.value; change(); });
      return fld(label, i, hint);
    };
    const tgl = (key, label, after) => {
      const t = el('button', { class: 'tgl pst-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!V[key]),
        onclick: () => { V[key] = !V[key]; t.setAttribute('aria-checked', String(V[key])); if (after) after(V[key]); change(); } }, el('span', null, label), el('i'));
      return t;
    };
    const seg = (key, opts, label, before) => {
      const box = el('div', { class: 'seg pst-seg', role: 'radiogroup', 'aria-label': label });
      const paint = () => rc(box, ...opts.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(V[key] === k), 'aria-pressed': String(V[key] === k),
        onclick: async () => { if (V[key] === k) return; if (before && !(await before(k))) return; V[key] = k; paint(); change(); } }, l)));
      paint(); return box;
    };
    // aspetto: impaginazione, colore, carattere, grandezza, linea
    const lays = el('div', { class: 'pst-lays', role: 'radiogroup', 'aria-label': 'Impaginazione' });
    const paintLays = () => rc(lays, ...SIG_LAYOUTS.map(([k, l]) => el('button', { type: 'button', role: 'radio', class: 'pst-lay', 'aria-checked': String(V.layout === k),
      onclick: () => { if (V.layout === k) return; V.layout = k; paintLays(); change(); } },
      el('span', { class: 'pst-lay-pic ' + k, 'aria-hidden': 'true' }, el('i', { class: 'lg' }), el('span', { class: 'tx' }, el('i'), el('i'), el('i'))), el('span', null, l))));
    const cols = el('div', { class: 'pst-cols', role: 'radiogroup', 'aria-label': 'Colore' });
    const colNote = el('small', { class: 'pst-help pst-colnote' });
    const picker = el('input', { type: 'color', class: 'pst-colin', value: V.color.toLowerCase(), 'aria-label': 'Scegli un altro colore' });
    const more = el('label', { class: 'pst-sw more', title: 'Un altro colore' }, picker);
    const paintCols = () => {
      const c = V.color.toUpperCase(), custom = !SIG_COLORS.includes(c);
      rc(cols, ...SIG_COLORS.map((x) => el('button', { type: 'button', role: 'radio', class: 'pst-sw', style: '--c:' + x, 'aria-checked': String(c === x), 'aria-label': 'Colore ' + x, title: x,
        onclick: () => { V.color = x; picker.value = x.toLowerCase(); paintCols(); change(); } })), more);
      more.classList.toggle('on', custom); more.style.setProperty('--c', c);
      colNote.textContent = light(c) ? 'Colore molto chiaro: su sfondo bianco i link e il pulsante si leggono poco.' : ''; colNote.hidden = !colNote.textContent;
    };
    picker.addEventListener('input', () => { V.color = picker.value.toUpperCase(); paintCols(); change(); });
    const fontSel = el('select', { 'aria-label': 'Carattere' }, ...SIG_FONTS.map(([k, l]) => el('option', { value: k, selected: V.font === k ? true : null }, l)));
    fontSel.addEventListener('change', () => { V.font = fontSel.value; change(); });
    // logo o foto: carica, forma, grandezza
    const logoBox = el('div', { class: 'pst-logo' });
    const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'pst-file', 'aria-label': 'Logo' });
    const upB = el('button', { class: 'btn sm', type: 'button', onclick: () => file.click() });
    const rmB = btn('Togli', () => { D.logo = null; D.logoNew = null; paintLogo(); change(); }, 'sm ghost');
    const logoMsg = el('small', { class: 'pst-help' }, 'PNG, JPG o WEBP. Lo rimpicciolisco io: meglio con lo sfondo trasparente.');
    const sizeIn = el('input', { type: 'range', min: '20', max: '96', step: '1', class: 'pst-rangein', 'aria-label': 'Grandezza del logo' });
    const sizeV = el('span', { class: 'muted' });
    const setH = (h) => { const r = V.logo_w && V.logo_h ? V.logo_w / V.logo_h : 1; let H = Math.max(20, Math.min(96, Math.round(h))), W = Math.round(H * r); if (W > 240) { W = 240; H = Math.max(1, Math.round(240 / r)); } V.logo_w = W; V.logo_h = H; };
    sizeIn.addEventListener('input', () => { setH(+sizeIn.value); sizeV.textContent = V.logo_w + ' × ' + V.logo_h + ' px'; change(); });
    const shapeSeg = seg('logo_shape', SIG_SHAPES, 'Forma del logo', async (k) => {
      if (k !== 'round' || !D.logo || V.logo_w === V.logo_h) return true;
      try { D.logo = D.logoNew = await cropSquare(D.logo); V.logo_w = V.logo_h = Math.min(V.logo_w, V.logo_h); paintLogo(); logoMsg.textContent = 'Ho tenuto il centro dell\'immagine per farlo rotondo. Per tornare all\'originale ricaricala.'; return true; }
      catch (x) { logoMsg.textContent = x.message; return false; }
    });
    const logoOpts = el('div', { class: 'fgrid two pst-logo-opts' }, grp('Forma', shapeSeg), el('label', { class: 'fld pst-fld pst-range' }, el('span', null, 'Grandezza ', sizeV), sizeIn));
    const paintLogo = () => {
      rc(logoBox, D.logo ? el('img', { src: 'data:image/png;base64,' + D.logo, alt: 'Logo' }) : el('span', null, 'Logo'));
      logoBox.classList.toggle('empty', !D.logo); upB.textContent = D.logo ? 'Cambia' : 'Carica'; rmB.hidden = !D.logo; logoOpts.hidden = !D.logo;
      sizeIn.value = String(V.logo_h); sizeV.textContent = V.logo_w + ' × ' + V.logo_h + ' px';
    };
    const logoSub = el('div', { class: 'pst-sub' }, el('div', { class: 'pst-logo-row' }, logoBox, el('div', { class: 'row' }, upB, rmB, file)), logoMsg, logoOpts);
    const logoT = tgl('show_logo', 'Logo o foto in firma', (on) => { logoSub.hidden = !on; });
    logoSub.hidden = !V.show_logo;
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { logoMsg.textContent = 'Va bene un PNG, un JPG o un WEBP.'; return; }
      if (f.size > 5 * 1024 * 1024) { logoMsg.textContent = 'L\'immagine è troppo grande: massimo 5 MB.'; return; }
      try {
        const r = await shrinkLogo(f); let b64 = r.b64, w = r.w, h = r.h;
        if (V.logo_shape === 'round' && w !== h) { b64 = await cropSquare(b64); w = h = Math.min(w, h); }
        D.logo = D.logoNew = b64; V.logo_w = w; V.logo_h = h;
        if (!V.show_logo) { V.show_logo = true; logoT.setAttribute('aria-checked', 'true'); logoSub.hidden = false; }
        paintLogo(); change(); logoMsg.textContent = 'Pronto: ricordati di salvare.';
      } catch (x) { logoMsg.textContent = x.message; }
    });
    // contatti
    const phoneRow = field('phone', 'Cellulare', { type: 'tel', autocomplete: 'tel', placeholder: '+39 333 123 4567', maxlength: '30' });
    phoneRow.hidden = !V.show_phone;
    const phoneT = tgl('show_phone', 'Cellulare in firma', (on) => { phoneRow.hidden = !on; if (on) setTimeout(() => phoneRow.querySelector('input').focus(), 0); });
    const emailT = tgl('show_email', ['Email in firma ', el('small', { class: 'muted' }, b.email)]);
    // social
    const socBox = el('div', { class: 'pst-socs' });
    const ph = (k) => (k === 'whatsapp' ? 'Il numero, per esempio +39 333 123 4567' : k === 'altro' ? 'www.tuosito.it/pagina' : '@tuonome oppure il link');
    const paintSocs = () => rc(socBox, ...V.socials.map((x, i) => {
      const k = el('select', { 'aria-label': 'Quale social' }, ...SOCIALS.map(([v, l]) => el('option', { value: v, selected: x.kind === v ? true : null }, l)));
      const u = inp({ value: x.url, placeholder: ph(x.kind), autocapitalize: 'off', spellcheck: 'false', maxlength: '300', 'aria-label': 'Link' });
      k.addEventListener('change', () => { x.kind = k.value; u.placeholder = ph(x.kind); change(); });
      u.addEventListener('input', () => { x.url = u.value; change(); });
      return el('div', { class: 'pst-soc' }, k, u, el('button', { type: 'button', class: 'btn sm ghost pst-soc-x', 'aria-label': 'Togli questo social', title: 'Togli', onclick: () => { V.socials.splice(i, 1); paintSocs(); change(); } }, '✕'));
    }), V.socials.length < 8 ? btn('＋ Aggiungi un social', () => {
      const used = V.socials.map((s) => s.kind), next = (SOCIALS.find((s) => !used.includes(s[0])) || SOCIALS[SOCIALS.length - 1])[0];
      V.socials.push({ kind: next, url: '' }); paintSocs(); change();
      const all = socBox.querySelectorAll('.pst-soc .search'); if (all.length) all[all.length - 1].focus();
    }, 'sm ghost pst-addcc') : null);
    // pulsante
    const ctaText = field('cta_text', 'Testo del pulsante', { maxlength: '40', placeholder: 'Prenota una call' });
    const ctaUrl = field('cta_url', 'Link del pulsante', { maxlength: '300', placeholder: 'www.tuosito.it/prenota', autocapitalize: 'off', spellcheck: 'false' });
    const ctaBox = el('div', { class: 'fgrid two' }, ctaText, ctaUrl);
    ctaBox.hidden = !D.ctaOn;
    const ctaT = el('button', { class: 'tgl pst-tgl', type: 'button', role: 'switch', 'aria-checked': String(D.ctaOn),
      onclick: () => { D.ctaOn = !D.ctaOn; ctaT.setAttribute('aria-checked', String(D.ctaOn)); ctaBox.hidden = !D.ctaOn; change(); if (D.ctaOn) setTimeout(() => ctaText.querySelector('input').focus(), 0); } },
      el('span', null, 'Pulsante in firma'), el('i'));
    // copia da un'altra casella (si salva solo con «Salva la firma»)
    const others = boxes().filter((x) => x.id !== b.id);
    const copySel = others.length ? el('select', { class: 'pst-copy', 'aria-label': 'Copia la firma di un\'altra casella' }, el('option', { value: '' }, 'Copia da un\'altra casella…'), ...others.map((x) => el('option', { value: x.id }, x.email))) : null;
    if (copySel) copySel.addEventListener('change', async () => {
      const id = copySel.value; if (!id) return;
      try {
        await loadSigOf(id);
        const src = P.sig[id];
        P.sigDrafts[b.id] = { V: sigVal(src.sig), logo: src.logo, logoNew: src.logo || null, dirty: true, ctaOn: !!(src.sig && (src.sig.cta_text || src.sig.cta_url)) };
        toast('Firma copiata da ' + (boxOf(id) || {}).email + ': cambia quello che vuoi e salva'); paintNow();
      } catch (x) { toast(explain(x)); copySel.value = ''; }
    });
    // salva
    const msg = el('p', { class: 'pst-err', hidden: true });
    const fail = (t, f) => { msg.hidden = false; msg.textContent = t; if (f) f.focus(); };
    const save = btn('Salva la firma', async (e) => {
      msg.hidden = true;
      const phone = normPhone(V.phone), site = normSite(V.site);
      if (phone === null) return fail('Scrivi il cellulare con il prefisso, per esempio +39 333 123 4567.', phoneRow.querySelector('input'));
      if (V.show_phone && !phone) return fail('Scrivi il cellulare, oppure spegni «Cellulare in firma».', phoneRow.querySelector('input'));
      if (site === null) return fail('Il sito non sembra giusto: scrivilo come www.tuosito.it.');
      const socials = [];
      for (const x of V.socials) {
        const u = socialUrl(x.kind, x.url);
        if (u === null) return fail('Il link di ' + socialName(x.kind) + ' non sembra giusto: scrivi @tuonome oppure il link intero.');
        if (u) socials.push({ kind: x.kind, url: u });
      }
      const cv = D.ctaOn ? String(V.cta_text || '').trim() : '', cu = D.ctaOn ? normSite(V.cta_url) : '';
      if (cu === null) return fail('Il link del pulsante non sembra giusto: scrivilo come www.tuosito.it/prenota.', ctaUrl.querySelector('input'));
      if (cv && !cu) return fail('Scrivi il link del pulsante, oppure spegni «Pulsante in firma».', ctaUrl.querySelector('input'));
      if (!cv && cu) return fail('Scrivi il testo del pulsante, oppure spegni «Pulsante in firma».', ctaText.querySelector('input'));
      const s = e.currentTarget; s.disabled = true; s.textContent = 'Salvo…';
      try {
        const body = { id: b.id, sig: { name: V.name, role: V.role, company: V.company, phone, show_phone: V.show_phone && !!phone, site, show_logo: V.show_logo, footer: V.footer,
          logo_w: V.logo_w, logo_h: V.logo_h, layout: V.layout, color: V.color, font: V.font, size: V.size, logo_shape: V.logo_shape, divider: V.divider,
          show_email: V.show_email, address: V.address, socials, cta_text: cv, cta_url: cu } };
        if (D.logoNew !== undefined) body.logo = D.logoNew;
        const r = await call('sig_save', body);
        P.sig[b.id] = { sig: r.sig, logo: D.logo }; delete P.sigDrafts[b.id];
        const bx = boxOf(b.id); if (bx) { bx.sig = r.sig; bx.has_logo = !!D.logo; }
        toast('Firma di ' + b.email + ' salvata'); paintNow();
      } catch (x) { fail(explain(x)); s.disabled = false; s.textContent = 'Salva la firma'; }
    }, 'primary');
    // la barra resta attaccata in fondo solo quando c'è qualcosa da salvare
    const bar = el('div', { class: 'pst-sigsave' + (D.dirty ? ' dirty' : '') }, save, undo, saved);
    paintLays(); paintCols(); paintLogo(); paintSocs(); paintPrev();
    return pad(err, cards,
      el('div', { class: 'pst-sig' },
        el('div', { class: 'pst-sig-form' },
          el('div', { class: 'pst-siglead' }, el('p', { class: 'muted pst-lead' }, 'Va in fondo a tutte le email di ', el('b', null, b.email), ': quelle che scrivi da qui e quelle delle campagne.'), copySel),
          sec('Aspetto', grp('Impaginazione', lays), grp('Colore', cols, colNote),
            el('div', { class: 'fgrid two' }, fld('Carattere', fontSel), grp('Grandezza del testo', seg('size', [['s', 'Piccola'], ['m', 'Normale'], ['l', 'Grande']], 'Grandezza del testo'))),
            tgl('divider', 'Linea sottile sopra la firma')),
          sec('Logo o foto', logoT, logoSub),
          sec('Chi sei', el('div', { class: 'fgrid two' }, field('name', 'Nome e cognome', { maxlength: '80', placeholder: 'Mario Rossi' }), field('role', 'Ruolo', { maxlength: '80', placeholder: 'Founder' })),
            field('company', 'Azienda', { maxlength: '80', placeholder: 'Yunoly' })),
          sec('Contatti', phoneT, phoneRow, emailT,
            el('div', { class: 'fgrid two' }, field('site', 'Sito', { maxlength: '200', placeholder: 'www.tuosito.it', autocapitalize: 'off', spellcheck: 'false' }), field('address', 'Indirizzo', { maxlength: '160', placeholder: 'Via Roma 1, Milano' }))),
          sec('Social', el('p', { class: 'muted pst-lead' }, 'In firma diventano link con il nome del social. Basta il tuo @nome.'), socBox),
          sec('Pulsante', ctaT, ctaBox),
          sec('Testo in fondo', field('footer', 'Testo in piccolo', { rows: '4', maxlength: '1200', placeholder: 'Ragione sociale, partita IVA, avvisi' },
            'Facoltativo. Per un link scrivi il nome e l\'indirizzo tra parentesi, per esempio Privacy (www.tuosito.it/privacy). La parola Disiscrizione diventa il link per disiscriversi (nelle campagne).')),
          msg,
          bar),
        el('figure', { class: 'pst-sigmail', 'aria-label': 'Anteprima della firma' },
          el('div', { class: 'pst-sigmail-h' }, el('span', { class: 'muted' }, 'Da '), b.from_name + ' <' + b.email + '>'),
          el('div', { class: 'pst-sigmail-b' }, el('i', { class: 'skel', style: 'width:92%' }), el('i', { class: 'skel', style: 'width:97%' }), el('i', { class: 'skel', style: 'width:58%' }), prev),
          el('figcaption', { class: 'muted' }, 'Anteprima: così la vede chi riceve l\'email.'))));
  }

  // ---------------------------------------------------------------- Campagne, divise per app
  // In alto le app: Tutte, NoonFrame, le altre app nostre e Yunoly (le campagne non legate a un'app). Niente in evidenza in cima
  // (Emanuele, dic 2026): le email di NoonFrame da team@noonframe.com (a gruppi di utenti dell'app, la serie automatica e le bozze,
  // permesso «creators») si vedono solo aprendo NoonFrame.
  // Chiavi dei filtri: '*' tutte, '' senza app, altrimenti l'id dell'app (admin_api.apps).
  const HIDE_APPS = ['strikt'];   // come HIDDEN_APPS in studio.js: CaliCam non si vede
  const appList = () => (Array.isArray(S.apps) ? S.apps : (S.st && S.st.apps) || []).filter((a) => a && a.id && !HIDE_APPS.includes(a.id));
  const appName = (id) => (!id ? COMPANY.name : (appList().find((a) => a.id === id) || {}).name || (id === 'noonframe' ? 'NoonFrame' : id));
  function appMk(id) {
    if (!id || id === 'noonframe') return el('span', { class: 'app-mk icon sm', 'aria-hidden': 'true' }, el('img', { src: id ? 'apps/noonframe.png' : 'icons/icon-192.png', alt: '' }));
    const a = appList().find((x) => x.id === id) || { name: id };
    return el('span', { class: 'app-mk sm', style: '--ac:' + (a.color || 'var(--text3)'), 'aria-hidden': 'true' }, String(a.name || '?').trim().charAt(0).toUpperCase());
  }
  const appChips = () => [['*', 'Tutte'], ['noonframe', appName('noonframe')], ...appList().filter((a) => a.id !== 'noonframe').map((a) => [a.id, a.name || a.id]), ['', COMPANY.name]];
  const capp = () => (!CAN('posta') ? 'noonframe' : appChips().some((c) => c[0] === P.capp) ? P.capp : '*');
  const campIn = (k) => (c) => k === '*' || (k ? c.app === k : !c.app);
  const appOfChip = (k) => (k && k !== '*' ? k : null);
  function pickApp(k) {
    if (P.capp === k) return;
    P.capp = k; S.err = null; paintNow();
    if (k === 'noonframe' && CAN('creators') && !S.cr) sql('creators').then((r) => { S.cr = r; paintNow(); }, (e) => { S.err = explain(e); paintNow(); });
  }
  const appTag = (id) => el('span', { class: 'pst-camp-app' }, appMk(id || ''), appName(id));

  function campagneBody(m, err) {
    const a = capp(), own = CAN('posta'), nf = CAN('creators');
    const parts = [];
    if (own) parts.push(el('div', { class: 'pst-apps', role: 'group', 'aria-label': 'Campagne di quale app' }, ...appChips().map(([k, l]) => {
      const n = P.camps ? P.camps.filter(campIn(k)).length : 0;
      return el('button', { type: 'button', class: 'pst-app', 'aria-pressed': String(a === k), onclick: () => pickApp(k) },
        k === '*' ? null : appMk(k), el('span', null, l), n ? el('span', { class: 'pst-app-n' }, n0(n)) : null);
    })));
    if (own) parts.push(campList(a, a === 'noonframe' && nf));
    if (a === 'noonframe' && nf) parts.push(...nfParts(m));
    return pad(err, ...parts);
  }
  // le campagne che partono dalle caselle collegate
  function campList(a, grouped) {
    if (!P.camps || !P.all) return S.err ? null : loading();
    const L = P.camps.filter(campIn(a));
    const head1 = grouped ? el('div', { class: 'pst-group' }, el('b', null, 'Dalle tue caselle'), el('span', null, 'Partono a tuo nome, poche alla volta.')) : null;
    const fresh = () => campEditor(null, false, appOfChip(a));
    if (!boxes().length) {
      if (grouped) return el('section', { class: 'pst-sec' }, head1, el('p', { class: 'muted pst-lead' }, 'Prima collega una casella: le campagne partono da lì. ',
        el('a', { href: '#', onclick: (e) => { e.preventDefault(); P.tab = 'caselle'; paintNow(); connectModal(); } }, 'Collega una casella')));
      return noBoxes('Le campagne partono da una tua casella, a tuo nome: prima collegane una.');
    }
    if (!L.length && a === '*') return el('div', { class: 'pst-hero' }, el('b', null, 'La tua prima campagna'),
      el('p', null, 'Scrivi un\'email, scegli a chi mandarla (una lista o gli utenti di NoonFrame) e parte da sola dalla tua casella, poche alla volta, con il nome di ognuno e il link per disiscriversi.'),
      btn('＋ Nuova campagna', fresh, 'primary'));
    if (!L.length) return el('section', { class: 'pst-sec' }, head1, el('div', { class: 'pst-empty' },
      el('span', { class: 'muted' }, 'Ancora nessuna campagna di ' + appName(appOfChip(a)) + '.'), btn('＋ Nuova campagna', fresh, 'sm')));
    return el('section', { class: 'pst-sec' }, head1, el('div', { class: 'pst-camps' }, ...L.map((c) => campCard(c, a === '*'))));
  }
  function campCard(c, tag) {
    const [st, cls] = CAMP_ST[c.status] || [c.status, 'no'];
    const tot = +c.total || 0;
    const w = tot ? Math.min(100, Math.round(((tot - (+c.queued || 0)) / tot) * 100)) : 0;
    const stats = c.status === 'bozza' ? [el('span', { class: 'muted pst-camp-m' }, tot ? n0(tot) + (tot === 1 ? ' persona' : ' persone') + ' · non ancora partita' : 'Bozza da completare')]
      : [el('span', { class: 'pst-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + w + '%' })),
        el('span', { class: 'pst-camp-m' }, el('span', null, el('b', null, n0(c.sent)), ' inviate di ' + n0(tot)),
          el('span', null, el('b', null, n0(c.replied)), ' risposte' + (+c.sent ? ' (' + pct(c.replied, c.sent) + ')' : '')),
          +c.refused ? el('span', { class: 'pst-bad' }, n0(c.refused) + ' non consegnate') : null,
          +c.errors ? el('span', { class: 'pst-bad' }, n0(c.errors) + ' errori') : null,
          +c.skipped ? el('span', { class: 'muted' }, n0(c.skipped) + ' saltate') : null,
          el('span', { class: 'muted' }, c.status === 'finita' ? 'finita ' + when(c.finished_at) : c.started_at ? 'partita ' + when(c.started_at) : ''))];
    return el('button', { class: 'pst-camp', type: 'button', onclick: () => openCamp(c) },
      el('div', { class: 'pst-camp-h' }, el('b', null, c.name), el('span', { class: 'pill ' + cls }, st), el('span', { class: 'grow' }), tag ? appTag(c.app) : null, el('span', { class: 'muted' }, c.box_email || 'Nessuna casella')),
      c.subject ? el('span', { class: 'pst-camp-s' }, c.subject) : null, ...stats);
  }
  // dentro NoonFrame: le email da team@noonframe.com (le parti di prima, in app.js)
  function nfParts(m) {
    const C = S.cr;
    const head2 = el('div', { class: 'pst-group' }, el('b', null, 'Da team@noonframe.com'), el('span', null, 'Agli utenti dell\'app: a gruppi quando vuoi tu, e la serie automatica dopo l\'iscrizione.'));
    if (!C) return [head2, S.err ? null : loading()];
    const canSend = CAN('creators_send');
    const tpls = (C.templates || []).filter((t) => tplKind(t) === 'email');
    return [head2, usersMailBox(m, C, canSend, C.queue || {}), dripBox(m, C, canSend),
      el('section', { class: 'mail-sec' }, el('div', { class: 'row' }, el('h2', { class: 'grow' }, 'Bozze'), btn('＋ Nuova bozza', () => templateModal(null, m), 'sm')),
        el('p', { class: 'muted pst-lead' }, 'Valgono sia per le email a gruppi sia per la serie automatica. Usa {nome} dove va il nome della persona.'),
        el('div', { class: 'tpl-grid' }, ...(tpls.length ? tpls.map((t) => el('button', { class: 'tpl-card', type: 'button', onclick: () => templateModal(t, m) },
          el('b', null, t.name), el('span', { class: 'tpl-sub' }, fillName(t.subject, 'Mario')), el('span', { class: 'tpl-body' }, fillName(t.body, 'Mario').slice(0, 160)),
          el('small', { class: 'muted' }, 'Modificata ' + when(t.updated_at || t.created_at)))) : [el('div', { class: 'empty' }, el('b', null, 'Nessuna bozza'), el('p', null, 'Scrivi la prima: usa {nome} dove va il nome della persona.'))])))];
  }
  async function openCamp(c) {
    try { const r = await call('campaign', { id: c.id }); if (r.campaign.status === 'bozza') campEditor(r); else campDetail(r); }
    catch (e) { toast(explain(e)); }
  }
  const reloadCamps = () => call('campaigns').then((r) => { P.camps = r.campaigns; if (P.tab === 'campagne') paintNow(); }, (e) => toast(explain(e)));

  // lista incollata o CSV: titoli in prima riga (email, nome, azienda...) oppure una riga per email («Mario Rossi <mario@x.it>»)
  function splitCsv(line, d) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === d) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out.map((x) => x.trim());
  }
  const keyOf = (h) => String(h || '').toLowerCase().replace(/[^\p{L}0-9_ ]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
  function parseList(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
    const res = { rows: [], fields: ['nome'], bad: 0, dup: 0, cut: 0 };
    if (!lines.length) return res;
    const delim = ['\t', ';', ','].find((d) => { const n = splitCsv(lines[0], d).length; return n > 1 && lines.slice(0, 6).every((l) => splitCsv(l, d).length === n); }) || null;
    const cells = (l) => (delim ? splitCsv(l, delim) : [l]);
    let H = null, start = 0;
    const first = cells(lines[0]);
    if (delim && !first.some((x) => EMAIL_IN.test(x)) && first.some((x) => /^(e-?mail|email address|indirizzo email|posta)$/i.test(x.trim()))) { H = first.map(keyOf); start = 1; }
    const seen = new Set();
    const ei = H ? H.findIndex((h) => /^(e mail|email|email address|indirizzo email|posta)$/.test(h)) : -1;
    const ni = H ? H.findIndex((h) => /^(nome|name|first name|nome e cognome|full name)$/.test(h)) : -1;
    if (H) H.forEach((h, i) => { if (i !== ei && i !== ni && h && !res.fields.includes(h)) res.fields.push(h); });
    for (const l of lines.slice(start)) {
      const c = cells(l);
      let email = '', name = '';
      const fields = {};
      if (H && ei >= 0) { email = (c[ei] || '').toLowerCase().trim(); name = ni >= 0 ? c[ni] || '' : ''; H.forEach((h, i) => { if (i !== ei && i !== ni && h && c[i]) fields[h] = c[i].slice(0, 200); }); }
      else {
        const m = l.match(EMAIL_IN); email = m ? m[0].toLowerCase() : '';
        const other = delim ? c.filter((x) => !EMAIL_IN.test(x) && x) : [l.replace(EMAIL_IN, '')];
        name = (other[0] || '').replace(/[<>"';:,()[\]]/g, ' ').replace(/\s+/g, ' ').trim();
      }
      if (!EMAIL1.test(email)) { res.bad++; continue; }
      if (seen.has(email)) { res.dup++; continue; }
      if (res.rows.length >= 5000) { res.cut++; continue; }
      seen.add(email);
      res.rows.push({ email, name: name.slice(0, 120), fields });
    }
    return res;
  }
  // come la funzione: {nome} e gli altri {campi}; le parti vuote spariscono senza lasciare spazi doppi
  function fill(t, r) {
    const f = {}; for (const [k, v] of Object.entries((r && r.fields) || {})) f[k.toLowerCase()] = String(v == null ? '' : v);
    return String(t || '').replace(/\{\s*([\p{L}0-9_ ]{1,30})\s*\}/gu, (_m, k) => { const key = k.trim().toLowerCase(); return key === 'nome' ? ((r && r.name) || f.nome || '') : (f[key] != null ? f[key] : ''); })
      .replace(/[ \t]+([,.;:!?])/g, '$1').replace(/[ \t]{2,}/g, ' ');
  }
  async function audCounts() {
    if (P.aud && Date.now() - P.aud.at < 5 * 60e3) return P.aud.n;
    const n = {};
    await Promise.all(SEGS.map(([k]) => call('audience', { seg: k }).then((r) => { n[k] = r.n; }, () => { n[k] = null; })));
    P.aud = { at: Date.now(), n }; return n;
  }

  function campEditor(R, copy, appPre) {
    const c0 = R ? R.campaign : null;
    let cid = c0 && !copy ? c0.id : null;
    const ok = boxes();
    const m = modal(cid ? 'Campagna: ' + c0.name : copy ? 'Copia di ' + c0.name : 'Nuova campagna', 'pst-camp-ed', true);
    const name = inp({ maxlength: '120', value: c0 ? (copy ? c0.name + ' (copia)' : c0.name) : '', placeholder: 'Per esempio Lancio dicembre', 'aria-label': 'Nome della campagna' });
    // senza una scelta: la prima casella che funziona (le altre restano nel menu)
    const firstOk = (ok.find((b) => b.status === 'attiva') || (ok.length === 1 ? ok[0] : null) || {}).id || '';
    const from = el('select', { 'aria-label': 'Da quale casella' }, el('option', { value: '' }, '— scegli la casella —'), ...ok.map((b) => el('option', { value: b.id, selected: ((c0 && c0.mailbox_id) || firstOk) === b.id ? true : null },b.from_name + ' · ' + b.email + (b.status === 'errore' ? ' (da ricollegare)' : b.status === 'in_pausa' ? ' (in pausa)' : ''))));
    const boxNote = el('small', { class: 'pst-help' });
    // di quale app (gli utenti di NoonFrame sono sempre una campagna di NoonFrame)
    const app0 = c0 ? (c0.app || '') : (appPre || '');
    const appOpts = [['', COMPANY.name + ' · nessuna app'], ...[...new Set(['noonframe', ...appList().map((a) => a.id)])].map((id) => [id, appName(id)])];
    if (app0 && !appOpts.some((o) => o[0] === app0)) appOpts.push([app0, appName(app0)]);
    const appSel = el('select', { 'aria-label': 'Di quale app' }, ...appOpts.map(([v, l]) => el('option', { value: v, selected: v === app0 ? true : null }, l)));
    const appNote = el('small', { class: 'pst-help' });
    // a chi
    let mode = c0 && c0.audience && c0.audience.kind === 'utenti' ? 'utenti' : 'lista';
    let seg = c0 && c0.audience && c0.audience.seg ? c0.audience.seg : '30';
    // lista salvata (solo per le campagne a lista: quelle agli utenti si ricalcolano alla partenza)
    const savedRows = R && mode === 'lista' ? (R.recipients || []).map((r) => ({ email: r.email, name: r.name || '', fields: r.fields || {} })) : [];
    let L = { rows: savedRows, fields: ['nome', ...new Set(savedRows.flatMap((r) => Object.keys(r.fields || {})))], bad: 0, dup: 0, cut: 0 };
    let touched = !!copy && savedRows.length > 0;   // la copia di una campagna manda la sua lista
    const savedTotal = R && mode === 'lista' ? R.total : 0;
    const area = el('textarea', { class: 'note pst-list-t', rows: '6', spellcheck: 'false', 'aria-label': 'Lista delle email', placeholder: 'mario@esempio.it\nGiulia Bianchi <giulia@esempio.it>\n\noppure incolla le righe di Excel con i titoli: email, nome, azienda…' });
    const csv = el('input', { type: 'file', accept: '.csv,.txt,.tsv,text/csv,text/plain', class: 'pst-file', 'aria-label': 'File CSV' });
    const listInfo = el('div', { class: 'pst-listinfo' });
    const segBox = el('div', { class: 'ua-segs pst-segs', role: 'radiogroup', 'aria-label': 'Quali utenti' });
    let counts = null;
    const modeSeg = el('div', { class: 'seg' });
    const listPane = el('div', { class: 'pst-pane' }, area, el('div', { class: 'row' }, el('button', { class: 'btn sm', type: 'button', onclick: () => csv.click() }, 'Carica un file CSV'), csv, el('span', { class: 'muted pst-hint' }, 'Al massimo 5.000 email. Chi si è disiscritto viene saltato da solo.')), listInfo);
    const usersPane = el('div', { class: 'pst-pane' }, segBox, el('small', { class: 'pst-help' }, 'Gli utenti dell\'app che non si sono disiscritti e non sono bloccati. La lista si ricalcola quando la campagna parte.'));
    const paintList2 = () => {
      const n = L.rows.length;
      rc(listInfo, n ? el('span', null, el('b', null, n0(n)), n === 1 ? ' email pronta' : ' email pronte') : (savedTotal && !touched ? el('span', null, el('b', null, n0(savedTotal)), ' email salvate') : el('span', { class: 'muted' }, 'Nessuna email ancora.')),
        L.dup ? el('span', { class: 'muted' }, ' · ' + n0(L.dup) + ' doppie tolte') : null, L.bad ? el('span', { class: 'pst-bad' }, ' · ' + n0(L.bad) + ' righe senza email valida') : null,
        L.cut ? el('span', { class: 'pst-bad' }, ' · ' + n0(L.cut) + ' oltre le 5.000, tolte') : null,
        L.fields.length > 1 ? el('div', { class: 'pst-fields' }, el('span', { class: 'muted' }, 'Campi da usare nel testo:'), ...L.fields.map((f) => el('button', { class: 'chip pst-chip', type: 'button', onclick: () => insert('{' + f + '}') }, '{' + f + '}'))) : null);
    };
    const paintSegs = () => rc(segBox, ...SEGS.map(([k, l]) => el('button', { type: 'button', role: 'radio', class: 'ua-seg', 'aria-checked': String(seg === k), onclick: () => { seg = k; paintSegs(); paintPv(); paintGo(); } },
      el('b', null, counts ? (counts[k] == null ? '—' : n0(counts[k])) : '…'), el('span', null, l))));
    const paintMode = () => {
      rc(modeSeg, ...[['lista', 'Una lista o un CSV'], ['utenti', 'Utenti di NoonFrame']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { mode = k; paintMode(); paintPv(); paintGo(); } }, l)));
      listPane.hidden = mode !== 'lista'; usersPane.hidden = mode !== 'utenti';
      if (mode === 'utenti') appSel.value = 'noonframe';
      appSel.disabled = mode === 'utenti';
      appNote.textContent = mode === 'utenti' ? 'Va agli utenti di NoonFrame, quindi è di NoonFrame.' : 'La trovi sotto questa app in Campagne.';
      if (mode === 'utenti' && !counts) audCounts().then((n) => { counts = n; paintSegs(); paintGo(); });
    };
    const reparse = () => { L = parseList(area.value); touched = true; paintList2(); paintPv(); paintGo(); };
    area.addEventListener('input', debounce(reparse, 250));
    csv.addEventListener('change', async () => { const f = csv.files && csv.files[0]; csv.value = ''; if (!f) return; if (f.size > 3 * 1024 * 1024) { toast('Il file è troppo grande: massimo 3 MB'); return; } area.value = await f.text(); reparse(); });
    // cosa
    const subj = inp({ maxlength: '300', value: c0 ? c0.subject || '' : '', placeholder: 'Ciao {nome}, una domanda veloce', 'aria-label': 'Oggetto' });
    const text = el('textarea', { class: 'note pst-camp-t', rows: '10', maxlength: '20000', 'aria-label': 'Testo' }); text.value = c0 ? c0.body || '' : 'Ciao {nome},\n\n';
    let lastFocus = text;
    [subj, text].forEach((x) => x.addEventListener('focus', () => { lastFocus = x; }));
    function insert(tok) { const x = lastFocus; const s = x.selectionStart == null ? x.value.length : x.selectionStart, e = x.selectionEnd == null ? s : x.selectionEnd; x.value = x.value.slice(0, s) + tok + x.value.slice(e); x.focus(); x.setSelectionRange(s + tok.length, s + tok.length); paintPv(); }
    const nomeChip = el('div', { class: 'pst-fields' }, el('span', { class: 'muted' }, 'Inserisci:'), el('button', { class: 'chip pst-chip', type: 'button', onclick: () => insert('{nome}') }, '{nome}'),
      el('span', { class: 'muted' }, 'Se il nome manca, {nome} sparisce senza lasciare spazi.'));
    // anteprima
    const pv = el('div', { class: 'pst-pv' });
    const sample = () => (mode === 'lista' ? L.rows[0] : null) || { name: 'Mario', fields: {} };
    function paintPv() {
      const b = boxOf(from.value), s = sample(), sg = b ? P.sig[b.id] : null;
      rc(pv, el('div', { class: 'pst-pv-h' }, el('span', { class: 'muted' }, 'Da '), b ? b.from_name + ' <' + b.email + '>' : '—', el('br'), el('span', { class: 'muted' }, 'A '), s.email ? (s.name ? s.name + ' <' + s.email + '>' : s.email) : 'Mario <mario@esempio.it>', el('br'),
        el('span', { class: 'muted' }, 'Oggetto '), el('b', null, fill(subj.value, s).trim() || '—')),
        el('div', { class: 'pst-pv-b' }, el('div', { class: 'pst-text' }, fill(text.value, s).trim() || ' '),
          sg ? sigNodes(Object.assign({}, sg.sig), sg.logo, b.email) : b ? el('p', { class: 'muted pst-hint' }, 'Carico la firma…') : null,
          el('p', { class: 'pst-unsub' }, 'Non vuoi più ricevere queste email? ', el('u', null, 'Disiscriviti qui'), '.')));
      if (b && !sg) loadSigOf(b.id).then(paintPv, () => {});
      boxNote.textContent = b ? 'Parte ' + hoursText(b) + ', fino a ' + n0(b.daily_limit) + ' email al giorno (le cambi in Caselle).' + (b.status === 'errore' ? ' Questa casella è da ricollegare.' : b.status === 'in_pausa' ? ' Questa casella è in pausa: finché non la riprendi non parte niente.' : '') : '';
    }
    [subj, text].forEach((x) => x.addEventListener('input', debounce(paintPv, 150)));
    from.addEventListener('change', () => { paintPv(); });
    // pulsanti
    const err = el('p', { class: 'pst-err', hidden: true });
    const fail = (msg, f) => { err.hidden = false; err.textContent = msg; if (f) f.focus(); return false; };
    const howMany = () => (mode === 'utenti' ? (counts && counts[seg] != null ? counts[seg] : null) : touched ? L.rows.length : (L.rows.length || savedTotal));
    const goB = el('button', { class: 'btn primary', type: 'button' });
    const paintGo = () => { const n = howMany(); goB.dataset.label = goB.textContent = n ? 'Avvia: ' + n0(n) + (n === 1 ? ' persona' : ' persone') : 'Avvia la campagna'; delete goB.dataset.armed; };
    async function save(full) {
      err.hidden = true;
      if (!name.value.trim()) return fail('Dai un nome alla campagna (lo vedi solo tu).', name);
      if (full) {
        if (!from.value) return fail('Scegli da quale casella parte.', from);
        if (!subj.value.trim()) return fail('Scrivi l\'oggetto.', subj);
        if (!text.value.trim() || text.value.trim() === 'Ciao {nome},') return fail('Scrivi il testo dell\'email.', text);
        if (mode === 'lista' && !(touched ? L.rows.length : (L.rows.length || savedTotal))) return fail('Incolla almeno un\'email nella lista.', area);
      }
      const body = { name: name.value.trim(), mailbox_id: from.value || null, subject: subj.value, body: text.value, app: mode === 'utenti' ? 'noonframe' : appSel.value || null };
      if (cid) body.id = cid;
      if (mode === 'utenti') body.audience = { kind: 'utenti', seg };
      else if (touched && L.rows.length) body.audience = { kind: 'lista', rows: L.rows };
      const r = await call('campaign_save', body);
      cid = r.id; touched = false;
      return r;
    }
    const busy = (b, on, label) => { b.disabled = on; if (label) b.textContent = label; };
    const saveB = btn('Salva bozza', async (e) => { const b = e.currentTarget; busy(b, true, 'Salvo…'); try { if (await save(false)) { toast('Bozza salvata'); reloadCamps(); } } catch (x) { fail(explain(x)); } busy(b, false, 'Salva bozza'); });
    const testB = btn('Manda una prova a me', async (e) => {
      const b = e.currentTarget; busy(b, true, 'Mando…');
      try { if (await save(true)) { const r = await call('campaign_test', { id: cid }); toast('Prova mandata a ' + r.to); reloadCamps(); } } catch (x) { fail(explain(x)); }
      busy(b, false, 'Manda una prova a me');
    });
    goB.addEventListener('click', async (e) => {
      const n = howMany();
      if (!armed(e, 'Conferma: parte' + (n ? ' per ' + n0(n) + (n === 1 ? ' persona' : ' persone') : ''))) return;
      busy(goB, true, 'Avvio…');
      try {
        if (await save(true)) {
          const r = await call('campaign_state', { id: cid, action: 'avvia' });
          m.close(); toast('Campagna partita: ' + n0(r.n) + (r.n === 1 ? ' email' : ' email') + ' in coda'); reloadCamps(); return;
        }
      } catch (x) { fail(explain(x)); }
      busy(goB, false); paintGo();
    });
    const delB = cid ? btn('Elimina', async (e) => {
      if (!armed(e, 'Conferma: elimina')) return;
      try { await call('campaign_remove', { id: cid }); m.close(); toast('Campagna eliminata'); reloadCamps(); } catch (x) { fail(explain(x)); }
    }, 'ghost pst-danger') : null;
    // la lista salvata torna nel riquadro solo se c'e' tutta (si leggono le prime 2.000 persone)
    const fieldsOf = (r) => L.fields.filter((f) => f !== 'nome').map((f) => (r.fields || {})[f] || '');
    if (savedTotal && savedTotal > savedRows.length) area.placeholder = 'La lista salvata ha ' + n0(savedTotal) + ' email. Per sostituirla incolla qui quella nuova.';
    else if (savedRows.length) area.value = [['email', 'nome', ...L.fields.filter((f) => f !== 'nome')].join('\t'), ...savedRows.map((r) => [r.email, r.name || '', ...fieldsOf(r)].join('\t'))].join('\n');
    m.box.append(
      el('div', { class: 'pst-ed' },
        el('div', { class: 'pst-ed-l' },
          el('div', { class: 'fgrid two' }, fld('Nome della campagna', name, 'Lo vedi solo tu.'), (() => { const f = fld('Di quale app', appSel); f.append(appNote); return f; })()),
          fld('Da quale casella', from), boxNote,
          el('div', { class: 'pst-step' }, el('h3', null, 'A chi'), modeSeg, listPane, usersPane),
          el('div', { class: 'pst-step' }, el('h3', null, 'Cosa'), fld('Oggetto', subj), fld('Testo', text), nomeChip)),
        el('div', { class: 'pst-ed-r' }, el('h3', null, 'Anteprima'), pv,
          el('p', { class: 'muted pst-hint' }, 'Le email partono da sole, una ogni 1,5-4 minuti dalla casella scelta. Chi risponde lo trovi in Posta, in «Risposte».'))),
      err,
      el('div', { class: 'row pst-modal-f' }, delB, el('span', { class: 'grow' }), btn('Chiudi', () => m.close()), saveB, testB, goB));
    paintMode(); paintSegs(); paintList2(); paintPv(); paintGo();
    setTimeout(() => (name.value ? text : name).focus(), 30);
  }
  async function loadSigOf(id) { if (P.sig[id]) return; const r = await call('sig', { id }); P.sig[id] = { sig: r.sig || {}, logo: r.logo || null }; }

  function campDetail(R) {
    const c = R.campaign;
    const m = modal(c.name, 'pst-camp-det');
    const recs = R.recipients || [];
    const cnt = (f) => recs.filter(f).length;
    const sent = cnt((r) => r.sent_at), replied = cnt((r) => r.replied_at), bounced = cnt((r) => r.bounced_at || r.status === 'rifiutata'), errs = cnt((r) => r.status === 'errore'), queued = cnt((r) => r.status === 'in_coda'), skipped = cnt((r) => r.status === 'saltata');
    const [st, cls] = CAMP_ST[c.status] || [c.status, 'no'];
    let filt = 'tutti', all = false;
    const tbl = el('div', { class: 'tblwrap pst-recs' });
    const F = { tutti: () => true, risposte: (r) => r.replied_at, problemi: (r) => r.status === 'errore' || r.status === 'rifiutata' || r.bounced_at, coda: (r) => r.status === 'in_coda' };
    const fseg = el('div', { class: 'seg' });
    const paintT = () => {
      rc(fseg, ...[['tutti', 'Tutti'], ['risposte', 'Hanno risposto'], ['problemi', 'Non arrivate'], ['coda', 'In coda']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(filt === k), onclick: () => { filt = k; all = false; paintT(); } }, l)));
      const L = recs.filter(F[filt]), show = all ? L : L.slice(0, 200);
      rc(tbl, L.length ? el('table', { class: 'tbl' }, el('tbody', null, ...show.map((r) => {
        const [s, sc] = r.replied_at ? ['Ha risposto', 'done'] : r.bounced_at ? ['Tornata indietro', 'bad'] : REC_ST[r.status] || [r.status, 'no'];
        return el('tr', null, el('td', null, el('b', null, r.name || r.email), r.name ? el('div', { class: 'muted pst-sm' }, r.email) : null),
          el('td', null, el('span', { class: 'pill ' + sc, title: r.error || '' }, s)),
          el('td', { class: 'muted hide-m' }, r.replied_at ? 'risposta ' + when(r.replied_at) : r.sent_at ? 'inviata ' + when(r.sent_at) : ''),
          el('td', { class: 'muted hide-m pst-sm' }, r.error || ''));
      }))) : el('p', { class: 'muted' }, 'Nessuno qui.'),
      L.length > show.length ? btn('Mostra tutti (' + n0(L.length) + ')', () => { all = true; paintT(); }, 'sm') : null);
    };
    const act = [];
    if (c.status === 'attiva') act.push(btn('Metti in pausa', async () => { try { await call('campaign_state', { id: c.id, action: 'pausa' }); m.close(); toast('In pausa'); reloadCamps(); } catch (x) { toast(explain(x)); } }));
    if (c.status === 'in_pausa') act.push(btn('Riprendi', async () => { try { await call('campaign_state', { id: c.id, action: 'riprendi' }); m.close(); toast('Ripresa'); reloadCamps(); } catch (x) { toast(explain(x)); } }, 'primary'));
    act.push(btn('Duplica', () => { m.close(); campEditor(R, true); }));
    if (c.status !== 'attiva') act.push(btn('Elimina', async (e) => { if (!armed(e, 'Conferma: elimina')) return; try { await call('campaign_remove', { id: c.id }); m.close(); toast('Campagna eliminata'); reloadCamps(); } catch (x) { toast(explain(x)); } }, 'ghost pst-danger'));
    const kpi = (v, l, sub, hot) => el('div', { class: 'kpi' + (hot ? ' hot' : '') }, el('b', null, v), el('span', null, l), sub ? el('small', null, sub) : null);
    m.box.append(
      el('div', { class: 'row' }, el('span', { class: 'pill ' + cls }, st), appTag(c.app), el('span', { class: 'muted' }, 'Da ' + (c.box_email || 'nessuna casella') + (c.started_at ? ' · partita ' + when(c.started_at) : '') + (c.finished_at ? ' · finita ' + when(c.finished_at) : ''))),
      c.status === 'attiva' && !c.box_email ? el('div', { class: 'pst-note bad' }, 'La casella di questa campagna è stata scollegata: non parte più niente.') : null,
      el('div', { class: 'pst-kpis' }, kpi(n0(sent) + ' / ' + n0(R.total), 'inviate'), kpi(n0(replied), 'risposte', sent ? pct(replied, sent) : ''), kpi(n0(bounced), 'non consegnate', sent ? pct(bounced, sent) : '', bounced && sent && bounced / sent > 0.05),
        kpi(n0(queued), 'in coda'), errs ? kpi(n0(errs), 'errori', null, true) : null, skipped ? kpi(n0(skipped), 'saltate', 'disiscritti') : null),
      R.total > recs.length ? el('p', { class: 'muted pst-hint' }, 'Numeri e lista sulle prime ' + n0(recs.length) + ' persone di ' + n0(R.total) + '.') : null,
      el('details', { class: 'box pst-msgpv' }, el('summary', null, 'L\'email: ' + (c.subject || '')), el('div', { class: 'pst-text' }, c.body || '')),
      el('div', { class: 'row' }, fseg), tbl,
      el('div', { class: 'row pst-modal-f' }, el('span', { class: 'grow' }), ...act));
    paintT();
  }

  // ---------------------------------------------------------------- Qualità invio
  function qualitaBody(err) {
    const Q = P.qual;
    const per = el('div', { class: 'seg' }, ...[[7, '7 giorni'], [30, '30 giorni'], [90, '90 giorni']].map(([d, l]) => el('button', { type: 'button', 'aria-pressed': String(P.qdays === d), onclick: () => { if (P.qdays === d) return; P.qdays = d; P.qual = null; paintNow(); fetchTab('qualita').then(paintNow, (e) => { S.err = explain(e); paintNow(); }); } }, l)));
    if (!Q) return pad(err, el('div', { class: 'row' }, per), err ? null : loading());
    const T = Q.totals || {};
    const kpi = (v, l, sub, cls) => el('div', { class: 'kpi' + (cls ? ' ' + cls : '') }, el('b', null, v), el('span', null, l), sub ? el('small', null, sub) : null);
    const refusedRate = +T.sent ? T.refused / T.sent : 0;
    const domBad = (Q.domains || []).filter((d) => !d.managed && !d.unknown && (!d.spf.ok || !d.dkim.ok || !d.dmarc.ok));
    const boxBad = (Q.boxes || []).filter((b) => b.status === 'errore');
    const advice = boxBad.length ? ['bad', boxBad.length === 1 ? boxBad[0].email + ' è da ricollegare: da lì non parte e non si legge niente.' : boxBad.length + ' caselle sono da ricollegare.']
      : +T.sent >= 20 && refusedRate > 0.05 ? ['bad', 'Più del 5% delle email non arriva: togli dalle liste gli indirizzi non consegnati prima di mandare altro, altrimenti i provider ti mandano nello spam.']
      : domBad.length ? ['warn', 'Sistema il DNS qui sotto: senza SPF, DKIM e DMARC le email finiscono più facilmente nello spam.']
      : +T.sent ? ['ok', 'Tutto in ordine: le email arrivano e i domini sono a posto.'] : ['ok', 'Ancora nessuna campagna in questo periodo. I domini li controllo lo stesso qui sotto.'];
    const oq = el('input', { class: 'search', type: 'search', placeholder: 'Cerca un\'email', value: P.oq, 'aria-label': 'Cerca tra i disiscritti' });
    oq.addEventListener('input', debounce(() => { P.oq = oq.value.trim(); call('quality', { days: P.qdays, q: P.oq, dns: false }).then((r) => { P.qual.optouts = r.optouts; paintOpt(); }, (e) => toast(explain(e))); }, 400));
    const add = el('input', { class: 'search', type: 'email', placeholder: 'nome@esempio.it', 'aria-label': 'Email da disiscrivere', autocapitalize: 'off', spellcheck: 'false' });
    const optBox = el('div');
    const paintOpt = () => {
      const O = P.qual.optouts || {};
      const list = O.list || [];
      rc(optBox, list.length ? el('div', { class: 'tblwrap' }, el('table', { class: 'tbl' }, el('tbody', null, ...list.map((o) => el('tr', null,
        el('td', null, o.email), el('td', { class: 'muted hide-m' }, o.src === 'risposta' ? 'Ha risposto «Disiscrivimi»' : o.src === 'a mano' ? 'Aggiunto a mano' : 'Dal link nell\'email'),
        el('td', { class: 'muted' }, when(o.at)),
        el('td', null, btn('Riattiva', async (e) => {
          if (!armed(e, 'Conferma')) return;
          try { await call('optout_remove', { email: o.email }); toast('Di nuovo nelle liste'); O.list = list.filter((x) => x !== o); O.total = Math.max(0, (+O.total || 1) - 1); paintOpt(); } catch (x) { toast(explain(x)); }
        }, 'sm ghost', { title: 'Torna a ricevere le email: fallo solo se te l\'ha chiesto' }))))))) : el('p', { class: 'muted' }, P.oq ? 'Nessuno con questa email.' : 'Ancora nessuno.'));
    };
    paintOpt();
    const domCard = (d) => {
      if (d.managed) return el('div', { class: 'pst-dom' }, el('b', null, d.domain), el('span', { class: 'muted' }, 'Dominio del provider: SPF, DKIM e DMARC li gestisce lui. Per campagne grandi conviene un dominio tuo.'));
      if (d.unknown) return el('div', { class: 'pst-dom' }, el('b', null, d.domain), el('span', { class: 'muted' }, 'Non riesco a leggere il DNS adesso: riprova tra poco.'));
      const chip = (okv, l, title) => el('span', { class: 'pst-ck ' + (okv ? 'ok' : 'bad'), title: title || '' }, el('i'), l);
      const notes = [d.spf.ok ? null : d.spf.note, d.dkim.ok ? null : d.dkim.note, d.dmarc.ok ? (d.dmarc.note || null) : d.dmarc.note, d.mx && !d.mx.ok ? 'Il dominio non ha record MX: le risposte potrebbero non arrivare.' : null].filter(Boolean);
      return el('div', { class: 'pst-dom' }, el('b', null, d.domain),
        el('div', { class: 'pst-cks' }, chip(d.spf.ok, 'SPF', d.spf.value), chip(d.dkim.ok, 'DKIM', d.dkim.selector ? 'selettore ' + d.dkim.selector : ''), chip(d.dmarc.ok, 'DMARC' + (d.dmarc.policy ? ' (p=' + d.dmarc.policy + ')' : ''), d.dmarc.value), d.mx ? chip(d.mx.ok, 'MX', (d.mx.hosts || []).join(', ')) : null),
        notes.length ? el('ul', { class: 'pst-notes' }, ...notes.map((n) => el('li', null, n))) : null);
    };
    const NF = Q.noonframe || {};
    return pad(err,
      el('div', { class: 'row' }, per, el('span', { class: 'grow' }), el('span', { class: 'muted pst-hint' }, 'Campagne di tutte le caselle')),
      el('div', { class: 'mail-state ' + advice[0] }, el('i'), el('span', null, advice[1])),
      el('div', { class: 'pst-kpis' },
        kpi(n0(T.sent), 'inviate'),
        kpi(n0(T.replied), 'risposte', +T.sent ? pct(T.replied, T.sent) + ' delle inviate' : null),
        kpi(n0(T.refused), 'non consegnate', +T.sent ? pct(T.refused, T.sent) + (+T.bounced ? ' · ' + n0(T.bounced) + ' tornate indietro' : '') : null, refusedRate > 0.05 && +T.sent >= 20 ? 'hot' : ''),
        kpi(n0((Q.optouts || {}).recent), 'disiscritti', 'in tutto ' + n0((Q.optouts || {}).total)),
        kpi(n0(T.queued), 'in coda'), +T.errors ? kpi(n0(T.errors), 'errori', 'mai partite', 'hot') : null),
      (Q.boxes || []).length ? el('section', { class: 'mail-sec' }, el('h2', null, 'Per casella'),
        el('div', { class: 'tblwrap' }, el('table', { class: 'tbl pst-qt' },
          el('thead', null, el('tr', null, ...['Casella', 'Oggi', 'Inviate', 'Risposte', 'Non consegnate', 'Ricevute', 'Scritte da te', 'Lettura'].map((h, i) => el('th', { class: i > 1 && i < 7 ? 'hide-m' : null }, h)))),
          el('tbody', null, ...Q.boxes.map((b) => el('tr', null,
            el('td', null, el('b', null, b.email), el('div', { class: 'muted pst-sm' }, (KIND[b.kind] || b.kind) + ' · ' + (BOX_ST[b.status] || [b.status])[0])),
            el('td', null, n0(b.sent_24h) + ' / ' + n0(b.daily_limit)),
            el('td', { class: 'hide-m' }, n0(b.sent)),
            el('td', { class: 'hide-m' }, n0(b.replied), +b.autos ? el('small', { class: 'muted' }, ' +' + n0(b.autos) + ' automatiche') : null),
            el('td', { class: 'hide-m' + (+b.refused ? ' pst-bad' : '') }, n0(b.refused)),
            el('td', { class: 'hide-m' }, n0(b.received)),
            el('td', { class: 'hide-m' }, n0(b.manual)),
            el('td', { class: b.sync_error ? 'pst-bad pst-sm' : 'muted pst-sm' }, b.sync_error ? b.sync_error : b.synced_at ? when(b.synced_at) : '—'))))))) : null,
      el('section', { class: 'mail-sec' }, el('h2', null, 'Domini'),
        el('p', { class: 'muted pst-lead' }, 'Se un dominio non ha SPF, DKIM e DMARC i provider (Gmail, Outlook) si fidano meno e mandano le email nello spam.'),
        (Q.domains || []).length ? el('div', { class: 'pst-doms' }, ...Q.domains.map(domCard)) : el('p', { class: 'muted' }, 'Nessuna casella collegata.')),
      el('section', { class: 'mail-sec' }, el('div', { class: 'row' }, el('h2', { class: 'grow' }, 'Disiscritti ', el('span', { class: 'muted' }, n0((Q.optouts || {}).total))), oq),
        el('p', { class: 'muted pst-lead' }, 'Non ricevono più né le campagne né le email di NoonFrame. Valgono per tutte le caselle.'),
        el('form', { class: 'row pst-addopt', novalidate: true, onsubmit: async (e) => {
          e.preventDefault();
          const v = add.value.trim().toLowerCase(); if (!EMAIL1.test(v)) { toast('Scrivi un\'email valida'); add.focus(); return; }
          try { await call('optout_add', { email: v }); add.value = ''; toast('Non riceverà più email'); const r = await call('quality', { days: P.qdays, q: P.oq, dns: false }); P.qual.optouts = r.optouts; P.qual.totals = r.totals; paintNow(); } catch (x) { toast(explain(x)); }
        } }, add, el('button', { class: 'btn sm', type: 'submit' }, 'Disiscrivi')),
        optBox),
      el('section', { class: 'mail-sec' }, el('h2', null, 'Email di NoonFrame'),
        el('p', { class: 'muted pst-lead' }, 'Quelle che partono da team@noonframe.com (agli utenti dell\'app e automatiche), nello stesso periodo.'),
        el('div', { class: 'pst-kpis' }, kpi(n0(NF.sent), 'consegnate al servizio'), kpi(n0(NF.failed), 'non riuscite', null, +NF.failed ? 'hot' : ''), kpi(n0(NF.pending), 'in coda adesso'))));
  }

  // ---------------------------------------------------------------- registrazione
  // posta nuova mentre la scheda Posta e' aperta: un controllo al minuto (la funzione legge le caselle ogni 2 minuti)
  setInterval(() => {
    if (!READY || !here() || P.tab !== 'posta' || document.visibilityState !== 'visible' || document.querySelector('.modal-bg') || !P.threads) return;
    Promise.all([loadAll(), loadThreads()]).then(() => { paintList(); paintNav(); paintTabCount(); }, () => {});
  }, 60000);
  // solo il numero sulla scheda «Posta», senza ridisegnare la pagina (la risposta che stai scrivendo resta dov'e')
  function paintTabCount() {
    const b = here() && document.querySelector('.pst-tabs [role="tab"]'); if (!b) return;
    let s = b.querySelector('.pst-n'); const n = unread();
    if (!n) { if (s) s.remove(); return; }
    if (!s) { s = el('span', { class: 'pst-n' }); b.append(s); }
    s.textContent = n > 99 ? '99+' : String(n);
  }

  EXT.push({
    match: (v) => v === 'mail',
    allowed: () => CAN('posta') || CAN('creators'),
    load: async (v, force) => {
      const t = P.tab = curTab();
      if (CAN('posta')) {
        if (!P.all) { const c = await cached('all'); if (c && !P.all) { P.all = c.v; paintBadge(); paintNow(); } }
        if (t === 'posta' && !P.threads && P.view === 'arrivo' && !P.box && !P.q) { const c = await cached('threads'); if (c && !P.threads) { P.threads = c.v.threads; P.more = c.v.more; P.tk = tkey(); paintNow(); } }
      }
      await fetchTab(t, force);
    },
    render: renderPosta,
    onEnter: () => {
      const MS_WHY = ['Serve l\'approvazione dell\'amministratore dell\'account Microsoft.', 'Il collegamento è stato annullato su Microsoft.', 'Microsoft non ha dato l\'accesso.',
        'Il collegamento è scaduto: riprova da «Collega con Microsoft».', 'Questo account Microsoft non ha una casella di posta.', 'Microsoft non ha confermato il collegamento: riprova.'];
      // ritorno da «Collega con Microsoft»: ?casella=collegata oppure ?casella=errore&motivo=...
      const q = new URLSearchParams(location.search), c = q.get('casella');
      if (c) {
        const why = MS_WHY.includes(q.get('motivo') || '') ? q.get('motivo') : '';   // solo i messaggi della funzione: niente testo libero dall'indirizzo
        q.delete('casella'); q.delete('motivo');
        history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
        if (CAN('posta')) { S.view = 'mail'; P.tab = 'caselle'; P.flash = c === 'collegata' ? { ok: true, text: 'Casella Microsoft collegata: la posta arriva tra un minuto.' } : { ok: false, text: why || 'Il collegamento con Microsoft non è riuscito: riprova.' }; }
      }
      // numero delle email da leggere nel menu: subito dal dispositivo, dal server se e' vecchio di oltre 10 minuti
      if (CAN('posta')) cached('all').then((x) => { if (x && !P.all) { P.all = x.v; paintBadge(); } if (!x || Date.now() - x.at > 10 * 60e3) loadAll().catch(() => {}); });
    },
    onLoad: () => paintBadge(),
  });
})();
