// Sezione "Feedback" (view `feedback`, perm `reports`; segnare, note e regole con `reports_decide`; dic 2026).
// Le stelle (da 1 a 5) e i commenti che le persone lasciano nel riquadro di NoonFrame Studio: dopo una generazione riuscita
// e quando rientrano in Studio avendo già generato (come Higgsfield). Il riquadro vero sta su Studio (vodcut-aggiornamenti,
// docs/studio/js/feedback.js); qui si leggono i risultati, non se ne fa una copia.
// Dati: rotta `feedback` (sola lettura: numeri del periodo, per argomento e per modello, voti; chi ha votato solo con il permesso
// `users`) e `feedback_save` (op review = stato e nota di un voto, seen = tutti letti, config = regole del riquadro), migrazione
// 20261217150000_studio_feedback di VODcut. Gli agenti (Segnalazioni, Data Analyst, Designer) leggono gli stessi voti senza dati
// delle persone con lo strumento feedback_studio della funzione `agenti`; ogni lunedì un riassunto e, se un modello prende voti
// bassi, un allarme nelle novità dei reparti (admin_api.feedback_novita, cron studio-feedback-agenti).
// Testi delle persone e del database: sempre con el() (nodi di testo).
(function () {
  'use strict';
  SUB.Feedback = 'Le stelle e i commenti che le persone lasciano su Studio dopo aver generato.';

  const KIND = { video: 'Video', image: 'Foto', voice: 'Voce', sound: 'Effetti sonori', music: 'Musica', clip: 'Clip', general: 'Generale' };
  const TRIG = { gen_done: 'Dopo una generazione', open: 'All’apertura di Studio' };
  const REVIEW = { nuovo: ['Da leggere', 'new'], visto: ['Letto', 'no'], in_lavoro: ['In lavoro', 'queued'], risolto: ['Risolto', 'done'], archiviato: ['Archiviato', 'no'] };
  const FILTERS = [['all', 'Tutti'], ['new', 'Da leggere'], ['low', '1–2 stelle'], ['comment', 'Con commento']];
  const WHO = [['all', 'Tutti'], ['users', 'Utenti'], ['team', 'Team']];
  const LANG = { it: 'Italiano', en: 'Inglese', fr: 'Francese', de: 'Tedesco', pt: 'Portoghese', es: 'Spagnolo' };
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
  const PAGE = 60;

  const F = S.fb = { days: 30, who: 'all', filter: 'all', q: '', kind: '', model: '', d: null, off: false, err: '', more: [], moreEnd: false, open: null, busy: false, drafts: {} };
  let MAIN = null, LIST = null, qT = 0;

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const avg = (a) => (a == null ? '—' : (+a).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
  const pill = (txt, cls) => el('span', { class: 'pill ' + (cls || 'no') }, txt);
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const canEdit = () => CAN('reports_decide');
  const short = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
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

  // ------------------------------------------------------------------ dati
  async function fetchFb() {
    try { F.d = await sql('feedback', args()); F.off = false; F.err = ''; F.more = []; F.moreEnd = false; }
    catch (e) { if (isOff(e)) { F.off = true; F.d = null; F.err = ''; } else F.err = explain(e); }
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

  // ------------------------------------------------------------------ pagina
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== 'feedback' || !MAIN) return;
    const segOf = (list, cur, set, label) => el('div', { class: 'seg', role: 'radiogroup', 'aria-label': label },
      ...list.map(([k, l]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(cur === k), 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l)));
    const who = segOf(WHO, F.who, (k) => { F.who = k; refreshAll(); }, 'Chi ha votato');
    const per = segOf([[7, '7 g'], [30, '30 g'], [90, '90 g']], F.days, (d) => { F.days = d; refreshAll(); }, 'Periodo');
    const body = el('div', { class: 'body fb' });
    rc(MAIN, head('Feedback'), body);
    if (F.err && !F.d) { rc(body, el('div', { class: 'err' }, F.err)); return; }
    if (F.off) { rc(body, el('div', { class: 'ov fb-ov' }, offBox())); return; }
    const D = F.d;
    if (!D) { rc(body, el('div', { class: 'ov fb-ov' }, el('div', { class: 'fb-bar' }, who, per), el('div', { class: 'loading' }, 'Caricamento…'))); return; }
    rc(body, el('div', { class: 'ov fb-ov' },
      el('div', { class: 'fb-bar' }, who, per),
      kpis(D),
      el('div', { class: 'fb-grid' }, distCard(D), kindCard(D)),
      modelCard(D),
      buildList(),
      el('div', { class: 'fb-grid' }, rulesCard(D), agentsCard(D))));
    paintList();
  }
  const offBox = () => el('section', { class: 'card fb-card' }, el('h2', null, 'Manca un passo sul database'),
    el('p', { class: 'fb-lead' }, 'Lancia la migrazione 20261217150000_studio_feedback.sql dall’editor SQL, poi «Aggiorna i dati».'));

  function kpis(D) {
    const s = D.sum || {};
    const k = (label, value, sub, cls) => el('div', { class: 'kpi' + (cls ? ' ' + cls : '') }, el('b', null, value), el('span', null, label), sub ? el('small', null, sub) : null);
    return el('div', { class: 'kpis fb-kpis' },
      k('Media', s.rated ? avg(s.avg) + ' / 5' : '—', s.rated ? (s.people === 1 ? 'da 1 persona' : 'da ' + num(s.people) + ' persone') : 'ancora nessun voto'),
      k('Voti', num(s.rated), s.team && F.who === 'all' ? num(s.team) + ' del team' : null),
      k('Commenti', num(s.comments)),
      k('Risposte', pct(s.rated, s.shown), s.shown ? num(s.dismissed) + ' chiusi senza voto su ' + num(s.shown) : null),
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
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Stelle'), el('div', { class: 'fb-dist', role: 'table', 'aria-label': 'Voti per numero di stelle' }, ...rows), tot ? how : null);
  }

  const tw = (t) => el('div', { class: 'fb-tw' }, t);
  function kindCard(D) {
    const rows = (D.by_kind || []).map((x) => el('tr', { 'aria-current': String(F.kind === x.kind), title: 'Mostra solo ' + (KIND[x.kind] || x.kind), onclick: () => { F.kind = F.kind === x.kind ? '' : x.kind; F.model = ''; paint(); refreshList(); } },
      el('td', null, KIND[x.kind] || x.kind), el('td', { class: 'num' }, num(x.n)), el('td', { class: 'num' }, avg(x.avg)), el('td', { class: 'num' }, x.low ? el('span', { class: 'fb-low' }, num(x.low)) : '0'), el('td', { class: 'num muted' }, num(x.asked))));
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Per argomento'),
      rows.length ? tw(el('table', { class: 'tbl fb-tbl' }, el('thead', null, el('tr', null, el('th', null, 'Argomento'), el('th', { class: 'num' }, 'Voti'), el('th', { class: 'num' }, 'Media'), el('th', { class: 'num' }, '1–2 ★'), el('th', { class: 'num' }, 'Chiesti'))), el('tbody', null, ...rows)))
        : el('p', { class: 'fb-empty' }, 'Ancora niente.'));
  }

  function modelCard(D) {
    const rows = (D.by_model || []).map((x) => el('tr', { 'aria-current': String(F.model === x.model_id), title: 'Mostra solo ' + (x.name || x.model_id), onclick: () => { F.model = F.model === x.model_id ? '' : x.model_id; F.kind = ''; paint(); refreshList(); } },
      el('td', null, el('b', null, x.name || x.model_id), el('small', { class: 'fb-sub' }, KIND[x.kind] || x.kind || '')),
      el('td', { class: 'num' }, num(x.n)), el('td', { class: 'num' }, el('span', { class: x.n >= 3 && x.avg < 3 ? 'fb-low' : '' }, avg(x.avg))),
      el('td', { class: 'num' }, x.low ? el('span', { class: 'fb-low' }, num(x.low)) : '0'), el('td', { class: 'num' }, num(x.comments)), el('td', { class: 'muted' }, when(x.last))));
    return el('section', { class: 'card fb-card' }, el('h2', null, 'Per modello', el('span', { class: 'leg' }, 'I peggiori in alto')),
      rows.length ? tw(el('table', { class: 'tbl fb-tbl' }, el('thead', null, el('tr', null, el('th', null, 'Modello'), el('th', { class: 'num' }, 'Voti'), el('th', { class: 'num' }, 'Media'), el('th', { class: 'num' }, '1–2 ★'), el('th', { class: 'num' }, 'Commenti'), el('th', null, 'Ultimo'))), el('tbody', null, ...rows)))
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
      el('span', { title: full(x.at) }, when(x.at)),
      x.team ? pill('Team', 'queued') : null,
      x.user ? el('button', { class: 'linkish', type: 'button', onclick: (e) => { e.stopPropagation(); openUser(x.user.id); } }, x.user.who || x.user.email) : null);
    const top = el('button', { class: 'fb-it-top', type: 'button', 'aria-expanded': String(open), onclick: () => { F.open = open ? null : x.id; paintList(); } },
      stars(x.rating), x.comment ? el('span', { class: 'fb-cm' }, x.comment) : el('span', { class: 'fb-cm muted' }, 'Senza commento'),
      el('span', { class: 'fb-rv' }, pill(rl, rcls)));
    return el('li', { class: 'fb-it' + (x.rating <= 2 ? ' low' : '') + (open ? ' open' : '') }, top, meta, open ? detail(x) : null);
  }

  function detail(x) {
    const facts = [];
    const add = (l, v) => { if (v != null && v !== '') facts.push(el('div', { class: 'fb-fact' }, el('span', null, l), el('b', null, v))); };
    add('Votato', short(x.at));
    add('Riquadro mostrato', short(x.shown_at));
    add('Lingua di Studio', LANG[x.lang] || x.lang);
    add('Modo', MODE[x.mode] || x.mode);
    if (x.job) {
      const p = x.job.params || {};
      Object.keys(PARAM).forEach((k) => { if (p[k] != null) add(PARAM[k][0], PARAM[k][1](p[k])); });
      add('Crediti', x.job.credits != null ? num(x.job.credits) + (x.job.refunded ? ' (restituiti)' : '') : null);
      add('Tempo della generazione', x.job.secs != null ? (x.job.secs < 60 ? x.job.secs + ' s' : Math.floor(x.job.secs / 60) + ' min ' + String(x.job.secs % 60).padStart(2, '0') + ' s') : null);
    }
    if (x.reviewed_by) add('Ultima modifica', (x.reviewed_by.split('@')[0]) + ' · ' + when(x.reviewed_at));
    const box = el('div', { class: 'fb-det' }, facts.length ? el('div', { class: 'fb-facts' }, ...facts) : null);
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
        el('li', null, el('b', null, 'Ogni lunedì'), ' un riassunto della settimana nelle novità dei reparti.'),
        el('li', null, el('b', null, 'Allarme'), ' quando un modello prende 3 voti da 1–2 stelle in 48 ore. I voti del team non contano.')),
      el('p', { class: 'fb-note' }, last ? 'Ultima novità mandata agli agenti ' + when(last) + '.' : 'Ancora nessuna novità mandata agli agenti.'),
      CAN('agents') ? el('div', { class: 'fb-rsave' }, el('button', { class: 'btn sm', type: 'button', onclick: () => go('agents') }, 'Apri Agenti')) : null);
  }

  EXT.push({
    match: (v) => v === 'feedback',
    allowed: () => CAN('reports'),
    load: async () => { await fetchFb(); },
    render: (main) => paint(main),
  });
})();
