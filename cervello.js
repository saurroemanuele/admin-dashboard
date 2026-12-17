// Sezione "Second brain" (view `brain`, solo il proprietario): la memoria di Yunoly che Muse scrive parlando con Emanuele.
// Al centro un cervello 3D (cervello3d.js, WebGL2, caricato solo qui): ogni nota e' un neurone, i collegamenti sono sinapsi.
// Accanto: note recenti e ricerca, il dettaglio di una nota con la storia delle correzioni, i piani BUILD_PLAN_<nome>.md
// dell'Agent Architect. Tutti i dati passano dalla funzione Supabase `agenti` (op `brain`, stesse rotte /brain/* di muse-api,
// piu' `brain_plan_status`, `brain_plan_built` e `run` per l'Architect). Testi delle note: sempre con el() (nodi di testo).
(function () {
  'use strict';
  const CB_V = 2;   // si alza quando cambia cervello3d.js (il modulo si carica con ?v=)
  // [id, nome, nome al plurale, colore sul fondo scuro]
  const KINDS = [
    ['decision', 'Decisione', 'Decisioni', '#4D9DFF'], ['fact', 'Fatto', 'Fatti', '#3DD6A0'], ['idea', 'Idea', 'Idee', '#FFE066'],
    ['learning', 'Lezione', 'Lezioni', '#5EE0F0'], ['sop', 'Procedura', 'Procedure', '#A3E635'], ['commitment', 'Impegno', 'Impegni', '#FFB547'],
    ['preference', 'Preferenza', 'Preferenze', '#C77DFF'], ['open_question', 'Domanda aperta', 'Domande', '#FF6B8A'],
    ['correction', 'Correzione', 'Correzioni', '#FF8A4C'], ['build_result', 'Costruito', 'Costruiti', '#E8ECF4'],
  ];
  const K = Object.fromEntries(KINDS.map(([id, name, many, color]) => [id, { id, name, many, color }]));
  const COLORS = Object.fromEntries(KINDS.map((k) => [k[0], k[3]]));
  const DEPS = [['yunoly', 'Yunoly'], ['noonframe', 'NoonFrame'], ['personal_ops', 'Personale']];
  const DEP = Object.fromEntries(DEPS);
  const CONF = { verified: 'Verificata', stated: 'Detta da te', inferred: 'Dedotta' };
  const VIS = { emanuele_only: 'Solo tu', team: 'Team e agenti', agents: 'Agenti' };
  const PST = { bozza: ['Bozza', 'no'], pronto: ['Da approvare', 'new'], approvato: ['Approvato', 'done'], costruito: ['Costruito', 'queued'], archiviato: ['Archiviato', 'no'] };
  const ETYPE = { supersedes: 'corregge', explicit: 'collegata', tag: 'stesso tag', entity: 'stesso nome', similarity: 'simile' };
  const READY = 'ready_for_plan';
  const OFF = ['brain_not_ready', 'bad_op', 'missing'];
  SUB['Second brain'] = 'La memoria di Yunoly: quello che dici a Muse diventa decisioni, fatti e idee. Gli agenti la leggono prima di lavorare, l\'Architect trasforma le idee in piani.';

  const B = S.cb = { g: null, gsig: '', recent: null, plans: null, off: false, err: '', loading: false, q: '', results: null, searching: false,
    dep: '', kinds: new Set(), tag: '', hist: false, tab: 'recenti', sel: null, plan: null, form: null, back: [], det: {}, pdet: {}, built: null };
  const MOBILE = window.matchMedia('(max-width: 900px)');
  const desk = () => !MOBILE.matches;
  const host = el('div', { class: 'cb3' });
  let root = null, scene = null, sceneErr = '', sceneLoading = null, applied = '', pollT = 0, qT = 0, sheetEl = null, sideKey = '';
  const IC = { back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5', x: 'M6 6l12 12M18 6L6 18',
    clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', spin: 'M20 11a8 8 0 0 0-14.6-4.5L4 8M4 3v5h5M4 13a8 8 0 0 0 14.6 4.5L20 16M20 21v-5h-5',
    home: 'M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0zM12 9v6M9 12h6', dl: 'M12 4v11M7 10l5 5 5-5M5 20h14', copy: 'M9 9h10v11H9zM5 15V4h10' };
  const ico = (d, w) => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: w || 18, height: w || 18, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
  const dot = (c) => el('i', { class: 'cb-dot', style: '--kc:' + c });
  const day = (iso) => { const t = new Date(iso); if (isNaN(t)) return ''; return t.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: t.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }); };
  const dayLong = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }); };
  const kindOf = (k) => K[k] || { id: k, name: k, many: k, color: '#8fa3ff' };

  // ---------------------------------------------------------------- server
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke('agenti', { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let j = null;
      if (ctx && typeof ctx.json === 'function') { try { j = await ctx.json(); } catch (e) { /* */ } }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      const g = gateOf(j && j.error);
      if (g && !again && await reauth(g)) return call(op, body, true);
      throw Object.assign({}, j || {}, { code: g ? 'auth' : (j && j.error) || (ctx && ctx.status === 404 ? 'missing' : 'net'), status: ctx && ctx.status });
    }
    return res.data;
  }
  const brain = (method, route, query, body) => call('brain', { method, route, query: query || undefined, body: body || undefined });
  function why(e) {
    const c = e && e.code;
    if (c === 'mfa_required' || c === 'auth') return 'Accesso scaduto: entra di nuovo.';
    if (c === 'no_perm') return 'Il second brain lo vede solo il proprietario.';
    if (OFF.includes(c)) return 'Il second brain non è ancora acceso.';
    if (c === 'looks_like_secret') return 'Sembra che ci sia una chiave o una password: toglila e riprova. Nel second brain non vanno segreti.';
    if (c === 'already_superseded') return 'Questa nota è già stata corretta: apri la versione più nuova.';
    if (c === 'same_content') return 'La correzione è uguale alla nota: cambia il titolo o il testo.';
    if (c === 'not_an_idea') return '"Pronta per un piano" vale solo per le idee.';
    if (c === 'invalid_note') return (e.field === 'title' || e.field === 'body') && e.hint ? e.hint : 'Controlla i campi della nota.';
    if (c === 'note_not_found') return 'Questa nota non c\'è più.';
    if (c === 'plan_not_found' || c === 'piano') return 'Questo piano non c\'è più.';
    if (c === 'paused') return 'Gli agenti sono fermi: l\'Architect scriverà il piano quando li riaccendi. L\'idea resta in coda.';
    if (c === 'off') return 'L\'Agent Architect è spento: accendilo da Agenti, Reparti.';
    if (c === 'busy') return 'L\'Architect sta già lavorando: riprova tra poco.';
    if (c === 'budget') return 'Tetto di spesa del mese raggiunto: gli agenti ripartono il 1° del mese.';
    if (c === 'niente_da_fare') return 'Questa idea non si può pianificare: dev\'essere un\'idea attuale, non una versione corretta.';
    if (c === 'gia_costruito') return 'Questo piano è già segnato come costruito.';
    if (c === 'net') return 'Il server non risponde: riprova tra poco.';
    return 'Qualcosa non è andato: riprova tra poco.';
  }

  // ---------------------------------------------------------------- dati
  function listQuery() {
    const q = { limit: 50 };
    if (B.dep) q.department = B.dep;
    if (B.kinds.size) q.kind = [...B.kinds].join(',');
    if (B.tag) q.tag = B.tag;
    return q;
  }
  async function loadAll(force) {
    if (B.loading && !force) return;
    B.loading = true;
    try {
      const [g, rec, pl] = await Promise.all([brain('GET', '/brain/graph', { history: 1 }), brain('GET', '/brain/recent', listQuery()), brain('GET', '/brain/plans', { limit: 50 })]);
      setGraph(g); B.recent = rec.notes || []; B.plans = pl.plans || []; B.off = false; B.err = '';
      if (B.q) await runSearch(true);
    } catch (e) {
      if (OFF.includes(e.code)) { B.off = true; B.err = ''; } else B.err = why(e);
    } finally { B.loading = false; }
  }
  function setGraph(g) {
    const nodes = (g && g.nodes) || [], edges = (g && g.edges) || [];
    B.g = { nodes, edges, byId: new Map(nodes.map((n) => [n.id, n])) };
    B.gsig = nodes.map((n) => n.id + (n.current ? '' : '~') + n.tags.join('.')).join('|') + '#' + edges.length;
  }
  async function loadRecent() {
    try { const r = await brain('GET', '/brain/recent', listQuery()); B.recent = r.notes || []; B.err = ''; } catch (e) { if (OFF.includes(e.code)) B.off = true; else toast(why(e)); }
    paint();
  }
  async function loadPlans() { try { const r = await brain('GET', '/brain/plans', { limit: 50 }); B.plans = r.plans || []; } catch (e) { /* resta la lista di prima */ } }
  async function runSearch(quiet) {
    const q = B.q.trim();
    if (q.length < 2) { B.results = null; B.searching = false; if (!quiet) paint(); return; }
    B.searching = true; if (!quiet) paint();
    try {
      const qq = listQuery(); qq.q = q; if (B.hist) qq.include_superseded = 1;
      const r = await brain('GET', '/brain/search', qq);
      if (B.q.trim() === q) B.results = r.notes || [];
    } catch (e) { if (!quiet) toast(why(e)); B.results = []; }
    B.searching = false; if (!quiet) paint();
  }
  async function refresh() { await loadAll(true); paint(); }

  // ---------------------------------------------------------------- filtri -> cervello 3D
  function passes(n) {
    if (B.dep && n.department !== B.dep) return false;
    if (B.kinds.size && !B.kinds.has(n.kind)) return false;
    if (B.tag && !(n.tags || []).includes(B.tag)) return false;
    if (!B.hist && !n.current) return false;
    return true;
  }
  function apply3d() {
    if (!scene || !B.g) return;
    if (applied !== B.gsig) { scene.setData(B.g.nodes, B.g.edges, COLORS); applied = B.gsig; }
    const hits = B.results ? new Set(B.results.map((n) => n.id)) : null;
    const vis = new Map();
    for (const n of B.g.nodes) vis.set(n.id, !passes(n) ? 0.06 : hits && !hits.has(n.id) ? 0.3 : 1);
    scene.setFx(vis, hits);
    scene.select(B.sel && B.g.byId.has(B.sel) ? B.sel : null, false);
  }
  function startScene() {
    if (scene || sceneLoading || sceneErr) return;
    const ok = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
    if (!ok) { sceneErr = 'Questo dispositivo non mostra il 3D: le note sono comunque qui sotto.'; paintMsg(); return; }
    sceneLoading = import('/cervello3d.js?v=' + CB_V).then((mod) => {
      sceneLoading = null;
      if (S.view !== 'brain' || !host.isConnected) return;
      scene = mod.mount(host, {
        onPick: (id) => { if (id) openNote(id); else if (desk() && B.sel && !B.form) closeAll(); },
        onHover: (id) => { const r = root && root.querySelectorAll('.cb-row.hot'); if (r) r.forEach((x) => x.classList.remove('hot')); if (id && root) { const x = root.querySelector('.cb-row[data-id="' + id + '"]'); if (x) x.classList.add('hot'); } },
        onError: () => { sceneErr = 'Il 3D si è fermato: ricarica la pagina.'; stopScene(); paintMsg(); },
      });
      applied = ''; apply3d(); paintMsg(); paintTools();
    }).catch((e) => { console.error(e); sceneLoading = null; sceneErr = 'Il cervello 3D non si è caricato: ricarica la pagina.'; paintMsg(); });
  }
  function stopScene() { if (scene) { try { scene.destroy(); } catch (e) { /* */ } scene = null; } applied = ''; }

  // ---------------------------------------------------------------- navigazione tra lista, nota, piano, modulo
  function snap() { return { sel: B.sel, plan: B.plan }; }
  async function openNote(id) {
    if (!id) return;
    if (B.sel !== id || B.plan != null || B.form) { if (B.sel || B.plan != null) B.back.push(snap()); }
    B.sel = id; B.plan = null; B.form = null; B.built = null;
    if (scene) scene.select(B.g && B.g.byId.has(id) ? id : null, true);
    paint();
    try { B.det[id] = await brain('GET', '/brain/notes/' + id); } catch (e) { B.det[id] = { error: why(e) }; }
    if (B.sel === id) paint();
  }
  async function openPlan(id) {
    if (B.sel || B.plan != null) B.back.push(snap());
    B.plan = id; B.sel = null; B.form = null; B.built = null;
    if (scene) scene.select(null);
    paint();
    try { B.pdet[id] = await brain('GET', '/brain/plans/' + id); } catch (e) { B.pdet[id] = { error: why(e) }; }
    if (B.plan === id) paint();
  }
  function goBack() {
    if (B.form) { B.form = null; paint(); return; }
    const p = B.back.pop();
    if (!p) { closeAll(); return; }
    B.sel = p.sel; B.plan = p.plan; B.built = null;
    if (scene) scene.select(B.sel && B.g && B.g.byId.has(B.sel) ? B.sel : null);
    paint();
  }
  function closeAll() {
    B.sel = null; B.plan = null; B.form = null; B.back = []; B.built = null;
    if (scene) scene.select(null);
    paint();
  }
  const detailOpen = () => !!(B.form || B.plan != null || B.sel);

  // ---------------------------------------------------------------- struttura della pagina
  let qInput = null;
  function build(main) {
    qInput = el('input', { type: 'search', placeholder: 'Cerca nelle note', 'aria-label': 'Cerca nelle note', autocomplete: 'off', enterkeyhint: 'search', value: B.q,
      oninput: (e) => { B.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => runSearch(), 320); },
      onkeydown: (e) => { if (e.key === 'Escape' && B.q) { e.preventDefault(); B.q = ''; e.target.value = ''; runSearch(); } } });
    const search = el('form', { class: 'cb-q', role: 'search', onsubmit: (e) => { e.preventDefault(); clearTimeout(qT); runSearch(); } }, ico(IC.search, 16), qInput);
    const filt = el('div', { class: 'cb-filt' }, search, el('div', { class: 'cb-deps' }));
    const stage = el('section', { class: 'cb-stage', 'aria-label': 'Il second brain in 3D' }, host,
      el('div', { class: 'cb-msg', hidden: true }),
      el('div', { class: 'cb-tools' }));
    const kinds = el('div', { class: 'cb-kinds', role: 'group', 'aria-label': 'Tipi di nota' });
    const left = el('div', { class: 'cb-left' }, stage);
    if (desk()) { stage.append(el('div', { class: 'cb-top' }, filt), el('div', { class: 'cb-bot' }, kinds)); }
    else left.append(el('div', { class: 'cb-mfilt' }, filt, kinds));
    root = el('div', { class: 'cb-body body' }, left, el('aside', { class: 'cb-side', 'aria-label': 'Note e piani' }));
    if (!desk()) left.append(root.lastChild);
    const head = el('div', { class: 'head cb-head' }, el('div', { class: 'ttl' }, el('h1', null, 'Second brain'), desk() ? el('p', null, SUB['Second brain']) : null), el('div', { class: 'cb-hr' }));
    rc(main, head, root);
    sideKey = '';
    startScene();
  }

  function paint() {
    if (!root || !document.body.contains(root)) return;
    paintHead(); paintFilters(); paintTools(); paintMsg(); apply3d();
    const side = root.querySelector('.cb-side');
    if (desk()) {
      const key = B.form ? 'f' + (B.form.id || '') : B.plan != null ? 'p' + B.plan : B.sel ? 'n' + B.sel : 'l' + B.tab;
      const top = key === sideKey ? side.scrollTop : 0;
      if (!(B.form && key === sideKey && side.querySelector('.cb-form'))) rc(side, B.form ? formPane() : B.plan != null ? planPane() : B.sel ? notePane() : listPane());
      side.scrollTop = top; sideKey = key;
      side.classList.toggle('det', detailOpen());
    } else {
      const top = side.scrollTop; rc(side, listPane()); side.scrollTop = top;
      if (detailOpen()) openSheet(); else closeSheet();
    }
  }
  function paintHead() {
    const hr = document.querySelector('.cb-hr'); if (!hr) return;
    const cur = B.g ? B.g.nodes.filter((n) => n.current).length : 0, toApprove = (B.plans || []).filter((p) => p.status === 'pronto' || p.status === 'bozza').length;
    const add = el('button', { class: desk() ? 'btn primary sm' : 'btn primary sm cb-add', type: 'button', onclick: () => newNote(), 'aria-label': 'Nuova nota' }, ico(IC.plus, 16), desk() ? 'Nuova nota' : null);
    if (!desk()) { rc(hr, toApprove ? el('button', { class: 'pill new cb-pl', type: 'button', onclick: () => { B.tab = 'piani'; closeAll(); } }, toApprove + (toApprove === 1 ? ' piano' : ' piani')) : null, add); return; }
    rc(hr, B.g && !B.off ? el('span', { class: 'cb-stat' }, el('b', null, num(cur)), cur === 1 ? ' nota' : ' note', el('span', { class: 'cb-sep' }, '·'), el('b', null, num(B.g.edges.length)), ' collegamenti') : null,
      toApprove ? el('button', { class: 'pill new cb-pl', type: 'button', onclick: () => { B.tab = 'piani'; closeAll(); } }, toApprove === 1 ? '1 piano da approvare' : toApprove + ' piani da approvare') : null, add);
  }
  function paintFilters() {
    const deps = root.querySelector('.cb-deps'), kinds = root.querySelector('.cb-kinds');
    if (qInput && document.activeElement !== qInput && qInput.value !== B.q) qInput.value = B.q;
    const setDep = (k) => { B.dep = k; loadRecent(); if (B.q) runSearch(); };
    rc(deps, el('div', { class: 'seg cb-seg' }, [['', 'Tutto'], ...DEPS].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(B.dep === k), onclick: () => setDep(k) }, l))),
      B.tag ? el('button', { class: 'cb-tagf', type: 'button', title: 'Togli il filtro', onclick: () => { B.tag = ''; loadRecent(); if (B.q) runSearch(); } }, '#' + B.tag, ico(IC.x, 13)) : null);
    const counts = {};
    for (const n of (B.g && B.g.nodes) || []) if (n.current && (!B.dep || n.department === B.dep)) counts[n.kind] = (counts[n.kind] || 0) + 1;
    const shown = KINDS.filter(([k]) => counts[k] || B.kinds.has(k));
    const toggle = (k) => { if (B.kinds.has(k)) B.kinds.delete(k); else B.kinds.add(k); if (B.kinds.size === KINDS.length) B.kinds.clear(); loadRecent(); if (B.q) runSearch(); };
    rc(kinds, (shown.length ? shown : KINDS).map(([k, l, many, c]) => el('button', { class: 'cb-k', type: 'button', 'aria-pressed': String(B.kinds.has(k)), style: '--kc:' + c, onclick: () => toggle(k) },
      el('i'), counts[k] > 1 ? many : l, counts[k] ? el('small', null, String(counts[k])) : null)),
      B.kinds.size ? el('button', { class: 'cb-k cb-kx', type: 'button', onclick: () => { B.kinds.clear(); loadRecent(); if (B.q) runSearch(); } }, 'Tutti i tipi') : null);
  }
  function paintTools() {
    const t = root && root.querySelector('.cb-tools'); if (!t) return;
    const b = (label, d, on, fn) => el('button', { class: 'cb-tb', type: 'button', title: label, 'aria-label': label, 'aria-pressed': on == null ? null : String(on), onclick: fn }, ico(d, 17));
    rc(t, b(B.hist ? 'Nascondi le versioni vecchie' : 'Mostra anche le versioni corrette', IC.clock, B.hist, () => { B.hist = !B.hist; if (B.q) runSearch(); paint(); }),
      scene ? b(scene.auto ? 'Ferma la rotazione' : 'Fai girare il cervello', IC.spin, scene.auto, () => { scene.setAuto(!scene.auto); paintTools(); }) : null,
      scene ? b('Torna alla vista iniziale', IC.home, null, () => scene.reset()) : null);
  }
  function paintMsg() {
    const m = root && root.querySelector('.cb-msg'); if (!m) return;
    let t = null;
    if (B.off) t = [el('b', null, 'Il second brain non è ancora acceso'), el('span', null, 'Si accende con la migrazione e le funzioni nuove: da lì le note di Muse arrivano qui come neuroni.')];
    else if (B.err) t = [el('b', null, B.err), el('button', { class: 'btn sm', type: 'button', onclick: () => refresh() }, 'Riprova')];
    else if (sceneErr) t = [el('span', null, sceneErr)];
    else if (B.g && !B.g.nodes.length) t = [el('b', null, 'Ancora nessuna nota'), el('span', null, 'Parla con Muse, oppure premi Nuova nota: ogni nota si accende qui.')];
    else if (!B.g && (B.loading || !scene)) t = null;
    m.hidden = !t; if (t) rc(m, el('div', { class: 'cb-msgc' }, t));
  }

  // ---------------------------------------------------------------- lista: Recenti e Piani
  function listPane() {
    const toApprove = (B.plans || []).filter((p) => p.status === 'pronto' || p.status === 'bozza').length;
    const tabs = el('div', { class: 'seg cb-tabs', role: 'tablist' },
      el('button', { type: 'button', role: 'tab', 'aria-pressed': String(B.tab === 'recenti'), 'aria-selected': String(B.tab === 'recenti'), onclick: () => { B.tab = 'recenti'; paint(); } }, B.results ? 'Risultati' : 'Recenti'),
      el('button', { type: 'button', role: 'tab', 'aria-pressed': String(B.tab === 'piani'), 'aria-selected': String(B.tab === 'piani'), onclick: () => { B.tab = 'piani'; paint(); } }, 'Piani', toApprove ? el('i', { class: 'cb-n' }, String(toApprove)) : null));
    return [tabs, B.tab === 'piani' ? plansList() : notesList()];
  }
  function noteRow(n, extra) {
    const k = kindOf(n.kind);
    return el('button', { class: 'cb-row', type: 'button', 'data-id': n.id, 'aria-current': String(B.sel === n.id), onclick: () => openNote(n.id),
      onmouseenter: () => scene && scene.hover(n.id), onmouseleave: () => scene && scene.hover(null), onfocus: () => scene && scene.hover(n.id), onblur: () => scene && scene.hover(null) },
      dot(k.color),
      el('span', { class: 'cb-row-b' }, el('b', null, n.title),
        el('small', null, [k.name, DEP[n.department] || n.department, day(n.valid_from || n.created_at)].concat(n.current === false ? ['corretta'] : []).concat(extra || []).join(' · '))),
      (n.tags || []).includes(READY) ? el('span', { class: 'pill queued' }, 'Per un piano') : null);
  }
  function notesList() {
    if (B.off) return el('div', { class: 'cb-empty' }, 'Qui ci saranno le note più recenti: decisioni, fatti, idee. Muse le scrive mentre parli con lui.');
    if (B.results || B.searching) {
      if (B.searching && !B.results) return el('div', { class: 'cb-empty' }, 'Cerco…');
      const r = B.results || [];
      return el('div', { class: 'cb-list' }, el('div', { class: 'cb-lh' }, r.length ? (r.length === 1 ? '1 nota' : r.length + ' note') + ' per «' + B.q.trim() + '»' : 'Nessuna nota per «' + B.q.trim() + '»'),
        r.map((n) => noteRow(n)));
    }
    if (!B.recent) return el('div', { class: 'cb-empty' }, B.err ? B.err : 'Caricamento…');
    if (!B.recent.length) return el('div', { class: 'cb-empty' }, B.dep || B.kinds.size || B.tag ? 'Nessuna nota con questi filtri.' : 'Ancora nessuna nota. Parla con Muse, oppure premi Nuova nota.');
    return el('div', { class: 'cb-list' }, B.recent.map((n) => noteRow(n)));
  }
  function planRow(p) {
    const st = PST[p.status] || [p.status, 'no'];
    return el('button', { class: 'cb-row cb-prow', type: 'button', 'aria-current': String(B.plan === p.id), onclick: () => openPlan(p.id) },
      el('span', { class: 'cb-doc', 'aria-hidden': 'true' }, 'MD'),
      el('span', { class: 'cb-row-b' }, el('b', null, p.title), el('small', { class: 'cb-mono' }, p.name + ' · v' + p.version + ' · ' + day(p.updated_at))),
      el('span', { class: 'pill ' + st[1] }, st[0]));
  }
  function plansList() {
    if (B.off) return el('div', { class: 'cb-empty' }, 'Qui arriveranno i piani dell\'Agent Architect: un file BUILD_PLAN per ogni idea pronta, da approvare e portare in Claude Code.');
    if (!B.plans) return el('div', { class: 'cb-empty' }, 'Caricamento…');
    const live = B.plans.filter((p) => p.status !== 'archiviato'), old = B.plans.filter((p) => p.status === 'archiviato');
    if (!B.plans.length) return el('div', { class: 'cb-empty' }, el('b', null, 'Ancora nessun piano.'), ' Segna un\'idea come "Pronta per un piano": l\'Architect scrive subito il file BUILD_PLAN, anche con gli agenti fermi.');
    return el('div', { class: 'cb-list' }, live.map(planRow),
      old.length ? el('details', { class: 'cb-old' }, el('summary', null, 'Archiviati (' + old.length + ')'), old.map(planRow)) : null);
  }

  // ---------------------------------------------------------------- dettaglio di una nota
  function backRow(right) {
    return el('div', { class: 'cb-bk' }, el('button', { class: 'cb-back', type: 'button', onclick: () => goBack(), 'aria-label': B.back.length ? 'Indietro' : 'Chiudi' }, ico(desk() || B.back.length ? IC.back : IC.x, 18), desk() ? (B.back.length ? 'Indietro' : 'Tutte le note') : null), right || null);
  }
  function notePane() {
    const id = B.sel, d = B.det[id], gn = B.g && B.g.byId.get(id);
    if (!d) return [backRow(), gn ? noteHead(gn) : null, el('div', { class: 'cb-empty' }, 'Caricamento…')];
    if (d.error) return [backRow(), el('div', { class: 'cb-empty' }, d.error)];
    const n = d.note, cur = !n.superseded_by;
    const fix = cur ? el('button', { class: 'btn sm', type: 'button', onclick: () => fixNote(n) }, 'Correggi') : null;
    const out = [backRow(fix), noteHead(n)];
    if (!cur) out.push(el('div', { class: 'cb-old-b' }, 'Questa versione è stata corretta.', d.current_id && d.current_id !== n.id ? el('button', { class: 'btn sm', type: 'button', onclick: () => openNote(d.current_id) }, 'Apri la versione attuale') : null));
    if (n.body) out.push(el('p', { class: 'cb-body-t' }, n.body));
    if ((n.tags || []).length) out.push(el('div', { class: 'cb-tags' }, n.tags.map((t) => el('button', { class: 'cb-tag', type: 'button', title: 'Mostra le note con questo tag', onclick: () => { B.tag = t; closeAll(); loadRecent(); } }, '#' + t))));
    if (n.kind === 'idea' && cur) out.push(ideaBox(n, d.plan));
    else if (n.kind === 'idea' && d.plan) out.push(ideaBox(n, d.plan, true));
    out.push(el('dl', { class: 'cb-meta' },
      el('dt', null, 'Fonte'), el('dd', null, n.source + (n.source_ref ? ' · ' + n.source_ref : '')),
      el('dt', null, 'Quanto è sicura'), el('dd', null, CONF[n.confidence] || n.confidence),
      el('dt', null, 'Chi la vede'), el('dd', null, VIS[n.visibility] || n.visibility),
      el('dt', null, 'Valida dal'), el('dd', { title: full(n.valid_from || n.created_at) }, dayLong(n.valid_from || n.created_at)),
      el('dt', null, 'Scritta'), el('dd', { title: full(n.created_at) }, dayLong(n.created_at) + (n.created_by ? ' · da ' + n.created_by : ''))));
    const links = neighbours(n.id);
    if (links.length) out.push(el('section', { class: 'cb-sec' }, el('h4', null, 'Collegata a ' + links.length + (links.length === 1 ? ' nota' : ' note')),
      el('div', { class: 'cb-list' }, links.map(({ node, e }) => noteRow(node, [e.type === 'supersedes' ? (e.from === n.id ? 'versione di prima' : 'versione nuova') : e.type === 'similarity' || e.type === 'entity' || e.type === 'tag' ? (ETYPE[e.type] + (e.label ? ' (' + e.label + ')' : '')) : ETYPE[e.type] || e.type])))));
    const chain = d.chain || [];
    if (chain.length > 1) out.push(el('section', { class: 'cb-sec' }, el('h4', null, 'Storia delle correzioni'),
      el('ol', { class: 'cb-chain' }, chain.map((c, i) => el('li', { class: c.id === n.id ? 'on' : '' },
        el('button', { type: 'button', onclick: () => { if (c.id !== n.id) openNote(c.id); } },
          el('b', null, 'Versione ' + (i + 1) + (c.current ? ' · attuale' : '')), el('span', null, c.title), el('small', null, dayLong(c.created_at) + (c.created_by ? ' · ' + c.created_by : ''))))))));
    return out;
  }
  function noteHead(n) {
    const k = kindOf(n.kind);
    return el('div', { class: 'cb-nh' }, el('span', { class: 'cb-kc', style: '--kc:' + k.color }, el('i'), k.name, el('em', null, DEP[n.department] || n.department)), el('h2', null, n.title));
  }
  function neighbours(id) {
    if (!B.g) return [];
    const out = [], seen = new Set();
    for (const e of B.g.edges) {
      const o = e.from === id ? e.to : e.to === id ? e.from : null;
      if (!o || seen.has(o)) continue;
      const node = B.g.byId.get(o); if (!node) continue;
      seen.add(o); out.push({ node, e });
    }
    const pr = { supersedes: 0, explicit: 1, entity: 2, tag: 3, similarity: 4 };
    return out.sort((a, b) => (pr[a.e.type] ?? 9) - (pr[b.e.type] ?? 9)).slice(0, 12);
  }
  function ideaBox(n, plan, readOnly) {
    const ready = (n.tags || []).includes(READY);
    const kids = [];
    if (!readOnly) {
      kids.push(el('label', { class: 'cb-sw' }, el('input', { type: 'checkbox', role: 'switch', checked: ready ? true : null, onchange: (e) => setReady(n, e.target.checked) }),
        el('span', null, el('b', null, 'Pronta per un piano'), el('small', null, ready ? 'L\'Architect la trasforma in un file BUILD_PLAN da approvare.' : 'Accendila quando l\'idea è abbastanza chiara da progettarla.'))));
    }
    if (plan) {
      const st = PST[plan.status] || [plan.status, 'no'];
      kids.push(el('button', { class: 'cb-planc', type: 'button', onclick: () => openPlan(plan.id) }, el('span', { class: 'cb-doc' }, 'MD'),
        el('span', { class: 'cb-row-b' }, el('b', { class: 'cb-mono' }, plan.name), el('small', null, 'Versione ' + plan.version + ' · ' + day(plan.updated_at))), el('span', { class: 'pill ' + st[1] }, st[0])));
    } else if (!readOnly) {
      kids.push(el('button', { class: 'btn sm', type: 'button', onclick: (e) => runArchitect(n, e.currentTarget) }, 'Scrivi il piano ora'));
    }
    return el('section', { class: 'cb-idea' }, kids);
  }

  // ---------------------------------------------------------------- dettaglio di un piano
  function planPane() {
    const id = B.plan, d = B.pdet[id], li = (B.plans || []).find((p) => p.id === id);
    if (!d) return [backRow(), li ? planHead(li) : null, el('div', { class: 'cb-empty' }, 'Caricamento…')];
    if (d.error) return [backRow(), el('div', { class: 'cb-empty' }, d.error)];
    const p = d.plan, out = [backRow(), planHead(p)];
    const acts = [
      el('button', { class: 'btn sm primary', type: 'button', onclick: () => download(p) }, ico(IC.dl, 15), 'Scarica il file'),
      el('button', { class: 'btn sm', type: 'button', onclick: () => copy(p) }, ico(IC.copy, 15), 'Copia'),
    ];
    if (p.status === 'pronto' || p.status === 'bozza') acts.push(el('button', { class: 'btn sm good', type: 'button', onclick: () => planStatus(p, 'approvato') }, 'Approva'));
    if (p.status === 'approvato') acts.push(el('button', { class: 'btn sm good', type: 'button', onclick: () => { B.built = { id: p.id, text: '' }; paint(); } }, 'Segna costruito'));
    if (p.status === 'approvato' || p.status === 'archiviato') acts.push(el('button', { class: 'btn sm ghost', type: 'button', onclick: () => planStatus(p, 'pronto') }, 'Rimetti da approvare'));
    if (p.status !== 'archiviato' && p.status !== 'costruito') acts.push(el('button', { class: 'btn sm ghost', type: 'button', onclick: () => planStatus(p, 'archiviato') }, 'Archivia'));
    out.push(el('div', { class: 'cb-acts' }, acts));
    if (B.built && B.built.id === p.id) {
      const ta = el('textarea', { rows: 3, maxlength: 4000, placeholder: 'Com\'è andata? Cosa è uscito diverso dal piano? (facoltativo)', oninput: (e) => { B.built.text = e.target.value; } }, B.built.text);
      out.push(el('div', { class: 'cb-built' }, el('b', null, 'Segna come costruito'), el('small', null, 'L\'esito torna nel second brain come nota "Costruito", collegata all\'idea.'), ta,
        el('div', { class: 'cb-acts' }, el('button', { class: 'btn sm primary', type: 'button', onclick: (e) => planBuilt(p, e.currentTarget) }, 'Salva'), el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { B.built = null; paint(); } }, 'Annulla'))));
    }
    if (p.status === 'costruito' && p.result_note) out.push(el('button', { class: 'cb-res', type: 'button', onclick: () => openNote(p.result_note) }, dot(K.build_result.color), 'Vedi l\'esito nel second brain'));
    const meta = [el('dt', null, 'Idea'), el('dd', null, el('button', { class: 'cb-lnk', type: 'button', onclick: () => openNote(p.idea_id) }, (B.g && B.g.byId.get(p.idea_id) || {}).title || 'Apri l\'idea'))];
    if (p.cites && p.cites.length) meta.push(el('dt', null, 'Note citate'), el('dd', null, String(p.cites.length)));
    if (d.versions && d.versions.length > 1) meta.push(el('dt', null, 'Versioni'), el('dd', null, d.versions.map((v) => 'v' + v.version + ' ' + day(v.at)).join(' · ')));
    if (p.approved_at) meta.push(el('dt', null, 'Approvato'), el('dd', null, dayLong(p.approved_at)));
    out.push(el('dl', { class: 'cb-meta' }, meta));
    out.push(mdView(p.md || ''));
    return out;
  }
  function planHead(p) {
    const st = PST[p.status] || [p.status, 'no'];
    return el('div', { class: 'cb-nh' }, el('span', { class: 'cb-kc cb-mono' }, p.name), el('h2', null, p.title),
      el('div', { class: 'cb-ph' }, el('span', { class: 'pill ' + st[1] }, st[0]), el('small', null, 'Versione ' + p.version + ' · aggiornato ' + when(p.updated_at))));
  }
  // markdown leggero: titoli, elenchi, blocchi di codice, `codice`, **grassetto**, citazioni [nota xxxxxxxx ...] cliccabili. Solo nodi di testo.
  function mdView(md) {
    const out = [], lines = String(md || '').split('\n');
    let list = null, para = [], code = null;
    const flushP = () => { if (para.length) { out.push(el('p', null, inline(para.join(' ')))); para = []; } };
    const flushL = () => { if (list) { out.push(list); list = null; } };
    for (const raw of lines) {
      const l = raw.replace(/\s+$/, ''); let m;
      if (code) { if (/^\s*```/.test(l)) { out.push(el('pre', { class: 'cb-code' }, code.join('\n'))); code = null; } else code.push(raw); continue; }
      if (/^\s*```/.test(l)) { flushP(); flushL(); code = []; continue; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { flushP(); flushL(); out.push(el(m[1].length <= 2 ? 'h3' : 'h4', null, inline(m[2]))); continue; }
      if ((m = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(l))) {
        flushP(); const ord = /^\s*\d/.test(l);
        if (!list || (list.tagName === 'OL') !== ord) { flushL(); list = el(ord ? 'ol' : 'ul'); }
        list.append(el('li', null, inline(m[1]))); continue;
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { flushP(); flushL(); out.push(el('hr')); continue; }
      if (!l.trim()) { flushP(); flushL(); continue; }
      flushL(); para.push(l.trim());
    }
    if (code) out.push(el('pre', { class: 'cb-code' }, code.join('\n')));
    flushP(); flushL();
    return el('div', { class: 'cb-md' }, out);
  }
  function inline(t) {
    const parts = [], re = /(`[^`]+`|\*\*[^*]+\*\*|\[nota ([0-9a-f]{8})[^\]]{0,40}\])/g; let i = 0, m;
    while ((m = re.exec(t))) {
      if (m.index > i) parts.push(t.slice(i, m.index));
      const s = m[0];
      if (s[0] === '`') parts.push(el('code', null, s.slice(1, -1)));
      else if (s[0] === '*') parts.push(el('b', null, s.slice(2, -2)));
      else {
        const full_ = B.g && B.g.nodes.find((n) => n.id.startsWith(m[2]));
        parts.push(full_ ? el('button', { class: 'cb-cite', type: 'button', title: full_.title, style: '--kc:' + kindOf(full_.kind).color, onclick: () => openNote(full_.id) }, s.slice(1, -1)) : el('span', { class: 'cb-cite off' }, s.slice(1, -1)));
      }
      i = m.index + s.length;
    }
    if (i < t.length) parts.push(t.slice(i));
    return parts;
  }

  // ---------------------------------------------------------------- nuova nota e correzione
  function newNote() {
    B.form = { mode: 'new', v: { kind: 'idea', department: B.dep || 'yunoly', title: '', body: '', tags: B.tag || '', confidence: 'stated', visibility: 'team', valid_from: '' }, dateTouched: false, busy: false, err: '' };
    paint(); focusForm();
  }
  function fixNote(n) {
    B.form = { mode: 'fix', id: n.id, v: { kind: n.kind, department: n.department, title: n.title, body: n.body || '', tags: (n.tags || []).join(', '), confidence: n.confidence, visibility: n.visibility, valid_from: (n.valid_from || '').slice(0, 10) }, dateTouched: false, busy: false, err: '' };
    paint(); focusForm();
  }
  function focusForm() { setTimeout(() => { const t = document.querySelector('.cb-form input[name="title"]'); if (t && desk()) t.focus(); }, 30); }
  function formPane() {
    const f = B.form, v = f.v;
    const set = (k) => (e) => { v[k] = e.target.value; if (k === 'valid_from') f.dateTouched = true; };
    const fld = (label, input, hint) => el('label', { class: 'cb-f' }, el('span', null, label), input, hint ? el('small', null, hint) : null);
    const pick = (k, list) => el('select', { name: k, onchange: set(k) }, list.map(([id, l]) => el('option', { value: id, selected: v[k] === id ? true : null }, l)));
    const form = el('form', { class: 'cb-form', onsubmit: (e) => { e.preventDefault(); saveForm(); } },
      el('h2', null, f.mode === 'fix' ? 'Correggi la nota' : 'Nuova nota'),
      f.mode === 'fix' ? el('p', { class: 'cb-fp' }, 'La versione di prima non si cancella: resta nella storia delle correzioni.') : null,
      el('div', { class: 'cb-f2' }, fld('Tipo', pick('kind', KINDS.map((k) => [k[0], k[1]]))), fld('Dove', pick('department', DEPS))),
      fld('Titolo', el('input', { name: 'title', required: true, maxlength: 200, value: v.title, oninput: set('title'), placeholder: 'In una riga, come la diresti' })),
      fld('Testo', el('textarea', { name: 'body', rows: 6, maxlength: 8000, oninput: set('body'), placeholder: 'La versione distillata: cosa, perché, con quali numeri. Niente trascrizioni, niente chiavi o password.' }, v.body)),
      fld('Tag', el('input', { name: 'tags', value: v.tags, oninput: set('tags'), placeholder: 'muse, prezzi, v3', autocapitalize: 'off' }), 'Separati da virgole.'),
      el('div', { class: 'cb-f2' }, fld('Quanto è sicura', pick('confidence', Object.entries(CONF))), fld('Chi la vede', pick('visibility', Object.entries(VIS)))),
      fld('Valida dal', el('input', { name: 'valid_from', type: 'date', value: v.valid_from, oninput: set('valid_from'), max: new Date().toISOString().slice(0, 10) }), f.mode === 'fix' ? 'Lascia così per tenere la data di prima.' : 'Vuoto = oggi.'),
      f.err ? el('div', { class: 'err cb-ferr', role: 'alert' }, f.err) : null,
      el('div', { class: 'cb-acts' }, el('button', { class: 'btn primary', type: 'submit', disabled: f.busy ? true : null }, f.busy ? 'Salvo…' : f.mode === 'fix' ? 'Salva la correzione' : 'Salva la nota'),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => goBack() }, 'Annulla')));
    return form;
  }
  async function saveForm() {
    const f = B.form; if (!f || f.busy) return;
    const v = f.v;
    if (!v.title.trim()) { f.err = 'Serve un titolo.'; paintForm(); return; }
    const payload = { kind: v.kind, department: v.department, title: v.title.trim(), body: v.body.trim(), tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean), confidence: v.confidence, visibility: v.visibility };
    if (v.valid_from && (f.mode === 'new' || f.dateTouched)) payload.valid_from = new Date(v.valid_from + 'T12:00:00').toISOString();
    f.busy = true; f.err = ''; paintForm();
    try {
      let id;
      if (f.mode === 'new') {
        const r = await brain('POST', '/brain/notes', null, payload); id = r.id;
        toast(r.duplicate ? 'C\'era già una nota uguale: ti apro quella.' : r.redacted_emails ? 'Nota salvata. Ho tolto gli indirizzi email delle persone.' : 'Nota salvata.');
      } else {
        const r = await brain('POST', '/brain/notes/' + f.id + '/supersede', null, payload); id = r.id;
        B.det[id] = { note: r.note, current_id: r.current_id, chain: r.chain, plan: r.plan }; delete B.det[f.id];
        toast('Nota corretta: la versione di prima resta nella storia.');
      }
      B.form = null;
      if (f.mode === 'fix') B.sel = null;   // la versione nuova prende il posto della vecchia: Indietro torna dove eri prima
      await loadAll(true);
      openNote(id);
    } catch (e) { if (B.form === f) { f.busy = false; f.err = why(e); paintForm(); } }
  }
  function paintForm() {   // ridisegna il modulo senza perdere quello che hai scritto (i valori stanno in B.form.v)
    const side = desk() ? root && root.querySelector('.cb-side') : sheetEl && sheetEl.firstChild;
    if (!side) return;
    const keep = side.scrollTop; sideKey = '';
    if (desk()) { rc(side, formPane()); sideKey = 'f' + (B.form.id || ''); } else fillSheet(true);
    side.scrollTop = keep;
  }

  // ---------------------------------------------------------------- azioni
  async function setReady(n, on) {
    try {
      const r = await brain('POST', '/brain/notes/' + n.id + '/tags', null, on ? { add: [READY] } : { remove: [READY] });
      if (B.det[n.id]) B.det[n.id].note = r.note;
      const gn = B.g && B.g.byId.get(n.id); if (gn) gn.tags = r.note.tags;
      toast(on ? readyText(r.plan_job) : 'Tolta dalla coda dei piani.');
      if (on && r.plan_job && r.plan_job.status === 'in_scrittura') setTimeout(() => { loadPlans().then(() => { if (B.sel === n.id) openNote(n.id); }); }, 90e3);
    } catch (e) { toast(why(e)); }
    paint();
  }
  // cosa succede al piano quando segni un'idea pronta: dal 17 dic 2026 l'Architect lo scrive subito, anche con gli agenti fermi
  function readyText(j) {
    const s = j && j.status;
    if (s === 'in_scrittura') return 'Idea pronta: l\'Architect sta scrivendo il piano. Lo trovi in Piani tra qualche minuto.';
    if (s === 'in_coda') return 'Idea pronta: l\'Architect finisce un altro piano e poi scrive questo, entro 15-20 minuti.';
    if (s === 'gia_fatto') return 'Questa idea ha già un piano: lo trovi in Piani.';
    if (s === 'spento') return 'Idea pronta, ma l\'Agent Architect è spento: accendilo da Agenti, Reparti.';
    if (s === 'tetto') return 'Idea pronta, ma il tetto di spesa del mese è raggiunto: il piano non parte.';
    if (s === 'troppi_tentativi') return 'Il piano di questa idea non è riuscito 3 volte: prova con Scrivi il piano ora.';
    return 'Idea pronta: l\'Architect ne farà un piano al prossimo giro.';
  }
  async function runArchitect(n, btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Lo chiedo all\'Architect…'; }
    try {
      await call('run', { agent: 'architetto', note: n.id });
      toast('L\'Architect sta scrivendo il piano: lo trovi in Piani tra qualche minuto.');
      setTimeout(() => { loadPlans().then(() => { if (B.sel === n.id) openNote(n.id); }); }, 90e3);
    } catch (e) { toast(why(e)); }
    if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = 'Scrivi il piano ora'; }
  }
  async function planStatus(p, status) {
    try {
      const r = await call('brain_plan_status', { id: p.id, status });
      if (B.pdet[p.id]) B.pdet[p.id].plan = Object.assign({}, B.pdet[p.id].plan, r.plan);
      toast(status === 'approvato' ? 'Piano approvato: scaricalo e mettilo nella cartella del progetto per Claude Code.' : status === 'archiviato' ? 'Piano archiviato.' : 'Piano rimesso da approvare.');
      await loadPlans();
    } catch (e) { toast(why(e)); }
    paint();
  }
  async function planBuilt(p, btn) {
    if (btn) btn.disabled = true;
    try {
      const r = await call('brain_plan_built', { id: p.id, esito: (B.built && B.built.text) || '' });
      B.built = null;
      toast('Segnato come costruito: l\'esito è nel second brain.');
      delete B.pdet[p.id];
      await loadAll(true);
      if (r.note_id) openNote(r.note_id); else openPlan(p.id);
      return;
    } catch (e) { toast(why(e)); }
    if (btn && btn.isConnected) btn.disabled = false;
  }
  function download(p) {
    const url = URL.createObjectURL(new Blob([p.file || p.md || ''], { type: 'text/markdown;charset=utf-8' }));
    const a = el('a', { href: url, download: p.name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function copy(p) {
    try { await navigator.clipboard.writeText(p.file || p.md || ''); toast('Copiato: incollalo in Claude Code.'); } catch (e) { toast('Non riesco a copiare: usa Scarica il file.'); }
  }

  // ---------------------------------------------------------------- telefono: il dettaglio sale dal basso
  function openSheet() {
    if (sheetEl) { fillSheet(); return; }
    const panel = el('div', { class: 'cb-sh', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
    sheetEl = el('div', { class: 'cb-sheet', onclick: (e) => { if (e.target === e.currentTarget) closeAll(); } }, panel);
    fillSheet(); document.body.append(sheetEl); document.body.classList.add('no-ptr');
    void sheetEl.offsetWidth; sheetEl.classList.add('on');
    panel.focus({ preventScroll: true }); dragSheet(panel);
  }
  function fillSheet(force) {   // il modulo aperto non si ridisegna (perderesti il campo in cui scrivi), tranne quando lo chiede paintForm
    if (!sheetEl) return;
    const p = sheetEl.firstChild, key = B.form ? 'f' + (B.form.id || '') : B.plan != null ? 'p' + B.plan : 'n' + B.sel, top = p._key === key ? p.scrollTop : 0;
    if (!force && B.form && p._key === key && p.querySelector('.cb-form')) return;
    rc(p, el('div', { class: 'cb-grab', 'aria-hidden': 'true' }), B.form ? formPane() : B.plan != null ? planPane() : notePane());
    p._key = key; p.scrollTop = top;
  }
  function closeSheet() {
    if (!sheetEl) return;
    const s = sheetEl; sheetEl = null;
    s.firstChild.style.transform = ''; s.classList.remove('on'); s.style.pointerEvents = 'none';
    setTimeout(() => s.remove(), 300);
    document.body.classList.remove('no-ptr');
  }
  function dragSheet(p) {
    let y0 = null, dy = 0;
    p.addEventListener('touchstart', (e) => { y0 = p.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('input,textarea,select') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    p.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy <= 0) { p.style.transform = ''; return; } p.style.transition = 'none'; p.style.transform = 'translateY(' + Math.round(dy) + 'px)'; }, { passive: true });
    p.addEventListener('touchend', () => { if (y0 == null) return; p.style.transition = ''; if (dy > 110) closeAll(); else p.style.transform = ''; y0 = null; });
  }

  // ---------------------------------------------------------------- aggiornamento ogni tanto e uscita
  function schedule() {
    clearTimeout(pollT);
    pollT = setTimeout(async () => {
      if (S.view !== 'brain') return;
      if (document.hidden || B.form || B.off) { schedule(); return; }
      const sig = B.gsig; await loadAll(true);
      if (S.view === 'brain') { if (B.gsig !== sig) paint(); else { paintHead(); apply3d(); } schedule(); }
    }, 90e3);
  }
  document.addEventListener('keydown', (e) => {
    if (S.view !== 'brain' || e.key !== 'Escape' || !detailOpen()) return;
    if (e.target && e.target.closest && e.target.closest('input,textarea,select') && !B.form) return;
    e.preventDefault(); goBack();
  });
  MOBILE.addEventListener('change', () => { if (S.view === 'brain') { const m = document.getElementById('main'); closeSheet(); stopScene(); root = null; build(m); paint(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view === 'brain' && B.g) schedule(); });

  EXT.push({
    match: (v) => v === 'brain', allowed: () => !!ME && ME.role === 'owner',
    load: async (v, force) => { await loadAll(force); },
    render: (main) => { if (!root || !main.contains(root)) build(main); paint(); schedule(); },
    onGo: (v) => {
      if (v === 'brain') return;
      clearTimeout(pollT); clearTimeout(qT); closeSheet(); stopScene();
      B.sel = null; B.plan = null; B.form = null; B.back = []; B.built = null;
      root = null;
    },
  });
})();
