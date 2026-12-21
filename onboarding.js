// Sezione "Onboarding" (view `onboarding`, perm `reports`; cambiare e mettere online con `reports_decide`; 21 dic 2026, Emanuele:
// «rendiamo tutto dinamico anche nel pannello admin»: funnel delle domande, cosa rispondono, dove si fermano, test A/B).
// Le domande che vede chi entra in NoonFrame Studio stanno nel database (migrazione 20261221120000_studio_onboarding di VODcut,
// ramo feature/onboarding; contratto tools/onboarding/CONTRATTO.md): una bozza, una versione online e lo storico delle versioni.
// Quattro schede (salvate su questo dispositivo, localStorage `nf.admin.ob.tab`):
//  - Dati: rotta `onboarding_stats` (in CACHE_READ): giri, finiti, tempo, saltano tutto, generano entro 7 giorni, pagano entro 30
//    (o restano dopo 30 nelle fasi dopo un pagamento), domanda per domanda, risposte, creator, «Altro». Toccare una risposta filtra
//    tutto il resto (al massimo 8 filtri). I gruppi sotto le 5 persone arrivano coperti dal server (null = «meno di 5»).
//    CSV dalla rotta `onboarding_rows` (in CACHE_PASS), senza id né email, celle che non partono come formule.
//  - Domande: elenco, editor e anteprima. L'anteprima è l'onboarding vero di Studio (onboarding/anteprima.html, copia identica
//    di docs/studio/js/onboarding.js e css/onboarding.css di vodcut-aggiornamenti) che riceve la bozza con postMessage.
//  - Test A/B: da 1 a 4 varianti complete (A, B, C, D) per fase, con una quota in percentuale; la stessa persona resta nella sua
//    variante. Si decide su chi finisce, genera e paga, mai sulla risposta data.
//  - Impostazioni: quando parte, chi la vede, accesa, saltabile, chi c'era già prima, cosa succede quando cambi le domande,
//    lingue, versioni (riporta nella bozza), nuova fase, togli la fase.
// La bozza si salva da sola (rotta `onboarding_save` op draft, con `base` per non sovrascrivere un'altra scheda: errore
// draft_changed); «Metti online» = rotta `onboarding_publish`. Tutte e due nel registro del pannello.
// Testi delle persone e del database: sempre con el() (nodi di testo).
(function () {
  'use strict';
  SUB.Onboarding = 'Le domande di chi entra in Studio: cosa rispondono, dove si fermano e i test A/B. Cambi qui, guardi l’anteprima e metti online.';

  const VIEW = 'onboarding';
  const MIG = '20261221120000_studio_onboarding.sql';
  const MIN = 5;
  const MEDIA_BASE = 'https://noonframe.com/studio/media/';
  const PV_SRC = '/onboarding/anteprima.html?v=1';
  const QUANDO = [['primo_accesso', 'Al primo accesso'], ['primo_pagamento', 'Dopo il primo pagamento'], ['primo_abbonamento', 'Dopo il primo abbonamento'],
    ['prima_generazione', 'Dopo la prima generazione'], ['disdetta', 'Quando disdice l’abbonamento']];
  const PUBBLICO = [['tutti', 'Tutti'], ['gratis', 'Solo chi non ha un piano'], ['abbonati', 'Solo gli abbonati'], ['paganti', 'Chi ha pagato almeno una volta']];
  const LANGS = [['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const PV_LANGS = [['it', 'Italiano'], ['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const MEDIA = [['hw-samurai', 'Samurai sotto la pioggia'], ['hw-drago', 'Drago sopra la città'], ['hw-eroe', 'Eroe che atterra'], ['hw-auto', 'Auto nel deserto'],
    ['creator', 'Creator alla scrivania'], ['contest', 'Trofeo sul palco'], ['n-discord', 'Concerto']];
  const TABS = [['dati', 'Dati'], ['domande', 'Domande'], ['test', 'Test A/B'], ['imp', 'Impostazioni']];
  const DEVS = [['', 'Tutti'], ['pc', 'Computer'], ['tablet', 'Tablet'], ['tel', 'Telefono']];
  const IDS = ['A', 'B', 'C', 'D'];
  const PLUS = 'M12 5v14M5 12h14';

  const pref = (k, d) => { try { const v = localStorage.getItem('nf.admin.ob.' + k); return v == null ? d : v; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem('nf.admin.ob.' + k, v); } catch (e) { /* */ } };
  const O = S.ob = {
    d: null, off: false, err: '', draft: null, base: '', problems: [], dirty: false, saving: false, savingP: null, again: false, saveErr: '', conflict: false, saveT: 0,
    fase: pref('fase', ''), tab: TABS.some(([k]) => k === pref('tab', '')) ? pref('tab', '') : 'dati', vid: {}, sel: {},
    st: null, stKey: '', stErr: '', stBusy: false, stSeq: 0, vst: null, vstKey: '', vstErr: '',
    days: 30, dev: '', fvar: '', filters: [], link: false,
    pvdev: pref('pvdev', 'pc') === 'tel' ? 'tel' : 'pc', pvlang: 'it', trlang: 'en',
  };
  const NEW = new WeakSet();   // scelte aggiunte adesso: il loro codice segue il testo finché la pagina resta aperta

  // ------------------------------------------------------------------ utilità
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // JSON con le chiavi in ordine: il database riordina le chiavi, il confronto bozza/online non deve vederlo come una modifica
  const stab = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const pc = (a, b, d = 0) => (a == null || !b ? '–' : (a / b * 100).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%');
  const secs = (ms) => (ms == null ? '–' : (ms / 1000).toLocaleString('it-IT', { maximumFractionDigits: ms < 10000 ? 1 : 0 }) + ' s');
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const isConflict = (e) => /draft_changed/.test(String((e && e.message) || ''));
  const canEdit = () => CAN('reports_decide');
  const label = (arr, k) => (arr.find((x) => x[0] === k) || [k, k])[1];
  const vals = (a) => (a == null ? [] : Array.isArray(a.v) ? a.v : [a.v]);
  const passWith = (c, ans) => !c || vals(ans[c.q]).some((v) => (c.in || []).includes(v));
  const slug = (t, max = 32) => (String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, max) || 'scelta');
  const noQ = (t) => String(t || '').replace(/\?\s*$/, '');
  const ico = (d, size) => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: String(size || 14), height: String(size || 14), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
  const note = (...k) => el('p', { class: 'ob-note' }, ...k);
  const few = () => el('span', { class: 'ob-few' }, 'meno di 5');
  const offBox = () => el('section', { class: 'card ob-card' }, el('h2', null, 'Manca un passo sul database'),
    note('Le domande dell’onboarding stanno in tabelle nuove. Emanuele lancia dall’editor SQL di Supabase la migrazione ', el('code', null, MIG), ' (repo VODcut, ramo feature/onboarding): poi questa pagina si accende da sola.'));
  function seg(list, cur, set, aria, cls) {
    return el('div', { class: 'seg' + (cls ? ' ' + cls : ''), role: 'group', 'aria-label': aria },
      ...list.map(([k, l, extra]) => el('button', { type: 'button', 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l, extra != null && extra !== '' ? el('i', null, extra) : null)));
  }
  function tgl(on, text, small, onclick, cls) {
    return el('button', { class: 'tgl ob-tgl' + (cls ? ' ' + cls : ''), type: 'button', role: 'switch', 'aria-checked': String(!!on), onclick },
      el('span', null, text, small ? el('small', null, small) : null), el('i'));
  }
  function field(lbl, input, small) { return el('label', { class: 'ob-fld' }, el('span', null, lbl, small ? el('small', null, ' ' + small) : null), input); }
  function inp(value, maxlength, oninput, extra) { return el('input', Object.assign({ class: 'search ob-in', type: 'text', value: value == null ? '' : String(value), maxlength: String(maxlength), oninput }, extra || {})); }
  // finestra del pannello: titolo in alto, pulsanti in basso (le due righe restano ferme mentre scorre)
  function win(lbl, cls) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) close(); };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal ob-win ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': lbl });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title) => el('div', { class: 'row ob-win-h' }, el('h2', { class: 'grow' }, title), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top };
  }
  function download(name, text) {
    try {
      const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' })), download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return true;
    } catch (e) { return false; }
  }

  // ------------------------------------------------------------------ bozza, fasi, varianti
  const fasi = () => (O.draft && O.draft.fasi) || {};
  const keys = (c) => { const fs = c || fasi(); return Object.keys(fs).sort((a, b) => ((fs[a].ordine ?? 99) - (fs[b].ordine ?? 99)) || a.localeCompare(b)); };
  const F = () => fasi()[O.fase] || null;
  const FO = (k) => { const o = O.d && O.d.online; return (o && o.fasi && o.fasi[k || O.fase]) || null; };
  const V = () => { const f = F(); if (!f || !Array.isArray(f.varianti)) return null; return f.varianti.find((v) => v.id === O.vid[O.fase]) || f.varianti[0] || null; };
  const VO = () => { const fo = FO(), v = V(); return fo && v && Array.isArray(fo.varianti) ? fo.varianti.find((x) => x.id === v.id) || null : null; };
  const selKey = () => O.fase + '|' + ((V() || {}).id || 'A');
  const dq = (id) => { const v = V(); return v ? v.domande.find((d) => d.id === id) || null : null; };
  const active = (v) => (v ? v.domande.filter((d) => d.attiva !== false) : []);
  const curSel = () => { const v = V(); if (!v) return null; const s = O.sel[selKey()]; if (s === '__fine' || (s && dq(s))) return s; const first = (active(v)[0] || v.domande[0] || {}).id || '__fine'; O.sel[selKey()] = first; return first; };
  // il risultato che conta: chi paga (prima del pagamento) o chi resta (fasi dopo un pagamento)
  const outOf = (f) => (f && ['primo_pagamento', 'primo_abbonamento'].includes(f.quando) ? { k: 'stay', t: 'Restano dopo 30 giorni', s: 'restano', h: 'Restano' } : { k: 'pay', t: 'Pagano entro 30 giorni', s: 'pagano', h: 'Pagano' });
  function fixFase() {
    if (!F()) { O.fase = keys()[0] || ''; }
    const f = F();
    if (f && Array.isArray(f.varianti) && !f.varianti.some((v) => v.id === O.vid[O.fase])) O.vid[O.fase] = (f.varianti[0] || {}).id;
  }

  // percorso più corto e più lungo (con le regole «Chi la vede»)
  function pathRange(v) {
    const list = active(v); let max = 0, min = Infinity, steps = 0;
    (function walk(i, ans, len) {
      if (++steps > 4000) return;
      let j = i; while (j < list.length && !passWith(list[j].mostra, ans)) j++;
      if (j >= list.length) { max = Math.max(max, len); min = Math.min(min, len); return; }
      const d = list[j];
      const conds = list.slice(j + 1).flatMap((x) => [x.mostra, x.titoloSe && x.titoloSe.se, ...(x.scelte || []).map((o) => o.mostra)]).filter((c) => c && c.q === d.id);
      const groups = new Map();
      (d.scelte || []).forEach((o) => { const sig = conds.map((c) => ((c.in || []).includes(o.v) ? 1 : 0)).join(''); if (!groups.has(sig)) groups.set(sig, o.v); });
      groups.forEach((val) => walk(j + 1, Object.assign({}, ans, { [d.id]: { v: [val] } }), len + 1));
      if (!groups.size) walk(j + 1, Object.assign({}, ans, { [d.id]: null }), len + 1);
    })(0, {}, 0);
    return [min === Infinity ? 0 : min, max];
  }
  function condText(c, v) {
    if (!c) return '';
    const q = (v || V()).domande.find((x) => x.id === c.q); if (!q) return 'regola rotta';
    const names = (c.in || []).map((x) => ((q.scelte || []).find((o) => o.v === x) || { t: x }).t);
    return noQ(q.titolo) + ' = ' + (names.join(', ') || 'niente');
  }
  // una domanda per codice: nella versione online, poi nella bozza (per i dati di domande tolte dopo)
  function findQ(id) {
    for (const src of [FO(), F()]) for (const v of ((src && src.varianti) || [])) { const d = v.domande.find((x) => x.id === id); if (d) return d; }
    return null;
  }

  // testi traducibili di una domanda o della fine: [nodo, campo, etichetta, testo italiano]
  function trFields(d) {
    const out = [[d, 'titolo', 'Domanda', d.titolo]];
    if (d.sotto) out.push([d, 'sotto', 'Riga sotto', d.sotto]);
    if (typeof d.saluto === 'string' && d.saluto) out.push([d, 'saluto', 'Saluto', d.saluto]);
    if (d.titoloSe && d.titoloSe.t) out.push([d, 'titoloSe', 'Titolo diverso', d.titoloSe.t]);
    (d.scelte || []).forEach((s) => {
      out.push([s, 't', 'Scelta', s.t]);
      if (s.altro) out.push([s, 'altro', 'Campo di «' + s.t + '»', s.altro]);
      if (s.vis && s.vis.cap) out.push([s.vis, 'cap', 'Modello di «' + s.t + '»', s.vis.cap]);
      if (s.vis && s.vis.p) out.push([s.vis, 'p', 'Prompt di «' + s.t + '»', s.vis.p]);
    });
    if (d.vis && d.vis.cap) out.push([d.vis, 'cap', 'Modello a destra', d.vis.cap]);
    if (d.vis && d.vis.p) out.push([d.vis, 'p', 'Prompt a destra', d.vis.p]);
    return out;
  }
  function trFine(fi) {
    const out = [[fi, 'titolo', 'Titolo della fine', fi.titolo]];
    if (fi.base) out.push([fi, 'base', 'Frase per tutti', fi.base]);
    (fi.righe || []).forEach((r, i) => { if (r.t) out.push([r, 't', 'Frase ' + (i + 1), r.t]); });
    return out;
  }
  const itOf = (node, f) => String((f === 'titoloSe' ? (node.titoloSe || {}).t : node[f]) || '');
  const trState = (node, f, it, l) => { const x = node.tr && node.tr[l] && node.tr[l][f]; return !x ? 'manca' : x[1] !== it ? 'vecchia' : 'ok'; };
  function trSet(node, f, it, l, value) {
    const t = String(value || '').trim();
    if (t) { node.tr = node.tr || {}; node.tr[l] = node.tr[l] || {}; node.tr[l][f] = [t, it]; }
    else if (node.tr && node.tr[l]) { delete node.tr[l][f]; if (!Object.keys(node.tr[l]).length) delete node.tr[l]; if (!Object.keys(node.tr).length) delete node.tr; }
  }
  function trCount(f) {
    const c = {}; LANGS.forEach(([l]) => { c[l] = { ok: 0, vecchia: 0, manca: 0 }; });
    ((f && f.varianti) || []).forEach((v) => {
      const all = v.domande.flatMap(trFields).concat(v.fine ? trFine(v.fine) : []);
      all.forEach(([node, fl, , it]) => LANGS.forEach(([l]) => { c[l][trState(node, fl, it, l)]++; }));
    });
    return c;
  }

  // ------------------------------------------------------------------ confronto bozza / online (per «Metti online» e per la registrazione)
  function changes() {
    const out = [];
    const A = (O.d && O.d.online && O.d.online.fasi) || {}, B = fasi();
    for (const k of keys(B)) {
      const b = B[k], a = A[k], n = b.nome || k;
      if (!a) { out.push('Nuova fase «' + n + '»'); continue; }
      const strip = (f) => { const c = clone(f); delete c.varianti; delete c.dal; return stab(c); };
      if (strip(a) !== strip(b)) out.push(n + ': impostazioni');
      const av = a.varianti || [], bv = b.varianti || [], many = av.length > 1 || bv.length > 1;
      bv.forEach((vb) => {
        const va = av.find((x) => x.id === vb.id), pre = many ? n + ' · ' + vb.id : n;
        if (!va) { out.push(n + ': nuova variante ' + vb.id); return; }
        if (va.quota !== vb.quota || (va.nota || '') !== (vb.nota || '')) out.push(pre + ': quota o nota');
        if (stab(va.fine) !== stab(vb.fine)) out.push(pre + ': la fine');
        vb.domande.forEach((d, i) => {
          const o = va.domande.find((x) => x.id === d.id);
          if (!o) out.push(pre + ': nuova domanda «' + d.titolo + '»');
          else if (stab(o) !== stab(d)) out.push(pre + ': «' + d.titolo + '»');
          else if (va.domande.indexOf(o) !== i) out.push(pre + ': ordine di «' + d.titolo + '»');
        });
        va.domande.forEach((o) => { if (!vb.domande.find((x) => x.id === o.id)) out.push(pre + ': tolta «' + o.titolo + '»'); });
      });
      av.forEach((va) => { if (!bv.find((x) => x.id === va.id)) out.push(n + ': tolta la variante ' + va.id); });
    }
    for (const k of Object.keys(A)) if (!B[k]) out.push('Tolta la fase «' + (A[k].nome || k) + '»');
    return out;
  }
  const qChanged = (d) => { const vo = VO(); const o = vo && vo.domande.find((x) => x.id === d.id); return !o || stab(o) !== stab(d); };

  // ------------------------------------------------------------------ dati dal server
  async function fetchCfg() {
    try {
      const d = await sql('onboarding', {});
      O.off = false; O.err = '';
      if (!d || !d.draft) { O.off = true; O.d = null; return; }
      O.d = d;
      if (!O.dirty && !O.saving) { O.draft = clone(d.draft); O.base = d.base; O.problems = d.problems || []; }
      fixFase();
    } catch (e) { if (isOff(e)) { O.off = true; O.d = null; } else O.err = explain(e); }
  }
  const statArgs = () => {
    const a = { flow: O.fase, days: O.days };
    if (O.dev) a.device = O.dev;
    if (O.fvar) a.variant = O.fvar;
    if (O.filters.length) a.filters = O.filters.map((f) => ({ q: f.q, v: f.v }));
    if (O.link) a.link = true;
    return a;
  };
  async function fetchStats() {
    if (!O.fase || !FO()) { O.st = null; O.stKey = ''; return; }
    const a = statArgs(), k = JSON.stringify(a), my = ++O.stSeq;
    try { const r = await sql('onboarding_stats', a); if (my === O.stSeq) { O.st = r; O.stKey = k; O.stErr = ''; } }
    catch (e) { if (my !== O.stSeq) return; if (isOff(e)) O.off = true; else O.stErr = explain(e); }
  }
  async function fetchVst() {
    if (!O.fase || !FO()) { O.vst = null; return; }
    const a = { flow: O.fase, days: O.days }, k = JSON.stringify(a);
    try { O.vst = await sql('onboarding_stats', a); O.vstKey = k; O.vstErr = ''; } catch (e) { if (!isOff(e)) O.vstErr = explain(e); }
  }
  // filtri cambiati: si tengono i numeri di prima (più chiari) finché arrivano quelli nuovi
  async function refreshStats() {
    O.stBusy = true; paintBody(true);
    await fetchStats();
    O.stBusy = false;
    if (S.view === VIEW && O.tab === 'dati') paintBody(true);
  }
  async function refreshVst() {
    O.vst = null; paintBody(true);
    await fetchVst();
    if (S.view === VIEW && O.tab === 'test') paintBody(true);
  }

  // ------------------------------------------------------------------ salvataggio della bozza (da solo, poco dopo l'ultima modifica)
  function touch() {
    if (!canEdit()) return;
    O.dirty = true; O.saveErr = '';
    clearTimeout(O.saveT);
    O.saveT = setTimeout(() => { saveNow(); }, 1200);
  }
  async function saveNow() {
    clearTimeout(O.saveT);
    if (!canEdit() || !O.draft) return true;
    if (O.saving) { O.again = true; await O.savingP; return saveNow(); }
    if (!O.dirty) return !O.conflict && !O.saveErr;
    O.saving = true; O.dirty = false; O.again = false; paintState();
    const sent = JSON.stringify(O.draft);
    let ok = false;
    O.savingP = (async () => {
      try {
        const r = await sql('onboarding_save', { op: 'draft', base: O.base, config: JSON.parse(sent) });
        O.base = r.base; O.problems = r.problems || []; O.saveErr = ''; O.conflict = false; ok = true;
        if (O.d) { O.d.draft = JSON.parse(sent); O.d.base = r.base; O.d.problems = O.problems; }
      } catch (e) {
        O.dirty = true;
        if (isConflict(e)) O.conflict = true; else O.saveErr = explain(e);
      }
    })();
    await O.savingP;
    O.saving = false; O.savingP = null;
    paintState(); paintSlot();
    if (ok && O.dirty && O.again) return saveNow();
    return ok && !O.dirty;
  }
  addEventListener('beforeunload', (e) => { if (O.dirty || O.saving) { e.preventDefault(); e.returnValue = ''; } });
  // azioni che vogliono comunque l'ultima bozza del server (scarta, riporta una versione): con draft_changed si riprova una volta
  async function withBase(fn) {
    try { return await fn(); }
    catch (e) { if (!isConflict(e)) throw e; const d = await sql('onboarding', {}); O.base = d.base; return fn(); }
  }

  // ------------------------------------------------------------------ disegno
  let MAIN = null, STATE = null, SLOT = null, BODY = null, PAINTED = '';
  let QL = null, QE = null, PV = null, PVB = null, PVF = null, pvReady = false, pvT = 0, pvRO = null;
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== VIEW || !MAIN) return;
    // dati ricaricati con la scheda Domande aperta: niente anteprima rifatta (si ricaricherebbe) né campo in cui si scrive perso
    if (O.tab === 'domande' && PAINTED === O.tab + '|' + O.fase && BODY && MAIN.contains(BODY) && QL && QL.isConnected && O.draft) {
      paintState(); paintSlot(); paintList(); if (!(QE && QE.contains(document.activeElement))) paintEditor(); schedulePv();
      return;
    }
    STATE = el('div', { class: 'ob-state' });
    SLOT = el('div', { class: 'ob-slot' });
    BODY = el('div', { class: 'body ob' });
    // la pagina del pannello ha due righe (titolo, corpo): barra, avviso e corpo stanno in un contenitore solo
    rc(MAIN, head('Onboarding', STATE), el('div', { class: 'ob-main' }, O.d && O.draft && !O.off ? bar() : null, SLOT, BODY));
    paintState(); paintSlot(); paintBody();
  }
  function bar() {
    const ks = keys();
    const runs = (O.d && O.d.runs) || {};
    const ph = el('div', { class: 'seg ob-phases', role: 'group', 'aria-label': 'Fasi' },
      ...ks.map((k) => {
        const f = fasi()[k], r = runs[k];
        const extra = f.attiva === false ? 'spenta' : r && r.n ? num(r.n) : r && r.n === null ? '<5' : '';
        return el('button', { type: 'button', 'aria-pressed': String(k === O.fase), onclick: () => pickFase(k) }, f.nome || k, extra ? el('i', null, extra) : null);
      }));
    const tabs = el('div', { class: 'seg ob-tabs', role: 'tablist', 'aria-label': 'Parti della sezione Onboarding' },
      ...TABS.map(([k, l]) => el('button', { type: 'button', role: 'tab', id: 'ob-t-' + k, 'aria-selected': String(O.tab === k), 'aria-pressed': String(O.tab === k), 'aria-controls': 'ob-pane', onclick: () => pickTab(k) }, l)));
    tabs.addEventListener('keydown', (e) => {
      const i = TABS.findIndex(([k]) => k === O.tab), n = TABS.length;
      const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (j >= 0) { e.preventDefault(); pickTab(TABS[j][0]); const b = document.getElementById('ob-t-' + TABS[j][0]); if (b) b.focus(); }
    });
    return el('div', { class: 'ob-bar' }, ph,
      canEdit() ? el('button', { class: 'btn sm ghost', type: 'button', onclick: newPhase }, ico(PLUS), 'Nuova fase') : null,
      el('span', { class: 'ob-sp' }), tabs);
  }
  function paintState() {
    if (!STATE || !STATE.isConnected) return;
    if (!O.d || !O.draft || O.off) { rc(STATE); return; }
    const ch = changes(), parts = [];
    const sv = O.saving ? 'Salvo…' : O.conflict ? '' : O.saveErr ? null : O.dirty ? 'Da salvare' : '';
    if (O.saveErr) parts.push(el('button', { class: 'btn sm bad', type: 'button', title: O.saveErr, onclick: () => saveNow() }, 'Non salvata · riprova'));
    else if (sv) parts.push(el('span', { class: 'ob-sv', 'aria-live': 'polite' }, sv));
    if (O.problems.length) parts.push(el('button', { class: 'btn sm ob-probs', type: 'button', onclick: openProblems }, O.problems.length === 1 ? '1 cosa da sistemare' : O.problems.length + ' cose da sistemare'));
    if (ch.length) {
      parts.push(el('span', { class: 'chip ob-chip wait' }, 'Bozza · ' + ch.length + (ch.length === 1 ? ' modifica' : ' modifiche')));
      if (canEdit()) {
        if (O.d.online) parts.push(el('button', { class: 'btn sm ghost', type: 'button', onclick: discard }, 'Scarta'));
        parts.push(el('button', { class: 'btn sm primary', type: 'button', onclick: publish }, 'Metti online'));
      }
    } else parts.push(el('span', { class: 'chip ob-chip ' + (O.d.version ? 'ok' : '') }, O.d.version ? 'Online · versione ' + O.d.version : 'Mai online'));
    rc(STATE, ...parts);
  }
  function paintSlot() {
    if (!SLOT || !SLOT.isConnected) return;
    if (!O.conflict) { rc(SLOT); return; }
    rc(SLOT, el('div', { class: 'ob-conf', role: 'alert' },
      el('span', null, 'La bozza è cambiata da un’altra scheda o da un’altra persona: le tue ultime modifiche non sono salvate.'),
      el('button', { class: 'btn sm', type: 'button', onclick: reloadDraft }, 'Ricarica la bozza'),
      canEdit() ? el('button', { class: 'btn sm primary', type: 'button', onclick: keepMine }, 'Tieni la mia') : null));
  }
  async function reloadDraft() {
    clearTimeout(O.saveT); O.dirty = false; O.conflict = false; O.saveErr = '';
    await fetchCfg(); PAINTED = ''; paint();
  }
  async function keepMine() {
    try { const d = await sql('onboarding', {}); O.base = d.base; if (O.d) { O.d.online = d.online; O.d.version = d.version; O.d.versions = d.versions; } }
    catch (e) { toast(explain(e)); return; }
    O.conflict = false; O.dirty = true; paintSlot();
    if (await saveNow()) toast('Bozza salvata con le tue modifiche');
  }
  function paintBody(keepScroll) {
    if (!BODY || !BODY.isConnected) return;
    const y = BODY.scrollTop, wy = window.scrollY;
    if (O.err && !O.d) { rc(BODY, el('div', { class: 'err' }, O.err)); return; }
    if (O.off) { rc(BODY, el('div', { class: 'ov ob-ov' }, offBox())); return; }
    if (!O.d || !O.draft) { rc(BODY, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    if (!F()) { rc(BODY, el('div', { class: 'ov ob-ov' }, note('Nessuna fase nella bozza.'))); return; }
    PAINTED = O.tab + '|' + O.fase;
    if (O.tab !== 'domande') { QL = QE = PV = PVF = null; if (pvRO) { pvRO.disconnect(); pvRO = null; } }
    const pane = O.tab === 'dati' ? paneDati() : O.tab === 'domande' ? paneDomande() : O.tab === 'test' ? paneTest() : paneImp();
    pane.id = 'ob-pane'; pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', 'ob-t-' + O.tab);
    rc(BODY, pane);
    if (O.tab === 'domande') { paintList(); paintEditor(); }
    if (keepScroll) { BODY.scrollTop = y; if (window.scrollY !== wy) window.scrollTo(0, wy); }
  }
  function pickTab(k) {
    if (O.tab === k) return;
    O.tab = k; setPref('tab', k);
    PAINTED = ''; paint();
    if (k === 'dati' && (!O.st || O.stKey !== JSON.stringify(statArgs()))) refreshStats();
    if (k === 'test' && (!O.vst || O.vstKey !== JSON.stringify({ flow: O.fase, days: O.days }))) refreshVst();
  }
  function pickFase(k) {
    if (O.fase === k) return;
    O.fase = k; setPref('fase', k); O.filters = []; O.link = false; O.fvar = ''; O.st = null; O.vst = null;
    fixFase(); PAINTED = ''; paint();
    if (O.tab === 'dati') refreshStats();
    if (O.tab === 'test') refreshVst();
  }

  // ------------------------------------------------------------------ DATI
  function paneDati() {
    const out = el('div', { class: 'ov ob-ov' + (O.stBusy ? ' ob-busy' : ''), 'aria-busy': String(!!O.stBusy) });
    const fo = FO();
    if (!fo) { out.append(el('section', { class: 'card ob-card' }, note('Nessun dato: questa fase non è ancora online. Quando è pronta la metti online con «Metti online».'))); return out; }
    if (O.stErr && !O.st) { out.append(el('div', { class: 'err' }, O.stErr)); return out; }
    if (!O.st) { out.append(el('div', { class: 'loading' }, 'Caricamento…')); if (!O.stBusy) setTimeout(refreshStats, 0); return out; }
    const st = O.st, K = st.kpi || {}, n = K.n, OUT = outOf(fo);
    const qs = statQs();
    // strumenti: periodo, dispositivo, variante, filtri, CSV
    const vlist = (st.variants || []).map((v) => v.id).concat((fo.varianti || []).map((v) => v.id)).filter((x, i, a) => a.indexOf(x) === i).sort();
    const chips = O.filters.map((f, i) => {
      const q = findQ(f.q), o = q && (q.scelte || []).find((x) => x.v === f.v);
      return el('span', { class: 'chip ob-fchip' }, (q ? noQ(q.titolo) : f.q) + ': ' + (o ? o.t : f.v),
        el('button', { type: 'button', 'aria-label': 'Togli il filtro', onclick: () => { O.filters.splice(i, 1); refreshStats(); } }, '×'));
    });
    if (O.link) chips.push(el('span', { class: 'chip ob-fchip' }, 'Entrati dal link di un creator', el('button', { type: 'button', 'aria-label': 'Togli il filtro', onclick: () => { O.link = false; refreshStats(); } }, '×')));
    out.append(el('div', { class: 'ob-tools' },
      seg([[7, '7 g'], [30, '30 g'], [90, '90 g']], O.days, (d) => { O.days = d; O.vst = null; refreshStats(); }, 'Periodo'),
      seg(DEVS, O.dev, (d) => { O.dev = d; refreshStats(); }, 'Dispositivo'),
      vlist.length > 1 ? seg([['', 'Tutte']].concat(vlist.map((x) => [x, x])), O.fvar, (x) => { O.fvar = x; refreshStats(); }, 'Variante') : null,
      ...chips,
      chips.length ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { O.filters = []; O.link = false; refreshStats(); } }, 'Togli i filtri') : null,
      el('span', { class: 'ob-sp' }),
      el('button', { class: 'btn sm', type: 'button', onclick: (e) => csv(e.currentTarget) }, 'Scarica CSV')));
    if (!chips.length) out.append(note('Tocca una risposta per filtrare tutto il resto: per esempio solo chi arriva da un creator, o solo chi paga troppi abbonamenti.'));
    if (n === 0) { out.append(el('section', { class: 'card ob-card' }, note(chips.length || O.dev || O.fvar ? 'Nessuno con questi filtri nel periodo.' : 'Ancora nessuno ha visto questa fase nel periodo.'))); return out; }
    const share = (x) => (n == null ? '–' : x == null ? 'meno di 5' : pc(x, n));
    const kpi = (b, s, sm) => el('div', { class: 'kpi' }, el('b', null, b), el('span', null, s), sm ? el('small', null, sm) : null);
    out.append(el('div', { class: 'kpis ob-kpis' },
      kpi(n == null ? 'meno di 5' : num(n), 'Iniziano', 'ultimi ' + O.days + ' giorni'),
      kpi(share(K.done), 'Finiscono', K.done != null && n ? num(K.done) + ' persone' : ''),
      kpi(K.med_ms != null ? secs(K.med_ms) : '–', 'Tempo per finire', 'il valore tipico'),
      kpi(share(K.all_skip), 'Saltano tutto'),
      kpi(share(K.gen), 'Generano entro 7 giorni'),
      kpi(share(K[OUT.k]), OUT.t)));
    const cq = qs.find((d) => d.link);
    out.append(el('div', { class: 'ob-g2' },
      el('section', { class: 'card ob-card' }, el('h2', null, 'Domanda per domanda', el('span', { class: 'leg' }, 'vista · rispondono · chiudono qui · tempo')), funnel(qs, n)),
      cq ? creatorCard(cq, OUT) : otherCard(qs)));
    out.append(el('div', { class: 'ob-gq' }, ...qs.filter((d) => st.funnel && st.funnel[d.id]).map((d) => answerCard(d, OUT))));
    if (cq) out.append(otherCard(qs));
    if (st.versions && st.versions.length > 1) out.append(note('Nei numeri ci sono giri di più versioni (' + st.versions.slice().sort((a, b) => a - b).join(', ') + '): chi è a metà finisce con le domande con cui ha iniziato.'));
    return out;
  }
  // domande da mostrare: quelle online (della variante scelta), poi quelle che hanno dati ma non ci sono più
  function statQs() {
    const fo = FO(), seen = new Map();
    ((fo && fo.varianti) || []).filter((v) => !O.fvar || v.id === O.fvar).forEach((v) => v.domande.forEach((d) => { if (!seen.has(d.id)) seen.set(d.id, d); }));
    const fun = (O.st && O.st.funnel) || {};
    Object.keys(fun).sort((a, b) => (fun[a].pos || 99) - (fun[b].pos || 99)).forEach((q) => { if (!seen.has(q)) seen.set(q, Object.assign({ old: true }, findQ(q) || { id: q, titolo: q, scelte: [] })); });
    return [...seen.values()];
  }
  function funnel(qs, n) {
    const fun = O.st.funnel || {};
    const rows = qs.filter((d) => fun[d.id]);
    if (!rows.length) return note('Nessuna domanda vista nel periodo.');
    const top = n || Math.max(1, ...rows.map((d) => fun[d.id].seen || 0));
    return el('div', { class: 'ob-fun' }, ...rows.map((d, i) => {
      const x = fun[d.id], s = x.seen;
      const outR = s && x.out != null ? x.out / s : 0;
      return el('div', { class: 'ob-fr' },
        el('span', { class: 'ob-k' }, String(i + 1)),
        el('div', { class: 'ob-t' }, el('span', { title: d.titolo }, d.titolo, d.old ? el('small', { class: 'ob-few' }, ' · non più online') : null),
          el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + (s == null ? 0 : Math.min(100, s / top * 100)).toFixed(1) + '%' }))),
        el('span', { class: 'ob-v' }, s == null ? few() : num(s), el('small', null, d.mostra ? 'solo alcuni' : s == null || !n ? '' : pc(s, n))),
        el('span', { class: 'ob-v' }, s == null ? '–' : pc(x.answered, s), el('small', { class: outR > 0.025 ? 'ob-bad' : '' }, s == null ? '' : x.out == null ? 'chiude <5' : 'chiude ' + pc(x.out, s, 1))),
        el('span', { class: 'ob-v' }, secs(x.ms)));
    }));
  }
  function toggleFilter(q, v) {
    const i = O.filters.findIndex((f) => f.q === q && f.v === v);
    if (i >= 0) O.filters.splice(i, 1);
    else { if (O.filters.length >= 8) { toast('Al massimo 8 filtri insieme'); return; } O.filters.push({ q, v }); }
    refreshStats();
  }
  function answerCard(d, OUT) {
    const st = O.st, x = st.funnel[d.id] || {}, A = (st.answers && st.answers[d.id]) || {};
    const answered = x.answered, seen = x.seen;
    const codes = (d.scelte || []).filter((o) => o.attiva !== false).map((o) => [o.v, o.t]);
    Object.keys(A).forEach((v) => { if (!codes.some((c) => c[0] === v)) codes.push([v, v]); });
    const rows = codes.map(([v, t]) => {
      const a = A[v] || { n: 0 }, c = a.n, on = O.filters.some((f) => f.q === d.id && f.v === v);
      const w = c == null || !answered ? 0 : Math.min(100, c / answered * 100);
      return el('button', { class: 'ob-dr', type: 'button', 'aria-pressed': String(on), onclick: () => toggleFilter(d.id, v) },
        el('span', { class: 'ob-lb' }, el('span', null, t), el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + w.toFixed(1) + '%' }))),
        el('span', { class: 'ob-n' }, c == null ? el('span', { class: 'ob-few' }, '< 5') : pc(c, answered), el('small', null, c == null ? '' : num(c))),
        el('span', { class: 'ob-pay' }, c == null || !c ? '–' : a[OUT.k] == null ? '<5' : pc(a[OUT.k], c, 1), el('small', null, OUT.s)));
    });
    const sk = x.skipped;
    rows.push(el('div', { class: 'ob-dr ob-sk' },
      el('span', { class: 'ob-lb' }, el('span', null, 'Saltata'), el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + (sk && seen ? Math.min(100, sk / seen * 100) : 0).toFixed(1) + '%' }))),
      el('span', { class: 'ob-n' }, seen == null ? '–' : sk == null ? el('span', { class: 'ob-few' }, '< 5') : pc(sk, seen), el('small', null, sk ? num(sk) : '')),
      el('span', { class: 'ob-pay' })));
    const meta = [el('span', { class: 'chip ob-chip' }, 'Vista da ' + (seen == null ? 'meno di 5' : num(seen)))];
    if (d.tipo === 'piu') meta.push(el('span', { class: 'chip ob-chip' }, 'Più scelte: la somma supera 100%'));
    if (d.mostra) meta.push(el('span', { class: 'chip ob-chip' }, 'Solo se ' + condText(d.mostra, (FO().varianti || [])[0] || V())));
    if (x.backs) meta.push(el('span', { class: 'chip ob-chip' }, 'Tornano indietro: ' + num(x.backs)));
    return el('section', { class: 'card ob-card' }, el('h2', null, d.titolo), el('div', { class: 'ob-qmeta' }, ...meta),
      el('div', { class: 'ob-dh' }, el('span', null, 'Risposta'), el('span', null, '%'), el('span', null, OUT.h)),
      el('div', { class: 'ob-dist' }, ...rows));
  }
  function creatorCard(q, OUT) {
    const A = (O.st.answers && O.st.answers[q.id]) || {};
    const cell = (x, c) => (c == null || !c ? '–' : x == null ? '<5' : pc(x, c));
    const rows = (q.scelte || []).filter((o) => o.attiva !== false && !o.fissa && o.v !== 'no').map((o) => {
      const a = A[o.v] || { n: 0 }, c = a.n, on = O.filters.some((f) => f.q === q.id && f.v === o.v);
      return { c: c == null ? 2 : c, tr: el('tr', { class: 'ob-cl', 'aria-pressed': String(on), tabindex: '0', onclick: () => toggleFilter(q.id, o.v), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFilter(q.id, o.v); } } },
        el('td', null, o.t), el('td', { class: 'num' }, c == null ? few() : num(c)), el('td', { class: 'num' }, cell(a.done, c)), el('td', { class: 'num' }, cell(a.gen, c)),
        el('td', { class: 'num' }, cell(a[OUT.k], c)), el('td', { class: 'num' }, cell(a.link, c))) };
    }).sort((a, b) => b.c - a.c).map((x) => x.tr);
    const linked = (O.st.kpi || {}).link;
    return el('section', { class: 'card ob-card' }, el('h2', null, 'Da quale creator', el('span', { class: 'leg' }, 'tocca una riga per filtrare')),
      el('div', { class: 'ob-tw' }, el('table', { class: 'tbl ob-tbl' },
        el('thead', null, el('tr', null, el('th', null, 'Creator'), el('th', { class: 'num' }, 'Persone'), el('th', { class: 'num' }, 'Finiscono'), el('th', { class: 'num' }, 'Generano'), el('th', { class: 'num' }, OUT.h), el('th', { class: 'num' }, 'Da link'))),
        el('tbody', null, ...rows))),
      el('p', { class: 'ob-note ob-mt' }, '«Da link»: la scelta arrivava già fatta dal link del creator (…?ref=codice) e non l’hanno cambiata. Entrati da un link: ',
        el('b', null, linked == null ? 'meno di 5' : num(linked)), '. ',
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-pressed': String(O.link), onclick: () => { O.link = !O.link; refreshStats(); } }, O.link ? 'Tutti' : 'Solo loro')));
  }
  function otherCard(qs) {
    const rows = (O.st.other || []).slice(0, 12);
    const inDraft = (e) => { const f = F(); return ((f && f.varianti) || []).some((v) => { const q = v.domande.find((x) => x.id === e.q); return q && (q.scelte || []).some((o) => o.t.toLowerCase() === String(e.t).toLowerCase()); }); };
    return el('section', { class: 'card ob-card' }, el('h2', null, 'Risposte «Altro»', el('span', { class: 'leg' }, 'quelle che tornano spesso possono diventare una scelta')),
      rows.length ? el('div', { class: 'ob-oth' }, ...rows.map((e) => {
        const q = qs.find((x) => x.id === e.q) || findQ(e.q);
        return el('div', { class: 'ob-oth-r' }, el('div', null, e.t, el('small', null, q ? q.titolo : e.q)),
          el('span', { class: 'ob-n' }, e.n == null ? 'meno di 5' : num(e.n)),
          inDraft(e) ? el('span', { class: 'chip ob-chip ok' }, 'Già una scelta') : canEdit() ? el('button', { class: 'btn sm', type: 'button', onclick: () => addFromOther(e) }, 'Aggiungi come scelta') : el('span'));
      })) : note('Nessuna risposta «Altro» con questi filtri.'));
  }
  function addFromOther(e) {
    const f = F(); let n = 0, size = 0;
    ((f && f.varianti) || []).forEach((v) => {
      const q = v.domande.find((x) => x.id === e.q); if (!q) return;
      let code = slug(e.t); while (q.scelte.some((o) => o.v === code)) code = (code + '_').slice(-32);
      const at = q.scelte.findIndex((o) => o.fissa);
      q.scelte.splice(at < 0 ? q.scelte.length : at, 0, { v: code, t: String(e.t).slice(0, 60) });
      n++; size = Math.max(size, q.scelte.length);
    });
    if (!n) { toast('Questa domanda non c’è più nella bozza'); return; }
    touch(); paintState(); paintBody(true);
    toast(size > 5 ? '«' + e.t + '» aggiunta: ora ci sono ' + size + ' scelte, la tua regola è massimo 5' : '«' + e.t + '» aggiunta nella bozza');
  }
  async function csv(btn) {
    btn.disabled = true;
    try {
      const r = await sql('onboarding_rows', statArgs());
      const rows = (r && r.rows) || [];
      if (!rows.length) { toast('Nessuna risposta da scaricare con questi filtri'); return; }
      const cols = ['giro', 'versione', 'variante', 'dispositivo', 'lingua', 'giorni_fa', 'domanda', 'posizione', 'risposta', 'altro', 'ms', 'saltata', 'indietro', 'da_link', 'finito', 'genera_7g', 'paga_30g'];
      // niente formule: una cella che parte con = + - @ diventa testo
      const cellOf = (x) => { let s = x == null ? '' : typeof x === 'boolean' ? (x ? '1' : '0') : String(x); if (/^[=+\-@\t\r]/.test(s)) s = '\'' + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const text = [cols.join(',')].concat(rows.map((o) => cols.map((c) => cellOf(o[c])).join(','))).join('\r\n');
      const day = new Date().toISOString().slice(0, 10);
      if (download('onboarding-' + O.fase + '-' + day + '.csv', text)) toast('CSV con ' + num(rows.length) + (rows.length === 1 ? ' riga' : ' righe'));
      else toast('Il download non è riuscito');
    } catch (e) { toast(explain(e)); } finally { btn.disabled = false; }
  }

  // ------------------------------------------------------------------ DOMANDE
  function paneDomande() {
    QL = el('aside', { class: 'ob-ql', 'aria-label': 'Domande' });
    QE = el('section', { class: 'ob-qe', 'aria-label': 'Modifica' });
    PV = el('aside', { class: 'ob-pv', 'aria-label': 'Anteprima' });
    buildPv();   // elenco e modifica si disegnano in paintBody, quando sono già nella pagina
    return el('div', { class: 'ob-q' }, QL, QE, PV);
  }
  function pickVar(id) { O.vid[O.fase] = id; paintList(); paintEditor(); sendPv(); }
  function pickQ(id) { O.sel[selKey()] = id; paintList(); paintEditor(); sendPv(); if (window.innerWidth <= 900 && QE) QE.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  function paintList() {
    if (!QL || !QL.isConnected) return;
    const f = F(), v = V(); if (!f || !v) { rc(QL); return; }
    const [mn, mx] = pathRange(v), sel = curSel();
    const parts = [];
    if ((f.varianti || []).length > 1) parts.push(el('div', { class: 'ob-qvar' }, seg(f.varianti.map((x) => [x.id, x.id, (x.quota ?? 0) + '%']), v.id, pickVar, 'Variante')));
    const nA = active(v).length;
    parts.push(el('div', { class: 'ob-qlh' }, nA + (nA === 1 ? ' domanda' : ' domande') + (nA ? ' · ognuno ne vede ' + (mn === mx ? mn : 'da ' + mn + ' a ' + mx) : '')));
    let k = 0;
    v.domande.forEach((d) => {
      const on = d.attiva !== false; if (on) k++;
      const m = [];
      if (d.tipo === 'piu') m.push('Più scelte');
      if (d.mostra) m.push('Solo se ' + noQ((v.domande.find((x) => x.id === d.mostra.q) || { titolo: '?' }).titolo).split(' ').slice(0, 3).join(' ') + '…');
      if (d.link) m.push('Dal link');
      if (!on) m.push('Spenta');
      parts.push(el('button', { class: 'ob-qi' + (on ? '' : ' off'), type: 'button', 'aria-current': String(d.id === sel), onclick: () => pickQ(d.id) },
        el('span', { class: 'ob-k' }, on ? String(k) : '–'),
        el('span', null, el('span', { class: 't' }, d.titolo || 'Senza titolo'), m.length ? el('span', { class: 'm' }, ...m.map((t) => el('span', { class: 'chip ob-chip' }, t))) : null),
        qChanged(d) ? el('span', { class: 'ob-ed', title: 'Cambiata nella bozza' }) : el('span')));
    });
    parts.push(el('div', { class: 'ob-qsep' }));
    const vo = VO();
    parts.push(el('button', { class: 'ob-qi', type: 'button', 'aria-current': String(sel === '__fine'), onclick: () => pickQ('__fine') },
      el('span', { class: 'ob-k' }), el('span', null, el('span', { class: 't' }, 'Fine'), el('span', { class: 'm' }, el('span', { class: 'chip ob-chip' }, 'Spunta e frase finale'))),
      !vo || stab(vo.fine) !== stab(v.fine) ? el('span', { class: 'ob-ed', title: 'Cambiata nella bozza' }) : el('span')));
    if (canEdit()) parts.push(el('button', { class: 'btn sm ghost ob-qadd', type: 'button', onclick: addQ, disabled: v.domande.length >= 12 }, ico(PLUS), 'Aggiungi domanda'));
    if (mx > 8) parts.push(el('div', { class: 'ob-warn' }, 'Qualcuno vede più di 8 domande: la tua regola è massimo 8.'));
    rc(QL, ...parts);
  }
  // dopo una modifica: elenco, stato, anteprima e salvataggio; l'editor si ridisegna solo se serve (mai mentre scrivi in un campo)
  function afterEdit(full) { if (full) paintEditor(); else refreshTr(); paintList(); paintState(); schedulePv(); touch(); }
  // «Altre lingue» segue i testi italiani mentre scrivi (se non stai scrivendo proprio lì)
  function refreshTr() {
    const box = QE && QE.querySelector('.ob-trd'); if (!box || box.contains(document.activeElement)) return;
    const v = V(), sel = curSel(); if (!v) return;
    const list = sel === '__fine' ? (v.fine ? trFine(v.fine) : null) : dq(sel) ? trFields(dq(sel)) : null; if (!list) return;
    const nb = trEditor(list); nb.open = box.open; box.replaceWith(nb);
  }
  function paintEditor() {
    if (!QE || !QE.isConnected) return;
    const v = V(); if (!v) { rc(QE); return; }
    const sel = curSel();
    const fs = el('fieldset', { class: 'ob-fs', disabled: !canEdit() });
    if (sel === '__fine') fineEditor(fs, v); else qEditor(fs, v, dq(sel));
    rc(QE, canEdit() ? null : note('Puoi guardare, non cambiare: per cambiare le domande serve il permesso di decidere sulle segnalazioni.'), fs);
  }
  function condEditor(c, before, onQ, onV, onDel, emptyText) {
    const qs = before.filter((x) => x.scelte && x.scelte.length);
    const q = c && before.find((x) => x.id === c.q);
    const s = el('select', { class: 'search ob-in', 'aria-label': 'Domanda della regola', onchange: (e) => onQ(e.target.value) },
      el('option', { value: '' }, emptyText), ...qs.map((x) => el('option', { value: x.id, selected: !!(c && c.q === x.id) }, 'Solo se «' + x.titolo + '»')));
    return el('div', { class: 'ob-rule' }, s,
      el('div', { class: 'ob-chks' }, ...(q ? q.scelte.map((o) => el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String((c.in || []).includes(o.v)), onclick: () => onV(o.v) }, o.t)) : [el('span', { class: 'ob-note' }, c ? 'Questa domanda non c’è più prima: scegline un’altra.' : 'Si vede sempre.')])),
      c ? el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la regola', onclick: onDel }, '×') : el('span'));
  }
  const toggleIn = (c, val) => { c.in = (c.in || []).includes(val) ? c.in.filter((x) => x !== val) : (c.in || []).concat(val); };
  function qEditor(fs, v, d) {
    if (!d) return;
    const f = F(), i = v.domande.indexOf(d), before = v.domande.slice(0, i), multi = d.tipo === 'piu', n = d.scelte.length, vis = d.vis || {};
    const warns = [];
    if (n > 5) warns.push('Ci sono ' + n + ' scelte: la tua regola è massimo 5.');
    if (d.mostra && !(d.mostra.in || []).length) warns.push('Nella regola «Chi la vede» scegli almeno una risposta, altrimenti la domanda non si vede mai.');
    if (d.attiva === false) warns.push('Spenta: nessuno la vede. I dati di prima restano.');
    const hasOptVis = d.scelte.some((o) => o.vis);
    fs.append(el('div', { class: 'ob-qeh' }, el('h2', null, 'Domanda'), el('code', { class: 'ob-code', title: 'Il codice che finisce nei dati' }, d.id),
      tgl(d.attiva !== false, 'Accesa', null, () => { if (d.attiva === false) delete d.attiva; else d.attiva = false; afterEdit(true); }, 'mini'),
      el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Sposta su', disabled: i === 0, onclick: () => qMove(d, -1) }, '↑'),
      el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Sposta giù', disabled: i === v.domande.length - 1, onclick: () => qMove(d, 1) }, '↓'),
      el('button', { class: 'btn sm bad', type: 'button', onclick: () => qDel(d) }, 'Togli')));
    warns.forEach((w) => fs.append(el('div', { class: 'ob-warn' }, w)));
    fs.append(field('Domanda', inp(d.titolo, 120, (e) => { d.titolo = e.target.value; afterEdit(); }), '{nome} diventa il nome della persona'));
    fs.append(field('Riga sotto', inp(d.sotto || '', 120, (e) => { const t = e.target.value; if (t.trim()) d.sotto = t; else delete d.sotto; afterEdit(); }), 'facoltativa, una frase corta'));
    if (i === 0) fs.append(field('Saluto sopra la domanda', inp(d.saluto === true ? 'Ciao {nome}' : d.saluto || '', 60, (e) => { const t = e.target.value; if (!t.trim()) delete d.saluto; else d.saluto = t.trim() === 'Ciao {nome}' ? true : t; afterEdit(); }), '«Ciao {nome}» si traduce da solo'));
    fs.append(el('div', { class: 'ob-row2' },
      el('div', { class: 'ob-fld' }, el('span', null, 'Risposte'), seg([['una', 'Una sola'], ['piu', 'Anche più di una']], multi ? 'piu' : 'una', (t) => { d.tipo = t; if (t === 'una') d.scelte.forEach((o) => delete o.sola); afterEdit(true); }, 'Risposte')),
      el('div', { class: 'ob-fld' }, el('span', null, 'Colonne'), seg([['1', 'Una'], ['2', 'Due']], d.colonne === 2 ? '2' : '1', (t) => { if (t === '2') d.colonne = 2; else delete d.colonne; afterEdit(true); }, 'Colonne'))));
    fs.append(tgl(d.mescola, 'Ordine a caso', 'Ognuno vede le scelte in un ordine diverso, così nessuna vince solo perché è in cima. Quelle «in fondo» restano in fondo.', () => { if (d.mescola) delete d.mescola; else d.mescola = true; afterEdit(true); }));
    fs.append(tgl(d.link, 'Già scelta dal link del creator', 'Con ?ref= e il codice di una scelta nell’indirizzo, quella scelta arriva già fatta.', () => { if (d.link) delete d.link; else d.link = true; afterEdit(true); }));
    // scelte
    const ops = d.scelte.map((o, j) => {
      const t = inp(o.t, 60, (e) => {
        o.t = e.target.value;
        if (NEW.has(o)) { let c = slug(o.t); while (d.scelte.some((x) => x !== o && x.v === c)) c = (c + '_').slice(-32); o.v = c; code.textContent = c; }
        afterEdit();
      }, { 'aria-label': 'Testo della scelta' });
      const code = el('code', { class: 'ob-code', title: 'Il codice che finisce nei dati' }, o.v);
      const sub = el('div', { class: 'ob-sub' }, code,
        o.altro != null ? inp(o.altro, 40, (e) => { o.altro = e.target.value; afterEdit(); }, { placeholder: 'Testo nel campo', 'aria-label': 'Testo nel campo' }) : null,
        o.mostra ? el('span', { class: 'chip ob-chip' }, 'Solo se ' + condText(o.mostra, v)) : null,
        o.mostra ? el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la regola', onclick: () => { delete o.mostra; afterEdit(true); } }, '×') : null,
        o.vis ? el('span', { class: 'chip ob-chip' }, 'Ha la sua immagine') : null,
        o.attiva === false ? el('span', { class: 'chip ob-chip' }, 'Spenta') : null);
      return el('div', { class: 'ob-op' },
        el('div', { class: 'ob-mv' },
          el('button', { type: 'button', 'aria-label': 'Su', disabled: j === 0, onclick: () => { d.scelte.splice(j, 1); d.scelte.splice(j - 1, 0, o); afterEdit(true); } }, '▲'),
          el('button', { type: 'button', 'aria-label': 'Giù', disabled: j === n - 1, onclick: () => { d.scelte.splice(j, 1); d.scelte.splice(j + 1, 0, o); afterEdit(true); } }, '▼')),
        el('div', { class: 'ob-opin' }, t, sub),
        el('div', { class: 'ob-fl' },
          el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String(!!o.fissa), title: 'Resta in fondo anche con l’ordine a caso', onclick: () => { if (o.fissa) delete o.fissa; else o.fissa = true; afterEdit(true); } }, 'In fondo'),
          multi ? el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String(!!o.sola), title: 'Se la scelgono, toglie le altre', onclick: () => { if (o.sola) delete o.sola; else o.sola = true; afterEdit(true); } }, 'Da sola') : null,
          el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String(o.altro != null), title: 'Apre un campo per scrivere', onclick: () => { if (o.altro != null) delete o.altro; else o.altro = 'Scrivi qui'; afterEdit(true); } }, 'Campo'),
          el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la scelta', onclick: () => oDel(d, j) }, '×')));
    });
    fs.append(el('div', { class: 'ob-sec' }, el('h3', null, 'Scelte', el('span', { class: 'chip ob-chip ' + (n > 5 ? 'wait' : '') }, String(n))),
      el('div', { class: 'ob-opts' }, ...ops),
      el('div', { class: 'ob-tools' }, el('button', { class: 'btn sm ghost', type: 'button', disabled: n >= 12, onclick: () => addOpt(d) }, ico(PLUS), 'Aggiungi scelta')),
      note('Il codice grigio è quello che finisce nei dati: se cambi il testo, i dati di prima restano validi.')));
    // chi la vede
    const sec = el('div', { class: 'ob-sec' }, el('h3', null, 'Chi la vede'),
      condEditor(d.mostra, before, (q) => { if (q) d.mostra = { q, in: [] }; else delete d.mostra; afterEdit(true); }, (x) => { toggleIn(d.mostra, x); afterEdit(true); }, () => { delete d.mostra; afterEdit(true); }, 'Sempre'));
    if (d.titoloSe) {
      sec.append(el('div', { class: 'ob-fld' }, el('span', null, 'Titolo diverso'),
        condEditor(d.titoloSe.se, before, (q) => { if (q) d.titoloSe.se = { q, in: [] }; else delete d.titoloSe; afterEdit(true); }, (x) => { toggleIn(d.titoloSe.se, x); afterEdit(true); }, () => { delete d.titoloSe; afterEdit(true); }, 'Scegli la domanda'),
        inp(d.titoloSe.t, 120, (e) => { d.titoloSe.t = e.target.value; afterEdit(); }, { 'aria-label': 'Titolo diverso' })));
    } else {
      sec.append(el('div', { class: 'ob-tools' }, el('button', { class: 'btn sm ghost', type: 'button', disabled: !before.some((x) => x.scelte && x.scelte.length), onclick: () => {
        const prev = before.slice().reverse().find((x) => x.scelte && x.scelte.length); d.titoloSe = { se: { q: prev.id, in: [] }, t: d.titolo }; afterEdit(true);
      } }, 'Titolo diverso per chi ha risposto in un certo modo')));
    }
    fs.append(sec);
    // a destra
    const tile = (key, lbl, img, on, set) => el('button', { class: 'ob-mi' + (img ? '' : ' txt'), type: 'button', 'aria-pressed': String(on), title: lbl, onclick: set },
      img ? el('img', { src: MEDIA_BASE + img + '.jpg', alt: '', loading: 'lazy' }) : null, el('span', null, lbl));
    const keepTxt = (o) => { const x = {}; if (vis.cap) x.cap = vis.cap; if (vis.p) x.p = vis.p; if (vis.tr) x.tr = vis.tr; return Object.assign(o, x); };
    const tiles = MEDIA.map(([m, lbl]) => tile(m, lbl, m, vis.m === m, () => { d.vis = keepTxt({ m }); afterEdit(true); }));
    tiles.push(tile('foto', 'Tre foto', 'm-ritratto', !!vis.foto, () => { d.vis = keepTxt({ foto: true }); afterEdit(true); }));
    tiles.push(tile('onda', 'Onda della voce', null, !!vis.onda, () => { d.vis = keepTxt({ onda: true }); afterEdit(true); }));
    if (hasOptVis) tiles.push(tile('mos', 'Le immagini delle scelte', null, !!vis.mosaico, () => { d.vis = { mosaico: true }; afterEdit(true); }));
    fs.append(el('div', { class: 'ob-sec' }, el('h3', null, 'A destra'), el('div', { class: 'ob-media' }, ...tiles),
      vis.mosaico ? note('A destra le immagini delle scelte. Quando ne tocca una, resta quella.')
        : el('div', { class: 'ob-row2' },
          field('Modello e durata', inp(vis.cap || '', 60, (e) => { d.vis = d.vis || {}; if (e.target.value.trim()) d.vis.cap = e.target.value; else delete d.vis.cap; afterEdit(); }, { placeholder: 'Kling 4.0 · 5 s' })),
          field('Prompt', inp(vis.p || '', 200, (e) => { d.vis = d.vis || {}; if (e.target.value.trim()) d.vis.p = e.target.value; else delete d.vis.p; afterEdit(); })))));
    // test A/B
    const vs = f.varianti || [];
    const abSec = el('div', { class: 'ob-sec' }, el('h3', null, 'Test A/B'));
    if (vs.length === 1) {
      abSec.append(note('Vuoi provare un altro testo, un altro ordine o altre domande? Crea la variante B: è una copia di tutto il percorso, la cambi come vuoi e metà delle persone la vede. Si misura chi finisce, genera e paga, mai la risposta.'),
        el('div', { class: 'ob-tools' }, el('button', { class: 'btn sm', type: 'button', onclick: () => newVariant(true) }, 'Prova un altro testo')));
    } else {
      abSec.append(note('Stai cambiando la variante ' + v.id + ', che vede il ' + (v.quota ?? 0) + '% delle persone. Le altre varianti non cambiano.'),
        el('div', { class: 'ob-tools' }, seg(vs.map((x) => [x.id, 'Variante ' + x.id]), v.id, pickVar, 'Variante'),
          vs.length < 4 ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => newVariant(true) }, ico(PLUS), 'Un’altra variante') : null,
          el('button', { class: 'btn sm ghost', type: 'button', onclick: () => pickTab('test') }, 'Quote e risultati')));
    }
    fs.append(abSec);
    fs.append(trEditor(trFields(d), 'Le traduzioni della domanda'));
  }
  // altre lingue: una riga per testo, con lo stato (da fare, da rifare perché l'italiano è cambiato, fatta)
  function trEditor(list, title) {
    const box = el('details', { class: 'ob-sec ob-trd' });
    const c = { manca: 0, vecchia: 0 };
    list.forEach(([node, f, , it]) => { const s = trState(node, f, it, O.trlang); if (s !== 'ok') c[s]++; });
    const sumTxt = c.manca || c.vecchia ? [c.manca ? c.manca + ' da fare' : '', c.vecchia ? c.vecchia + ' da rifare' : ''].filter(Boolean).join(' · ') : 'tutto tradotto';
    box.append(el('summary', null, el('span', null, 'Altre lingue'), el('span', { class: 'ob-few' }, label(LANGS, O.trlang) + ': ' + sumTxt)));
    box.append(seg(LANGS, O.trlang, (l) => { O.trlang = l; const open = box.open; const nb = trEditor(list, title); nb.open = open; box.replaceWith(nb); }, 'Lingua'));
    box.append(note('Se manca una traduzione (o l’italiano è cambiato dopo), in quella lingua si vede l’inglese, poi l’italiano.'));
    list.forEach(([node, f, lbl, it]) => {
      const s = trState(node, f, it, O.trlang), cur = node.tr && node.tr[O.trlang] && node.tr[O.trlang][f];
      const itEl = el('span', null, it);
      const stEl = el('span', { class: 'ob-trs ' + s }, s === 'ok' ? 'Fatta' : s === 'vecchia' ? 'Da rifare' : 'Da fare');
      box.append(el('div', { class: 'ob-trr' },
        el('div', { class: 'ob-tri' }, el('small', null, lbl), itEl),
        inp(cur ? cur[0] : '', 200, (e) => {
          const now = itOf(node, f); itEl.textContent = now;
          trSet(node, f, now, O.trlang, e.target.value);
          const ns = trState(node, f, now, O.trlang); stEl.className = 'ob-trs ' + ns; stEl.textContent = ns === 'ok' ? 'Fatta' : ns === 'vecchia' ? 'Da rifare' : 'Da fare';
          afterEdit();
        }, { 'aria-label': lbl + ' in ' + label(LANGS, O.trlang).toLowerCase(), placeholder: s === 'vecchia' && cur ? 'Era: ' + cur[1] : '' }),
        stEl));
    });
    return box;
  }
  function fineEditor(fs, v) {
    const fi = v.fine || (v.fine = { titolo: '', base: '', righe: [] });
    fi.righe = fi.righe || [];
    const qs = v.domande.filter((x) => x.scelte && x.scelte.length);
    const ms = v.domande.filter((x) => (x.scelte || []).some((o) => o.vis));
    fs.append(el('div', { class: 'ob-qeh' }, el('h2', null, 'Fine')));
    fs.append(note('Dopo l’ultima domanda: la spunta, il titolo parola per parola e una frase sulla risposta data. Poi il riquadro a destra si allarga e si entra nella Home. Circa 3 secondi; chi ha chiesto meno animazioni vede solo una dissolvenza.'));
    fs.append(field('Titolo', inp(fi.titolo, 80, (e) => { fi.titolo = e.target.value; afterEdit(); }), '{nome} diventa il nome della persona'));
    fs.append(field('Frase per chi non rientra in nessuna regola', inp(fi.base || '', 160, (e) => { fi.base = e.target.value; afterEdit(); })));
    const rules = fi.righe.map((r, j) => {
      const q = v.domande.find((x) => x.id === (r.se || {}).q);
      return el('div', { class: 'ob-rule' },
        el('select', { class: 'search ob-in', 'aria-label': 'Domanda della frase', onchange: (e) => { r.se = { q: e.target.value, in: [] }; afterEdit(true); } },
          ...qs.map((x) => el('option', { value: x.id, selected: x.id === (r.se || {}).q }, x.titolo))),
        el('div', { class: 'ob-rulec' },
          el('div', { class: 'ob-chks' }, ...(q ? q.scelte.map((o) => el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String((r.se.in || []).includes(o.v)), onclick: () => { toggleIn(r.se, o.v); afterEdit(true); } }, o.t)) : [])),
          inp(r.t || '', 160, (e) => { r.t = e.target.value; afterEdit(); }, { 'aria-label': 'Frase', placeholder: 'Cosa cambia per lui da oggi' })),
        el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la frase', onclick: () => { fi.righe.splice(j, 1); afterEdit(true); } }, '×'));
    });
    fs.append(el('div', { class: 'ob-sec' }, el('h3', null, 'Frase secondo la risposta'), el('div', { class: 'ob-rules' }, ...rules),
      el('div', { class: 'ob-tools' }, el('button', { class: 'btn sm ghost', type: 'button', disabled: !qs.length, onclick: () => {
        const q = qs.find((x) => x.tipo !== 'piu') || qs[0]; fi.righe.push({ se: { q: q.id, in: [] }, t: '' }); afterEdit(true);
        const all = QE.querySelectorAll('.ob-rule input'); const last = all[all.length - 1]; if (last) last.focus();
      } }, ico(PLUS), 'Aggiungi una frase')),
      note('Vale la prima frase che corrisponde, dall’alto. Scrivi il sollievo, non la vendita.')));
    fs.append(el('div', { class: 'ob-sec' }, el('h3', null, 'A destra durante la fine'),
      el('select', { class: 'search ob-in', 'aria-label': 'Cosa si vede a destra durante la fine', onchange: (e) => { if (e.target.value) fi.mosaico = e.target.value; else delete fi.mosaico; afterEdit(); } },
        el('option', { value: '' }, 'Il video dell’ultima domanda'), ...ms.map((x) => el('option', { value: x.id, selected: fi.mosaico === x.id }, 'Quello che ha scelto in «' + x.titolo + '»')))));
    fs.append(trEditor(trFine(fi), 'Le traduzioni della fine'));
  }
  function addQ() {
    const v = V(); if (!v || v.domande.length >= 12) return;
    let n = v.domande.length + 1, id = 'domanda_' + n; while (v.domande.some((d) => d.id === id)) id = 'domanda_' + (++n);
    const sel = curSel(), i = v.domande.findIndex((d) => d.id === sel);
    const s1 = { v: 'prima', t: 'Prima scelta' }, s2 = { v: 'seconda', t: 'Seconda scelta' }; NEW.add(s1); NEW.add(s2);
    v.domande.splice(i < 0 ? v.domande.length : i + 1, 0, { id, tipo: 'una', titolo: 'Nuova domanda', scelte: [s1, s2], vis: { m: 'hw-eroe' } });
    O.sel[selKey()] = id; afterEdit(true);
    const t = QE && QE.querySelector('.ob-fld input'); if (t) { t.focus(); t.select(); }
  }
  function qMove(d, by) { const v = V(), i = v.domande.indexOf(d), j = i + by; if (j < 0 || j >= v.domande.length) return; v.domande.splice(i, 1); v.domande.splice(j, 0, d); afterEdit(true); }
  async function qDel(d) {
    const v = V();
    if (v.domande.length <= 1) { toast('Serve almeno una domanda'); return; }
    const refs = v.domande.filter((x) => x !== d && ((x.mostra && x.mostra.q === d.id) || (x.titoloSe && x.titoloSe.se && x.titoloSe.se.q === d.id) || (x.scelte || []).some((o) => o.mostra && o.mostra.q === d.id)));
    const txt = refs.length ? 'Queste domande dipendono dalla sua risposta e perdono la regola: ' + refs.map((x) => '«' + x.titolo + '»').join(', ') + '.' : 'Le risposte già raccolte restano nei dati.';
    if (!(await askOk(txt, { title: 'Togliere «' + d.titolo + '»?', ok: 'Togli', danger: true }))) return;
    v.domande.forEach((x) => { if (x.mostra && x.mostra.q === d.id) delete x.mostra; if (x.titoloSe && x.titoloSe.se && x.titoloSe.se.q === d.id) delete x.titoloSe; (x.scelte || []).forEach((o) => { if (o.mostra && o.mostra.q === d.id) delete o.mostra; }); });
    if (v.fine) { v.fine.righe = (v.fine.righe || []).filter((r) => !r.se || r.se.q !== d.id); if (v.fine.mosaico === d.id) delete v.fine.mosaico; }
    const i = v.domande.indexOf(d); v.domande.splice(i, 1);
    O.sel[selKey()] = (v.domande[i] || v.domande[i - 1] || { id: '__fine' }).id;
    afterEdit(true);
  }
  function oDel(d, j) {
    if (d.scelte.length <= 2) { toast('Servono almeno 2 scelte'); return; }
    const [o] = d.scelte.splice(j, 1);
    const v = V();
    v.domande.forEach((x) => [x.mostra, x.titoloSe && x.titoloSe.se].concat((x.scelte || []).map((s) => s.mostra)).forEach((c) => { if (c && c.q === d.id) c.in = (c.in || []).filter((y) => y !== o.v); }));
    if (v.fine) (v.fine.righe || []).forEach((r) => { if (r.se && r.se.q === d.id) r.se.in = (r.se.in || []).filter((y) => y !== o.v); });
    afterEdit(true);
  }
  function addOpt(d) {
    let n = d.scelte.length + 1, code = 'scelta_' + n; while (d.scelte.some((o) => o.v === code)) code = 'scelta_' + (++n);
    const at = d.scelte.findIndex((o) => o.fissa), o = { v: code, t: 'Nuova scelta' }; NEW.add(o);
    d.scelte.splice(at < 0 ? d.scelte.length : at, 0, o);
    afterEdit(true);
    const ins = QE.querySelectorAll('.ob-opin > input'); const x = ins[at < 0 ? d.scelte.length - 1 : at]; if (x) { x.focus(); x.select(); }
  }
  // una variante nuova: copia di quella aperta, quote divise in parti uguali
  function newVariant(open) {
    const f = F(), base = V(); if (!f || !base) return;
    const vs = f.varianti; if (vs.length >= 4) { toast('Al massimo 4 varianti'); return; }
    const id = IDS.find((x) => !vs.some((v) => v.id === x));
    const nv = clone(base); nv.id = id; nv.nota = '';
    vs.push(nv); splitEqual(f);
    O.vid[O.fase] = id;
    const sel = O.sel[O.fase + '|' + base.id]; if (sel) O.sel[O.fase + '|' + id] = sel;
    touch(); paintState();
    if (open && O.tab === 'domande') { paintList(); paintEditor(); sendPv(); } else paintBody(true);
    toast('Variante ' + id + ' creata, copia della ' + base.id + ': cambiala come vuoi. Parte quando metti online.');
  }
  function splitEqual(f) { const n = f.varianti.length, q = Math.floor(100 / n); f.varianti.forEach((v, i) => { v.quota = q + (i === 0 ? 100 - q * n : 0); }); }

  // anteprima: l'onboarding vero di Studio in una cornice della stessa origine, che riceve la bozza
  function buildPv() {
    pvReady = false;
    const lang = el('select', { class: 'search ob-in ob-pvl', 'aria-label': 'Lingua dell’anteprima', onchange: (e) => { O.pvlang = e.target.value; sendPv(); } },
      ...PV_LANGS.map(([k, l]) => el('option', { value: k, selected: O.pvlang === k }, l)));
    PVF = el('iframe', { src: PV_SRC, title: 'Anteprima dell’onboarding', sandbox: 'allow-scripts allow-same-origin', referrerpolicy: 'no-referrer' });
    PVF.addEventListener('load', () => { setTimeout(() => { pvReady = true; sendPv(); }, 120); });
    PVB = el('div', { class: 'ob-pvb' }, PVF);
    function buildPvHead() { return el('div', { class: 'ob-pvh' }, el('b', null, 'Anteprima'), seg([['pc', 'Computer'], ['tel', 'Telefono']], O.pvdev, (k) => { O.pvdev = k; setPref('pvdev', k); PV.firstChild.replaceWith(buildPvHead()); sizePv(); setTimeout(() => sendPv(), 60); }, 'Schermo')); }
    rc(PV, buildPvHead(),
      el('div', { class: 'ob-pvh' }, lang, el('span', { class: 'ob-sp' }),
        el('button', { class: 'btn sm', type: 'button', onclick: () => sendPv('__fine') }, 'Guarda la fine'),
        el('button', { class: 'btn sm ghost', type: 'button', onclick: () => sendPv(null) }, 'Dall’inizio')),
      PVB, note('È l’onboarding vero di Studio con la bozza: cambia mentre scrivi. Qui non si salva niente.'));
    if (pvRO) pvRO.disconnect();
    if (typeof ResizeObserver === 'function') { pvRO = new ResizeObserver(() => sizePv()); pvRO.observe(PV); }
    requestAnimationFrame(sizePv);
  }
  function sizePv() {
    if (!PV || !PVF || !PV.isConnected) return;
    const cs = getComputedStyle(PV);
    const w = Math.min(900, Math.max(200, PV.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
    const [W0, H0] = O.pvdev === 'pc' ? [1440, 900] : [390, 844];
    const s = O.pvdev === 'pc' ? w / W0 : Math.min(w / W0, 600 / H0, 1);
    Object.assign(PVF.style, { width: W0 + 'px', height: H0 + 'px', transform: 'scale(' + s + ')' });
    Object.assign(PVB.style, { width: Math.round(W0 * s) + 'px', height: Math.round(H0 * s) + 'px' });
  }
  function sendPv(goto) {
    if (!PVF || !pvReady || !PVF.isConnected || !PVF.contentWindow) return;
    const f = F(), v = V(); if (!f || !v) return;
    const sel = curSel();
    const g = goto !== undefined ? goto : sel === '__fine' ? '__fine' : sel || null;
    const nome = String((ME && ME.name) || '').trim().split(/\s+/)[0] || 'Giulia';
    try {
      PVF.contentWindow.postMessage({ ob: 'config', data: { fase: { nome: f.nome, saltabile: f.saltabile !== false, quando: f.quando }, domande: clone(v.domande), fine: clone(v.fine || {}), nome, lang: O.pvlang, variant: v.id }, goto: g }, location.origin);
    } catch (e) { /* cornice non pronta */ }
  }
  const schedulePv = () => { clearTimeout(pvT); pvT = setTimeout(() => sendPv(), 180); };
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !PVF || e.source !== PVF.contentWindow || !e.data || e.data.ob !== 'pronto') return;
    pvReady = true; sendPv();
  });

  // ------------------------------------------------------------------ TEST A/B
  function paneTest() {
    const f = F(), out = el('div', { class: 'ov ob-ov' }), vs = f.varianti || [], fo = FO(), OUT = outOf(fo || f);
    const sum = vs.reduce((a, v) => a + (+v.quota || 0), 0);
    const rows = vs.map((v) => el('div', { class: 'ob-var' },
      el('b', { class: 'ob-vid' }, v.id),
      el('label', { class: 'ob-q100' }, el('input', { class: 'search ob-in', type: 'number', min: '0', max: '100', step: '1', value: String(v.quota ?? 0), 'aria-label': 'Quota della variante ' + v.id, disabled: !canEdit(),
        oninput: (e) => { const x = Math.max(0, Math.min(100, Math.round(+e.target.value || 0))); v.quota = x; touch(); paintState(); const s = vs.reduce((a, y) => a + (+y.quota || 0), 0); sumEl.textContent = s === 100 ? '' : 'Le quote fanno ' + s + '%: devono fare 100%.'; } }), '%'),
      inp(v.nota || '', 120, (e) => { const t = e.target.value; if (t.trim()) v.nota = t; else delete v.nota; touch(); paintState(); }, { placeholder: 'Cosa prova (facoltativo)', 'aria-label': 'Nota della variante ' + v.id, disabled: !canEdit() }),
      el('span', { class: 'ob-few' }, active(v).length + ' domande'),
      el('div', { class: 'ob-tools' },
        el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { O.vid[O.fase] = v.id; pickTab('domande'); } }, 'Domande'),
        canEdit() && vs.length < 4 ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { O.vid[O.fase] = v.id; newVariant(false); } }, 'Copia') : null,
        canEdit() && vs.length > 1 ? el('button', { class: 'btn sm bad', type: 'button', onclick: () => removeVariant(v) }, 'Togli') : null)));
    const sumEl = el('p', { class: 'ob-note ob-bad', 'aria-live': 'polite' }, sum === 100 ? '' : 'Le quote fanno ' + sum + '%: devono fare 100%.');
    out.append(el('section', { class: 'card ob-card' }, el('h2', null, 'Varianti nella bozza', el('span', { class: 'leg' }, 'la stessa persona resta nella sua variante')),
      el('div', { class: 'ob-vars' }, ...rows), sumEl,
      canEdit() ? el('div', { class: 'ob-tools' },
        vs.length > 1 ? el('button', { class: 'btn sm', type: 'button', onclick: () => { splitEqual(f); touch(); paintState(); paintBody(true); } }, 'Dividi in parti uguali') : null,
        vs.length < 4 ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => newVariant(false) }, ico(PLUS), 'Nuova variante') : null) : null,
      note('Ogni variante è un percorso completo: puoi cambiare testi, ordine, domande e fine. Le quote valgono per chi entra da quando metti online; chi ha già iniziato resta nella sua.')));
    // risultati (versione online)
    const res = el('section', { class: 'card ob-card' }, el('h2', null, 'Come va', el('span', { class: 'leg' }, 'si decide su chi finisce, genera e paga, mai sulla risposta')),
      el('div', { class: 'ob-tools' }, seg([[7, '7 g'], [30, '30 g'], [90, '90 g']], O.days, (d) => { O.days = d; O.st = null; refreshVst(); }, 'Periodo')));
    out.append(res);
    if (!fo) { res.append(note('Questa fase non è ancora online: i numeri arrivano dopo «Metti online».')); return out; }
    if (O.vstErr && !O.vst) { res.append(el('div', { class: 'err' }, O.vstErr)); return out; }
    if (!O.vst) { res.append(el('div', { class: 'loading' }, 'Caricamento…')); return out; }
    const list = (O.vst.variants || []).slice().sort((a, b) => a.id.localeCompare(b.id));
    if (!list.length) { res.append(note('Ancora nessuno nel periodo.')); return out; }
    const A = list.find((x) => x.id === 'A') || list[0];
    const rate = (x, n) => (x == null || n == null || !n ? null : x / n);
    const cell = (x, n) => (n == null ? '–' : x == null ? '<5' : pc(x, n));
    const prob = (b) => {
      if (b === A) return el('span', { class: 'ob-few' }, 'riferimento');
      const pa = rate(A.done, A.n), pb = rate(b.done, b.n);
      if (pa == null || pb == null || A.n < MIN || b.n < MIN) return el('span', { class: 'ob-few' }, 'pochi dati');
      const se = Math.sqrt(pa * (1 - pa) / A.n + pb * (1 - pb) / b.n) || 1e-9;
      const p = 0.5 * (1 + erf((pb - pa) / se / Math.SQRT2));
      return el('div', { class: 'ob-prob' }, el('span', null, p > 0.99 ? 'oltre 99%' : p < 0.01 ? 'sotto 1%' : pc(p, 1)),
        el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + (p * 100).toFixed(0) + '%' })),
        el('small', { class: 'ob-few' }, p > 0.95 ? 'puoi tenerla' : p < 0.05 ? 'tieni la ' + A.id : 'aspetta ancora'));
    };
    res.append(el('div', { class: 'ob-tw' }, el('table', { class: 'tbl ob-tbl' },
      el('thead', null, el('tr', null, el('th', null, 'Variante'), el('th', { class: 'num' }, 'Persone'), el('th', { class: 'num' }, 'Finiscono'), el('th', { class: 'num' }, 'Saltano tutto'),
        el('th', { class: 'num' }, 'Rispondono'), el('th', { class: 'num' }, 'Generano'), el('th', { class: 'num' }, OUT.h), el('th', { class: 'num' }, 'Tempo'), el('th', null, 'Finiscono più della ' + A.id), el('th'))),
      el('tbody', null, ...list.map((x) => {
        const inDraft = vs.find((v) => v.id === x.id);
        return el('tr', { class: 'ob-nohover' },
          el('td', null, el('b', null, x.id), inDraft && inDraft.nota ? el('small', { class: 'ob-few ob-blk' }, inDraft.nota) : !inDraft ? el('small', { class: 'ob-few ob-blk' }, 'non più nella bozza') : null),
          el('td', { class: 'num' }, x.n == null ? few() : num(x.n)), el('td', { class: 'num' }, cell(x.done, x.n)), el('td', { class: 'num' }, cell(x.all_skip, x.n)),
          el('td', { class: 'num' }, x.shown == null ? '–' : cell(x.answered, x.shown)), el('td', { class: 'num' }, cell(x.gen, x.n)), el('td', { class: 'num' }, cell(x[OUT.k], x.n)),
          el('td', { class: 'num' }, secs(x.med_ms)), el('td', null, prob(x)),
          el('td', null, canEdit() && inDraft && vs.length > 1 ? el('button', { class: 'btn sm', type: 'button', onclick: () => keepOnly(inDraft) }, 'Tieni solo questa') : null));
      })))));
    res.append(note('«Finiscono più della ' + A.id + '»: quanto è probabile che la variante faccia finire più persone. Sopra il 95% puoi tenerla, sotto il 5% tieni la ' + A.id + '. Una variante che fa scegliere più spesso una certa risposta non è migliore: per questo si guarda solo chi risponde, finisce, genera e paga.'));
    return out;
  }
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
  async function removeVariant(v) {
    const f = F();
    if (!(await askOk('La variante ' + v.id + ' esce dalla bozza; le altre si dividono la sua quota. I dati già raccolti restano.', { title: 'Togliere la variante ' + v.id + '?', ok: 'Togli', danger: true }))) return;
    f.varianti = f.varianti.filter((x) => x !== v); splitEqual(f); fixFase();
    touch(); paintState(); paintBody(true);
  }
  async function keepOnly(v) {
    const f = F();
    if (!(await askOk('Nella bozza resta solo la variante ' + v.id + ', vista da tutti. Va online con «Metti online».', { title: 'Tenere solo la ' + v.id + '?', ok: 'Tieni solo la ' + v.id }))) return;
    v.quota = 100; f.varianti = [v]; O.vid[O.fase] = v.id;
    touch(); paintState(); paintBody(true);
    toast('Nella bozza resta solo la variante ' + v.id);
  }

  // ------------------------------------------------------------------ IMPOSTAZIONI
  function paneImp() {
    const f = F(), out = el('div', { class: 'ov ob-ov ob-set' }), ed = canEdit();
    const set = (k, val) => { f[k] = val; touch(); paintState(); };
    const sel = (list, cur, k) => el('select', { class: 'search ob-in', disabled: !ed, onchange: (e) => { set(k, e.target.value); } }, ...list.map(([x, l]) => el('option', { value: x, selected: cur === x }, l)));
    const dal = FO() && FO().dal ? new Date(FO().dal) : null;
    out.append(el('section', { class: 'card ob-card' }, el('h2', null, 'Fase'),
      el('fieldset', { class: 'ob-fs', disabled: !ed },
        field('Nome', inp(f.nome, 40, (e) => { f.nome = e.target.value; touch(); paintState(); const b = document.querySelector('.ob-phases [aria-pressed="true"]'); if (b && b.firstChild) b.firstChild.textContent = f.nome || O.fase; })),
        el('div', { class: 'ob-row2' }, field('Quando parte', sel(QUANDO, f.quando, 'quando')), field('Chi la vede', sel(PUBBLICO, f.pubblico, 'pubblico'))),
        tgl(f.attiva !== false, 'Fase accesa', 'Spenta: nessuno la vede. I dati raccolti restano.', (e) => { f.attiva = f.attiva === false; touch(); paintState(); e.currentTarget.setAttribute('aria-checked', String(f.attiva)); }),
        tgl(f.saltabile !== false, 'Si può saltare', 'Mostra «Salta» sotto ogni domanda. Chi salta passa alla domanda dopo.', (e) => { f.saltabile = f.saltabile === false; touch(); paintState(); e.currentTarget.setAttribute('aria-checked', String(f.saltabile)); }),
        el('div', { class: 'ob-fld' }, el('span', null, 'Chi c’era già prima'), seg([['no', 'Non la vede'], ['prossimo', 'La vede al prossimo accesso']], f.prima || 'no', (x) => { set('prima', x); paintBody(true); }, 'Chi c’era già prima')),
        el('div', { class: 'ob-fld' }, el('span', null, 'Quando cambi le domande'), seg([['mai', 'Chi l’ha vista non la rivede'], ['nuova', 'Chi non l’ha finita la rivede']], f.ripeti || 'mai', (x) => { set('ripeti', x); paintBody(true); }, 'Quando cambi le domande'))),
      note(dal && !isNaN(dal) ? 'Online dal ' + dal.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) + '. «Chi c’era già prima» guarda questa data.' : 'Non ancora online: la data la segna il server alla prima messa online.')));
    // lingue
    const c = trCount(f);
    out.append(el('section', { class: 'card ob-card' }, el('h2', null, 'Lingue'),
      note('Scrivi in italiano. Le traduzioni stanno in «Altre lingue» sotto ogni domanda e sotto la fine. Un testo senza traduzione aggiornata si vede in inglese, poi in italiano.'),
      el('div', { class: 'ob-langs' }, ...LANGS.map(([l, n]) => el('div', { class: 'ob-lang' }, el('b', null, n),
        el('span', null, c[l].ok + ' fatte'), c[l].vecchia ? el('span', { class: 'ob-trs vecchia' }, c[l].vecchia + ' da rifare') : null, c[l].manca ? el('span', { class: 'ob-trs manca' }, c[l].manca + ' da fare') : null)))));
    // versioni
    const vers = (O.d && O.d.versions) || [];
    out.append(el('section', { class: 'card ob-card' }, el('h2', null, 'Versioni'),
      vers.length ? el('div', { class: 'ob-vers' }, ...vers.map((x) => el('div', { class: 'ob-ver' },
        el('b', null, 'v' + x.version),
        el('div', null, el('span', null, x.note || ((x.changes || [])[0]) || 'Senza nota'), (x.changes || []).length > 1 ? el('small', { class: 'ob-blk' }, (x.changes || []).slice(0, 3).join(' · ') + (x.changes.length > 3 ? ' · e altre ' + (x.changes.length - 3) : '')) : null,
          el('small', { class: 'ob-blk' }, full(x.at) + (x.by ? ' · ' + String(x.by).split('@')[0] : ''))),
        x.version === O.d.version ? el('span', { class: 'chip ob-chip ok' }, 'Online') : ed ? el('button', { class: 'btn sm', type: 'button', onclick: () => restore(x.version) }, 'Riporta nella bozza') : el('span')))) : note('Nessuna versione online finora.'),
      note('Ogni giro tiene la versione con cui è partito: nei dati le versioni non si mescolano.')));
    if (ed && keys().length > 1) out.append(el('section', { class: 'card ob-card' }, el('h2', null, 'Togli la fase'),
      note('La togli dalla bozza. Se era online, sparisce quando metti online; le risposte raccolte restano nei dati.'),
      el('div', { class: 'ob-tools' }, el('button', { class: 'btn sm bad', type: 'button', onclick: removePhase }, 'Togli «' + (f.nome || O.fase) + '»'))));
    return out;
  }
  async function removePhase() {
    const f = F();
    if (!(await askOk('La togli dalla bozza. Va via davvero quando metti online.', { title: 'Togliere «' + f.nome + '»?', ok: 'Togli', danger: true }))) return;
    delete fasi()[O.fase]; O.fase = keys()[0] || ''; setPref('fase', O.fase); fixFase();
    touch(); PAINTED = ''; paint();
  }
  function newPhase() {
    const w = win('Nuova fase');
    const nome = inp('Dopo la prima generazione', 40, null, { 'aria-label': 'Nome' });
    const q = el('select', { class: 'search ob-in', 'aria-label': 'Quando parte' }, ...QUANDO.map(([k, l]) => el('option', { value: k, selected: k === 'prima_generazione' }, l)));
    const p = el('select', { class: 'search ob-in', 'aria-label': 'Chi la vede' }, ...PUBBLICO.map(([k, l]) => el('option', { value: k, selected: k === 'tutti' }, l)));
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: create }, 'Crea');
    w.box.append(w.top('Nuova fase'), field('Nome', nome), field('Quando parte', q), field('Chi la vede', p),
      note('Parte spenta e con una domanda d’esempio. La accendi dalle impostazioni quando è pronta.'),
      el('div', { class: 'row ob-wf' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    setTimeout(() => { nome.focus(); nome.select(); }, 30);
    function create() {
      const n = nome.value.trim(); if (!n) { nome.focus(); return; }
      if (keys().length >= 10) { toast('Al massimo 10 fasi'); return; }
      let k = slug(n, 20).replace(/^[^a-z]+/, '') || 'fase'; if (!/^[a-z]/.test(k)) k = 'f' + k;
      while (fasi()[k]) k = (k + '_').slice(0, 24);
      const ord = Math.max(0, ...keys().map((x) => +fasi()[x].ordine || 0)) + 1;
      const s = [{ v: 'bene', t: 'Bene' }, { v: 'cosi', t: 'Così così' }, { v: 'male', t: 'Male' }];
      fasi()[k] = { nome: n.slice(0, 40), ordine: ord, quando: q.value, pubblico: p.value, attiva: false, saltabile: true, prima: 'no', ripeti: 'mai',
        varianti: [{ id: 'A', nota: '', quota: 100, domande: [{ id: 'domanda_1', tipo: 'una', titolo: 'Com’è andata?', scelte: s, vis: { m: 'hw-eroe' } }],
          fine: { titolo: 'Fatto, {nome}.', base: 'Torna a creare quando vuoi.', righe: [] } }] };
      O.fase = k; setPref('fase', k); O.vid[k] = 'A'; O.sel[k + '|A'] = 'domanda_1'; O.tab = 'domande'; setPref('tab', 'domande');
      w.close(); touch(); PAINTED = ''; paint(); toast('Fase creata nella bozza');
    }
  }

  // ------------------------------------------------------------------ bozza: scarta, riporta, metti online, problemi
  async function discard() {
    if (!(await askOk('Torni alle domande online. Le modifiche della bozza si perdono.', { title: 'Scartare la bozza?', ok: 'Scarta', danger: true }))) return;
    clearTimeout(O.saveT); if (O.savingP) await O.savingP;
    try {
      const r = await withBase(() => sql('onboarding_save', { op: 'discard', base: O.base }));
      O.draft = clone(r.draft); O.base = r.base; O.problems = r.problems || []; O.dirty = false; O.conflict = false; O.saveErr = '';
      if (O.d) { O.d.draft = r.draft; O.d.base = r.base; }
      fixFase(); PAINTED = ''; paint(); toast('Bozza scartata');
    } catch (e) { toast(explain(e)); }
  }
  async function restore(version) {
    if (!(await askOk('La bozza diventa uguale alla versione ' + version + '. Poi la rimetti online con «Metti online».', { title: 'Riportare la v' + version + ' nella bozza?', ok: 'Riporta' }))) return;
    clearTimeout(O.saveT); if (O.savingP) await O.savingP;
    try {
      const r = await withBase(() => sql('onboarding_save', { op: 'restore', version, base: O.base }));
      O.draft = clone(r.draft); O.base = r.base; O.problems = r.problems || []; O.dirty = false; O.conflict = false; O.saveErr = '';
      if (O.d) { O.d.draft = r.draft; O.d.base = r.base; }
      fixFase(); PAINTED = ''; paint(); toast('Versione ' + version + ' nella bozza');
    } catch (e) { toast(explain(e)); }
  }
  function openProblems() {
    const w = win('Cose da sistemare');
    w.box.append(w.top('Prima di mettere online'), note('Il server controlla la bozza a ogni salvataggio. Finché c’è qualcosa qui sotto, non va online.'),
      el('ul', { class: 'ob-ul' }, ...O.problems.slice(0, 40).map((p) => el('li', null, p))),
      el('div', { class: 'row ob-wf' }, el('button', { class: 'btn primary', type: 'button', onclick: w.close }, 'Ho capito')));
  }
  async function publish() {
    if (!(await saveNow())) { toast(O.conflict ? 'Prima scegli cosa fare con la bozza cambiata da un’altra scheda' : 'La bozza non si è salvata: riprova'); return; }
    if (O.problems.length) { openProblems(); return; }
    const ch = changes();
    if (!ch.length) { toast('Niente da mettere online'); return; }
    const stale = keys().reduce((a, k) => { const c = trCount(fasi()[k]); return a + LANGS.reduce((b, [l]) => b + c[l].vecchia, 0); }, 0);
    const w = win('Metti online');
    const noteIn = el('textarea', { class: 'note', maxlength: '300', rows: '2', placeholder: 'Una riga su cosa cambia (facoltativa)', 'aria-label': 'Nota della versione' });
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: go }, 'Metti online');
    w.box.append(w.top('Mettere online la versione ' + ((O.d.version || 0) + 1) + '?'),
      el('ul', { class: 'ob-ul' }, ...ch.slice(0, 12).map((c) => el('li', null, c)), ch.length > 12 ? el('li', null, 'e altre ' + (ch.length - 12)) : null),
      note('Si vede subito in Studio. Chi è a metà finisce con le domande di prima.'),
      stale ? el('div', { class: 'ob-warn' }, stale + (stale === 1 ? ' traduzione è da rifare' : ' traduzioni sono da rifare') + ': in quelle lingue quei testi si vedono in inglese o in italiano.') : null,
      field('Nota', noteIn),
      el('div', { class: 'row ob-wf' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    async function go() {
      ok.disabled = true;
      try {
        const r = await sql('onboarding_publish', { base: O.base, note: noteIn.value.trim(), changes: ch.slice(0, 50) });
        O.base = r.base; O.draft = clone(r.online); O.dirty = false;
        if (O.d) { O.d.online = r.online; O.d.version = r.version; O.d.draft = r.online; O.d.base = r.base; }
        w.close(); toast('Online: versione ' + r.version);
        await fetchCfg(); O.st = null; O.vst = null; PAINTED = ''; paint();
      } catch (e) {
        ok.disabled = false;
        if (isConflict(e)) { w.close(); O.conflict = true; paintSlot(); return; }
        toast(explain(e));
      }
    }
  }

  // ------------------------------------------------------------------ registrazione
  EXT.push({
    match: (v) => v === VIEW,
    allowed: () => CAN('reports'),
    load: async () => {
      await fetchCfg();
      if (O.tab === 'dati') await fetchStats();
      if (O.tab === 'test') await fetchVst();
    },
    render: (main) => paint(main),
    onGo: (v) => { if (v !== VIEW && (O.dirty || O.saving)) saveNow(); },
  });
})();
