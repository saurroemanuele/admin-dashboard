// Sezione "Feedback" (view `feedback`, perm `reports`; segnare, note, regole e test con `reports_decide`; dic 2026).
// Le stelle (da 1 a 5) e i commenti che le persone lasciano nel riquadro di NoonFrame Studio: dopo una generazione riuscita
// e quando rientrano in Studio avendo già generato (come Higgsfield). Il riquadro vero sta su Studio (vodcut-aggiornamenti,
// docs/studio/js/feedback.js); qui si leggono i risultati, non se ne fa una copia.
// Due schede (salvate su questo dispositivo, localStorage `nf.admin.fb.tab`):
//  - Voti: rotta `feedback` (sola lettura: numeri del periodo, motivi toccati, per argomento e per modello, voti con domanda,
//    testo, dispositivo, tempi; chi ha votato solo con il permesso `users`) e `feedback_save` (op review = stato e nota di un voto,
//    seen = tutti letti, config = regole del riquadro e interruttore dei test automatici `tests_auto`).
//  - Domande e test: rotta `feedback_tests` (in CACHE_PASS: va sempre al server, la scheda si aggiorna da sola ogni 30 secondi
//    mentre è aperta) e `feedback_test_save` (op approve, discard, pause, resume, stop, win). Test A/B delle domande del riquadro:
//    la stessa persona vede sempre lo stesso testo, il 30% vede sempre il testo di oggi, il resto va da solo verso il testo che fa
//    rispondere di più (mai verso quello che porta più stelle). Le proposte le scrive il reparto Ricerca utenti della funzione
//    `agenti` (strumento proponi_test_feedback) e vanno online solo dopo l'ok qui, finché `tests_auto` è spento.
// Migrazioni 20261217150000_studio_feedback e 20261217190000_studio_feedback_test di VODcut. Gli agenti (Segnalazioni,
// Data Analyst, Designer, Ricerca utenti) leggono gli stessi voti senza dati delle persone con lo strumento feedback_studio;
// ogni lunedì un riassunto e, se un modello prende voti bassi, un allarme nelle novità dei reparti.
// Testi delle persone, degli agenti e del database: sempre con el() (nodi di testo).
(function () {
  'use strict';
  SUB.Feedback = 'Le stelle e i commenti che le persone lasciano su Studio, e le domande in prova.';

  const KIND = { video: 'Video', image: 'Foto', voice: 'Voce', sound: 'Effetti sonori', music: 'Musica', clip: 'Clip', general: 'Generale' };
  const TRIG = { gen_done: 'Dopo una generazione', open: 'All’apertura di Studio', '*': 'In tutti e due i momenti' };
  const REVIEW = { nuovo: ['Da leggere', 'new'], visto: ['Letto', 'no'], in_lavoro: ['In lavoro', 'queued'], risolto: ['Risolto', 'done'], archiviato: ['Archiviato', 'no'] };
  const FILTERS = [['all', 'Tutti'], ['new', 'Da leggere'], ['low', '1–2 stelle'], ['comment', 'Con commento']];
  const WHO = [['all', 'Tutti'], ['users', 'Utenti'], ['team', 'Team']];
  const LANG = { it: 'Italiano', en: 'Inglese', fr: 'Francese', de: 'Tedesco', pt: 'Portoghese', es: 'Spagnolo' };
  const LANGS = [['it', 'IT'], ['en', 'EN'], ['fr', 'FR'], ['de', 'DE'], ['pt', 'PT'], ['es', 'ES']];
  const DEV = { pc: 'Computer', tablet: 'Tablet', tel: 'Telefono' };
  const CLOSE = { x: 'Chiuso con la X', esc: 'Chiuso con Esc' };
  const PARAM = { duration: ['Durata', (v) => v + ' s'], resolution: ['Risoluzione', String], aspect_ratio: ['Formato', String] };
  // regole del riquadro: chiave, etichetta, minimo, massimo, unità (gli stessi limiti di admin_api.feedback_save)
  const RULES = [
    ['gap_hours', 'Al massimo una volta ogni', 1, 720, 'ore'],
    ['every_n', 'Argomento già votato: di nuovo dopo', 1, 50, 'generazioni'],
    ['open_days', 'All’apertura di Studio: al massimo ogni', 1, 90, 'giorni'],
    ['max_dismiss', 'Chiuso senza voto per', 1, 10, 'volte di fila'],
    ['pause_days', '… allora si ferma per', 1, 365, 'giorni'],
  ];
  const MODE = { t2v: 'Testo → video', i2v: 'Foto → video', r2v: 'Riferimenti → video', motion: 'Muovi', recast: 'Sostituisci persone', v2v: 'Modifica il video',
    t2i: 'Testo → foto', i2i: 'Modifica la foto', tts: 'Testo → voce', sts: 'Cambia la voce', dub: 'Doppiaggio', sfx: 'Effetti sonori', iso: 'Isola la voce', music: 'Musica' };
  // test delle domande
  const TABS = [['voti', 'Voti'], ['test', 'Domande e test']];
  const TAB_KEY = 'nf.admin.fb.tab';
  const TSTATUS = { proposto: ['Da approvare', 'new'], attivo: ['In corso', 'queued'], in_pausa: ['In pausa', 'no'], finito: ['Finito', 'done'], scartato: ['Scartato', 'no'] };
  const VERDICT = { controllo: ['Testo di oggi', 'no'], presto: ['Troppo presto', 'no'], pari: ['Pari', 'no'], vince: ['Vince', 'done'], perde: ['Perde', 'bad'] };
  const FIELDS = [['q', 'Domanda'], ['why_low', 'Dopo 1–3 stelle'], ['why_high', 'Dopo 4–5 stelle'], ['more', 'Invito al commento'], ['send', 'Pulsante'], ['thanks', 'Grazie']];
  const WHEN = { low: '1–3 ★', high: '4–5 ★', all: 'Sempre' };
  const AGENT = { ricerca: 'Ricerca utenti' };
  const LIVE_N = 60, LIVE_MS = 30000;
  const PAGE = 60;

  const savedTab = () => { try { const t = localStorage.getItem(TAB_KEY); return TABS.some(([k]) => k === t) ? t : 'voti'; } catch (e) { return 'voti'; } };
  const F = S.fb = { tab: savedTab(), days: 30, who: 'all', filter: 'all', q: '', kind: '', model: '', d: null, off: false, err: '', more: [], moreEnd: false, open: null, busy: false, drafts: {} };
  const T = S.fbt = { d: null, off: false, err: '', at: 0, busy: false, lang: {}, live: 'all', nums: {}, done: {} };
  let MAIN = null, LIST = null, TP = null, STAMP = null, qT = 0;

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const avg = (a) => (a == null ? '—' : (+a).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
  const dec1 = (x) => (+x).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pctf = (x) => (x == null ? '—' : dec1(x * 100) + '%');   // 0,4231 → 42,3%
  const pts = (x) => (x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + dec1(Math.abs(x * 100)));   // differenza in punti percentuali
  const secsTxt = (s) => (s == null ? '—' : s < 60 ? dec1(s) + ' s' : Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') + ' s');
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const canEdit = () => CAN('reports_decide');
  const short = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const hm = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }).replace(':', '.'); };
  const STAR = 'M12 3.4l2.66 5.4 5.96.87-4.31 4.2 1.02 5.93L12 17l-5.33 2.8 1.02-5.93-4.31-4.2 5.96-.87z';
  function stars(n, size) {
    const box = el('span', { class: 'fb-stars', role: 'img', 'aria-label': n + (n === 1 ? ' stella su 5' : ' stelle su 5') });
    for (let i = 1; i <= 5; i++) {
      const s = svgEl('svg', { viewBox: '0 0 24 24', width: String(size || 15), height: String(size || 15), 'aria-hidden': 'true', class: i <= n ? 'on' : '' });
      s.append(svgEl('path', { d: STAR })); box.append(s);
    }
    return box;
  }
  const starIcon = () => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: '12', height: '12', 'aria-hidden': 'true', class: 'fb-st1' }); s.append(svgEl('path', { d: STAR })); return s; };
  const args = (extra) => ({ days: F.days, who: F.who, filter: F.filter, q: F.q.trim(), kind: F.kind, model: F.model, limit: PAGE, ...(extra || {}) });
  // nomi dei motivi toccati dopo le stelle (id → etichetta italiana), dalle due rotte
  const labels = () => Object.assign({}, (F.d && F.d.reason_labels) || {}, (T.d && T.d.reason_labels) || {});
  const lab = (id, L) => (L || labels())[id] || id;
  const chips = (ids, L) => (ids && ids.length ? el('span', { class: 'fb-rcs' }, ...ids.map((id) => el('span', { class: 'fb-rc' }, lab(id, L)))) : null);
  const codeName = (c) => (c === 'controllo' ? 'Oggi' : c);

  // ------------------------------------------------------------------ dati
  async function fetchFb() {
    try { F.d = await sql('feedback', args()); F.off = false; F.err = ''; F.more = []; F.moreEnd = false; }
    catch (e) { if (isOff(e)) { F.off = true; F.d = null; F.err = ''; } else F.err = explain(e); }
  }
  async function fetchTests() {
    try { T.d = await sql('feedback_tests', { live: LIVE_N }); T.off = false; T.err = ''; T.at = Date.now(); }
    catch (e) { if (isOff(e)) { T.off = true; T.d = null; T.err = ''; } else T.err = explain(e); T.at = Date.now(); }
  }
  // filtri, ricerca, modello: cambiano solo l'elenco (i numeri dipendono solo da periodo e da chi)
  async function refreshList() {
    F.busy = true; paintList();
    await fetchFb();
    F.busy = false;
    if (S.view === 'feedback') paintList();
  }
  async function refreshAll() {
    F.d = null; paint();
    await fetchFb();
    if (S.view === 'feedback') paint();
  }
  async function loadMore() {
    const items = allItems(); const last = items[items.length - 1]; if (!last) return;
    try {
      const r = await sql('feedback', args({ before: last.at }));
      const got = (r && r.items) || [];
      F.more = F.more.concat(got); F.moreEnd = got.length < PAGE;
    } catch (e) { toast(explain(e)); }
    paintList();
  }
  const allItems = () => ((F.d && F.d.items) || []).concat(F.more);

  // la scheda Domande e test si aggiorna da sola mentre è aperta (non mentre scrivi, con una finestra aperta o col pannello nascosto)
  setInterval(async () => {
    if (S.view !== 'feedback' || F.tab !== 'test' || T.busy || !TP || !TP.isConnected) return;
    if (document.visibilityState !== 'visible' || document.querySelector('.modal-bg') || Date.now() - T.at < LIVE_MS) return;
    const a = document.activeElement; if (a && TP.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    T.busy = true; await fetchTests(); T.busy = false;
    if (S.view === 'feedback' && F.tab === 'test') { paintTests(); paintBadge(); }
  }, 5000);

  // ------------------------------------------------------------------ pagina
  const propCount = () => (T.d ? (T.d.tests || []).filter((t) => t.status === 'proposto').length : +((F.d && F.d.tests && F.d.tests.proposed) || 0));
  function pickTab(k) {
    if (F.tab === k) return;
    F.tab = k; try { localStorage.setItem(TAB_KEY, k); } catch (e) { /* */ }
    paint();
    const b = document.getElementById('fb-t-' + k); if (b) b.focus();
    if (k === 'test' && (!T.d || Date.now() - T.at > LIVE_MS)) { T.busy = true; fetchTests().then(() => { T.busy = false; if (S.view === 'feedback' && F.tab === 'test') { paintTests(); paintBadge(); } }); }
  }
  function paintBadge() {
    const i = MAIN && MAIN.querySelector('#fb-t-test i'); if (!i) return;
    const n = propCount(); i.textContent = n ? num(n) : ''; i.hidden = !n; i.setAttribute('aria-label', n ? (n === 1 ? '1 proposta da approvare' : n + ' proposte da approvare') : '');
  }
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'feedback' || !MAIN) return;
    const segOf = (list, cur, set, label) => el('div', { class: 'seg', role: 'radiogroup', 'aria-label': label },
      ...list.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(cur === k), 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l)));
    const tabs = el('div', { class: 'seg fb-tabs', role: 'tablist', 'aria-label': 'Parti della sezione Feedback' },
      ...TABS.map(([k, l]) => el('button', { type: 'button', role: 'tab', id: 'fb-t-' + k, 'aria-selected': String(F.tab === k), 'aria-pressed': String(F.tab === k), 'aria-controls': 'fb-pane', onclick: () => pickTab(k) },
        l, k === 'test' ? el('i', { hidden: true }) : null)));
    tabs.addEventListener('keydown', (e) => {
      const i = TABS.findIndex(([k]) => k === F.tab), n = TABS.length;
      const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (j >= 0) { e.preventDefault(); pickTab(TABS[j][0]); }
    });
    const body = el('div', { class: 'body fb' });
    rc(MAIN, head('Feedback'), body);
    if (F.tab === 'test') {
      STAMP = el('span', { class: 'fb-stamp', 'aria-live': 'polite' });
      TP = el('div', { class: 'fb-tp' });
      rc(body, el('div', { class: 'ov fb-ov', id: 'fb-pane', role: 'tabpanel', 'aria-labelledby': 'fb-t-test' }, el('div', { class: 'fb-bar' }, tabs, STAMP), TP));
      paintBadge(); paintTests();
      return;
    }
    const who = segOf(WHO, F.who, (k) => { F.who = k; refreshAll(); }, 'Chi ha votato');
    const per = segOf([[7, '7 g'], [30, '30 g'], [90, '90 g']], F.days, (d) => { F.days = d; refreshAll(); }, 'Periodo');
    const bar = el('div', { class: 'fb-bar' }, tabs, el('span', { class: 'fb-sp' }), who, per);
    const pane = el('div', { class: 'ov fb-ov', id: 'fb-pane', role: 'tabpanel', 'aria-labelledby': 'fb-t-voti' }, bar);
    rc(body, pane);
    paintBadge();
    if (F.err && !F.d) { pane.append(el('div', { class: 'err' }, F.err)); return; }
    if (F.off) { pane.append(offBox('20261217150000_studio_feedback.sql')); return; }
    const D = F.d;
    if (!D) { pane.append(el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const nuovo = !!D.reasons;   // il server con i test e i motivi (seconda migrazione)
    pane.append(...[
      kpis(D),
      nuovo ? el('div', { class: 'fb-grid' }, distCard(D), reasonsCard(D)) : el('div', { class: 'fb-grid' }, distCard(D), kindCard(D)),
      nuovo ? el('div', { class: 'fb-grid' }, kindCard(D), testsCard(D)) : null,
      modelCard(D),
      buildList(),
      el('div', { class: 'fb-grid' }, rulesCard(D), agentsCard(D))].filter(Boolean));
    paintBadge();
    paintList();
  }
  const offBox = (mig) => el('section', { class: 'card fb-card' }, el('h2', null, 'Manca un passo sul database'),
    el('p', { class: 'fb-lead' }, 'Lancia la migrazione ' + mig + ' dall’editor SQL, poi «Aggiorna i dati».'));

  function kpis(D) {
    const s = D.sum || {};
    const seen = +s.seen || 0, base = seen || +s.shown || 0;
    const k = (label, value, sub, cls) => el('div', { class: 'kpi' + (cls ? ' ' + cls : '') }, el('b', null, value), el('span', null, label), sub ? el('small', null, sub) : null);
    return el('div', { class: 'kpis fb-kpis' },
      k('Media', s.rated ? avg(s.avg) + ' / 5' : '—', s.rated ? (s.people === 1 ? 'da 1 persona' : 'da ' + num(s.people) + ' persone') : 'ancora nessun voto'),
      k('Voti', num(s.rated), s.team && F.who === 'all' ? num(s.team) + ' del team' : null),
      k('Commenti', num(s.comments)),
      k('Risposte', pct(s.rated, base), base ? num(s.dismissed) + ' chiusi senza voto su ' + num(base) + (seen ? ' visti' : '') : null),
      k('1–2 stelle', num(s.low), null, s.low ? 'fb-bad' : ''),
      k('Da leggere', num(s.new), null, s.new ? 'hot' : ''));
  }

  function distCard(D) {
    const s = D.sum || {}, dist = s.dist || {}, tot = +s.rated || 0;
    const rows = [5, 4, 3, 2, 1].map((n) => {
      const c = +dist[String(n)] || 0, w = tot ? Math.round((c / tot) * 100) : 0;
      return el('div', { class: 'fb-dr' }, el('span', { class: 'fb-dn' }, String(n), starIcon()),
        el('span', { class: 'fb-db', 'aria-hidden': 'true' }, el('i', { style: 'width:' + w + '%' })),
        el('span', { class: 'fb-dc' }, num(c), el('small', null, tot ? ' · ' + w + '%' : '')));
    });
    const how = el('p', { class: 'fb-note' }, 'Dopo una generazione ', el('b', null, num(s.after_gen)), ' · all’apertura di Studio ', el('b', null, num(s.on_open)));
    const dv = s.devices || {};
    const dev = (+dv.pc || 0) + (+dv.tablet || 0) + (+dv.tel || 0) ? el('p', { class: 'fb-note fb-note2' }, 'Computer ', el('b', null, num(dv.pc)), ' · tablet ', el('b', null, num(dv.tablet)), ' · telefono ', el('b', null, num(dv.tel))) : null;
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Stelle'), el('div', { class: 'fb-dist', role: 'table', 'aria-label': 'Voti per numero di stelle' }, ...rows), tot ? how : null, dev);
  }

  // motivi toccati dopo le stelle: i più scelti, con quanti arrivano da voti da 1 a 3 stelle
  function reasonsCard(D) {
    const rs = D.reasons || [], max = rs.reduce((a, x) => Math.max(a, +x.n || 0), 0), L = labels();
    const rows = rs.slice(0, 10).map((x) => el('div', { class: 'fb-dr fb-rr' }, el('span', { class: 'fb-rl' }, lab(x.id, L)),
      el('span', { class: 'fb-db', 'aria-hidden': 'true' }, el('i', { style: 'width:' + (max ? Math.round(((+x.n || 0) / max) * 100) : 0) + '%' })),
      el('span', { class: 'fb-dc' }, num(x.n), x.low ? el('small', null, ' · ' + num(x.low) + ' da 1–3 ★') : null)));
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Motivi', el('span', { class: 'leg' }, 'Toccati dopo le stelle')),
      rows.length ? el('div', { class: 'fb-dist' }, ...rows) : el('p', { class: 'fb-empty' }, 'Ancora nessun motivo toccato.'));
  }

  const tw = (t) => el('div', { class: 'fb-tw' }, t);
  function kindCard(D) {
    const rows = (D.by_kind || []).map((x) => el('tr', { 'aria-current': String(F.kind === x.kind), title: 'Mostra solo ' + (KIND[x.kind] || x.kind), onclick: () => { F.kind = F.kind === x.kind ? '' : x.kind; F.model = ''; paint(); refreshList(); } },
      el('td', null, KIND[x.kind] || x.kind), el('td', { class: 'num' }, num(x.n)), el('td', { class: 'num' }, avg(x.avg)), el('td', { class: 'num' }, x.low ? el('span', { class: 'fb-low' }, num(x.low)) : '0'), el('td', { class: 'num muted' }, num(x.asked))));
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Per argomento'),
      rows.length ? tw(el('table', { class: 'tbl fb-tbl' }, el('thead', null, el('tr', null, el('th', null, 'Argomento'), el('th', { class: 'num' }, 'Voti'), el('th', { class: 'num' }, 'Media'), el('th', { class: 'num' }, '1–2 ★'), el('th', { class: 'num' }, 'Chiesti'))), el('tbody', null, ...rows)))
        : el('p', { class: 'fb-empty' }, 'Ancora niente.'));
  }

  function testsCard(D) {
    const t = D.tests || {}, n = propCount();
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Domande in prova'),
      el('div', { class: 'fb-tn' },
        el('div', null, el('b', null, num(t.active)), el('span', null, 'test in corso')),
        el('div', { class: n ? 'hot' : '' }, el('b', null, num(n)), el('span', null, n === 1 ? 'proposta da approvare' : 'proposte da approvare'))),
      el('p', { class: 'fb-note' }, 'Le domande nuove le scrive Ricerca utenti dai voti e dai report degli altri reparti. Vanno online solo dopo il tuo ok.'),
      el('div', { class: 'fb-rsave' }, el('button', { class: 'btn sm' + (n ? ' primary' : ''), type: 'button', onclick: () => pickTab('test') }, 'Apri Domande e test')));
  }

  function modelCard(D) {
    const L = labels(), withR = !!D.reasons;
    const rows = (D.by_model || []).map((x) => el('tr', { 'aria-current': String(F.model === x.model_id), title: 'Mostra solo ' + (x.name || x.model_id), onclick: () => { F.model = F.model === x.model_id ? '' : x.model_id; F.kind = ''; paint(); refreshList(); } },
      el('td', null, el('b', null, x.name || x.model_id), el('small', { class: 'fb-sub' }, KIND[x.kind] || x.kind || '')),
      el('td', { class: 'num' }, num(x.n)), el('td', { class: 'num' }, el('span', { class: x.n >= 3 && x.avg < 3 ? 'fb-low' : '' }, avg(x.avg))),
      el('td', { class: 'num' }, x.low ? el('span', { class: 'fb-low' }, num(x.low)) : '0'), el('td', { class: 'num' }, num(x.comments)),
      withR ? el('td', null, (x.reasons || []).length ? el('span', { class: 'fb-rcs' }, ...(x.reasons || []).map((r) => el('span', { class: 'fb-rc' }, lab(r.id, L) + ' · ' + num(r.n)))) : el('span', { class: 'muted' }, '—')) : null,
      el('td', { class: 'muted' }, when(x.last))));
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Per modello', el('span', { class: 'leg' }, 'I peggiori in alto')),
      rows.length ? tw(el('table', { class: 'tbl fb-tbl' }, el('thead', null, el('tr', null, el('th', null, 'Modello'), el('th', { class: 'num' }, 'Voti'), el('th', { class: 'num' }, 'Media'), el('th', { class: 'num' }, '1–2 ★'), el('th', { class: 'num' }, 'Commenti'),
        withR ? el('th', null, 'Motivi più scelti') : null, el('th', null, 'Ultimo'))), el('tbody', null, ...rows)))
        : el('p', { class: 'fb-empty' }, 'Nessun modello votato in questo periodo.'));
  }

  // ------------------------------------------------------------------ voti e commenti
  // la testa dell'elenco (filtri e ricerca) si costruisce una volta per pagina: aggiornando l'elenco il campo di ricerca resta quello
  // che si sta usando (cursore compreso); paintList ridisegna solo conteggi, scelte e voti
  const L = {};
  function buildList() {
    L.leg = el('span', { class: 'leg' });
    L.fseg = el('div', { class: 'seg fb-fseg', role: 'radiogroup', 'aria-label': 'Quali voti' },
      ...FILTERS.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'data-k': k, onclick: () => { if (F.filter !== k) { F.filter = k; refreshList(); } } }, l, el('i'))));
    L.q = el('input', { class: 'search fb-q', type: 'search', placeholder: 'Cerca nei commenti', value: F.q, 'aria-label': 'Cerca nei commenti' });
    L.q.addEventListener('input', () => { F.q = L.q.value; clearTimeout(qT); qT = setTimeout(refreshList, 350); });
    L.extra = el('span', { class: 'fb-tx' });
    L.items = el('div', { class: 'fb-iw', 'aria-busy': 'false' });
    return (LIST = el('section', { class: 'card fb-card fb-list' }, el('h2', null, 'Voti e commenti', L.leg), el('div', { class: 'fb-tools' }, L.fseg, L.q, L.extra), L.items));
  }
  function paintList() {
    if (!LIST || !LIST.isConnected || !F.d) return;
    const D = F.d, items = allItems(), nNew = +(D.sum && D.sum.new) || 0;
    L.leg.textContent = F.busy ? 'Aggiorno…' : num(D.total) + (D.total === 1 ? ' voto' : ' voti');
    L.items.setAttribute('aria-busy', String(!!F.busy));
    L.fseg.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.k === F.filter; b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-pressed', String(on));
      const i = b.querySelector('i'); i.textContent = b.dataset.k === 'new' && nNew ? num(nNew) : ''; i.hidden = !i.textContent;
    });
    const name = F.kind ? (KIND[F.kind] || F.kind) : (((D.models || []).find((m) => m.id === F.model) || {}).name || F.model);
    const chip = F.kind || F.model ? el('button', { class: 'fb-chip', type: 'button', 'aria-label': 'Solo ' + name + ': togli il filtro', onclick: () => { F.kind = ''; F.model = ''; paint(); refreshList(); } },
      'Solo ' + name, el('span', { 'aria-hidden': 'true' }, '×')) : null;
    const unread = items.filter((x) => x.review === 'nuovo').map((x) => x.id);
    rc(L.extra, chip, canEdit() && unread.length ? el('button', { class: 'btn sm', type: 'button', onclick: () => markSeen(unread) }, 'Segna tutti come letti') : null);
    rc(L.items,
      items.length ? el('ul', { class: 'fb-items' }, ...items.map(itemRow))
        : el('p', { class: 'fb-empty' }, (D.sum && D.sum.shown) ? 'Nessun voto con questi filtri.' : 'Ancora nessun voto. Il riquadro arriva su Studio insieme al design nuovo.'),
      items.length < (+D.total || 0) && !F.moreEnd ? el('div', { class: 'fb-more' }, el('button', { class: 'btn sm', type: 'button', onclick: loadMore }, 'Mostra altri')) : null);
  }

  function itemRow(x) {
    const open = F.open === x.id;
    const [rl, rcls] = REVIEW[x.review] || [x.review, 'no'];
    const meta = el('div', { class: 'fb-meta' },
      x.model ? el('span', null, x.model) : null, el('span', null, KIND[x.kind] || x.kind),
      el('span', null, TRIG[x.trigger] || x.trigger), x.surface === 'panel' ? el('span', null, 'dal pannello') : null,
      x.device ? el('span', null, DEV[x.device] || x.device) : null,
      x.variant ? el('span', null, x.variant === 'controllo' ? 'Testo di oggi' : 'Testo ' + x.variant) : null,
      el('span', { title: full(x.at) }, when(x.at)),
      x.team ? pill('Team', 'queued') : null,
      x.user ? el('button', { class: 'linkish', type: 'button', onclick: (e) => { e.stopPropagation(); openUser(x.user.id); } }, x.user.who || x.user.email) : null);
    const top = el('button', { class: 'fb-it-top', type: 'button', 'aria-expanded': String(open), onclick: () => { F.open = open ? null : x.id; paintList(); } },
      stars(x.rating), x.comment ? el('span', { class: 'fb-cm' }, x.comment) : el('span', { class: 'fb-cm muted' }, 'Senza commento'),
      el('span', { class: 'fb-rv' }, pill(rl, rcls)));
    const rs = (x.reasons || []).length ? el('div', { class: 'fb-irs' }, chips(x.reasons)) : null;
    return el('li', { class: 'fb-it' + (x.rating <= 2 ? ' low' : '') + (open ? ' open' : '') }, top, rs, meta, open ? detail(x) : null);
  }

  function detail(x) {
    const facts = [];
    const add = (l, v) => { if (v != null && v !== '') facts.push(el('div', { class: 'fb-fact' }, el('span', null, l), el('b', null, v))); };
    add('Votato', short(x.at));
    add('Riquadro mostrato', short(x.shown_at));
    add('Lingua di Studio', LANG[x.lang] || x.lang);
    add('Dispositivo', DEV[x.device] || x.device);
    add('Modo', MODE[x.mode] || x.mode);
    add('Testo', x.variant ? (x.variant === 'controllo' ? 'Di oggi' : x.variant) + (x.test ? ' · test n. ' + x.test : '') : null);
    add('Tempo per rispondere', x.secs != null ? secsTxt(+x.secs) : null);
    add('Prima stella toccata', x.first_rating && x.first_rating !== x.rating ? x.first_rating + ', poi ' + x.rating : null);
    add('Stelle cambiate', x.star_changes ? num(x.star_changes) + (x.star_changes === 1 ? ' volta' : ' volte') : null);
    add('Riquadri visti prima', x.asked_before != null ? num(x.asked_before) : null);
    add('Mandato con', x.close_how === 'invio' ? 'il tasto Invio' : null);
    if (x.job) {
      const p = x.job.params || {};
      Object.keys(PARAM).forEach((k) => { if (p[k] != null) add(PARAM[k][0], PARAM[k][1](p[k])); });
      add('Crediti', x.job.credits != null ? num(x.job.credits) + (x.job.refunded ? ' (restituiti)' : '') : null);
      add('Tempo della generazione', x.job.secs != null ? (x.job.secs < 60 ? x.job.secs + ' s' : Math.floor(x.job.secs / 60) + ' min ' + String(x.job.secs % 60).padStart(2, '0') + ' s') : null);
    }
    if (x.reviewed_by) add('Ultima modifica', (x.reviewed_by.split('@')[0]) + ' · ' + when(x.reviewed_at));
    const q = x.question ? el('p', { class: 'fb-qq' }, el('span', null, 'Domanda mostrata'), el('b', null, x.question)) : null;
    const box = el('div', { class: 'fb-det' }, q, facts.length ? el('div', { class: 'fb-facts' }, ...facts) : null);
    if (!canEdit()) { if (x.note) box.append(el('p', { class: 'fb-nt' }, el('b', null, 'Nota: '), x.note)); return box; }
    const sel = el('select', { 'aria-label': 'Stato del voto' }, ...Object.entries(REVIEW).map(([k, [l]]) => el('option', { value: k, selected: k === (F.drafts[x.id] || {}).status || (!(F.drafts[x.id] || {}).status && k === x.review) }, l)));
    const note = el('textarea', { class: 'note fb-noteta', rows: '2', maxlength: '500', placeholder: 'Nota per il team (facoltativa)', 'aria-label': 'Nota' });
    note.value = (F.drafts[x.id] || {}).note ?? (x.note || '');
    const keep = () => { F.drafts[x.id] = { status: sel.value, note: note.value }; };
    sel.addEventListener('change', keep); note.addEventListener('input', keep);
    const save = el('button', { class: 'btn primary sm', type: 'button', onclick: async () => {
      save.disabled = true;
      try {
        await sql('feedback_save', { op: 'review', id: x.id, status: sel.value, note: note.value.trim() });
        const was = x.review; x.review = sel.value; x.note = note.value.trim() || null; x.reviewed_by = (ME && ME.email) || x.reviewed_by; x.reviewed_at = new Date().toISOString();
        if (F.d && F.d.sum && was !== x.review) F.d.sum.new = Math.max(0, (+F.d.sum.new || 0) + (x.review === 'nuovo' ? 1 : 0) - (was === 'nuovo' ? 1 : 0));
        delete F.drafts[x.id]; F.open = null; toast('Salvato');
        repaintKpis(); paintList();
      } catch (e) { toast(explain(e)); save.disabled = false; }
    } }, 'Salva');
    box.append(el('div', { class: 'fb-edit' }, el('label', null, el('span', null, 'Stato'), sel), el('label', { class: 'grow' }, el('span', null, 'Nota'), note), save));
    return box;
  }

  async function markSeen(ids) {
    try {
      const r = await sql('feedback_save', { op: 'seen', ids });
      allItems().forEach((x) => { if (ids.includes(x.id) && x.review === 'nuovo') x.review = 'visto'; });
      if (F.d && F.d.sum) F.d.sum.new = Math.max(0, (+F.d.sum.new || 0) - ((r && r.n) || 0));
      toast((r && r.n) === 1 ? '1 voto segnato come letto' : num((r && r.n) || 0) + ' voti segnati come letti');
      repaintKpis(); paintList();
    } catch (e) { toast(explain(e)); }
  }
  function repaintKpis() { const k = MAIN && MAIN.querySelector('.fb-kpis'); if (k && F.d) k.replaceWith(kpis(F.d)); }

  // ------------------------------------------------------------------ regole del riquadro
  function rulesCard(D) {
    const c = D.config || {}, ed = canEdit();
    let on = c.on !== false;
    const sw = el('button', { class: 'tgl fb-tgl', type: 'button', role: 'switch', 'aria-checked': String(on), disabled: !ed,
      onclick: () => { on = !on; sw.setAttribute('aria-checked', String(on)); } },
      el('span', null, 'Chiedi il voto su Studio', el('small', null, 'Dopo una generazione riuscita e quando rientra chi ha già generato')), el('i', { 'aria-hidden': 'true' }));
    const inputs = {};
    const rows = RULES.map(([k, l, mn, mx, u]) => {
      const i = el('input', { class: 'search fb-num', type: 'number', inputmode: 'numeric', min: String(mn), max: String(mx), step: '1', value: String(c[k] ?? ''), disabled: !ed, 'aria-label': l + ' (' + u + ')' });
      inputs[k] = i;
      return el('label', { class: 'fb-rule' }, el('span', null, l), el('span', { class: 'fb-rin' }, i, el('small', null, u)));
    });
    const save = ed ? el('button', { class: 'btn primary sm', type: 'button', onclick: async () => {
      const cfg = { on };
      for (const [k, l, mn, mx] of RULES) {
        const v = inputs[k].value.trim();
        if (!/^\d+$/.test(v) || +v < mn || +v > mx) { inputs[k].focus(); toast(l.replace('…', '').trim() + ': un numero da ' + mn + ' a ' + mx); return; }
        cfg[k] = +v;
      }
      save.disabled = true;
      try { const r = await sql('feedback_save', { op: 'config', config: cfg }); if (F.d && r && r.config) F.d.config = r.config; toast('Regole salvate'); }
      catch (e) { toast(explain(e)); }
      save.disabled = false;
    } }, 'Salva le regole') : null;
    return el('section', { class: 'card fb-card fb-rules' }, el('h2', null, 'Quando esce il riquadro'), sw, el('div', { class: 'fb-rlist' }, ...rows),
      save ? el('div', { class: 'fb-rsave' }, save) : el('p', { class: 'fb-note' }, 'Le regole le cambia chi può decidere sulle segnalazioni.'));
  }

  function agentsCard(D) {
    const last = D.agents && D.agents.last_news;
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Agenti'),
      el('ul', { class: 'fb-ag' },
        el('li', null, el('b', null, 'Segnalazioni, Data Analyst e Designer'), ' leggono voti e commenti, senza nomi né email.'),
        D.reasons ? el('li', null, el('b', null, 'Ricerca utenti'), ' scrive le domande nuove dai voti e dai report degli altri reparti e le propone in prova.') : null,
        el('li', null, el('b', null, 'Ogni lunedì'), ' un riassunto della settimana nelle novità dei reparti.'),
        el('li', null, el('b', null, 'Allarme'), ' quando un modello prende 3 voti da 1–2 stelle in 48 ore. I voti del team non contano.')),
      el('p', { class: 'fb-note' }, last ? 'Ultima novità mandata agli agenti ' + when(last) + '.' : 'Ancora nessuna novità mandata agli agenti.'),
      CAN('agents') ? el('div', { class: 'fb-rsave' }, el('button', { class: 'btn sm', type: 'button', onclick: () => go('agents') }, 'Apri Agenti')) : null);
  }

  // ------------------------------------------------------------------ Domande e test
  function paintTests() {
    if (!TP || !TP.isConnected) return;
    if (STAMP) STAMP.textContent = T.d ? 'Aggiornato alle ' + hm(new Date(T.at).toISOString()) + ' · si aggiorna da solo' : '';
    if (T.err && !T.d) { rc(TP, el('div', { class: 'err' }, T.err)); return; }
    if (T.off) { rc(TP, offBox('20261217190000_studio_feedback_test.sql')); return; }
    const D = T.d;
    if (!D) { rc(TP, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    const tests = D.tests || [];
    const prop = tests.filter((t) => t.status === 'proposto');
    const run = tests.filter((t) => t.status === 'attivo' || t.status === 'in_pausa');
    const done = tests.filter((t) => t.status === 'finito' || t.status === 'scartato');
    const sec = (t, n) => el('h3', { class: 'fb-sec' }, t, el('span', null, num(n)));
    rc(TP,
      introCard(D, tests.length),
      prop.length ? sec('Da approvare', prop.length) : null, ...prop.map(propCard),
      run.length ? sec('In corso', run.length) : null, ...run.map(runCard),
      liveCard(D),
      baseCard(D),
      done.length ? doneCard(done) : null);
  }

  // in cima: come funziona in una riga e l'interruttore dei test che partono da soli
  function introCard(D, n) {
    const ed = canEdit();
    let on = !!D.auto;
    const sw = el('button', { class: 'tgl fb-tgl', type: 'button', role: 'switch', 'aria-checked': String(on), disabled: !ed, onclick: async () => {
      const next = !on;
      if (next && !await askOk('Le domande che Ricerca utenti propone partono subito, senza aspettare il tuo ok, se non c’è già un test sulla stessa domanda. Le puoi sempre mettere in pausa o fermare da qui.', { title: 'Far partire i test da soli?', ok: 'Accendi' })) return;
      sw.disabled = true;
      try {
        const r = await sql('feedback_save', { op: 'config', config: { tests_auto: next } });
        on = !!(r && r.config ? r.config.tests_auto : next); D.auto = on; if (F.d && r && r.config) F.d.config = r.config;
        sw.setAttribute('aria-checked', String(on)); small.textContent = autoTxt(on);
        toast(on ? 'I test partono da soli' : 'Ogni test aspetta il tuo ok');
      } catch (e) { toast(explain(e)); }
      sw.disabled = !ed;
    } }, el('span', null, 'I test di Ricerca utenti partono da soli', el('small', null, autoTxt(on))), el('i', { 'aria-hidden': 'true' }));
    const small = sw.querySelector('small');
    return el('section', { class: 'card fb-card fb-intro' },
      el('p', { class: 'fb-lead' }, 'Ogni persona vede sempre lo stesso testo finché dura il test. Vince il testo che fa rispondere più persone, mai quello che porta più stelle.'),
      sw,
      n ? null : el('p', { class: 'fb-note' }, 'Ancora nessun test. Ricerca utenti propone le domande il lunedì e il giovedì: arrivano qui da approvare.'));
  }
  const autoTxt = (on) => (on ? 'Acceso: una proposta parte subito se non c’è già un test sulla stessa domanda.' : 'Spento: ogni domanda nuova aspetta il tuo ok qui sotto.');

  const whoOf = (t) => (t.source === 'agente' ? 'da ' + (AGENT[t.agent] || t.agent || 'un reparto') : 'dal team');
  const topicOf = (t) => (KIND[t.kind] || t.kind) + (t.model ? ' · ' + t.model : '') + ' · ' + (TRIG[t.trig] || t.trig).toLowerCase();
  const metaOf = (t) => el('div', { class: 'fb-tmeta' },
    el('span', null, KIND[t.kind] || t.kind), el('span', null, TRIG[t.trig] || t.trig), el('span', null, t.model || 'Tutti i modelli'),
    el('span', null, (t.alloc === 'fissa' ? 'Divisione fissa' : 'Divisione automatica') + ', ' + Math.round((+t.control_share || 0) * 100) + '% al testo di oggi'),
    el('span', null, 'Si decide dopo ' + num(t.min_seen) + ' visti per testo'), el('span', null, 'Al massimo ' + num(t.max_days) + ' giorni'));
  const hypOf = (t) => el('div', { class: 'fb-hyp' }, el('span', null, 'Cosa ci aspettiamo'), el('p', null, t.hypothesis || '—'),
    t.why ? el('details', { class: 'fb-why' }, el('summary', null, 'Da dove nasce'), el('p', null, t.why)) : null);

  // una proposta: i testi da leggere (anche nelle altre lingue), approva o scarta
  function propCard(t) {
    const lang = T.lang[t.id] || 'it', vars = t.variants || [], ctrl = vars.find((v) => v.control) || {};
    const lseg = el('div', { class: 'seg fb-lseg', role: 'radiogroup', 'aria-label': 'Lingua dei testi' },
      ...LANGS.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(lang === k), 'aria-pressed': String(lang === k), title: LANG[k],
        onclick: () => { if (lang !== k) { T.lang[t.id] = k; card.replaceWith(propCard(t)); } } }, l)));
    const card = el('section', { class: 'card fb-card fb-test prop' },
      el('h2', null, t.title, el('span', { class: 'leg' }, whoOf(t) + ' · ' + when(t.created_at))),
      metaOf(t), hypOf(t),
      el('div', { class: 'fb-vhead' }, el('b', null, 'I testi'), lseg),
      el('div', { class: 'fb-vars' }, ...vars.map((v) => varBox(v, ctrl, lang))),
      canEdit() ? propActs(t) : el('p', { class: 'fb-note' }, 'Le approva chi può decidere sulle segnalazioni.'));
    return card;
  }
  // un testo: quello che cambia rispetto a oggi in nero, il resto (uguale a oggi) in grigio
  function varBox(v, ctrl, lang) {
    const mine = (v.texts && v.texts[lang]) || {}, base = (ctrl.texts && ctrl.texts[lang]) || {};
    const rows = FIELDS.map(([f, l]) => {
      const own = mine[f] != null && mine[f] !== '', val = own ? mine[f] : base[f];
      const changed = !v.control && own && mine[f] !== base[f];
      return el('div', { class: 'fb-vf' + (changed ? ' chg' : '') }, el('span', null, l), el('p', null, val || '—'));
    });
    const rs = Array.isArray(v.reasons) ? v.reasons : null;
    const shown = rs || (Array.isArray(ctrl.reasons) ? ctrl.reasons : []);
    const rl = (x) => (x.t && (x.t[lang] || x.t.en || x.t.it)) || x.label || x.id;
    const byWhen = ['low', 'high', 'all'].map((w) => [w, shown.filter((x) => (x.when || 'all') === w)]).filter(([, a]) => a.length);
    return el('div', { class: 'fb-var' + (v.control ? ' ctrl' : '') },
      el('div', { class: 'fb-vt' }, el('b', null, v.control ? 'Testo di oggi' : 'Testo ' + v.code), v.note && !v.control ? el('small', null, v.note) : null),
      ...rows,
      el('div', { class: 'fb-vf' + (!v.control && rs ? ' chg' : '') }, el('span', null, 'Motivi da toccare' + (!v.control && !rs ? ' (come oggi)' : '')),
        byWhen.length ? el('div', { class: 'fb-vrs' }, ...byWhen.map(([w, a]) => el('div', null, el('small', null, WHEN[w]), el('span', { class: 'fb-rcs' }, ...a.map((x) => el('span', { class: 'fb-rc' }, rl(x)))))))
          : el('p', null, 'Nessuno')));
  }
  function propActs(t) {
    const others = (t.variants || []).filter((v) => !v.control).map((v) => v.code);
    const note = el('input', { class: 'search fb-dnote', type: 'text', maxlength: '300', placeholder: 'Perché la scarti (facoltativo)', 'aria-label': 'Perché la scarti, facoltativo' });
    const no = el('button', { class: 'btn sm', type: 'button', onclick: async () => {
      const why = note.value.trim();
      if (!await askOk('La proposta non va online.' + (why ? ' Ricerca utenti legge il motivo e ne tiene conto.' : ''), { title: 'Scartare la proposta?', ok: 'Scarta', danger: true })) return;
      act(no, { op: 'discard', id: t.id, note: why }, 'Proposta scartata');
    } }, 'Scarta');
    const ok = el('button', { class: 'btn primary sm', type: 'button', onclick: async () => {
      const what = others.length === 1 ? 'Il testo ' + others[0] + ' va' : 'I testi ' + others.join(', ') + ' vanno';
      if (!await askOk(what + ' online su Studio per ' + topicOf(t) + '. Il ' + Math.round((+t.control_share || 0) * 100) + '% delle persone continua a vedere il testo di oggi.', { title: 'Far partire il test?', ok: 'Fai partire' })) return;
      act(ok, { op: 'approve', id: t.id }, 'Test partito');
    } }, 'Approva e fai partire');
    return el('div', { class: 'fb-acts' }, note, no, ok);
  }
  async function act(btn, p, msg) {
    btn.disabled = true;
    try {
      await sql('feedback_test_save', p);
      toast(msg);
      T.busy = true; await fetchTests(); T.busy = false;
      if (S.view === 'feedback') paint();
      fetchFb().then(() => { if (S.view === 'feedback' && F.tab === 'voti') paint(); });   // i conteggi della scheda Voti
    } catch (e) { T.busy = false; toast(explain(e)); btn.disabled = false; }
  }

  // un test in corso o in pausa: i numeri per testo, pausa, ferma, fai vincere
  function runCard(t) {
    const [sl, sc] = TSTATUS[t.status] || [t.status, 'no'];
    const day = t.started_at ? Math.max(1, Math.ceil((Date.now() - new Date(t.started_at)) / 864e5)) : null;
    const ed = canEdit();
    const acts = ed ? el('div', { class: 'fb-acts' },
      t.status === 'attivo'
        ? el('button', { class: 'btn sm', type: 'button', onclick: async (e) => {
          const b = e.currentTarget;
          if (!await askOk('Mentre è in pausa tutti vedono il testo di oggi. Quando riprende, ognuno ritrova il suo testo.', { title: 'Mettere in pausa il test?', ok: 'Metti in pausa' })) return;
          act(b, { op: 'pause', id: t.id }, 'Test in pausa');
        } }, 'Pausa')
        : el('button', { class: 'btn sm', type: 'button', onclick: (e) => act(e.currentTarget, { op: 'resume', id: t.id }, 'Test ripartito') }, 'Riprendi'),
      el('button', { class: 'btn sm danger', type: 'button', onclick: async (e) => {
        const b = e.currentTarget;
        if (!await askOk('Il test finisce senza un vincitore: resta il testo di oggi. I numeri restano qui.', { title: 'Fermare il test?', ok: 'Ferma', danger: true })) return;
        act(b, { op: 'stop', id: t.id }, 'Test fermato');
      } }, 'Ferma')) : null;
    return el('section', { class: 'card fb-card fb-test' },
      el('h2', null, t.title, el('span', { class: 'leg' }, pill(sl, sc), day ? ' giorno ' + num(day) + ' di ' + num(t.max_days) : '')),
      metaOf(t), hypOf(t),
      varTable(t, ed),
      numsBox(t),
      el('p', { class: 'fb-note' }, 'Rispondono = voti su riquadri visti, con l’intervallo in cui sta il valore vero (95%). «Stelle diverse» vuol dire che il testo sposta il voto: non va fatto vincere.'),
      acts);
  }
  function varTable(t, canWin) {
    const min = +t.min_seen || 0;
    const rows = (t.variants || []).map((v) => {
      const [vl, vc] = VERDICT[v.verdict] || [v.verdict || '—', 'no'];
      const winBtn = canWin && !v.control ? el('button', { class: 'btn sm' + (v.verdict === 'vince' ? ' primary' : ''), type: 'button', onclick: (e) => win(t, v, e.currentTarget) }, 'Fai vincere') : null;
      return el('tr', { class: v.control ? 'ctrl' : '' },
        el('td', { 'data-l': 'Testo' }, el('b', null, v.control ? 'Oggi' : v.code), el('small', { class: 'fb-sub fb-vq' }, v.q || '')),
        el('td', { class: 'num', 'data-l': 'Persone' }, num(v.people)),
        el('td', { class: 'num', 'data-l': 'Visti' }, num(v.seen), min && v.seen < min ? el('small', { class: 'fb-sub' }, 'su ' + num(min)) : null),
        el('td', { class: 'num', 'data-l': 'Rispondono' }, pctf(v.resp), v.resp_lo != null ? el('small', { class: 'fb-sub' }, pctf(v.resp_lo) + ' – ' + pctf(v.resp_hi)) : null),
        el('td', { class: 'num', 'data-l': 'Rispetto a oggi' }, v.control || v.diff == null ? '—' : pts(v.diff) + ' punti',
          !v.control && v.diff_lo != null ? el('small', { class: 'fb-sub' }, pts(v.diff_lo) + ' … ' + pts(v.diff_hi)) : null),
        el('td', { class: 'num', 'data-l': 'Commentano' }, pctf(v.comment_rate)),
        el('td', { class: 'num', 'data-l': 'Stelle' }, avg(v.avg_stars), v.stars_shift ? el('small', { class: 'fb-sub' }, pill('Stelle diverse', 'bad')) : null),
        el('td', { 'data-l': 'Verdetto' }, pill(vl, vc)),
        canWin ? el('td', { class: 'fb-wc' }, winBtn) : null);
    });
    return tw(el('table', { class: 'tbl fb-tbl fb-vtbl' },
      el('thead', null, el('tr', null, el('th', null, 'Testo'), el('th', { class: 'num' }, 'Persone'), el('th', { class: 'num' }, 'Visti'), el('th', { class: 'num' }, 'Rispondono'),
        el('th', { class: 'num' }, 'Rispetto a oggi'), el('th', { class: 'num' }, 'Commentano'), el('th', { class: 'num' }, 'Stelle'), el('th', null, 'Verdetto'), canWin ? el('th', { 'aria-label': 'Azioni' }) : null)),
      el('tbody', null, ...rows)));
  }
  // tutti i numeri di ogni testo (chiusure, motivi, tempi): si aprono a richiesta
  function numsBox(t) {
    const open = !!T.nums[t.id], L = labels();
    const btn = el('button', { class: 'linkish fb-more-n', type: 'button', 'aria-expanded': String(open), onclick: () => { T.nums[t.id] = !open; box.replaceWith(numsBox(t)); } }, open ? 'Nascondi gli altri numeri' : 'Tutti i numeri');
    const box = el('div', { class: 'fb-nums' }, btn);
    if (!open) return box;
    const rows = (t.variants || []).map((v) => el('tr', null,
      el('td', { 'data-l': 'Testo' }, el('b', null, codeName(v.code))),
      el('td', { class: 'num', 'data-l': 'Mostrati' }, num(v.shown)),
      el('td', { class: 'num', 'data-l': 'Chiusi con la X' }, num(v.closed_x)),
      el('td', { class: 'num', 'data-l': 'Chiusi con Esc' }, num(v.closed_esc)),
      el('td', { class: 'num', 'data-l': 'Ignorati' }, num(v.ignored)),
      el('td', { class: 'num', 'data-l': 'Con motivi' }, num(v.with_reasons)),
      el('td', { class: 'num', 'data-l': 'Commento medio' }, v.avg_len != null ? num(v.avg_len) + ' car.' : '—'),
      el('td', { class: 'num', 'data-l': 'Stelle cambiate' }, v.avg_changes != null ? dec1(v.avg_changes) : '—'),
      el('td', { class: 'num', 'data-l': 'Tempo per rispondere' }, v.med_secs != null ? secsTxt(+v.med_secs) : '—'),
      el('td', { 'data-l': 'Motivi più scelti' }, (v.reasons_top || []).length ? el('span', { class: 'fb-rcs' }, ...(v.reasons_top || []).map((r) => el('span', { class: 'fb-rc' }, lab(r.id, L) + ' · ' + num(r.n)))) : el('span', { class: 'muted' }, '—'))));
    box.append(tw(el('table', { class: 'tbl fb-tbl fb-vtbl' },
      el('thead', null, el('tr', null, el('th', null, 'Testo'), el('th', { class: 'num' }, 'Mostrati'), el('th', { class: 'num' }, 'Chiusi con la X'), el('th', { class: 'num' }, 'Chiusi con Esc'),
        el('th', { class: 'num' }, 'Ignorati'), el('th', { class: 'num' }, 'Con motivi'), el('th', { class: 'num' }, 'Commento medio'), el('th', { class: 'num' }, 'Stelle cambiate'),
        el('th', { class: 'num' }, 'Tempo per rispondere'), el('th', null, 'Motivi più scelti'))),
      el('tbody', null, ...rows))),
    el('p', { class: 'fb-note' }, 'Ignorati = visti e lasciati aperti senza toccarli per più di un’ora. Tempo per rispondere = mediana dal momento in cui il riquadro si vede al voto.'));
    return box;
  }
  async function win(t, v, btn) {
    const warn = v.stars_shift ? ' Attenzione: questo testo sposta le stelle.' : v.verdict !== 'vince' ? ' Attenzione: i numeri non dicono ancora che vince.' : '';
    if (!await askOk('«' + (v.q || 'Testo ' + v.code) + '» diventa la domanda per ' + topicOf(t) + ' e la vedranno tutti. Il test finisce.' + warn, { title: 'Far vincere il testo ' + v.code + '?', ok: 'Fai vincere', danger: !!warn })) return;
    act(btn, { op: 'win', id: t.id, variant: v.id }, 'Il testo ' + v.code + ' ora è la domanda di tutti');
  }

  // gli ultimi riquadri usciti su Studio, con domanda, testo, dispositivo ed esito (senza chi è né il commento)
  function liveCard(D) {
    const all = D.live || [], list = T.live === 'test' ? all.filter((x) => x.test) : all, L = labels();
    const seg = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Quali riquadri' },
      ...[['all', 'Tutti'], ['test', 'Solo nei test']].map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(T.live === k), 'aria-pressed': String(T.live === k),
        onclick: () => { if (T.live !== k) { T.live = k; card.replaceWith(liveCard(T.d || D)); } } }, l)));
    const rows = list.map((x) => el('tr', null,
      el('td', { class: 'muted', 'data-l': 'Quando', title: full(x.shown_at) }, hm(x.shown_at), el('small', { class: 'fb-sub' }, when(x.shown_at))),
      el('td', { 'data-l': 'Dove' }, el('b', null, KIND[x.kind] || x.kind), el('small', { class: 'fb-sub' }, [x.model, DEV[x.device], x.trigger === 'open' ? 'all’apertura' : 'dopo una generazione'].filter(Boolean).join(' · ')),
        x.team ? el('small', { class: 'fb-sub' }, pill('Team', 'queued')) : null),
      el('td', { 'data-l': 'Domanda' }, x.question || el('span', { class: 'muted' }, '—'),
        el('small', { class: 'fb-sub' }, [x.variant ? (x.variant === 'controllo' ? 'Testo di oggi' : 'Testo ' + x.variant) + (x.test ? ' · test n. ' + x.test : '') : 'Fuori dai test', (x.lang || '').toUpperCase()].filter(Boolean).join(' · '))),
      el('td', { 'data-l': 'Esito' }, outcome(x)),
      el('td', { 'data-l': 'Motivi' }, chips(x.reasons, L) || el('span', { class: 'muted' }, '—')),
      el('td', { class: 'num', 'data-l': 'Risposta' }, x.secs != null ? secsTxt(+x.secs) : '—')));
    const card = el('section', { class: 'card fb-card' },
      el('h2', null, 'In diretta', el('span', { class: 'leg' }, 'Gli ultimi ' + num(LIVE_N) + ' riquadri')),
      el('div', { class: 'fb-tools' }, seg),
      rows.length ? tw(el('table', { class: 'tbl fb-tbl fb-live' },
        el('thead', null, el('tr', null, el('th', null, 'Quando'), el('th', null, 'Dove'), el('th', null, 'Domanda'), el('th', null, 'Esito'), el('th', null, 'Motivi'), el('th', { class: 'num' }, 'Risposta'))),
        el('tbody', null, ...rows)))
        : el('p', { class: 'fb-empty' }, all.length ? 'Nessun riquadro dentro un test.' : 'Ancora nessun riquadro uscito su Studio.'));
    return card;
  }
  function outcome(x) {
    const age = Date.now() - new Date(x.shown_at);
    if (x.rating) return el('span', { class: 'fb-oc' }, stars(x.rating, 13),
      x.first_rating && x.first_rating !== x.rating ? el('small', null, 'prima ' + x.first_rating + ' ★') : null,
      x.comment ? el('small', null, 'con commento') : null);
    if (x.status === 'dismissed') return el('span', { class: 'muted' }, CLOSE[x.close_how] || 'Chiuso');
    if (!x.seen_at) return el('span', { class: 'muted' }, age > 600e3 ? 'Non mostrato' : 'In arrivo');
    return el('span', { class: 'muted' }, age > 3600e3 ? 'Ignorato' : 'Aperto adesso');
  }

  // i testi che vedono tutti fuori dai test (cambiano solo quando un testo vince)
  function baseCard(D) {
    const rows = (D.base || []).map((b) => el('tr', null,
      el('td', { 'data-l': 'Argomento' }, el('b', null, KIND[b.kind] || b.kind), b.model ? el('small', { class: 'fb-sub' }, b.model) : null),
      el('td', { 'data-l': 'Momento' }, TRIG[b.trig] || b.trig),
      el('td', { 'data-l': 'Domanda' }, b.q || '—'),
      el('td', { 'data-l': 'Dopo 1–3 ★' }, b.why_low || '—'),
      el('td', { 'data-l': 'Dopo 4–5 ★' }, b.why_high || '—'),
      el('td', { 'data-l': 'Motivi' }, (b.reasons || []).length ? el('span', { class: 'fb-rcs' }, ...(b.reasons || []).map((r) => el('span', { class: 'fb-rc', title: WHEN[r.when || 'all'] }, r.label || r.id))) : el('span', { class: 'muted' }, 'Nessuno')),
      el('td', { class: 'muted', 'data-l': 'Da dove' }, b.from_test ? 'Test n. ' + b.from_test + ' · ' + when(b.updated_at) : 'Testo iniziale')));
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Testi di oggi', el('span', { class: 'leg' }, 'Quelli che vede chi non è in un test')),
      rows.length ? tw(el('table', { class: 'tbl fb-tbl fb-base' },
        el('thead', null, el('tr', null, el('th', null, 'Argomento'), el('th', null, 'Momento'), el('th', null, 'Domanda'), el('th', null, 'Dopo 1–3 ★'), el('th', null, 'Dopo 4–5 ★'), el('th', null, 'Motivi'), el('th', null, 'Da dove'))),
        el('tbody', null, ...rows)))
        : el('p', { class: 'fb-empty' }, 'Nessun testo salvato.'));
  }

  // test finiti e proposte scartate degli ultimi 120 giorni: si aprono per rivedere i numeri
  function doneCard(list) {
    const ed = canEdit();
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Finiti', el('span', { class: 'leg' }, 'Ultimi 120 giorni')),
      el('ul', { class: 'fb-done' }, ...list.map((t) => {
        const open = !!T.done[t.id], [sl, sc] = TSTATUS[t.status] || [t.status, 'no'];
        const wv = t.winner ? (t.variants || []).find((v) => v.id === t.winner) : null;
        const res = t.status === 'scartato' ? 'Non è partito' : wv ? 'Vince ' + wv.code : 'Senza vincitore';
        const li = el('li', { class: open ? 'open' : '' },
          el('button', { class: 'fb-dt', type: 'button', 'aria-expanded': String(open), onclick: () => { T.done[t.id] = !open; li.replaceWith(doneCard([t]).querySelector('li')); } },
            el('span', { class: 'fb-dtt' }, el('b', null, t.title), el('small', null, topicOf(t) + ' · ' + when(t.ended_at || t.decided_at || t.created_at))),
            el('span', { class: 'fb-dtr' }, el('span', null, res), pill(sl, sc))),
          open ? el('div', { class: 'fb-dd' },
            t.end_note ? el('p', { class: 'fb-note' }, t.end_note) : null,
            hypOf(t),
            t.status === 'scartato' ? el('div', { class: 'fb-vars' }, ...(t.variants || []).map((v) => varBox(v, (t.variants || []).find((x) => x.control) || {}, 'it')))
              : varTable(t, ed && t.status === 'finito' && !t.winner)) : null);
        return li;
      })));
  }

  EXT.push({
    match: (v) => v === 'feedback',
    allowed: () => CAN('reports'),
    load: async () => { await Promise.all([fetchFb(), F.tab === 'test' ? fetchTests() : null]); },
    render: (main) => paint(main),
  });
})();
