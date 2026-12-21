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
  };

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
    show: (() => { try { const v = JSON.parse(localStorage.getItem(SHOW_KEY) || 'null'); return v && typeof v === 'object' ? { evento: v.evento !== false, check: v.check !== false } : { evento: true, check: true }; } catch (e) { return { evento: true, check: true }; } })(),
    items: null, late: [], err: '', off: false, due: null, lateAll: false,
  };
  const view = () => C.view || (phone() ? 'elenco' : 'settimana');
  let MAIN = null, BODY = null, busy = 0;

  // ------------------------------------------------------------------ server
  const codeOf = (e) => { const x = /\b(bad_[a-z]+|not_found|too_many)\b/.exec(String((e && e.message) || '')); return x ? x[1] : ''; };
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const errText = (e) => ERR[codeOf(e)] || explain(e);
  const norm = (x) => ({ ...x, d: new Date(x.at), key: x.id + '|' + x.occ });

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
  const sub = (x) => [x.kind === 'check' ? 'Check' : '', repTxt(x), x.state === 'fatto' ? 'Fatto' : x.state === 'saltato' ? 'Saltato' : isLate(x) ? 'Rimasto indietro' : '', byTxt(x)].filter(Boolean).join(' · ');

  // ------------------------------------------------------------------ disegno
  const svgI = (d) => { const s = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'cl-i' }); for (const p of [].concat(d)) s.append(svgEl('path', { d: p })); return s; };
  const I = { left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6', plus: ['M12 5v14', 'M5 12h14'], check: 'M5 12.5l4.5 4.5L19 7.5',
    edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'], trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'], link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'] };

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
      ...[['evento', 'Eventi'], ['check', 'Check']].map(([k, l]) => el('button', { type: 'button', class: 'cl-key', 'aria-pressed': String(C.show[k]),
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
    rc(MAIN, head('Calendario', add), el('div', { class: 'body' }, el('div', { class: 'ov cl' }, tools, el('div', { id: 'clLate' }), BODY)));
    paintBody();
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
  const find = (k) => (C.items || []).concat(C.late).find((x) => x.key === k);

  function paintBody() {
    if (!BODY || !BODY.isConnected) return;
    paintRange();
    paintLate();
    if (C.items === null) { rc(BODY, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const list = C.items.filter((x) => C.show[x.kind]);
    const v = view();
    rc(BODY, C.err ? el('div', { class: 'err' }, C.err) : null, v === 'settimana' ? week(list) : v === 'mese' ? month(list) : agenda(list));
    const sc = BODY.querySelector('.cl-wk-scroll');
    if (sc) {   // la giornata parte dalla prima cosa (o dalle 8), non da mezzanotte
      const timed = list.filter((x) => !x.all_day), h0 = Number(sc.dataset.h0);
      const first = timed.length ? Math.min(...timed.map((x) => x.d.getHours())) : 8;
      sc.scrollTop = Math.max(0, (Math.min(first, 8) - h0 - 0.5) * ROW);
    }
    fitWeek();
  }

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
    const tick = x.kind === 'check' ? el('button', { class: 'cl-tick' + (x.state ? ' is-' + x.state : ''), type: 'button', role: 'checkbox', 'aria-checked': String(x.state === 'fatto'),
      'aria-label': (x.state === 'fatto' ? 'Fatto: ' : 'Segna come fatto: ') + x.title, onclick: () => setDone(x, x.state ? null : 'fatto') }, svgI(I.check))
      : el('i', { class: 'cl-sw k-evento', 'aria-hidden': 'true' });
    return el('div', { class: 'cl-row' + (x.state ? ' is-' + x.state : '') + (isLate(x) ? ' is-late' : '') },
      el('span', { class: 'cl-row-t num' }, when), tick,
      el('button', { class: 'cl-row-b', type: 'button', onclick: () => itemWin(x.key) },
        el('span', { class: 'cl-row-tx' }, el('b', null, x.title), sub(x) ? el('small', null, sub(x)) : null), svgI(I.right)));
  }

  function evBtn(x, style, short) {
    return el('button', { type: 'button', class: 'cl-ev k-' + x.kind + (short ? ' is-short' : '') + (x.state ? ' is-' + x.state : '') + (isLate(x) ? ' is-late' : '') + (x.source !== 'io' ? ' by-ag' : ''),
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
          ...mine.slice(0, 3).map((x) => el('button', { type: 'button', class: 'cl-mo-ev k-' + x.kind + (x.state ? ' is-' + x.state : '') + (isLate(x) ? ' is-late' : ''), 'data-k': x.key },
            x.all_day ? null : el('span', { class: 'num' }, hm(x.d) + ' '), x.title)),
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
  const empty = () => (!C.show.evento && !C.show.check ? 'Hai nascosto eventi e check: riattivali qui sopra.'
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
    const w = win(x.title, 'cl-item');
    const draw = () => {
      const y = find(key) || x;
      const chips = el('div', { class: 'cl-chips' },
        el('span', { class: 'pill ' + (y.kind === 'check' ? 'try' : 'queued') }, y.kind === 'check' ? 'Check' : 'Evento'),
        y.state === 'fatto' ? el('span', { class: 'pill done' }, 'Fatto') : y.state === 'saltato' ? el('span', { class: 'pill no' }, 'Saltato') : isLate(y) ? el('span', { class: 'pill bad' }, 'Rimasto indietro') : null,
        byTxt(y) ? el('span', { class: 'pill no' }, byTxt(y)) : null);
      const link = httpsUrl(y.link);
      // modifica ed elimina in alto, accanto a Chiudi; in fondo solo fatto / saltato dei check
      const edL = y.repeat ? 'Modifica la serie' : 'Modifica', delL = y.repeat ? 'Elimina la serie' : 'Elimina';
      const edit = el('button', { class: 'btn cl-hb', type: 'button', 'aria-label': edL, title: edL, onclick: () => { w.close(); editWin(y, null); } }, svgI(I.edit));
      const del = el('button', { class: 'btn cl-hb is-del', type: 'button', 'aria-label': delL, title: delL, onclick: () => remove(y, w.close) }, svgI(I.trash));
      const acts = [el('span', { class: 'grow' })];
      if (y.kind === 'check') {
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
          y.kind === 'evento' && !y.all_day && y.duration_min ? el('dt', null, 'Durata') : null, y.kind === 'evento' && !y.all_day && y.duration_min ? el('dd', null, durTxt(y.duration_min)) : null,
          y.state ? el('dt', null, y.state === 'fatto' ? 'Fatto' : 'Saltato') : null, y.state && y.done_at ? el('dd', null, fmt(new Date(y.done_at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : (y.state ? el('dd', null, '—') : null),
          y.state && y.done_note ? el('dt', null, 'Nota') : null, y.state && y.done_note ? el('dd', { class: 'cl-txt' }, y.done_note) : null),
        y.notes ? el('p', { class: 'cl-txt cl-notes' }, y.notes) : null,
        link ? el('a', { class: 'btn sm cl-link', href: link, target: '_blank', rel: 'noopener noreferrer' }, svgI(I.link), (() => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch (e) { return 'Apri il link'; } })()) : null,
        y.kind === 'check' && !y.state ? note : null,
        acts.length > 1 ? el('div', { class: 'row cl-win-f' }, ...acts) : null);
    };
    draw();
    setTimeout(() => { const b = w.box.querySelector('.cl-win-f .btn.primary') || w.box.querySelector('.cl-win-f .btn') || w.box.querySelector('.cl-hb'); if (b) b.focus(); }, 30);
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
    };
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
          el('div', { class: 'cl-tgls' }, allTgl)),
        el('div', { class: 'cl-fld' }, el('span', null, 'Ripeti'), repSel, dayToggles, untilRow,
          st.untilOpen && st.until ? miniCal(st.until, (d) => { st.until = d; st.untilOpen = false; draw(); }, st.day) : null,
          x && x.repeat ? el('small', { class: 'cl-hint' }, 'Le modifiche valgono per tutte le volte della serie.') : null),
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
      st.busy = true; save.disabled = true; errBox.textContent = '';
      try { await sql('cal_save', p); }
      catch (e) { st.busy = false; save.disabled = false; errBox.textContent = errText(e); return; }
      w.close();
      toast(x ? 'Salvato' : 'Aggiunto al calendario');
      // porta la vista sul giorno della voce, se non si vede
      const r = range(); if (at < r.from || at >= r.to) C.day = new Date(st.day);
      await afterChange();
    }

    rc(w.box, w.top(x ? 'Modifica' : 'Nuovo'), body, errBox,
      el('div', { class: 'row cl-win-f' }, el('span', { class: 'grow' }), el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), save));
    draw();
    setTimeout(() => title.focus(), 30);
  }

  // ------------------------------------------------------------------ registrazione
  let dueT = 0;
  EXT.push({
    match: (v) => v === 'cal',
    allowed: () => !!ME,
    load: async () => { await fetchRange(); },
    render: (main) => paint(main),
    onEnter: () => { fetchDue(); clearInterval(dueT); dueT = setInterval(() => { if (document.visibilityState === 'visible') fetchDue(); }, 10 * 60e3); },
    onGo: (v) => { if (v === 'cal') fetchDue(); },
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && READY && C.due) fetchDue(); });
  // telefono ↔ computer: la settimana diventa un giorno e viceversa
  matchMedia('(max-width: 640px)').addEventListener('change', () => { if (S.view === 'cal') { paint(); refresh(); } });
})();
