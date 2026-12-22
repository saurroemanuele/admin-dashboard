// Sezione "Calendario" (view `cal`, ogni persona del team, 21 dic 2026). Emanuele: «una sezione apposta come tipo calendar ma interna
// al pannello, che poi ogni utente vede il proprio … in modo che gli agenti mi possono fissare le cose … tipo sto aggiungendo delle cose
// che ogni settimana devo fare dei check e così sono sicuro che non mi scordo». Modello: il Calendario di Astral Page (settimana, mese,
// elenco; sul telefono giorno ed elenco), con in più i check da segnare, le ripetizioni e la fascia «Rimasti indietro».
// Server: rotte di admin_call (migrazione 20261221231500_yunoly_calendario di VODcut): `cal` (un periodo, al massimo 100 giorni),
// `cal_due` (numeri per la campanella e il menu), `cal_save` (op save, delete, restore, done). Il server usa sempre l'email di chi
// chiama: ognuno vede e cambia solo il suo calendario. Le tre rotte sono in CACHE_PASS (app.js): mai dalla cache, e salvare non
// svuota la cache delle altre sezioni. Agenti, Muse e Claude fissano le voci con admin_api.cal_agent_add (source agente/muse/claude):
// qui si vede chi l'ha fissata. Vista e filtri restano su questo dispositivo (localStorage nf.admin.cal.view, nf.admin.cal.show).
// Testi dal database (titoli, note, nomi) sempre con el() (nodi di testo); link solo https.
// Seconda parte (21 dic 2026, migrazione 20261221234500_yunoly_calendario_team_google; Emanuele: «voglio anche poter collegare il mio
// calendar google … devo poter mettere call meet instant, o anche poter invitare altre persone … selezionare delle task da dare al team»):
// «Per chi» (una voce data a un'altra persona del team: lei la vede e la segna, chi l'ha data la vede come «Per …»), «Invita» (team ed
// email esterne; gli esterni li invita Google), «Google Meet», «Call adesso» e il pulsante Google Calendar. Le voci portano rel
// (mio, ricevuto, dato, invito): solo chi ha creato una voce la cambia. Google passa dalla funzione «calendario» (VODcut, ops google,
// google_start, google_off, sync, meet_now): ognuno collega il suo account, il codice di Google resta cifrato sul server. Dopo il login
// la funzione rimanda a /?calendario=google o ?calendario=errore&motivo=<codice> (solo i codici di GERR). Con il server di prima
// (cal senza «google») niente di tutto questo si vede.
// Terza parte (22 dic 2026, migrazione 20261222030000_yunoly_calendario_google_lettura; Emanuele: «vorrei che leggesse anche il calendar,
// se io faccio una modifica nel calendar su google nel mio non cambia in tempo reale e devo toglierlo io… e poi deve poter leggere tutto
// quanto quello che già c'è»): `cal` restituisce anche gli eventi di Google del periodo (gitems, già divisi per giorno, col colore e il
// nome del calendario; chiave 'g|…', kind 'google'). Si vedono in tutte le viste col filtro «Google» e si aprono in sola lettura
// (gWin, «Apri in Google Calendar» solo verso google.com/calendar). Le voci del pannello cambiate o tolte su Google tornano dal server.
// Nella finestra di Google: i calendari da mostrare (op cal_show; il principale sempre) e «Aggiorna adesso» (op pull). Con Google
// collegato la sezione si rilegge da sola ogni 20 secondi mentre è aperta (tick: ridisegna solo se qualcosa è cambiato, la settimana
// resta dov'era) e all'apertura chiede una lettura veloce (pull soft).
(function () {
  'use strict';
  SUB.Calendario = 'Solo tuo: eventi e check da segnare, anche quelli che ti fissano agenti e Muse.';

  const VIEW_KEY = 'nf.admin.cal.view', SHOW_KEY = 'nf.admin.cal.show';
  const H0 = 0, H1 = 24, ROW = 48;   // tutta la giornata (si apre sulle 7.30) e altezza di un'ora
  const DOW = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
  const DOW1 = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
  const DOWL = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
  const REP = [['', 'Mai'], ['giorno', 'Ogni giorno'], ['settimana', 'Ogni settimana'], ['2settimane', 'Ogni 2 settimane'], ['mese', 'Ogni mese']];
  const DUR = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 ora'], [90, '1 ora e mezza'], [120, '2 ore'], [180, '3 ore'], [240, '4 ore']];
  const VIEWS = [['settimana', 'Settimana', 'Giorno'], ['mese', 'Mese', 'Mese'], ['elenco', 'Elenco', 'Elenco']];
  const ERR = {
    bad_title: 'Scrivi cosa devi fare (al massimo 140 caratteri).', bad_link: 'Il link deve iniziare con https://', bad_when: 'Scegli un giorno e un’ora validi.',
    bad_duration: 'La durata non va bene.', bad_repeat: 'Scegli almeno un giorno della settimana.', bad_until: 'La fine della ripetizione viene prima dell’inizio.',
    bad_notes: 'Le note sono troppo lunghe.', not_found: 'Questa voce non c’è più: forse l’hai già cancellata.', bad_occ: 'Questa volta non c’è più nel calendario.',
    too_many: 'Hai già 2.000 voci: cancellane qualcuna.', bad_range: 'Periodo non valido.', bad_state: 'Stato non valido.',
    bad_for: 'Questa persona non è più nel team.', bad_guests: 'Controlla le email degli invitati.', too_many_guests: 'Al massimo 20 invitati.',
    need_google: 'Per il Meet e per invitare chi è fuori dal team collega il tuo Google Calendar.', only_mine: 'Inviti e Meet si mettono solo sulle voci tue, non su quelle che dai a un altro.',
    bad_meet: 'Meet non valido.',
  };
  // ritorno dal login con Google (?calendario=errore&motivo=…): solo questi codici, mai testo libero dall'indirizzo
  const GERR = {
    annullato: 'Hai annullato il collegamento su Google.', scaduto: 'Il collegamento è scaduto: riprova da «Collega Google».',
    permesso: 'Su Google serve la spunta sul calendario: ricollega e lasciala accesa.', nessun_codice: 'Google non ha dato un accesso che dura: ricollega e conferma tutte le richieste.',
    errore: 'Google non ha confermato il collegamento: riprova.', non_pronto: 'Il collegamento con Google Calendar non è ancora pronto.',
  };
  const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
  const MEET = /^https:\/\/meet\.google\.com\/[a-z0-9-]{3,40}$/;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const GLINK = /^https:\/\/(www\.google\.com\/calendar\/|calendar\.google\.com\/)/;   // come htmlLinkOk della funzione

  // ------------------------------------------------------------------ date (ora del dispositivo: il team lavora in Italia, il server usa Roma)
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const monday = (d) => addDays(d, -((d.getDay() + 6) % 7));
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const dayOf = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fmt = (d, o) => new Intl.DateTimeFormat('it-IT', o).format(d).replace(/\./g, '');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const hm = (d) => String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0');
  const isoDow = (d) => ((d.getDay() + 6) % 7) + 1;   // 1 = lunedì … 7 = domenica
  const durTxt = (m) => (m < 60 ? m + ' min' : m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : Math.floor(m / 60) + (m === 60 ? ' ora' : ' ore'));
  const dayName = (d) => { const t = today0(); return same(d, t) ? 'Oggi' : same(d, addDays(t, 1)) ? 'Domani' : same(d, addDays(t, -1)) ? 'Ieri' : cap(fmt(d, { weekday: 'long' })); };
  const longDay = (d) => { const t = today0(); const near = same(d, t) || same(d, addDays(t, 1)) || same(d, addDays(t, -1)); return (near ? dayName(d) + ', ' : '') + fmt(d, { weekday: near ? undefined : 'long', day: 'numeric', month: 'long', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' }); };

  const phone = () => matchMedia('(max-width: 640px)').matches;
  const saved = (k, ok, def) => { try { const v = localStorage.getItem(k); return ok(v) ? v : def; } catch (e) { return def; } };
  const C = S.cal = {
    view: saved(VIEW_KEY, (v) => VIEWS.some(([k]) => k === v), ''),
    day: today0(),
    show: (() => { const d = { evento: true, check: true, google: true }; try { const v = JSON.parse(localStorage.getItem(SHOW_KEY) || 'null'); return v && typeof v === 'object' ? { evento: v.evento !== false, check: v.check !== false, google: v.google !== false } : d; } catch (e) { return d; } })(),
    items: null, late: [], err: '', off: false, due: null, lateAll: false,
    v2: false, google: null, people: null, flash: null,   // v2 = server con compiti, inviti e Google; google = stato del proprio Google (mai il codice)
    gitems: [], soft: 0, sig: '',   // eventi di Google del periodo; ultima lettura veloce chiesta; firma dei dati a schermo
  };
  const myEmail = () => String((ME && ME.email) || '').toLowerCase();
  const googleOk = () => !!(C.google && C.google.status === 'ok');
  const nameOf = (e) => { const p = (C.people || []).find((x) => x.email === e); return p ? p.name : e; };
  const view = () => C.view || (phone() ? 'elenco' : 'settimana');
  let MAIN = null, BODY = null, busy = 0;

  // ------------------------------------------------------------------ server
  const codeOf = (e) => { const x = /\b(bad_[a-z]+|not_found|too_many_guests|too_many|need_google|only_mine)\b/.exec(String((e && e.message) || '')); return x ? x[1] : ''; };
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const errText = (e) => ERR[codeOf(e)] || explain(e);
  const norm = (x) => ({ ...x, d: new Date(x.at), key: x.id + '|' + x.occ });
  // un pezzo (un giorno) di un evento di Google, con i campi che servono al disegno delle voci del pannello
  const gnorm = (g) => {
    const d = new Date(g.at), e = new Date(g.end);
    return { ...g, kind: 'google', d, key: 'g|' + g.key, duration_min: Math.max(0, Math.round((e - d) / 60e3)), color: HEX.test(String(g.color || '')) ? g.color : '' };
  };

  function range() {
    const v = view();
    if (v === 'settimana') { const from = phone() ? C.day : monday(C.day); return { from, to: addDays(from, phone() ? 1 : 7) }; }
    if (v === 'mese') { const first = new Date(C.day.getFullYear(), C.day.getMonth(), 1); const from = monday(first); return { from, to: addDays(from, 42), first }; }
    return { from: C.day, to: addDays(C.day, 14) };
  }
  async function fetchRange() {
    const my = ++busy, r = range();
    try {
      const d = await sql('cal', { from: r.from.toISOString(), to: r.to.toISOString() });
      if (my !== busy) return false;
      C.items = (d.items || []).map(norm); C.late = (d.late || []).map(norm); C.err = ''; C.off = false;
      C.gitems = Array.isArray(d.gitems) ? d.gitems.filter((g) => g && typeof g.key === 'string' && g.at && g.end).map(gnorm) : [];
      C.v2 = !!d && Object.prototype.hasOwnProperty.call(d, 'google'); C.google = (C.v2 && d.google) || null;
    } catch (e) {
      if (my !== busy) return false;
      if (isOff(e)) C.off = true; else C.err = errText(e);
      if (!C.items) C.items = [];
    }
    return true;
  }
  async function fetchDue() {
    try { C.due = await sql('cal_due'); } catch (e) { C.due = null; }
    S.calDue = C.due; paintBadge();
    document.dispatchEvent(new Event('nf:ntf'));   // studio.js ridisegna la campanella
  }
  async function refresh() { paintRange(); if (await fetchRange()) paintBody(); }
  async function afterChange() { await Promise.all([fetchRange(), fetchDue()]); paint(); }
  // persone del team da scegliere in «Per chi» e «Invita» (solo nome ed email di chi è attivo)
  async function loadPeople() {
    if (C.people || !C.v2) return C.people || [];
    try { const d = await sql('cal_people'); C.people = Array.isArray(d && d.people) ? d.people.filter((p) => p && typeof p.email === 'string') : []; } catch (e) { C.people = []; }
    return C.people;
  }
  // la funzione «calendario» (Google): il server chiede di nuovo il codice a 6 cifre con «gate», si riprova una volta
  async function gcall(op, body, again) {
    if (!READY) throw { message: 'Accesso scaduto: entra di nuovo.' };
    let res;
    try { res = await sb.functions.invoke('calendario', { body: Object.assign({ op }, body || {}) }); }
    catch (e) { throw { message: navigator.onLine ? 'Google Calendar non risponde: riprova tra poco.' : 'Connessione assente: controlla internet e riprova.' }; }
    if (res.error) {
      let msg = '', st = 0, g = '';
      try { st = res.error.context.status; const j = await res.error.context.json(); msg = typeof j.error === 'string' ? j.error : ''; g = gateOf(j.gate || ''); } catch (e) { /* risposta non leggibile */ }
      if (g && !again && await reauth(g)) return gcall(op, body, true);
      throw { status: st, message: msg || (st === 404 ? 'Il collegamento con Google non è ancora online.' : navigator.onLine ? 'Google Calendar non risponde: riprova tra poco.' : 'Connessione assente: controlla internet e riprova.') };
    }
    return res.data;
  }
  const gMsg = (e) => String((e && e.message) || 'Qualcosa non ha funzionato. Riprova tra poco.').slice(0, 300);
  // dopo un salvataggio: la voce va subito sul tuo Google (il giro del server ogni minuto è la rete di sicurezza)
  function syncSoon(id) {
    if (!googleOk() || !id) return;
    gcall('sync', { id }).then((r) => { if (r && r.g_state === 'errore') toast(r.g_error || 'Questa voce non è arrivata su Google: aprila per riprovare.'); return afterChange(); }).catch(() => { /* ci pensa il giro del server */ });
  }

  // numero accanto a «Calendario» nel menu: check di oggi ancora da fare + rimasti indietro (rosso se ce ne sono indietro)
  function paintBadge() {
    const b = document.getElementById('calBadge'); if (!b) return;
    const late = C.due ? +C.due.late || 0 : 0, n = C.due ? late + (+C.due.today || 0) : 0;
    b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n); b.classList.toggle('bad', late > 0);
    b.setAttribute('aria-label', late ? late + ' rimasti indietro' : n + ' da fare oggi');
  }

  // ------------------------------------------------------------------ testi di una voce
  const isLate = (x) => x.kind === 'check' && !x.state && x.d < today0();
  function repTxt(x) {
    if (!x.repeat) return '';
    let t = '';
    if (x.repeat === 'giorno') t = 'Ogni giorno';
    else if (x.repeat === 'mese') t = 'Ogni mese, il ' + new Date(x.starts_at).getDate();
    else {
      const days = (x.repeat_days && x.repeat_days.length ? x.repeat_days : [isoDow(new Date(x.starts_at))]).map((n) => DOWL[n - 1]);
      const list = days.length === 7 ? 'tutti i giorni' : days.length === 5 && days.join() === DOWL.slice(0, 5).join() ? 'dal lunedì al venerdì'
        : days.length > 1 ? days.slice(0, -1).join(', ') + ' e ' + days[days.length - 1] : days[0];
      t = (x.repeat === '2settimane' ? 'Ogni 2 settimane, ' : 'Ogni ') + (days.length === 1 ? list : (x.repeat === '2settimane' ? '' : 'settimana, ') + list);
    }
    if (x.repeat_until) t += ', fino al ' + fmt(dayOf(x.repeat_until), { day: 'numeric', month: 'short', year: dayOf(x.repeat_until).getFullYear() === today0().getFullYear() ? undefined : 'numeric' });
    return t;
  }
  const byTxt = (x) => (x.source && x.source !== 'io' ? (x.source === 'agente' ? 'Fissato dal reparto ' : 'Fissato da ') + (x.source_name || (x.source === 'muse' ? 'Muse' : x.source === 'claude' ? 'Claude Code' : 'un agente')) : '');
  const whenTxt = (x) => (x.all_day ? 'Tutto il giorno' : hm(x.d) + (x.kind === 'evento' && x.duration_min ? '–' + hm(new Date(x.d.getTime() + x.duration_min * 60e3)) : ''));
  // chi c'entra: «Da Anna» (te l'ha data), «Per Anna» (l'hai data tu), «Invito di Anna»
  const relTxt = (x) => (x.rel === 'ricevuto' ? 'Da ' + (x.by_name || x.by_email || 'un collega') : x.rel === 'dato' ? 'Per ' + (x.owner_name || x.owner) : x.rel === 'invito' ? 'Invito di ' + (x.owner_name || x.owner) : '');
  const canEdit = (x) => !x.rel || x.rel === 'mio' || x.rel === 'dato';
  const guestList = (x) => (Array.isArray(x.guests) ? x.guests.map((g) => String((g && g.email) || '')).filter(Boolean) : []);
  const sub = (x) => [x.kind === 'check' ? 'Check' : '', relTxt(x), repTxt(x), x.state === 'fatto' ? 'Fatto' : x.state === 'saltato' ? 'Saltato' : isLate(x) ? 'Rimasto indietro' : '',
    x.meet ? 'Meet' : '', guestList(x).length ? (guestList(x).length === 1 ? '1 invitato' : guestList(x).length + ' invitati') : '', byTxt(x)].filter(Boolean).join(' · ');
  // eventi di Google: titolo (su Google possono non averlo), la tua risposta, la riga sotto, colore del calendario
  const gtitle = (x) => x.title || '(senza titolo)';
  const MY = { declined: 'Hai detto di no', tentative: 'Forse', needsAction: 'Da rispondere' };
  const gsub = (x) => [x.cal_name, x.multi ? 'Più giorni' : '', x.location, MEET.test(String(x.meet_url || '')) ? 'Meet' : '', MY[x.my_status] || '', x.moved ? 'Spostata su Google' : ''].filter(Boolean).join(' · ');
  const gcls = (x) => (x.my_status === 'declined' ? ' is-declined' : x.my_status === 'tentative' || x.my_status === 'needsAction' ? ' is-maybe' : '');
  const gstyle = (x) => (x.color ? '--gc:' + x.color : '');

  // ------------------------------------------------------------------ disegno
  const svgI = (d) => { const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'cl-i' }); for (const p of [].concat(d)) s.append(svgEl('path', { d: p })); return s; };
  const I = { left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6', plus: ['M12 5v14', 'M5 12h14'], check: 'M5 12.5l4.5 4.5L19 7.5',
    edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'], trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'], link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
    video: ['M15 10.5 20 7.5v9l-5-3', 'M4 7h11v10H4Z'], cal: ['M8 3v4', 'M16 3v4', 'M3.5 10h17', 'M5.5 5h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z'],
    copy: ['M9 9h11v11H9Z', 'M5 15H4V4h11v1'], x: ['M6 6l12 12', 'M18 6 6 18'] };

  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'cal' || !MAIN) return;
    const add = el('button', { class: 'btn primary', type: 'button', onclick: () => editWin(null, null) }, svgI(I.plus), 'Nuovo');
    if (C.off) {
      rc(MAIN, head('Calendario'), el('div', { class: 'body' }, el('div', { class: 'ov cl' }, el('div', { class: 'cl-off' },
        el('b', null, 'Il calendario non è ancora acceso'),
        el('span', null, 'Manca la migrazione 20261221231500_yunoly_calendario di VODcut: si lancia dall’editor SQL di Supabase.')))));
      return;
    }
    const keys = el('div', { class: 'cl-keys', role: 'group', 'aria-label': 'Cosa vedi' },
      ...[['evento', 'Eventi'], ['check', 'Check']].concat(C.v2 && (C.google || C.gitems.length) ? [['google', 'Google']] : []).map(([k, l]) => el('button', { type: 'button', class: 'cl-key', 'aria-pressed': String(C.show[k]),
        onclick: (e) => { C.show[k] = !C.show[k]; e.currentTarget.setAttribute('aria-pressed', String(C.show[k])); try { localStorage.setItem(SHOW_KEY, JSON.stringify(C.show)); } catch (x) { /* */ } paintBody(); } },
        el('i', { class: 'cl-sw k-' + k, 'aria-hidden': 'true' }), l)));
    const seg = el('div', { class: 'seg cl-views', role: 'radiogroup', 'aria-label': 'Vista' }, ...VIEWS.map(([k, l, lp]) => el('button', {
      type: 'button', role: 'radio', 'data-v': k, 'aria-checked': String(view() === k), 'aria-pressed': String(view() === k), tabindex: view() === k ? '0' : '-1',
      onclick: () => setView(k),
    }, phone() ? lp : l)));
    seg.addEventListener('keydown', (e) => {
      const i = VIEWS.findIndex(([k]) => k === view()), n = VIEWS.length;
      const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : -1;
      if (j < 0) return; e.preventDefault(); setView(VIEWS[j][0]); const b = MAIN.querySelector('.cl-views [data-v="' + VIEWS[j][0] + '"]'); if (b) b.focus();
    });
    const tools = el('div', { class: 'cl-tools' },
      el('div', { class: 'cl-nav' },
        el('button', { class: 'btn sm', type: 'button', onclick: () => { C.day = today0(); refresh(); } }, 'Oggi'),
        el('button', { class: 'btn sm cl-ib', type: 'button', 'aria-label': 'Indietro', onclick: () => step(-1) }, svgI(I.left)),
        el('button', { class: 'btn sm cl-ib', type: 'button', 'aria-label': 'Avanti', onclick: () => step(1) }, svgI(I.right)),
        el('b', { class: 'cl-range', id: 'clRange', 'aria-live': 'polite' }, rangeText())),
      keys, seg);
    BODY = el('div', { class: 'cl-body', id: 'clBody' });
    const flash = C.flash ? el('div', { class: 'cl-flash' + (C.flash.ok ? ' is-ok' : ' is-bad'), role: 'status' }, el('span', null, C.flash.text),
      el('button', { class: 'btn sm cl-ib', type: 'button', 'aria-label': 'Chiudi l’avviso', onclick: () => { C.flash = null; paint(); } }, svgI(I.x))) : null;
    // Google Calendar e «Call adesso» solo col server nuovo
    const gBtn = C.v2 ? googleBtn() : null;
    const call = C.v2 ? el('button', { class: 'btn cl-call-b', type: 'button', 'aria-label': 'Call adesso con Google Meet', onclick: () => callWin() }, svgI(I.video), el('span', { class: 'cl-bl' }, 'Call adesso')) : null;
    rc(MAIN, head('Calendario', gBtn, call, add), el('div', { class: 'body' }, el('div', { class: 'ov cl' }, flash, tools, el('div', { id: 'clLate' }), BODY)));
    paintBody();
  }
  // pulsante del proprio Google Calendar: punto verde = collegato, giallo = voci da sistemare, rosso = da ricollegare
  function googleBtn() {
    const g = C.google;
    const st = !g ? 'off' : g.status !== 'ok' ? 'bad' : g.failed ? 'warn' : 'ok';
    const label = !g ? 'Collega Google' : g.status !== 'ok' ? 'Ricollega Google' : 'Google Calendar';
    const aria = !g ? 'Collega il tuo Google Calendar' : g.status !== 'ok' ? 'Google Calendar da ricollegare' : g.failed ? 'Google Calendar: ' + g.failed + ' voci non arrivate' : 'Google Calendar collegato';
    return el('button', { class: 'btn cl-gbtn is-' + st, type: 'button', 'aria-label': aria, title: aria, onclick: () => googleWin() },
      svgI(I.cal), el('span', { class: 'cl-bl' }, label), g ? el('i', { class: 'cl-gdot', 'aria-hidden': 'true' }) : null);
  }
  function setView(k) { C.view = k; try { localStorage.setItem(VIEW_KEY, k); } catch (e) { /* */ } paint(); refresh(); }
  function step(dir) {
    const v = view();
    if (v === 'mese') { const d = new Date(C.day); d.setDate(1); d.setMonth(d.getMonth() + dir); C.day = d; }
    else C.day = addDays(C.day, dir * (v === 'settimana' ? (phone() ? 1 : 7) : 14));
    refresh();
  }
  function rangeText() {
    const v = view(), r = range();
    if (v === 'mese') return cap(fmt(r.first, { month: 'long', year: 'numeric' }));
    if (v === 'settimana' && phone()) return cap(fmt(r.from, { weekday: 'long', day: 'numeric', month: 'long' }));
    const last = addDays(r.to, -1);
    const a = fmt(r.from, { day: 'numeric', month: r.from.getMonth() === last.getMonth() ? undefined : 'short' });
    return a + ' – ' + fmt(last, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function paintRange() {
    const t = document.getElementById('clRange'); if (t) t.textContent = rangeText();
    if (MAIN) MAIN.querySelectorAll('.cl-views [data-v]').forEach((b) => { const on = b.dataset.v === view(); b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-pressed', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  const find = (k) => (C.items || []).concat(C.late, C.gitems).find((x) => x.key === k);

  // keep = ridisegno dopo un aggiornamento da solo: la settimana e la pagina restano dove erano
  function paintBody(keep) {
    if (!BODY || !BODY.isConnected) return;
    const sc0 = keep ? BODY.querySelector('.cl-wk-scroll') : null, top0 = sc0 ? sc0.scrollTop : null;
    const pg = keep ? BODY.closest('.body') : null, pgTop = pg ? pg.scrollTop : null;
    paintRange();
    paintLate();
    if (C.items === null) { rc(BODY, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    C.sig = sigOf();
    const list = C.items.concat(C.gitems).filter((x) => C.show[x.kind]).sort((a, b) => a.d - b.d || (b.all_day ? 1 : 0) - (a.all_day ? 1 : 0));
    const v = view();
    rc(BODY, C.err ? el('div', { class: 'err' }, C.err) : null, v === 'settimana' ? week(list) : v === 'mese' ? month(list) : agenda(list));
    const sc = BODY.querySelector('.cl-wk-scroll');
    if (sc && top0 != null) sc.scrollTop = top0;
    else if (sc) {   // la giornata parte dalla prima cosa (o dalle 8), non da mezzanotte
      // la seconda metà di un evento di Google su più giorni (da mezzanotte) non conta: non è la prima cosa della giornata
      const timed = list.filter((x) => !x.all_day && !(x.kind === 'google' && x.multi && x.d.getHours() === 0 && x.d.getMinutes() === 0)), h0 = Number(sc.dataset.h0);
      const first = timed.length ? Math.min(...timed.map((x) => x.d.getHours())) : 8;
      sc.scrollTop = Math.max(0, (Math.min(first, 8) - h0 - 0.5) * ROW);
    }
    fitWeek();
    if (pg && pgTop != null) pg.scrollTop = pgTop;
  }
  // firma di quello che si vede: l'aggiornamento da solo ridisegna solo se cambia
  const sigOf = () => { try { return JSON.stringify([C.items, C.late, C.gitems, C.google, C.err]); } catch (e) { return String(Math.random()); } };

  // sul computer la settimana riempie lo schermo: scorre solo la griglia, mai la pagina (così niente barre doppie)
  function fitWeek() {
    const sc = BODY && BODY.isConnected && BODY.querySelector('.cl-wk-scroll'), b = sc && sc.closest('.body');
    if (!sc || !b) return;
    if (phone()) { sc.style.maxHeight = ''; return; }
    const off = sc.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop;
    const h = b.clientHeight - off - 40;
    sc.style.maxHeight = Math.max(300, h) + 'px';
    const over = b.scrollHeight - b.clientHeight;
    if (over > 0) sc.style.maxHeight = Math.max(300, h - over) + 'px';
  }
  let fitT = 0;
  window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitWeek, 120); });

  // fascia «Rimasti indietro»: i check degli ultimi 14 giorni non segnati, in tutte le viste
  function paintLate() {
    const box = document.getElementById('clLate'); if (!box) return;
    const L = C.show.check ? C.late : [];
    if (!L.length) { rc(box); return; }
    const shown = C.lateAll ? L : L.slice(0, 4);
    rc(box, el('section', { class: 'cl-late', 'aria-label': 'Rimasti indietro' },
      el('div', { class: 'cl-late-h' }, el('b', null, L.length === 1 ? '1 check rimasto indietro' : L.length + ' check rimasti indietro'),
        el('span', null, 'Segnali come fatti o saltati: restano qui finché non lo fai.')),
      el('div', { class: 'cl-rows' }, ...shown.map((x) => row(x, cap(fmt(x.d, { weekday: 'short', day: 'numeric', month: 'short' })) + (x.all_day ? '' : ', ' + hm(x.d))))),
      L.length > 4 ? el('button', { class: 'btn sm ghost cl-more', type: 'button', onclick: () => { C.lateAll = !C.lateAll; paintLate(); fitWeek(); } }, C.lateAll ? 'Mostra meno' : 'Vedi tutti (' + L.length + ')') : null));
  }

  // riga di elenco: a sinistra il cerchio da spuntare (solo i check), poi la voce (apre la finestra)
  function row(x, when) {
    if (x.kind === 'google') return el('div', { class: 'cl-row k-google' + gcls(x) },
      el('span', { class: 'cl-row-t num' }, when), el('i', { class: 'cl-sw k-google', style: gstyle(x) || null, 'aria-hidden': 'true' }),
      el('button', { class: 'cl-row-b', type: 'button', onclick: () => itemWin(x.key) },
        el('span', { class: 'cl-row-tx' }, el('b', null, gtitle(x)), gsub(x) ? el('small', null, gsub(x)) : null), svgI(I.right)));
    const tick = x.kind === 'check' && x.rel !== 'invito' ? el('button', { class: 'cl-tick' + (x.state ? ' is-' + x.state : ''), type: 'button', role: 'checkbox', 'aria-checked': String(x.state === 'fatto'),
      'aria-label': (x.state === 'fatto' ? 'Fatto: ' : 'Segna come fatto: ') + x.title, onclick: () => setDone(x, x.state ? null : 'fatto') }, svgI(I.check))
      : el('i', { class: 'cl-sw k-' + x.kind, 'aria-hidden': 'true' });
    return el('div', { class: 'cl-row' + (x.state ? ' is-' + x.state : '') + (isLate(x) ? ' is-late' : '') + (x.rel && x.rel !== 'mio' ? ' rel-' + x.rel : '') },
      el('span', { class: 'cl-row-t num' }, when), tick,
      el('button', { class: 'cl-row-b', type: 'button', onclick: () => itemWin(x.key) },
        el('span', { class: 'cl-row-tx' }, el('b', null, x.title), sub(x) ? el('small', null, sub(x)) : null), svgI(I.right)));
  }

  function evBtn(x, style, short) {
    if (x.kind === 'google') return el('button', { type: 'button', class: 'cl-ev k-google' + (short ? ' is-short' : '') + gcls(x),
      style: [style, gstyle(x)].filter(Boolean).join(';') || null, 'data-k': x.key, 'aria-label': [x.all_day ? 'Tutto il giorno' : hm(x.d), gtitle(x), gsub(x)].filter(Boolean).join(', ') },
    el('b', null, gtitle(x)), x.all_day ? null : el('small', { class: 'num' }, hm(x.d)));
    return el('button', { type: 'button', class: 'cl-ev k-' + x.kind + (short ? ' is-short' : '') + (x.state ? ' is-' + x.state : '') + (isLate(x) ? ' is-late' : '') + (x.source !== 'io' ? ' by-ag' : '') + (x.rel && x.rel !== 'mio' ? ' rel-' + x.rel : ''),
      style, 'data-k': x.key, 'aria-label': [x.all_day ? 'Tutto il giorno' : hm(x.d), x.title, sub(x)].filter(Boolean).join(', ') },
    x.kind === 'check' ? el('i', { class: 'cl-ev-c', 'aria-hidden': 'true' }, x.state === 'fatto' ? svgI(I.check) : null) : null,
    el('b', null, x.title), x.all_day ? null : el('small', { class: 'num' }, hm(x.d)));
  }
  const onPick = (box) => box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (b) { itemWin(b.dataset.k); return; }
    const d = e.target.closest('[data-day]'); if (d) { C.day = new Date(Number(d.dataset.day)); C.view = phone() ? 'elenco' : 'settimana'; try { localStorage.setItem(VIEW_KEY, C.view); } catch (x) { /* */ } paint(); refresh(); }
  });

  // ---------- settimana (giorno sul telefono)
  function week(list) {
    const r = range(), n = phone() ? 1 : 7, now = new Date();
    const days = Array.from({ length: n }, (_, i) => addDays(r.from, i));
    const timed = list.filter((x) => !x.all_day), allDay = list.filter((x) => x.all_day);
    const showNow = days.some((d) => same(d, now));
    const endH = (x) => Math.min(24, Math.ceil((x.d.getHours() * 60 + x.d.getMinutes() + Math.max(x.duration_min, 20)) / 60));
    const h0 = Math.min(H0, ...timed.map((x) => x.d.getHours()));
    const h1 = Math.max(H1, showNow ? Math.min(24, now.getHours() + 1) : 0, ...timed.map(endH));
    const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
    const col = (d) => {
      const mine = timed.filter((x) => same(x.d, d)).sort((a, b) => a.d - b.d);
      // voci che si sovrappongono: affiancate, ma solo dentro il loro gruppo (il resto della giornata resta a tutta larghezza)
      const placed = []; let group = [], lanes = [], end = -1;
      const flush = () => { const w = Math.max(1, lanes.length); group.forEach((p) => { p.w = w; }); group = []; lanes = []; end = -1; };
      mine.forEach((x) => {
        const s = x.d.getHours() + x.d.getMinutes() / 60, e = s + Math.max(x.duration_min || 0, 20) / 60;
        if (s >= end) flush();
        let l = lanes.findIndex((t) => t <= s); if (l < 0) { l = lanes.length; lanes.push(e); } else lanes[l] = e;
        end = Math.max(end, e);
        const p = { x, s, e, l }; group.push(p); placed.push(p);
      });
      flush();
      const c = el('div', { class: 'cl-wk-col' + (same(d, now) ? ' is-today' : '') + (d < today0() ? ' is-past' : ''), 'data-date': String(d.getTime()) },
        ...hours.map(() => el('i', { class: 'cl-wk-slot', 'aria-hidden': 'true' })),
        same(d, now) ? el('i', { class: 'cl-wk-now', style: 'top:' + ((now.getHours() + now.getMinutes() / 60 - h0) * ROW).toFixed(0) + 'px', 'aria-hidden': 'true' }) : null,
        ...placed.map((p) => { const ht = Math.max(22, (p.e - p.s) * ROW - 3); return evBtn(p.x, 'top:' + ((p.s - h0) * ROW + 1).toFixed(0) + 'px;height:' + ht.toFixed(0) + 'px;left:calc(' + (p.l / p.w * 100).toFixed(2) + '% + 2px);width:calc(' + (100 / p.w).toFixed(2) + '% - 4px)', ht < 40); }));
      // clic su uno spazio vuoto: nuova voce a quell'ora (mezz'ora più vicina)
      c.addEventListener('click', (e) => {
        if (e.target.closest('[data-k]')) return;
        const y = e.clientY - c.getBoundingClientRect().top, mins = Math.max(0, Math.min((h1 - h0) * 60 - 30, Math.floor((y / ROW) * 2) * 30));
        const at = new Date(d); at.setHours(h0, 0, 0, 0); at.setMinutes(at.getMinutes() + mins);
        editWin(null, { at });
      });
      return c;
    };
    // l'intestazione sta dentro l'area che scorre (fissata in alto): così le colonne combaciano anche con la barra di scorrimento di Windows
    const top = el('div', { class: 'cl-wk-top' },
      el('div', { class: 'cl-wk-head' }, el('span', { 'aria-hidden': 'true' }), ...days.map((d) => el('button', { type: 'button',
        class: 'cl-wk-day' + (same(d, now) ? ' is-today' : d < today0() ? ' is-past' : ''), 'data-day': String(d.getTime()),
        'aria-label': longDay(d) }, el('small', null, DOW[(d.getDay() + 6) % 7]), el('b', { class: 'num' }, String(d.getDate()))))),
      allDay.length ? el('div', { class: 'cl-wk-all' }, el('span', { class: 'cl-wk-all-l' }, 'tutto il giorno'),
        ...days.map((d) => el('div', { class: 'cl-wk-all-c' }, ...allDay.filter((x) => same(x.d, d)).map((x) => evBtn(x, '', true))))) : null);
    const grid = el('div', { class: 'cl-wk', style: '--n:' + n + ';--row:' + ROW + 'px' },
      el('div', { class: 'cl-wk-scroll', 'data-h0': String(h0) }, top, el('div', { class: 'cl-wk-grid' },
        el('div', { class: 'cl-wk-hours', 'aria-hidden': 'true' }, ...hours.map((h) => el('span', { class: 'num' }, el('i', null, String(h).padStart(2, '0') + '.00')))),
        ...days.map(col))));
    onPick(grid);
    return el('div', null, grid, list.length ? null : el('p', { class: 'cl-none' }, empty()));
  }

  // ---------- mese
  function month(list) {
    const r = range(), now = new Date();
    const cells = Array.from({ length: 42 }, (_, i) => addDays(r.from, i));
    const box = el('div', { class: 'cl-mo' }, el('div', { class: 'cl-mo-dow', 'aria-hidden': 'true' }, ...DOW.map((d) => el('span', null, d))),
      el('div', { class: 'cl-mo-grid' }, ...cells.map((d) => {
        const mine = list.filter((x) => same(x.d, d)), out = d.getMonth() !== r.first.getMonth();
        return el('div', { class: 'cl-mo-cell' + (out ? ' is-out' : '') + (same(d, now) ? ' is-today' : '') + (mine.length ? ' has-ev' : '') + (mine.some(isLate) ? ' has-late' : '') },
          el('button', { type: 'button', class: 'cl-mo-n num', 'data-day': String(d.getTime()), 'aria-label': longDay(d) + (mine.length ? ', ' + mine.length + (mine.length === 1 ? ' voce' : ' voci') : '') }, String(d.getDate())),
          ...mine.slice(0, 3).map((x) => el('button', { type: 'button', class: 'cl-mo-ev k-' + x.kind + (x.state ? ' is-' + x.state : '') + (isLate(x) ? ' is-late' : '') + (x.rel && x.rel !== 'mio' ? ' rel-' + x.rel : '') + (x.kind === 'google' ? gcls(x) : ''),
            style: x.kind === 'google' ? gstyle(x) || null : null, 'data-k': x.key },
            x.all_day ? null : el('span', { class: 'num' }, hm(x.d) + ' '), x.kind === 'google' ? gtitle(x) : x.title)),
          mine.length > 3 ? el('button', { type: 'button', class: 'cl-mo-more', 'data-day': String(d.getTime()) }, (mine.length - 3) + ' in più') : null);
      })));
    onPick(box);
    return el('div', null, box, list.length ? null : el('p', { class: 'cl-none' }, empty()));
  }

  // ---------- elenco (14 giorni da quello scelto)
  function agenda(list) {
    if (!list.length) return el('div', { class: 'cl-empty' }, el('b', null, 'Niente in questi 14 giorni'), el('span', null, empty()));
    const days = [];
    list.forEach((x) => { const k = new Date(x.d); k.setHours(0, 0, 0, 0); const last = days[days.length - 1]; if (last && same(last.d, k)) last.xs.push(x); else days.push({ d: k, xs: [x] }); });
    return el('div', { class: 'cl-ag' }, ...days.map((g) => el('section', { class: 'cl-ag-day' + (same(g.d, today0()) ? ' is-today' : '') },
      el('h3', null, longDay(g.d)),
      el('div', { class: 'cl-rows' }, ...g.xs.map((x) => row(x, x.all_day ? 'Giorno' : hm(x.d)))))));
  }
  const empty = () => (!C.show.evento && !C.show.check && (!C.show.google || !C.v2) ? 'Hai nascosto tutto: riattiva qui sopra quello che vuoi vedere.'
    : 'Qui trovi i tuoi eventi e i check da fare. Premi «Nuovo», oppure chiedi a Muse di fissarti qualcosa.');

  // ------------------------------------------------------------------ fatto / saltato (subito a schermo, poi al server)
  async function setDone(x, state, note) {
    const all = (C.items || []).concat(C.late).filter((y) => y.key === x.key);
    const before = all.map((y) => [y, y.state, y.done_note]);
    all.forEach((y) => { y.state = state; if (note !== undefined) y.done_note = note || null; });
    if (state) C.late = C.late.filter((y) => y.key !== x.key);
    paintBody();
    try {
      await sql('cal_save', { op: 'done', id: x.id, occ: x.occ, state, note: note === undefined ? (state ? x.done_note || null : null) : note });
      toast(state === 'fatto' ? 'Fatto' : state === 'saltato' ? 'Saltato questa volta' : 'Di nuovo da fare');
    } catch (e) {
      before.forEach(([y, s, n]) => { y.state = s; y.done_note = n; });
      toast(errText(e));
    }
    await Promise.all([fetchRange(), fetchDue()]); paintBody();
  }

  // messaggio con «Annulla» (il toast del pannello non ha pulsanti)
  function undoToast(text, undo) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = el('div', { class: 'toast cl-undo', role: 'status' }, el('span', null, text),
      el('button', { type: 'button', onclick: async () => { t.remove(); await undo(); } }, 'Annulla'));
    document.body.append(t);
    setTimeout(() => t.remove(), 6000);
  }

  async function remove(x, close) {
    if (x.repeat && !(await askOk('Sparisce da tutte le volte, anche da quelle già segnate.', { title: 'Eliminare tutta la serie?', ok: 'Elimina la serie', danger: true }))) return;
    try { await sql('cal_save', { op: 'delete', id: x.id }); } catch (e) { toast(errText(e)); return; }
    if (close) close();
    await afterChange();
    undoToast(x.repeat ? 'Serie eliminata' : 'Eliminato', async () => {
      try { await sql('cal_save', { op: 'restore', id: x.id }); toast('Rimesso nel calendario'); } catch (e) { toast(errText(e)); }
      await afterChange();
    });
  }

  // ------------------------------------------------------------------ finestre
  function win(label, cls) {
    const prev = document.activeElement;
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); try { if (prev && prev.isConnected) prev.focus(); } catch (e) { /* */ } };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) { e.preventDefault(); close(); } };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal cl-win ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title, ...extra) => el('div', { class: 'row cl-win-h' }, el('h2', { class: 'grow' }, title), ...extra, el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top };
  }
  const httpsUrl = (u) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };

  function itemWin(key) {
    const x = find(key); if (!x) return;
    if (x.kind === 'google') { gWin(x); return; }
    const w = win(x.title, 'cl-item');
    const draw = () => {
      const y = find(key) || x;
      const chips = el('div', { class: 'cl-chips' },
        el('span', { class: 'pill ' + (y.kind === 'check' ? 'try' : 'queued') }, y.kind === 'check' ? 'Check' : 'Evento'),
        relTxt(y) ? el('span', { class: 'pill no cl-relp' }, relTxt(y)) : null,
        y.state === 'fatto' ? el('span', { class: 'pill done' }, 'Fatto') : y.state === 'saltato' ? el('span', { class: 'pill no' }, 'Saltato') : isLate(y) ? el('span', { class: 'pill bad' }, 'Rimasto indietro') : null,
        byTxt(y) ? el('span', { class: 'pill no' }, byTxt(y)) : null);
      const link = httpsUrl(y.link);
      // modifica ed elimina in alto, accanto a Chiudi (solo chi ha creato la voce); in fondo solo fatto / saltato dei check
      const edL = y.repeat ? 'Modifica la serie' : 'Modifica', delL = y.repeat ? 'Elimina la serie' : 'Elimina';
      const edit = canEdit(y) ? el('button', { class: 'btn cl-hb', type: 'button', 'aria-label': edL, title: edL, onclick: () => { w.close(); editWin(y, null); } }, svgI(I.edit)) : null;
      const del = canEdit(y) ? el('button', { class: 'btn cl-hb is-del', type: 'button', 'aria-label': delL, title: delL, onclick: () => remove(y, w.close) }, svgI(I.trash)) : null;
      const guests = guestList(y);
      const meetUrl = MEET.test(String(y.meet_url || '')) ? y.meet_url : '';
      const copy = (u) => { (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Link del Meet copiato'), () => toast(u)); };
      const meetBox = meetUrl ? el('div', { class: 'cl-meet' },
        el('a', { class: 'btn primary', href: meetUrl, target: '_blank', rel: 'noopener noreferrer' }, svgI(I.video), 'Entra nel Meet'),
        el('button', { class: 'btn', type: 'button', onclick: () => copy(meetUrl) }, svgI(I.copy), 'Copia il link'),
        el('small', { class: 'num cl-meet-u' }, meetUrl.replace('https://', '')))
        : y.meet ? el('p', { class: 'cl-hint' }, y.rel === 'invito' ? 'Il link di Meet arriva quando la voce è sul Google Calendar di chi l’ha creata.'
          : googleOk() ? 'Il link di Meet arriva appena la voce è sul tuo Google Calendar.' : 'Per il link di Meet collega il tuo Google Calendar.') : null;
      // stato su Google (solo le voci tue o date da te, col tuo Google collegato)
      const gs = y.g_state, gLine = gs ? el('div', { class: 'cl-gline is-' + gs },
        el('i', { class: 'cl-gdot', 'aria-hidden': 'true' }),
        el('span', null, gs === 'ok' ? (y.rel === 'dato' ? 'Sul Google Calendar di ' + (y.owner_name || y.owner) : 'Sul tuo Google Calendar') : gs === 'errore' ? 'Non è arrivato su Google' : 'In invio a Google…'),
        gs === 'errore' && y.rel !== 'dato' ? el('button', { class: 'btn sm', type: 'button', onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { const r = await gcall('sync', { id: y.id }); toast(r && r.g_state === 'ok' ? 'Arrivato su Google' : (r && r.g_error) || 'Non ancora: riprova tra poco.'); }
          catch (er) { toast(gMsg(er)); }
          await afterChange(); draw();
        } }, 'Riprova') : null) : null;
      const acts = [el('span', { class: 'grow' })];
      if (y.kind === 'check' && y.rel !== 'invito') {
        if (y.state) acts.push(el('button', { class: 'btn', type: 'button', onclick: async () => { await setDone(y, null, null); draw(); } }, 'Rimetti da fare'));
        else {
          acts.push(el('button', { class: 'btn', type: 'button', onclick: async () => { await setDone(y, 'saltato', note.value.trim()); w.close(); } }, 'Salta questa volta'));
          acts.push(el('button', { class: 'btn primary', type: 'button', onclick: async () => { await setDone(y, 'fatto', note.value.trim()); w.close(); } }, svgI(I.check), 'Segna come fatto'));
        }
      }
      const note = el('textarea', { class: 'note cl-note', rows: '2', maxlength: '1000', placeholder: 'Una nota su com’è andata (facoltativa)', 'aria-label': 'Nota su com’è andata' });
      rc(w.box,
        w.top(y.title, edit, del),
        chips,
        el('dl', { class: 'cl-dl' },
          el('dt', null, 'Quando'), el('dd', null, longDay(new Date(y.d.getFullYear(), y.d.getMonth(), y.d.getDate())) + ', ' + (y.all_day ? 'tutto il giorno' : whenTxt(y))),
          y.repeat ? el('dt', null, 'Si ripete') : null, y.repeat ? el('dd', null, repTxt(y)) : null,
          y.rel === 'dato' ? el('dt', null, 'Per') : y.rel === 'ricevuto' ? el('dt', null, 'Da') : y.rel === 'invito' ? el('dt', null, 'Organizza') : null,
          y.rel === 'dato' || y.rel === 'invito' ? el('dd', { class: 'cl-nocap' }, y.owner_name || y.owner) : y.rel === 'ricevuto' ? el('dd', { class: 'cl-nocap' }, y.by_name || y.by_email) : null,
          guests.length ? el('dt', null, 'Invitati') : null, guests.length ? el('dd', { class: 'cl-txt cl-nocap' }, guests.map(nameOf).join(', ')) : null,
          y.kind === 'evento' && !y.all_day && y.duration_min ? el('dt', null, 'Durata') : null, y.kind === 'evento' && !y.all_day && y.duration_min ? el('dd', null, durTxt(y.duration_min)) : null,
          y.state ? el('dt', null, y.state === 'fatto' ? 'Fatto' : 'Saltato') : null, y.state && y.done_at ? el('dd', null, fmt(new Date(y.done_at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : (y.state ? el('dd', null, '—') : null),
          y.state && y.done_note ? el('dt', null, 'Nota') : null, y.state && y.done_note ? el('dd', { class: 'cl-txt' }, y.done_note) : null),
        meetBox,
        y.notes ? el('p', { class: 'cl-txt cl-notes' }, y.notes) : null,
        link ? el('a', { class: 'btn sm cl-link', href: link, target: '_blank', rel: 'noopener noreferrer' }, svgI(I.link), (() => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch (e) { return 'Apri il link'; } })()) : null,
        gLine,
        y.kind === 'check' && !y.state && y.rel !== 'invito' ? note : null,
        acts.length > 1 ? el('div', { class: 'row cl-win-f' }, ...acts) : null);
    };
    if (C.v2 && !C.people) loadPeople().then(() => { if (w.box.isConnected) draw(); });
    draw();
    setTimeout(() => { const b = w.box.querySelector('.cl-win-f .btn.primary') || w.box.querySelector('.cl-win-f .btn') || w.box.querySelector('.cl-hb'); if (b) b.focus(); }, 30);
  }

  // ------------------------------------------------------------------ un evento di Google: sola lettura (si cambia su Google)
  function gWin(x) {
    const w = win(gtitle(x), 'cl-item');
    const start = new Date(x.start), finish = new Date(x.finish);
    const mid = (d) => d.getHours() === 0 && d.getMinutes() === 0;
    const dd = (d, o) => fmt(d, Object.assign({ day: 'numeric', month: 'short', year: d.getFullYear() === today0().getFullYear() ? undefined : 'numeric' }, o || {}));
    let when;
    if (x.multi && mid(start) && mid(finish)) when = 'Dal ' + dd(start) + ' al ' + dd(addDays(finish, -1)) + ', tutto il giorno';
    else if (x.multi) when = 'Dal ' + dd(start, { weekday: 'short' }) + ', ' + hm(start) + ' al ' + dd(finish, { weekday: 'short' }) + ', ' + hm(finish);
    else when = longDay(new Date(x.d.getFullYear(), x.d.getMonth(), x.d.getDate())) + ', ' + (x.all_day ? 'tutto il giorno' : hm(start) + '–' + hm(finish));
    const meetUrl = MEET.test(String(x.meet_url || '')) ? x.meet_url : '';
    const link = typeof x.html_link === 'string' && x.html_link.length <= 600 && GLINK.test(x.html_link) ? x.html_link : '';
    const copy = (u) => { (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Link del Meet copiato'), () => toast(u)); };
    rc(w.box,
      w.top(gtitle(x)),
      el('div', { class: 'cl-chips' },
        el('span', { class: 'pill no cl-gcp' }, el('i', { class: 'cl-gc-dot', style: gstyle(x) || null, 'aria-hidden': 'true' }), 'Google Calendar'),
        MY[x.my_status] ? el('span', { class: 'pill ' + (x.my_status === 'declined' ? 'no' : 'try') }, MY[x.my_status]) : null,
        x.moved ? el('span', { class: 'pill queued' }, 'Spostata su Google') : null),
      el('dl', { class: 'cl-dl' },
        el('dt', null, 'Quando'), el('dd', null, when),
        x.cal_name ? el('dt', null, 'Calendario') : null, x.cal_name ? el('dd', { class: 'cl-txt cl-nocap' }, x.cal_name) : null,
        x.location ? el('dt', null, 'Dove') : null, x.location ? el('dd', { class: 'cl-txt cl-nocap' }, x.location) : null),
      meetUrl ? el('div', { class: 'cl-meet' },
        el('a', { class: 'btn primary', href: meetUrl, target: '_blank', rel: 'noopener noreferrer' }, svgI(I.video), 'Entra nel Meet'),
        el('button', { class: 'btn', type: 'button', onclick: () => copy(meetUrl) }, svgI(I.copy), 'Copia il link'),
        el('small', { class: 'num cl-meet-u' }, meetUrl.replace('https://', ''))) : null,
      el('p', { class: 'cl-hint' }, x.moved ? 'È una volta di una voce del pannello che hai spostato su Google: questa volta si cambia lì.' : 'Arriva dal tuo Google Calendar: si cambia su Google, qui si aggiorna da solo.'),
      el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }),
        el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi'),
        link ? el('a', { class: 'btn primary', href: link, target: '_blank', rel: 'noopener noreferrer' }, svgI(I.cal), 'Apri in Google Calendar') : null));
    setTimeout(() => { const b = w.box.querySelector('.cl-win-f .btn.primary') || w.box.querySelector('.cl-win-f .btn'); if (b) b.focus(); }, 30);
  }

  // ------------------------------------------------------------------ «Invita»: chip delle persone (team per nome, esterni per email)
  // list = email scelte (cambia sul posto); o.skip() = chi fa la voce (non si invita); o.prev = invitati che la voce aveva già
  // (restano anche se il tuo Google è stato scollegato); o.change() dopo ogni cambio
  function guestField(list, o) {
    const id = 'clg' + Math.random().toString(36).slice(2, 8);
    const chips = el('div', { class: 'cl-gst-c' });
    const inp = el('input', { class: 'cl-gst-in', type: 'text', inputmode: 'email', autocomplete: 'off', spellcheck: 'false', maxlength: '200',
      placeholder: 'Nome di chi è nel team, o un’email', role: 'combobox', 'aria-expanded': 'false', 'aria-autocomplete': 'list', 'aria-controls': id + 'm', 'aria-label': 'Invita' });
    const menu = el('div', { class: 'cl-gst-m', id: id + 'm', role: 'listbox', 'aria-label': 'Persone del team', hidden: true });
    const err = el('small', { class: 'cl-gst-e', role: 'alert' });
    const box = el('div', { class: 'cl-gst' }, el('div', { class: 'cl-gst-f', onclick: (e) => { if (e.target === e.currentTarget || e.target === chips) inp.focus(); } }, chips, inp), menu, err);
    let opts = [], hi = -1;
    const team = (e) => (C.people || []).some((p) => p.email === e);
    const label = (e) => (team(e) ? nameOf(e) : e);
    const changed = () => { paintChips(); if (o.change) o.change(); };
    function paintChips() {
      rc(chips, ...list.map((e) => el('span', { class: 'cl-chip' + (team(e) ? '' : ' is-ext') },
        el('span', { class: 'cl-chip-n', title: e }, label(e)),
        el('button', { type: 'button', class: 'cl-chip-x', 'aria-label': 'Togli ' + label(e), onclick: () => { list.splice(list.indexOf(e), 1); err.textContent = ''; changed(); inp.focus(); } }, svgI(I.x)))));
    }
    const close = () => { menu.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); hi = -1; };
    const mark = () => { [...menu.children].forEach((c, i) => c.setAttribute('aria-selected', String(i === hi))); if (hi >= 0) inp.setAttribute('aria-activedescendant', id + 'o' + hi); else inp.removeAttribute('aria-activedescendant'); };
    function open() {
      const q = inp.value.trim().toLowerCase(), skip = o.skip ? o.skip() : '';
      opts = (C.people || []).filter((p) => p.email !== skip && !list.includes(p.email) && (!q || p.email.includes(q) || String(p.name || '').toLowerCase().includes(q))).slice(0, 6);
      if (!opts.length) { close(); return; }
      hi = q ? 0 : -1;
      rc(menu, ...opts.map((p, i) => el('div', { class: 'cl-gst-o', role: 'option', id: id + 'o' + i, onmousedown: (e) => { e.preventDefault(); pick(p.email); } },
        el('b', null, p.name), el('small', null, p.email))));
      menu.hidden = false; inp.setAttribute('aria-expanded', 'true'); mark();
    }
    function pick(raw) {
      const e = String(raw || '').trim().toLowerCase().replace(/^mailto:/, '');
      err.textContent = '';
      if (!e) return true;
      if (e.length > 200 || !EMAIL.test(e)) { err.textContent = 'Questa email non sembra giusta: controllala.'; return false; }
      if ((o.skip && e === o.skip()) || list.includes(e)) { inp.value = ''; close(); return true; }
      if (list.length >= 20) { err.textContent = ERR.too_many_guests; return false; }
      if (!team(e) && !googleOk() && !(o.prev || []).includes(e)) { err.textContent = 'Chi è fuori dal team lo invita Google: collega prima il tuo Google Calendar.'; return false; }
      list.push(e); inp.value = ''; close(); changed(); return true;
    }
    // virgola, punto e virgola o spazio chiudono un'email; incollando più email entrano tutte (l'ultima resta da finire)
    inp.addEventListener('input', () => {
      err.textContent = '';
      const v = inp.value;
      if (v.includes('@') && /[,;\s]/.test(v)) {   // i nomi del team possono avere spazi: si divide solo quando c'è un'email
        const parts = v.split(/[,;\s]+/), last = parts.pop(), keep = [];
        let bad = '';
        for (const p of parts) { if (p.includes('@')) { if (!pick(p)) { bad = bad || err.textContent; keep.push(p); } } else if (p) keep.push(p); }
        inp.value = keep.concat(last ? [last] : []).join(' ');
        if (bad) { err.textContent = bad; close(); return; }
      }
      open();
    });
    inp.addEventListener('focus', open);
    inp.addEventListener('blur', () => { close(); const v = inp.value.trim(); if (v && EMAIL.test(v)) pick(v); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (menu.hidden) { open(); return; } if (!opts.length) return; hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; mark(); }
      else if (e.key === 'Enter') { if (!menu.hidden && hi >= 0) { e.preventDefault(); pick(opts[hi].email); } else if (inp.value.trim()) { e.preventDefault(); pick(inp.value); } }
      else if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Backspace' && !inp.value && list.length) { list.pop(); changed(); }
    });
    paintChips();
    // commit: un'email scritta e non ancora confermata entra al salvataggio (false = non va bene, l'errore è già scritto)
    return { box, inp, refresh: paintChips, commit: () => (inp.value.trim() ? pick(inp.value) : true) };
  }

  // ------------------------------------------------------------------ Google Calendar: collega, stato, scollega (ognuno il suo)
  async function googleWin() {
    const w = win('Google Calendar', 'cl-gwin');
    const st = { ready: null, busy: false, err: '', cals: null, pulling: false, sw: {} };
    const fmtAt = (s) => (s ? fmt(new Date(s), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
    const repaintBtn = () => { const b = MAIN && MAIN.querySelector('.cl-gbtn'); if (b) b.replaceWith(googleBtn()); };
    async function connect(btn) {
      if (st.busy) return;
      st.busy = true; st.err = ''; if (btn) btn.disabled = true;
      try {
        const r = await gcall('google_start');
        const u = String((r && r.url) || '');
        if (!/^https:\/\/accounts\.google\.com\//.test(u)) throw { message: 'Google non ha risposto: riprova tra poco.' };
        location.assign(u);   // si torna qui con ?calendario=google (onEnter)
        return;
      } catch (e) { st.err = e && e.status === 501 ? 'Il collegamento con Google Calendar non è ancora pronto: manca il client di Google Cloud.' : gMsg(e); }
      st.busy = false; draw();
    }
    async function disconnect() {
      if (!(await askOk('Gli eventi già sul tuo Google Calendar restano lì. Il pannello smette di mandarli e cancella il suo accesso al tuo Google.', { title: 'Scollegare Google Calendar?', ok: 'Scollega', danger: true }))) return;
      st.busy = true; draw();
      try { await gcall('google_off'); C.google = null; toast('Google Calendar scollegato'); w.close(); await afterChange(); return; }
      catch (e) { st.err = gMsg(e); }
      st.busy = false; draw();
    }
    function draw() {
      const g = C.google, errBox = st.err ? el('p', { class: 'cl-err', role: 'alert' }, st.err) : null;
      if (!g) {
        const notReady = st.ready === false;
        const go = el('button', { class: 'btn primary', type: 'button', disabled: st.busy || notReady ? true : null, onclick: (e) => connect(e.currentTarget) }, svgI(I.cal), st.busy ? 'Apro Google…' : 'Collega Google');
        rc(w.box, w.top('Collega il tuo Google Calendar'),
          el('ul', { class: 'cl-gl' },
            el('li', null, el('b', null, 'Le tue voci finiscono nel tuo Google Calendar'), el('span', null, 'Anche quelle che si ripetono, con l’ora giusta.')),
            el('li', null, el('b', null, 'E Google torna qui'), el('span', null, 'Vedi qui anche gli eventi che hai già su Google. Se sposti o cancelli una voce su Google, qui cambia da sola.')),
            el('li', null, el('b', null, 'Meet e inviti'), el('span', null, 'Puoi mettere il Meet e invitare chi è fuori dal team: l’invito lo manda Google.')),
            el('li', null, el('b', null, 'Solo tuo'), el('span', null, 'Nessun altro del team vede il tuo Google. Lo scolleghi quando vuoi.'))),
          notReady ? el('p', { class: 'cl-hint cl-gwarn' }, 'Il collegamento con Google Calendar non è ancora pronto: manca il client di Google Cloud.') : null,
          errBox,
          el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), go));
        return;
      }
      const bad = g.status !== 'ok', reads = Object.prototype.hasOwnProperty.call(g, 'list_ok');   // reads = server che legge anche da Google
      // calendari da vedere qui: il principale sempre, gli altri con l'interruttore
      const cals = reads && !bad && Array.isArray(st.cals) && st.cals.length ? el('section', { class: 'cl-gcals', 'aria-label': 'Calendari da vedere qui' },
        el('h3', null, 'Calendari da vedere qui'),
        el('div', { class: 'cl-tgls' }, ...st.cals.map((c) => {
          const on = c.cal_id in st.sw ? st.sw[c.cal_id] : !!c.shown;
          const col = HEX.test(String(c.color || '')) ? '--gc:' + c.color : null;
          const name = String(c.name || (c.is_primary ? 'Il tuo calendario' : 'Calendario'));
          const note = c.is_primary ? 'Principale: si vede sempre' : on && c.pull_error ? c.pull_error : on && !c.pulled_at ? 'Lo sto leggendo…' : '';
          return el('button', { type: 'button', class: 'tgl cl-tgl cl-gcal' + (on && c.pull_error ? ' is-err' : ''), role: 'switch', 'aria-checked': String(on),
            disabled: c.is_primary || c.cal_id in st.sw ? true : null, onclick: () => showCal(c, !on) },
          // dentro .tgl ogni <i> è l'interruttore: il pallino del colore è uno <span>
          el('span', { class: 'cl-gcal-t' }, el('span', { class: 'cl-gc-dot', style: col, 'aria-hidden': 'true' }),
            el('span', { class: 'cl-nocap' }, name, note ? el('small', null, note) : null)), el('i', { 'aria-hidden': 'true' }));
        }))) : null;
      const pullBtn = reads && !bad ? el('button', { class: 'btn', type: 'button', disabled: st.pulling || st.busy ? true : null, onclick: pullNow }, st.pulling ? 'Aggiorno…' : 'Aggiorna adesso') : null;
      rc(w.box, w.top('Google Calendar'),
        el('div', { class: 'cl-gline is-' + (bad ? 'errore' : g.failed ? 'errore' : 'ok') }, el('i', { class: 'cl-gdot', 'aria-hidden': 'true' }),
          el('span', null, bad ? (g.error || 'Google ha chiuso l’accesso: ricollega il tuo account.') : g.failed ? (g.failed === 1 ? '1 voce non è arrivata: aprila e premi «Riprova».' : g.failed + ' voci non sono arrivate: aprile e premi «Riprova».')
            : reads ? 'Collegato: le tue voci vanno su Google e quello che cambi su Google torna qui.' : 'Collegato: le tue voci arrivano sul tuo Google Calendar.')),
        el('dl', { class: 'cl-dl' },
          el('dt', null, 'Account'), el('dd', { class: 'cl-txt cl-nocap' }, g.email || '—'),
          el('dt', null, 'Collegato'), el('dd', null, fmtAt(g.since) || '—'),
          el('dt', null, 'Ultimo invio'), el('dd', null, fmtAt(g.synced) || 'Non ancora'),
          reads ? el('dt', null, 'Ultima lettura') : null, reads ? el('dd', null, fmtAt(g.pulled) || 'Non ancora') : null,
          g.waiting ? el('dt', null, 'In invio') : null, g.waiting ? el('dd', null, g.waiting === 1 ? '1 voce' : g.waiting + ' voci') : null),
        reads && !bad && g.read_error ? el('p', { class: 'cl-hint cl-gwarn' }, String(g.read_error).slice(0, 300)) : null,
        cals,
        reads && !bad && g.list_ok === false ? el('div', { class: 'cl-gmore' },
          el('span', null, 'Per vedere anche gli altri tuoi calendari (lavoro, compleanni…) ricollega Google e lascia tutte le spunte.'),
          el('button', { class: 'btn sm', type: 'button', disabled: st.busy ? true : null, onclick: (e) => connect(e.currentTarget) }, 'Ricollega')) : null,
        reads ? null : el('p', { class: 'cl-hint' }, 'Va solo dal pannello verso Google: quello che cambi su Google non torna qui.'),
        errBox,
        el('div', { class: 'row cl-win-f' },
          el('button', { class: 'btn bad', type: 'button', disabled: st.busy ? true : null, onclick: disconnect }, 'Scollega'),
          el('span', { class: 'grow' }), pullBtn,
          bad ? el('button', { class: 'btn primary', type: 'button', disabled: st.busy ? true : null, onclick: (e) => connect(e.currentTarget) }, 'Ricollega') : el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi')));
    }
    // un calendario in più o in meno nel pannello (il principale no): l'interruttore resta fermo finché il server non risponde
    async function showCal(c, on) {
      if (c.is_primary || c.cal_id in st.sw) return;
      st.sw[c.cal_id] = on; st.err = ''; draw();
      try { const r = await gcall('cal_show', { cal_id: c.cal_id, shown: on }); took(r); toast(on ? 'Lo vedi nel calendario' : 'Non lo vedi più qui'); }
      catch (e) { st.err = gMsg(e); }
      delete st.sw[c.cal_id];
      if (w.box.isConnected) draw();
      await afterChange();
      if (on) setTimeout(() => { if (S.view === 'cal') tick(true); }, 4000);   // la prima lettura gira in sottofondo
    }
    async function pullNow() {
      if (st.pulling) return;
      st.pulling = true; st.err = ''; draw();
      try { took(await gcall('pull')); toast('Calendario aggiornato'); } catch (e) { st.err = gMsg(e); }
      st.pulling = false;
      if (w.box.isConnected) draw();
      await afterChange();
    }
    function took(r) { if (!r || typeof r !== 'object') return; if ('google' in r) C.google = r.google || null; if (Array.isArray(r.cals)) st.cals = r.cals.filter((c) => c && typeof c.cal_id === 'string'); repaintBtn(); }
    draw();
    // stato fresco dal server (e se il client di Google c'è): solo il pulsante si ridisegna, la pagina resta ferma
    try { const r = await gcall('google'); st.ready = !!(r && r.ready); took(r); C.google = (r && r.google) || null; repaintBtn(); }
    catch (e) { if (!st.err) st.err = e && e.status === 404 ? 'Il collegamento con Google non è ancora online.' : gMsg(e); }
    if (w.box.isConnected && !st.busy) draw();
    setTimeout(() => { const b = w.box.querySelector('.cl-win-f .btn.primary') || w.box.querySelector('.cl-win-f .btn:last-child'); if (b && w.box.isConnected) b.focus(); }, 30);
  }

  // ------------------------------------------------------------------ «Call adesso»: un Meet subito (anche nel calendario, adesso, 30 minuti)
  function callWin() {
    const w = win('Call adesso', 'cl-callw');
    const guests = [], st = { busy: false, err: '', res: null };
    const title = el('input', { class: 'search', type: 'text', maxlength: '140', placeholder: 'Call veloce', 'aria-label': 'Titolo della call' });
    const gf = guestField(guests, { skip: myEmail });
    const copy = (u) => { (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Link del Meet copiato'), () => toast(u)); };
    async function create(btn) {
      if (st.busy) return;
      if (!gf.commit()) return;
      st.busy = true; st.err = ''; btn.disabled = true; btn.textContent = 'Creo il Meet…';
      try {
        const r = await gcall('meet_now', { title: title.value.trim() || 'Call veloce', guests: guests.slice() });
        if (!r || !MEET.test(String(r.meet_url || ''))) throw { message: 'Google non ha creato il Meet: riprova tra poco.' };
        st.res = r; afterChange();
      } catch (e) { st.err = gMsg(e); }
      st.busy = false; draw();
    }
    function draw() {
      if (!googleOk()) {
        rc(w.box, w.top('Call adesso'),
          el('p', { class: 'cl-lead' }, C.google ? 'Google ha chiuso l’accesso: ricollega il tuo Google Calendar per creare il Meet.' : 'Il link del Meet lo crea Google: collega prima il tuo Google Calendar.'),
          el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'),
            el('button', { class: 'btn primary', type: 'button', onclick: () => { w.close(); googleWin(); } }, svgI(I.cal), C.google ? 'Ricollega Google' : 'Collega Google')));
        return;
      }
      if (st.res) {
        const u = st.res.meet_url, n = guests.length;
        rc(w.box, w.top('Il Meet è pronto'),
          el('div', { class: 'cl-meet is-big' },
            el('a', { class: 'btn primary', href: u, target: '_blank', rel: 'noopener noreferrer' }, svgI(I.video), 'Entra nel Meet'),
            el('button', { class: 'btn', type: 'button', onclick: () => copy(u) }, svgI(I.copy), 'Copia il link'),
            el('small', { class: 'num cl-meet-u' }, u.replace('https://', ''))),
          el('p', { class: 'cl-hint' }, 'È anche nel tuo calendario, da adesso per 30 minuti.' + (n ? (n === 1 ? ' Google ha mandato l’invito a 1 persona.' : ' Google ha mandato l’invito a ' + n + ' persone.') : '')),
          el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Chiudi')));
        setTimeout(() => { const a = w.box.querySelector('.cl-meet a'); if (a) a.focus(); }, 30);
        return;
      }
      const go = el('button', { class: 'btn primary', type: 'button', disabled: st.busy ? true : null, onclick: (e) => create(e.currentTarget) }, svgI(I.video), 'Crea il Meet');
      title.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); create(go); } };
      rc(w.box, w.top('Call adesso'),
        el('div', { class: 'cl-form' },
          el('label', { class: 'cl-fld' }, el('span', null, 'Titolo'), title),
          el('div', { class: 'cl-fld' }, el('span', null, 'Invita'), gf.box, el('small', { class: 'cl-hint' }, 'Facoltativo. Chi è nel team la vede anche nel suo calendario del pannello.'))),
        st.err ? el('p', { class: 'cl-err', role: 'alert' }, st.err) : null,
        el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), go));
    }
    loadPeople().then(() => { if (w.box.isConnected) gf.refresh(); });
    draw();
    setTimeout(() => { if (googleOk()) title.focus(); else { const b = w.box.querySelector('.cl-win-f .btn.primary'); if (b) b.focus(); } }, 30);
  }

  // mini calendario dentro la finestra (niente calendario del browser)
  function miniCal(value, onPick, min) {
    let mo = new Date(value.getFullYear(), value.getMonth(), 1);
    const box = el('div', { class: 'cl-mini' });
    const draw = () => {
      const first = (mo.getDay() + 6) % 7, n = new Date(mo.getFullYear(), mo.getMonth() + 1, 0).getDate(), t = today0();
      const cells = [...DOW1.map((x) => el('span', { class: 'cl-mini-dow', 'aria-hidden': 'true' }, x)), ...Array.from({ length: first }, () => el('span'))];
      for (let i = 1; i <= n; i++) {
        const d = new Date(mo.getFullYear(), mo.getMonth(), i);
        cells.push(el('button', { type: 'button', class: 'num' + (same(d, t) ? ' is-today' : ''), 'aria-pressed': String(same(d, value)), disabled: min && d < min ? true : null,
          'aria-label': longDay(d), onclick: () => { value = d; onPick(d); draw(); } }, String(i)));
      }
      rc(box, el('div', { class: 'cl-mini-h' },
        el('button', { class: 'btn sm ghost cl-ib', type: 'button', 'aria-label': 'Mese prima', onclick: () => { mo = new Date(mo.getFullYear(), mo.getMonth() - 1, 1); draw(); } }, svgI(I.left)),
        el('b', null, cap(fmt(mo, { month: 'long', year: 'numeric' }))),
        el('button', { class: 'btn sm ghost cl-ib', type: 'button', 'aria-label': 'Mese dopo', onclick: () => { mo = new Date(mo.getFullYear(), mo.getMonth() + 1, 1); draw(); } }, svgI(I.right))),
      el('div', { class: 'cl-mini-g' }, ...cells));
    };
    draw();
    return box;
  }

  const TIMES = Array.from({ length: 96 }, (_, i) => String(Math.floor(i / 4)).padStart(2, '0') + ':' + String((i % 4) * 15).padStart(2, '0'));
  const tLabel = (t) => t.replace(':', '.');

  // nuova voce (x = null, pre = { at }) o modifica della serie (x)
  function editWin(x, pre) {
    const w = win(x ? 'Modifica' : 'Nuovo', 'cl-edit');
    const base = x ? new Date(x.starts_at) : pre && pre.at ? new Date(pre.at) : (() => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d; })();
    const st = {
      kind: x ? x.kind : 'evento',
      day: new Date(base.getFullYear(), base.getMonth(), base.getDate()),
      time: String(base.getHours()).padStart(2, '0') + ':' + String(Math.floor(base.getMinutes() / 15) * 15).padStart(2, '0'),
      all: x ? !!x.all_day : false,
      dur: x ? x.duration_min : 30,
      rep: x ? x.repeat || '' : '',
      days: new Set(x && x.repeat_days && x.repeat_days.length ? x.repeat_days : [isoDow(base)]),
      until: x && x.repeat_until ? dayOf(x.repeat_until) : null,
      calOpen: false, untilOpen: false, busy: false, err: '',
      for: x && x.rel === 'dato' && x.owner ? x.owner : myEmail(),   // per chi è la voce (seconda parte)
      meet: !!(x && x.meet),
    };
    // invitati e Meet (solo col server nuovo): quelli che la voce aveva già restano anche se il tuo Google è stato scollegato
    const guests = x ? guestList(x) : [], prevGuests = guests.slice(), meetWas = !!(x && x.meet);
    const gf = C.v2 ? guestField(guests, { skip: () => st.for, prev: prevGuests, change: () => { errBox.textContent = ''; } }) : null;
    const title = el('input', { class: 'search cl-title', type: 'text', maxlength: '140', placeholder: st.kind === 'check' ? 'Cosa devi controllare? Es. Check delle segnalazioni' : 'Cosa? Es. Call con il commercialista', 'aria-label': 'Cosa', value: x ? x.title : '' });
    const notes = el('textarea', { class: 'note', rows: '3', maxlength: '4000', placeholder: 'Note, passi da fare, dove guardare… (facoltative)', 'aria-label': 'Note' });
    notes.value = x && x.notes ? x.notes : '';
    const link = el('input', { class: 'search', type: 'url', inputmode: 'url', maxlength: '500', placeholder: 'https://…', 'aria-label': 'Link', value: x && x.link ? x.link : '' });
    const body = el('div', { class: 'cl-form' });
    const errBox = el('p', { class: 'cl-err', role: 'alert' });
    const save = el('button', { class: 'btn primary', type: 'button', onclick: () => doSave() }, x ? 'Salva' : 'Aggiungi');
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });

    const draw = () => {
      const t = today0();
      const pills = [0, 1, 2, 3, 4].map((i) => addDays(t, i));
      const custom = !pills.some((d) => same(d, st.day));
      const kindSeg = el('div', { class: 'seg cl-kind', role: 'radiogroup', 'aria-label': 'Tipo' }, ...[['evento', 'Evento', 'Con un’ora: call, riunioni, scadenze'], ['check', 'Check', 'Una cosa da fare e da segnare']].map(([k, l, d]) =>
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(st.kind === k), 'aria-pressed': String(st.kind === k), title: d,
          onclick: () => { st.kind = k; title.placeholder = k === 'check' ? 'Cosa devi controllare? Es. Check delle segnalazioni' : 'Cosa? Es. Call con il commercialista'; draw(); } }, l)));
      const dayPills = el('div', { class: 'cl-pills', role: 'group', 'aria-label': 'Giorno' },
        ...pills.map((d) => el('button', { type: 'button', class: 'cl-pill', 'aria-pressed': String(same(d, st.day)), onclick: () => { st.day = d; st.calOpen = false; syncDays(); draw(); } },
          dayName(d).length > 6 ? fmt(d, { weekday: 'short' }) : dayName(d), el('small', null, fmt(d, { day: 'numeric', month: 'short' })))),
        el('button', { type: 'button', class: 'cl-pill', 'aria-pressed': String(custom), 'aria-expanded': String(st.calOpen), onclick: () => { st.calOpen = !st.calOpen; draw(); } },
          custom ? fmt(st.day, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Altro giorno', el('small', null, custom ? String(st.day.getFullYear()) : 'dal calendario')));
      const timeSel = el('select', { 'aria-label': 'Ora', disabled: st.all ? true : null, onchange: (e) => { st.time = e.target.value; } }, ...TIMES.map((v) => el('option', { value: v, selected: v === st.time ? true : null }, tLabel(v))));
      const durSel = el('select', { 'aria-label': 'Durata', disabled: st.all ? true : null, onchange: (e) => { st.dur = +e.target.value; } },
        ...(DUR.some(([v]) => v === st.dur) ? DUR : DUR.concat([[st.dur, durTxt(st.dur)]])).map(([v, l]) => el('option', { value: String(v), selected: v === st.dur ? true : null }, l)));
      const allTgl = el('button', { type: 'button', class: 'tgl cl-tgl', role: 'switch', 'aria-checked': String(st.all), onclick: () => { st.all = !st.all; draw(); } },
        el('span', null, 'Tutto il giorno'), el('i', { 'aria-hidden': 'true' }));
      // persone: per chi è, chi inviti, Meet (inviti e Meet solo sulle voci tue)
      const me = myEmail(), mineFor = st.for === me, people = C.people || [];
      const forSel = C.v2 ? el('select', { 'aria-label': 'Per chi', onchange: (e) => { st.for = e.target.value; errBox.textContent = ''; draw(); } },
        el('option', { value: me, selected: mineFor ? true : null }, 'Per me'),
        ...people.filter((p) => p.email !== me).map((p) => el('option', { value: p.email, selected: p.email === st.for ? true : null }, p.name)),
        !mineFor && !people.some((p) => p.email === st.for) ? el('option', { value: st.for, selected: true }, st.for) : null) : null;
      const canMeet = googleOk() || meetWas;
      const meetTgl = C.v2 && mineFor && st.kind === 'evento' ? el('button', { type: 'button', class: 'tgl cl-tgl', role: 'switch', 'aria-checked': String(st.meet),
        disabled: !canMeet && !st.meet ? true : null, onclick: () => { st.meet = !st.meet; draw(); } },
        el('span', null, 'Google Meet', el('small', null, canMeet ? 'Il link lo crea Google quando la voce arriva sul tuo calendario.' : 'Per il Meet collega il tuo Google Calendar.')), el('i', { 'aria-hidden': 'true' })) : null;
      const gLink = C.v2 && mineFor && !googleOk() ? el('button', { class: 'btn sm cl-glink', type: 'button', onclick: () => googleWin() }, svgI(I.cal), C.google ? 'Ricollega Google' : 'Collega Google') : null;
      const repSel = el('select', { 'aria-label': 'Ripeti', onchange: (e) => { st.rep = e.target.value; if (!st.rep) st.until = null; draw(); } }, ...REP.map(([v, l]) => el('option', { value: v, selected: v === st.rep ? true : null }, l)));
      const weekly = st.rep === 'settimana' || st.rep === '2settimane';
      const dayToggles = weekly ? el('div', { class: 'cl-dows', role: 'group', 'aria-label': 'In quali giorni' }, ...DOW1.map((l, i) => el('button', {
        type: 'button', class: 'cl-dow', 'aria-pressed': String(st.days.has(i + 1)), 'aria-label': DOWL[i],
        onclick: () => { if (st.days.has(i + 1)) { if (st.days.size > 1) st.days.delete(i + 1); } else st.days.add(i + 1); draw(); } }, l))) : null;
      const untilRow = st.rep ? el('div', { class: 'cl-until' },
        el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Fino a quando' },
          el('button', { type: 'button', role: 'radio', 'aria-checked': String(!st.until), 'aria-pressed': String(!st.until), onclick: () => { st.until = null; st.untilOpen = false; draw(); } }, 'Per sempre'),
          el('button', { type: 'button', role: 'radio', 'aria-checked': String(!!st.until), 'aria-pressed': String(!!st.until), 'aria-expanded': String(st.untilOpen),
            onclick: () => { if (!st.until) st.until = addDays(st.day, st.rep === 'mese' ? 92 : 28); st.untilOpen = !st.untilOpen; draw(); } },
          st.until ? 'Fino al ' + fmt(st.until, { day: 'numeric', month: 'short', year: st.until.getFullYear() === t.getFullYear() ? undefined : 'numeric' }) : 'Fino a un giorno'))) : null;
      rc(body,
        el('div', { class: 'cl-fld' }, kindSeg),
        el('label', { class: 'cl-fld' }, el('span', null, 'Cosa'), title),
        el('div', { class: 'cl-fld' }, el('span', null, 'Quando'), dayPills,
          st.calOpen ? miniCal(st.day, (d) => { st.day = d; st.calOpen = false; syncDays(); draw(); }) : null,
          el('div', { class: 'cl-when' }, el('span', { class: 'cl-at' }, 'alle'), timeSel, st.kind === 'evento' ? el('span', { class: 'cl-at' }, 'per') : null, st.kind === 'evento' ? durSel : null),
          el('div', { class: 'cl-tgls' }, allTgl, meetTgl)),
        el('div', { class: 'cl-fld' }, el('span', null, 'Ripeti'), repSel, dayToggles, untilRow,
          st.untilOpen && st.until ? miniCal(st.until, (d) => { st.until = d; st.untilOpen = false; draw(); }, st.day) : null,
          x && x.repeat ? el('small', { class: 'cl-hint' }, 'Le modifiche valgono per tutte le volte della serie.') : null),
        C.v2 && (people.length > 1 || !mineFor) ? el('div', { class: 'cl-fld' }, el('span', null, 'Per chi'), forSel,
          !mineFor ? el('small', { class: 'cl-hint' }, 'Questa persona la vede nel suo calendario e la segna come fatta. Tu la vedi come «Per ' + nameOf(st.for) + '» e puoi cambiarla.') : null,
          !mineFor && (guests.length || st.meet) ? el('small', { class: 'cl-hint cl-gwarn' }, 'Inviti e Meet si mettono solo sulle voci tue: salvando, qui si tolgono.') : null) : null,
        C.v2 && mineFor ? el('div', { class: 'cl-fld' }, el('span', null, 'Invita'), gf.box,
          el('small', { class: 'cl-hint' }, googleOk() ? 'Chi è nel team la vede nel suo calendario del pannello; chi è fuori riceve l’invito da Google.' : 'Chi è nel team la vede nel suo calendario del pannello. Per invitare chi è fuori collega il tuo Google Calendar.'),
          gLink) : null,
        el('label', { class: 'cl-fld' }, el('span', null, 'Note'), notes),
        el('label', { class: 'cl-fld' }, el('span', null, 'Link'), link));
    };
    // ogni settimana: se il giorno scelto cambia e si ripete solo in un giorno, segue il giorno
    const syncDays = () => { if (st.days.size <= 1) st.days = new Set([isoDow(st.day)]); };

    async function doSave() {
      if (st.busy) return;
      const tt = title.value.trim();
      if (!tt) { errBox.textContent = ERR.bad_title; title.focus(); return; }
      const lk = link.value.trim();
      if (lk && !httpsUrl(lk)) { errBox.textContent = ERR.bad_link; link.focus(); return; }
      const at = new Date(st.day);
      if (!st.all) { const [H, M] = st.time.split(':').map(Number); at.setHours(H, M, 0, 0); }
      const weekly = st.rep === 'settimana' || st.rep === '2settimane';
      const p = { op: 'save', id: x ? x.id : undefined, kind: st.kind, title: tt, notes: notes.value.trim() || null, link: lk || null, starts_at: at.toISOString(),
        duration_min: st.kind === 'evento' ? st.dur : 15, all_day: st.all, repeat: st.rep || null, repeat_days: weekly ? [...st.days].sort() : null,
        repeat_until: st.rep && st.until ? isoDay(st.until) : null };
      const mine = st.for === myEmail();
      if (C.v2) {
        if (mine && gf && !gf.commit()) { gf.inp.focus(); return; }   // un'email scritta e non ancora confermata
        p.for = st.for; p.guests = mine ? guests.slice() : []; p.meet = mine && st.kind === 'evento' ? st.meet : false;
      }
      st.busy = true; save.disabled = true; errBox.textContent = '';
      let res;
      try { res = await sql('cal_save', p); }
      catch (e) { st.busy = false; save.disabled = false; errBox.textContent = errText(e); return; }
      w.close();
      toast(!mine ? 'Dato a ' + nameOf(st.for) : x ? 'Salvato' : 'Aggiunto al calendario');
      // porta la vista sul giorno della voce, se non si vede
      const r = range(); if (at < r.from || at >= r.to) C.day = new Date(st.day);
      await afterChange();
      if (res && res.owner === myEmail()) syncSoon(res.id);   // subito sul tuo Google (se collegato)
    }

    rc(w.box, w.top(x ? 'Modifica' : 'Nuovo'), body, errBox,
      el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), save));
    // l'elenco del team arriva dopo: si ridisegna tenendo il cursore dove era (spostare un campo nella pagina gli toglie il fuoco)
    if (C.v2 && !C.people) loadPeople().then(() => {
      if (!w.box.isConnected) return;
      const a = document.activeElement, s0 = a && 'selectionStart' in a ? a.selectionStart : null;
      draw(); gf.refresh();
      if (a && a.isConnected && w.box.contains(a) && document.activeElement !== a) { a.focus(); if (s0 != null) try { a.setSelectionRange(s0, s0); } catch (e) { /* */ } }
    });
    draw();
    setTimeout(() => title.focus(), 30);
  }

  // ------------------------------------------------------------------ Google torna qui: lettura veloce all'apertura e aggiornamento da solo
  const reads = () => googleOk() && Object.prototype.hasOwnProperty.call(C.google, 'list_ok');   // server che legge anche da Google
  // all'apertura (al massimo una volta al minuto): il server rilegge in sottofondo i calendari letti più di un minuto fa
  function softPull() {
    if (!reads() || Date.now() - C.soft < 60e3) return;
    C.soft = Date.now();
    gcall('pull', { soft: true }).then(() => { setTimeout(() => tick(), 5000); setTimeout(() => tick(), 15000); }).catch(() => { /* ci pensa il giro del server */ });
  }
  // ogni 20 secondi, con la sezione aperta e visibile: rilegge il periodo e ridisegna solo se qualcosa è cambiato
  let ticking = false;
  async function tick(force) {
    if (ticking || S.view !== 'cal' || !MAIN || !MAIN.isConnected || document.visibilityState !== 'visible' || !READY || C.off) return;
    if (!force && (!reads() || document.querySelector('.modal-bg'))) return;
    ticking = true;
    try {
      const g0 = JSON.stringify(C.google);
      if (!(await fetchRange())) return;
      if (JSON.stringify(C.google) !== g0) { const b = MAIN.querySelector('.cl-gbtn'); if (b) b.replaceWith(googleBtn()); }
      if (sigOf() !== C.sig) paintBody(true);
    } finally { ticking = false; }
  }
  setInterval(() => tick(), 20e3);

  // ------------------------------------------------------------------ registrazione
  let dueT = 0;
  EXT.push({
    match: (v) => v === 'cal',
    allowed: () => !!ME,
    load: async () => { await fetchRange(); },
    render: (main) => { paint(main); softPull(); },
    onEnter: () => {
      // ritorno dal login con Google: ?calendario=google oppure ?calendario=errore&motivo=<codice> (solo i codici di GERR)
      const q = new URLSearchParams(location.search), g = q.get('calendario');
      if (g) {
        const why = Object.prototype.hasOwnProperty.call(GERR, q.get('motivo') || '') ? GERR[q.get('motivo')] : '';
        q.delete('calendario'); q.delete('motivo');
        history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
        S.view = 'cal';
        C.flash = g === 'google' ? { ok: true, text: 'Google Calendar collegato: le tue voci vanno su Google e tra poco qui vedi anche i tuoi eventi di Google.' } : { ok: false, text: why || GERR.errore };
      }
      fetchDue(); clearInterval(dueT); dueT = setInterval(() => { if (document.visibilityState === 'visible') fetchDue(); }, 10 * 60e3);
    },
    onGo: (v) => { if (v === 'cal') fetchDue(); },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !READY) return;
    if (C.due) fetchDue();
    if (S.view === 'cal') { softPull(); tick(); }
  });
  // telefono ↔ computer: la settimana diventa un giorno e viceversa
  matchMedia('(max-width: 640px)').addEventListener('change', () => { if (S.view === 'cal') { paint(); refresh(); } });
})();
